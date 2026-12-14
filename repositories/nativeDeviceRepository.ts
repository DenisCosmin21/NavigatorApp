import {NativeModules, PermissionsAndroid, Platform} from 'react-native';

import type {
  NativeLiveShareConfigDto,
  WidgetPinResultDto,
  WidgetPlaceDto,
  ZoneDto,
} from '../dtos';

type LiveShareNativeModule = {
  start(config: string): Promise<number>;
  setZones?(zones: string, enabled: boolean): Promise<boolean>;
  newToken(): Promise<string>;
  addPath(path: string, extras: string): Promise<boolean>;
  stop(): Promise<boolean>;
  status(): Promise<string>;
};

type ScreenNativeModule = {
  keepOn?(on: boolean): void;
};

type WidgetNativeModule = {
  update?(json: string): Promise<boolean>;
  requestPin?(): Promise<string>;
};

function getLiveShareNative(): LiveShareNativeModule | undefined {
  return NativeModules.LiveShare as LiveShareNativeModule | undefined;
}

function getScreenNative(): ScreenNativeModule | undefined {
  return NativeModules.Screen as ScreenNativeModule | undefined;
}

function getWidgetNative(): WidgetNativeModule | undefined {
  return NativeModules.Widget as WidgetNativeModule | undefined;
}

export function isNativeLiveShareAvailable(): boolean {
  return !!getLiveShareNative();
}

export function supportsNativeLiveShareZones(): boolean {
  return typeof getLiveShareNative()?.setZones === 'function';
}

export async function startNativeLiveShare(
  config: NativeLiveShareConfigDto,
): Promise<void> {
  const mod = getLiveShareNative();
  if (!mod) {
    return;
  }
  await mod.start(JSON.stringify(config));
}

export async function stopNativeLiveShare(): Promise<void> {
  await getLiveShareNative()?.stop().catch(() => {});
}

export async function fetchNativeLiveShareStatusRaw(): Promise<string | null> {
  const mod = getLiveShareNative();
  if (!mod) {
    return null;
  }
  return mod.status();
}

export async function generateNativeLiveShareToken(): Promise<string | null> {
  const mod = getLiveShareNative();
  if (!mod) {
    return null;
  }
  return mod.newToken();
}

export async function addNativeLiveSharePath(
  path: string,
  name: string,
): Promise<void> {
  const mod = getLiveShareNative();
  if (!mod) {
    return;
  }
  await mod.addPath(path, JSON.stringify({name}));
}

export async function updateNativeLiveShareZones(
  zones: ZoneDto[],
  enabled: boolean,
): Promise<void> {
  const mod = getLiveShareNative();
  if (!mod?.setZones) {
    return;
  }
  await mod.setZones(JSON.stringify(zones), enabled).catch(() => {});
}

export function setNativeKeepScreenOn(enabled: boolean): void {
  getScreenNative()?.keepOn?.(enabled);
}

export async function updateNativeWidgetPlaces(
  places: WidgetPlaceDto[],
): Promise<void> {
  await getWidgetNative()?.update?.(JSON.stringify(places)).catch(() => {});
}

export async function requestNativePinWidget(): Promise<WidgetPinResultDto> {
  const result = await getWidgetNative()
    ?.requestPin?.()
    .catch(() => 'unsupported');
  if (result === 'added' || result === 'asked') {
    return result;
  }
  return 'unsupported';
}

export async function requestAndroidNotificationPermission(): Promise<void> {
  if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
    await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    ).catch(() => {});
  }
}

type PlacesKeyNativeModule = {
  getApiKey?(): Promise<string>;
};

export async function resolveRoutesApiKey(): Promise<string> {
  const placesModule = NativeModules.PlacesModule as
    | PlacesKeyNativeModule
    | undefined;
  const key =
    process.env.EXPO_PUBLIC_ROUTES_API_KEY ||
    (await placesModule?.getApiKey?.());
  if (!key) {
    throw new Error('Cheia Google Maps lipsește.');
  }
  return key;
}
