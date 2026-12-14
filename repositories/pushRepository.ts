import {NativeModules, PermissionsAndroid, Platform} from 'react-native';
import {ref, remove, set} from 'firebase/database';

import type {PushEventDto} from '../dtos';
import {firebaseDb} from './firebaseClient';

type PushNativeModule = {
  token(): Promise<string | null>;
  forget(): Promise<boolean>;
};

function getPushNativeModule(): PushNativeModule | undefined {
  return NativeModules.Push as PushNativeModule | undefined;
}

/** Notification server (Cloudflare Worker, see worker/). Unset in builds without it. */
const NOTIFY_URL = process.env.EXPO_PUBLIC_NOTIFY_URL;

export function isPushNativeAvailable(): boolean {
  return !!getPushNativeModule();
}

export async function requestPushNotificationPermission(): Promise<void> {
  if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
    await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    ).catch(() => {});
  }
}

export async function fetchNativePushToken(): Promise<string | null> {
  const mod = getPushNativeModule();
  if (!mod) {
    return null;
  }
  return mod.token().catch(() => null);
}

export async function forgetNativePushToken(): Promise<void> {
  const mod = getPushNativeModule();
  await mod?.forget().catch(() => {});
}

export async function savePushTokenRecord(
  uid: string,
  token: string,
): Promise<void> {
  await set(ref(firebaseDb, `tokens/${uid}/${token}`), true);
}

export async function deletePushTokenRecord(
  uid: string,
  token: string,
): Promise<void> {
  await remove(ref(firebaseDb, `tokens/${uid}/${token}`));
}

export async function postPushNotificationEvent(
  idToken: string,
  event: PushEventDto,
): Promise<void> {
  if (!NOTIFY_URL) {
    return;
  }
  await fetch(`${NOTIFY_URL.replace(/\/$/, '')}/notify`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(event),
  });
}
