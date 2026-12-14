import type {
  FavoriteLocationDto,
  LoadFavoritesResultDto,
} from '../dtos';
import {getCurrentAuthUser} from '../repositories/authRepository';
import {
  clearLocalFavorites,
  deleteCloudFavorite,
  fetchCloudFavorites,
  readLocalFavoritesRaw,
  upsertCloudFavorite,
  writeLocalFavorites,
} from '../repositories/favoritesRepository';

export type FavoriteLocation = FavoriteLocationDto;
export type LoadFavoritesResult = LoadFavoritesResultDto;

function sameLocation(
  a: FavoriteLocationDto,
  b: Pick<FavoriteLocationDto, 'latitude' | 'longitude'>,
): boolean {
  return (
    Math.abs(a.latitude - b.latitude) < 0.0001 &&
    Math.abs(a.longitude - b.longitude) < 0.0001
  );
}

async function readLocalFavorites(): Promise<FavoriteLocationDto[]> {
  const parsed = await readLocalFavoritesRaw();

  if (!Array.isArray(parsed)) {
    return [];
  }

  return parsed.filter(
    (item): item is FavoriteLocationDto =>
      item !== null &&
      typeof item === 'object' &&
      typeof (item as FavoriteLocationDto).name === 'string' &&
      typeof (item as FavoriteLocationDto).latitude === 'number' &&
      Number.isFinite((item as FavoriteLocationDto).latitude) &&
      typeof (item as FavoriteLocationDto).longitude === 'number' &&
      Number.isFinite((item as FavoriteLocationDto).longitude),
  );
}

async function readFavorites(): Promise<FavoriteLocationDto[]> {
  const user = getCurrentAuthUser();
  if (user) {
    return fetchCloudFavorites(user.uid);
  }
  return readLocalFavorites();
}

// Guest favorites are copied into the account on sign-in, then the local copy is cleared.
async function migrateGuestFavorites(uid: string): Promise<void> {
  const local = await readLocalFavorites();
  if (local.length === 0) {
    return;
  }
  for (const item of local) {
    await upsertCloudFavorite(uid, item);
  }
  await clearLocalFavorites();
}

export async function loadFavorites(): Promise<LoadFavoritesResultDto> {
  try {
    const user = getCurrentAuthUser();
    if (user) {
      await migrateGuestFavorites(user.uid).catch(error =>
        console.warn('Guest favorites migration:', error),
      );
    }
    return {
      favorites: await readFavorites(),
    };
  } catch (error) {
    console.warn('Could not load favorites:', error);

    return {
      favorites: [],
      error: 'Nu am putut încărca favoritele.',
    };
  }
}

export async function isFavorite(
  latitude: number,
  longitude: number,
): Promise<boolean> {
  const favorites = await readFavorites();

  return favorites.some(item => sameLocation(item, {latitude, longitude}));
}

export async function addFavorite(
  location: FavoriteLocationDto,
): Promise<FavoriteLocationDto[]> {
  const user = getCurrentAuthUser();
  if (user) {
    await upsertCloudFavorite(user.uid, location);
    return fetchCloudFavorites(user.uid);
  }

  const favorites = await readFavorites();
  if (favorites.some(item => sameLocation(item, location))) {
    return favorites;
  }

  const updated = [...favorites, location];
  await writeLocalFavorites(updated);
  return updated;
}

export async function removeFavorite(
  latitude: number,
  longitude: number,
): Promise<FavoriteLocationDto[]> {
  const user = getCurrentAuthUser();
  if (user) {
    await deleteCloudFavorite(user.uid, {latitude, longitude});
    return fetchCloudFavorites(user.uid);
  }

  const favorites = await readFavorites();
  const updated = favorites.filter(
    item => !sameLocation(item, {latitude, longitude}),
  );

  await writeLocalFavorites(updated);
  return updated;
}
