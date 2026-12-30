import { allCases, getCase, saveCase, deleteCase } from './db.js';
import { SHOTS, guide } from './shots.js';
import { prepare, loadImage, render, MODES } from './image.js';
import { loadDemo } from './demo.js';
import { t, getLang, setLang } from './i18n.js';
import { startCamera, stopCamera } from './camera.js';
import { TRACKS, PROCEDURES, WEAR, DECISIONS, trackLine, visitNote } from './tracks.js';
import { calendar, recorder, inviteLink, readInvite } from './media.js';

const app = document.querySelector('#app'), tabs = document.querySelector('#tabs');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const date = d => new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const toast = m => { const el = document.querySelector('#toast'); el.textContent = m; el.classList.add('on'); clearTimeout(el.timer); el.timer = setTimeout(() => el.classList.remove('on'), 2600); };
const $ = s => app.querySelector(s), $$ = s => [...app.querySelectorAll(s)];
const on = (sel, ev, fn) => $$(sel).forEach(el => el.addEventListener(ev, e => fn(el, e)));
const FINDINGS = { cavity: ['Possible cavity', '#ff6b7d'], crack: ['Crack / chip', '#c58bff'], gum: ['Gum inflammation', '#ff8a3d'], plaque: ['Plaque / tartar', '#ffd93d'], stain: ['Stain', '#b98a5b'], wear: ['Enamel wear', '#5ab8ff'], filling: ['Filling / crown issue', '#3ee6c4'], other: ['Other', '#d7ddee'] };
const SYMPTOMS = ['Cold sensitivity', 'Hot sensitivity', 'Hurts to chew', 'Bleeding gums', 'Swelling', 'Fever', 'Knocked or broken tooth', 'Bad breath'];
const shotName = id => tr(SHOTS.find(s => s.id === id)?.name ?? id);
const urgency = c => c.symptoms.some(s => ['Swelling', 'Fever', 'Knocked or broken tooth'].includes(s)) || c.pain >= 7 ? ['urgent', 'Urgent'] : c.pain >= 4 || c.symptoms.length > 1 ? ['soon', 'Soon'] : ['', 'Routine'];
const status = c => c.status === 'reviewed' ? `<span class="badge done">${tr('Reviewed')}</span>` : `<span class="badge">${tr('Waiting')}</span>`;
let role = 'patient', draft = null, timer = null, rec = null, kid = false, urls = [];
const blobUrl = b => { const u = URL.createObjectURL(b); urls.push(u); return u; };
const tr = s => role === 'dentist' ? s : t(s);
const RECALL_DAYS = { 'Within 48 hours': 2, 'Within 2 weeks': 14, '3 months': 91, '6 months': 182 };
const dueAt = c => c.recall ? (c.reviewedAt ?? c.created) + RECALL_DAYS[c.recall] * 864e5 : null;
const when = d => new Date(d).toLocaleString(role === 'patient' && getLang() === 'es' ? 'es' : undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const newDraft = () => ({ id: crypto.randomUUID(), patient: '', teeth: [], pain: 0, symptoms: [], note: '', photos: {}, marks: [], reply: '', recall: '', status: 'new', messages: [], draw: [], plan: [], slots: [], booked: null, video: null, voice: null, lang: getLang(), kid, shot: 'front', track: 'check', tray: '', wear: '', procedure: '', day: '', decision: '' });

const caseCard = (c, href) => `<a class="card row between" href="${href}">
  <div class="row"><img class="thumb" style="width:84px" src="${Object.values(c.photos)[0]?.src}" alt="">
  <div><b>${esc(role === 'dentist' ? c.patient : date(c.created))}</b><div class="mute small">${role === 'dentist' ? date(c.created) + ' · ' : ''}${Object.keys(c.photos).length} photos${c.track && c.track !== 'check' ? ' · ' + tr(TRACKS[c.track]) : ''}${c.demo ? ' · sample' : ''}</div></div></div>
  <div style="text-align:right">${role === 'dentist' && c.status !== 'reviewed' ? `<span class="badge ${urgency(c)[0]}">${urgency(c)[1]}</span>` : status(c)}</div></a>`;

async function home() {
  const cases = await allCases(), due = cases.find(c => c.status === 'reviewed' && dueAt(c) && dueAt(c) <= Date.now() + 14 * 864e5);
  app.innerHTML = `<div class="card lead"><h1>${t('Show your dentist every detail.')}</h1><p class="sub">${t('Guided photos, sent in about two minutes.')}</p>
  <a class="primary" href="#/new">${t('Start a photo check')}</a></div>
  <img class="hero" src="smile.svg" alt="" width="1026" height="570">
  <div class="row wrap" style="margin-top:10px"><button class="chip ${kid ? 'on' : ''}" id="kid" aria-pressed="${kid}">★ ${t('Kid mode')}</button><a class="chip" href="#/kit">${t('Photo kit and tips')}</a></div>
  ${due ? `<a class="card" href="#/result/${due.id}"><b>${t('Time for your recheck')}</b><div class="mute small">${date(dueAt(due))}</div></a>` : ''}
  <h2>${t('Your checks')}</h2>${cases.map(c => caseCard(c, '#/result/' + c.id)).join('') || `<div class="card mute">${t('Nothing yet.')} <button class="ghost" id="demo">${t('Load sample data')}</button></div>`}
  <p class="mute small" style="margin-top:16px">${t('Severe swelling, fever, trouble breathing or swallowing: call 911 or go to an emergency room.')}</p>`;
  on('#demo', 'click', async b => { b.disabled = true; await loadDemo(); route(); });
  on('#kid', 'click', () => { kid = !kid; if (draft) draft.kid = kid; home(); });
}

function kit() {
  app.innerHTML = `<h1>${t('Photo kit and tips')}</h1>${['Cheek retractors (or two clean spoons)', 'Small dental mirror, warmed so it does not fog', 'Bright light in front of you', 'A helper, or your phone on a stand', 'Rinse with water first', 'Use the back camera', 'Wash tools before and after'].map(x => `<label class="card"><input type="checkbox">${t(x)}</label>`).join('')}<a class="primary" href="#/new">${t('Start a photo check')}</a>`;
}

function invited(code) {
  const v = readInvite(code); if (!v) return location.replace('#/');
  setLang(v.lang); kid = v.kid; draft = newDraft(); if (v.tooth) draft.teeth = [v.tooth]; if (TRACKS[v.track]) draft.track = v.track; draft.invited = true;
  location.replace('#/new');
}

function symptoms() {
  draft ??= newDraft();
  const row = (from, to) => Array.from({ length: 16 }, (_, i) => from + i * to).map(n => `<button data-tooth="${n}" class="${draft.teeth.includes(n) ? 'on' : ''}">${n}</button>`).join('');
  app.innerHTML = `<p class="mute small">${t('Step')} 1 / 3</p>${draft.invited ? `<div class="card small">${t('Your dentist asked for this check.')}</div>` : ''}<h1>${t("What's going on?")}</h1>
  <input id="name" placeholder="${t(draft.kid ? "Child's name" : 'Your name')}" maxlength="80" value="${esc(draft.patient)}">
  <h2>${t('Type of check')}</h2><div class="row wrap">${Object.entries(TRACKS).map(([k, l]) => `<button class="chip ${draft.track === k ? 'on' : ''}" data-track="${k}">${t(l)}</button>`).join('')}</div>
  ${draft.track === 'aligner' ? `<input id="tray" type="number" min="1" max="99" placeholder="${t('Tray number')}" value="${esc(draft.tray)}"><select id="wear"><option value="">${t('Daily wear')}…</option>${WEAR.map(x => `<option value="${x}" ${draft.wear === x ? 'selected' : ''}>${t(x)}</option>`).join('')}</select>` : ''}
  ${draft.track === 'healing' ? `<select id="procedure"><option value="">${t('Procedure')}…</option>${PROCEDURES.map(x => `<option value="${x}" ${draft.procedure === x ? 'selected' : ''}>${t(x)}</option>`).join('')}</select><input id="day" type="number" min="0" max="60" placeholder="${t('Days since the procedure')}" value="${esc(draft.day)}">` : ''}
  <h2>${t('Which teeth?')} <span class="mute small">${t('optional')}</span></h2><p class="mute small">${t('Upper, right to left')}</p><div class="teeth">${row(1, 1)}</div><p class="mute small" style="margin-top:8px">${t('Lower, right to left')}</p><div class="teeth">${row(32, -1)}</div>
  <h2>${t('Pain')}: <span id="pv">${draft.pain}</span>/10</h2><input type="range" id="pain" min="0" max="10" value="${draft.pain}">
  <h2>${t('Symptoms')}</h2><div class="row wrap">${SYMPTOMS.map(x => `<button class="chip ${draft.symptoms.includes(x) ? 'on' : ''}" data-s="${x}">${t(x)}</button>`).join('')}</div>
  <textarea id="note" rows="3" maxlength="1000" placeholder="${t('Anything else?')}">${esc(draft.note)}</textarea>
  <button class="primary" id="next">${t('Next: take photos')}</button>`;
  on('#name', 'input', el => draft.patient = el.value);
  on('[data-track]', 'click', el => { draft.track = el.dataset.track; const top = scrollY; symptoms(); scrollTo(0, top); });
  on('#tray,#day', 'input', el => draft[el.id] = el.value);
  on('#wear,#procedure', 'change', el => draft[el.id] = el.value);
  on('#note', 'input', el => draft.note = el.value);
  on('#pain', 'input', el => $('#pv').textContent = draft.pain = +el.value);
  const toggle = (list, v, el) => { const i = list.indexOf(v); i < 0 ? list.push(v) : list.splice(i, 1); el.classList.toggle('on'); };
  on('[data-tooth]', 'click', el => toggle(draft.teeth, +el.dataset.tooth, el));
  on('[data-s]', 'click', el => toggle(draft.symptoms, el.dataset.s, el));
  on('#next', 'click', () => { if (!draft.patient.trim()) return toast(t('Add your name first')); location.hash = '#/capture'; });
}

function capture() {
  if (!draft) return location.replace('#/new');
  stopCamera();
  const s = SHOTS.find(x => x.id === draft.shot), p = draft.photos[s.id];
  const main = SHOTS.filter(x => !x.optional), got = main.filter(x => draft.photos[x.id]).length, ready = got === main.length;
  app.innerHTML = `<p class="mute small">${t('Step')} 2 / 3 · ${t('rinse first, face a bright light')}</p>
  ${draft.kid ? `<div class="stars" aria-label="${got} ${t('stars')}">${'★'.repeat(got)}<span>${'★'.repeat(main.length - got)}</span></div><p class="small">${t(got ? 'Great job!' : 'Big smile!')}</p>` : ''}
  <h1>${t(s.name)}</h1><p class="sub">${t(s.tip)}</p>
  <div id="view">${p ? `<img class="guide" src="${p.src}" alt="">` : `<div class="guide">${guide(s.id)}</div>`}</div>
  ${p ? `<p class="small" style="margin-top:6px;color:var(${p.quality.issues.length ? '--warn' : '--accent'})">${p.quality.issues.length ? '⚠ ' + p.quality.issues.map(t).join(' · ') + '. ' + t('Retake if you can.') : '✓ ' + t('Sharp and well lit')} <span class="mute">(${p.w}×${p.h})</span></p>` : ''}
  <label class="primary">${t(p ? 'Retake' : 'Take photo')} (${t('full resolution')})<input type="file" accept="image/*" capture="environment" id="file" hidden></label>
  <div class="row wrap" style="margin-top:8px"><button class="ghost" id="livebtn">${t('Live guide and auto-capture')}</button><label class="ghost">${t('Upload from library')}<input type="file" accept="image/*" id="lib" hidden></label></div>
  <h2>${t('Your photos')}</h2><div class="grid">${SHOTS.map(x => `<button class="shot ${x.id === s.id ? 'on' : ''}" data-shot="${x.id}">${draft.photos[x.id] ? `<b>✓</b><img src="${draft.photos[x.id].src}" alt="${t(x.name)}">` : t(x.name) + (x.optional ? '<br>' + t('(optional)') : '')}</button>`).join('')}</div>
  <button class="primary" id="review" ${ready ? '' : 'disabled'}>${t(ready ? 'Review and send' : 'Take the 5 main photos to continue')}</button>`;
  const take = async source => {
    try {
      draft.photos[s.id] = await prepare(source);
      stopCamera();
      if (!draft.photos[s.id].quality.issues.length) draft.shot = SHOTS.find(x => !x.optional && !draft.photos[x.id])?.id ?? s.id;
      capture();
    } catch { toast(t("Couldn't read that photo. Try a JPEG.")); }
  };
  on('#file,#lib', 'change', el => el.files[0] && take(el.files[0]));
  on('[data-shot]', 'click', el => { draft.shot = el.dataset.shot; capture(); });
  on('#review', 'click', () => location.hash = '#/send');
  on('#livebtn', 'click', async () => {
    const box = $('#view'), name = draft.patient, previous = (await allCases()).find(c => c.patient === name && c.photos[s.id])?.photos[s.id];
    if (box.isConnected) startCamera({ box, shotId: s.id, previous, take, toast, forceAuto: draft.kid });
  });
}

function send() {
  if (!draft) return location.replace('#/new');
  app.innerHTML = `<p class="mute small">${t('Step')} 3 / 3</p><h1>${t('Ready to send')}</h1>
  <div class="grid">${Object.entries(draft.photos).map(([id, p]) => `<div><img class="thumb" src="${p.src}" alt=""><div class="mute small">${shotName(id)}</div></div>`).join('')}</div>
  <div class="card"><b>${esc(draft.patient)}</b><div class="mute small">${t('Teeth')}: ${draft.teeth.join(', ') || t('none picked')} · ${t('Pain')} ${draft.pain}/10<br>${esc(draft.symptoms.map(t).join(', ') || t('No symptoms picked'))}</div></div>
  <label class="card">＋ ${t('Add a short video')} <span class="mute small">${t('slow sweep of your teeth')}</span><input type="file" accept="video/*" capture="environment" id="video" hidden></label>
  <button class="card" id="voice" style="width:100%;text-align:left">${rec?.state === 'recording' ? '■ ' + t('Stop recording') : '● ' + t('Record a voice note')}</button>
  ${media(draft)}${draft.video || draft.voice ? `<button class="ghost" id="nomedia">${t('Remove')}</button>` : ''}
  <label class="card small"><input type="checkbox" id="ok">${t('I agree to share these photos with my dentist. This is not an emergency service or a diagnosis.')}</label>
  <button class="primary" id="go" disabled>${t('Send to dentist')}</button>`;
  on('#video', 'change', el => { const f = el.files[0]; if (!f) return; if (f.size > 50e6) return toast(t('Video is too large (50 MB max)')); draft.video = f; send(); });
  on('#voice', 'click', async el => {
    if (rec?.state === 'recording') return rec.stop();
    const d = draft;
    try { rec = await recorder(b => { d.voice = b; if (draft === d && location.hash === '#/send') send(); }); el.textContent = '■ ' + t('Stop recording'); }
    catch { toast(t('Microphone not available')); }
  });
  on('#nomedia', 'click', () => { draft.video = draft.voice = null; send(); });
  on('#ok', 'change', el => $('#go').disabled = !el.checked);
  on('#go', 'click', async b => {
    if (rec?.state === 'recording') rec.stop();
    b.disabled = true;
    const { shot, invited, ...c } = draft;
    try { await saveCase({ ...c, created: Date.now() }); } catch { b.disabled = false; return toast(t('Could not save. Free up space and retry.')); }
    draft = null; toast(t('Sent')); location.hash = '#/result/' + c.id;
  });
}
const media = c => `${c.video ? `<video class="guide" controls playsinline src="${blobUrl(c.video)}" style="margin-top:10px"></video>` : ''}${c.voice ? `<audio controls src="${blobUrl(c.voice)}" style="width:100%;margin-top:10px"></audio>` : ''}`;

// Zoomable photo with numbered pins. onTap(x, y) gets 0..1 coordinates.
async function viewer(box, photo, marks, onTap, ink = () => [], onDraw) {
  box.innerHTML = `<div class="stage"><div class="inner"><canvas></canvas><svg class="ink" viewBox="0 0 100 100" preserveAspectRatio="none"></svg><div class="pins"></div></div></div>
    <div class="row between noprint" style="margin-top:6px"><span class="mute small">${onTap ? 'Tap to mark · ' : ''}${tr('pinch or drag to zoom')}</span><span class="row"><button class="ghost" data-z="-1">−</button><button class="ghost" data-z="1">+</button></span></div>`;
  const stage = box.querySelector('.stage'), inner = box.querySelector('.inner'), canvas = box.querySelector('canvas'), img = await loadImage(photo.src);
  render(canvas, img, 'normal');
  let z = 1, x = 0, y = 0, moved = 0, gap = 0, pen = false, line = null; const pts = new Map();
  const norm = ([px, py]) => [(px - x) / z / stage.clientWidth, (py - y) / z / stage.clientHeight];
  const paint = () => box.querySelector('.ink').innerHTML = [...ink(), ...(line ? [line] : [])].map(l => `<polyline points="${l.map(p => (p[0] * 100).toFixed(2) + ',' + (p[1] * 100).toFixed(2)).join(' ')}"/>`).join('');
  const draw = () => {
    x = Math.min(0, Math.max(stage.clientWidth * (1 - z), x)); y = Math.min(0, Math.max(stage.clientHeight * (1 - z), y));
    inner.style.transform = `translate(${x}px,${y}px) scale(${z})`; paint();
    box.querySelector('.pins').innerHTML = marks().map(m => `<div class="pin" style="left:${m.x * 100}%;top:${m.y * 100}%;--c:${FINDINGS[m.type][1]};transform:scale(${1 / z})">${m.n}</div>`).join('');
  };
  const zoom = (to, cx = stage.clientWidth / 2, cy = stage.clientHeight / 2) => { to = Math.min(8, Math.max(1, to)); x = cx - (cx - x) * to / z; y = cy - (cy - y) * to / z; z = to; draw(); };
  const local = e => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  stage.onpointerdown = e => { stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, local(e)); if (pts.size === 1) moved = 0; gap = 0; line = pen && pts.size === 1 ? [norm(local(e))] : null; };
  stage.onpointermove = e => {
    const old = pts.get(e.pointerId); if (!old) return;
    const now = local(e); pts.set(e.pointerId, now);
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(z * d / gap, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); gap = d; moved = 99; }
    else if (line) { line.push(norm(now)); paint(); }
    else { moved += Math.hypot(now[0] - old[0], now[1] - old[1]); x += now[0] - old[0]; y += now[1] - old[1]; draw(); }
  };
  stage.onpointerup = e => {
    const [px, py] = local(e); pts.delete(e.pointerId); gap = 0;
    if (line) { if (line.length > 2) onDraw(line); line = null; draw(); }
    else if (onTap && moved < 8 && !pts.size) { onTap((px - x) / z / stage.clientWidth, (py - y) / z / stage.clientHeight); draw(); }
  };
  stage.onpointercancel = e => { pts.delete(e.pointerId); line = null; draw(); };
  box.querySelectorAll('[data-z]').forEach(b => b.onclick = () => zoom(b.dataset.z > 0 ? z * 1.6 : z / 1.6));
  draw();
  return { draw, mode: m => render(canvas, img, m), pen: on => pen = on };
}

