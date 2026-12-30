// Photo processing, all on the device: quality gate and dentist view modes.
export async function loadImage(src) { const i = new Image(); i.src = src; await i.decode(); return i; }

/** Re-encode to JPEG (drops location and other metadata) and score the photo. Keeps up to 3200px on the long edge. */
export async function prepare(source) {
  const url = source instanceof Blob ? URL.createObjectURL(source) : null;
  const img = url ? await loadImage(url) : source;
  const sw = img.videoWidth || img.naturalWidth || img.width, sh = img.videoHeight || img.naturalHeight || img.height;
  const scale = Math.min(1, 3200 / Math.max(sw, sh));
  const c = document.createElement('canvas'); c.width = Math.round(sw * scale); c.height = Math.round(sh * scale);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  if (url) URL.revokeObjectURL(url);
  return { src: c.toDataURL('image/jpeg', .92), w: c.width, h: c.height, quality: score(c) };
}

/** Sharpness = variance of the Laplacian on a 480px copy; light = mean luminance. */
export function score(canvas) {
  const w = 480, h = Math.max(1, Math.round(canvas.height * 480 / canvas.width));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(canvas, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h);
  let light = 0;
  for (let i = 0; i < g.length; i++) { g[i] = .299 * d[i * 4] + .587 * d[i * 4 + 1] + .114 * d[i * 4 + 2]; light += g[i]; }
  light /= g.length;
  let sum = 0, sq = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let X = 1; X < w - 1; X++) {
    const i = y * w + X, l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w];
    sum += l; sq += l * l; n++;
  }
  const sharp = sq / n - (sum / n) ** 2, issues = [];
  if (sharp < 40) issues.push('Looks blurry');
  if (light < 60) issues.push('Too dark');
  if (light > 215) issues.push('Too bright');
  if (Math.max(canvas.width, canvas.height) < 1200) issues.push('Low resolution');
  return { sharp: Math.round(sharp), light: Math.round(light), issues };
}

export const MODES = [['normal', 'Original'], ['detail', 'Sharpen detail'], ['contrast', 'Contrast'], ['red', 'Highlight red'], ['yellow', 'Highlight yellow']];

/** Visual aids only. They recolor pixels; they do not identify disease. */
export function render(canvas, img, mode) {
  const s = Math.min(1, 1600 / img.naturalWidth), w = canvas.width = Math.round(img.naturalWidth * s), h = canvas.height = Math.round(img.naturalHeight * s);
  const x = canvas.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
  if (mode === 'normal') return;
  const id = x.getImageData(0, 0, w, h), d = id.data, src = new Uint8ClampedArray(d);
  for (let i = 0; i < d.length; i += 4) {
    const r = src[i], g = src[i + 1], b = src[i + 2];
    if (mode === 'contrast') for (let k = 0; k < 3; k++) d[i + k] = (src[i + k] - 128) * 1.6 + 128;
    else if (mode === 'detail') {
      const p = i / 4, X = p % w, Y = (p / w) | 0;
      if (X && Y && X < w - 1 && Y < h - 1) for (let k = 0; k < 3; k++) d[i + k] = 5 * src[i + k] - src[i + k - 4] - src[i + k + 4] - src[i + k - w * 4] - src[i + k + w * 4];
    } else {
      const hit = mode === 'red' ? r > 90 && r - g > 55 && r - b > 40 : r > 110 && g > 85 && g - b > 45 && r - g < 70;
      if (hit) { d[i] = mode === 'red' ? 255 : 190; d[i + 1] = mode === 'red' ? 30 : 60; d[i + 2] = mode === 'red' ? 200 : 255; }
      else { const l = .299 * r + .587 * g + .114 * b; d[i] = d[i + 1] = d[i + 2] = l; }
    }
  }
  x.putImageData(id, 0, 0);
}
