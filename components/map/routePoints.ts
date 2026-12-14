// Route polyline handed to the native services (alarm, live sharing) so they can
// measure the distance left along the road instead of in a straight line.
import type {RouteData} from '../../services/directionsService';
import {distanceMeters} from '../../services/geoMath';

const MAX_POINTS = 1500;
/** The route must end this close to the target to belong to it. */
const MATCH_RADIUS_M = 300;

/** [[lat,lng],...] of the route if it leads to target, else null. */
export function routePoints(
  route: RouteData | null,
  target: {latitude: number; longitude: number},
): number[][] | null {
  const points = route?.coordinates ?? [];
  if (points.length < 2) return null;
  if (distanceMeters(points[points.length - 1], target) > MATCH_RADIUS_M) return null;
  const step = Math.ceil(points.length / MAX_POINTS);
  const kept = points.filter((_, i) => i % step === 0 || i === points.length - 1);
  return kept.map(p => [p.latitude, p.longitude]);
}