const numbered = (c, shot) => c.marks.map((m, i) => ({ ...m, n: i + 1 })).filter(m => m.shot === shot);
const markList = (c, edit) => c.marks.map((m, i) => `<div class="card row between" style="--c:${FINDINGS[m.type][1]}"><div class="row"><span class="dot"></span><div><b>${i + 1}. ${tr(FINDINGS[m.type][0])}${m.tooth ? ' · #' + m.tooth : ''}</b><div class="mute small">${shotName(m.shot)}${m.note ? ' · ' + esc(m.note) : ''}</div></div></div>${edit ? `<button class="ghost" data-del="${i}" aria-label="Remove mark">✕</button>` : ''}</div>`).join('');
const strip = (c, cur) => `<div class="row" style="overflow-x:auto;margin-top:8px">${Object.entries(c.photos).map(([id, p]) => `<button data-photo="${id}" class="shot ${id === cur ? 'on' : ''}" style="flex:0 0 76px"><img src="${p.src}" alt="${shotName(id)}"></button>`).join('')}</div>`;
const messages = c => `<h2>${tr('Messages')}</h2>${c.messages.map(m => `<div class="card small"><b>${m.from === 'dentist' ? tr('Dentist') : esc(c.patient)}</b> <span class="mute">${date(m.at)}</span><br>${esc(m.text)}</div>`).join('')}<div class="row noprint"><input id="msg" placeholder="${tr('Write a message')}" maxlength="1000"><button class="ghost" id="sendmsg">${tr('Send')}</button></div>`;
const bindMessages = (c, redraw) => on('#sendmsg', 'click', async () => { const text = $('#msg').value.trim(); if (!text) return; c.messages.push({ from: role, text, at: Date.now() }); await saveCase(c); redraw(); });

