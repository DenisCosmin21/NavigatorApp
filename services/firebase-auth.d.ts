import 'firebase/auth';
import type {Persistence} from 'firebase/auth';
import type {AsyncStorage} from '@react-native-async-storage/async-storage';

// Metro resolves the native export, but the SDK's default types omit it.
declare module 'firebase/auth' {
  export function getReactNativePersistence(
    storage: Pick<AsyncStorage, 'getItem' | 'setItem' | 'removeItem'>,
  ): Persistence;
}
