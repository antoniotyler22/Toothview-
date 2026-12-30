// Spoken prompts for hands-free photos and for reading the dentist's explanation aloud.
let last = '', at = 0, until = 0;
// True while an instruction is being read, so the camera does not count down over it.
export const holding = () => Date.now() < until;
export function speak(text, lang, force, hold) {
  const s = globalThis.speechSynthesis;
  if (!s || !text || (!force && (holding() || text === last || Date.now() - at < 1800))) return;
  last = text; at = Date.now(); s.cancel();
  until = hold ? Date.now() + Math.min(8000, text.length * 65) : 0;
  const u = new SpeechSynthesisUtterance(text); u.lang = lang === 'es' ? 'es-US' : 'en-US'; u.rate = .95; s.speak(u);
}
export const hush = () => { last = ''; until = 0; globalThis.speechSynthesis?.cancel(); };