async function result(id, cur) {
  const c = await getCase(id); if (!c) return location.replace('#/');
  cur ??= c.marks[0]?.shot ?? Object.keys(c.photos)[0];
  const plan = c.plan ?? [], slots = c.slots ?? [], due = dueAt(c);
  app.innerHTML = `<div class="row between"><h1>${date(c.created)}</h1>${status(c)}</div>
  ${c.status === 'reviewed' ? `<div class="card"><b>${t("Dentist's notes")}</b><p>${esc(c.reply)}</p>${c.recall ? `<p class="mute small">${t('Next visit')}: ${t(c.recall)}</p><button class="ghost noprint" id="remind">${t('Remind me')}</button>` : ''}</div>` : `<p class="sub">${t('Your dentist has not reviewed this yet.')}</p>`}
  ${c.status === 'reviewed' && (plan.length || slots.length) ? `<h2>${t('Your plan')}</h2>${plan.map(p => `<div class="card row between"><span>${esc(p.what)}</span><span class="mute small">${p.cost ? t('Estimate') + ': ' + esc(p.cost) : ''}</span></div>`).join('')}
    ${c.booked ? `<div class="card"><span class="badge done">${t('Booked')}</span> ${when(c.booked)}<br><button class="ghost" id="ics" style="margin-top:8px">${t('Add to calendar')}</button></div>` : slots.length ? `<p class="small" style="margin-top:10px">${t('Pick a time')}</p><div class="row wrap">${slots.map(x => `<button class="chip" data-slot="${esc(x)}">${when(x)}</button>`).join('')}</div>` : ''}` : ''}
  ${trackLine(c) ? `<div class="card small">${esc(trackLine(c, t))}${c.decision ? `<p><span class="badge ${c.decision === DECISIONS.healing[2] ? 'urgent' : 'done'}">${t(c.decision)}</span></p>` : ''}<button class="ghost noprint" id="nextcheck" style="margin-top:8px">${t('Remind me of my next check-in')}</button></div>` : ''}
  <div id="viewer"></div>${strip(c, cur)}${markList(c)}${media(c)}
  ${c.booked ? '' : `<button class="primary noprint" id="appt">${t('Request an appointment')}</button>`}
  <div class="row noprint" style="margin-top:8px"><button class="ghost" id="pdf">${t('Save as PDF')}</button><button class="ghost" id="del">${t('Delete')}</button></div>
  ${messages(c)}`;
  await viewer($('#viewer'), c.photos[cur], () => numbered(c, cur), null, () => (c.draw ?? []).filter(d => d.shot === cur).map(d => d.pts));
  on('[data-photo]', 'click', el => result(id, el.dataset.photo));
  on('#pdf', 'click', () => print());
  on('#remind', 'click', () => calendar('Dental recheck', Math.max(due, Date.now() + 864e5)));
  on('#nextcheck', 'click', () => calendar(t(TRACKS[c.track]), c.created + (c.track === 'aligner' ? 7 : 2) * 864e5));
  on('[data-slot]', 'click', async el => { c.booked = el.dataset.slot; await saveCase(c); result(id, cur); });
  on('#ics', 'click', () => calendar('Dentist appointment', c.booked));
  on('#appt', 'click', async () => { c.messages.push({ from: 'patient', text: t('I would like to book an appointment.'), at: Date.now() }); await saveCase(c); toast(t('Request added')); result(id, cur); });
  on('#del', 'click', async () => { if (confirm(t('Delete this check and its photos?'))) { await deleteCase(id); location.hash = '#/'; } });
  bindMessages(c, () => result(id, cur));
}

