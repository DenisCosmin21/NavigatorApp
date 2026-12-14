// V3 trip statistics, kept on this device only: driven km/time per day (from GPS while the app
// is open) and a log of the trips started from the app.
import AsyncStorage from '@react-native-async-storage/async-storage';
import {useCallback, useEffect, useRef, useState} from 'react';

import {addDriving, computeStats, trimLog, type DayLog, type Trip} from './tripMath';
import {distanceMeters} from './useLiveSharing';

const KEY = '@navigator_trip_stats_v1';
const MAX_TRIPS = 500;
/** Slower than this isn't driving (walking, standing with GPS drift). */
const DRIVING_KMH = 15;
const SAVE_EVERY_MS = 30_000;

type Stored = {log: DayLog; trips: Trip[]; parkings: number};
const EMPTY: Stored = {log: {}, trips: [], parkings: 0};

export function useTripStats(location: {latitude: number; longitude: number} | null, speedKmh: number) {
  const [data, setData] = useState<Stored>(EMPTY);
  const dataRef = useRef<Stored>(EMPTY);
  const loaded = useRef(false);
  const last = useRef<{latitude: number; longitude: number; at: number} | null>(null);
  const lastSave = useRef(0);

  const commit = useCallback((next: Stored, save: boolean) => {
    dataRef.current = next;
    setData(next);
    if (save || Date.now() - lastSave.current > SAVE_EVERY_MS) {
      lastSave.current = Date.now();
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
    }
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then(raw => {
        const parsed = raw ? (JSON.parse(raw) as Partial<Stored>) : null;
        const stored: Stored = {
          log: parsed?.log ?? {},
          trips: Array.isArray(parsed?.trips) ? parsed.trips : [],
          parkings: parsed?.parkings ?? 0,
        };
        // Anything counted before the file was read is merged on top.
        dataRef.current = stored;
        setData(stored);
      })
      .catch(() => {})
      .finally(() => {
        loaded.current = true;
      });
  }, []);

  // Distance and time between consecutive fixes, only while moving like a vehicle.
  useEffect(() => {
    if (!location || !loaded.current) return;
    const now = Date.now();
    const before = last.current;
    last.current = {...location, at: now};
    if (!before || speedKmh < DRIVING_KMH) return;
    const meters = distanceMeters(before, location);
    const log = addDriving(dataRef.current.log, now, meters, (now - before.at) / 1000);
    if (log !== dataRef.current.log) commit({...dataRef.current, log: trimLog(log, now)}, false);
  }, [location, speedKmh, commit]);

  const recordTrip = useCallback(
    (dest: string, km: number, minutes: number) => {
      const trips = [...dataRef.current.trips, {at: Date.now(), dest, km, minutes}].slice(-MAX_TRIPS);
      commit({...dataRef.current, trips}, true);
    },
    [commit],
  );

  const recordParking = useCallback(() => {
    commit({...dataRef.current, parkings: dataRef.current.parkings + 1}, true);
  }, [commit]);

  const reset = useCallback(() => {
    commit(EMPTY, true);
  }, [commit]);

  return {
    stats: computeStats(data.log, data.trips, Date.now()),
    parkings: data.parkings,
    recordTrip,
    recordParking,
    reset,
  };
}
