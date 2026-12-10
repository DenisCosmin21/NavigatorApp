const mockStore: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k: string) => mockStore[k] ?? null),
  setItem: jest.fn(async (k: string, v: string) => {
    mockStore[k] = v;
  }),
  removeItem: jest.fn(async (k: string) => {
    delete mockStore[k];
  }),
}));

const mockCloud: Record<string, {name: string; latitude: number; longitude: number}> = {};
jest.mock('../services/firebase', () => ({
  auth: {currentUser: null},
  cloudFavorites: jest.fn(async () => Object.values(mockCloud)),
  changeFavorite: jest.fn(async (_uid: string, place: any, name?: string) => {
    const id = place.latitude.toFixed(4) + '_' + place.longitude.toFixed(4);
    if (name === undefined) delete mockCloud[id];
    else mockCloud[id] = {name, latitude: place.latitude, longitude: place.longitude};
    return Object.values(mockCloud);
  }),
}));

import {addFavorite, loadFavorites} from '../services/favoritesService';
import {auth} from '../services/firebase';

test('guest favorites are copied to the account on sign-in and cleared locally', async () => {
  await addFavorite({name: 'A', latitude: 44.4268, longitude: 26.1025});
  await addFavorite({name: 'B', latitude: 45.0, longitude: 25.0});
  expect(Object.keys(mockStore)).toHaveLength(1);

  (auth as any).currentUser = {uid: 'u1'};
  const first = await loadFavorites();
  expect(first.favorites.map(f => f.name).sort()).toEqual(['A', 'B']);
  expect(Object.keys(mockStore)).toHaveLength(0);

  const second = await loadFavorites();
  expect(second.favorites).toHaveLength(2);
});