const TEMPLATES = {
  en: ['Looks healthy. Keep it up and see us at your next regular visit.', 'I see an area to check in person. Please book a visit.', 'Your gums look irritated. Brush gently along the gum line and floss daily; we will recheck.'],
  es: ['Se ve sano. Sigue así y nos vemos en tu próxima visita.', 'Veo una zona que debo revisar en persona. Por favor pide una cita.', 'Tus encías se ven irritadas. Cepilla suavemente la línea de la encía y usa hilo cada día; lo revisaremos.'],
};
const custom = () => { try { return JSON.parse(localStorage.getItem('tv-templates')) ?? []; } catch { return []; } };

function invite() {
  app.innerHTML = `<h1>Invite a patient</h1><p class="sub">The link holds no name or health details.</p>
  <select id="itooth"><option value="0">Any tooth</option>${Array.from({ length: 32 }, (_, i) => `<option value="${i + 1}">Tooth ${i + 1}</option>`).join('')}</select>
  <select id="itrack">${Object.entries(TRACKS).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>
  <select id="ilang"><option value="en">English</option><option value="es">Español</option></select>
  <label class="card"><input type="checkbox" id="ikid">Child (parent takes the photos)</label>
  <div class="card small" id="link" style="word-break:break-all;color:var(--accent)"></div>
  <button class="primary" id="share">Share link</button><a class="ghost" id="sms" style="margin-top:8px">Text it</a> <a class="ghost" id="open">Preview</a>`;
  let url;
  const update = () => {
    const v = { tooth: $('#itooth').value, lang: $('#ilang').value, kid: $('#ikid').checked, track: $('#itrack').value }; url = inviteLink(v);
    $('#link').textContent = url; $('#open').href = new URL(url).hash;
    $('#sms').href = 'sms:?&body=' + encodeURIComponent((v.lang === 'es' ? 'Tu dentista pide unas fotos: ' : 'Your dentist would like a photo check: ') + url);
  };
  on('select,#ikid', 'change', update); update();
  on('#share', 'click', async () => { try { navigator.share ? await navigator.share({ url }) : (await navigator.clipboard.writeText(url), toast('Link copied')); } catch {} });
}

