import {useCallback, useEffect, useState} from 'react';

import type {PreferenceKeyDto} from '../../dtos';
import {
  getPreferenceDefault,
  readPreference,
  writePreference,
} from '../../services/preferencesService';

export function usePreference(key: PreferenceKeyDto) {
  const [value, setValue] = useState(() => getPreferenceDefault(key));

  useEffect(() => {
    let active = true;
    readPreference(key).then(next => {
      if (active) {
        setValue(next);
      }
    });
    return () => {
      active = false;
    };
  }, [key]);

  const change = useCallback(
    (next: boolean) => {
      setValue(next);
      writePreference(key, next).catch(() => {});
    },
    [key],
  );

  return [value, change] as const;
}
