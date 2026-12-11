// V2/V3: share my location with friends and watch friends who are sharing theirs.
// On Android the sharing runs in a native foreground service (LiveShareService), so it
// keeps going in the background and with the app closed, and can carry an ETA
// ("Sunt pe drum"). Elsewhere it falls back to foreground-only writes from JS.
import {useCallback, useEffect, useRef, useState} from 'react';
import {NativeModules} from 'react-native';

import {auth} from '../../services/firebase';
import type {RouteData} from '../../services/directionsService';
import {
  getPerson,
  shareLocation,
  stopSharing,
  watchFriendLocations,
  watchFriends,
  watchRequestCount,
  type FriendLocation,
  type Person,
} from '../../services/social';

type Coordinates = {latitude: number; longitude: number};
type Target = Coordinates & {name: string};

const native = NativeModules.LiveShare as
  | {
      start(config: string): Promise<number>;
      stop(): Promise<boolean>;
      status(): Promise<string>;
    }
  | undefined;

const WRITE_INTERVAL_MS = 10_000;
/** "Until I arrive" stops once I'm this close to the destination. */
const ARRIVAL_RADIUS_M = 80;
const DB_URL = 'https://navigatorapp-eu-7c42-ff547-default-rtdb.europe-west1.firebasedatabase.app';
const TOKEN_URL = 'https://securetoken.googleapis.com/v1/token';
const USE_EMULATOR = __DEV__ && process.env.EXPO_PUBLIC_USE_EMULATOR === '1';

export function distanceMeters(a: Coordinates, b: Coordinates) {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/** Everything the native service needs to write live/<uid> on its own. */
async function nativeConfig(
  uid: string,
  until: number,
  target?: Target,
  route?: number[][] | null,
  routeData?: RouteData | null,
) {
  const user = auth.currentUser;
  if (!user || user.uid !== uid) throw new Error('Conectează-te din nou.');
  return JSON.stringify({
    uid,
    until,
    idToken: await user.getIdToken(),
    refreshToken: user.refreshToken,
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? 'emulator',
    dbUrl: USE_EMULATOR ? 'http://localhost:9000' : DB_URL,
    dbQuery: USE_EMULATOR ? 'ns=navigatorapp-eu-7c42-ff547-default-rtdb' : '',
    tokenUrl: USE_EMULATOR ? 'http://localhost:9099/securetoken.googleapis.com/v1/token' : TOKEN_URL,
    ...(target ? {dest: target} : {}),
    ...(target && route && routeData
      ? {route, routeMeters: routeData.distanceMeters, routeSeconds: routeData.durationSeconds}
      : {}),
  });
}

export function useLiveSharing(uid: string | undefined, location: Coordinates | null) {
  const [hasUsername, setHasUsername] = useState(false);
  const [friends, setFriends] = useState<Person[]>([]);
  const [friendLocations, setFriendLocations] = useState<FriendLocation[]>([]);
  const [requestCount, setRequestCount] = useState(0);
  const [until, setUntil] = useState<number | null>(null);
  const [arriveAt, setArriveAt] = useState<Target | null>(null);
  const [eta, setEta] = useState<number | null>(null);
  const lastWriteRef = useRef(0);

  useEffect(() => {
    if (!uid) return;
    let active = true;
    getPerson(uid)
      .then(person => {
        if (active) setHasUsername(person !== null);
      })
      .catch(() => {});
    const stop = watchFriends(uid, list => {
      if (active) setFriends(list);
    });
    const stopCount = watchRequestCount(uid, count => {
      if (active) setRequestCount(count);
    });
    return () => {
      active = false;
      stop();
      stopCount();
    };
  }, [uid]);

  useEffect(() => {
    if (!friends.length) {
      setFriendLocations([]);
      return;
    }
    return watchFriendLocations(friends, setFriendLocations);
  }, [friends]);

  // Native: mirror the service's state (it may have been started before the app
  // was reopened, or stopped on its own on arrival / from the notification).
  useEffect(() => {
    if (!native || !uid) return;
    let active = true;
    const sync = async () => {
      try {
        const s = JSON.parse(await native.status());
        if (!active) return;
        if (s.running && s.uid === uid) {
          setUntil(s.until);
          setArriveAt(s.dest ?? null);
          setEta(s.eta ?? null);
        } else {
          setUntil(null);
          setArriveAt(null);
          setEta(null);
        }
      } catch {}
    };
    sync();
    const timer = setInterval(sync, 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [uid]);

  const stop = useCallback(() => {
    setUntil(null);
    setArriveAt(null);
    setEta(null);
    lastWriteRef.current = 0;
    if (native) native.stop().catch(() => {});
    if (uid) stopSharing(uid).catch(() => {});
  }, [uid]);

  /** Share for durationMs; with a target, also stop on arrival there (and publish an ETA). */
  const start = useCallback(
    async (
      durationMs: number,
      target?: Target,
      route?: number[][] | null,
      routeData?: RouteData | null,
    ) => {
      const end = Date.now() + durationMs;
      if (native && uid) {
        await native.start(await nativeConfig(uid, end, target, route, routeData));
      }
      setUntil(end);
      setArriveAt(target ?? null);
      setEta(null);
      lastWriteRef.current = 0;
    },
    [uid],
  );

  // JS fallback (no native service): publish my position (throttled) while the app is open.
  useEffect(() => {
    if (native || !uid || until === null || !location) return;
    // "Until I arrive": stop at the destination instead of publishing again.
    // (Checked here, in the same effect, so a last write can't land after the stop.)
    if (arriveAt && distanceMeters(location, arriveAt) <= ARRIVAL_RADIUS_M) {
      stop();
      return;
    }
    const now = Date.now();
    if (now - lastWriteRef.current < WRITE_INTERVAL_MS) return;
    lastWriteRef.current = now;
    shareLocation(uid, location.latitude, location.longitude, until, arriveAt?.name).catch(
      () => {},
    );
  }, [uid, until, location, arriveAt, stop]);

  // JS fallback: auto-stop when the time is over (the native service does this itself).
  useEffect(() => {
    if (native || until === null) return;
    const timer = setTimeout(stop, Math.max(0, until - Date.now()));
    return () => clearTimeout(timer);
  }, [until, stop]);

  // JS fallback: leaving the map (sign-out, app closed) stops sharing.
  // Native: closing the app keeps sharing; only signing out stops it.
  useEffect(() => {
    return () => {
      if (uid && !native) stopSharing(uid).catch(() => {});
    };
  }, [uid]);
  useEffect(() => {
    if (!native) return;
    return auth.onAuthStateChanged(user => {
      if (!user) native.stop().catch(() => {});
    });
  }, []);

  return {
    canShare: !!uid && hasUsername,
    sharing: until !== null,
    background: !!native,
    until,
    arriveAt,
    eta,
    start,
    stop,
    friendLocations,
    requestCount: uid ? requestCount : 0,
  };
}
