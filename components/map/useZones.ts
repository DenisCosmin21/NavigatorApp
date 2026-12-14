// V3 zone alerts: my places, kept on this phone only.
import AsyncStorage from '@react-native-async-storage/async-storage';
import {useCallback, useEffect, useState} from 'react';

import {makeZone, type Zone} from './zoneMath';

const KEY = '@navigator_zones_v1';
const MAX_ZONES = 10;

function valid(list: unknown): Zone[] {
  if (!Array.isArray(list)) return [];
  return list
    .map(z => makeZone(z?.name ?? '', Number(z?.latitude), Number(z?.longitude), Number(z?.radius), String(z?.id ?? '')))
    .filter((z): z is Zone => z !== null && z.id !== '');
}

export function useZones() {
  const [zones, setZones] = useState<Zone[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then(raw => setZones(valid(raw ? JSON.parse(raw) : [])))
      .catch(() => setZones([]));
  }, []);

  const persist = useCallback(async (next: Zone[]) => {
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
    setZones(next);
  }, []);

  /** Returns an error message, or null when the place was saved. */
  const add = useCallback(
    async (name: string, latitude: number, longitude: number, radius: number) => {
      const zone = makeZone(name, latitude, longitude, radius);
      if (!zone) return 'Scrie un nume pentru loc.';
      if (zones.length >= MAX_ZONES) return `Poți avea cel mult ${MAX_ZONES} locuri.`;
      if (zones.some(z => z.name.toLowerCase() === zone.name.toLowerCase())) return 'Ai deja un loc cu acest nume.';
      await persist([...zones, zone]);
      return null;
    },
    [zones, persist],
  );

  const remove = useCallback((id: string) => persist(zones.filter(z => z.id !== id)), [zones, persist]);

  return {zones, add, remove};
}
