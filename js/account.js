// Sign in, create an account, sign out.
import * as cloud from './cloud.js';

export function account({ app, $, on, esc, t, toast, done }) {
  const u = cloud.user();
  if (!cloud.available()) { app.innerHTML = `<h1>${t('Account')}</h1><div class="card">${t('Could not reach the server. Check your connection and try again.')}</div>`; return; }
  if (u) {
    app.innerHTML = `<h1>${t('Account')}</h1><div class="card"><b>${esc(u.name || u.email)}</b><div class="mute small">${esc(u.email)} · ${t({ doctor: 'Dentist', owner: 'Owner' }[u.role] ?? 'Patient')}</div></div>
    ${u.role === 'doctor' && !u.verified ? `<div class="card small">${t('Your dentist account is waiting for approval. Patients cannot see you yet.')}</div>` : ''}
    <button class="ghost" id="out">${t('Sign out')}</button>`;
    on('#out', 'click', async () => { await cloud.signOut(); await done('out'); });
    return;
  }
  let making = false, role = 'patient';
  const draw = () => {
    app.innerHTML = `<h1>${t(making ? 'Create account' : 'Sign in')}</h1><p class="sub">${t('Sign in so your checks and messages reach the other phone.')}</p>
    ${making ? `<div class="row wrap"><button class="chip ${role === 'patient' ? 'on' : ''}" data-r="patient">${t('I am a patient')}</button><button class="chip ${role === 'doctor' ? 'on' : ''}" data-r="doctor">${t('I am a dentist')}</button></div><input id="aname" autocomplete="name" maxlength="120" placeholder="${t('Full name')}">` : ''}
    <input id="email" type="email" autocomplete="email" placeholder="${t('Email')}">
    <input id="pass" type="password" autocomplete="${making ? 'new-password' : 'current-password'}" minlength="10" placeholder="${t(making ? 'Password (at least 10 characters)' : 'Password')}">
    <button class="primary" id="go">${t(making ? 'Create account' : 'Sign in')}</button>
    <button class="ghost" id="swap" style="margin-top:8px">${t(making ? 'I already have an account' : 'Create account')}</button>
    <p class="card small" id="msg" hidden></p>
    <p class="mute small" style="margin-top:10px">${t('Testing only. Do not enter real health information yet.')}</p>
    <p class="small" style="margin-top:14px"><a class="mute" href="#/owner">${t('Owner sign in')}</a></p>`;
    on('[data-r]', 'click', el => { role = el.dataset.r; app.querySelectorAll('[data-r]').forEach(b => b.classList.toggle('on', b === el)); });
    on('#swap', 'click', () => { making = !making; draw(); });
    on('#go', 'click', async b => {
      const email = $('#email').value.trim(), pass = $('#pass').value, name = $('#aname')?.value.trim();
      if (!email || !pass || (making && !name)) return toast(t('Fill in every box'));
      if (making && pass.length < 10) return toast(t('Password (at least 10 characters)'));
      b.disabled = true;
      try {
        if (!making) await cloud.signIn(email, pass);
        else if (!await cloud.signUp(email, pass, name, role)) { const m = $('#msg'); m.hidden = false; m.textContent = t('Check your email to confirm the address, then sign in.'); return; }
        await done('in');
      } catch (e) { b.disabled = false; const m = $('#msg'); m.hidden = false; m.textContent = e.message; }
    });
  };
  draw();
}
