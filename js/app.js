import { allCases, getCase, saveCase, deleteCase, getDraft, saveDraft, clearDraft, getKV, setKV } from './db.js';
import { people } from './people.js';
import * as cloud from './cloud.js';
import { account } from './account.js';
import { owner } from './owner.js';
import { care } from './care.js';
import { amount, money as cash } from './pay.js';
import { SURGERIES, VISITS } from './visits.js';
import { speak, hush } from './coach.js';
import { EXPLAIN, explanation } from './explain.js';
import { SHOTS, guide } from './shots.js';
import { prepare, loadImage, render, MODES } from './image.js';
import { loadDemo } from './demo.js';
import { t, tIn, getLang, setLang } from './i18n.js';
import { scan, project, GOALS } from './preview.js';
import { privacy } from './privacy.js';
import { startCamera, stopCamera } from './camera.js';
import { TRACKS, PROCEDURES, WEAR, DECISIONS, trackLine, visitNote } from './tracks.js';
import { calendar, recorder, inviteLink, readInvite } from './media.js';

const app = document.querySelector('#app'), tabs = document.querySelector('#tabs');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const locale = () => getLang() === 'es' ? 'es-US' : 'en-US';
const date = d => new Date(d).toLocaleDateString(locale(), { month: 'short', day: 'numeric', year: 'numeric' });
const toast = m => { const el = document.querySelector('#toast'); el.textContent = m; el.classList.add('on'); clearTimeout(el.timer); el.timer = setTimeout(() => el.classList.remove('on'), 2600); };
const $ = s => app.querySelector(s), $$ = s => [...app.querySelectorAll(s)];
const on = (sel, ev, fn) => $$(sel).forEach(el => el.addEventListener(ev, e => fn(el, e)));
const FINDINGS = { cavity: ['Possible cavity', '#ff6b7d'], crack: ['Crack / chip', '#c58bff'], gum: ['Gum inflammation', '#ff8a3d'], plaque: ['Plaque / tartar', '#ffd93d'], stain: ['Stain', '#b98a5b'], wear: ['Enamel wear', '#5ab8ff'], filling: ['Filling / crown issue', '#3ee6c4'], other: ['Other', '#d7ddee'] };
const SYMPTOMS = ['Cold sensitivity', 'Hot sensitivity', 'Hurts to chew', 'Bleeding gums', 'Swelling', 'Fever', 'Knocked or broken tooth', 'Bad breath'];
const SINCE = ['Today', 'A few days', '1 to 2 weeks', 'Over 2 weeks'];
const danger = s => s.some(x => x === 'Swelling' || x === 'Fever');
const shotName = id => t(SHOTS.find(s => s.id === id)?.name ?? id);
const urgency = c => c.symptoms.some(s => ['Swelling', 'Fever', 'Knocked or broken tooth'].includes(s)) || c.pain >= 7 ? ['urgent', 'Urgent'] : c.pain >= 4 || c.symptoms.length > 1 ? ['soon', 'Soon'] : ['', 'Routine'];
const status = c => c.status === 'reviewed' ? `<span class="badge done">${t('Reviewed')}</span>` : `<span class="badge">${t('Waiting')}</span>`;
let role = 'patient', draft = null, timer = null, rec = null, kid = false, urls = [];
const blobUrl = b => { const u = URL.createObjectURL(b); urls.push(u); return u; };
const stamp = d => new Date(d).toLocaleString(locale(), { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const replyHours = () => { try { return +localStorage.getItem('tv-reply-hours') || 24; } catch { return 24; } };
let coach = false, saving = null, tries = 0;
function persist() { clearTimeout(saving); saving = setTimeout(() => draft && saveDraft(draft).catch(() => {}), 300); }
const RECALL_DAYS = { 'Within 48 hours': 2, 'Within 2 weeks': 14, '3 months': 91, '6 months': 182 };
const dueAt = c => c.recall ? (c.reviewedAt ?? c.created) + RECALL_DAYS[c.recall] * 864e5 : null;
const when = d => new Date(d).toLocaleString(locale(), { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const newDraft = () => ({ id: crypto.randomUUID(), patient: '', teeth: [], pain: 0, symptoms: [], note: '', photos: {}, marks: [], reply: '', recall: '', status: 'new', messages: [], draw: [], plan: [], slots: [], booked: null, video: null, voice: null, lang: getLang(), kid, shot: 'front', track: 'check', tray: '', wear: '', procedure: '', day: '', decision: '' });

const caseCard = (c, href) => `<a class="card row between" href="${href}">
  <div class="row"><img class="thumb" style="width:84px" src="${Object.values(c.photos)[0]?.src}" alt="">
  <div><b>${esc(role === 'dentist' ? c.patient : date(c.created))}</b><div class="mute small">${role === 'dentist' ? date(c.created) + ' · ' : ''}${Object.keys(c.photos).length} ${t('photos')}${c.track && c.track !== 'check' ? ' · ' + t(TRACKS[c.track]) : ''}${c.demo ? ' · ' + t('sample') : ''}</div></div></div>
  <div style="text-align:right">${role === 'dentist' && c.status !== 'reviewed' ? `<span class="badge ${urgency(c)[0]}">${t(urgency(c)[1])}</span>` : status(c)}</div></a>`;

async function home() {
  const cases = await allCases(), due = cases.find(c => c.status === 'reviewed' && dueAt(c) && dueAt(c) <= Date.now() + 14 * 864e5);
  const mainShots = SHOTS.filter(x => !x.optional), have = draft ? mainShots.filter(x => draft.photos[x.id]).length : 0;
  const resume = draft && (have || draft.patient) ? `<div class="card"><b>${t('Pick up where you left off')}</b><div class="mute small">${esc(draft.patient)} · ${have}/5 ${t('photos')}</div><div class="dots">${mainShots.map((x, i) => `<i class="${draft.photos[x.id] ? 'y' : ''}">${draft.photos[x.id] ? '✓' : i + 1}</i>`).join('')}</div><a class="primary" href="#/${draft.patient.trim() ? 'capture' : 'new'}">${t('Continue')}</a><button class="ghost" id="restart" style="margin-top:8px">${t('Start over')}</button></div>` : '';
  app.innerHTML = `${resume}<div class="card lead"><h1>${t('Show your dentist every detail.')}</h1><p class="sub">${t('Guided photos, sent in about two minutes.')}</p>
  <a class="primary" href="#/new">${t('Start a photo check')}</a></div>
  <img class="hero" src="smile.svg" alt="" width="1026" height="570">
  <div id="alerts"></div>
  <div class="row wrap" style="margin-top:10px"><a class="chip" href="#/healing">${t('Healing check-in')}</a><a class="chip" href="#/openings">${t('Earlier openings')}</a><a class="chip" href="#/plans">${t('Treatment plan')}</a><button class="chip ${kid ? 'on' : ''}" id="kid" aria-pressed="${kid}">★ ${t('Kid mode')}</button><a class="chip" href="#/book">${t('Book a visit')}</a><a class="chip" href="#/doctors">${t('My dentist')}</a><a class="chip" href="#/family">♥ ${t('Family')}</a><a class="chip" href="#/kit">${t('Photo kit and tips')}</a></div>
  ${due ? `<a class="card" href="#/result/${due.id}"><b>${t('Time for your recheck')}</b><div class="mute small">${date(dueAt(due))}</div></a>` : ''}
  <h2>${t('Your checks')}</h2>${cases.map(c => caseCard(c, '#/result/' + c.id)).join('') || `<div class="card mute">${t('Nothing yet.')} ${cloud.on() ? '' : `<button class="ghost" id="demo">${t('Load sample data')}</button>`}</div>`}
  <p class="mute small" style="margin-top:16px">${t('Severe swelling, fever, trouble breathing or swallowing: call 911 or go to an emergency room.')}</p>`;
  on('#demo', 'click', async b => { b.disabled = true; await loadDemo(); route(); });
  C.patientAlerts().then(html => { const box = $('#alerts'); if (box) box.innerHTML = html; }).catch(e => console.warn(e));
  on('#kid', 'click', () => { kid = !kid; if (draft) { draft.kid = kid; persist(); } home(); });
  on('#restart', 'click', async () => { if (!confirm(t('Delete the unfinished photos?'))) return; draft = null; clearTimeout(saving); await clearDraft(); home(); });
}

function kit() {
  app.innerHTML = `<h1>${t('Photo kit and tips')}</h1>${['Cheek retractors (or two clean spoons)', 'Small dental mirror, warmed so it does not fog', 'Bright light in front of you', 'A helper, or your phone on a stand', 'Rinse with water first', 'Use the back camera', 'Wash tools before and after'].map(x => `<label class="card"><input type="checkbox">${t(x)}</label>`).join('')}<a class="primary" href="#/new">${t('Start a photo check')}</a>`;
}

function invited(code) {
  const v = readInvite(code); if (!v) return location.replace('#/');
  setLang(v.lang); kid = v.kid; draft = newDraft(); if (v.tooth) draft.teeth = [v.tooth]; if (TRACKS[v.track]) draft.track = v.track; draft.invited = true; persist();
  location.replace('#/new');
}

async function symptoms() {
  if (!draft) { draft = newDraft(); const p = await P.current(); if (p) draft.patient = p.name; }
  const row = (from, to) => Array.from({ length: 16 }, (_, i) => from + i * to).map(n => `<button data-tooth="${n}" class="${draft.teeth.includes(n) ? 'on' : ''}">${n}</button>`).join('');
  app.innerHTML = `<p class="mute small">${t('Step')} 1 / 3</p>${draft.invited ? `<div class="card small">${t('Your dentist asked for this check.')}</div>` : ''}<h1>${t("What's going on?")}</h1>
  <input id="name" placeholder="${t(draft.kid ? "Child's name" : 'Your name')}" maxlength="80" value="${esc(draft.patient)}">
  <h2>${t('Type of check')}</h2><div class="row wrap">${Object.entries(TRACKS).map(([k, l]) => `<button class="chip ${draft.track === k ? 'on' : ''}" data-track="${k}">${t(l)}</button>`).join('')}</div>
  ${draft.track === 'aligner' ? `<input id="tray" type="number" min="1" max="99" placeholder="${t('Tray number')}" value="${esc(draft.tray)}"><select id="wear"><option value="">${t('Daily wear')}…</option>${WEAR.map(x => `<option value="${x}" ${draft.wear === x ? 'selected' : ''}>${t(x)}</option>`).join('')}</select>` : ''}
  ${draft.track === 'healing' ? `<select id="procedure"><option value="">${t('Procedure')}…</option>${[...new Set([...PROCEDURES, ...SURGERIES])].map(x => `<option value="${x}" ${draft.procedure === x ? 'selected' : ''}>${t(x)}</option>`).join('')}</select><input id="day" type="number" min="0" max="60" placeholder="${t('Days since the procedure')}" value="${esc(draft.day)}">` : ''}
  <h2>${t('Which teeth?')} <span class="mute small">${t('optional')}</span></h2><p class="mute small">${t('Upper, right to left')}</p><div class="teeth">${row(1, 1)}</div><p class="mute small" style="margin-top:8px">${t('Lower, right to left')}</p><div class="teeth">${row(32, -1)}</div>
  <h2>${t('Pain')}: <span id="pv">${draft.pain}</span>/10</h2><input type="range" id="pain" min="0" max="10" value="${draft.pain}">
  <h2>${t('Symptoms')}</h2><div class="row wrap">${SYMPTOMS.map(x => `<button class="chip ${draft.symptoms.includes(x) ? 'on' : ''}" data-s="${x}">${t(x)}</button>`).join('')}</div>
  <p class="card small" id="warn" role="alert" ${danger(draft.symptoms) ? '' : 'hidden'}>⚠ ${t("Severe swelling, fever, trouble breathing or swallowing: call 911 or go to an emergency room.")}</p>
  <select id="since" aria-label="${t('When did it start?')}"><option value="">${t('When did it start?')}</option>${SINCE.map(x => `<option value="${x}" ${draft.since === x ? 'selected' : ''}>${t(x)}</option>`).join('')}</select>
  <textarea id="note" rows="3" maxlength="1000" placeholder="${t('Anything else?')}">${esc(draft.note)}</textarea>
  <button class="primary" id="next">${t('Next: take photos')}</button>`;
  on('#name', 'input', el => draft.patient = el.value);
  on('[data-track]', 'click', el => { draft.track = el.dataset.track; const top = scrollY; symptoms(); scrollTo(0, top); });
  on('#tray,#day', 'input', el => draft[el.id] = el.value);
  on('#wear,#procedure', 'change', el => draft[el.id] = el.value);
  on('#note', 'input', el => draft.note = el.value);
  on('#since', 'change', el => draft.since = el.value);
  on('#pain', 'input', el => $('#pv').textContent = draft.pain = +el.value);
  const toggle = (list, v, el) => { const i = list.indexOf(v); i < 0 ? list.push(v) : list.splice(i, 1); el.classList.toggle('on'); };
  on('[data-tooth]', 'click', el => toggle(draft.teeth, +el.dataset.tooth, el));
  on('[data-s]', 'click', el => { toggle(draft.symptoms, el.dataset.s, el); $('#warn').hidden = !danger(draft.symptoms); });
  on('#next', 'click', () => { if (!draft.patient.trim()) return toast(t('Add your name first')); location.hash = '#/capture'; });
}

function capture(resumeCoach) {
  if (!draft) return location.replace('#/new');
  stopCamera();
  const s = SHOTS.find(x => x.id === draft.shot), p = draft.photos[s.id];
  const main = SHOTS.filter(x => !x.optional), got = main.filter(x => draft.photos[x.id]).length, ready = got === main.length;
  app.innerHTML = `<p class="mute small">${t('Step')} 2 / 3 · ${t('rinse first, face a bright light')}</p>
  ${draft.kid ? `<div class="stars" aria-label="${got} ${t('stars')}">${'★'.repeat(got)}<span>${'★'.repeat(main.length - got)}</span></div><p class="small">${t(got ? 'Great job!' : 'Big smile!')}</p>` : ''}
  <h1>${t(s.name)}</h1><p class="sub">${t(s.tip)}</p>
  <div id="view">${p ? `<img class="guide" src="${p.src}" alt="">` : `<div class="guide">${guide(s.id)}</div>`}</div>
  ${p && !s.xray ? `<p class="small" style="margin-top:6px;color:var(${p.quality.issues.length ? '--warn' : '--accent'})">${p.quality.issues.length ? '⚠ ' + p.quality.issues.map(t).join(' · ') + '. ' + t('Retake if you can.') : '✓ ' + t('Sharp and well lit')} <span class="mute">(${p.w}×${p.h})</span></p>` : ''}
  ${s.xray ? `<label class="primary" style="display:block">${t('Upload X-ray image')}<input type="file" accept="image/*" id="lib" hidden></label>` : `<button class="primary" id="coach">${t(coach ? 'Coach is on' : 'Start hands-free coach')}</button>
  <label class="ghost" style="display:block;margin-top:8px">${t(p ? 'Retake' : 'Take photo')} (${t('full resolution')})<input type="file" accept="image/*" capture="environment" id="file" hidden></label>
  <div class="row wrap" style="margin-top:8px"><button class="ghost" id="livebtn">${t('Live guide and auto-capture')}</button><label class="ghost">${t('Upload from library')}<input type="file" accept="image/*" id="lib" hidden></label></div>`}
  <h2>${t('Your photos')}</h2><div class="grid">${SHOTS.map(x => `<button class="shot ${x.id === s.id ? 'on' : ''}" data-shot="${x.id}">${draft.photos[x.id] ? `<b>✓</b><img src="${draft.photos[x.id].src}" alt="${t(x.name)}">` : t(x.name) + (x.optional ? '<br>' + t('(optional)') : '')}</button>`).join('')}</div>
  <button class="primary" id="review" ${ready ? '' : 'disabled'}>${t(ready ? 'Review and send' : 'Take the 5 main photos to continue')}</button>`;
  const take = async source => {
    try {
      draft.photos[s.id] = await prepare(source);
      if (s.xray) draft.photos[s.id].quality.issues = []; // X-rays are dark by nature
      stopCamera();
      tries = draft.photos[s.id].quality.issues.length ? tries + 1 : 0;
      const skip = coach && tries >= 2;
      if (skip) tries = 0;
      if (skip || !draft.photos[s.id].quality.issues.length) draft.shot = SHOTS.find(x => !x.optional && !draft.photos[x.id])?.id ?? s.id;
      persist();
      const bad = draft.photos[s.id].quality.issues;
      if (coach && (skip || !bad.length) && SHOTS.every(x => x.optional || draft.photos[x.id])) { coach = false; speak(t('All five photos are done.'), getLang(), true); }
      capture(coach ? (bad.length && !skip ? t('Retake if you can.') : ' ') : null);
    } catch { coach = false; toast(t("Couldn't read that photo. Try a JPEG.")); }
  };
  on('#file,#lib', 'change', el => el.files[0] && take(el.files[0]));
  on('[data-shot]', 'click', el => { draft.shot = el.dataset.shot; coach = false; hush(); capture(); });
  on('#review', 'click', () => location.hash = '#/send');
  const live = async (lead = '') => {
    if (coach) speak([lead, t(SHOTS.find(x => x.id === draft.shot).name), t(SHOTS.find(x => x.id === draft.shot).tip)].filter(Boolean).join('. '), getLang(), true, true);
    const id = draft.shot, box = $('#view'), name = draft.patient, previous = (await allCases()).find(c => c.patient === name && c.photos[id])?.photos[id];
    if (box.isConnected) startCamera({ box, shotId: id, previous, take, toast, forceAuto: draft.kid, coach, onStop: () => { coach = false; hush(); capture(); } });
  };
  on('#coach', 'click', () => { coach = true; tries = 0; live(); });
  if (coach && typeof resumeCoach === 'string') live(resumeCoach.trim());
  on('#livebtn', 'click', async () => {
    const box = $('#view'), name = draft.patient, previous = (await allCases()).find(c => c.patient === name && c.photos[s.id])?.photos[s.id];
    if (box.isConnected) startCamera({ box, shotId: s.id, previous, take, toast, forceAuto: draft.kid });
  });
}

function send() {
  if (!draft) return location.replace('#/new');
  const docs = cloud.on() ? sendTo : [];
  if (docs.length && !docs.some(d => d.id === draft.did)) draft.did = docs.find(d => d.id === P.myDoc())?.id ?? docs[0].id;
  app.innerHTML = `<p class="mute small">${t('Step')} 3 / 3</p><h1>${t('Ready to send')}</h1>
  ${cloud.on() ? (docs.length ? `<label class="small mute" for="todoc">${t('Send to')}</label><select id="todoc">${docs.map(d => `<option value="${d.id}" ${d.id === draft.did ? 'selected' : ''}>${esc(P.docName(d))}</option>`).join('')}</select>` : `<div class="card mute">${t('No approved dentist yet.')}</div>`) : ''}
  <div class="grid">${Object.entries(draft.photos).map(([id, p]) => `<div><img class="thumb" src="${p.src}" alt=""><div class="mute small">${shotName(id)}</div></div>`).join('')}</div>
  <div class="card"><b>${esc(draft.patient)}</b><div class="mute small">${t('Teeth')}: ${draft.teeth.join(', ') || t('none picked')} · ${t('Pain')} ${draft.pain}/10<br>${esc(draft.symptoms.map(t).join(', ') || t('No symptoms picked'))}</div></div>
  <label class="card">＋ ${t('Add a short video')} <span class="mute small">${t('slow sweep of your teeth')}</span><input type="file" accept="video/*" capture="environment" id="video" hidden></label>
  <button class="card" id="voice" style="width:100%;text-align:left">${rec?.state === 'recording' ? '■ ' + t('Stop recording') : '● ' + t('Record a voice note')}</button>
  ${media(draft)}${draft.video || draft.voice ? `<button class="ghost" id="nomedia">${t('Remove')}</button>` : ''}
  <label class="card small"><input type="checkbox" id="ok">${t('I agree to share these photos with my dentist. This is not an emergency service or a diagnosis.')} <a href="#/privacy">${t('Privacy')}</a></label>
  <button class="primary" id="go" disabled>${t('Send to dentist')}</button>`;
  on('#todoc', 'change', el => { draft.did = el.value; persist(); });
  on('#video', 'change', el => { const f = el.files[0]; if (!f) return; if (f.size > 50e6) return toast(t('Video is too large (50 MB max)')); draft.video = f; persist(); send(); });
  on('#voice', 'click', async el => {
    if (rec?.state === 'recording') return rec.stop();
    const d = draft;
    try { rec = await recorder(b => { d.voice = b; persist(); if (draft === d && location.hash === '#/send') send(); }); el.textContent = '■ ' + t('Stop recording'); }
    catch { toast(t('Microphone not available')); }
  });
  on('#nomedia', 'click', () => { draft.video = draft.voice = null; persist(); send(); });
  on('#ok', 'change', el => $('#go').disabled = !el.checked || (cloud.on() && !docs.length));
  on('#go', 'click', async b => {
    if (rec?.state === 'recording') rec.stop();
    b.disabled = true;
    const { shot, invited, ...c } = draft;
    try { await saveCase({ ...c, created: Date.now() }); } catch { b.disabled = false; return toast(t(cloud.on() ? 'Could not send. Check your connection and retry.' : 'Could not save. Free up space and retry.')); }
    draft = null; clearTimeout(saving); await clearDraft(); toast(t('Sent')); location.hash = '#/result/' + c.id;
  });
}
const media = c => `${c.video ? `<video class="guide" controls playsinline src="${blobUrl(c.video)}" style="margin-top:10px"></video>` : ''}${c.voice ? `<audio controls src="${blobUrl(c.voice)}" style="width:100%;margin-top:10px"></audio>` : ''}`;

// Zoomable photo with numbered pins. onTap(x, y) gets 0..1 coordinates.
async function viewer(box, photo, marks, onTap, ink = () => [], onDraw) {
  box.innerHTML = `<div class="stage"><div class="inner"><canvas></canvas><svg class="ink" viewBox="0 0 100 100" preserveAspectRatio="none"></svg><div class="pins"></div></div></div>
    <div class="row between noprint" style="margin-top:6px"><span class="mute small">${onTap ? t('Tap to mark') + ' · ' : ''}${t('pinch or drag to zoom')}</span><span class="row"><button class="ghost" data-z="-1">−</button><button class="ghost" data-z="1">+</button></span></div>`;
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
const markList = c => c.marks.map((m, i) => `<div class="card row between" style="--c:${FINDINGS[m.type][1]}"><div class="row"><span class="dot"></span><div><b>${i + 1}. ${t(FINDINGS[m.type][0])}${m.tooth ? ' · #' + m.tooth : ''}</b><div class="mute small">${shotName(m.shot)}${m.note ? ' · ' + esc(m.note) : ''}</div></div></div></div>`).join('');
const markEdit = (c, m, i) => `<div class="card" style="--c:${FINDINGS[m.type][1]}"><div class="row between"><div class="row"><span class="dot"></span><b>${i + 1}. ${shotName(m.shot)}</b></div><button class="ghost" data-del="${i}" aria-label="${t('Remove')}">✕</button></div>
  <select data-edit="type" data-i="${i}" aria-label="${t('Finding')} ${i + 1}">${Object.entries(FINDINGS).map(([k, [l]]) => `<option value="${k}" ${m.type === k ? 'selected' : ''}>${t(l)}</option>`).join('')}</select>
  <select data-edit="tooth" data-i="${i}" aria-label="${t('Tooth # (optional)')} ${i + 1}"><option value="">${t('Tooth # (optional)')}</option>${Array.from({ length: 32 }, (_, n) => `<option ${m.tooth == n + 1 ? 'selected' : ''}>${n + 1}</option>`).join('')}</select>
  <input data-edit="note" data-i="${i}" aria-label="${t('Note')} ${i + 1}" placeholder="${t('Note')}" maxlength="200" value="${esc(m.note)}"></div>`;
const strip = (c, cur) => `<div class="row" style="overflow-x:auto;margin-top:8px">${Object.entries(c.photos).map(([id, p]) => `<button data-photo="${id}" class="shot ${id === cur ? 'on' : ''}" style="flex:0 0 76px"><img src="${p.src}" alt="${shotName(id)}"></button>`).join('')}</div>`;
const messageLink = href => `<a class="ghost noprint" href="${href}" style="margin-top:12px;display:block;text-align:center">✉ ${t('Message')}</a>`;
let P, sendTo = [];
let C;

const profileFor = async c => { const all = await P.patients(); return all.find(p => p.id === c.pid) ?? all.find(p => p.name.trim().toLowerCase() === c.patient.trim().toLowerCase()); };
const doctorFor = async c => { const all = await P.doctors(); return c.did ?? (all.find(d => d.id === P.myDoc()) ?? all[0])?.id; };

const slider = (before, after) => `<div class="compare" style="margin-top:8px"><img src="${after}" alt="${t('Possible result')}"><div class="top" style="clip-path:inset(0 50% 0 0)"><img src="${before}" alt="${t('Now')}"></div></div>
  <input type="range" class="wipe" value="50" aria-label="${t('Compare')}"><div class="row between mute small"><span>${t('Now')}</span><span>${t('Possible result')}</span></div>
  <p class="mute small">${t('Illustration only. It is not a promise of your result.')}</p>`;
async function showPreview(box, c, proj) {
  const photo = c.photos[proj.shot];
  if (!photo || !proj.ops.length) { box.innerHTML = ''; return; }
  const after = await project(photo.src, proj.ops, c.marks.filter(m => m.shot === proj.shot));
  if (!box.isConnected) return;
  box.innerHTML = slider(photo.src, after);
  box.querySelector('.wipe').addEventListener('input', e => box.querySelector('.top').style.clipPath = `inset(0 ${100 - e.target.value}% 0 0)`);
}

async function result(id, cur) {
  const c = await getCase(id); if (!c) return location.replace('#/');
  if (c.status !== 'reviewed') { c.marks = []; c.draw = []; }
  cur ??= c.marks[0]?.shot ?? Object.keys(c.photos)[0];
  const plan = c.plan ?? [], slots = c.slots ?? [], due = dueAt(c);
  const dentist = (await P.doctors()).find(d => d.id === c.did), hours = dentist?.replyHours ?? replyHours();
  const currency = (dentist ?? (await P.doctors()).find(d => d.id === P.myDoc()))?.currency ?? 'USD';
  const money = s => amount(s, currency), dollars = n => cash(n, currency);
  const done = c.status === 'reviewed', ex = explanation(c.explain, getLang());
  const step = (ok, title, sub) => `<div class="step ${ok ? 'y' : ''}"><b>${ok ? '✓' : '○'} ${title}</b><div class="mute small">${sub}</div></div>`;
  const tracker = `<div class="card">${step(true, t('Sent'), stamp(c.created))}${step(!!c.seenAt || done, t('Seen by your dentist'), c.seenAt ? stamp(c.seenAt) : done ? '' : t('Not yet'))}${step(done, t('Answered'), done ? (c.reviewedAt ? stamp(c.reviewedAt) : '') : t('Expected by') + ' ' + stamp(c.created + hours * 36e5))}${done ? '' : `<p class="mute small">${t("Severe swelling, fever, trouble breathing or swallowing: call 911 or go to an emergency room.")}</p>`}</div>`;
  const priced = plan.map(p => [money(p.cost), money(p.ins) ?? 0]), total = priced.length && priced.every(x => x[0] !== null) ? priced.reduce((n, [a, b]) => n + Math.max(0, a - b), 0) : null;
  app.innerHTML = `<div class="row between"><h1>${date(c.created)}</h1>${status(c)}</div>${tracker}
  ${done && c.proj?.show ? `<h2>${t('What treatment could look like')}</h2>${c.proj.goals ? `<div class="card"><b>${t('Goals and timeline')}</b><p style="white-space:pre-line">${esc(c.proj.goals)}</p></div>` : ''}<div id="proj"></div>` : ''}
  ${done && c.dx ? `<div class="card"><b>${t('Diagnosis')}</b><p style="white-space:pre-line">${esc(c.dx)}</p></div>` : ''}
  ${done && ex && ex.parts.some(Boolean) ? `<h2>${t('Explain it to me')}</h2>${['What we saw', 'What to do', 'If you wait'].map((h, i) => ex.parts[i] ? `<div class="card"><b>${t(h)}</b><p lang="${ex.lang}">${esc(ex.parts[i])}</p></div>` : '').join('')}<div class="row wrap noprint" style="margin-top:8px"><button class="ghost" id="hear">▶ ${t('Read it aloud')}</button><button class="ghost" id="other">${getLang() === 'es' ? 'English' : 'Español'}</button></div>` : ''}
  ${c.status === 'reviewed' ? `<div class="card"><b>${t("Dentist's notes")}</b><p>${esc(c.demo ? t(c.reply) : c.reply)}</p>${c.recall ? `<p class="mute small">${t('Next visit')}: ${t(c.recall)}</p><button class="ghost noprint" id="remind">${t('Remind me')}</button>` : ''}</div>` : ''}
  ${c.status === 'reviewed' && (plan.length || slots.length) ? `<h2>${t('Your plan')}</h2>${plan.map(p => { const price = money(p.cost), ins = money(p.ins); return `<div class="card"><div class="row between"><b>${esc(p.what)}</b><span>${price !== null ? dollars(price) : esc(p.cost)}</span></div>${ins !== null ? `<div class="row between mute small"><span>${t('Insurance estimate')}</span><span>− ${dollars(ins)}</span></div>` : ''}${price !== null ? `<div class="row between"><span>${t('You pay about')}</span><b class="stat">${dollars(Math.max(0, price - (ins ?? 0)))}</b></div>` : ''}</div>`; }).join('')}
    ${plan.length > 1 && total !== null ? `<div class="card row between"><b>${t('Total you pay about')}</b><b class="stat">${dollars(total)}</b></div>` : ''}
    ${plan.length ? `<p class="mute small" style="margin-top:6px">${t('Estimates only. The office confirms the final price.')}</p><div class="row wrap noprint"><a class="ghost" href="#/pay/${await doctorFor(c)}">${t('Ways to pay')}</a><button class="ghost" id="ask">${t('Ask about the price')}</button></div>` : ''}
    ${c.booked ? `<div class="card"><span class="badge done">${t('Booked')}</span> ${when(c.booked)}<br><button class="ghost" id="ics" style="margin-top:8px">${t('Add to calendar')}</button></div>` : slots.length ? `<p class="small" style="margin-top:10px">${t('Pick a time')}</p><div class="row wrap">${slots.map(x => `<button class="chip" data-slot="${esc(x)}">${when(x)}</button>`).join('')}</div>` : ''}` : ''}
  ${trackLine(c) ? `<div class="card small">${esc(trackLine(c, t))}${c.decision ? `<p><span class="badge ${c.decision === DECISIONS.healing[2] ? 'urgent' : 'done'}">${t(c.decision)}</span></p>` : ''}<button class="ghost noprint" id="nextcheck" style="margin-top:8px">${t('Remind me of my next check-in')}</button></div>` : ''}
  <div id="viewer"></div>${strip(c, cur)}${markList(c)}${media(c)}
  ${c.booked ? '' : `<button class="primary noprint" id="appt">${t('Request an appointment')}</button>`}
  <div class="row noprint" style="margin-top:8px"><button class="ghost" id="pdf">${t('Save as PDF')}</button>${done && !c.demo ? '' : `<button class="ghost" id="del">${t('Delete')}</button>`}</div>
  ${done && !c.demo ? `<p class="mute small noprint">${t("Your dentist reviewed this check, so it stays in your record and can't be deleted.")}</p>` : ''}
  ${messageLink('#/thread/' + await doctorFor(c))}`;
  await viewer($('#viewer'), c.photos[cur], () => numbered(c, cur), null, () => (c.draw ?? []).filter(d => d.shot === cur).map(d => d.pts));
  if (done && c.proj?.show) await showPreview($('#proj'), c, c.proj);
  on('[data-photo]', 'click', el => result(id, el.dataset.photo));
  on('#hear', 'click', () => speak(ex.parts.filter(Boolean).join(' '), ex.lang, true));
  on('#other', 'click', () => { setLang(getLang() === 'es' ? 'en' : 'es'); route(); });
  on('#ask', 'click', async () => { const p = await profileFor(c), d = await doctorFor(c); P.setMe(p.id); await P.post(p.id, d, 'patient', t('I have a question about the price.')); location.hash = '#/thread/' + d; });
  on('#pdf', 'click', () => print());
  on('#remind', 'click', () => calendar(t('Dental recheck'), Math.max(due, Date.now() + 864e5)));
  on('#nextcheck', 'click', () => calendar(t(TRACKS[c.track]), c.created + (c.track === 'aligner' ? 7 : 2) * 864e5));
  on('[data-slot]', 'click', async el => { c.booked = el.dataset.slot; await saveCase(c); result(id, cur); });
  on('#ics', 'click', () => calendar(t('Dentist appointment'), c.booked));
  on('#appt', 'click', async () => { const p = await profileFor(c); P.setMe(p.id); location.hash = '#/book'; });
  on('#del', 'click', async () => { if (!confirm(t('Delete this check and its photos?'))) return;
    const now = await getCase(id); if (now?.status === 'reviewed' && !now.demo) return result(id, cur); // reviewed while this screen was open
    await deleteCase(id); location.hash = '#/'; });
}

const TEMPLATES = {
  en: ['Looks healthy. Keep it up and see us at your next regular visit.', 'I see an area to check in person. Please book a visit.', 'Your gums look irritated. Brush gently along the gum line and floss daily; we will recheck.'],
  es: ['Se ve sano. Sigue así y nos vemos en tu próxima visita.', 'Veo una zona que debo revisar en persona. Por favor pide una cita.', 'Tus encías se ven irritadas. Cepilla suavemente la línea de la encía y usa hilo cada día; lo revisaremos.'],
};
const custom = () => { try { return JSON.parse(localStorage.getItem('tv-templates')) ?? []; } catch { return []; } };

function invite() {
  app.innerHTML = `<h1>${t('Invite a patient')}</h1><p class="sub">${t('The link holds no name or health details.')}</p>
  <select id="itooth"><option value="0">${t('Any tooth')}</option>${Array.from({ length: 32 }, (_, i) => `<option value="${i + 1}">${t('Tooth')} ${i + 1}</option>`).join('')}</select>
  <select id="itrack">${Object.entries(TRACKS).map(([k, l]) => `<option value="${k}">${t(l)}</option>`).join('')}</select>
  <select id="ilang"><option value="en">English</option><option value="es" ${getLang() === 'es' ? 'selected' : ''}>Español</option></select>
  <label class="card"><input type="checkbox" id="ikid">${t('Child (parent takes the photos)')}</label>
  <div class="card small" id="link" style="word-break:break-all;color:var(--accent)"></div>
  <button class="primary" id="share">${t('Share link')}</button><a class="ghost" id="sms" style="margin-top:8px">${t('Text it')}</a> <a class="ghost" id="open">${t('Preview')}</a>`;
  let url;
  const update = () => {
    const v = { tooth: $('#itooth').value, lang: $('#ilang').value, kid: $('#ikid').checked, track: $('#itrack').value }; url = inviteLink(v);
    $('#link').textContent = url; $('#open').href = new URL(url).hash;
    $('#sms').href = 'sms:?&body=' + encodeURIComponent((v.lang === 'es' ? 'Tu dentista pide unas fotos: ' : 'Your dentist would like a photo check: ') + url);
  };
  on('select,#ikid', 'change', update); update();
  on('#share', 'click', async () => { try { navigator.share ? await navigator.share({ url }) : (await navigator.clipboard.writeText(url), toast(t('Link copied'))); } catch {} });
}

async function office() {
  const mine = cloud.on() ? (await P.doctors())[0] : null, promise = mine?.replyHours ?? replyHours();
  const cases = await allCases(), done = cases.filter(c => c.reviewedAt), hrs = done.map(c => (c.reviewedAt - c.created) / 36e5).sort((a, b) => a - b);
  const median = hrs.length ? (hrs[(hrs.length - 1) >> 1] + hrs[hrs.length >> 1]) / 2 : null;
  const due = cases.filter(c => c.recall && !c.booked && dueAt(c) <= Date.now() + 30 * 864e5);
  const stat = (n, l) => `<div class="card"><div class="stat">${n}</div><div class="mute small">${l}</div></div>`;
  app.innerHTML = `<h1>${t('Office numbers')}</h1><a class="primary" href="#/invitenew">✉ ${t('Invite a patient')}</a><div class="two">${stat(cases.length, t('Checks received'))}${stat(cases.filter(c => c.status !== 'reviewed').length, t('Waiting'))}${stat(median === null ? '—' : median < 1 ? '<1 h' : Math.round(median) + ' h', t('Typical reply time'))}${stat(cases.filter(c => c.booked).length, t('Visits booked'))}</div>
  <h2>${t('Reply time you promise patients')}</h2><select id="hours">${[4, 24, 48, 72].map(h => `<option value="${h}" ${promise === h ? 'selected' : ''}>${h} ${t('hours')}</option>`).join('')}</select>
  <h2>${t('Rechecks due in 30 days')}</h2>${due.map(c => `<div class="card row between"><div><b>${esc(c.patient)}</b><div class="mute small">${date(dueAt(c))}</div></div><a class="ghost" href="sms:?&body=${encodeURIComponent(c.lang === 'es' ? 'Toca su revisión dental. Llámenos para programarla.' : 'You are due for a dental recheck. Call us to schedule.')}">${t('Text reminder')}</a></div>`).join('') || `<div class="card mute">${t('None.')}</div>`}`;
  on('#hours', 'change', async el => {
    if (mine) { const all = await getKV('doctors'); await setKV('doctors', all.map(d => d.id === mine.id ? { ...d, replyHours: +el.value } : d)); toast(t('Saved')); }
    else try { localStorage.setItem('tv-reply-hours', el.value); } catch {}
  });
}

async function household() {
  const cases = await allCases(), profiles = await P.patients(), requests = await P.list('visits'), names = (await P.patients()).map(p => p.name), soon = Date.now() + 60 * 864e5, events = [];
  const rows = names.map(name => {
    const mine = cases.filter(c => c.patient.trim() === name), pid = profiles.find(p => p.name === name)?.id, visit = [...mine.map(c => c.booked), ...requests.filter(v => v.pid === pid && v.status === 'confirmed').map(v => v.when)].filter(x => x && new Date(x) > Date.now()).sort()[0];
    const due = mine.filter(c => c.recall && !c.booked && c.status === 'reviewed').map(dueAt).sort((a, b) => a - b)[0];
    if (visit) events.push([+new Date(visit), `${name}: ${t('Visit').toLowerCase()} ${stamp(visit)}`]);
    else if (due && due <= soon) events.push([due, `${name}: ${t('Recheck').toLowerCase()} ${date(due)}`]);
    const state = visit ? `${t('Visit')} ${stamp(visit)}` : due ? `${t('Check due')} ${date(due)}` : mine.some(c => c.status !== 'reviewed') ? t('Waiting') : mine.length ? t('All good') : t('No checks yet');
    return `<div class="card row between"><div><b>${esc(name)}</b><div class="mute small">${state}</div></div><span class="row"><a class="ghost" href="#/profile/${pid}">${t('Profile')}</a><button class="ghost" data-who="${esc(name)}">${t('New check')}</button></span></div>`;
  }).join('');
  events.sort((a, b) => a[0] - b[0]);
  app.innerHTML = `<h1>${t('Family')}</h1><p class="sub">${t('Everyone on one phone, one reminder.')}</p>${rows || `<div class="card mute">${t('Nothing yet.')}</div>`}
  <div class="row"><input id="member" maxlength="80" placeholder="${t('Add a family member')}"><button class="ghost" id="addmember">${t('Add')}</button></div>
  <div class="card"><b>${t('One reminder for everyone')}</b>${events.map(e => `<div class="mute small">${esc(e[1])}</div>`).join('') || `<div class="mute small">${t('Nothing coming up.')}</div>`}${events.length ? `<button class="primary" id="allremind">${t('Add to calendar')}</button>` : ''}</div>`;
  on('#addmember', 'click', async () => { const n = $('#member').value.trim(); if (!n) return; if (!profiles.some(p => p.name.toLowerCase() === n.toLowerCase())) await setKV('profiles', [...profiles, { id: crypto.randomUUID(), name: n, lang: getLang() }]); household(); });
  on('[data-who]', 'click', el => { if (draft && Object.keys(draft.photos).length && draft.patient !== el.dataset.who && !confirm(t('Delete the unfinished photos?'))) return; if (!draft || draft.patient !== el.dataset.who) { draft = newDraft(); draft.patient = el.dataset.who; persist(); } location.hash = '#/new'; });
  on('#allremind', 'click', () => calendar(`${t('Dentist')}: ${events.map(e => e[1]).join(' | ')}`, Math.max(events[0][0], Date.now() + 864e5)));
}

async function inbox() {
  const cases = await allCases(), rank = c => c.status === 'reviewed' ? 3 : { urgent: 0, soon: 1, '': 2 }[urgency(c)[0]];
  cases.sort((a, b) => rank(a) - rank(b));
  app.innerHTML = `<h1>${t('Inbox')}</h1><p class="sub">${cases.filter(c => c.status !== 'reviewed').length} ${t('waiting · most urgent first')}</p><div id="chips"></div>${cases.map(c => caseCard(c, '#/case/' + c.id)).join('') || `<div class="card mute">${t('No cases yet.')} ${cloud.on() ? '' : `<button class="ghost" id="demo">${t('Load sample data')}</button>`}</div>`}`;
  on('#demo', 'click', async b => { b.disabled = true; await loadDemo(); route(); });
  C.dentistChips().then(html => { const box = $('#chips'); if (box) box.innerHTML = html; }).catch(e => console.warn(e));
}

async function health(c) {
  const p = await profileFor(c), rows = [['Date of birth', p?.dob], ['Allergies', p?.allergies], ['Medicines you take', p?.meds], ['Medical conditions', p?.conditions], ['Phone', p?.phone], ['Insurance company', p?.insurer]].filter(x => x[1]);
  return rows.length ? `<div class="card small"><b>${t('Patient profile')}</b>${rows.map(([k, v]) => `<div${k === 'Allergies' ? ' style="color:var(--bad)"' : ''}><span class="mute">${t(k)}:</span> ${esc(v)}</div>`).join('')}</div>` : '';
}

let ui = { id: null };
async function review(id) {
  const c = await getCase(id); if (!c) return location.replace('#/inbox');
  if (ui.id !== id) ui = { id, shot: Object.keys(c.photos)[0], type: 'cavity', tooth: '', mode: 'normal', pen: false };
  c.draw ??= []; c.plan ??= []; c.slots ??= [];
  if (!c.seenAt) { c.seenAt = Date.now(); await saveCase(c); }
  const earlier = (await allCases()).filter(x => x.id !== c.id && (c.pid ? x.pid === c.pid : x.patient.trim().toLowerCase() === c.patient.trim().toLowerCase()));
  app.innerHTML = `<div class="row between"><h1>${esc(c.patient)}</h1><span class="badge ${urgency(c)[0]}">${t(urgency(c)[1])}</span></div>
  <div class="card small">${t('Pain')} ${c.pain}/10 · ${t('Teeth')} ${c.teeth.join(', ') || '—'}${c.since ? ' · ' + t('Started') + ': ' + t(c.since) : ''}<br>${esc(c.symptoms.map(t).join(', ') || t('No symptoms picked'))}${c.note ? '<br>“' + esc(c.demo ? t(c.note) : c.note) + '”' : ''}</div>
  ${await health(c)}
  ${earlier.length ? `<details class="card small"><summary><b>${t('Earlier checks')} (${earlier.length})</b></summary>${earlier.map(x => `<a class="row between" style="margin-top:8px;color:inherit" href="#/case/${x.id}"><span>${date(x.created)}${x.dx ? ' · ' + esc(x.dx.slice(0, 60)) : ''}</span>${status(x)}</a>`).join('')}</details>` : ''}
  ${trackLine(c) ? `<div class="card small"><b>${t(TRACKS[c.track])}</b><br>${esc(trackLine(c, t))}<div class="row wrap" style="margin-top:8px">${DECISIONS[c.track].map(d => `<button class="chip ${c.decision === d ? 'on' : ''}" data-decide="${d}">${t(d)}</button>`).join('')}</div></div>` : ''}
  <div class="row wrap" style="margin-top:10px">${MODES.map(([v, l]) => `<button class="chip ${ui.mode === v ? 'on' : ''}" data-mode="${v}">${t(l)}</button>`).join('')}</div>
  <p class="mute small" style="margin-top:4px">${t('View modes recolor the photo to help you look. They do not diagnose.')}</p>
  <div id="viewer"></div><div class="row" style="margin-top:6px"><button class="chip ${ui.pen ? 'on' : ''}" id="pen" aria-pressed="${ui.pen}">✎ ${t('Circle')}</button><button class="chip" id="undo">${t('Undo circle')}</button></div>${strip(c, ui.shot)}${media(c)}
  <button class="ghost" id="retake" style="margin-top:8px">${t('Ask for a new photo of this view')}</button>
  <div class="card" ${ui.shot === 'xray' ? 'hidden' : ''}><button class="ghost" id="scan">✦ ${t('Quick scan this photo')}</button><p class="mute small">${t('Test feature. Color-based guesses that can be wrong or miss problems. Nothing counts until you confirm it.')}</p><div id="sugs"></div></div>
  <h2>${t('Mark as')}</h2><div class="row wrap">${Object.entries(FINDINGS).map(([k, [l, col]]) => `<button class="chip ${ui.type === k ? 'on' : ''}" data-type="${k}"><span style="color:${col}">●</span> ${t(l)}</button>`).join('')}</div>
  <div class="row"><select id="tooth"><option value="">${t('Tooth # (optional)')}</option>${Array.from({ length: 32 }, (_, i) => `<option ${ui.tooth == i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}</select><input id="mnote" placeholder="${t('Note for next mark')}" maxlength="200" value="${esc(ui.note)}"></div>
  <div id="marks"></div>
  <h2>${t('Diagnosis')}</h2><p class="mute small">${t('Written by the dentist. The patient sees it after you send the review.')}</p><textarea id="dx" rows="3" maxlength="1000" placeholder="${t('Type or change the diagnosis')}" aria-label="${t('Diagnosis')}">${esc(c.dx)}</textarea>
  <h2>${t('Explain it to the patient')}</h2><p class="mute small">${t("Pick a starting text, then edit it. It is written in the patient's language.")}</p><div class="row wrap">${Object.keys(EXPLAIN).map(k => `<button class="chip ${c.explain?.key === k ? 'on' : ''}" data-ex="${k}">${t(FINDINGS[k][0])}</button>`).join('')}</div>
  ${['What we saw', 'What to do', 'If you wait'].map((h, i) => `<textarea data-part="${['saw', 'todo', 'wait'][i]}" rows="2" maxlength="300" placeholder="${t(h)}" aria-label="${t(h)}">${esc(c.explain?.[['saw', 'todo', 'wait'][i]])}</textarea>`).join('')}
  <h2>${t('Reply to patient')} ${c.lang === 'es' ? `<span class="badge">${t('Spanish speaker')}</span>` : ''}</h2><div class="row wrap">${[...TEMPLATES[c.lang === 'es' ? 'es' : 'en'], ...custom()].map((x, i) => `<button class="chip" data-tpl="${i}" title="${esc(x)}">${esc(x.slice(0, 28))}…</button>`).join('')}<button class="chip" id="savetpl">＋ ${t('Save reply')}</button></div><textarea id="reply" rows="4" maxlength="2000" placeholder="${t('What you see and what to do next')}">${esc(c.reply)}</textarea>
  <select id="recall">${['', 'Within 48 hours', 'Within 2 weeks', '3 months', '6 months'].map(r => `<option value="${r}" ${c.recall === r ? 'selected' : ''}>${r ? t(r) : t('Next visit') + '…'}</option>`).join('')}</select>
  <h2>${t('Result preview')}</h2><p class="mute small">${t('Uses the photo selected above. Pick what treatment can achieve.')}</p>
  <div class="row wrap" ${ui.shot === 'xray' ? 'hidden' : ''}>${Object.entries(GOALS).map(([k, l]) => `<button class="chip ${c.proj?.ops.includes(k) ? 'on' : ''}" data-op="${k}">${t(l)}</button>`).join('')}</div>
  <div id="proj"></div>
  <textarea id="goals" rows="3" maxlength="600" placeholder="${t('Goals and timeline, for example: whiter in 2 weeks')}" aria-label="${t('Goals and timeline')}">${esc(c.proj?.goals)}</textarea>
  <label class="card small"><input type="checkbox" id="showproj" ${c.proj?.show ? 'checked' : ''}>${t('I approve this preview. Show it to the patient.')}</label>
  <h2>${t('Treatment plan')}</h2>${c.plan.map((p, i) => `<div class="card row between"><span>${esc(p.what)} <span class="mute small">${esc(p.cost)}${p.ins ? ' · ' + t('insurance') + ' ' + esc(p.ins) : ''}</span></span><button class="ghost" data-unplan="${i}" aria-label="${t('Remove')}">✕</button></div>`).join('')}
  <input id="what" placeholder="${t('Treatment')}" maxlength="120"><div class="row"><input id="cost" placeholder="${t('Price')}" inputmode="decimal" maxlength="30"><input id="ins" placeholder="${t('Insurance pays')}" inputmode="decimal" maxlength="30"><button class="ghost" id="addplan">${t('Add')}</button></div>
  <div class="row wrap" style="margin-top:10px">${c.slots.map((x, i) => `<button class="chip" data-unslot="${i}">${when(x)} ✕</button>`).join('')}</div>
  <div class="row"><input type="datetime-local" id="slot" aria-label="${t('Appointment time')}"><button class="ghost" id="addslot">${t('Offer time')}</button></div>${c.booked ? `<p><span class="badge done">${t('Booked')}</span> ${when(c.booked)}</p>` : ''}
  <h2>${t('Visit note for billing')}</h2><select id="evalcode" aria-label="${t('Evaluation code')}"><option>D0170</option><option>D0140</option><option>D0171</option></select><button class="ghost" id="copynote" style="margin-top:8px">${t('Copy visit note')}</button>
  <button class="primary" id="finish">${t(c.status === 'reviewed' ? 'Update review' : 'Send review')}</button>${messageLink(`#/dthread/${(await profileFor(c)).id}.${await doctorFor(c)}`)}`;
  const v = await viewer($('#viewer'), c.photos[ui.shot], () => numbered(c, ui.shot), async (x, y) => {
    c.marks.push({ shot: ui.shot, x, y, type: ui.type, tooth: ui.tooth, note: $('#mnote').value.trim() });
    $('#mnote').value = ui.note = '';
    await saveCase(c); list();
  }, () => c.draw.filter(d => d.shot === ui.shot).map(d => d.pts), async pts => { c.draw.push({ shot: ui.shot, pts }); await saveCase(c); });
  v.mode(ui.mode); v.pen(ui.pen);
  const list = () => { $('#marks').innerHTML = c.marks.map((m, i) => markEdit(c, m, i)).join('');
    on('[data-del]', 'click', async el => { c.marks.splice(+el.dataset.del, 1); await saveCase(c); list(); v.draw(); });
    on('[data-edit]', 'change', async el => { const m = c.marks[+el.dataset.i]; m[el.dataset.edit] = el.value.trim(); if (el.dataset.edit === 'type') el.closest('.card').style.setProperty('--c', FINDINGS[m.type][1]); await saveCase(c); v.draw(); });
  };
  list();
  const pick = (attr, key, el) => { ui[key] = el.dataset[attr]; $$(`[data-${attr}]`).forEach(b => b.classList.toggle('on', b === el)); };
  on('[data-mode]', 'click', el => { pick('mode', 'mode', el); v.mode(ui.mode); });
  on('[data-type]', 'click', el => pick('type', 'type', el));
  on('#pen', 'click', el => { ui.pen = !ui.pen; v.pen(ui.pen); el.classList.toggle('on', ui.pen); el.setAttribute('aria-pressed', ui.pen); });
  on('#undo', 'click', async () => { const i = c.draw.findLastIndex(d => d.shot === ui.shot); if (i >= 0) { c.draw.splice(i, 1); await saveCase(c); v.draw(); } });
  on('[data-tpl]', 'click', async el => { $('#reply').value = [...TEMPLATES[c.lang === 'es' ? 'es' : 'en'], ...custom()][+el.dataset.tpl]; await keep(); });
  on('#savetpl', 'click', async () => { const x = $('#reply').value.trim(); if (!x) return toast(t('Write the reply first')); try { localStorage.setItem('tv-templates', JSON.stringify([...custom(), x])); } catch { return toast(t('Could not save')); } await keep(); review(id); });
  const redo = async () => { await keep(); const top = scrollY; await review(id); scrollTo(0, top); };
  on('#addplan', 'click', () => { const what = $('#what').value.trim(); if (!what) return toast(t('Name the treatment')); c.plan.push({ what, cost: $('#cost').value.trim(), ins: $('#ins').value.trim() }); redo(); });
  on('[data-unplan]', 'click', el => { c.plan.splice(+el.dataset.unplan, 1); redo(); });
  on('#addslot', 'click', () => { const x = $('#slot').value; if (!x || new Date(x) < new Date()) return toast(t('Pick a future time')); c.slots.push(x); redo(); });
  on('[data-unslot]', 'click', el => { c.slots.splice(+el.dataset.unslot, 1); redo(); });
  on('[data-decide]', 'click', async el => { c.decision = el.dataset.decide; $$('[data-decide]').forEach(b => b.classList.toggle('on', b === el)); await saveCase(c); });
  on('#copynote', 'click', async () => { await keep(); try { await navigator.clipboard.writeText(visitNote(c, $('#evalcode').value, FINDINGS, t, locale())); toast(t('Visit note copied')); } catch { toast(t('Could not copy')); } });
  on('#tooth', 'change', el => ui.tooth = el.value);
  on('#mnote', 'input', el => ui.note = el.value);
  const proj = () => c.proj ??= { shot: ui.shot, ops: [], goals: '', show: false };
  // Changing the picture takes back the approval, so the patient never sees one the dentist has not looked at.
  const changed = async () => { c.proj.show = false; $('#showproj').checked = false; await saveCase(c); await showPreview($('#proj'), c, c.proj); };
  on('[data-op]', 'click', async el => { const p = proj(), k = el.dataset.op, i = p.ops.indexOf(k); i < 0 ? p.ops.push(k) : p.ops.splice(i, 1); p.shot = ui.shot; el.classList.toggle('on', i < 0); await changed(); });
  on('#goals', 'change', async el => { proj().goals = el.value.trim(); await saveCase(c); });
  on('#showproj', 'change', async el => { proj().show = el.checked; await saveCase(c); });
  const suggest = () => {
    const box = $('#sugs'), mine = ui.sugs?.shot === ui.shot ? ui.sugs.items : null;
    if (!mine) return;
    box.innerHTML = mine.map((s, i) => `<div class="row between" style="margin-top:8px;--c:${FINDINGS[s.type][1]}"><span><span class="dot"></span> ${t(FINDINGS[s.type][0])} <span class="mute small">(${Math.round(s.x * 100)}%, ${Math.round(s.y * 100)}%)</span></span><span class="row"><button class="chip on" data-yes="${i}">${t('Confirm')}</button><button class="chip" data-nope="${i}">${t('Dismiss')}</button></span></div>`).join('') || `<p class="small">${t('Nothing flagged. Still check the photo yourself.')}</p>`;
    on('[data-yes]', 'click', async el => { const [s] = mine.splice(+el.dataset.yes, 1); c.marks.push({ shot: ui.shot, ...s, tooth: '', note: '' }); await saveCase(c); list(); v.draw(); suggest(); });
    on('[data-nope]', 'click', el => { mine.splice(+el.dataset.nope, 1); suggest(); });
  };
  on('#scan', 'click', async b => { b.disabled = true; const shot = ui.shot; try { ui.sugs = { shot, items: await scan(c.photos[shot].src) }; suggest(); } catch { toast(t("Couldn't read that photo. Try a JPEG.")); } b.disabled = false; });
  suggest();
  if (c.proj) showPreview($('#proj'), c, c.proj);
  on('#retake', 'click', async b => {
    const name = SHOTS.find(s => s.id === ui.shot).name, p = await profileFor(c), d = await doctorFor(c);
    const text = c.lang === 'es' ? `Necesito una foto nueva: ${tIn('es', name)}. Toca Revisión y envíala otra vez.` : `I need a new photo: ${name}. Tap Check and send it again.`;
    b.disabled = true; await P.post(p.id, d, 'dentist', text); toast(t('Request sent'));
  });
  on('[data-photo]', 'click', async el => { ui.shot = el.dataset.photo; await keep(); review(id); });
  const keep = async () => {
    const [saw, todo, wait] = ['saw', 'todo', 'wait'].map(k => $(`[data-part="${k}"]`).value.trim());
    c.explain = saw || todo || wait ? { key: c.explain?.key ?? '', lang: c.explain?.lang ?? (c.lang === 'es' ? 'es' : 'en'), saw, todo, wait } : null;
    c.reply = $('#reply').value; c.dx = $('#dx').value.trim(); c.recall = $('#recall').value; await saveCase(c); };
  on('#reply,#recall,#dx,[data-part]', 'change', keep);
  on('[data-ex]', 'click', async el => { const key = el.dataset.ex, lang = c.lang === 'es' ? 'es' : 'en', [saw, todo, wait] = EXPLAIN[key][lang]; c.explain = { key, lang, saw, todo, wait }; $(`[data-part="saw"]`).value = saw; $(`[data-part="todo"]`).value = todo; $(`[data-part="wait"]`).value = wait; $$('[data-ex]').forEach(b => b.classList.toggle('on', b === el)); await keep(); });
  on('#finish', 'click', async () => { if (!$('#reply').value.trim()) return toast(t('Write a short reply first')); c.status = 'reviewed'; c.reviewedAt ??= Date.now(); await keep(); toast(t('Review sent')); location.hash = '#/inbox'; });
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

const DENTIST = ['inbox', 'case', 'invitenew', 'office', 'me', 'dvisits', 'dmessages', 'dthread', 'today', 'watch', 'fill', 'dplans'], PATIENT = ['', 'family', 'kit', 'result', 'new', 'capture', 'send', 'visits', 'book', 'messages', 'thread', 'profile', 'doctors', 'progress', 'brush', 'pay', 'healing', 'openings', 'plans', 'prep'];
async function route() {
  stopCamera(); hush(); coach = false; clearInterval(timer); if (rec?.state === 'recording') rec.stop(); urls.forEach(URL.revokeObjectURL); urls = [];
  const [, page = '', id] = location.hash.split('/');
  P ??= people({ app, $, $$, on, esc, t, toast, stamp, allCases, getKV, setKV, getLang, setLang, calendar });
  C ??= care({ app, $, $$, on, esc, t, toast, stamp, getKV, setKV, getLang, calendar, P });
  const u = cloud.user();
  if (u?.role === 'owner' && !['owner', 'account'].includes(page)) return location.replace('#/owner');
  if (u?.role === 'doctor' && PATIENT.includes(page)) return location.replace('#/inbox');
  if (u?.role === 'patient' && DENTIST.includes(page)) return location.replace('#/');
  role = u ? (u.role === 'doctor' ? 'dentist' : 'patient') : DENTIST.includes(page) ? 'dentist' : 'patient';
  document.querySelector('.roles').hidden = !!u;
  const acct = document.querySelector('#acct'); acct.textContent = t(u ? 'Account' : 'Sign in');
  document.documentElement.lang = getLang();
  const es = document.querySelector('#lang'); es.textContent = getLang() === 'es' ? 'EN' : 'ES';
  document.querySelectorAll('[data-role]').forEach(b => { b.classList.toggle('on', b.dataset.role === role); b.textContent = t(b.dataset.role === 'dentist' ? 'Dentist' : 'Patient'); });
  const items = role === 'patient'
    ? [['#/', '⌂', t('Home'), ['', 'family', 'kit', 'result']], ['#/new', '◉', t('Check'), ['new', 'capture', 'send']], ['#/visits', '▦', t('Visits'), ['visits', 'book']], ['#/messages', '✉', t('Messages'), ['messages', 'thread']], ['#/profile', '☺', t('Profile'), ['profile', 'doctors', 'progress', 'brush', 'pay']]]
    : [['#/inbox', '▤', t('Inbox'), ['inbox', 'case']], ['#/dvisits', '◷', t('Visits'), ['dvisits']], ['#/dmessages', '✉', t('Messages'), ['dmessages', 'dthread']], ['#/office', '▦', t('Office'), ['office', 'invitenew']], ['#/me', '☺', t('Profile'), ['me']]];
  tabs.hidden = page === 'owner' || u?.role === 'owner';
  tabs.innerHTML = items.map(([h, i, l, k]) => `<a href="${h}" class="${k.includes(page) ? 'on' : ''}"><span>${i}</span>${l}</a>`).join('');
  if (!quiet) scrollTo(0, 0);
  if (page === 'send' && u) sendTo = await P.doctors();
  const pages = { healing: () => C.healing(), openings: () => C.openings(), plans: () => C.plans(), prep: () => C.prep(id), today: () => C.today(), watch: () => C.watch(), fill: () => C.fill(), dplans: () => C.dplans(), owner: () => owner({ app, $, on, esc, t, toast, done: signedChange }), pay: () => P.pay(id), privacy: () => privacy({ app }), account: () => account({ app, $, on, esc, t, toast, done: signedChange }), '': home, family: household, profile: () => P.profile(id), doctors: () => P.doctorList(), me: () => P.doctorProfile(id), book: () => P.book(id), visits: () => P.visits('patient'), dvisits: () => P.visits('dentist'), messages: () => P.inboxMessages('patient'), dmessages: () => P.inboxMessages('dentist'), thread: () => P.thread('patient', id), dthread: () => P.thread('dentist', id), new: symptoms, capture, send, result: () => result(id), inbox, case: () => review(id), progress: () => compare(), brush, kit, invite: () => invited(id), invitenew: invite, office };
  try { await (pages[page] ?? home)(); }
  catch (e) { console.warn(e); if (!cloud.on()) throw e; app.innerHTML = `<div class="card">${t('Could not reach the server. Check your connection and try again.')}<br><a class="ghost" href="#/account">${t('Account')}</a></div>`; }
}
async function signedChange(how) {
  if (how === 'out') { draft = null; clearTimeout(saving); await clearDraft(); try { localStorage.removeItem('tv-me'); localStorage.removeItem('tv-doc'); } catch {} }
  const home = { doctor: '#/inbox', owner: '#/owner' }[cloud.user()?.role] ?? '#/';
  if (how === 'in' && location.hash !== home) location.hash = home; else route();
}
let quiet = false;
// Signed in, new messages and answers show up without reloading. Never redraws over something being typed.
async function refresh() {
  if (!cloud.on() || document.hidden || !/^#\/(|result|visits|dvisits|today|watch|openings|messages|dmessages|thread|dthread|inbox)(\/|$)/.test(location.hash || '#/')) return;
  if (app.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  if ($('#msg')?.value) return;
  const top = scrollY; quiet = true;
  try { await route(); } finally { quiet = false; scrollTo(0, top); }
}
setInterval(refresh, 20000);
document.addEventListener('visibilitychange', refresh);
addEventListener('unhandledrejection', () => cloud.on() && toast(t('Could not reach the server. Check your connection and try again.')));
document.querySelector('#lang').onclick = () => { setLang(getLang() === 'es' ? 'en' : 'es'); if (draft) draft.lang = getLang(); route(); };
document.querySelectorAll('[data-role]').forEach(b => b.onclick = () => { const [, page, id] = location.hash.split('/'), dentist = b.dataset.role === 'dentist';
  location.hash = dentist ? (page === 'result' && id ? '#/case/' + id : '#/inbox') : (page === 'case' && id ? '#/result/' + id : '#/'); });
['input', 'change', 'click'].forEach(e => app.addEventListener(e, () => { if (draft && /^#\/(new|capture|send)$/.test(location.hash)) persist(); }));
addEventListener('hashchange', route);
await cloud.init().catch(e => console.warn(e));
if (cloud.isRecovering() && cloud.user()) location.replace('#/account'); // arrived from a password reset email
draft = await getDraft().catch(() => null) ?? null;
if (!location.hash && cloud.user()) location.replace({ doctor: '#/inbox', owner: '#/owner' }[cloud.user().role] ?? '#/');
route();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
