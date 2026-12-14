// V3: a friend's way, shown on my map. The sharer publishes the part of their planned route still
// ahead ("path"); my app also remembers where they have been since I started watching ("trail").
// The native LiveShareService builds the same "path" string while the app is closed.

export type Point = {latitude: number; longitude: number};

/** At most this many points are published: about 3 KB, every write. */
export const MAX_PATH_POINTS = 150;
/** Farther than this from the planned route: no path (they took another way). */
export const OFF_ROUTE_M = 250;
/** The trail keeps a point when they moved at least this much. */
export const TRAIL_STEP_M = 15;
export const MAX_TRAIL_POINTS = 300;

const flat = (here: Point) => ({kx: Math.cos((here.latitude * Math.PI) / 180) * 111320, ky: 110540});

/** "lat,lng;lat,lng…" of the route still ahead of `here`, or null when off route / no route. */
export function aheadPath(route: number[][] | null | undefined, here: Point): string | null {
  if (!route || route.length < 2) return null;
  const {kx, ky} = flat(here);
  let best = Infinity;
  let bestIndex = 0;
  for (let i = 0; i < route.length - 1; i++) {
    const ax = (route[i][1] - here.longitude) * kx;
    const ay = (route[i][0] - here.latitude) * ky;
    const dx = (route[i + 1][1] - route[i][1]) * kx;
    const dy = (route[i + 1][0] - route[i][0]) * ky;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len2));
    const off = Math.hypot(ax + t * dx, ay + t * dy);
    if (off < best) {
      best = off;
      bestIndex = i + 1;
    }
  }
  if (best > OFF_ROUTE_M) return null;
  const rest = route.slice(bestIndex);
  const step = Math.ceil(rest.length / (MAX_PATH_POINTS - 1));
  const kept = rest.filter((_, i) => i % step === 0 || i === rest.length - 1);
  return [[here.latitude, here.longitude], ...kept].map(p => p[0].toFixed(5) + ',' + p[1].toFixed(5)).join(';');
}

/** Reads a published path; anything malformed is skipped. */
export function decodePath(path: unknown): Point[] {
  if (typeof path !== 'string' || !path) return [];
  const out: Point[] = [];
  for (const pair of path.split(';').slice(0, MAX_PATH_POINTS + 1)) {
    const [lat, lng] = pair.split(',').map(Number);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) out.push({latitude: lat, longitude: lng});
  }
  return out;
}

/** Adds a position to a trail when it moved enough; returns the same array when nothing changed. */
export function extendTrail(trail: Point[], here: Point): Point[] {
  const last = trail[trail.length - 1];
  if (last) {
    const {kx, ky} = flat(here);
    if (Math.hypot((here.longitude - last.longitude) * kx, (here.latitude - last.latitude) * ky) < TRAIL_STEP_M) return trail;
  }
  const next = [...trail, {latitude: here.latitude, longitude: here.longitude}];
  return next.length > MAX_TRAIL_POINTS ? next.slice(next.length - MAX_TRAIL_POINTS) : next;
}
