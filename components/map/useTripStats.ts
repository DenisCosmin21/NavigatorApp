// V3 trip statistics, kept on this device only: driven km/time per day (from GPS while the app
// is open) and a log of the trips started from the app.
import {useCallback, useEffect, useRef, useState} from 'react';

import type {CoordinatesDto, TripStatsStoredDto} from '../../dtos';
import {distanceMeters} from '../../services/geoMath';
import {
  addDriving,
  computeStats,
  DRIVING_MIN_KMH,
  EMPTY_TRIP_STATS,
  loadTripStats,
  MAX_STORED_TRIPS,
  mergeLoadedTripStats,
  saveTripStats,
  STATS_SAVE_INTERVAL_MS,
  trimLog,
} from '../../services/tripStatsService';

export function useTripStats(
  location: CoordinatesDto | null,
  speedKmh: number,
) {
  const [data, setData] = useState<TripStatsStoredDto>(EMPTY_TRIP_STATS);
  const dataRef = useRef<TripStatsStoredDto>(EMPTY_TRIP_STATS);
  const loaded = useRef(false);
  const last = useRef<(CoordinatesDto & {at: number}) | null>(null);
  const lastSave = useRef(0);

  const commit = useCallback((next: TripStatsStoredDto, save: boolean) => {
    dataRef.current = next;
    setData(next);
    if (save || Date.now() - lastSave.current > STATS_SAVE_INTERVAL_MS) {
      lastSave.current = Date.now();
      saveTripStats(next);
    }
  }, []);

  useEffect(() => {
    let active = true;
    loadTripStats()
      .then(stored => {
        if (!active) {
          return;
        }
        // Merge any trips or parkings recorded before async storage finished loading.
        const merged = mergeLoadedTripStats(stored, dataRef.current);
        dataRef.current = merged;
        setData(merged);
      })
      .finally(() => {
        loaded.current = true;
      });
    return () => {
      active = false;
    };
  }, []);

  // Distance and time between consecutive fixes, only while moving like a vehicle.
  useEffect(() => {
    if (!location || !loaded.current) {
      return;
    }
    const now = Date.now();
    const before = last.current;
    last.current = {...location, at: now};
    if (!before || speedKmh < DRIVING_MIN_KMH) {
      return;
    }
    const meters = distanceMeters(before, location);
    const log = addDriving(
      dataRef.current.log,
      now,
      meters,
      (now - before.at) / 1000,
    );
    if (log !== dataRef.current.log) {
      commit({...dataRef.current, log: trimLog(log, now)}, false);
    }
  }, [location, speedKmh, commit]);

  const recordTrip = useCallback(
    (dest: string, km: number, minutes: number) => {
      const trips = [
        ...dataRef.current.trips,
        {at: Date.now(), dest, km, minutes},
      ].slice(-MAX_STORED_TRIPS);
      commit({...dataRef.current, trips}, true);
    },
    [commit],
  );

  const recordParking = useCallback(() => {
    commit({...dataRef.current, parkings: dataRef.current.parkings + 1}, true);
  }, [commit]);

  const reset = useCallback(() => {
    commit(EMPTY_TRIP_STATS, true);
  }, [commit]);

  return {
    stats: computeStats(data.log, data.trips, Date.now()),
    parkings: data.parkings,
    recordTrip,
    recordParking,
    reset,
  };
}
