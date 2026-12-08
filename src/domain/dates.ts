/** Dnešní datum jako YYYY-MM-DD v lokálním čase (nikdy toISOString). */
export function todayLocal(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parts(date: string): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number);
  return [y, m, d];
}

/** "2026-12-12" -> "12.12." */
export function shortDateCz(date: string): string {
  const [, m, d] = parts(date);
  return `${d}.${m}.`;
}

/** "2026-12-12" -> "12. 12. 2026" */
export function longDateCz(date: string): string {
  const [y, m, d] = parts(date);
  return `${d}. ${m}. ${y}`;
}

/** "2026-12-12" -> "sobota 12. 12. 2026" */
export function weekdayDateCz(date: string): string {
  const [y, m, d] = parts(date);
  const wd = new Date(y, m - 1, d).toLocaleDateString('cs-CZ', { weekday: 'long' });
  return `${wd} ${longDateCz(date)}`;
}

/** Název souboru zálohy: pinces-YYYY-MM-DD-HHmm.json */
export function backupFileName(now: Date = new Date()): string {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `pinces-${todayLocal(now)}-${hh}${mm}.json`;
}
