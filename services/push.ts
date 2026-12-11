// V3: register this device for push notifications (server side: functions/index.js).
import {NativeModules, PermissionsAndroid, Platform} from 'react-native';
import {ref, remove, set} from 'firebase/database';

import {db} from './firebase';

const push = NativeModules.Push as
  | {token(): Promise<string | null>; forget(): Promise<boolean>}
  | undefined;
let current: {uid: string; token: string} | null = null;

/** Saves tokens/<uid>/<token>; does nothing in builds without push configured. */
export async function registerPush(uid: string) {
  if (!push) return false;
  if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS).catch(() => {});
  }
  const token = await push.token().catch(() => null);
  if (!token) return false;
  await set(ref(db, `tokens/${uid}/${token}`), true);
  current = {uid, token};
  return true;
}

/** Before signing out: this device should stop getting the account's notifications. */
export async function unregisterPush() {
  const was = current;
  current = null;
  if (was) await remove(ref(db, `tokens/${was.uid}/${was.token}`)).catch(() => {});
  await push?.forget().catch(() => {});
}