async function office() {
  const cases = await allCases(), done = cases.filter(c => c.reviewedAt), hrs = done.map(c => (c.reviewedAt - c.created) / 36e5).sort((a, b) => a - b);
  const median = hrs.length ? (hrs[(hrs.length - 1) >> 1] + hrs[hrs.length >> 1]) / 2 : null;
  const due = cases.filter(c => c.recall && !c.booked && dueAt(c) <= Date.now() + 30 * 864e5);
  const stat = (n, l) => `<div class="card"><div class="stat">${n}</div><div class="mute small">${l}</div></div>`;
  app.innerHTML = `<h1>Office numbers</h1><div class="two">${stat(cases.length, 'Checks received')}${stat(cases.filter(c => c.status !== 'reviewed').length, 'Waiting')}${stat(median === null ? '—' : median < 1 ? '<1 h' : Math.round(median) + ' h', 'Typical reply time')}${stat(cases.filter(c => c.booked).length, 'Visits booked')}</div>
  <h2>Rechecks due in 30 days</h2>${due.map(c => `<div class="card row between"><div><b>${esc(c.patient)}</b><div class="mute small">${date(dueAt(c))}</div></div><a class="ghost" href="sms:?&body=${encodeURIComponent(c.lang === 'es' ? 'Toca su revisión dental. Llámenos para programarla.' : 'You are due for a dental recheck. Call us to schedule.')}">Text reminder</a></div>`).join('') || '<div class="card mute">None.</div>'}`;
}

