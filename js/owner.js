// The owner's own page, apart from patient and dentist sign-in. The server checks every request.
import * as cloud from './cloud.js';

export async function owner({ app, $, on, esc, t, toast, done }) {
  const u = cloud.user();
  if (!cloud.available()) { app.innerHTML = `<h1>${t('Owner')}</h1><div class="card">${t('Could not reach the server. Check your connection and try again.')}</div>`; return; }
  if (!u) {
    app.innerHTML = `<h1>${t('Owner sign in')}</h1><p class="sub">${t('For the owner of the app only.')}</p>
    <input id="ouser" autocomplete="username" autocapitalize="none" maxlength="60" placeholder="${t('Username')}">
    <input id="opass" type="password" autocomplete="current-password" placeholder="${t('Password')}">
    <button class="primary" id="go">${t('Sign in')}</button><p class="card small" id="msg" hidden></p>`;
    on('#go', 'click', async b => {
      const name = $('#ouser').value.trim(), pass = $('#opass').value;
      if (!name || !pass) return toast(t('Fill in every box'));
      b.disabled = true;
      let error;
      try { error = await cloud.ownerSignIn(name, pass); } catch { error = 'server'; }
      if (!error) return done('in');
      b.disabled = false; const m = $('#msg'); m.hidden = false;
      m.textContent = t(error === 'locked' ? 'Too many tries. Wait 15 minutes.' : error === 'wrong' ? 'Wrong username or password.' : 'Could not reach the server. Check your connection and try again.');
    });
    return;
  }
  if (u.role !== 'owner') { app.innerHTML = `<h1>${t('Owner')}</h1><div class="card">${t('This account is not the owner. Sign out first.')}<br><a class="ghost" href="#/account">${t('Account')}</a></div>`; return; }
  const draw = data => {
    if (!app.querySelector('h1')) return;
    const stat = (n, l) => `<div class="card"><div class="stat">${+n || 0}</div><div class="mute small">${t(l)}</div></div>`;
    app.innerHTML = `<h1>${t('Owner')}</h1><div class="two">${stat(data.totals.patients, 'Patients')}${stat(data.doctors.length, 'Dentists')}${stat(data.totals.checks, 'Checks received')}${stat(data.totals.visits, 'Visits')}</div>
    <h2>${t('Dentists')}</h2>${[...data.doctors].sort((a, b) => a.verified - b.verified).map(d => `<div class="card"><div class="row between"><b>${esc(d.name || d.email)}</b><span class="badge ${d.verified ? 'done' : 'soon'}">${t(d.verified ? 'Approved' : 'Waiting')}</span></div>
      <div class="mute small">${[d.email, d.practice, d.phone].filter(Boolean).map(esc).join(' · ')}</div>
      <button class="chip ${d.verified ? '' : 'on'}" data-id="${esc(d.id)}" data-to="${d.verified ? '' : '1'}" style="margin-top:8px">${t(d.verified ? 'Remove approval' : 'Approve')}</button></div>`).join('') || `<div class="card mute">${t('None.')}</div>`}
    <p class="mute small">${t('Approve only after you confirm the person is a licensed dentist.')}</p>
    <button class="ghost" id="out">${t('Sign out')}</button>`;
    on('[data-id]', 'click', async el => { if (!confirm(t(el.dataset.to ? 'Approve this dentist?' : 'Remove this dentist’s approval?'))) return; draw(await cloud.ownerCall({ action: 'approve', id: el.dataset.id, verified: !!el.dataset.to })); });
    on('#out', 'click', async () => { await cloud.signOut(); await done('out'); });
  };
  app.innerHTML = `<h1>${t('Owner')}</h1><p class="mute">${t('Loading…')}</p>`;
  draw(await cloud.ownerCall({ action: 'overview' }));
}
