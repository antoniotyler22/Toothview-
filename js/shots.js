// The guided photo set, plus the outline drawn for each one.
export const SHOTS = [
  { id: 'front', name: 'Front bite', tip: 'Bite together. Pull lips back with two clean spoons.' },
  { id: 'right', name: 'Right side', tip: 'Bite together. Pull the right cheek back.' },
  { id: 'left', name: 'Left side', tip: 'Bite together. Pull the left cheek back.' },
  { id: 'upper', name: 'Upper teeth', tip: 'Open wide, tilt head back, aim up at the biting surfaces.' },
  { id: 'lower', name: 'Lower teeth', tip: 'Open wide, chin down, tongue back.' },
  { id: 'close', name: 'Problem tooth', tip: 'Get close and tap the tooth to focus.', optional: true },
  { id: 'gums', name: 'Gum line', tip: 'Lift the lip to show where gum meets tooth.', optional: true },
  { id: 'xray', name: 'X-ray', tip: 'Have an X-ray from a dentist? Upload the image, or photograph the film against a bright screen.', optional: true, xray: true },
];
const tooth = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${w / 2.6}"/>`;
export function guide(id) {
  let t = '';
  if (id === 'upper' || id === 'lower') {
    for (let i = 0; i < 14; i++) {
      const a = Math.PI * (i + .5) / 14, x = 200 - 125 * Math.cos(a), y = id === 'upper' ? 240 - 180 * Math.sin(a) : 60 + 180 * Math.sin(a);
      t += tooth(x - 14, y - 14, 28, 28);
    }
  } else if (id === 'close') t = tooth(145, 70, 110, 160);
  else {
    for (let i = 0; i < 8; i++) { const x = 68 + i * 34; t += tooth(x, 82, 29, 66) + tooth(x, 152, 29, 58); }
  }
  return `<svg viewBox="0 0 400 300" fill="none" stroke="#3ee6c4" stroke-width="2.5" stroke-dasharray="7 5"><ellipse cx="200" cy="150" rx="185" ry="130" opacity=".45"/>${t}</svg>`;
}
