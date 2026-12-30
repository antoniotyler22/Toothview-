// Patient profiles, doctor profiles, messages and visit requests. Stored on this device only.
import { VISITS, EMERGENCY } from './visits.js';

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
    const saved = await list('profiles'), names = (await allCases()).map(c => c.patient.trim()).filter(Boolean);
    let added = false;
    for (const name of names) if (!saved.some(p => same(p.name, name))) { saved.push({ id: uid(), name, lang: getLang() }); added = true; }
    if (added) await setKV('profiles', saved);
    return saved;
  }
  async function current() { const all = await patients(); return all.find(p => p.id === me()) ?? all[0] ?? null; }
  async function doctors() {
    let all = await getKV('doctors');
    if (!all) { all = [{ id: 'sample-doc', sample: true, name: 'Dr. Sample', title: 'DDS', specialty: 'General dentistry', practice: 'Sample Dental Office', phone: '', address: '', languages: 'English, Español', hours: 'Mon to Fri, 8 to 5', bio: 'Example profile. The dentist replaces this with their own.', services: Object.values(VISITS).flat() }]; await setKV('doctors', all); }
    return all;
  }
  const docName = d => d ? `${d.name}${d.title ? ', ' + d.title : ''}` : t('Dentist');
  const field = (id, label, value, type = 'text', extra = '') => `<label class="small mute" for="${id}">${t(label)}</label><input id="${id}" type="${type}" value="${esc(value)}" maxlength="200" ${extra}>`;
  const area = (id, label, value) => `<label class="small mute" for="${id}">${t(label)}</label><textarea id="${id}" rows="2" maxlength="600">${esc(value)}</textarea>`;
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
    <p class="mute small" style="margin-top:8px">${t('Test version: this stays on this device and is not encrypted. Do not enter real health information yet.')}</p>
    <h2>${t('More')}</h2><div class="row wrap"><a class="chip" href="#/family">♥ ${t('Family')}</a><a class="chip" href="#/doctors">${t('My dentist')}</a><a class="chip" href="#/progress">⇆ ${t('Progress')}</a><a class="chip" href="#/brush">◷ ${t('Brush')}</a></div>`;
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
    ${d.bio ? `<p class="small">${esc(d.sample ? t(d.bio) : d.bio)}</p>` : ''}<div class="small">${[['Languages', d.languages], ['Office hours', d.sample ? t(d.hours) : d.hours], ['Phone', d.phone], ['Address', d.address]].filter(x => x[1]).map(x => `<div><span class="mute">${t(x[0])}:</span> ${esc(x[1])}</div>`).join('')}</div>
    <details class="small" style="margin-top:6px"><summary>${t('Services offered')} (${d.services?.length ?? 0})</summary><p>${esc((d.services ?? []).map(t).join(' · '))}</p></details>`;

  async function doctorList() {
    const all = await doctors(), chosen = all.find(d => d.id === myDoc())?.id ?? all[0].id;
    app.innerHTML = `<h1>${t('My dentist')}</h1>${all.map(d => `<div class="card">${info(d)}<div class="row wrap" style="margin-top:8px"><button class="chip ${d.id === chosen ? 'on' : ''}" data-pick="${d.id}">${t(d.id === chosen ? 'My dentist' : 'Choose')}</button><a class="chip" href="#/thread/${d.id}">${t('Message')}</a><a class="chip" href="#/book/${d.id}">${t('Book a visit')}</a></div></div>`).join('')}`;
    on('[data-pick]', 'click', el => { setDoc(el.dataset.pick); doctorList(); });
  }

  const D_FIELDS = ['dname', 'title', 'specialty', 'practice', 'dphone', 'address', 'languages', 'hours', 'bio'];
  async function doctorProfile(id) {
    const all = await doctors(), d = id === 'new' ? { id: uid(), services: [] } : all.find(x => x.id === id) ?? all.find(x => x.id === myDoc()) ?? all[0];
    const val = k => d.sample ? '' : d[k] ?? '';
    app.innerHTML = `<h1>${t('Doctor profile')}</h1><div class="row wrap">${all.map(x => `<a class="chip ${x.id === d.id ? 'on' : ''}" href="#/me/${x.id}">${esc(x.name)}</a>`).join('')}<a class="chip" href="#/me/new">＋ ${t('Add a doctor')}</a></div>
    <div class="card">${field('dname', 'Full name', val('name'))}${field('title', 'Credentials (DDS, DMD)', val('title'))}${field('specialty', 'Specialty', val('specialty'))}${field('practice', 'Office name', val('practice'))}${field('dphone', 'Phone', val('phone'), 'tel')}${field('address', 'Address', val('address'))}${field('languages', 'Languages', val('languages'))}${field('hours', 'Office hours', val('hours'))}${area('bio', 'About you', val('bio'))}</div>
    <h2>${t('Services offered')}</h2>${Object.entries(VISITS).map(([g, items]) => `<p class="mute small" style="margin-top:10px">${t(g)}</p><div class="row wrap">${items.map(x => `<button class="chip ${d.services.includes(x) ? 'on' : ''}" data-svc="${esc(x)}">${t(x)}</button>`).join('')}</div>`).join('')}
    <button class="primary" id="save">${t('Save profile')}</button>`;
    const services = new Set(d.services);
    on('[data-svc]', 'click', el => { const v = el.dataset.svc; services.has(v) ? services.delete(v) : services.add(v); el.classList.toggle('on', services.has(v)); });
    on('#save', 'click', async () => {
      const v = read(D_FIELDS); if (!v.dname) return toast(t('Add your name first'));
      await put('doctors', { id: d.id, name: v.dname, title: v.title, specialty: v.specialty, practice: v.practice, phone: v.dphone, address: v.address, languages: v.languages, hours: v.hours, bio: v.bio, services: [...services] });
      setDoc(d.id); toast(t('Saved')); location.hash = '#/me/' + d.id;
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
    app.innerHTML = `<h1>${t('Messages')}</h1>${role === 'patient' && p ? `<p class="sub">${t('Writing as')} ${esc(p.name)}</p>` : ''}${rows.map(r => { const n = r.th ? unread(r.th, role) : 0, last = r.th?.messages.at(-1); return `<a class="card row between" href="${r.href}"><div><b>${esc(r.who)}</b><div class="mute small">${last ? esc(last.text.slice(0, 60)) : t('No messages yet')}</div></div>${n ? `<span class="badge urgent">${n}</span>` : ''}</a>`; }).join('') || `<div class="card mute">${t('Create your profile to send messages.')} <a class="ghost" href="#/profile/new">${t('New profile')}</a></div>`}`;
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
    <p class="mute small" style="margin-top:8px">${t('Test version: messages stay on this device until a secure server is added.')}</p>`;
    const send = async () => { const text = $('#msg').value.trim(); if (!text) return; await post(pid, did, role, text); thread(role, key); };
    on('#send', 'click', send);
    on('#msg', 'keydown', (el, e) => { if (e.key === 'Enter') send(); });
  }

  // Visit and surgery requests.
  const STATE = { requested: 'Requested', confirmed: 'Confirmed', declined: 'Needs a new time' };
  async function book(did) {
    const ds = await doctors(), ps = await patients(), p = await current();
    if (!p) { toast(t('Create your profile first')); return location.replace('#/profile/new'); }
    let doc = ds.find(d => d.id === did) ?? ds.find(d => d.id === myDoc()) ?? ds[0];
    const options = d => Object.entries(VISITS).map(([g, items]) => { const mine = items.filter(x => d.services.includes(x)); return mine.length ? `<optgroup label="${t(g)}">${mine.map(x => `<option value="${esc(x)}">${t(x)}</option>`).join('')}</optgroup>` : ''; }).join('');
    app.innerHTML = `<h1>${t('Book a visit')}</h1>
    <label class="small mute" for="who">${t('Patient')}</label><select id="who">${ps.map(x => `<option value="${x.id}" ${x.id === p.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
    <label class="small mute" for="doc">${t('Dentist')}</label><select id="doc">${ds.map(d => `<option value="${d.id}" ${d === doc ? 'selected' : ''}>${esc(docName(d))}</option>`).join('')}</select>
    <label class="small mute" for="type">${t('Type of appointment or surgery')}</label><select id="type"><option value="">${t('Choose one')}…</option>${options(doc)}</select>
    <p class="card small" id="urgent" hidden>${t('Severe swelling, fever, trouble breathing or swallowing: call 911 or go to an emergency room.')}</p>
    <label class="small mute" for="when">${t('Preferred date and time')}</label><input id="when" type="datetime-local">
    ${area('note', 'Anything the office should know?', '')}<button class="primary" id="ask">${t('Send request')}</button>`;
    on('#doc', 'change', el => { doc = ds.find(d => d.id === el.value); $('#type').innerHTML = `<option value="">${t('Choose one')}…</option>` + options(doc); });
    on('#type', 'change', el => $('#urgent').hidden = !EMERGENCY.includes(el.value));
    on('#ask', 'click', async () => {
      const type = $('#type').value, when = $('#when').value;
      if (!type) return toast(t('Choose the type of visit'));
      if (!when || new Date(when) < new Date()) return toast(t('Pick a future time'));
      await put('visits', { id: uid(), pid: $('#who').value, did: doc.id, type, when, note: $('#note').value.trim(), status: 'requested', made: Date.now() });
      setMe($('#who').value); toast(t('Request sent')); location.hash = '#/visits';
    });
  }

  async function visits(role) {
    const ps = await patients(), ds = await doctors(), all = (await list('visits')).sort((a, b) => a.when.localeCompare(b.when));
    const card = v => { const p = ps.find(x => x.id === v.pid), d = ds.find(x => x.id === v.did); return `<div class="card"><div class="row between"><b>${t(v.type)}</b><span class="badge ${v.status === 'confirmed' ? 'done' : v.status === 'declined' ? 'urgent' : 'soon'}">${t(STATE[v.status])}</span></div>
      <div class="small">${stamp(v.when)}</div><div class="mute small">${esc(role === 'patient' ? `${p?.name ?? ''} · ${docName(d)}` : p?.name ?? '')}${v.note ? ' · ' + esc(v.note) : ''}</div>
      ${role === 'dentist' && p?.allergies ? `<div class="small" style="color:var(--bad)">⚠ ${t('Allergies')}: ${esc(p.allergies)}</div>` : ''}
      <div class="row wrap" style="margin-top:8px">${role === 'dentist' && v.status === 'requested' ? `<button class="chip on" data-ok="${v.id}">${t('Confirm')}</button><button class="chip" data-no="${v.id}">${t('Ask for another time')}</button>` : ''}
      ${v.status === 'confirmed' ? `<button class="chip" data-cal="${v.id}">${t('Add to calendar')}</button>` : ''}
      <a class="chip" href="${role === 'patient' ? '#/thread/' + v.did : `#/dthread/${v.pid}.${v.did}`}">${t('Message')}</a>${role === 'patient' ? `<button class="chip" data-drop="${v.id}">${t('Cancel visit')}</button>` : ''}</div></div>`; };
    app.innerHTML = `<h1>${t(role === 'patient' ? 'My visits' : 'Visit requests')}</h1>${role === 'patient' ? `<a class="primary" href="#/book">${t('Book a visit')}</a>` : ''}${all.map(card).join('') || `<div class="card mute">${t('Nothing coming up.')}</div>`}`;
    const set = async (id, status) => { const v = all.find(x => x.id === id); v.status = status; await put('visits', v); visits(role); };
    on('[data-ok]', 'click', el => set(el.dataset.ok, 'confirmed'));
    on('[data-no]', 'click', el => set(el.dataset.no, 'declined'));
    on('[data-cal]', 'click', el => { const v = all.find(x => x.id === el.dataset.cal); calendar(t(v.type), v.when); });
    on('[data-drop]', 'click', async el => { if (!confirm(t('Cancel this visit?'))) return; await setKV('visits', all.filter(x => x.id !== el.dataset.drop)); visits(role); });
  }

  return { patients, current, doctors, docName, profile, doctorList, doctorProfile, inboxMessages, thread, book, visits, post, setMe, myDoc, unread, list };
}
