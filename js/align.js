// How far the live view is shifted from the last photo of the same angle.
export const AW = 48, AH = 36;
export function edges(source) {
  const c = document.createElement('canvas'); c.width = AW; c.height = AH;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(source, 0, 0, AW, AH);
  const d = x.getImageData(0, 0, AW, AH).data, g = new Float32Array(AW * AH), e = new Float32Array(AW * AH);
  for (let i = 0; i < g.length; i++) g[i] = .299 * d[i * 4] + .587 * d[i * 4 + 1] + .114 * d[i * 4 + 2];
  for (let y = 0; y < AH - 1; y++) for (let X = 0; X < AW - 1; X++) { const i = y * AW + X; e[i] = Math.abs(g[i] - g[i + 1]) + Math.abs(g[i] - g[i + AW]); }
  return e;
}
/** dx > 0: what the camera sees sits right of the reference. Returns null when nothing matches well. */
export function shift(ref, cur, max = 8) {
  let best = null;
  for (let dy = -max; dy <= max; dy++) for (let dx = -max; dx <= max; dx++) {
    let dot = 0, a = 0, b = 0;
    for (let y = max; y < AH - max; y++) for (let x = max; x < AW - max; x++) {
      const r = ref[y * AW + x], c = cur[(y + dy) * AW + x + dx]; dot += r * c; a += r * r; b += c * c;
    }
    const s = dot / (Math.sqrt(a * b) || 1);
    if (!best || s > best.s) best = { dx, dy, s };
  }
  return best.s > .45 ? best : null;
}
export const hint = m => !m ? 'Line up with your last photo' : Math.abs(m.dx) > 2 && Math.abs(m.dx) >= Math.abs(m.dy) ? (m.dx > 0 ? 'Aim a bit right' : 'Aim a bit left') : Math.abs(m.dy) > 2 ? (m.dy > 0 ? 'Aim a bit down' : 'Aim a bit up') : 'Lined up';
