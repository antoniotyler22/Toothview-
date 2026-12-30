// A private calendar link the dentist adds to Google, Outlook or Apple Calendar.
// The long random token is the password. Entries carry initials only, no health details.
import { createClient } from 'npm:@supabase/supabase-js@2';

// Office wall-clock time to a real instant.
function toUtc(local: string, zone: string) {
  const guess = Date.parse(local + 'Z');
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(guess).map(x => [x.type, x.value]));
  return new Date(guess - (Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}Z`) - guess));
}
const z = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');

Deno.serve(async req => {
  const token = new URL(req.url).searchParams.get('token') ?? '';
  if (!/^[0-9a-f]{48}$/.test(token)) return new Response('Not found', { status: 404 });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: cal } = await db.from('doctor_calendars').select('doctor_id').eq('feed_token', token).maybeSingle();
  if (!cal) return new Response('Not found', { status: 404 });
  const { data: doc } = await db.from('doctors').select('data, verified').eq('id', cal.doctor_id).single();
  if (!doc?.verified) return new Response('Not found', { status: 404 });
  const zone = doc.data.schedule?.zone ?? 'America/New_York', minutes = +(doc.data.schedule?.minutes ?? 30);
  const { data: visits } = await db.from('visits').select('id, starts_at, status, patients(name)').eq('doctor_id', cal.doctor_id).neq('status', 'declined');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ToothView//EN', 'X-WR-CALNAME:ToothView visits'];
  for (const v of visits ?? []) {
    const start = toUtc(v.starts_at, zone), initials = String((v as any).patients?.name ?? '').split(/\s+/).map((w: string) => w[0] ?? '').join('').toUpperCase().slice(0, 3);
    lines.push('BEGIN:VEVENT', `UID:${v.id}@toothview`, `DTSTAMP:${z(new Date())}`, `DTSTART:${z(start)}`, `DTEND:${z(new Date(+start + minutes * 60000))}`,
      `SUMMARY:ToothView ${v.status === 'requested' ? 'request' : 'visit'} (${initials.replace(/[^\p{L}]/gu, '')})`, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return new Response(lines.join('\r\n'), { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store' } });
});
