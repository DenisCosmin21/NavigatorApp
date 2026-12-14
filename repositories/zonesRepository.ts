import AsyncStorage from '@react-native-async-storage/async-storage';

import type {ZoneDto} from '../dtos';

const ZONES_STORAGE_KEY = '@navigator_zones_v1';

export async function readZonesRaw(): Promise<unknown> {
  const raw = await AsyncStorage.getItem(ZONES_STORAGE_KEY);
  return raw ? JSON.parse(raw) : [];
}

export async function writeZonesRecords(zones: ZoneDto[]): Promise<void> {
  await AsyncStorage.setItem(ZONES_STORAGE_KEY, JSON.stringify(zones));
}
