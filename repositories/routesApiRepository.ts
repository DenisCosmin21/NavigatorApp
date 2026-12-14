import type {
  ApiComputeRoutesResponseDto,
  CoordinatesDto,
  TravelModeDto,
} from '../dtos';

const ROUTES_API_URL =
  'https://routes.googleapis.com/directions/v2:computeRoutes';
const ROUTES_FIELD_MASK =
  'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,' +
  'routes.legs.steps.distanceMeters,routes.legs.steps.startLocation,routes.legs.steps.navigationInstruction';

export async function computeRoutesApi(
  origin: CoordinatesDto,
  destination: CoordinatesDto,
  apiKey: string,
  travelMode: TravelModeDto = 'DRIVE',
): Promise<{ok: boolean; data: ApiComputeRoutesResponseDto}> {
  const response = await fetch(ROUTES_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      // FieldMask-ul este obligatoriu pentru Routes API; fără el cererea e respinsă
      'X-Goog-FieldMask': ROUTES_FIELD_MASK,
    },
    body: JSON.stringify({
      origin: {
        location: {
          latLng: {
            latitude: origin.latitude,
            longitude: origin.longitude,
          },
        },
      },
      destination: {
        location: {
          latLng: {
            latitude: destination.latitude,
            longitude: destination.longitude,
          },
        },
      },
      travelMode,
      languageCode: 'ro-RO',
      units: 'METRIC',
    }),
  });

  const data = (await response.json()) as ApiComputeRoutesResponseDto;
  return {ok: response.ok, data};
}
