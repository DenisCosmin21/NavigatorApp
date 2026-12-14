import AsyncStorage from '@react-native-async-storage/async-storage';

import type {TripStatsStoredDto} from '../dtos';

const TRIP_STATS_STORAGE_KEY = '@navigator_trip_stats_v1';

export async function readTripStatsRaw(): Promise<Partial<TripStatsStoredDto> | null> {
  const raw = await AsyncStorage.getItem(TRIP_STATS_STORAGE_KEY);
  return raw ? (JSON.parse(raw) as Partial<TripStatsStoredDto>) : null;
}

export async function writeTripStatsRecord(
  data: TripStatsStoredDto,
): Promise<void> {
  await AsyncStorage.setItem(TRIP_STATS_STORAGE_KEY, JSON.stringify(data));
}
