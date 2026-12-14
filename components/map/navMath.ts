// V4: in-app navigation (no voice). Where I am along the route, what the next turn is,
// how much is left. Pure functions; useNavigation.ts calls them on every GPS fix.
import type {RouteData} from '../../services/directionsService';

type P = {latitude: number; longitude: number};
export type NavStep = {instruction: string; maneuver: string; at: number};
export type NavRoute = {points: P[]; along: number[]; total: number; seconds: number; steps: NavStep[]; end: P};
export type NavInfo = {
  /** Meters from the route; large = I left it. */
  off: number;
  remainingMeters: number;
  remainingSeconds: number;
  next: {instruction: string; maneuver: string; inMeters: number} | null;
  /** Direction of the road ahead, for the camera (degrees from north). */
  bearing: number;
  /** The part of the route still ahead, starting where I am. */
  ahead: P[];
  index: number;
  arrived: boolean;
};

/** Leaving the route by more than this (a few fixes in a row) asks for a new route. */
export const OFF_ROUTE_M = 50;
/** Closer than this to the end: arrived. */
export const ARRIVED_M = 30;

const R = 6371000;
const rad = Math.PI / 180;

export function meters(a: P, b: P) {
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function bearing(a: P, b: P) {
  const y = Math.sin((b.longitude - a.longitude) * rad) * Math.cos(b.latitude * rad);
  const x =
    Math.cos(a.latitude * rad) * Math.sin(b.latitude * rad) -
    Math.sin(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.cos((b.longitude - a.longitude) * rad);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

/** Closest point of the route: segment index, distance along the route, distance from it. */
function project(points: P[], along: number[], here: P, from = 0) {
  const kx = Math.cos(here.latitude * rad) * 111320;
  const ky = 110540;
  let best = {index: 0, along: 0, off: Infinity, point: points[0]};
  for (let i = Math.max(0, from); i < points.length - 1; i++) {
    const ax = (points[i].longitude - here.longitude) * kx;
    const ay = (points[i].latitude - here.latitude) * ky;
    const dx = (points[i + 1].longitude - points[i].longitude) * kx;
    const dy = (points[i + 1].latitude - points[i].latitude) * ky;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len2));
    const off = Math.hypot(ax + t * dx, ay + t * dy);
    if (off < best.off) {
      best = {
        index: i,
        along: along[i] + t * (along[i + 1] - along[i]),
        off,
        point: {
          latitude: points[i].latitude + t * (points[i + 1].latitude - points[i].latitude),
          longitude: points[i].longitude + t * (points[i + 1].longitude - points[i].longitude),
        },
      };
    }
  }
  return best;
}

export function prepareRoute(route: RouteData): NavRoute | null {
  const points = route.coordinates;
  if (points.length < 2) return null;
  const along = [0];
  for (let i = 1; i < points.length; i++) along.push(along[i - 1] + meters(points[i - 1], points[i]));
  const total = along[along.length - 1];
  const steps = (route.steps ?? [])
    .filter(s => s.instruction)
    .map(s => ({instruction: s.instruction, maneuver: s.maneuver, at: project(points, along, s.start).along}));
  return {points, along, total, seconds: route.durationSeconds, steps, end: points[points.length - 1]};
}

/**
 * Progress for one GPS fix. `hint` is the last segment index: the search starts a little
 * before it, so a road that passes twice near the same spot doesn't send me back.
 */
export function navStep(nav: NavRoute, here: P, hint = 0): NavInfo {
  let spot = project(nav.points, nav.along, here, hint - 5);
  if (spot.off > OFF_ROUTE_M && hint > 0) {
    const anywhere = project(nav.points, nav.along, here);
    if (anywhere.off < spot.off) spot = anywhere;
  }
  const remainingMeters = Math.max(0, nav.total - spot.along);
  const remainingSeconds = nav.total > 0 ? Math.round((nav.seconds * remainingMeters) / nav.total) : 0;
  const step = nav.steps.find(s => s.at > spot.along + 8);
  const next = step ? {instruction: step.instruction, maneuver: step.maneuver, inMeters: step.at - spot.along} : null;
  // The road ~30 m ahead gives a steadier direction than the current tiny segment.
  let look = spot.index + 1;
  while (look < nav.points.length - 1 && nav.along[look] < spot.along + 30) look++;
  const target = nav.points[Math.min(look, nav.points.length - 1)];
  return {
    off: spot.off,
    remainingMeters,
    remainingSeconds,
    next,
    bearing: meters(spot.point, target) > 1 ? bearing(spot.point, target) : 0,
    ahead: [spot.point, ...nav.points.slice(spot.index + 1)],
    index: spot.index,
    arrived: meters(here, nav.end) <= ARRIVED_M || (remainingMeters <= ARRIVED_M && spot.off <= OFF_ROUTE_M),
  };
}

/** "300 m", "1,2 km", "12 km". */
export function distanceText(m: number) {
  if (m < 1000) return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  if (m < 10000) return `${(m / 1000).toFixed(1).replace('.', ',')} km`;
  return `${Math.round(m / 1000)} km`;
}

/** Icon for a Routes API maneuver (MaterialCommunityIcons). */
export function maneuverIcon(maneuver: string) {
  switch (maneuver) {
    case 'TURN_LEFT':
      return 'arrow-left-top' as const;
    case 'TURN_RIGHT':
      return 'arrow-right-top' as const;
    case 'TURN_SLIGHT_LEFT':
    case 'RAMP_LEFT':
    case 'FORK_LEFT':
      return 'arrow-top-left' as const;
    case 'TURN_SLIGHT_RIGHT':
    case 'RAMP_RIGHT':
    case 'FORK_RIGHT':
      return 'arrow-top-right' as const;
    case 'TURN_SHARP_LEFT':
      return 'arrow-left-bottom' as const;
    case 'TURN_SHARP_RIGHT':
      return 'arrow-right-bottom' as const;
    case 'UTURN_LEFT':
      return 'arrow-u-left-top' as const;
    case 'UTURN_RIGHT':
      return 'arrow-u-right-top' as const;
    case 'ROUNDABOUT_LEFT':
      return 'rotate-left' as const;
    case 'ROUNDABOUT_RIGHT':
      return 'rotate-right' as const;
    case 'MERGE':
      return 'call-merge' as const;
    default:
      return 'arrow-up' as const;
  }
}