async function inbox() {
  const cases = await allCases(), rank = c => c.status === 'reviewed' ? 3 : { urgent: 0, soon: 1, '': 2 }[urgency(c)[0]];
  cases.sort((a, b) => rank(a) - rank(b));
  app.innerHTML = `<h1>Inbox</h1><p class="sub">${cases.filter(c => c.status !== 'reviewed').length} waiting · most urgent first</p>${cases.map(c => caseCard(c, '#/case/' + c.id)).join('') || '<div class="card mute">No cases yet. <button class="ghost" id="demo">Load sample data</button></div>'}`;
  on('#demo', 'click', async b => { b.disabled = true; await loadDemo(); route(); });
}

let ui = { id: null };
async function review(id) {
  const c = await getCase(id); if (!c) return location.replace('#/inbox');
  if (ui.id !== id) ui = { id, shot: Object.keys(c.photos)[0], type: 'cavity', tooth: '', mode: 'normal', pen: false };
  c.draw ??= []; c.plan ??= []; c.slots ??= [];
  app.innerHTML = `<div class="row between"><h1>${esc(c.patient)}</h1><span class="badge ${urgency(c)[0]}">${urgency(c)[1]}</span></div>
  <div class="card small">Pain ${c.pain}/10 · Teeth ${c.teeth.join(', ') || '—'}<br>${esc(c.symptoms.join(', ') || 'No symptoms picked')}${c.note ? '<br>“' + esc(c.note) + '”' : ''}</div>
  ${trackLine(c) ? `<div class="card small"><b>${TRACKS[c.track]}</b><br>${esc(trackLine(c))}<div class="row wrap" style="margin-top:8px">${DECISIONS[c.track].map(d => `<button class="chip ${c.decision === d ? 'on' : ''}" data-decide="${d}">${d}</button>`).join('')}</div></div>` : ''}
  <div class="row wrap" style="margin-top:10px">${MODES.map(([v, l]) => `<button class="chip ${ui.mode === v ? 'on' : ''}" data-mode="${v}">${l}</button>`).join('')}</div>
  <p class="mute small" style="margin-top:4px">View modes recolor the photo to help you look. They do not diagnose.</p>
  <div id="viewer"></div><div class="row" style="margin-top:6px"><button class="chip ${ui.pen ? 'on' : ''}" id="pen" aria-pressed="${ui.pen}">✎ Circle</button><button class="chip" id="undo">Undo circle</button></div>${strip(c, ui.shot)}${media(c)}
  <h2>Mark as</h2><div class="row wrap">${Object.entries(FINDINGS).map(([k, [l, col]]) => `<button class="chip ${ui.type === k ? 'on' : ''}" data-type="${k}"><span style="color:${col}">●</span> ${l}</button>`).join('')}</div>
  <div class="row"><select id="tooth"><option value="">Tooth # (optional)</option>${Array.from({ length: 32 }, (_, i) => `<option ${ui.tooth == i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}</select><input id="mnote" placeholder="Note for next mark" maxlength="200" value="${esc(ui.note)}"></div>
  <div id="marks">${markList(c, true)}</div>
  <h2>Reply to patient ${c.lang === 'es' ? '<span class="badge">Spanish speaker</span>' : ''}</h2><div class="row wrap">${[...TEMPLATES[c.lang === 'es' ? 'es' : 'en'], ...custom()].map((x, i) => `<button class="chip" data-tpl="${i}" title="${esc(x)}">${esc(x.slice(0, 28))}…</button>`).join('')}<button class="chip" id="savetpl">＋ Save reply</button></div><textarea id="reply" rows="4" maxlength="2000" placeholder="What you see and what to do next">${esc(c.reply)}</textarea>
  <select id="recall">${['', 'Within 48 hours', 'Within 2 weeks', '3 months', '6 months'].map(r => `<option value="${r}" ${c.recall === r ? 'selected' : ''}>${r || 'Next visit…'}</option>`).join('')}</select>
  <h2>Treatment plan</h2>${c.plan.map((p, i) => `<div class="card row between"><span>${esc(p.what)} <span class="mute small">${esc(p.cost)}</span></span><button class="ghost" data-unplan="${i}" aria-label="Remove">✕</button></div>`).join('')}
  <div class="row"><input id="what" placeholder="Treatment" maxlength="120"><input id="cost" placeholder="Estimate" maxlength="30" style="max-width:110px"><button class="ghost" id="addplan">Add</button></div>
  <div class="row wrap" style="margin-top:10px">${c.slots.map((x, i) => `<button class="chip" data-unslot="${i}">${when(x)} ✕</button>`).join('')}</div>
  <div class="row"><input type="datetime-local" id="slot" aria-label="Appointment time"><button class="ghost" id="addslot">Offer time</button></div>${c.booked ? `<p><span class="badge done">Booked</span> ${when(c.booked)}</p>` : ''}
  <h2>Visit note for billing</h2><select id="evalcode" aria-label="Evaluation code"><option>D0170</option><option>D0140</option><option>D0171</option></select><button class="ghost" id="copynote" style="margin-top:8px">Copy visit note</button>
  <button class="primary" id="finish">Send review</button>${messages(c)}`;
  const v = await viewer($('#viewer'), c.photos[ui.shot], () => numbered(c, ui.shot), async (x, y) => {
    c.marks.push({ shot: ui.shot, x, y, type: ui.type, tooth: ui.tooth, note: $('#mnote').value.trim() });
    $('#mnote').value = ui.note = '';
    await saveCase(c); list();
  }, () => c.draw.filter(d => d.shot === ui.shot).map(d => d.pts), async pts => { c.draw.push({ shot: ui.shot, pts }); await saveCase(c); });
  v.mode(ui.mode); v.pen(ui.pen);
  const list = () => { $('#marks').innerHTML = markList(c, true); on('[data-del]', 'click', async el => { c.marks.splice(+el.dataset.del, 1); await saveCase(c); list(); v.draw(); }); };
  list();
  const pick = (attr, key, el) => { ui[key] = el.dataset[attr]; $$(`[data-${attr}]`).forEach(b => b.classList.toggle('on', b === el)); };
  on('[data-mode]', 'click', el => { pick('mode', 'mode', el); v.mode(ui.mode); });
  on('[data-type]', 'click', el => pick('type', 'type', el));
  on('#pen', 'click', el => { ui.pen = !ui.pen; v.pen(ui.pen); el.classList.toggle('on', ui.pen); el.setAttribute('aria-pressed', ui.pen); });
  on('#undo', 'click', async () => { const i = c.draw.findLastIndex(d => d.shot === ui.shot); if (i >= 0) { c.draw.splice(i, 1); await saveCase(c); v.draw(); } });
  on('[data-tpl]', 'click', async el => { $('#reply').value = [...TEMPLATES[c.lang === 'es' ? 'es' : 'en'], ...custom()][+el.dataset.tpl]; await keep(); });
  on('#savetpl', 'click', async () => { const x = $('#reply').value.trim(); if (!x) return toast('Write the reply first'); try { localStorage.setItem('tv-templates', JSON.stringify([...custom(), x])); } catch { return toast('Could not save'); } await keep(); review(id); });
  const redo = async () => { await keep(); const top = scrollY; await review(id); scrollTo(0, top); };
  on('#addplan', 'click', () => { const what = $('#what').value.trim(); if (!what) return toast('Name the treatment'); c.plan.push({ what, cost: $('#cost').value.trim() }); redo(); });
  on('[data-unplan]', 'click', el => { c.plan.splice(+el.dataset.unplan, 1); redo(); });
  on('#addslot', 'click', () => { const x = $('#slot').value; if (!x || new Date(x) < new Date()) return toast('Pick a future time'); c.slots.push(x); redo(); });
  on('[data-unslot]', 'click', el => { c.slots.splice(+el.dataset.unslot, 1); redo(); });
  on('[data-decide]', 'click', async el => { c.decision = el.dataset.decide; $$('[data-decide]').forEach(b => b.classList.toggle('on', b === el)); await saveCase(c); });
  on('#copynote', 'click', async () => { await keep(); try { await navigator.clipboard.writeText(visitNote(c, $('#evalcode').value, FINDINGS)); toast('Visit note copied'); } catch { toast('Could not copy'); } });
  on('#tooth', 'change', el => ui.tooth = el.value);
  on('#mnote', 'input', el => ui.note = el.value);
  on('[data-photo]', 'click', async el => { ui.shot = el.dataset.photo; await keep(); review(id); });
  const keep = async () => { c.reply = $('#reply').value; c.recall = $('#recall').value; await saveCase(c); };
  on('#reply,#recall', 'change', keep);
  on('#finish', 'click', async () => { if (!$('#reply').value.trim()) return toast('Write a short reply first'); c.status = 'reviewed'; c.reviewedAt ??= Date.now(); await keep(); toast('Review sent'); location.hash = '#/inbox'; });
  bindMessages(c, async () => { await keep(); review(id); });
}

async function compare(shot = 'front') {
  // Only ever compare one person's photos: whoever sent the newest check.
  const all = await allCases(), cases = all.filter(c => c.patient === all[0]?.patient && c.photos[shot]).reverse();
  const two = cases.length > 1;
  const a = cases[0], b = cases.at(-1);
  app.innerHTML = `<h1>${t('Progress')}</h1><p class="sub">${t('Slide to compare your first and latest photo.')}</p>
  <div class="row wrap">${SHOTS.slice(0, 5).map(s => `<button class="chip ${s.id === shot ? 'on' : ''}" data-s="${s.id}">${t(s.name)}</button>`).join('')}</div>
  ${two ? `<div class="compare"><img src="${b.photos[shot].src}" alt="Latest"><div class="top" id="top" style="clip-path:inset(0 50% 0 0)"><img src="${a.photos[shot].src}" alt="First"></div></div>
  <input type="range" id="slide" value="50" aria-label="Compare"><div class="row between mute small"><span>${date(a.created)}</span><span>${date(b.created)}</span></div>` : `<div class="card mute">${t('Needs two checks from the same patient.')}</div>`}`;
  on('[data-s]', 'click', el => compare(el.dataset.s));
  on('#slide', 'input', el => $('#top').style.clipPath = `inset(0 ${100 - el.value}% 0 0)`);
}

function brush() {
  app.innerHTML = `<h1>${t('Brush coach')}</h1><p class="sub">${t('Two minutes, 30 seconds per quarter.')}</p><div class="card"><div class="big" id="clock">2:00</div><p class="mute" style="text-align:center" id="zone">${t('Upper right')}</p></div><button class="primary" id="start">${t('Start')}</button>`;
  on('#start', 'click', () => {
    clearInterval(timer); const end = Date.now() + 12e4; let buzzed = 0;
    timer = setInterval(() => {
      const left = Math.max(0, Math.round((end - Date.now()) / 1000)), q = Math.min(3, (120 - left) / 30 | 0);
      $('#clock').textContent = `${left / 60 | 0}:${String(left % 60).padStart(2, '0')}`;
      $('#zone').textContent = t(left ? ['Upper right', 'Upper left', 'Lower left', 'Lower right'][q] : 'Done. Nice work.');
      if (q !== buzzed) { buzzed = q; navigator.vibrate?.(200); }
      if (!left) clearInterval(timer);
    }, 250);
  });
}

async function route() {
  stopCamera(); clearInterval(timer); if (rec?.state === 'recording') rec.stop(); urls.forEach(URL.revokeObjectURL); urls = [];
  const [, page = '', id] = location.hash.split('/');
  role = ['inbox', 'case', 'invitenew', 'office'].includes(page) ? 'dentist' : 'patient';
  document.documentElement.lang = role === 'patient' ? getLang() : 'en';
  const es = document.querySelector('#lang'); es.hidden = role !== 'patient'; es.textContent = getLang() === 'es' ? 'EN' : 'ES';
  document.querySelectorAll('[data-role]').forEach(b => b.classList.toggle('on', b.dataset.role === role));
  const items = role === 'patient' ? [['#/', '⌂', t('Home'), ''], ['#/new', '◉', t('New check'), 'new'], ['#/progress', '⇆', t('Progress'), 'progress'], ['#/brush', '◷', t('Brush'), 'brush']] : [['#/inbox', '▤', 'Inbox', 'inbox'], ['#/invitenew', '✉', 'Invite', 'invitenew'], ['#/office', '▦', 'Office', 'office']];
  tabs.innerHTML = items.map(([h, i, l, k]) => `<a href="${h}" class="${page === k ? 'on' : ''}"><span>${i}</span>${l}</a>`).join('');
  scrollTo(0, 0);
  const pages = { '': home, new: symptoms, capture, send, result: () => result(id), inbox, case: () => review(id), progress: () => compare(), brush, kit, invite: () => invited(id), invitenew: invite, office };
  await (pages[page] ?? home)();
}
document.querySelector('#lang').onclick = () => { setLang(getLang() === 'es' ? 'en' : 'es'); if (draft) draft.lang = getLang(); route(); };
document.querySelectorAll('[data-role]').forEach(b => b.onclick = () => location.hash = b.dataset.role === 'dentist' ? '#/inbox' : '#/');
addEventListener('hashchange', route);
route();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
