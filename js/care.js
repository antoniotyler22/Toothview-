// Healing check-ins, earlier openings, treatment plans and visit day. Both sides.
import { VISITS, SURGERIES } from './visits.js';
import { PROCEDURES } from './tracks.js';
import { openSlots, inZone, DEFAULT_SCHEDULE } from './slots.js';
import { amount, money } from './pay.js';
import * as cloud from './cloud.js';

export const DEFAULT_CONSENT = 'I agree to the exam and the treatment my dentist explained. I can ask questions or stop at any time.';
const WANTS = ['Explain each step', 'Stop signal', 'Music or headphones', 'Extra numbing'];
const TYPES = Object.values(VISITS).flat(), PROCS = [...new Set([...PROCEDURES, ...SURGERIES])];

export function care({ app, $, $$, on, esc, t, toast, stamp, getKV, setKV, getLang, calendar, P }) {
  const uid = () => crypto.randomUUID();
  const list = async k => await getKV(k) ?? [];
  const put = async (k, item) => { const all = await list(k), i = all.findIndex(x => x.id === item.id); i < 0 ? all.push(item) : all.splice(i, 1, item); await setKV(k, all); };
  const locale = () => getLang() === 'es' ? 'es-US' : 'en-US';
  const day = (s, o = { weekday: 'short', month: 'short', day: 'numeric' }) => new Date(s.slice(0, 10) + 'T12:00').toLocaleDateString(locale(), o);
  const nowAt = d => inZone(new Date(), d?.schedule?.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
  const card = (...x) => `<div class="card">${x.join('')}</div>`;
  const badge = (text, c = 'done') => `<span class="badge ${c}">${text}</span>`;
  const top = (name, b = '') => `<div class="row between"><b>${name}</b>${b}</div>`;
  const small = text => `<p class="mute small">${text}</p>`;
  const head = (title, sub = '') => `<h1>${t(title)}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}`;

  // The patient and the dentist the patient is using. Draws a helpful card when either is missing.
  async function who(title) {
    const p = await P.current(), ds = await P.doctors(), d = ds.find(x => x.id === P.myDoc()) ?? ds[0];
    if (!p) { app.innerHTML = `${head(title)}<div class="card mute">${t('Create your profile first')} <a class="ghost" href="#/profile/new">${t('New profile')}</a></div>`; return null; }
    if (!d) { app.innerHTML = `${head(title)}<div class="card mute">${t('No approved dentist yet.')}</div>`; return null; }
    return { p, d, ds };
  }
  // The dentist looking at their own side.
  async function me() {
    const ds = await P.doctors(), d = cloud.on() ? ds[0] : ds.find(x => x.id === P.myDoc()) ?? ds[0];
    return { d, ps: await P.patients() };
  }
  const nameOf = (ps, id) => ps.find(x => x.id === id)?.name ?? t('Patient');
  const say = (pid, did, text) => P.post(pid, did, 'dentist', text);

  // ---- 1. Healing ----
  async function healing() {
    const w = await who('How is it healing?'); if (!w) return;
    const { p, d } = w, past = (await list('checkins')).filter(c => c.pid === p.id && c.did === d.id).sort((a, b) => b.at - a.at);
    const s = { pain: 0, swelling: false, bleeding: false, fever: false, photo: '', procedure: past[0]?.procedure ?? '' };
    const since = past[0] ? past[0].day + Math.floor((Date.now() - past[0].at) / 864e5) : 1;
    app.innerHTML = `${head('How is it healing?', esc(P.docName(d)))}
    ${card(`<label class="small mute" for="proc">${t('Procedure')}</label><select id="proc"><option value="">${t('Choose one')}…</option>${PROCS.map(x => `<option value="${esc(x)}" ${x === s.procedure ? 'selected' : ''}>${t(x)}</option>`).join('')}</select><label class="small mute" for="dayn">${t('Days since the procedure')}</label><input id="dayn" type="number" min="0" max="90" value="${Math.min(90, since)}">`)}
    ${card(`<b>${t('Pain right now')}</b><div class="row between" style="margin-top:8px">${[1, 2, 3, 4, 5].map(n => `<button class="chip" data-pain="${n}">${n}</button>`).join('')}</div><div class="row between mute small"><span>${t('Very little')}</span><span>${t('Very bad')}</span></div>`)}
    ${card(`<b>${t('Anything else?')}</b><div class="row wrap" style="margin-top:8px">${[['swelling', 'Swelling'], ['bleeding', 'Bleeding'], ['fever', 'Fever']].map(([k, l]) => `<button class="chip" data-flag="${k}" aria-pressed="false">${t(l)}</button>`).join('')}</div><textarea id="note" rows="2" maxlength="500" placeholder="${t('Write a message')}"></textarea><label class="small mute" for="photo">${t('Add a photo of the area')}</label><input id="photo" type="file" accept="image/*" capture="environment">`)}
    ${d.aftercare ? card(`<b>${t("Your dentist's care instructions")}</b><p class="small" style="white-space:pre-line">${esc(d.aftercare)}</p>`) : ''}
    <p class="card small" id="alarm" hidden>${t('This can need care today. Send it, then call the office.')}${d.phone ? ` <a href="tel:${esc(d.phone)}" style="color:var(--accent)">${esc(d.phone)}</a>` : ''}</p>
    <button class="primary" id="go">${t('Send to my dentist')}</button>
    ${small(t('Trouble breathing or swallowing: call 911 now. This is not watched around the clock.'))}
    ${past.length ? `<h2>${t('Sent before')}</h2>${past.slice(0, 7).map(c => card(top(`${t('Day')} ${c.day} · ${t('Pain')} ${c.pain}/5`, badge(t(c.handled ? 'Seen' : 'Sent'), c.handled ? 'done' : 'soon')), small(stamp(c.at)))).join('')}` : ''}`;
    const alarm = () => $('#alarm').hidden = !(s.pain >= 4 || s.fever || s.bleeding);
    on('[data-pain]', 'click', el => { s.pain = +el.dataset.pain; $$('[data-pain]').forEach(x => x.classList.toggle('on', x === el)); alarm(); });
    on('[data-flag]', 'click', el => { const k = el.dataset.flag; s[k] = !s[k]; el.classList.toggle('on', s[k]); el.setAttribute('aria-pressed', s[k]); alarm(); });
    on('#photo', 'change', async el => { try { s.photo = await shrink(el.files[0]); toast(t('Photo added')); } catch { s.photo = ''; el.value = ''; toast(t('Could not read that photo')); } });
    on('#go', 'click', async b => {
      const procedure = $('#proc').value;
      if (!procedure) return toast(t('Choose the procedure'));
      if (!s.pain) return toast(t('Tap your pain level'));
      b.disabled = true;
      await put('checkins', { id: uid(), pid: p.id, did: d.id, procedure, day: Math.max(0, Math.min(90, +$('#dayn').value || 0)), pain: s.pain, swelling: s.swelling, bleeding: s.bleeding, fever: s.fever, note: $('#note').value.trim(), photo: s.photo || null, handled: false, at: Date.now() });
      toast(t('Sent')); healing();
    });
  }
  async function shrink(file) {
    const bmp = await createImageBitmap(file), k = Math.min(1, 700 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    for (const q of [.75, .6, .45, .3]) { const out = c.toDataURL('image/jpeg', q); if (out.length <= 200000) return out; }
    throw new Error('too big');
  }

  const level = (c, before) => c.fever || c.bleeding || c.pain >= 4 || (before && c.pain - before.pain >= 2) || (c.swelling && c.day >= 3) ? 0 : c.swelling || c.pain === 3 ? 1 : 2;
  async function watch() {
    const { d, ps } = await me(), all = (await list('checkins')).filter(c => c.did === d?.id).sort((a, b) => b.at - a.at);
    const cases = [...new Set(all.map(c => c.pid))].map(pid => { const h = all.filter(c => c.pid === pid); return { c: h[0], h, rank: h[0].handled ? 3 : level(h[0], h[1]) }; }).filter(x => Date.now() - x.c.at < 14 * 864e5).sort((a, b) => a.rank - b.rank || b.c.at - a.c.at);
    // Confirmed surgery visits from the last week with no check-in since.
    const now = nowAt(d), from = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
    const quiet = (await list('visits')).filter(v => v.did === d?.id && v.status === 'confirmed' && SURGERIES.includes(v.type) && v.when < now && v.when >= from && !all.some(c => c.pid === v.pid && c.at >= Date.parse(v.when.slice(0, 10) + 'T00:00')));
    const LABEL = [['Call today', 'urgent'], ['Watch', 'soon'], ['On track', 'done'], ['Seen', 'done']];
    app.innerHTML = `${head('Healing watch', t('Recent procedures, worst first'))}${cases.map(({ c, h, rank }) => card(
      top(esc(nameOf(ps, c.pid)), badge(t(LABEL[rank][0]), LABEL[rank][1])),
      small(`${t(c.procedure || 'Procedure')} · ${t('Day')} ${c.day} · ${t('Pain')} ${h.slice(0, 4).reverse().map(x => x.pain).join(' → ')}/5${[['swelling', 'Swelling'], ['bleeding', 'Bleeding'], ['fever', 'Fever']].filter(([k]) => c[k]).map(([, l]) => ' · ' + t(l)).join('')}`),
      c.note ? `<p class="small">“${esc(c.note)}”</p>` : '', c.photo ? `<img class="thumb" src="${esc(c.photo)}" alt="${t('Photo of the area')}">` : '',
      `<div class="row wrap" style="margin-top:8px">${ps.find(x => x.id === c.pid)?.phone ? `<a class="chip" href="tel:${esc(ps.find(x => x.id === c.pid).phone)}">${t('Call')}</a>` : ''}<a class="chip" href="#/dthread/${c.pid}.${c.did}">${t('Message')}</a>${c.handled ? '' : `<button class="chip on" data-seen="${c.id}">${t('Mark seen')}</button>`}</div>`)).join('') || card(small(t('No check-ins yet.')))}
    ${quiet.map(v => card(top(esc(nameOf(ps, v.pid)), badge(t('No reply'), 'soon')), small(`${t(v.type)} · ${day(v.when)}`), `<button class="chip" data-nudge="${v.pid}">${t('Send a reminder')}</button>`)).join('')}
    <p class="mute small" style="margin-top:10px">${t('The order is a sorting aid, not a diagnosis. Read every check-in.')}</p>`;
    on('[data-seen]', 'click', async el => { const c = all.find(x => x.id === el.dataset.seen); c.handled = true; await put('checkins', c); watch(); });
    on('[data-nudge]', 'click', async el => { el.disabled = true; await say(el.dataset.nudge, d.id, t('How are you healing? Please send a check-in from the Home screen.')); toast(t('Reminder sent')); });
  }

  // ---- 2. Earlier openings ----
  const partOf = s => +s.slice(11, 13) < 12 ? 'am' : 'pm';
  const weekday = s => new Date(s.slice(0, 10) + 'T12:00').getDay();
  const fits = (w, s) => (!w.days.length || w.days.includes(weekday(s))) && (!w.parts.length || w.parts.includes(partOf(s)));
  const dayName = n => new Date(Date.UTC(2023, 0, 1 + n)).toLocaleDateString(locale(), { weekday: 'short', timeZone: 'UTC' });
  let unsaved = null; // day and time choices not yet saved survive a redraw
  async function openings() {
    const w = await who('Earlier openings'); if (!w) return;
    const { p, d, ds } = w, key = p.id + '.' + d.id;
    const wait = (await list('waitlist')).find(x => x.id === key);
    const offers = (await list('offers')).filter(o => o.pid === p.id && o.status === 'open' && o.when > nowAt(ds.find(x => x.id === o.did)));
    if (unsaved?.key !== key) unsaved = null;
    const days = new Set(unsaved?.days ?? wait?.days ?? [1, 2, 3, 4, 5]), parts = new Set(unsaved?.parts ?? wait?.parts ?? ['am', 'pm']);
    app.innerHTML = `${head('Earlier openings', esc(P.docName(d)))}
    ${offers.map(o => card(top(stamp(o.when), badge(t('Open now'), 'soon')), small(`${t(o.type)} · ${esc(P.docName(ds.find(x => x.id === o.did)))}`), `<button class="primary" data-take="${o.id}">${t('Take this time')}</button>`)).join('') || card(small(t('No earlier time right now.')))}
    <h2>${t('Tell me about openings')}</h2>${card(small(t('Which days work for you?')), `<div class="row wrap">${[1, 2, 3, 4, 5, 6, 0].map(n => `<button class="chip ${days.has(n) ? 'on' : ''}" data-wd="${n}">${dayName(n)}</button>`).join('')}</div>`, `<div class="row wrap" style="margin-top:8px">${[['am', 'Mornings'], ['pm', 'Afternoons']].map(([k, l]) => `<button class="chip ${parts.has(k) ? 'on' : ''}" data-part="${k}">${t(l)}</button>`).join('')}</div>`, `<button class="primary" id="join">${t(wait ? 'Update' : 'Put me on the list')}</button>`, wait ? `<button class="ghost" id="leave" style="margin-top:8px">${t('Take me off the list')}</button>` : '')}
    ${small(t('The first person to accept gets the time. Open the app to see offers: there are no phone alerts yet.'))}`;
    const flip = (set, v, el) => { set.has(v) ? set.delete(v) : set.add(v); el.classList.toggle('on', set.has(v)); unsaved = { key, days: [...days], parts: [...parts] }; };
    on('[data-wd]', 'click', el => flip(days, +el.dataset.wd, el));
    on('[data-part]', 'click', el => flip(parts, el.dataset.part, el));
    on('#join', 'click', async () => { if (!days.size || !parts.size) return toast(t('Pick at least one day and time')); await put('waitlist', { id: key, pid: p.id, did: d.id, days: [...days].sort(), parts: [...parts] }); unsaved = null; toast(t('Saved')); openings(); });
    on('#leave', 'click', async () => { await setKV('waitlist', (await list('waitlist')).filter(x => x.id !== key)); toast(t('Removed')); openings(); });
    on('[data-take]', 'click', async b => {
      const o = offers.find(x => x.id === b.dataset.take); b.disabled = true;
      const visits = await list('visits');
      try {
        if (!cloud.on() && visits.some(v => v.did === o.did && v.when === o.when && v.status !== 'declined')) throw new Error('taken');
        await put('visits', { id: uid(), pid: o.pid, did: o.did, type: o.type, when: o.when, note: '', status: cloud.on() ? 'requested' : 'confirmed', made: Date.now() });
      } catch { toast(t('That time was just taken. Pick another.')); return openings(); }
      if (!cloud.on()) await setKV('offers', (await list('offers')).map(x => x.id === o.id ? { ...x, status: 'taken' } : x.did === o.did && x.when === o.when && x.status === 'open' ? { ...x, status: 'gone' } : x));
      const later = visits.find(v => v.pid === o.pid && v.did === o.did && v.when > o.when && v.status !== 'declined');
      if (later && confirm(`${t('Cancel your later visit?')} ${stamp(later.when)}`)) await setKV('visits', (await list('visits')).filter(v => v.id !== later.id));
      toast(t('The time is yours')); location.hash = '#/visits';
    });
  }

  async function openFor(d) {
    if (cloud.on()) return (await cloud.openTimes(d.id)).slots ?? [];
    const s = { ...DEFAULT_SCHEDULE, ...d.schedule, zone: d.schedule?.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone };
    const taken = (await list('visits')).filter(v => v.did === d.id && v.status !== 'declined').map(v => [v.when, new Date(Date.parse(v.when + 'Z') + s.minutes * 6e4).toISOString().slice(0, 16)]);
    return openSlots(s, nowAt(d), taken);
  }
  async function fill() {
    const { d, ps } = await me(); if (!d) return location.replace('#/account');
    const waiting = (await list('waitlist')).filter(x => x.did === d.id), offers = (await list('offers')).filter(o => o.did === d.id);
    let slots = []; try { slots = (await openFor(d)).slice(0, 40); } catch {}
    const month = new Date().toISOString().slice(0, 7), filled = offers.filter(o => o.status === 'taken' && o.when.startsWith(month)).length;
    let when = slots[0] ?? '', type = TYPES.find(x => d.services?.includes(x)) ?? TYPES[0];
    app.innerHTML = `${head('Fill a cancellation', t('Offer an open time to people waiting'))}
    ${card(`<label class="small mute" for="slot">${t('Open time')}</label><select id="slot">${slots.map(x => `<option value="${x}">${stamp(x)}</option>`).join('') || `<option value="">${t('No open times.')}</option>`}</select><label class="small mute" for="otype">${t('Type of visit')}</label><select id="otype">${TYPES.filter(x => !d.services?.length || d.services.includes(x)).map(x => `<option value="${esc(x)}" ${x === type ? 'selected' : ''}>${t(x)}</option>`).join('')}</select>`)}
    <div id="can"></div>
    ${card(top(t('Filled this month'), badge(filled)), small(t('Open times that would have sat empty')))}
    ${offers.filter(o => o.status === 'open' && o.when > nowAt(d)).map(o => card(top(esc(nameOf(ps, o.pid)), badge(t('Offered'), 'soon')), small(stamp(o.when)))).join('')}`;
    const draw = () => {
      const can = waiting.filter(w => when && fits(w, when) && !offers.some(o => o.pid === w.pid && o.when === when && o.status === 'open'));
      $('#can').innerHTML = card(`<b>${t('Waiting patients who can take it')}: ${can.length}</b>`, can.map(w => `<label class="small" style="display:block;margin-top:8px"><input type="checkbox" data-w="${w.pid}" checked> ${esc(nameOf(ps, w.pid))}</label>`).join(''), can.length ? `<button class="primary" id="offer">${t('Offer this time')}</button>` : small(t('No one on the list fits this time.')));
      on('#offer', 'click', async b => {
        const ids = $$('[data-w]').filter(x => x.checked).map(x => x.dataset.w); if (!ids.length) return toast(t('Choose who to offer it to'));
        b.disabled = true;
        for (const pid of ids) await put('offers', { id: uid(), pid, did: d.id, when, type, status: 'open' });
        toast(t('Offer sent')); fill();
      });
    };
    on('#slot', 'change', el => { when = el.value; draw(); });
    on('#otype', 'change', el => type = el.value);
    draw();
  }

  // ---- 3. Treatment plans ----
  const totals = pl => {
    const rows = pl.items.map(i => [amount(i.cost, pl.currency), amount(i.ins, pl.currency) ?? 0]);
    if (rows.some(r => r[0] === null)) return null;
    const cost = rows.reduce((n, r) => n + r[0], 0), ins = rows.reduce((n, r) => n + Math.min(r[0], r[1]), 0);
    return { cost, ins, pay: cost - ins };
  };
  const PSTATE = { sent: ['Waiting', 'soon'], approved: ['Approved', 'done'], question: ['Has a question', 'urgent'] };
  const itemRows = pl => pl.items.map((i, n) => `<div class="row between" style="margin-top:6px"><b>${n + 1}. ${esc(i.what)}</b><b>${amount(i.cost, pl.currency) === null ? esc(i.cost) : money(amount(i.cost, pl.currency), pl.currency)}</b></div>${i.explain ? small(esc(i.explain)) : ''}`).join('');
  async function plans() {
    const w = await who('Treatment plan'); if (!w) return;
    const { p, ds } = w, all = (await list('plans')).filter(x => x.pid === p.id).sort((a, b) => b.at - a.at);
    app.innerHTML = `${head('Treatment plan', t('In plain words, before you say yes'))}${all.map(pl => { const sum = totals(pl); return card(top(esc(P.docName(ds.find(x => x.id === pl.did))), badge(t(PSTATE[pl.status][0]), PSTATE[pl.status][1])), itemRows(pl),
      sum ? `<hr style="border:0;border-top:1px solid var(--line);margin:10px 0"><div class="row between"><span>${t('Total')}</span><span>${money(sum.cost, pl.currency)}</span></div><div class="row between mute small"><span>${t('Insurance estimate')}</span><span>− ${money(sum.ins, pl.currency)}</span></div><div class="row between"><b>${t('You pay about')}</b><b>${money(sum.pay, pl.currency)}</b></div>` : '',
      pl.if_wait ? `<p class="small" style="margin-top:8px"><b>${t('If you wait')}:</b> ${esc(pl.if_wait)}</p>` : '', small(t('Estimates only. The office confirms the final price.')),
      pl.status === 'approved' ? `<a class="primary" href="#/book/${pl.did}">${t('Book a visit')}</a>` : `<button class="primary" data-yes="${pl.id}">${t('Approve and pick a time')}</button><textarea id="q-${pl.id}" rows="2" maxlength="500" placeholder="${t('Ask a question')}"></textarea><button class="ghost" data-ask="${pl.id}">${t('Send question')}</button>`); }).join('') || card(small(t('No plan yet. Your dentist sends it here.')))}
    ${small(t('Approving tells the office you want to go ahead. It is not a payment or a consent form.'))}`;
    for (const pl of all) if (!pl.opened) { pl.opened = Date.now(); await put('plans', pl); }
    on('[data-yes]', 'click', async el => { const pl = all.find(x => x.id === el.dataset.yes); pl.status = 'approved'; await put('plans', pl); toast(t('Approved')); location.hash = '#/book/' + pl.did; });
    on('[data-ask]', 'click', async el => { const pl = all.find(x => x.id === el.dataset.ask), q = $('#q-' + pl.id).value.trim(); if (!q) return toast(t('Write your question')); pl.status = 'question'; pl.question = q; await put('plans', pl); await P.post(pl.pid, pl.did, 'patient', q); toast(t('Sent')); plans(); });
  }
  let building = [];
  async function dplans() {
    const { d, ps } = await me(); if (!d) return location.replace('#/account');
    const all = (await list('plans')).filter(x => x.did === d.id).sort((a, b) => b.at - a.at), month = new Date().toISOString().slice(0, 7);
    const sentNow = all.filter(x => new Date(x.at).toISOString().startsWith(month)), yes = sentNow.filter(x => x.status === 'approved');
    const currency = d.currency ?? 'USD';
    app.innerHTML = `${head('Plans sent', t('See who is waiting on you, or you on them'))}
    ${card(top(t('This month'), badge(`${yes.length}/${sentNow.length} ${t('approved')}`)), small(`${money(yes.reduce((n, x) => n + (totals(x)?.cost ?? 0), 0), currency)} ${t('in accepted treatment')}`))}
    ${all.map(pl => card(top(esc(nameOf(ps, pl.pid)), pl.status === 'sent' && !pl.opened ? badge(t('Not opened'), 'soon') : badge(t(PSTATE[pl.status][0]), PSTATE[pl.status][1])), small(`${pl.items.map(i => esc(i.what)).join(', ')} · ${stamp(pl.at)}`), pl.status === 'question' ? `<p class="small">“${esc(pl.question)}”</p>` : '',
      `<div class="row wrap" style="margin-top:8px"><a class="chip" href="#/dthread/${pl.pid}.${pl.did}">${t(pl.status === 'question' ? 'Reply' : 'Message')}</a>${pl.status === 'sent' ? `<button class="chip" data-nudge="${pl.id}">${t('Send a reminder')}</button>` : ''}<button class="chip" data-del="${pl.id}">${t('Remove')}</button></div>`)).join('')}
    <h2>${t('New plan')}</h2>${ps.length ? card(`<label class="small mute" for="pp">${t('Patient')}</label><select id="pp">${ps.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select>
      <div id="items"></div><input id="what" maxlength="120" placeholder="${t('Treatment')}"><input id="explain" maxlength="300" placeholder="${t('Explain it in plain words')}"><div class="row"><input id="cost" inputmode="decimal" maxlength="30" placeholder="${t('Price')} (${currency})"><input id="ins" inputmode="decimal" maxlength="30" placeholder="${t('Insurance pays')}"></div><button class="ghost" id="additem" style="margin-top:8px">${t('Add')}</button>
      <textarea id="ifwait" rows="2" maxlength="500" placeholder="${t('What happens if they wait?')}"></textarea><button class="primary" id="sendplan">${t('Send plan')}</button>`) : card(small(t('Patients appear here after they send you a check, message or visit request.')))}`;
    const drawItems = () => { if (!$('#items')) return; $('#items').innerHTML = building.map((i, n) => `<div class="row between small" style="margin-top:8px"><span>${esc(i.what)} · ${esc(i.cost)}</span><button class="chip" data-rm="${n}" aria-label="${t('Remove')}">✕</button></div>`).join(''); on('[data-rm]', 'click', el => { building.splice(+el.dataset.rm, 1); drawItems(); }); };
    const add = () => { const what = $('#what').value.trim(); if (!what) return false; building.push({ what, explain: $('#explain').value.trim(), cost: $('#cost').value.trim(), ins: $('#ins').value.trim() }); for (const k of ['what', 'explain', 'cost', 'ins']) $('#' + k).value = ''; drawItems(); return true; };
    drawItems();
    on('#additem', 'click', () => add() || toast(t('Name the treatment')));
    on('#sendplan', 'click', async b => { add(); if (!building.length) return toast(t('Name the treatment')); b.disabled = true; const pid = $('#pp').value; await put('plans', { id: uid(), pid, did: d.id, items: building, if_wait: $('#ifwait').value.trim(), currency, status: 'sent', question: '', opened: 0, at: Date.now() }); building = []; await say(pid, d.id, t('I sent you a treatment plan. Open it from the Home screen.')); toast(t('Plan sent')); dplans(); });
    on('[data-nudge]', 'click', async el => { const pl = all.find(x => x.id === el.dataset.nudge); el.disabled = true; await say(pl.pid, d.id, t('A reminder: your treatment plan is waiting for you.')); toast(t('Reminder sent')); });
    on('[data-del]', 'click', async el => { if (!confirm(t('Remove this plan?'))) return; await setKV('plans', (await list('plans')).filter(x => x.id !== el.dataset.del)); dplans(); });
  }

  // ---- 4. Visit day ----
  const blank = id => ({ id, consent_name: '', consent_text: '', consented: 0, nervous: '', wants: [], arrived: 0, late_min: 0 });
  const history = p => !!(p?.allergies && p?.meds && p?.conditions), insured = p => !!(p?.insurer && p?.member);
  async function prep(id) {
    const v = (await list('visits')).find(x => x.id === id); if (!v) return location.replace('#/visits');
    const ds = await P.doctors(), d = ds.find(x => x.id === v.did), p = (await P.patients()).find(x => x.id === v.pid);
    const r = (await list('prep')).find(x => x.id === id) ?? blank(id), today = nowAt(d).slice(0, 10) === v.when.slice(0, 10);
    const consent = d?.consent || t(DEFAULT_CONSENT), done = [history(p), insured(p), !!r.consented].filter(Boolean).length;
    const step = (ok, label, href) => `<div class="row between small" style="margin-top:8px"><span>${ok ? '✓' : '○'} ${t(label)}</span>${ok || !href ? '' : `<a class="chip" href="${href}">${t('Fill in')}</a>`}</div>`;
    app.innerHTML = `${head('Get ready', `${stamp(v.when)} · ${esc(P.docName(d))}`)}
    ${card(top(t('Before you come'), badge(`${done}/3`, done === 3 ? 'done' : 'soon')), step(history(p), 'Health history (write “none” if none)', '#/profile/' + v.pid), step(insured(p), 'Insurance information', '#/profile/' + v.pid), step(!!r.consented, 'Sign the consent form'))}
    ${card(`<b>${t('Consent form')}</b><p class="small">${esc(r.consented ? r.consent_text : consent)}</p>`, r.consented ? small(`✓ ${esc(r.consent_name)} · ${stamp(r.consented)}`) : `<input id="sign" maxlength="120" placeholder="${t('Type your full name to sign')}"><button class="ghost" id="signit" style="margin-top:8px">${t('Sign')}</button>`)}
    ${card(`<b>${t('Feeling nervous?')}</b>`, small(t('Only your dental team sees this.')), `<div class="row wrap">${[['little', 'A little'], ['very', 'Very']].map(([k, l]) => `<button class="chip ${r.nervous === k ? 'on' : ''}" data-nerve="${k}">${t(l)}</button>`).join('')}</div>`, `<div class="row wrap" style="margin-top:8px">${WANTS.map(x => `<button class="chip ${r.wants.includes(x) ? 'on' : ''}" data-want="${esc(x)}">${t(x)}</button>`).join('')}</div>`)}
    ${card(`<b>${t('On the day')}</b>`, today ? `${d?.wait_day === nowAt(d).slice(0, 10) ? small(`${t('Current wait at the office')}: ${d.wait} min`) : ''}<div class="row wrap" style="margin-top:8px"><button class="chip ${r.arrived ? 'on' : ''}" id="here">${t("I'm here")}</button>${[10, 20, 30].map(n => `<button class="chip ${r.late_min === n ? 'on' : ''}" data-late="${n}">${t('Late')} ${n} min</button>`).join('')}</div>` : small(t('Check-in buttons appear here on the day of your visit.')))}
    <button class="ghost" id="addcal">${t('Add to calendar')}</button>`;
    const save = async () => { await put('prep', r); prep(id); };
    on('#signit', 'click', async () => { const n = $('#sign').value.trim(); if (n.length < 3) return toast(t('Type your full name to sign')); Object.assign(r, { consent_name: n, consent_text: consent, consented: Date.now() }); await save(); });
    on('[data-nerve]', 'click', async el => { r.nervous = r.nervous === el.dataset.nerve ? '' : el.dataset.nerve; await save(); });
    on('[data-want]', 'click', async el => { const x = el.dataset.want; r.wants = r.wants.includes(x) ? r.wants.filter(y => y !== x) : [...r.wants, x]; await save(); });
    on('#here', 'click', async () => { Object.assign(r, { arrived: Date.now(), late_min: 0 }); await save(); toast(t('The office can see you are here')); });
    on('[data-late]', 'click', async el => { Object.assign(r, { late_min: +el.dataset.late, arrived: 0 }); await save(); toast(t('The office can see you are running late')); });
    on('#addcal', 'click', () => calendar(t(v.type), v.when));
  }
  async function today() {
    const { d, ps } = await me(); if (!d) return location.replace('#/account');
    const date = nowAt(d).slice(0, 10), visits = (await list('visits')).filter(v => v.did === d.id && v.status !== 'declined' && v.when.startsWith(date)).sort((a, b) => a.when.localeCompare(b.when));
    const preps = await list('prep'), wait = d.wait_day === date ? d.wait : null;
    app.innerHTML = `${head('Today', `${day(date, { weekday: 'long', month: 'long', day: 'numeric' })} · ${t('Visits')}: ${visits.length}`)}
    ${visits.map(v => { const p = ps.find(x => x.id === v.pid), r = preps.find(x => x.id === v.id) ?? blank(v.id), done = history(p) && insured(p) && r.consented;
      const state = r.arrived ? ['Here', 'done'] : r.late_min ? ['Running late', 'soon'] : v.status === 'requested' ? ['Requested', 'soon'] : ['Confirmed', 'done'];
      return card(top(`${new Date(v.when).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' })} · ${esc(p?.name ?? '')}`, badge(t(state[0]), state[1])), small(`${t(v.type)}${r.late_min ? ` · ${r.late_min} min` : ''} · ${t(done ? 'Forms done' : !r.consented ? 'Consent not signed' : 'Forms not finished')}`),
        p?.allergies ? `<div class="small" style="color:var(--bad)">⚠ ${t('Allergies')}: ${esc(p.allergies)}</div>` : '',
        r.nervous || r.wants.length ? `<div class="small" style="color:var(--warn)">${r.nervous ? t(r.nervous === 'very' ? 'Very nervous' : 'A little nervous') : ''}${r.wants.length ? ' · ' + r.wants.map(x => t(x)).join(', ') : ''}</div>` : '',
        `<div class="row wrap" style="margin-top:8px"><a class="chip" href="#/dthread/${v.pid}.${v.did}">${t('Message')}</a></div>`); }).join('') || card(small(t('No visits today.')))}
    ${card(top(t('Waiting room'), wait === null ? '' : badge(`${wait} min`)), small(t('Patients with a visit today see this.')), `<div class="row wrap">${[0, 5, 10, 20, 30].map(n => `<button class="chip ${wait === n ? 'on' : ''}" data-wait="${n}">${n} min</button>`).join('')}</div>`)}`;
    on('[data-wait]', 'click', async el => { await put('doctors', { ...d, wait: +el.dataset.wait, wait_day: date }); today(); });
  }

  // ---- What is waiting, for the home and inbox screens. ----
  async function patientAlerts() {
    const p = await P.current(); if (!p) return '';
    const ds = await P.doctors(), offers = (await list('offers')).filter(o => o.pid === p.id && o.status === 'open' && o.when > nowAt(ds.find(x => x.id === o.did)));
    const plans = (await list('plans')).filter(x => x.pid === p.id && x.status === 'sent');
    const next = (await list('visits')).filter(v => v.pid === p.id && v.status === 'confirmed' && v.when.slice(0, 10) >= nowAt(ds.find(x => x.id === v.did)).slice(0, 10)).sort((a, b) => a.when.localeCompare(b.when))[0];
    const link = (href, title, sub) => `<a class="card" href="${href}"><b>${title}</b><div class="mute small">${sub}</div></a>`;
    return (offers.length ? link('#/openings', t('An earlier time opened'), stamp(offers[0].when)) : '') + (plans.length ? link('#/plans', t('Your treatment plan is ready'), t('Read it and answer')) : '') + (next ? link('#/prep/' + next.id, t('Get ready for your visit'), stamp(next.when)) : '');
  }
  async function dentistChips() {
    const { d } = await me(); if (!d) return '';
    const urgent = (await list('checkins')).filter(c => c.did === d.id && !c.handled).length, asked = (await list('plans')).filter(x => x.did === d.id && x.status === 'question').length;
    const chip = (href, label, n) => `<a class="chip" href="${href}">${t(label)}${n ? ` <span class="badge urgent">${n}</span>` : ''}</a>`;
    return `<div class="row wrap">${chip('#/today', 'Today')}${chip('#/watch', 'Healing watch', urgent)}${chip('#/fill', 'Fill a cancellation')}${chip('#/dplans', 'Plans sent', asked)}</div>`;
  }

  return { healing, watch, openings, fill, plans, dplans, prep, today, patientAlerts, dentistChips };
}
