// The Supabase side of the app. Used only when someone is signed in; signed out, everything stays on the phone.
// The publishable key is meant to be public: row level security (supabase/schema.sql) decides who sees what.
import { VISITS } from './visits.js';
import { SHOTS } from './shots.js';
import { TRACKS, DECISIONS } from './tracks.js';
import { METHODS } from './pay.js';

export const URL_ = 'https://ovkhakdkytlyqfwkuwnc.supabase.co';
const KEY = 'sb_publishable_9qJ5rysGZnreeF7h-RfuXw_gggpfBNJ';
let db = null, me = null, snap = {}, recovering = false;
const answered = new Set();
const media = new Map(), known = new Map();

export const user = () => me;
export const on = () => !!me;
export const available = () => !!db;
const must = ({ data, error }) => { if (error) throw error; return data; };

export async function init() {
  if (!globalThis.supabase) return;
  recovering = location.hash.includes('type=recovery'); // read before the library clears it
  db = globalThis.supabase.createClient(URL_, KEY);
  const { data } = await db.auth.getSession();
  if (data.session) await enter(data.session.user);
}
async function enter(u) {
  const { data } = await db.from('accounts').select('role, name').eq('id', u.id).maybeSingle();
  const role = data?.role ?? u.user_metadata?.role ?? 'patient';
  me = { id: u.id, email: u.email, name: data?.name ?? u.user_metadata?.name ?? '', role };
  if ((await db.from('owners').select('user_id').eq('user_id', u.id).maybeSingle()).data) me.role = 'owner';
  if (me.role === 'doctor') me.verified = !!(await db.from('doctors').select('verified').eq('id', u.id).maybeSingle()).data?.verified;
}
export async function signIn(email, password) { await enter(must(await db.auth.signInWithPassword({ email, password })).user); }
export async function ownerCall(body) {
  const r = must(await db.functions.invoke('owner', { body }));
  if (r.error) throw new Error(r.error);
  return r;
}
/** Returns '' when signed in, otherwise 'wrong', 'locked' or 'server'. */
export async function ownerSignIn(username, password) {
  const r = must(await db.functions.invoke('owner', { body: { action: 'login', username, password } }));
  if (r.error) return r.error;
  await enter(must(await db.auth.setSession(r)).session.user); return '';
}
/** Returns false when the address still has to be confirmed by email. */
export async function signUp(email, password, name, role) {
  const data = must(await db.auth.signUp({ email, password, options: { data: { name, role }, emailRedirectTo: location.origin + location.pathname } }));
  if (!data.session) return false;
  await enter(data.user); return true;
}
export async function signOut() { await dropPush().catch(() => {}); await db.auth.signOut(); forget(); }
function forget() { me = null; snap = {}; media.clear(); known.clear(); photos.clear(); answered.clear(); }

// ---- Forgotten password and account deletion. ----
export const isRecovering = () => recovering;
export async function resetPassword(email) { must(await db.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })); }
export async function setPassword(password) { must(await db.auth.updateUser({ password })); recovering = false; }
/** Returns '' when deleted, otherwise 'records', 'owner' or 'server'. */
export async function deleteAccount(password) {
  must(await db.auth.signInWithPassword({ email: me.email, password })); // proves it is really them
  await dropPush().catch(() => {});
  const r = must(await db.functions.invoke('delete-account', { body: { confirm: 'DELETE' } }));
  if (r.error) return r.error;
  await db.auth.signOut({ scope: 'local' }).catch(() => {}); forget(); return '';
}

