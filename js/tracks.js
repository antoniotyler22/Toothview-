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
export function visitNote(c, evalCode, findings) {
  return [`Asynchronous teledentistry review`, `Patient: ${c.patient}`,
    `Photos received: ${new Date(c.created).toLocaleString('en-US')} (${Object.keys(c.photos).length})`,
    c.reviewedAt ? `Reviewed: ${new Date(c.reviewedAt).toLocaleString('en-US')}` : 'Not yet reviewed',
    `Type: ${TRACKS[c.track ?? 'check']}${trackLine(c) ? ' (' + trackLine(c) + ')' : ''}`,
    `Reported: pain ${c.pain}/10; teeth ${c.teeth.join(', ') || 'none picked'}; ${c.symptoms.join(', ') || 'no symptoms picked'}${c.note ? '; "' + c.note + '"' : ''}`,
    `Dentist marks: ${c.marks.map((m, i) => `${i + 1}) ${findings[m.type][0]}${m.tooth ? ' #' + m.tooth : ''}${m.note ? ' - ' + m.note : ''}`).join('; ') || 'none'}`,
    c.decision ? `Decision: ${c.decision}` : '', `Reply: ${c.reply || '-'}`,
    `Codes to confirm: D9996 + ${evalCode}. Coverage varies by plan.`].filter(Boolean).join('\n');
}
