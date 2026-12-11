// V3: remember where the car is parked (on this device only) and find the way back.
import AsyncStorage from '@react-native-async-storage/async-storage';
import {useCallback, useEffect, useState} from 'react';

export type ParkingSpot = {latitude: number; longitude: number; savedAt: number};

const KEY = '@navigator_parking';

function isSpot(value: unknown): value is ParkingSpot {
  const v = value as ParkingSpot | null;
  return (
    !!v &&
    typeof v.latitude === 'number' &&
    typeof v.longitude === 'number' &&
    typeof v.savedAt === 'number'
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
    setSpot(next);
  }, []);

  const clear = useCallback(async () => {
    await AsyncStorage.removeItem(KEY);
    setSpot(null);
  }, []);

  return {spot, save, clear};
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
