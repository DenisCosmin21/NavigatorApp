// V3: remember where the car is parked (on this device only) and find the way back.
import AsyncStorage from '@react-native-async-storage/async-storage';
import {NativeModules, PermissionsAndroid, Platform} from 'react-native';
import {useCallback, useEffect, useState} from 'react';

import {clock, REMIND_BEFORE_MS} from './parkingTime';

export {clock, duration, REMIND_BEFORE_MS} from './parkingTime';

/** paidUntil: epoch ms when the parking ticket runs out (optional). */
export type ParkingSpot = {latitude: number; longitude: number; savedAt: number; paidUntil?: number};


const reminder = NativeModules.ParkingReminder as
  | {schedule(at: number, text: string): Promise<boolean>; cancel(): Promise<boolean>}
  | undefined;

const KEY = '@navigator_parking';

function isSpot(value: unknown): value is ParkingSpot {
  const v = value as ParkingSpot | null;
  return (
    !!v &&
    typeof v.latitude === 'number' &&
    typeof v.longitude === 'number' &&
    typeof v.savedAt === 'number' &&
    (v.paidUntil === undefined || typeof v.paidUntil === 'number')
  );
}

export function useParking() {
  const [spot, setSpot] = useState<ParkingSpot | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then(raw => {
        const parsed = raw ? JSON.parse(raw) : null;
        setSpot(isSpot(parsed) ? parsed : null);
      })
      .catch(() => setSpot(null));
  }, []);

  const save = useCallback(async (latitude: number, longitude: number) => {
    const next = {latitude, longitude, savedAt: Date.now()};
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
    await reminder?.cancel().catch(() => {});
    setSpot(next);
  }, []);

  const clear = useCallback(async () => {
    await AsyncStorage.removeItem(KEY);
    await reminder?.cancel().catch(() => {});
    setSpot(null);
  }, []);

  /** Sets (or clears, with null) the paid-until time and the reminder that goes with it. */
  const setPaidUntil = useCallback(
    async (paidUntil: number | null) => {
      if (!spot) return;
      const next: ParkingSpot = {latitude: spot.latitude, longitude: spot.longitude, savedAt: spot.savedAt};
      if (paidUntil !== null) next.paidUntil = paidUntil;
      await AsyncStorage.setItem(KEY, JSON.stringify(next));
      setSpot(next);
      await reminder?.cancel().catch(() => {});
      if (paidUntil === null) return;
      if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
        await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS).catch(() => {});
      }
      const at = Math.max(Date.now() + 5000, paidUntil - REMIND_BEFORE_MS);
      await reminder
        ?.schedule(at, `Plătit până la ${clock(paidUntil)}. Prelungește sau mută mașina.`)
        .catch(() => {});
    },
    [spot],
  );

  return {spot, save, clear, setPaidUntil};
}

/** "chiar acum", "acum 5 min", "acum 2 h" or "12.3 18:40" label for when the car was parked. */
export function parkedAgo(savedAt: number, now = Date.now()) {
  const minutes = Math.max(0, Math.round((now - savedAt) / 60000));
  if (minutes < 1) return 'chiar acum';
  if (minutes < 60) return `acum ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `acum ${hours} h`;
  const d = new Date(savedAt);
  return `${d.getDate()}.${d.getMonth() + 1} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}
