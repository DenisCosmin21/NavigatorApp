// V4: in-app navigation state. Started by „Start”; every GPS fix moves me along the route,
// a new route is asked for when I leave it, and it ends by itself on arrival.
import {useCallback, useRef, useState} from 'react';

import type {CoordinatesDto, RouteDataDto} from '../../dtos';
import {setNavigationScreenAwake} from '../../services/navigationService';
import {
  navStep,
  OFF_ROUTE_M,
  prepareRoute,
  type NavInfo,
  type NavRoute,
} from './navMath';

/** This many fixes in a row off the route before asking for a new one (GPS can jump once). */
const OFF_FIXES = 3;
const REROUTE_EVERY_MS = 15000;

export function useNavigation({
  reroute,
  onArrive,
}: {
  /** A new route from here to the same destination. */
  reroute: (from: CoordinatesDto) => Promise<RouteDataDto>;
  onArrive: () => void;
}) {
  const [active, setActive] = useState(false);
  const [info, setInfo] = useState<NavInfo | null>(null);
  const [rerouting, setRerouting] = useState(false);
  const navRef = useRef<NavRoute | null>(null);
  const hintRef = useRef(0);
  const offRef = useRef(0);
  const lastRerouteRef = useRef(0);
  const busyRef = useRef(false);
  const callbacks = useRef({reroute, onArrive});
  callbacks.current = {reroute, onArrive};

  const stop = useCallback(() => {
    navRef.current = null;
    setActive(false);
    setInfo(null);
    setRerouting(false);
    setNavigationScreenAwake(false);
  }, []);

  const load = (route: RouteDataDto, here: CoordinatesDto | null) => {
    const nav = prepareRoute(route);
    if (!nav) {
      return false;
    }
    navRef.current = nav;
    hintRef.current = 0;
    offRef.current = 0;
    if (here) {
      const first = navStep(nav, here);
      hintRef.current = first.index;
      setInfo(first);
    }
    return true;
  };

  const start = useCallback(
    (route: RouteDataDto, here: CoordinatesDto | null) => {
      if (!load(route, here)) {
        return false;
      }
      setActive(true);
      setNavigationScreenAwake(true);
      return true;
    },
    [],
  );

  /** Call on every GPS fix; returns the new state (or null when not navigating). */
  const update = useCallback(
    (here: CoordinatesDto): NavInfo | null => {
      const nav = navRef.current;
      if (!nav) {
        return null;
      }
      const next = navStep(nav, here, hintRef.current);
      hintRef.current = next.index;
      setInfo(next);
      if (next.arrived) {
        stop();
        callbacks.current.onArrive();
        return next;
      }
      offRef.current = next.off > OFF_ROUTE_M ? offRef.current + 1 : 0;
      const now = Date.now();
      if (
        offRef.current >= OFF_FIXES &&
        !busyRef.current &&
        now - lastRerouteRef.current > REROUTE_EVERY_MS
      ) {
        busyRef.current = true;
        lastRerouteRef.current = now;
        setRerouting(true);
        callbacks.current
          .reroute(here)
          .then(route => {
            if (navRef.current) {
              load(route, here);
            }
          })
          .catch(() => {})
          .finally(() => {
            busyRef.current = false;
            setRerouting(false);
          });
      }
      return next;
    },
    [stop],
  );

  return {active, info, rerouting, start, stop, update, route: navRef};
}
