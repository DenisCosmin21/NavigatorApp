// V3 zone alerts: my places (Acasă, Birou…) and when I cross their border. Pure logic, no native
// imports; android/…/LiveShareService.kt does the same steps while the app is closed.

export type Zone = {id: string; name: string; latitude: number; longitude: number; radius: number};
/** zone id -> am I inside it (unknown until the first good fix). */
export type ZoneStates = Record<string, boolean>;
export type ZoneEvent = {zone: Zone; enter: boolean};

/** Leaving needs this much more than the radius, so GPS jitter at the border can't flap. */
export const EXIT_MARGIN_M = 40;
/** Fixes rougher than this are ignored: they could put me on the wrong side of a border. */
export const MAX_ACCURACY_M = 100;
export const RADII = [100, 200, 500];

export function meters(a: {latitude: number; longitude: number}, b: {latitude: number; longitude: number}) {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/**
 * One position update. The first fix only learns where I am (no alert for "already home");
 * after that, crossing a border in or out produces one event.
 */
export function zoneStep(
  states: ZoneStates,
  here: {latitude: number; longitude: number; accuracy?: number | null},
  zones: Zone[],
): {states: ZoneStates; events: ZoneEvent[]} {
  if (here.accuracy != null && here.accuracy > MAX_ACCURACY_M) return {states, events: []};
  const next: ZoneStates = {};
  const events: ZoneEvent[] = [];
  for (const zone of zones) {
    const distance = meters(here, zone);
    const before = states[zone.id];
    const inside = before ? distance <= zone.radius + EXIT_MARGIN_M : distance <= zone.radius;
    next[zone.id] = inside;
    if (before !== undefined && before !== inside) events.push({zone, enter: inside});
  }
  return {states: next, events};
}

/** A zone as typed by the user; null when something is off. */
export function makeZone(name: string, latitude: number, longitude: number, radius: number, id = String(Date.now())): Zone | null {
  const clean = name.trim().slice(0, 40);
  if (!clean || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (!(radius >= 50 && radius <= 2000)) return null;
  return {id, name: clean, latitude, longitude, radius};
}