// ---- Phone notifications. The server only ever sends a generic "you have an update". ----
export const pushPossible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const subscription = async () => pushPossible() ? (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() : null;
export const pushOn = async () => !!(await subscription()) && Notification.permission === 'granted';
export async function enablePush() {
  if (await Notification.requestPermission() !== 'granted') return false;
  const { key } = must(await db.functions.invoke('notify', { body: { action: 'key' } }));
  const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const sub = await (await navigator.serviceWorker.ready).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
  const { endpoint, keys } = sub.toJSON();
  must(await db.from('push_subscriptions').upsert({ endpoint, p256dh: keys.p256dh, auth: keys.auth }));
  return true;
}
async function dropPush() {
  const sub = await subscription(); if (!sub) return;
  await db.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}
// Never holds up or fails the action that caused it.
const notify = (to, patient_id, doctor_id) => { db.functions.invoke('notify', { body: { to, patient_id, doctor_id } }).catch(() => {}); };

// ---- What another person typed is checked before it reaches the page. ----
const num = (v, lo, hi, d = 0) => Number.isFinite(+v) && v !== '' && v !== null ? Math.min(hi, Math.max(lo, +v)) : d;
const oneOf = (v, list, d = '') => list.includes(v) ? v : d;
const str = (v, max = 2000) => typeof v === 'string' ? v.slice(0, max) : '';
const time = v => typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(v) ? v.slice(0, 16) : null;
const TYPES = Object.values(VISITS).flat(), SHOT_IDS = SHOTS.map(s => s.id), ISSUES = ['Looks blurry', 'Too dark', 'Too bright', 'Low resolution'];
const RECALLS = ['Within 48 hours', 'Within 2 weeks', '3 months', '6 months'], FIND = ['cavity', 'crack', 'gum', 'plaque', 'stain', 'wear', 'filling', 'other'];
const zoneOk = z => { try { new Intl.DateTimeFormat('en', { timeZone: z }); return true; } catch { return false; } };
function cleanDoctor(row) {
  const d = row.data ?? {}, out = { id: row.id, verified: row.verified, services: (d.services ?? []).filter(x => TYPES.includes(x)) };
  for (const k of ['name', 'title', 'specialty', 'practice', 'phone', 'address', 'languages', 'hours', 'bio']) out[k] = str(d[k], 600);
  out.replyHours = num(d.replyHours, 1, 168, 24);
  out.currency = oneOf(d.currency, ['USD', 'COP'], 'USD');
  out.pay = Object.fromEntries(METHODS.filter(m => d.pay?.[m[0]]).map(m => [m[0], str(d.pay[m[0]], 300)]));
  out.aftercare = str(d.aftercare, 1500); out.consent = str(d.consent, 2000);
  out.wait = num(d.wait, 0, 240); out.wait_day = /^\d{4}-\d\d-\d\d$/.test(d.wait_day) ? d.wait_day : '';
  if (d.schedule && zoneOk(d.schedule.zone)) out.schedule = d.schedule;
  return out;
}

// ---- Checks, with photos, video and voice in the private bucket. ----
const dataURL = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
async function download(path) {
  if (!media.has(path)) media.set(path, must(await db.storage.from('media').download(path)));
  return media.get(path);
}
async function upload(path, blob) { must(await db.storage.from('media').upload(path, blob, { upsert: true, contentType: blob.type.split(';')[0] })); media.set(path, blob); }

async function toCase(row) {
  const d = row.data ?? {}, rev = Array.isArray(row.reviews) ? row.reviews[0] : row.reviews, r = rev?.data ?? {};
  const photos = {};
  await Promise.all(Object.entries(d.photos ?? {}).filter(([id]) => SHOT_IDS.includes(id)).map(async ([id, p]) => {
    try { photos[id] = { src: await dataURL(await download(p.path)), path: p.path, w: num(p.w, 0, 9999), h: num(p.h, 0, 9999), quality: { issues: (p.quality?.issues ?? []).filter(x => ISSUES.includes(x)) } }; } catch {}
  }));
  const file = async f => { try { return f?.path ? await download(f.path) : null; } catch { return null; } };
  const track = oneOf(d.track, Object.keys(TRACKS), 'check');
  const c = {
    id: row.id, pid: row.patient_id, did: row.doctor_id, created: Date.parse(row.created_at), booked: time(row.booked),
    patient: str(d.patient, 120), teeth: (d.teeth ?? []).map(n => num(n, 1, 32)).filter(Boolean), pain: num(d.pain, 0, 10),
    symptoms: (d.symptoms ?? []).map(x => str(x, 60)), note: str(d.note), lang: oneOf(d.lang, ['en', 'es'], 'en'), kid: !!d.kid,
    track, tray: str(d.tray, 3), wear: str(d.wear, 40), procedure: str(d.procedure, 80), day: str(d.day, 3), since: str(d.since, 20),
    photos, video: await file(d.video), voice: await file(d.voice),
    reply: str(r.reply), dx: str(r.dx, 1000),
    proj: r.proj && SHOT_IDS.includes(r.proj.shot) ? { shot: r.proj.shot, ops: (r.proj.ops ?? []).filter(k => ['whiten', 'clean', 'repair', 'gums'].includes(k)), goals: str(r.proj.goals, 600), show: r.proj.show === true } : null, recall: oneOf(r.recall, RECALLS), status: oneOf(r.status, ['new', 'reviewed'], 'new'), explain: r.explain ?? null,
    decision: oneOf(r.decision, DECISIONS[track] ?? []), draw: r.draw ?? [], messages: [],
    marks: (r.marks ?? []).filter(m => FIND.includes(m.type) && SHOT_IDS.includes(m.shot)).map(m => ({ shot: m.shot, type: m.type, x: num(m.x, 0, 1), y: num(m.y, 0, 1), tooth: num(m.tooth, 1, 32, '') || '', note: str(m.note, 200) })),
    plan: (r.plan ?? []).map(p => ({ what: str(p.what, 120), cost: str(p.cost, 30), ins: str(p.ins, 30) })), slots: (r.slots ?? []).map(time).filter(Boolean),
    seenAt: rev?.seen_at ? Date.parse(rev.seen_at) : 0, reviewedAt: rev?.reviewed_at ? Date.parse(rev.reviewed_at) : undefined,
  };
  known.set(c.id, c.booked); if (c.status === 'reviewed') answered.add(c.id);
  return c;
}
const CASES = '*, reviews(*)';
export async function allCases() {
  const rows = must(await db.from('cases').select(CASES).order('created_at', { ascending: false }).limit(100));
  return Promise.all(rows.map(toCase));
}
export async function getCase(id) {
  const row = must(await db.from('cases').select(CASES).eq('id', id).maybeSingle());
  return row ? toCase(row) : undefined;
}
async function patientId(name) {
  const rows = must(await db.from('patients').select('id, name').eq('owner', me.id));
  const found = rows.find(p => p.name.trim().toLowerCase() === name.trim().toLowerCase());
  return found?.id ?? must(await db.from('patients').insert({ name: name.trim() }).select('id').single()).id;
}
export async function saveCase(c) {
  if (me.role === 'doctor') {
    const data = { reply: c.reply, dx: c.dx ?? '', proj: c.proj ?? null, recall: c.recall, status: c.status, explain: c.explain ?? null, decision: c.decision ?? '', draw: c.draw ?? [], marks: c.marks ?? [], plan: c.plan ?? [], slots: c.slots ?? [] };
    must(await db.from('reviews').upsert({ case_id: c.id, data, seen_at: c.seenAt ? new Date(c.seenAt).toISOString() : null, reviewed_at: c.reviewedAt ? new Date(c.reviewedAt).toISOString() : null }));
    if (c.status === 'reviewed' && !answered.has(c.id)) { answered.add(c.id); notify('patient', c.pid, me.id); }
    return;
  }
  if (known.has(c.id)) { // after sending, a patient can only change the booked time
    if (known.get(c.id) !== c.booked) { must(await db.from('cases').update({ booked: c.booked }).eq('id', c.id)); known.set(c.id, c.booked); }
    return;
  }
  if (!c.did) throw new Error('no dentist');
  const pid = await patientId(c.patient), base = `${me.id}/${c.id}/`, photos = {};
  for (const [id, p] of Object.entries(c.photos)) {
    await upload(base + id + '.jpg', await (await fetch(p.src)).blob());
    photos[id] = { path: base + id + '.jpg', w: p.w, h: p.h, quality: { issues: p.quality?.issues ?? [] } };
  }
  const extra = {};
  for (const k of ['video', 'voice']) if (c[k]) { await upload(base + k, c[k]); extra[k] = { path: base + k }; }
  const { patient, teeth, pain, symptoms, note, lang, kid, track, tray, wear, procedure, day, since } = c;
  must(await db.from('cases').insert({ id: c.id, patient_id: pid, doctor_id: c.did, data: { patient, teeth, pain, symptoms, note, lang, kid, track, tray, wear, procedure, day, since, photos, ...extra } }));
  known.set(c.id, null);
  notify('doctor', pid, c.did);
}
export async function deleteCase(id) {
  const prefix = `${me.id}/${id}`;
  const files = must(await db.storage.from('media').list(prefix));
  if (files.length) must(await db.storage.from('media').remove(files.map(f => `${prefix}/${f.name}`)));
  must(await db.from('cases').delete().eq('id', id));
}

// ---- Lists (profiles, doctors, messages, visits). Only what changed is written back. ----
const LOAD = {
  async doctors() {
    const q = db.from('doctors').select('id, verified, data');
    return must(await (me.role === 'doctor' ? q.eq('id', me.id) : q.eq('verified', true))).map(cleanDoctor);
  },
  async profiles() {
    const q = db.from('patients').select('id, name, data').order('created_at');
    return must(await (me.role === 'patient' ? q.eq('owner', me.id) : q)).map(p => ({ ...Object.fromEntries(Object.entries(p.data ?? {}).map(([k, v]) => [k, str(v, 600)])), id: p.id, name: p.name }));
  },
  async threads() {
    const all = new Map();
    for (const m of must(await db.from('messages').select('*').order('created_at', { ascending: false }).limit(500)).reverse()) {
      const id = m.patient_id + '.' + m.doctor_id, at = Date.parse(m.created_at), from = m.from_doctor ? 'dentist' : 'patient';
      const th = all.get(id) ?? { id, pid: m.patient_id, did: m.doctor_id, messages: [], read_patient: 0, read_dentist: 0 };
      th.messages.push({ id: m.id, from, text: m.body, at });
      if (m.read_at) { const reader = 'read_' + (m.from_doctor ? 'patient' : 'dentist'); th[reader] = Math.max(th[reader], at); }
      all.set(id, th);
    }
    return [...all.values()];
  },
  async visits() {
    return must(await db.from('visits').select('*')).map(v => ({ id: v.id, pid: v.patient_id, did: v.doctor_id, type: oneOf(v.type, TYPES, 'Consultation or second opinion'), when: time(v.starts_at) ?? '', note: v.note, status: v.status, made: Date.parse(v.created_at) }));
  },
};
// ---- Healing, openings, plans and visit day. ----
const ms = v => v ? Date.parse(v) : 0, iso = v => v ? new Date(v).toISOString() : null;
const ids = r => ({ pid: r.patient_id, did: r.doctor_id });
const pick = async (table, order = 'created_at') => must(await db.from(table).select('*').order(order, { ascending: false }).limit(500));
const photos = new Map();
const CHECKIN = 'id, patient_id, doctor_id, procedure, day, pain, swelling, bleeding, fever, note, handled, has_photo, created_at';
const PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
Object.assign(LOAD, {
  async checkins() {
    const rows = must(await db.from('checkins').select(CHECKIN).order('created_at', { ascending: false }).limit(200));
    const want = rows.filter(r => r.has_photo && !photos.has(r.id)).slice(0, 40).map(r => r.id);
    if (want.length) for (const x of must(await db.from('checkins').select('id, photo').in('id', want))) photos.set(x.id, x.photo);
    return rows.map(r => ({ id: r.id, ...ids(r), procedure: str(r.procedure, 120), day: num(r.day, 0, 90), pain: num(r.pain, 1, 5, 1), swelling: !!r.swelling, bleeding: !!r.bleeding, fever: !!r.fever, note: str(r.note, 500), photo: PHOTO.test(photos.get(r.id) ?? '') ? photos.get(r.id) : null, handled: !!r.handled, at: ms(r.created_at) }));
  },
  async waitlist() { return (await pick('waitlist')).map(r => ({ id: r.patient_id + '.' + r.doctor_id, ...ids(r), days: (r.days ?? []).map(n => num(n, 0, 6)), parts: (r.parts ?? []).filter(x => x === 'am' || x === 'pm') })); },
  async offers() { return (await pick('offers')).map(r => ({ id: r.id, ...ids(r), when: time(r.starts_at) ?? '', type: oneOf(r.type, TYPES, 'Consultation or second opinion'), status: oneOf(r.status, ['open', 'taken', 'gone'], 'gone') })); },
  async plans() { return (await pick('plans')).map(r => ({ id: r.id, ...ids(r), items: (Array.isArray(r.items) ? r.items : []).slice(0, 30).map(i => ({ what: str(i?.what, 120), explain: str(i?.explain, 300), cost: str(i?.cost, 30), ins: str(i?.ins, 30) })), if_wait: str(r.if_wait, 500), currency: oneOf(r.currency, ['USD', 'COP'], 'USD'), status: oneOf(r.status, ['sent', 'approved', 'question'], 'sent'), question: str(r.question, 500), opened: ms(r.opened_at), at: ms(r.created_at) })); },
  async prep() { return (await pick('prep', 'visit_id')).map(r => ({ id: r.visit_id, consent_name: str(r.consent_name, 120), consent_text: str(r.consent_text, 2000), consented: ms(r.consent_at), nervous: oneOf(r.nervous, ['little', 'very']), wants: (r.wants ?? []).map(x => str(x, 60)).slice(0, 4), arrived: ms(r.arrived_at), late_min: num(r.late_min, 0, 120) })); },
});
/** Writes one changed item of the lists above. */
async function saveCare(k, item, prev) {
  const who = { patient_id: item.pid, doctor_id: item.did };
  if (k === 'checkins') {
    const { id, pid, did, at, handled, ...data } = item;
    must(await (prev ? db.from(k).update({ handled }).eq('id', id) : db.from(k).insert({ id, ...who, ...data })));
  } else if (k === 'waitlist') must(await db.from(k).upsert({ ...who, days: item.days, parts: item.parts }, { onConflict: 'patient_id,doctor_id' }));
  else if (k === 'offers') { if (!prev) must(await db.from(k).insert({ id: item.id, ...who, starts_at: item.when, type: item.type })); }
  else if (k === 'plans') must(await (prev ? db.from(k).update({ status: item.status, question: item.question, opened_at: iso(item.opened) }).eq('id', item.id) : db.from(k).insert({ id: item.id, ...who, items: item.items, if_wait: item.if_wait, currency: item.currency })));
  else if (k === 'prep') must(await db.from(k).upsert({ visit_id: item.id, consent_name: item.consent_name, consent_text: item.consent_text, consent_at: iso(item.consented), nervous: item.nervous, wants: item.wants, arrived_at: iso(item.arrived), late_min: item.late_min }, { onConflict: 'visit_id' }));
}
const CARE = ['checkins', 'waitlist', 'offers', 'plans', 'prep'];

export async function getKV(k) {
  const items = await LOAD[k]();
  snap[k] = new Map(items.map(x => [x.id, JSON.stringify(x)]));
  return items;
}
export async function setKV(k, items) {
  const before = snap[k] ?? new Map();
  for (const item of items) {
    const old = before.get(item.id);
    if (old === JSON.stringify(item)) continue;
    const prev = old ? JSON.parse(old) : null;
    if (CARE.includes(k)) { await saveCare(k, item, prev); continue; }
    if (k === 'doctors' && item.id === me.id) { const { id, verified, ...data } = item; must(await db.from('doctors').update({ data }).eq('id', id)); }
    else if (k === 'profiles' && me.role === 'patient') {
      const { id, name, ...data } = item;
      must(await (prev ? db.from('patients').update({ name, data }).eq('id', id) : db.from('patients').insert({ id, name, data })));
    } else if (k === 'threads') {
      const doctor = me.role === 'doctor';
      for (const m of item.messages.filter(x => !x.id)) must(await db.from('messages').insert({ patient_id: item.pid, doctor_id: item.did, from_doctor: doctor, body: m.text }));
      if (item.messages.some(x => !x.id)) notify(doctor ? 'patient' : 'doctor', item.pid, item.did);
      const mark = doctor ? 'read_dentist' : 'read_patient';
      if ((item[mark] ?? 0) > (prev?.[mark] ?? 0)) must(await db.from('messages').update({ read_at: new Date().toISOString() }).eq('patient_id', item.pid).eq('doctor_id', item.did).eq('from_doctor', !doctor).is('read_at', null));
    } else if (k === 'visits') {
      if (!prev) must(await db.from('visits').insert({ id: item.id, patient_id: item.pid, doctor_id: item.did, type: item.type, starts_at: item.when, note: item.note }));
      else if (prev.status !== item.status) must(await db.from('visits').update({ status: item.status }).eq('id', item.id));
      if (!prev || prev.status !== item.status) notify(me.role === 'doctor' ? 'patient' : 'doctor', item.pid, item.did);
    }
  }
  if (k === 'waitlist') for (const id of before.keys()) if (!items.some(x => x.id === id)) { const [p, d] = id.split('.'); must(await db.from('waitlist').delete().eq('patient_id', p).eq('doctor_id', d)); }
  if (k === 'plans') for (const id of before.keys()) if (!items.some(x => x.id === id)) must(await db.from('plans').delete().eq('id', id));
  if (k === 'visits') for (const id of before.keys()) if (!items.some(x => x.id === id)) must(await db.from('visits').delete().eq('id', id));
  snap[k] = new Map(items.map(x => [x.id, JSON.stringify(x)]));
}

// ---- Schedule and calendar linking. ----
export async function openTimes(doctorId) { return must(await db.functions.invoke('schedule', { body: { doctor_id: doctorId } })); }
export async function calendarLink() {
  let row = must(await db.from('doctor_calendars').select('ics_url, feed_token').eq('doctor_id', me.id).maybeSingle());
  if (!row) row = must(await db.from('doctor_calendars').insert({ doctor_id: me.id }).select('ics_url, feed_token').single());
  return { ics: row.ics_url ?? '', feed: `${URL_}/functions/v1/calendar-feed?token=${row.feed_token}` };
}
export async function linkCalendar(ics) { await calendarLink(); must(await db.from('doctor_calendars').update({ ics_url: ics || null }).eq('doctor_id', me.id)); }
