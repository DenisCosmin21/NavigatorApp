import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  get,
  limitToLast,
  orderByChild,
  push,
  query,
  remove,
  serverTimestamp,
} from 'firebase/database';

import type {DestinationHistoryItemDto, NamedPlaceDto} from '../dtos';
import {userDbRef} from './firebaseClient';

export const destinationHistoryPrefKey = (uid: string) =>
  `@navigator_history_enabled:${uid}`;

export async function readHistoryEnabledFlag(uid: string): Promise<boolean> {
  const value = await AsyncStorage.getItem(destinationHistoryPrefKey(uid));
  return value === 'yes';
}

export async function writeHistoryEnabledFlag(
  uid: string,
  enabled: boolean,
): Promise<void> {
  await AsyncStorage.setItem(
    destinationHistoryPrefKey(uid),
    enabled ? 'yes' : 'no',
  );
}

export async function appendDestinationHistoryRecord(
  uid: string,
  place: NamedPlaceDto,
): Promise<void> {
  await push(userDbRef(uid, 'routes'), {
    name: place.name,
    destination: {latitude: place.latitude, longitude: place.longitude},
    travelMode: 'DRIVE',
    createdAt: serverTimestamp(),
  });
}

export async function fetchRecentDestinationRecords(
  uid: string,
  limit = 20,
): Promise<DestinationHistoryItemDto[]> {
  const recentQuery = query(
    userDbRef(uid, 'routes'),
    orderByChild('createdAt'),
    limitToLast(limit),
  );
  const snapshot = await get(recentQuery);
  const items: DestinationHistoryItemDto[] = [];
  snapshot.forEach(item => {
    const value = item.val();
    const point = value?.destination;
    if (
      typeof item.key === 'string' &&
      typeof value?.name === 'string' &&
      typeof point?.latitude === 'number' &&
      typeof point?.longitude === 'number'
    ) {
      items.push({
        id: item.key,
        name: value.name,
        latitude: point.latitude,
        longitude: point.longitude,
      });
    }
  });
  return items.reverse();
}

export async function deleteDestinationHistoryRecord(
  uid: string,
  id: string,
): Promise<void> {
  await remove(userDbRef(uid, `routes/${id}`));
}
