// Small on/off settings kept on this device (the "Funcții" switches).
import AsyncStorage from '@react-native-async-storage/async-storage';
import {useCallback, useEffect, useState} from 'react';

export const PREF = {
  /** Parking panel: "paid until" with a reminder before it expires. */
  parkingTimer: '@navigator_pref_parking_timer',
  /** Tell friends when I reach a destination I was sharing my way to. */
  arrivalNotify: '@navigator_pref_arrival_notify',
  /** While sharing: tell who sees me when I reach or leave one of my places. */
  zoneAlerts: '@navigator_pref_zone_alerts',
} as const;

const DEFAULTS: Record<string, boolean> = {
  [PREF.parkingTimer]: true,
  [PREF.arrivalNotify]: false,
  [PREF.zoneAlerts]: true,
};

export async function readPref(key: string) {
  const raw = await AsyncStorage.getItem(key).catch(() => null);
  return raw === null ? DEFAULTS[key] ?? false : raw === 'yes';
}

export function usePref(key: string) {
  const [value, setValue] = useState(DEFAULTS[key] ?? false);
  useEffect(() => {
    let active = true;
    readPref(key).then(v => active && setValue(v));
    return () => {
      active = false;
    };
  }, [key]);
  const change = useCallback(
    (next: boolean) => {
      setValue(next);
      AsyncStorage.setItem(key, next ? 'yes' : 'no').catch(() => {});
    },
    [key],
  );
  return [value, change] as const;
}
