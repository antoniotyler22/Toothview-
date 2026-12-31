// Patient profiles, doctor profiles, messages and visit requests. Stored on this device only.
import { VISITS, EMERGENCY } from './visits.js';
import { openSlots, inZone, DEFAULT_SCHEDULE } from './slots.js';
import * as cloud from './cloud.js';
import { METHODS, PLACES, safeLink, payPage } from './pay.js';

export function people({ app, $, $$, on, esc, t, toast, stamp, allCases, getKV, setKV, getLang, setLang, calendar, startFor }) {
  const uid = () => crypto.randomUUID();
  const me = () => { try { return localStorage.getItem('tv-me') ?? ''; } catch { return ''; } };
  const setMe = id => { try { localStorage.setItem('tv-me', id); } catch {} };
  const myDoc = () => { try { return localStorage.getItem('tv-doc') ?? ''; } catch { return ''; } };
  const setDoc = id => { try { localStorage.setItem('tv-doc', id); } catch {} };
  const list = async k => await getKV(k) ?? [];
  const put = async (k, item) => { const all = await list(k), i = all.findIndex(x => x.id === item.id); i < 0 ? all.push(item) : all.splice(i, 1, item); await setKV(k, all); };
  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

  // A profile exists for everyone who has sent a check, so family and messages line up.
  async function patients() {
    if (cloud.on()) return list('profiles');
    const saved = await list('profiles'), names = (await allCases()).map(c => c.patient.trim()).filter(Boolean);
    let added = false;
    for (const name of names) if (!saved.some(p => same(p.name, name))) { saved.push({ id: uid(), name, lang: getLang() }); added = true; }
    if (added) await setKV('profiles', saved);
    return saved;
  }
  async function current() { const all = await patients(); return all.find(p => p.id === me()) ?? all[0] ?? null; }
  async function doctors() {
    let all = await getKV('doctors');
    if (cloud.on()) return all;
    if (!all) { all = [{ id: 'sample-doc', sample: true, name: 'Dr. Sample', title: 'DDS', specialty: 'General dentistry', practice: 'Sample Dental Office', phone: '', address: '', languages: 'English, Español', hours: 'Mon to Fri, 8 to 5', bio: 'Example profile. The dentist replaces this with their own.', services: Object.values(VISITS).flat() }]; await setKV('doctors', all); }
    return all;
  }
  const docName = d => d ? `${d.name}${d.title ? ', ' + d.title : ''}` : t('Dentist');
  const field = (id, label, value, type = 'text', extra = '') => `<label class="small mute" for="${id}">${t(label)}</label><input id="${id}" type="${type}" value="${esc(value)}" maxlength="200" ${extra}>`;
  const area = (id, label, value) => `<label class="small mute" for="${id}">${t(label)}</label><textarea id="${id}" rows="2" maxlength="600">${esc(value)}</textarea>`;
  const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
  const dayName = (n, style = 'short') => new Date(Date.UTC(2023, 0, 1 + n)).toLocaleDateString(getLang() === 'es' ? 'es-US' : 'en-US', { weekday: style, timeZone: 'UTC' });
  const clock = v => new Date('2027-01-04T' + v).toLocaleTimeString(getLang() === 'es' ? 'es-US' : 'en-US', { hour: 'numeric', minute: '2-digit' });
  const hoursText = s => `${s.days.map(n => dayName(n)).join(', ')} · ${clock(s.start)} – ${clock(s.end)}`;
  const serverNote = () => `<p class="mute small" style="margin-top:8px">${t(cloud.on() ? 'Testing only. Do not enter real health information yet.' : 'Test version: this stays on this device and is not encrypted. Do not enter real health information yet.')}</p>`;
  const noDentist = () => `<div class="card mute">${t('No approved dentist yet.')}</div>`;
  const read = keys => Object.fromEntries(keys.map(k => [k, $('#' + k).value.trim()]));

  const P_FIELDS = ['dob', 'phone', 'email', 'allergies', 'meds', 'conditions', 'insurer', 'member', 'emergency'];
  async function profile(id) {
    const all = await patients(), p = id === 'new' ? { id: uid(), name: '', lang: getLang() } : all.find(x => x.id === id) ?? await current() ?? { id: uid(), name: '', lang: getLang() };
    const saved = all.some(x => x.id === p.id);
    app.innerHTML = `<h1>${t(saved ? 'My profile' : 'New profile')}</h1>
    ${all.length ? `<div class="row wrap">${all.map(x => `<a class="chip ${x.id === p.id ? 'on' : ''}" href="#/profile/${x.id}">${esc(x.name)}</a>`).join('')}<a class="chip" href="#/profile/new">＋ ${t('Add person')}</a></div>` : ''}
    <div class="card">${field('pname', 'Full name', p.name, 'text', saved ? 'readonly' : '')}${field('dob', 'Date of birth', p.dob, 'date')}${field('phone', 'Phone', p.phone, 'tel')}${field('email', 'Email', p.email, 'email')}
    <label class="small mute" for="plang">${t('Preferred language')}</label><select id="plang"><option value="en">English</option><option value="es" ${p.lang === 'es' ? 'selected' : ''}>Español</option></select></div>
    <h2>${t('Health information')}</h2><div class="card">${area('allergies', 'Allergies', p.allergies)}${area('meds', 'Medicines you take', p.meds)}${area('conditions', 'Medical conditions', p.conditions)}</div>
    <h2>${t('Insurance and emergency contact')}</h2><div class="card">${field('insurer', 'Insurance company', p.insurer)}${field('member', 'Member ID', p.member)}${field('emergency', 'Emergency contact (name and phone)', p.emergency)}</div>
    <button class="primary" id="save">${t('Save profile')}</button>
    ${serverNote()}
    <h2>${t('More')}</h2><div class="row wrap"><a class="chip" href="#/family">♥ ${t('Family')}</a><a class="chip" href="#/doctors">${t('My dentist')}</a><a class="chip" href="#/progress">⇆ ${t('Progress')}</a><a class="chip" href="#/brush">◷ ${t('Brush')}</a><a class="chip" href="#/account">${t('Account')}</a></div>`;
    on('#save', 'click', async () => {
      const name = $('#pname').value.trim(); if (!name) return toast(t('Add your name first'));
      if (!saved && all.some(x => same(x.name, name))) return toast(t('That name already has a profile'));
      Object.assign(p, read(P_FIELDS), { name, lang: $('#plang').value });
      await put('profiles', p); setMe(p.id); setLang(p.lang); toast(t('Saved'));
      location.hash = '#/profile/' + p.id;
    });
    if (saved) { setMe(p.id); }
  }

  const info = d => `<b>${esc(docName(d))}</b><div class="mute small">${esc(t(d.specialty || ''))}${d.practice ? ' · ' + esc(d.practice) : ''}</div>
    ${d.bio ? `<p class="small">${esc(d.sample ? t(d.bio) : d.bio)}</p>` : ''}<div class="small">${[['Languages', d.languages], ['Office hours', d.sample ? t(d.hours) : d.schedule ? hoursText(d.schedule) : d.hours], ['Phone', d.phone], ['Address', d.address]].filter(x => x[1]).map(x => `<div><span class="mute">${t(x[0])}:</span> ${esc(x[1])}</div>`).join('')}</div>
    <details class="small" style="margin-top:6px"><summary>${t('Services offered')} (${d.services?.length ?? 0})</summary><p>${esc((d.services ?? []).map(x => t(x)).join(' · '))}</p></details>`;

  async function doctorList() {
    const all = await doctors(), chosen = all.find(d => d.id === myDoc())?.id ?? all[0]?.id;
    if (!all.length) { app.innerHTML = `<h1>${t('My dentist')}</h1>${noDentist()}`; return; }
    app.innerHTML = `<h1>${t('My dentist')}</h1>${all.map(d => `<div class="card">${info(d)}<div class="row wrap" style="margin-top:8px"><button class="chip ${d.id === chosen ? 'on' : ''}" data-pick="${d.id}">${t(d.id === chosen ? 'My dentist' : 'Choose')}</button><a class="chip" href="#/thread/${d.id}">${t('Message')}</a><a class="chip" href="#/book/${d.id}">${t('Book a visit')}</a><a class="chip" href="#/pay/${d.id}">${t('Ways to pay')}</a></div></div>`).join('')}`;
    on('[data-pick]', 'click', el => { setDoc(el.dataset.pick); doctorList(); });
  }

  const D_FIELDS = ['dname', 'title', 'specialty', 'practice', 'dphone', 'address', 'languages', 'bio'];
  async function doctorProfile(id) {
    const all = await doctors(), real = cloud.on();
    const d = !real && id === 'new' ? { id: uid() } : all.find(x => x.id === id) ?? all.find(x => x.id === myDoc()) ?? all[0];
    if (!d) return location.replace('#/account');
    d.services ??= [];
    const val = k => d.sample ? '' : d[k] ?? '';
    const s = { ...DEFAULT_SCHEDULE, zone: zone(), ...d.schedule };
    const zones = [...new Set([s.zone, 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu', 'America/Puerto_Rico', 'America/Bogota'])];
    const time = (i, label, v) => `<label class="small mute" for="${i}">${t(label)}</label><input id="${i}" type="time" value="${esc(v)}">`;
    app.innerHTML = `<h1>${t('Doctor profile')}</h1>${real ? (d.verified ? '' : `<div class="card small">${t('Your dentist account is waiting for approval. Patients cannot see you yet.')}</div>`) : `<div class="row wrap">${all.map(x => `<a class="chip ${x.id === d.id ? 'on' : ''}" href="#/me/${x.id}">${esc(x.name)}</a>`).join('')}<a class="chip" href="#/me/new">＋ ${t('Add a doctor')}</a></div>`}
    <div class="card">${field('dname', 'Full name', val('name'))}${field('title', 'Credentials (DDS, DMD)', val('title'))}${field('specialty', 'Specialty', val('specialty'))}${field('practice', 'Office name', val('practice'))}${field('dphone', 'Phone', val('phone'), 'tel')}${field('address', 'Address', val('address'))}${field('languages', 'Languages', val('languages'))}${area('bio', 'About you', val('bio'))}</div>
    <h2>${t('Care instructions and consent')}</h2><div class="card"><label class="small mute" for="aftercare">${t('Care instructions patients see while healing')}</label><textarea id="aftercare" rows="4" maxlength="1500">${esc(d.aftercare)}</textarea><label class="small mute" for="consent">${t('Consent form text')}</label><textarea id="consent" rows="4" maxlength="2000" placeholder="${t('I agree to the exam and the treatment my dentist explained. I can ask questions or stop at any time.')}">${esc(d.consent)}</textarea></div>
    <h2>${t('My schedule')}</h2><div class="card"><p class="small mute">${t('Patients pick from these open times.')}</p><div class="row wrap">${[1, 2, 3, 4, 5, 6, 0].map(n => `<button class="chip ${s.days.includes(n) ? 'on' : ''}" data-day="${n}">${dayName(n)}</button>`).join('')}</div>
    ${time('sstart', 'Opens', s.start)}${time('send', 'Closes', s.end)}${time('lstart', 'Lunch starts', s.lunchStart)}${time('lend', 'Lunch ends', s.lunchEnd)}
    <label class="small mute" for="slen">${t('Length of each visit')}</label><select id="slen">${[15, 30, 45, 60, 90].map(n => `<option value="${n}" ${+s.minutes === n ? 'selected' : ''}>${n} min</option>`).join('')}</select>
    <label class="small mute" for="szone">${t('Office time zone')}</label><select id="szone">${zones.map(z => `<option ${z === s.zone ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select></div>
    <h2>${t('Link my calendar')}</h2><div class="card small" id="cal">${t(real ? 'Loading…' : 'Sign in as a dentist to link your calendar.')}</div>
    <h2>${t('Ways to get paid')}</h2><p class="mute small">${t('Fill in only what you accept. Patients pay you directly.')}</p><div class="card"><label class="small mute" for="currency">${t('Currency')}</label><select id="currency"><option value="USD">US dollars (USD)</option><option value="COP" ${d.currency === 'COP' ? 'selected' : ''}>Pesos colombianos (COP)</option></select></div>
    ${Object.entries(PLACES).map(([k, place]) => `<details class="card"><summary><b>${t(place)}</b></summary>${METHODS.filter(m => m[2] === k).map(([key, label, , kind, hint]) => kind === 'yes' ? `<label class="small" style="display:block;margin-top:8px"><input type="checkbox" data-pay="${key}" ${d.pay?.[key] ? 'checked' : ''}> ${t(label)}</label>` : `<label class="small mute" for="pay-${key}">${t(label)}</label><input id="pay-${key}" data-pay="${key}" data-kind="${kind}" type="${kind === 'link' ? 'url' : 'text'}" maxlength="300" placeholder="${t(hint)}" value="${esc(d.pay?.[key])}">`).join('')}</details>`).join('')}
    <h2>${t('Services offered')}</h2>${Object.entries(VISITS).map(([g, items]) => `<p class="mute small" style="margin-top:10px">${t(g)}</p><div class="row wrap">${items.map(x => `<button class="chip ${d.services.includes(x) ? 'on' : ''}" data-svc="${esc(x)}">${t(x)}</button>`).join('')}</div>`).join('')}
    <button class="primary" id="save">${t('Save profile')}</button>`;
    const services = new Set(d.services), days = new Set(s.days);
    on('[data-svc]', 'click', el => { const v = el.dataset.svc; services.has(v) ? services.delete(v) : services.add(v); el.classList.toggle('on', services.has(v)); });
    on('[data-day]', 'click', el => { const v = +el.dataset.day; days.has(v) ? days.delete(v) : days.add(v); el.classList.toggle('on', days.has(v)); });
    on('#save', 'click', async () => {
      const v = read(D_FIELDS); if (!v.dname) return toast(t('Add your name first'));
      const f = read(['sstart', 'send', 'lstart', 'lend', 'slen', 'szone']);
      if (!f.sstart || !f.send || f.send <= f.sstart) return toast(t('Closing time must be after opening time'));
      const schedule = { days: [...days].sort(), start: f.sstart, end: f.send, lunchStart: f.lstart, lunchEnd: f.lend, minutes: +f.slen, zone: f.szone };
      const pay = {};
      for (const el of $$('[data-pay]')) {
        const val = el.type === 'checkbox' ? (el.checked ? 'yes' : '') : el.value.trim(); if (!val) continue;
        if (el.dataset.kind === 'link' && !safeLink(val)) return toast(t('Payment links must start with https'));
        pay[el.dataset.pay] = val;
      }
      const { sample, ...keep } = d;
      await put('doctors', { ...keep, name: v.dname, title: v.title, specialty: v.specialty, practice: v.practice, phone: v.dphone, address: v.address, languages: v.languages, bio: v.bio, services: [...services], schedule, pay, currency: $('#currency').value, aftercare: $('#aftercare').value.trim(), consent: $('#consent').value.trim() });
      setDoc(d.id); toast(t('Saved')); location.hash = '#/me/' + d.id;
    });
    if (real) await calendarCard(d);
  }

  // Any calendar that has an iCal address: Google, Outlook, Apple and most others.
  async function calendarCard(d) {
    const box = $('#cal'), link = await cloud.calendarLink();
    if (!box.isConnected) return;
    box.innerHTML = `<b>${t('1. Block off my busy times')}</b><p class="mute">${t('Paste your calendar address that ends in .ics. Only busy times are read, never event names.')}</p>
    <ul class="mute"><li>Google: ${t('Settings, your calendar, Secret address in iCal format')}</li><li>Outlook: ${t('Settings, Calendar, Shared calendars, Publish, copy the ICS link')}</li><li>Apple: ${t('Share calendar, turn on Public Calendar, copy the link')}</li></ul>
    <input id="ics" type="url" autocomplete="off" placeholder="https://…/basic.ics" value="${esc(link.ics)}"><button class="ghost" id="linkcal">${t('Save and check')}</button><p id="calstate"></p>
    <b>${t('2. See ToothView visits in my calendar')}</b><p class="mute">${t('Add this private link as a subscribed calendar. It shows initials only. Do not share it.')}</p>
    <div class="row wrap"><button class="ghost" id="copyfeed">${t('Copy link')}</button><a class="ghost" href="${esc(link.feed.replace(/^https:/, 'webcal:'))}">${t('Add to calendar')}</a></div>`;
    on('#copyfeed', 'click', async () => { try { await navigator.clipboard.writeText(link.feed); toast(t('Link copied')); } catch { toast(t('Could not copy')); } });
    on('#linkcal', 'click', async () => {
      const url = $('#ics').value.trim(), out = $('#calstate');
      if (url && !/^(https|webcal):\/\//i.test(url)) return toast(t('The address must start with https or webcal'));
      out.textContent = t('Loading…');
      await cloud.linkCalendar(url);
      const r = await cloud.openTimes(d.id);
      out.textContent = !url ? t('Calendar removed') : r.linked ? `✓ ${t('Calendar linked')} · ${r.slots.length} ${t('open times')}` : '⚠ ' + t('Could not read that calendar. Check the address.');
    });
  }

  // Messages: one thread per patient and doctor.
  const tid = (p, d) => p + '.' + d;
  async function post(pid, did, from, text) {
    const all = await list('threads'), id = tid(pid, did), th = all.find(x => x.id === id) ?? { id, pid, did, messages: [] };
    th.messages.push({ from, text, at: Date.now() });
    await put('threads', th);
  }
  const unread = (th, role) => th.messages.filter(m => m.from !== role && m.at > (th['read_' + role] ?? 0)).length;

  async function inboxMessages(role) {
    const ps = await patients(), ds = await doctors(), threads = await list('threads'), p = await current();
    const rows = role === 'patient'
      ? (p ? ds.map(d => ({ href: '#/thread/' + d.id, who: docName(d), th: threads.find(x => x.id === tid(p.id, d.id)) })) : [])
      : ps.flatMap(x => ds.map(d => ({ href: `#/dthread/${x.id}.${d.id}`, who: x.name + (ds.length > 1 ? ' → ' + d.name : ''), th: threads.find(y => y.id === tid(x.id, d.id)), main: d === ds[0] }))).filter(r => r.th || r.main);
    rows.sort((a, b) => (b.th?.messages.at(-1)?.at ?? 0) - (a.th?.messages.at(-1)?.at ?? 0));
    app.innerHTML = `<h1>${t('Messages')}</h1>${role === 'patient' && p ? `<p class="sub">${t('Writing as')} ${esc(p.name)}</p>` : ''}${rows.map(r => { const n = r.th ? unread(r.th, role) : 0, last = r.th?.messages.at(-1); return `<a class="card row between" href="${r.href}"><div><b>${esc(r.who)}</b><div class="mute small">${last ? esc(last.text.slice(0, 60)) : t('No messages yet')}</div></div>${n ? `<span class="badge urgent">${n}</span>` : ''}</a>`; }).join('') || (role === 'dentist' ? `<div class="card mute">${t('No messages yet')}</div>` : p && !ds.length ? noDentist() : `<div class="card mute">${t('Create your profile to send messages.')} <a class="ghost" href="#/profile/new">${t('New profile')}</a></div>`)}`;
  }

  async function thread(role, key) {
    const ds = await doctors(), ps = await patients();
    const [pid, did] = role === 'patient' ? [(await current())?.id, key] : (key ?? '').split('.');
    const p = ps.find(x => x.id === pid), d = ds.find(x => x.id === did);
    if (!p) return location.replace('#/profile/new');
    if (!d) return location.replace(role === 'patient' ? '#/messages' : '#/dmessages');
    const th = (await list('threads')).find(x => x.id === tid(pid, did));
    if (th) { th['read_' + role] = Date.now(); await put('threads', th); }
    app.innerHTML = `<h1>${esc(role === 'patient' ? docName(d) : p.name)}</h1>
    ${role === 'patient' ? `<p class="mute small">${t('Not for emergencies. Severe swelling or trouble breathing: call 911.')}</p>` : ''}
    <div class="chat">${(th?.messages ?? []).map(m => `<div class="bubble ${m.from === role ? 'mine' : ''}">${esc(m.text)}<span>${stamp(m.at)}</span></div>`).join('') || `<p class="mute small">${t('No messages yet')}</p>`}</div>
    <div class="row noprint"><input id="msg" placeholder="${t('Write a message')}" maxlength="1000"><button class="ghost" id="send">${t('Send')}</button></div>
    <p class="mute small" style="margin-top:8px">${t(cloud.on() ? 'Testing only. Do not enter real health information yet.' : 'Test version: messages stay on this device until a secure server is added.')}</p>`;
    const send = async () => { const text = $('#msg').value.trim(); if (!text) return; await post(pid, did, role, text); thread(role, key); };
    on('#send', 'click', send);
    on('#msg', 'keydown', (el, e) => { if (e.key === 'Enter') send(); });
  }

  // Visit and surgery requests.
  const STATE = { requested: 'Requested', confirmed: 'Confirmed', declined: 'Needs a new time' };
  async function openFor(d) {
    if (cloud.on()) return cloud.openTimes(d.id);
    const s = { ...DEFAULT_SCHEDULE, zone: zone(), ...d.schedule };
    const taken = (await list('visits')).filter(v => v.did === d.id && v.status !== 'declined').map(v => [v.when, new Date(Date.parse(v.when + 'Z') + s.minutes * 6e4).toISOString().slice(0, 16)]);
    return { slots: openSlots(s, inZone(new Date(), s.zone), taken) };
  }
  async function book(did) {
    const ds = await doctors(), ps = await patients(), p = await current();
    if (!p) { toast(t('Create your profile first')); return location.replace('#/profile/new'); }
    if (!ds.length) { app.innerHTML = `<h1>${t('Book a visit')}</h1>${noDentist()}`; return; }
    let doc = ds.find(d => d.id === did) ?? ds.find(d => d.id === myDoc()) ?? ds[0], picked = '', slots = [], day = '';
    const options = d => Object.entries(VISITS).map(([g, items]) => { const mine = items.filter(x => !d.services?.length || d.services.includes(x)); return mine.length ? `<optgroup label="${t(g)}">${mine.map(x => `<option value="${esc(x)}">${t(x)}</option>`).join('')}</optgroup>` : ''; }).join('');
    app.innerHTML = `<h1>${t('Book a visit')}</h1>
    <label class="small mute" for="who">${t('Patient')}</label><select id="who">${ps.map(x => `<option value="${x.id}" ${x.id === p.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
    <label class="small mute" for="doc">${t('Dentist')}</label><select id="doc">${ds.map(d => `<option value="${d.id}" ${d === doc ? 'selected' : ''}>${esc(docName(d))}</option>`).join('')}</select>
    <label class="small mute" for="type">${t('Type of appointment or surgery')}</label><select id="type"><option value="">${t('Choose one')}…</option>${options(doc)}</select>
    <p class="card small" id="urgent" hidden>${t('Severe swelling, fever, trouble breathing or swallowing: call 911 or go to an emergency room.')}</p>
    <h2>${t('Open times')}</h2><div id="times"></div>
    ${area('note', 'Anything the office should know?', '')}<button class="primary" id="ask">${t('Send request')}</button>`;
    const date = (v, o) => new Date(v + 'T12:00').toLocaleDateString(getLang() === 'es' ? 'es-US' : 'en-US', o);
    const draw = () => {
      const box = $('#times'), days = [...new Set(slots.map(x => x.slice(0, 10)))];
      if (!days.includes(day)) day = days[0] ?? '';
      box.innerHTML = days.length ? `<div class="days">${days.map(v => `<button class="chip ${v === day ? 'on' : ''}" data-d="${v}">${date(v, { weekday: 'short', month: 'short', day: 'numeric' })}</button>`).join('')}</div>
        <div class="times">${slots.filter(x => x.startsWith(day)).map(x => `<button class="chip ${x === picked ? 'on' : ''}" data-t="${x}">${clock(x.slice(11))}</button>`).join('')}</div>
        <p class="small" id="picked">${picked ? '✓ ' + stamp(picked) : t('Pick a time')}</p>` : `<div class="card mute small">${t('No open times. Send a message to the office.')}</div>`;
      on('[data-d]', 'click', el => { day = el.dataset.d; draw(); });
      on('[data-t]', 'click', el => { picked = el.dataset.t; draw(); });
    };
    const load = async () => {
      const want = doc; picked = ''; $('#times').innerHTML = `<p class="mute small">${t('Loading…')}</p>`;
      let r; try { r = await openFor(want); } catch { r = { slots: [] }; }
      if (doc !== want || !$('#times')) return;
      slots = r.slots ?? []; draw();
    };
    on('#doc', 'change', el => { doc = ds.find(d => d.id === el.value); $('#type').innerHTML = `<option value="">${t('Choose one')}…</option>` + options(doc); load(); });
    on('#type', 'change', el => $('#urgent').hidden = !EMERGENCY.includes(el.value));
    on('#ask', 'click', async b => {
      const type = $('#type').value;
      if (!type) return toast(t('Choose the type of visit'));
      if (!picked) return toast(t('Pick a time'));
      b.disabled = true;
      try { await put('visits', { id: uid(), pid: $('#who').value, did: doc.id, type, when: picked, note: $('#note').value.trim(), status: 'requested', made: Date.now() }); }
      catch { b.disabled = false; toast(t('That time was just taken. Pick another.')); return load(); }
      setMe($('#who').value); toast(t('Request sent')); location.hash = '#/visits';
    });
    await load();
  }

  async function visits(role) {
    const ps = await patients(), ds = await doctors(), all = (await list('visits')).sort((a, b) => a.when.localeCompare(b.when));
    const card = v => { const p = ps.find(x => x.id === v.pid), d = ds.find(x => x.id === v.did); return `<div class="card"><div class="row between"><b>${t(v.type)}</b><span class="badge ${v.status === 'confirmed' ? 'done' : v.status === 'declined' ? 'urgent' : 'soon'}">${t(STATE[v.status])}</span></div>
      <div class="small">${stamp(v.when)}</div><div class="mute small">${esc(role === 'patient' ? `${p?.name ?? ''} · ${docName(d)}` : p?.name ?? '')}${v.note ? ' · ' + esc(v.note) : ''}</div>
      ${role === 'dentist' && p?.allergies ? `<div class="small" style="color:var(--bad)">⚠ ${t('Allergies')}: ${esc(p.allergies)}</div>` : ''}
      <div class="row wrap" style="margin-top:8px">${role === 'dentist' && v.status === 'requested' ? `<button class="chip on" data-ok="${v.id}">${t('Confirm')}</button><button class="chip" data-no="${v.id}">${t('Ask for another time')}</button>` : ''}
      ${role === 'patient' && v.status !== 'declined' && v.when.slice(0, 10) >= inZone(new Date(), d?.schedule?.zone ?? zone()).slice(0, 10) ? `<a class="chip on" href="#/prep/${v.id}">${t('Get ready')}</a>` : ''}
      ${v.status === 'confirmed' ? `<button class="chip" data-cal="${v.id}">${t('Add to calendar')}</button>` : ''}
      ${role === 'patient' && v.status === 'confirmed' ? `<a class="chip" href="#/pay/${v.did}">${t('Pay')}</a>` : ''}
      <a class="chip" href="${role === 'patient' ? '#/thread/' + v.did : `#/dthread/${v.pid}.${v.did}`}">${t('Message')}</a>${role === 'patient' ? `<button class="chip" data-drop="${v.id}">${t('Cancel visit')}</button>` : ''}</div></div>`; };
    app.innerHTML = `<h1>${t(role === 'patient' ? 'My visits' : 'Visit requests')}</h1>${role === 'patient' ? `<a class="primary" href="#/book">${t('Book a visit')}</a>` : ''}${all.map(card).join('') || `<div class="card mute">${t('Nothing coming up.')}</div>`}`;
    const set = async (id, status) => { const v = all.find(x => x.id === id); v.status = status; await put('visits', v); visits(role); };
    on('[data-ok]', 'click', el => set(el.dataset.ok, 'confirmed'));
    on('[data-no]', 'click', el => set(el.dataset.no, 'declined'));
    on('[data-cal]', 'click', el => { const v = all.find(x => x.id === el.dataset.cal); calendar(t(v.type), v.when); });
    on('[data-drop]', 'click', async el => { if (!confirm(t('Cancel this visit?'))) return; await setKV('visits', all.filter(x => x.id !== el.dataset.drop)); visits(role); });
  }

  async function pay(did) {
    const ds = await doctors(), d = ds.find(x => x.id === did) ?? ds.find(x => x.id === myDoc()) ?? ds[0];
    if (!d) return location.replace('#/doctors');
    const p = await current();
    payPage({ app, $, on, esc, t, toast, doctor: d, name: docName(d), patient: p, send: async text => { await post(p.id, d.id, 'patient', text); location.hash = '#/thread/' + d.id; } });
  }

  return { pay, patients, current, doctors, docName, profile, doctorList, doctorProfile, inboxMessages, thread, book, visits, post, setMe, myDoc, unread, list };
}
