// Time helpers for the parking panel (no native imports, so they are easy to test).

/** The reminder fires this long before the ticket expires. */
export const REMIND_BEFORE_MS = 10 * 60 * 1000;

export function clock(ms: number) {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** "1 h 20 min" / "35 min" / "sub un minut". */
export function duration(ms: number) {
  const minutes = Math.max(0, Math.floor(ms / 60000));
  if (minutes < 1) return 'sub un minut';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
