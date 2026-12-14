// V3 zone alerts: my places, kept on this phone only.
import {useCallback, useEffect, useState} from 'react';

import type {ZoneDto} from '../../dtos';
import {addZone, loadZones, removeZone} from '../../services/zonesService';

export function useZones() {
  const [zones, setZones] = useState<ZoneDto[]>([]);

  useEffect(() => {
    let active = true;
    loadZones().then(loaded => {
      if (active) {
        setZones(loaded);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  /** Returns an error message, or null when the place was saved. */
  const add = useCallback(
    async (
      name: string,
      latitude: number,
      longitude: number,
      radius: number,
    ) => {
      const result = await addZone(zones, name, latitude, longitude, radius);
      if (!result.error) {
        setZones(result.zones);
      }
      return result.error;
    },
    [zones],
  );

  const remove = useCallback(
    async (id: string) => {
      const updated = await removeZone(zones, id);
      setZones(updated);
    },
    [zones],
  );

  return {zones, add, remove};
}
