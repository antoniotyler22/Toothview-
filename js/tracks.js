// Check types: regular photo check, aligner check-in, healing check after a procedure.
export const TRACKS = { check: 'Photo check', aligner: 'Aligner check-in', healing: 'Healing check' };
export const PROCEDURES = ['Extraction', 'Implant', 'Filling or crown', 'Gum treatment', 'Root canal'];
export const WEAR = ['Under 18 hours', '18 to 20 hours', '20 to 22 hours', '22 hours or more'];
export const DECISIONS = {
  aligner: ['Move to the next tray', 'Stay on this tray', 'Book a visit'],
  healing: ['Healing as expected', 'Call the office', 'Come in today'],
};
export const trackLine = (c, t = s => s) => c.track === 'aligner' ? `${t('Tray')} ${c.tray || '?'} · ${t('Daily wear')}: ${c.wear ? t(c.wear) : '?'}`
  : c.track === 'healing' ? `${t(c.procedure || 'Procedure')} · ${t('Day')} ${c.day || '?'}` : '';
export function visitNote(c, evalCode, findings, t = s => s, locale = 'en-US') {
  const at = d => new Date(d).toLocaleString(locale);
  return [t('Asynchronous teledentistry review'), `${t('Patient')}: ${c.patient}`,
    `${t('Photos received')}: ${at(c.created)} (${Object.keys(c.photos).length})`,
    c.reviewedAt ? `${t('Reviewed')}: ${at(c.reviewedAt)}` : t('Not yet reviewed'),
    `${t('Type')}: ${t(TRACKS[c.track ?? 'check'])}${trackLine(c, t) ? ' (' + trackLine(c, t) + ')' : ''}`,
    `${t('Reported')}: ${t('Pain').toLowerCase()} ${c.pain}/10; ${t('Teeth').toLowerCase()} ${c.teeth.join(', ') || t('none picked')}; ${c.symptoms.map(t).join(', ') || t('No symptoms picked')}${c.note ? '; "' + c.note + '"' : ''}`,
    `${t('Dentist marks')}: ${c.marks.map((m, i) => `${i + 1}) ${t(findings[m.type][0])}${m.tooth ? ' #' + m.tooth : ''}${m.note ? ' - ' + m.note : ''}`).join('; ') || t('none')}`,
    c.since ? `${t('Started')}: ${t(c.since)}` : '',
    c.dx ? `${t('Diagnosis')}: ${c.dx}` : '',
    c.decision ? `${t('Decision')}: ${t(c.decision)}` : '', `${t('Reply')}: ${c.reply || '-'}`,
    `${t('Codes to confirm')}: D9996 + ${evalCode}. ${t('Coverage varies by plan.')}`].filter(Boolean).join('\n');
}
