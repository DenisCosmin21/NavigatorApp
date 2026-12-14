// V3: where each friend I see has been since I opened the map (kept in memory only).
import {useEffect, useState} from 'react';

import {extendTrail, type Point} from './pathMath';

type Seen = {key: string; latitude: number; longitude: number};

export function useFriendTrails(seen: Seen[]) {
  const [trails, setTrails] = useState<Record<string, Point[]>>({});
  const signature = seen.map(s => `${s.key}:${s.latitude.toFixed(5)},${s.longitude.toFixed(5)}`).join('|');

  useEffect(() => {
    setTrails(old => {
      const next: Record<string, Point[]> = {};
      let changed = Object.keys(old).length !== seen.length;
      for (const s of seen) {
        const before = old[s.key] ?? [];
        const after = extendTrail(before, s);
        next[s.key] = after;
        if (after !== before) changed = true;
      }
      // Friends who stopped sharing are dropped.
      return changed ? next : old;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return trails;
}
