// V3 trip statistics: pure calculations (the screen and the storage live elsewhere).

export type Trip = {at: number; dest: string; km: number; minutes: number};
/** Driven distance and time per calendar day, keyed "YYYY-MM-DD". */
export type DayLog = Record<string, {km: number; minutes: number}>;
export type Stats = {
  /** Last 7 days, oldest first. */
  week: {key: string; label: string; km: number; minutes: number; today: boolean}[];
  weekKm: number;
  weekMinutes: number;
  trips: number;
  longestKm: number;
  /** km/h over the last 7 days of driving; null without data. */
  averageSpeed: number | null;
  top: {name: string; count: number}[];
  busiestDay: string | null;
  busiestHour: string | null;
};

const DAYS = ['duminică', 'luni', 'marți', 'miercuri', 'joi', 'vineri', 'sâmbătă'];
const SHORT = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

export function dayKey(ms: number) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Adds a driven stretch to today's total. Bad or implausible stretches are ignored. */
export function addDriving(log: DayLog, now: number, meters: number, seconds: number): DayLog {
  if (!(meters > 0) || !(seconds > 0) || seconds > 60) return log;
  if ((meters / seconds) * 3.6 > 250) return log;
  const key = dayKey(now);
  const day = log[key] ?? {km: 0, minutes: 0};
  return {...log, [key]: {km: day.km + meters / 1000, minutes: day.minutes + seconds / 60}};
}

/** Keeps the last `days` days so the stored log can't grow forever. */
export function trimLog(log: DayLog, now: number, days = 120): DayLog {
  const keep = new Set<string>();
  for (let i = 0; i < days; i++) keep.add(dayKey(now - i * 86_400_000));
  return Object.fromEntries(Object.entries(log).filter(([key]) => keep.has(key)));
}

export function computeStats(log: DayLog, trips: Trip[], now: number): Stats {
  const week = [];
  for (let i = 6; i >= 0; i--) {
    const at = now - i * 86_400_000;
    const key = dayKey(at);
    const day = log[key];
    week.push({key, label: SHORT[new Date(at).getDay()], km: day?.km ?? 0, minutes: day?.minutes ?? 0, today: i === 0});
  }
  const weekKm = week.reduce((sum, d) => sum + d.km, 0);
  const weekMinutes = week.reduce((sum, d) => sum + d.minutes, 0);

  const counts = new Map<string, number>();
  const byDay = new Array(7).fill(0);
  const byHour = new Array(24).fill(0);
  for (const trip of trips) {
    counts.set(trip.dest, (counts.get(trip.dest) ?? 0) + 1);
    byDay[new Date(trip.at).getDay()]++;
    byHour[new Date(trip.at).getHours()]++;
  }
  const best = (values: number[]) => (Math.max(...values) > 0 ? values.indexOf(Math.max(...values)) : -1);
  const day = best(byDay);
  const hour = best(byHour);

  return {
    week,
    weekKm,
    weekMinutes,
    trips: trips.length,
    longestKm: trips.reduce((max, t) => Math.max(max, t.km), 0),
    averageSpeed: weekMinutes >= 1 ? weekKm / (weekMinutes / 60) : null,
    top: [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name, count]) => ({name, count})),
    busiestDay: day >= 0 ? DAYS[day] : null,
    busiestHour: hour >= 0 ? `${String(hour).padStart(2, '0')}:00–${String((hour + 1) % 24).padStart(2, '0')}:00` : null,
  };
}
