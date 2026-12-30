// Ways to pay a dentist. Money goes straight to the dentist: the app never holds it or sees card numbers.
export const METHODS = [
  // key, label, where, kind ('link' opens a page, 'text' is copied, 'yes' is paid in person), dentist's hint
  ['card', 'Card, Apple Pay or Google Pay', 'us', 'link', 'Payment link from Stripe, Square or similar'],
  ['paypal', 'PayPal', 'us', 'link', 'Your PayPal.me link'],
  ['venmo', 'Venmo', 'us', 'link', 'Your Venmo profile link'],
  ['cashapp', 'Cash App', 'us', 'link', 'Your Cash App link'],
  ['zelle', 'Zelle', 'us', 'text', 'Zelle email or phone'],
  ['carecredit', 'CareCredit', 'us', 'link', 'Your CareCredit payment link'],
  ['coonline', 'PSE, cards or Nequi online', 'co', 'link', 'Payment link from Wompi, Mercado Pago, Bold, PayU or ePayco'],
  ['breb', 'Bre-B key', 'co', 'text', 'Your Bre-B key'],
  ['nequi', 'Nequi', 'co', 'text', 'Nequi phone number'],
  ['daviplata', 'Daviplata', 'co', 'text', 'Daviplata phone number'],
  ['bancolombia', 'Bancolombia button', 'co', 'link', 'Your Bancolombia payment link'],
  ['efecty', 'Efecty (cash)', 'co', 'text', 'Name and ID to send to, or agreement number'],
  ['office', 'Cash or card at the office', 'office', 'yes'],
  ['insurance', 'Dental insurance', 'office', 'yes'],
  ['hsa', 'HSA or FSA card', 'office', 'yes'],
];
export const PLACES = { us: 'United States', co: 'Colombia', office: 'At the office' };
export const safeLink = v => { try { const u = new URL(v); return u.protocol === 'https:' && !u.username ? u.href : ''; } catch { return ''; } };
export const amount = (s, currency) => {
  const raw = String(s ?? '').replace(currency === 'COP' ? /[^0-9]/g : /[^0-9.]/g, ''), n = parseFloat(raw);
  return Number.isFinite(n) ? n : null;
};
export const money = (n, currency) => currency === 'COP' ? 'COP $' + n.toLocaleString('es-CO', { maximumFractionDigits: 0 }) : '$' + n.toLocaleString('en-US', { maximumFractionDigits: 2 });

export function payPage({ app, $, on, esc, t, toast, doctor, name, patient, send }) {
  const pay = doctor?.pay ?? {}, have = METHODS.filter(m => pay[m[0]] && (m[3] !== 'link' || safeLink(pay[m[0]])));
  app.innerHTML = `<h1>${t('Ways to pay')}</h1><p class="sub">${esc(name)}</p>
  ${have.length ? Object.entries(PLACES).map(([k, place]) => { const list = have.filter(m => m[2] === k); return list.length ? `<h2>${t(place)}</h2>${list.map(([key, label, , kind]) => `<div class="card row between"><div><b>${t(label)}</b>${kind === 'text' ? `<div class="small">${esc(pay[key])}</div>` : kind === 'link' ? `<div class="mute small">${esc(new URL(safeLink(pay[key])).hostname)}</div>` : ''}</div>
    ${kind === 'link' ? `<a class="chip on" target="_blank" rel="noopener noreferrer" href="${esc(safeLink(pay[key]))}">${t('Pay')}</a>` : kind === 'text' ? `<button class="chip" data-copy="${key}">${t('Copy')}</button>` : ''}</div>`).join('')}` : ''; }).join('')
    : `<div class="card mute">${t('This office has not added ways to pay yet.')}</div>`}
  <p class="mute small" style="margin-top:10px">${t('Money goes straight to the dentist. ToothView never holds money or sees card numbers. Check the name before you send.')}</p>
  ${have.length && patient ? `<h2>${t('Tell the office you paid')}</h2><select id="how">${have.map(m => `<option value="${m[0]}">${t(m[1])}</option>`).join('')}</select><input id="paid" inputmode="decimal" maxlength="20" placeholder="${t('Amount')} (${doctor.currency === 'COP' ? 'COP' : 'USD'})"><button class="primary" id="tell">${t('Send to the office')}</button>` : ''}`;
  on('[data-copy]', 'click', async el => { try { await navigator.clipboard.writeText(pay[el.dataset.copy]); toast(t('Copied')); } catch { toast(t('Could not copy')); } });
  on('#tell', 'click', async () => { const n = amount($('#paid').value, doctor.currency); if (!n) return toast(t('Add the amount')); await send(`${t('I sent a payment')}: ${money(n, doctor.currency)} · ${t(METHODS.find(m => m[0] === $('#how').value)[1])}. ${t('Please confirm you received it.')}`); });
}
