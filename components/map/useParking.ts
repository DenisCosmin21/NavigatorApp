// V3: remember where the car is parked (on this device only) and find the way back.
import {useCallback, useEffect, useRef, useState} from 'react';

import type {ParkingSpotDto} from '../../dtos';
import {
  clearParkingSpot,
  clock,
  duration,
  loadParkingSpot,
  parkedAgo,
  REMIND_BEFORE_MS,
  saveParkingSpot,
  updateParkingPaidUntil,
} from '../../services/parkingService';

export {clock, duration, parkedAgo, REMIND_BEFORE_MS};
export type ParkingSpot = ParkingSpotDto;

export function useParking() {
  const [spot, setSpot] = useState<ParkingSpotDto | null>(null);
  const spotRef = useRef<ParkingSpotDto | null>(null);
  spotRef.current = spot;

  useEffect(() => {
    let active = true;
    loadParkingSpot().then(loaded => {
      if (active) {
        setSpot(loaded);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const save = useCallback(async (latitude: number, longitude: number) => {
    const next = await saveParkingSpot(latitude, longitude);
    setSpot(next);
  }, []);

  const clear = useCallback(async () => {
    await clearParkingSpot();
    setSpot(null);
  }, []);

  /** Sets (or clears, with null) the paid-until time and the reminder that goes with it. */
  const setPaidUntil = useCallback(async (paidUntil: number | null) => {
    const current = spotRef.current;
    if (!current) {
      return;
    }
    const next = await updateParkingPaidUntil(current, paidUntil);
    setSpot(next);
  }, []);

  return {spot, save, clear, setPaidUntil};
}
