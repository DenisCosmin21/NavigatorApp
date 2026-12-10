import AsyncStorage from '@react-native-async-storage/async-storage';
import {initializeApp} from 'firebase/app';
import {initializeAuth, getReactNativePersistence, connectAuthEmulator} from 'firebase/auth';
import {
  getDatabase, connectDatabaseEmulator, ref, set, get, remove, push, query,
  orderByChild, limitToLast, serverTimestamp,
} from 'firebase/database';

export const app = initializeApp({
  databaseURL: 'https://navigatorapp-eu-7c42-ff547-default-rtdb.europe-west1.firebasedatabase.app',
  "projectId": "navigatorapp-eu-7c42-ff547",
  "appId": "1:361258797001:web:3ce9cbb499f265aca98a18",
  "storageBucket": "navigatorapp-eu-7c42-ff547.firebasestorage.app",
  "apiKey": process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  "authDomain": "navigatorapp-eu-7c42-ff547.firebaseapp.com",
  "messagingSenderId": "361258797001"
});
export const auth = initializeAuth(app, {
  persistence: getReactNativePersistence(AsyncStorage),
});
export const db = getDatabase(app);

// Dev only: run against local Firebase emulators (adb reverse tcp:9099 tcp:9099 tcp:9000 tcp:9000).
if (__DEV__ && process.env.EXPO_PUBLIC_USE_EMULATOR === '1') {
  connectAuthEmulator(auth, 'http://localhost:9099', {disableWarnings: true});
  connectDatabaseEmulator(db, 'localhost', 9000);
}

function userPath(uid: string, child: string) {
  return ref(db, 'users/' + uid + '/' + child);
}

export function saveProfile(uid: string, displayName: string) {
  return set(userPath(uid, 'profile'), {displayName});
}

type Place = {name: string; latitude: number; longitude: number};

export async function cloudFavorites(uid: string): Promise<Place[]> {
  const snapshot = await get(userPath(uid, 'favorites'));
  return Object.values(snapshot.val() ?? {});
}

export async function changeFavorite(
  uid: string,
  place: Omit<Place, 'name'>,
  name?: string,
) {
  const {latitude, longitude} = place;
  const id = (latitude.toFixed(4) + '_' + longitude.toFixed(4)).replace(/\./g, '_');
  const item = userPath(uid, 'favorites/' + id);
  if (name === undefined) {
    await remove(item);
  } else {
    await set(item, {name, latitude, longitude});
  }
  return cloudFavorites(uid);
}

export const historyKey = (uid: string) => '@navigator_history_enabled:' + uid;

export async function rememberDestination(uid: string, place: Place) {
  const enabled = await AsyncStorage.getItem(historyKey(uid));
  if (enabled !== 'yes' || auth.currentUser?.uid !== uid) return;
  const {name, latitude, longitude} = place;
  await push(userPath(uid, 'routes'), {
    name,
    destination: {latitude, longitude},
    travelMode: 'DRIVE',
    createdAt: serverTimestamp(),
  });
}

export async function recentDestinations(uid: string) {
  const recent = query(userPath(uid, 'routes'), orderByChild('createdAt'), limitToLast(20));
  const snapshot = await get(recent);
  const items: {id: string; name: string; latitude: number; longitude: number}[] = [];
  snapshot.forEach(item => {
    const value = item.val();
    const point = value?.destination;
    if (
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

export function forgetDestination(uid: string, id: string) {
  return remove(userPath(uid, 'routes/' + id));
}
