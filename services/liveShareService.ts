import type {
  NativeLiveShareConfigDto,
  NativeLiveShareStatusDto,
  ShareAudienceDto,
  ShareOptionsDto,
  ZoneDto,
  ZoneSetupDto,
} from '../dtos';
import {getCurrentSessionTokens} from '../repositories/authRepository';
import {
  FIREBASE_DB_URL,
  FIREBASE_TOKEN_URL,
  IS_FIREBASE_EMULATOR,
} from '../repositories/firebaseClient';
import {
  addNativeLiveSharePath,
  fetchNativeLiveShareStatusRaw,
  generateNativeLiveShareToken,
  isNativeLiveShareAvailable,
  requestAndroidNotificationPermission,
  startNativeLiveShare,
  stopNativeLiveShare,
  supportsNativeLiveShareZones,
  updateNativeLiveShareZones,
} from '../repositories/nativeDeviceRepository';
import {distanceMeters} from './geoMath';
import {PREF, readPreference} from './preferencesService';
import {positionPath} from './socialService';

export {distanceMeters};
export const FRIENDS_AUDIENCE: ShareAudienceDto = {kind: 'friends'};
/** Public page that shows a tracking link (Firebase Hosting). */
export const LIVE_LINK_BASE = 'https://navigatorapp-eu-7c42-ff547.web.app/l/';

export function generateShareToken(): string {
  const chars =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < 32; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function audiencePositionPath(
  uid: string,
  audience: ShareAudienceDto,
): string {
  return positionPath(
    uid,
    audience.kind === 'group' ? audience.groupId : undefined,
  );
}

export function liveNotificationTitle(
  audience: ShareAudienceDto,
  sos?: boolean,
): string {
  if (sos) {
    return 'SOS activ · prietenii îți văd locația';
  }
  return audience.kind === 'group'
    ? `Grupul „${audience.groupName}” îți vede locația`
    : 'Prietenii îți văd locația';
}

export function isBackgroundSharingSupported(): boolean {
  return isNativeLiveShareAvailable();
}

export function isNativeZoneUpdateSupported(): boolean {
  return supportsNativeLiveShareZones();
}

export async function requestLiveShareNotificationPermission(): Promise<void> {
  await requestAndroidNotificationPermission();
}

export async function startBackgroundLiveShare(
  uid: string,
  until: number,
  options: ShareOptionsDto,
  zones: ZoneSetupDto,
): Promise<void> {
  const tokens = await getCurrentSessionTokens(uid);
  if (!tokens) {
    throw new Error('Conectează-te din nou.');
  }

  const audience = options.audience ?? FRIENDS_AUDIENCE;
  const {target, route, routeData, sos} = options;

  const config: NativeLiveShareConfigDto = {
    uid,
    until,
    paths: [audiencePositionPath(uid, audience)],
    title: liveNotificationTitle(audience, sos),
    sos: !!sos,
    meta: {audience},
    idToken: tokens.idToken,
    refreshToken: tokens.refreshToken,
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? 'emulator',
    dbUrl: IS_FIREBASE_EMULATOR ? 'http://localhost:9000' : FIREBASE_DB_URL,
    dbQuery: IS_FIREBASE_EMULATOR
      ? 'ns=navigatorapp-eu-7c42-ff547-default-rtdb'
      : '',
    tokenUrl: IS_FIREBASE_EMULATOR
      ? 'http://localhost:9099/securetoken.googleapis.com/v1/token'
      : FIREBASE_TOKEN_URL,
    notifyUrl: process.env.EXPO_PUBLIC_NOTIFY_URL ?? '',
    arrivalNotify: await readPreference(PREF.arrivalNotify),
    zones: zones.zones,
    zoneAlerts: zones.enabled,
    ...(target ? {dest: target} : {}),
    ...(target && route && routeData
      ? {
          route,
          routeMeters: routeData.distanceMeters,
          routeSeconds: routeData.durationSeconds,
        }
      : {}),
  };

  await startNativeLiveShare(config);
}

export async function stopBackgroundLiveShare(): Promise<void> {
  await stopNativeLiveShare();
}

export async function fetchBackgroundLiveShareStatus(): Promise<NativeLiveShareStatusDto | null> {
  try {
    const raw = await fetchNativeLiveShareStatusRaw();
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as NativeLiveShareStatusDto;
  } catch {
    return null;
  }
}

export async function createTrackingLinkPath(
  uid: string,
  displayName: string,
): Promise<string> {
  const token = (await generateNativeLiveShareToken()) ?? generateShareToken();
  const path = `shared/${uid}/${token}`;
  if (isNativeLiveShareAvailable()) {
    await addNativeLiveSharePath(path, displayName.slice(0, 120));
  }
  return path;
}

export async function syncBackgroundZones(
  zones: ZoneDto[],
  enabled: boolean,
): Promise<void> {
  await updateNativeLiveShareZones(zones, enabled);
}
