import AsyncStorage from '@react-native-async-storage/async-storage';
import {get, remove, set} from 'firebase/database';

import type {CoordinatesDto, FavoriteLocationDto} from '../dtos';
import {userDbRef} from './firebaseClient';

const FAVORITES_STORAGE_KEY = '@navigator_app_favorites';

export function buildCloudFavoriteId(place: CoordinatesDto): string {
  return `${place.latitude.toFixed(4)}_${place.longitude.toFixed(4)}`.replace(
    /\./g,
    '_',
  );
}

export async function readLocalFavoritesRaw(): Promise<unknown> {
  const stored = await AsyncStorage.getItem(FAVORITES_STORAGE_KEY);
  if (!stored) {
    return null;
  }
  return JSON.parse(stored);
}

export async function writeLocalFavorites(
  favorites: FavoriteLocationDto[],
): Promise<void> {
  await AsyncStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
}

export async function clearLocalFavorites(): Promise<void> {
  await AsyncStorage.removeItem(FAVORITES_STORAGE_KEY);
}

export async function fetchCloudFavorites(
  uid: string,
): Promise<FavoriteLocationDto[]> {
  const snapshot = await get(userDbRef(uid, 'favorites'));
  const value = snapshot.val() as Record<string, FavoriteLocationDto> | null;
  return Object.values(value ?? {});
}

export async function upsertCloudFavorite(
  uid: string,
  favorite: FavoriteLocationDto,
): Promise<void> {
  const id = buildCloudFavoriteId(favorite);
  await set(userDbRef(uid, `favorites/${id}`), {
    name: favorite.name,
    latitude: favorite.latitude,
    longitude: favorite.longitude,
  });
}

export async function deleteCloudFavorite(
  uid: string,
  coordinates: CoordinatesDto,
): Promise<void> {
  const id = buildCloudFavoriteId(coordinates);
  await remove(userDbRef(uid, `favorites/${id}`));
}
