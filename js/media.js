// Calendar files, voice notes and invite links.
export function calendar(title, when, filename = 'dentist.ics') {
  const z = d => new Date(d).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const safe = title.replace(/[\r\n]+/g, ' ').replace(/([,;\\])/g, '\\$1');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ToothView//EN', 'BEGIN:VEVENT', `UID:${crypto.randomUUID()}`, `DTSTAMP:${z(Date.now())}`, `DTSTART:${z(when)}`, `DTEND:${z(+new Date(when) + 36e5)}`, `SUMMARY:${safe}`, 'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', `DESCRIPTION:${safe}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export async function recorder(done) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true }), r = new MediaRecorder(stream), parts = [];
  r.ondataavailable = e => parts.push(e.data);
  r.onstop = () => { clearTimeout(limit); stream.getTracks().forEach(x => x.stop()); done(new Blob(parts, { type: r.mimeType })); };
  r.start(); const limit = setTimeout(() => r.state === 'recording' && r.stop(), 60000);
  return r;
}
// Invite links carry no name or health details: only tooth number, language, kid mode and check type.
export const inviteLink = ({ tooth, lang, kid, track }) => `${location.origin}${location.pathname}#/invite/${+tooth || 0}-${lang === 'es' ? 'es' : 'en'}-${kid ? 1 : 0}-${['aligner', 'healing'].includes(track) ? track : 'check'}`;
export function readInvite(s) {
  const m = /^(\d{1,2})-(en|es)-([01])(?:-(check|aligner|healing))?$/.exec(s ?? '');
  return m && +m[1] <= 32 ? { tooth: +m[1], lang: m[2], kid: m[3] === '1', track: m[4] ?? 'check' } : null;
}
