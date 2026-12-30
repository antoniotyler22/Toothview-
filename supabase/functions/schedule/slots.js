// Open appointment times from a dentist's weekly hours, minus what is already taken.
// Times are the office's own wall-clock time, written YYYY-MM-DDTHH:mm. Shared by the app and the server.
export const DEFAULT_SCHEDULE = { days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', minutes: 30, lunchStart: '12:00', lunchEnd: '13:00', zone: 'America/New_York' };
const mins = s => { const [h, m] = String(s).split(':').map(Number); return h * 60 + m; };
const two = n => String(n).padStart(2, '0');
const clock = m => `${two(m / 60 | 0)}:${two(m % 60)}`;

/** today is the office's current YYYY-MM-DDTHH:mm; busy is [[startString, endString]] in office time. */
export function openSlots(schedule, today, busy = [], days = 28) {
  const s = { ...DEFAULT_SCHEDULE, ...schedule }, step = Math.max(10, +s.minutes || 30), out = [];
  const [y, mo, d] = today.slice(0, 10).split('-').map(Number);
  for (let i = 0; i < days; i++) {
    const date = new Date(Date.UTC(y, mo - 1, d + i)), day = date.toISOString().slice(0, 10);
    if (!s.days.includes(date.getUTCDay())) continue;
    for (let m = mins(s.start); m + step <= mins(s.end); m += step) {
      if (s.lunchStart && s.lunchEnd && m < mins(s.lunchEnd) && m + step > mins(s.lunchStart)) continue;
      const from = `${day}T${clock(m)}`, to = `${day}T${clock(m + step)}`;
      if (from <= today || busy.some(([a, b]) => from < b && to > a)) continue;
      out.push(from);
    }
  }
  return out;
}
/** The wall-clock time in a time zone, as YYYY-MM-DDTHH:mm. */
export function inZone(date, zone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
