// V3: register this device for push notifications (server side: functions/index.js).
import {NativeModules, PermissionsAndroid, Platform} from 'react-native';
import {ref, remove, set} from 'firebase/database';

import {auth, db} from './firebase';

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

/** Notification server (Cloudflare Worker, see worker/). Unset in builds without it. */
const NOTIFY_URL = process.env.EXPO_PUBLIC_NOTIFY_URL;

export type PushEvent =
  | {type: 'request'; to: string}
  | {type: 'live'; sos?: boolean}
  | {type: 'group'; gid: string}
  | {type: 'added'; gid: string}
  | {type: 'arrived'; dest?: string}
  | {type: 'zone'; name: string; enter: boolean; gid?: string};

/** Tells the server what just happened; it checks the database and notifies the right people. */
export async function notifyServer(event: PushEvent) {
  const user = auth.currentUser;
  if (!NOTIFY_URL || !user) return;
  try {
    await fetch(NOTIFY_URL.replace(/\/$/, '') + '/notify', {
      method: 'POST',
      headers: {Authorization: 'Bearer ' + (await user.getIdToken()), 'Content-Type': 'application/json'},
      body: JSON.stringify(event),
    });
  } catch {
    // A missed notification must never break the action itself.
  }
}
