import type {AuthUserDto, CoordinatesDto, FavoriteLocationDto} from '../dtos';

let mockCurrentUser: AuthUserDto | null = null;
let mockLocalFavorites: FavoriteLocationDto[] | null = null;
const mockCloud: Record<string, FavoriteLocationDto> = {};

jest.mock('../repositories/authRepository', () => ({
  getCurrentAuthUser: jest.fn(() => mockCurrentUser),
}));

jest.mock('../repositories/favoritesRepository', () => ({
  readLocalFavoritesRaw: jest.fn(async () => mockLocalFavorites),
  writeLocalFavorites: jest.fn(async (favorites: FavoriteLocationDto[]) => {
    mockLocalFavorites = [...favorites];
  }),
  clearLocalFavorites: jest.fn(async () => {
    mockLocalFavorites = null;
  }),
  fetchCloudFavorites: jest.fn(async () => Object.values(mockCloud)),
  upsertCloudFavorite: jest.fn(
    async (_uid: string, favorite: FavoriteLocationDto) => {
      const id = `${favorite.latitude.toFixed(4)}_${favorite.longitude.toFixed(
        4,
      )}`;
      mockCloud[id] = {
        name: favorite.name,
        latitude: favorite.latitude,
        longitude: favorite.longitude,
      };
    },
  ),
  deleteCloudFavorite: jest.fn(
    async (_uid: string, coordinates: CoordinatesDto) => {
      const id = `${coordinates.latitude.toFixed(
        4,
      )}_${coordinates.longitude.toFixed(4)}`;
      delete mockCloud[id];
    },
  ),
}));

import {addFavorite, loadFavorites} from '../services/favoritesService';
import {fetchCloudFavorites} from '../repositories/favoritesRepository';

test('guest favorites are copied to the account on sign-in and cleared locally without N+1 cloud reads', async () => {
  await addFavorite({name: 'A', latitude: 44.4268, longitude: 26.1025});
  await addFavorite({name: 'B', latitude: 45.0, longitude: 25.0});
  expect(mockLocalFavorites).toHaveLength(2);

  mockCurrentUser = {uid: 'u1', email: 'a@b.ro', displayName: 'Test'};
  const first = await loadFavorites();
  expect(first.favorites.map(f => f.name).sort()).toEqual(['A', 'B']);
  expect(mockLocalFavorites).toBeNull();
  // Only one cloud fetch after migrating both guest favorites.
  expect(fetchCloudFavorites).toHaveBeenCalledTimes(1);

  const second = await loadFavorites();
  expect(second.favorites).toHaveLength(2);
});
