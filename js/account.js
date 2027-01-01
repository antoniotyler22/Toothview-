// Sign in, create an account, sign out.
import * as cloud from './cloud.js';

export function account({ app, $, on, esc, t, toast, done }) {
  const u = cloud.user();
  if (!cloud.available()) { app.innerHTML = `<h1>${t('Account')}</h1><div class="card">${t('Could not reach the server. Check your connection and try again.')}</div>`; return; }
  if (u) {
    app.innerHTML = `<h1>${t('Account')}</h1><div class="card"><b>${esc(u.name || u.email)}</b><div class="mute small">${esc(u.email)} · ${t({ doctor: 'Dentist', owner: 'Owner' }[u.role] ?? 'Patient')}</div></div>
    ${u.role === 'doctor' && !u.verified ? `<div class="card small">${t('Your dentist account is waiting for approval. Patients cannot see you yet.')}</div>` : ''}
    ${cloud.pushPossible() ? `<button class="primary" id="push" disabled>${t('Turn on notifications')}</button>` : `<p class="card small">${t('To get notifications on an iPhone, first add ToothView to your Home Screen and open it from there.')}</p>`}
    <button class="ghost" id="out">${t('Sign out')}</button> <a class="ghost" href="#/privacy">${t('Privacy')}</a>
    <h2>${t('Change password')}</h2><input id="newpass" type="password" autocomplete="new-password" placeholder="${t('New password (at least 10 characters)')}"><button class="ghost" id="setpass">${t('Save new password')}</button>
    ${u.role === 'owner' ? '' : `<details class="card small" style="margin-top:16px"><summary><b>${t('Delete my account')}</b></summary><p>${t('This removes your account, checks, photos and messages. It cannot be undone.')}</p><input id="delpass" type="password" autocomplete="current-password" placeholder="${t('Password')}"><button class="ghost" id="delacct">${t('Delete my account')}</button></details>`}`;
    on('#out', 'click', async () => { await cloud.signOut(); await done('out'); });
    const push = $('#push'), shown = () => { if (push) push.textContent = t('Notifications are on'); };
    cloud.pushOn().then(yes => { if (!push) return; if (yes) shown(); else push.disabled = false; });
    on('#push', 'click', async b => { b.disabled = true; try { if (await cloud.enablePush()) return shown(); toast(t('Notifications are blocked in your phone settings.')); } catch { toast(t('Could not turn on notifications. Try again.')); } b.disabled = false; });
    on('#setpass', 'click', async b => { const p = $('#newpass').value; if (p.length < 10) return toast(t('Password (at least 10 characters)')); b.disabled = true; try { await cloud.setPassword(p); $('#newpass').value = ''; toast(t('Password saved')); } catch (e) { toast(e.message); } b.disabled = false; });
    on('#delacct', 'click', async b => {
      const p = $('#delpass').value; if (!p) return toast(t('Fill in every box'));
      if (!confirm(t('This removes your account, checks, photos and messages. It cannot be undone.'))) return;
      b.disabled = true;
      try { const why = await cloud.deleteAccount(p); if (!why) { toast(t('Account deleted')); return done('out'); } toast(t(why === 'records' ? 'You have patient checks on file, so the app owner has to close this account.' : 'Could not delete the account. Try again.')); }
      catch (e) { toast(e.message); }
      b.disabled = false;
    });
    return;
  }
  let making = false, role = 'patient';
  const draw = () => {
    app.innerHTML = `<h1>${t(making ? 'Create account' : 'Sign in')}</h1><p class="sub">${t('Sign in so your checks and messages reach the other phone.')}</p>
    ${making ? `<div class="row wrap"><button class="chip ${role === 'patient' ? 'on' : ''}" data-r="patient">${t('I am a patient')}</button><button class="chip ${role === 'doctor' ? 'on' : ''}" data-r="doctor">${t('I am a dentist')}</button></div><input id="aname" autocomplete="name" maxlength="120" placeholder="${t('Full name')}">` : ''}
    ${making ? `<label class="card small"><input type="checkbox" id="agree">${t('I have read the privacy notice and agree.')} <a href="#/privacy">${t('Privacy')}</a></label>` : ''}
    <input id="email" type="email" autocomplete="email" placeholder="${t('Email')}">
    <input id="pass" type="password" autocomplete="${making ? 'new-password' : 'current-password'}" minlength="10" placeholder="${t(making ? 'Password (at least 10 characters)' : 'Password')}">
    <button class="primary" id="go">${t(making ? 'Create account' : 'Sign in')}</button>
    <button class="ghost" id="swap" style="margin-top:8px">${t(making ? 'I already have an account' : 'Create account')}</button>
    ${making ? '' : `<button class="ghost" id="forgot" style="margin-top:8px">${t('Forgot password?')}</button>`}
    <p class="card small" id="msg" hidden></p>
    <p class="mute small" style="margin-top:10px">${t('Testing only. Do not enter real health information yet.')}</p>
    <p class="small" style="margin-top:14px"><a class="mute" href="#/owner">${t('Owner sign in')}</a></p>`;
    on('[data-r]', 'click', el => { role = el.dataset.r; app.querySelectorAll('[data-r]').forEach(b => b.classList.toggle('on', b === el)); });
    on('#swap', 'click', () => { making = !making; draw(); });
    on('#go', 'click', async b => {
      const email = $('#email').value.trim(), pass = $('#pass').value, name = $('#aname')?.value.trim();
      if (!email || !pass || (making && !name)) return toast(t('Fill in every box'));
      if (making && pass.length < 10) return toast(t('Password (at least 10 characters)'));
      if (making && !$('#agree').checked) return toast(t('Please agree to the privacy notice.'));
      b.disabled = true;
      try {
        if (!making) await cloud.signIn(email, pass);
        else if (!await cloud.signUp(email, pass, name, role)) { const m = $('#msg'); m.hidden = false; m.textContent = t('Check your email to confirm the address, then sign in.'); return; }
        await done('in');
      } catch (e) { b.disabled = false; const m = $('#msg'); m.hidden = false; m.textContent = e.message; }
    });
    on('#forgot', 'click', async b => {
      const email = $('#email').value.trim(); if (!email) return toast(t('Type your email first'));
      b.disabled = true; const m = $('#msg'); m.hidden = false;
      try { await cloud.resetPassword(email); m.textContent = t('If that email has an account, a reset link is on its way.'); } catch (e) { m.textContent = e.message; b.disabled = false; }
    });
  };
  draw();
}
