import type {PushEventDto, PushRegistrationDto} from '../dtos';
import {getCurrentIdToken} from '../repositories/authRepository';
import {
  deletePushTokenRecord,
  fetchNativePushToken,
  forgetNativePushToken,
  isPushNativeAvailable,
  postPushNotificationEvent,
  requestPushNotificationPermission,
  savePushTokenRecord,
} from '../repositories/pushRepository';

let currentRegistration: PushRegistrationDto | null = null;

/** Saves tokens/<uid>/<token>; does nothing in builds without push configured. */
export async function registerPush(uid: string): Promise<boolean> {
  if (!isPushNativeAvailable()) {
    return false;
  }
  await requestPushNotificationPermission();
  const token = await fetchNativePushToken();
  if (!token) {
    return false;
  }
  await savePushTokenRecord(uid, token);
  currentRegistration = {uid, token};
  return true;
}

/** Before signing out: this device should stop getting the account's notifications. */
export async function unregisterPush(): Promise<void> {
  const previous = currentRegistration;
  currentRegistration = null;
  if (previous) {
    await deletePushTokenRecord(previous.uid, previous.token).catch(() => {});
  }
  await forgetNativePushToken();
}

/** Tells the server what just happened; it checks the database and notifies the right people. */
export async function notifyServer(event: PushEventDto): Promise<void> {
  try {
    const idToken = await getCurrentIdToken();
    if (!idToken) {
      return;
    }
    await postPushNotificationEvent(idToken, event);
  } catch {
    // A missed notification must never break the action itself.
  }
}
