/* eslint-disable no-bitwise */
import type {
  ApiRouteLegDto,
  RouteDataDto,
  RouteStepDto,
  TravelModeDto,
} from '../dtos';
import {computeRoutesApi} from '../repositories/routesApiRepository';
import type {LatLng} from './locationService';

export type RouteStep = RouteStepDto;
export type RouteData = RouteDataDto;
export type TravelMode = TravelModeDto;

/** Codifică puncte de coordonate în string polyline compact (format Google) */
export function encodePolyline(points: LatLng[]): string {
  let result = '';
  let prevLat = 0;
  let prevLng = 0;

  for (const point of points) {
    const lat = Math.round(point.latitude * 1e5);
    const lng = Math.round(point.longitude * 1e5);
    const dlat = lat - prevLat;
    const dlng = lng - prevLng;

    result += encodeSignedInteger(dlat);
    result += encodeSignedInteger(dlng);

    prevLat = lat;
    prevLng = lng;
  }

  return result;
}

function encodeSignedInteger(value: number): string {
  let sgnValue = value << 1;
  if (value < 0) {
    sgnValue = ~sgnValue;
  }
  let encoded = '';
  while (sgnValue >= 0x20) {
    encoded += String.fromCharCode((0x20 | (sgnValue & 0x1f)) + 63);
    sgnValue >>= 5;
  }
  encoded += String.fromCharCode(sgnValue + 63);
  return encoded;
}

/** Decodifică string-ul polyline returnat de Google în puncte de coordonate */
export function decodePolyline(encoded: string): LatLng[] {
  const points: LatLng[] = [];
  let index = 0;
  const len = encoded.length;
  let lat = 0;
  let lng = 0;

  while (index < len) {
    let b;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    points.push({latitude: lat / 1e5, longitude: lng / 1e5});
  }

  return points;
}

export async function fetchRoute(
  origin: LatLng,
  destination: LatLng,
  apiKey: string,
  travelMode: TravelModeDto = 'DRIVE',
): Promise<RouteDataDto> {
  const {ok, data} = await computeRoutesApi(
    origin,
    destination,
    apiKey,
    travelMode,
  );

  if (!ok || !data.routes || data.routes.length === 0) {
    throw new Error(
      data.error?.message || 'Nu s-a putut calcula ruta către destinație.',
    );
  }

  const route = data.routes[0];
  const encodedPolyline = route.polyline?.encodedPolyline ?? '';

  // Durata vine sub formă de string ("1250s"), extragem valoarea numerică în secunde
  const durationSeconds = route.duration
    ? parseInt(route.duration.replace('s', ''), 10)
    : 0;

  return {
    coordinates: encodedPolyline ? decodePolyline(encodedPolyline) : [],
    distanceMeters: route.distanceMeters || 0,
    durationSeconds,
    steps: parseSteps(route.legs),
  };
}

export function parseSteps(
  legs: ApiRouteLegDto[] | undefined,
): RouteStepDto[] {
  const out: RouteStepDto[] = [];
  for (const leg of legs ?? []) {
    for (const step of leg.steps ?? []) {
      const at = step.startLocation?.latLng;
      if (
        typeof at?.latitude !== 'number' ||
        typeof at?.longitude !== 'number'
      ) {
        continue;
      }
      out.push({
        instruction: (step.navigationInstruction?.instructions ?? '')
          .replace(/\s+/g, ' ')
          .trim(),
        maneuver: step.navigationInstruction?.maneuver ?? '',
        distanceMeters: step.distanceMeters ?? 0,
        start: {latitude: at.latitude, longitude: at.longitude},
      });
    }
  }
  return out;
}
