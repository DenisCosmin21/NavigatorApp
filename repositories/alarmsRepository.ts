import {NativeModules, PermissionsAndroid, Platform} from 'react-native';

import type {ArrivalAlarmArmPayloadDto, ArrivalAlarmDto} from '../dtos';

type ArrivalNativeModule = {
  status(): Promise<string>;
  save(json: string): Promise<boolean>;
  arm(json: string): Promise<boolean>;
  cancel(): Promise<boolean>;
};

function getArrivalNativeModule(): ArrivalNativeModule | undefined {
  return NativeModules.Arrival as ArrivalNativeModule | undefined;
}

export function isArrivalNativeAvailable(): boolean {
  return !!getArrivalNativeModule();
}

export async function fetchRawArrivalStatus(): Promise<string | null> {
  const mod = getArrivalNativeModule();
  if (!mod) {
    return null;
  }
  return mod.status();
}

export async function saveArrivalAlarmRecords(
  alarms: ArrivalAlarmDto[],
): Promise<void> {
  const mod = getArrivalNativeModule();
  if (!mod) {
    throw new Error('Modulul nativ de alarme nu este disponibil.');
  }
  await mod.save(JSON.stringify(alarms));
}

export async function armNativeArrivalAlarm(
  payload: ArrivalAlarmArmPayloadDto,
): Promise<void> {
  const mod = getArrivalNativeModule();
  if (!mod) {
    throw new Error('Modulul nativ de alarme nu este disponibil.');
  }
  await mod.arm(JSON.stringify(payload));
}

export async function cancelNativeArrivalAlarm(): Promise<void> {
  const mod = getArrivalNativeModule();
  if (!mod) {
    return;
  }
  await mod.cancel();
}

export async function requestArrivalPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }
  const perms = PermissionsAndroid.PERMISSIONS;
  const requested = [
    perms.ACCESS_FINE_LOCATION,
    perms.ACCESS_COARSE_LOCATION,
    ...(Number(Platform.Version) >= 33 ? [perms.POST_NOTIFICATIONS] : []),
  ];
  const granted = await PermissionsAndroid.requestMultiple(requested);
  const fineOk = granted[perms.ACCESS_FINE_LOCATION] === 'granted';
  const notifyOk =
    Number(Platform.Version) < 33 ||
    granted[perms.POST_NOTIFICATIONS] === 'granted';
  return fineOk && notifyOk;
}
