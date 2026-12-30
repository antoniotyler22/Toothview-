// Returns a dentist's open times. Reads their linked calendar for busy times only; titles are never returned or stored.
import { createClient } from 'npm:@supabase/supabase-js@2';
import ICAL from 'npm:ical.js@2';
import { DEFAULT_SCHEDULE, openSlots, inZone } from './slots.js';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Content-Type': 'application/json' };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });

// Only public https addresses, checked again on every redirect.
export function safeUrl(raw: string) {
  const u = new URL(raw.trim().replace(/^webcal:/i, 'https:'));
  const h = u.hostname.toLowerCase();
  if (u.protocol !== 'https:' || u.port || u.username || !h.includes('.') || /^[\d.]+$/.test(h) || h.includes(':') || /\.(local|internal|localhost)$/.test(h)) throw new Error('bad address');
  return u.href;
}
async function fetchCalendar(url: string) {
  let next = safeUrl(url);
  for (let hop = 0; hop < 4; hop++) {
    const r = await fetch(next, { redirect: 'manual', signal: AbortSignal.timeout(10000) });
    if (r.status >= 300 && r.status < 400) { next = safeUrl(new URL(r.headers.get('location') ?? '', next).href); continue; }
    if (!r.ok || +(r.headers.get('content-length') ?? 0) > 5e6) throw new Error('calendar unavailable');
    const text = await r.text();
    if (text.length > 5e6 || !text.includes('BEGIN:VCALENDAR')) throw new Error('not a calendar');
    return text;
  }
  throw new Error('too many redirects');
}
function busyTimes(text: string, zone: string, from: Date, to: Date) {
  const cal = new ICAL.Component(ICAL.parse(text));
  for (const tz of cal.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(tz);
  const out: [string, string][] = [];
  const events = cal.getAllSubcomponents('vevent');
  const changed = events.filter((v: any) => v.hasProperty('recurrence-id'));
  // All-day and floating times are already office wall-clock time; others are converted.
  const local = (t: any) => t.isDate ? `${t.toString()}T00:00` : t.zone?.tzid === 'floating' ? t.toString().slice(0, 16) : inZone(t.toJSDate(), zone);
  const add = (item: any, start: any, end: any) => {
    const v = item.component;
    if (v.getFirstPropertyValue('transp') === 'TRANSPARENT' || v.getFirstPropertyValue('status') === 'CANCELLED') return;
    if (end.toJSDate() > from && start.toJSDate() < to) out.push([local(start), local(end)]);
  };
  for (const v of events) {
    if (v.hasProperty('recurrence-id')) continue;
    const ev = new ICAL.Event(v, { exceptions: changed.filter((c: any) => c.getFirstPropertyValue('uid') === v.getFirstPropertyValue('uid')) });
    if (!ev.isRecurring()) { add(ev, ev.startDate, ev.endDate); continue; }
    const it = ev.iterator();
    for (let n = 0, next; n < 5000 && (next = it.next()); n++) {
      if (next.toJSDate() > to) break;
      const d = ev.getOccurrenceDetails(next); add(d.item, d.startDate, d.endDate);
    }
  }
  return out;
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /i, '');
    const { data: who } = await db.auth.getUser(token);
    if (!who?.user) return reply({ error: 'sign in' }, 401);
    const { doctor_id } = await req.json();
    const { data: doc } = await db.from('doctors').select('data, verified').eq('id', doctor_id).maybeSingle();
    if (!doc || (!doc.verified && who.user.id !== doctor_id)) return reply({ error: 'not found' }, 404);
    const schedule = { ...DEFAULT_SCHEDULE, ...(doc.data.schedule ?? {}) };
    const now = new Date(), today = inZone(now, schedule.zone);
    const { data: taken } = await db.from('visits').select('starts_at').eq('doctor_id', doctor_id).neq('status', 'declined');
    const step = +schedule.minutes || 30;
    const busy: [string, string][] = (taken ?? []).map(v => [v.starts_at, new Date(Date.parse(v.starts_at + 'Z') + step * 60000).toISOString().slice(0, 16)]);
    const { data: offered } = await db.from('cases').select('booked').eq('doctor_id', doctor_id).not('booked', 'is', null);
    for (const c of offered ?? []) if (!Number.isNaN(Date.parse(c.booked + 'Z'))) busy.push([c.booked, new Date(Date.parse(c.booked + 'Z') + step * 60000).toISOString().slice(0, 16)]);
    let linked = false;
    const { data: cal } = await db.from('doctor_calendars').select('ics_url').eq('doctor_id', doctor_id).maybeSingle();
    if (cal?.ics_url) {
      // If the calendar cannot be read, offer nothing rather than risk a double booking.
      try { busy.push(...busyTimes(await fetchCalendar(cal.ics_url), schedule.zone, new Date(+now - 864e5), new Date(+now + 30 * 864e5))); linked = true; }
      catch { return reply({ slots: [], linked: false, problem: 'calendar' }); }
    }
    return reply({ slots: openSlots(schedule, today, busy), linked, zone: schedule.zone });
  } catch { return reply({ error: 'server' }, 500); }
});
