// Drawn sample mouths (not real patients) so the app can be shown without photos.
import { prepare } from './image.js';
import { saveCase } from './db.js';
function mouth(seed, clean) {
  const c = document.createElement('canvas'); c.width = 1600; c.height = 1200; const x = c.getContext('2d');
  x.fillStyle = '#8f3f48'; x.fillRect(0, 0, 1600, 1200);
  x.fillStyle = '#1d0a0f'; x.beginPath(); x.ellipse(800, 600, 720, 430, 0, 0, 7); x.fill();
  const gum = (y, h) => { x.fillStyle = '#d9707c'; x.beginPath(); x.roundRect(160, y, 1280, h, 90); x.fill(); };
  gum(230, 170); gum(830, 170);
  const t = (X, Y, w, h, top) => {
    const g = x.createLinearGradient(X, Y, X + w, Y + h); g.addColorStop(0, '#fffdf4'); g.addColorStop(1, '#d9d2bc');
    x.fillStyle = g; x.strokeStyle = '#8c806c'; x.lineWidth = 5; x.beginPath();
    x.roundRect(X, Y, w, h, top ? [20, 20, 60, 60] : [60, 60, 20, 20]); x.fill(); x.stroke();
  };
  [90, 100, 112, 165, 165, 112, 100, 90].reduce((X, w, i) => { t(X, 320 + Math.abs(3.5 - i) * 8, w, 285 - Math.abs(3.5 - i) * 14, true); t(X, 612, w, 270 - Math.abs(3.5 - i) * 12, false); return X + w + 8; }, 305);
  if (!clean) {
    x.fillStyle = 'rgba(214,170,40,.75)'; for (let i = 0; i < 70; i++) { x.beginPath(); x.ellipse(420 + (i * 37 + seed) % 420, 850 + (i * 13) % 26, 16, 9, 0, 0, 7); x.fill(); }
    x.fillStyle = '#4a2c17'; x.beginPath(); x.ellipse(1010, 520, 24, 34, .4, 0, 7); x.fill();
    x.fillStyle = 'rgba(200,30,45,.8)'; x.beginPath(); x.ellipse(620, 345, 85, 20, 0, 0, 7); x.fill();
  }
  for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},.07)`; x.fillRect((i * 733 + seed) % 1600, (i * 397) % 1200, 3, 3); }
  return c;
}
export async function loadDemo() {
  const day = 864e5, shots = async clean => Object.fromEntries(await Promise.all(['front', 'right', 'left', 'upper', 'lower'].map(async (id, i) => [id, await prepare(mouth(i * 91, clean))])));
  await saveCase({ id: 'demo-old', demo: true, patient: 'Sample Patient', created: Date.now() - 180 * day, teeth: [], pain: 0, symptoms: [], note: 'Routine check', photos: await shots(true), marks: [], reply: 'Looks healthy. See you in six months.', recall: '6 months', status: 'reviewed', messages: [] });
  await saveCase({ id: 'demo-new', demo: true, patient: 'Sample Patient', created: Date.now(), teeth: [9, 25], pain: 4, symptoms: ['Cold sensitivity', 'Bleeding gums'], note: 'Dark spot on a front tooth, stings with cold drinks.', photos: await shots(false), marks: [], reply: '', recall: '', status: 'new', messages: [] });
}
