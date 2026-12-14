import AsyncStorage from '@react-native-async-storage/async-storage';
import {initializeApp} from 'firebase/app';
import {
  connectAuthEmulator,
  getReactNativePersistence,
  initializeAuth,
} from 'firebase/auth';
import {connectDatabaseEmulator, getDatabase, ref} from 'firebase/database';

export const FIREBASE_DB_URL =
  'https://navigatorapp-eu-7c42-ff547-default-rtdb.europe-west1.firebasedatabase.app';
export const FIREBASE_TOKEN_URL =
  'https://securetoken.googleapis.com/v1/token';
export const IS_FIREBASE_EMULATOR =
  __DEV__ && process.env.EXPO_PUBLIC_USE_EMULATOR === '1';

export const firebaseApp = initializeApp({
  databaseURL: FIREBASE_DB_URL,
  projectId: 'navigatorapp-eu-7c42-ff547',
  appId: '1:361258797001:web:3ce9cbb499f265aca98a18',
  storageBucket: 'navigatorapp-eu-7c42-ff547.firebasestorage.app',
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: 'navigatorapp-eu-7c42-ff547.firebaseapp.com',
  messagingSenderId: '361258797001',
});

export const firebaseAuth = initializeAuth(firebaseApp, {
  persistence: getReactNativePersistence(AsyncStorage),
});

export const firebaseDb = getDatabase(firebaseApp);

// Dev only: run against local Firebase emulators (adb reverse tcp:9099 tcp:9099 tcp:9000 tcp:9000).
if (IS_FIREBASE_EMULATOR) {
  connectAuthEmulator(firebaseAuth, 'http://localhost:9099', {
    disableWarnings: true,
  });
  connectDatabaseEmulator(firebaseDb, 'localhost', 9000);
}

export function userDbRef(uid: string, child: string) {
  return ref(firebaseDb, `users/${uid}/${child}`);
}
