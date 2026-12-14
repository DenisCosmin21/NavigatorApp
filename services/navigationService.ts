import {Linking} from 'react-native';

import type {CoordinatesDto, RouteDataDto, TravelModeDto} from '../dtos';
import {
  resolveRoutesApiKey,
  setNativeKeepScreenOn,
} from '../repositories/nativeDeviceRepository';
import {fetchRoute} from './directionsService';

export async function openDirections(
  origin: CoordinatesDto,
  destination: CoordinatesDto,
): Promise<void> {
  const originCoords = `${origin.latitude},${origin.longitude}`;
  const destinationCoords = `${destination.latitude},${destination.longitude}`;

  const url =
    'https://www.google.com/maps/dir/?api=1' +
    `&origin=${encodeURIComponent(originCoords)}` +
    `&destination=${encodeURIComponent(destinationCoords)}` +
    '&travelmode=driving';

  await Linking.openURL(url);
}

export async function computeRoute(
  origin: CoordinatesDto,
  destination: CoordinatesDto,
  travelMode: TravelModeDto = 'DRIVE',
): Promise<RouteDataDto> {
  const apiKey = await resolveRoutesApiKey();
  return fetchRoute(origin, destination, apiKey, travelMode);
}

export function setNavigationScreenAwake(enabled: boolean): void {
  setNativeKeepScreenOn(enabled);
}
