// Live camera: outline guide, ghost of the last photo, and hands-free capture.
import { guide } from './shots.js';
import { score, loadImage } from './image.js';
import { edges, shift, hint } from './align.js';
import { t } from './i18n.js';
let stream = null, loop = null, session = 0, autoWanted = false;
export function stopCamera() { session++; clearInterval(loop); stream?.getTracks().forEach(x => x.stop()); stream = null; }
export async function startCamera({ box, shotId, previous, take, toast, deviceId, forceAuto }) {
  stopCamera(); const mine = session;
  if (forceAuto) autoWanted = true;
  try {
    const got = await navigator.mediaDevices.getUserMedia({ video: { ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'environment' }), width: { ideal: 4096 }, height: { ideal: 3072 } } });
    if (mine !== session || !box.isConnected) return got.getTracks().forEach(x => x.stop());
    stream = got;
    const track = got.getVideoTracks()[0], cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
    box.innerHTML = `<div class="live"><video autoplay playsinline muted></video>${previous ? '<img class="ghostimg" alt="">' : ''}${guide(shotId)}<div class="hud" aria-live="polite"></div></div>
      <select ${cams.length > 1 ? '' : 'hidden'}></select>
      <div class="row wrap" style="margin-top:8px"><button class="ghost snap">● ${t('Capture')}</button><button class="chip auto"></button>${track.getCapabilities?.().torch ? `<button class="chip torch">${t('Light')}</button>` : ''}</div>`;
    const v = box.querySelector('video'), hud = box.querySelector('.hud'), sel = box.querySelector('select'), autoBtn = box.querySelector('.auto');
    cams.forEach((c, i) => { const o = new Option(c.label || 'Camera ' + (i + 1), c.deviceId); o.selected = c.deviceId === track.getSettings().deviceId; sel.add(o); });
    sel.onchange = () => startCamera({ box, shotId, previous, take, toast, deviceId: sel.value });
    v.srcObject = got;
    let ref = null;
    if (previous) { box.querySelector('.ghostimg').src = previous.src; ref = edges(await loadImage(previous.src)); }
    let busy = false, lit = false, last = null, good = 0;
    const grab = async () => {
      if (busy || !v.videoWidth) return; busy = true; clearInterval(loop);
      let photo = v;
      try { if (window.ImageCapture) photo = await new ImageCapture(track).takePhoto(); } catch {}
      if (mine === session) take(photo);
    };
    box.querySelector('.snap').onclick = grab;
    const label = () => { autoBtn.textContent = t(autoWanted ? 'Auto on' : 'Auto'); autoBtn.classList.toggle('on', autoWanted); autoBtn.setAttribute('aria-pressed', autoWanted); };
    autoBtn.onclick = () => { autoWanted = !autoWanted; good = 0; label(); }; label();
    box.querySelector('.torch')?.addEventListener('click', () => track.applyConstraints({ advanced: [{ torch: lit = !lit }] }));
    const frame = document.createElement('canvas');
    loop = setInterval(() => {
      if (!v.videoWidth || mine !== session) return;
      frame.width = 1280; frame.height = Math.round(1280 * v.videoHeight / v.videoWidth); frame.getContext('2d').drawImage(v, 0, 0, frame.width, frame.height);
      const now = edges(frame), q = score(frame), issue = q.issues.find(i => i !== 'Low resolution');
      const still = last && now.reduce((s, n, i) => s + Math.abs(n - last[i]), 0) / now.length < 12; last = now;
      const align = ref ? hint(shift(ref, now)) : null, aligned = !ref || align === 'Lined up';
      good = autoWanted && !issue && still ? good + 1 : 0;
      // Alignment advice never blocks capture for long: after ~5s of steady frames, shoot anyway.
      const ready = good && (aligned || good > 12);
      hud.textContent = issue ? t(issue) : ready ? `${t('Taking in')} ${Math.max(1, 4 - good)}…` : align ? t(align) : autoWanted ? t('Hold still') : '';
      if (ready && good >= 4) grab();
    }, 400);
  } catch { toast(t('Camera not available. Use "Take photo" instead.')); }
}
