// Runs on the phone. No photo leaves the device and no AI model is used: both tools work from color alone.
// scan() proposes spots for the dentist to confirm. project() draws an illustration of a possible result.
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const pixels = async (src, max) => {
  const img = await load(src), k = Math.min(1, max / img.width), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, c.width, c.height);
  return { c, x, data: x.getImageData(0, 0, c.width, c.height), w: c.width, h: c.height };
};
const look = (d, i) => {
  const r = d[i], g = d[i + 1], b = d[i + 2], hi = Math.max(r, g, b), lo = Math.min(r, g, b);
  return { r, g, b, lum: .3 * r + .59 * g + .11 * b, sat: hi ? (hi - lo) / hi : 0 };
};
const isTooth = p => p.lum > 125 && p.sat < .42 && p.g > p.r * .74;
const isDeposit = p => p.sat > .45 && p.lum > 95 && p.g > p.r * .62 && p.b < p.g * .7;
const isDark = p => p.lum < 95;
const isRed = p => p.r > 130 && p.g < p.r * .42 && p.b < p.r * .5;

export const GOALS = { whiten: 'Whiter teeth', clean: 'Plaque and tartar removed', repair: 'Marked spots repaired', gums: 'Calmer gums' };

export async function scan(src) {
  const { data, w, h } = await pixels(src, 320), d = data.data;
  const px = Array.from({ length: w * h }, (_, i) => look(d, i * 4));
  const teeth = px.map(isTooth);
  // How many of 8 directions reach a tooth: keeps the dark mouth opening and lips out.
  const around = (x, y, reach) => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].filter(([dx, dy]) => {
    for (let n = 2; n <= reach; n += 2) { const X = x + dx * n, Y = y + dy * n; if (X >= 0 && Y >= 0 && X < w && Y < h && teeth[Y * w + X]) return true; }
    return false;
  }).length;
  const found = [];
  for (const [type, test, need, reach, min, max] of [['cavity', isDark, 7, 18, 6, 500], ['plaque', isDeposit, 2, 12, 25, 4000], ['gum', isRed, 2, 20, 40, 3000]]) {
    const seen = new Uint8Array(w * h), groups = [];
    for (let s = 0; s < w * h; s++) {
      if (seen[s] || !test(px[s])) continue;
      const stack = [s]; seen[s] = 1; let n = 0, sx = 0, sy = 0;
      while (stack.length) {
        const i = stack.pop(), x = i % w, y = i / w | 0; n++; sx += x; sy += y;
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !seen[j] && test(px[j])) { seen[j] = 1; stack.push(j); }
      }
      const x = Math.round(sx / n), y = Math.round(sy / n);
      if (n >= min && n <= max && around(x, y, reach) >= need) groups.push({ n, type, x: x / w, y: y / h });
    }
    found.push(...groups.sort((a, b) => b.n - a.n).slice(0, 3));
  }
  return found.map(({ type, x, y }) => ({ type, x, y }));
}

export async function project(src, ops, marks = []) {
  const { c, x, data, w, h } = await pixels(src, 1200), d = data.data;
  const has = k => ops.includes(k);
  if (has('repair')) for (const m of marks.filter(m => !['gum', 'plaque'].includes(m.type))) {
    const cx = Math.round(m.x * w), cy = Math.round(m.y * h), R = Math.round(w * .035), good = [];
    const each = (r, fn) => { for (let Y = Math.max(0, cy - r); Y < Math.min(h, cy + r); Y++) for (let X = Math.max(0, cx - r); X < Math.min(w, cx + r); X++) { const dist = Math.hypot(X - cx, Y - cy); if (dist <= r) fn((Y * w + X) * 4, dist); } };
    each(R * 2, i => { const p = look(d, i); if (isTooth(p)) good.push(p); });
    if (good.length < 30) continue;
    good.sort((a, b) => a.lum - b.lum); const ref = good[good.length >> 1];
    each(R, (i, dist) => {
      const p = look(d, i); if (p.lum > ref.lum - 22) return;
      const k = Math.min(1, (R - dist) / (R * .25));
      [ref.r, ref.g, ref.b].forEach((v, j) => d[i + j] += (v - d[i + j]) * k);
    });
  }
  for (let i = 0; i < d.length; i += 4) {
    let p = look(d, i);
    if (has('clean') && isDeposit(p)) { d[i] = 228; d[i + 1] = 220; d[i + 2] = 200; p = look(d, i); }
    if (has('whiten') && isTooth(p)) { d[i] += (255 - p.r) * .3; d[i + 1] += (255 - p.g) * .34; d[i + 2] += (255 - p.b) * .5; }
    else if (has('gums') && isRed(p)) { d[i] += (215 - p.r) * .6; d[i + 1] += (115 - p.g) * .6; d[i + 2] += (125 - p.b) * .6; }
  }
  x.putImageData(data, 0, 0);
  return c.toDataURL('image/jpeg', .9);
}
