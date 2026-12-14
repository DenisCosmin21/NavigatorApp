// V2/V3: share my location with friends or a group, and watch who shares with me.
// On Android the sharing runs in a native foreground service (LiveShareService), so it
// keeps going in the background and with the app closed, and can carry an ETA
// ("Sunt pe drum") or an SOS flag. Elsewhere it falls back to foreground-only JS writes.
import {useCallback, useEffect, useRef, useState} from 'react';
import {NativeModules} from 'react-native';

import {auth} from '../../services/firebase';
import type {RouteData} from '../../services/directionsService';
import {notifyServer} from '../../services/push';
import {PREF, readPref} from '../../services/prefs';
import {zoneStep, type Zone, type ZoneStates} from './zoneMath';
import {aheadPath} from './pathMath';
import {watchGroupLocations, watchGroups, type Group, type GroupLocation} from '../../services/groups';
import {
  clearPosition,
  getPerson,
  positionPath,
  sharePosition,
  watchFriendLocations,
  watchFriends,
  watchRequestCount,
  type FriendLocation,
  type Person,
} from '../../services/social';

type Coordinates = {latitude: number; longitude: number};
type Target = Coordinates & {name: string};
/** Who sees me: all my friends, or one group. */
export type Audience = {kind: 'friends'} | {kind: 'group'; groupId: string; groupName: string};
export type ShareOptions = {
  audience?: Audience;
  /** "Sunt pe drum": stop on arrival there and publish an ETA. */
  target?: Target;
  route?: number[][] | null;
  routeData?: RouteData | null;
  sos?: boolean;
};

const native = NativeModules.LiveShare as
  | {
      start(config: string): Promise<number>;
      setZones?(zones: string, enabled: boolean): Promise<boolean>;
      newToken(): Promise<string>;
      addPath(path: string, extras: string): Promise<boolean>;
      stop(): Promise<boolean>;
      status(): Promise<string>;
    }
  | undefined;

const WRITE_INTERVAL_MS = 10_000;
/** "Until I arrive" stops once I'm this close to the destination. */
const ARRIVAL_RADIUS_M = 80;
/** A share that ends within this distance of its destination counts as "arrived". */
const ARRIVED_NOTIFY_RADIUS_M = 200;
const DB_URL = 'https://navigatorapp-eu-7c42-ff547-default-rtdb.europe-west1.firebasedatabase.app';
const TOKEN_URL = 'https://securetoken.googleapis.com/v1/token';
const USE_EMULATOR = __DEV__ && process.env.EXPO_PUBLIC_USE_EMULATOR === '1';
const FRIENDS: Audience = {kind: 'friends'};
/** Public page that shows a tracking link (Firebase Hosting). */
export const LINK_BASE = 'https://navigatorapp-eu-7c42-ff547.web.app/l/';

function randomToken() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < 32; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export function distanceMeters(a: Coordinates, b: Coordinates) {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

const pathFor = (uid: string, audience: Audience) =>
  positionPath(uid, audience.kind === 'group' ? audience.groupId : undefined);

function titleFor(audience: Audience, sos?: boolean) {
  if (sos) return 'SOS activ · prietenii îți văd locația';
  return audience.kind === 'group'
    ? `Grupul „${audience.groupName}” îți vede locația`
    : 'Prietenii îți văd locația';
}

/** Everything the native service needs to write my position on its own. */
async function nativeConfig(uid: string, until: number, options: ShareOptions, zones: ZoneSetup) {
  const user = auth.currentUser;
  if (!user || user.uid !== uid) throw new Error('Conectează-te din nou.');
  const audience = options.audience ?? FRIENDS;
  const {target, route, routeData, sos} = options;
  return JSON.stringify({
    uid,
    until,
    paths: [pathFor(uid, audience)],
    title: titleFor(audience, sos),
    sos: !!sos,
    meta: {audience},
    idToken: await user.getIdToken(),
    refreshToken: user.refreshToken,
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? 'emulator',
    dbUrl: USE_EMULATOR ? 'http://localhost:9000' : DB_URL,
    dbQuery: USE_EMULATOR ? 'ns=navigatorapp-eu-7c42-ff547-default-rtdb' : '',
    tokenUrl: USE_EMULATOR ? 'http://localhost:9099/securetoken.googleapis.com/v1/token' : TOKEN_URL,
    // The service reports "Am ajuns" and zone crossings itself, also with the app closed.
    notifyUrl: process.env.EXPO_PUBLIC_NOTIFY_URL ?? '',
    arrivalNotify: await readPref(PREF.arrivalNotify),
    zones: zones.zones,
    zoneAlerts: zones.enabled,
    ...(target ? {dest: target} : {}),
    ...(target && route && routeData
      ? {route, routeMeters: routeData.distanceMeters, routeSeconds: routeData.durationSeconds}
      : {}),
  });
}

/** My places and the zone-alert switch (Funcții). */
export type ZoneSetup = {zones: Zone[]; enabled: boolean};
const NO_ZONES: ZoneSetup = {zones: [], enabled: false};

export function useLiveSharing(
  uid: string | undefined,
  location: Coordinates | null,
  zoneSetup: ZoneSetup = NO_ZONES,
) {
  const [hasUsername, setHasUsername] = useState(false);
  const [friends, setFriends] = useState<Person[]>([]);
  const [friendLocations, setFriendLocations] = useState<FriendLocation[]>([]);
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [groupLocations, setGroupLocations] = useState<GroupLocation[]>([]);
  const [requestCount, setRequestCount] = useState(0);
  const [until, setUntil] = useState<number | null>(null);
  const [arriveAt, setArriveAt] = useState<Target | null>(null);
  const [eta, setEta] = useState<number | null>(null);
  const [audience, setAudience] = useState<Audience>(FRIENDS);
  const [sos, setSos] = useState(false);
  /** shared/<uid>/<token> while a public tracking link is active. */
  const [linkPath, setLinkPath] = useState<string | null>(null);
  const [linkName, setLinkName] = useState('');
  const lastWriteRef = useRef(0);
  const locationRef = useRef(location);
  locationRef.current = location;
  const targetRef = useRef<Target | null>(null);
  const zonesRef = useRef(zoneSetup);
  zonesRef.current = zoneSetup;
  const zoneStatesRef = useRef<ZoneStates>({});
  /** The planned route of the current "Sunt pe drum" (JS fallback publishes what is ahead). */
  const routeRef = useRef<number[][] | null>(null);
  /** What the native service was last given, so a fresh start isn't reloaded for nothing. */
  const zonesSentRef = useRef('');

  // "Am ajuns": when a share towards a destination ends close to it (the native service or
  // the arrival check stopped it), tell my friends, if I turned that on in Funcții.
  useEffect(() => {
    const previous = targetRef.current;
    targetRef.current = arriveAt;
    // With the native service, it sends this itself (also when the app is closed).
    if (native || !previous || arriveAt) return;
    const here = locationRef.current;
    if (!here || distanceMeters(here, previous) > ARRIVED_NOTIFY_RADIUS_M) return;
    readPref(PREF.arrivalNotify).then(on => {
      if (on) notifyServer({type: 'arrived', dest: previous.name});
    });
  }, [arriveAt]);

  useEffect(() => {
    if (!uid) return;
    let active = true;
    getPerson(uid)
      .then(person => {
        if (active) setHasUsername(person !== null);
      })
      .catch(() => {});
    const stopFriends = watchFriends(uid, list => {
      if (active) setFriends(list);
    });
    const stopCount = watchRequestCount(uid, count => {
      if (active) setRequestCount(count);
    });
    const stopGroups = watchGroups(uid, list => {
      if (active) setGroups(list);
    });
    return () => {
      active = false;
      stopFriends();
      stopCount();
      stopGroups();
    };
  }, [uid]);

  useEffect(() => {
    if (!friends.length) {
      setFriendLocations([]);
      return;
    }
    return watchFriendLocations(friends, setFriendLocations);
  }, [friends]);

  useEffect(() => {
    if (!uid || !groups?.length) {
      setGroupLocations([]);
      return;
    }
    return watchGroupLocations(uid, groups, setGroupLocations);
  }, [uid, groups]);

  const reset = useCallback(() => {
    setUntil(null);
    setArriveAt(null);
    setEta(null);
    setAudience(FRIENDS);
    setSos(false);
    setLinkPath(null);
    lastWriteRef.current = 0;
  }, []);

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
          setAudience(s.meta?.audience ?? FRIENDS);
          setSos(!!s.sos);
          setLinkPath((s.paths ?? []).find((p: string) => p.startsWith('shared/')) ?? null);
        } else {
          reset();
        }
      } catch {}
    };
    sync();
    const timer = setInterval(sync, 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [uid, reset]);

  const stop = useCallback(() => {
    const paths = uid ? [pathFor(uid, audience), linkPath] : [];
    reset();
    if (native) native.stop().catch(() => {});
    for (const path of paths) if (path) clearPosition(path).catch(() => {});
  }, [uid, audience, linkPath, reset]);

  /** While sharing: also publish to a public link anyone can open; returns its URL. */
  const addLink = useCallback(
    async (name: string) => {
      if (!uid || until === null) throw new Error('Pornește întâi partajarea.');
      let path = linkPath;
      if (!path) {
        const token = native ? await native.newToken() : randomToken();
        path = `shared/${uid}/${token}`;
        if (native) await native.addPath(path, JSON.stringify({name: name.slice(0, 120)}));
        setLinkName(name.slice(0, 120));
        setLinkPath(path);
        lastWriteRef.current = 0;
      }
      return LINK_BASE + path.slice('shared/'.length);
    },
    [uid, until, linkPath],
  );

  /** Share for durationMs with friends (default) or a group. */
  const start = useCallback(
    async (durationMs: number, options: ShareOptions = {}) => {
      const end = Date.now() + durationMs;
      const next = options.audience ?? FRIENDS;
      // Switching audience: the old position must not stay visible to the old one.
      if (uid && until !== null && pathFor(uid, audience) !== pathFor(uid, next)) {
        clearPosition(pathFor(uid, audience)).catch(() => {});
      }
      if (native && uid) {
        await native.start(await nativeConfig(uid, end, options, zonesRef.current));
        zonesSentRef.current = JSON.stringify(zonesRef.current);
      }
      setUntil(end);
      setArriveAt(options.target ?? null);
      routeRef.current = options.target ? options.route ?? null : null;
      setEta(null);
      setAudience(next);
      setSos(!!options.sos);
      // A new share starts without the old public link (the native service dropped it).
      if (linkPath) clearPosition(linkPath).catch(() => {});
      setLinkPath(null);
      lastWriteRef.current = 0;
      zoneStatesRef.current = {};
      // Friends (or the group) get a notification; the server waits for the first position.
      if (uid) notifyServer(next.kind === 'group' ? {type: 'group', gid: next.groupId} : {type: 'live', sos: !!options.sos});
    },
    [uid, until, audience, linkPath],
  );

  // Places or the switch changed while sharing: the native service picks them up at once.
  const zonesKey = JSON.stringify(zoneSetup);
  useEffect(() => {
    if (!native?.setZones || until === null || zonesSentRef.current === zonesKey) return;
    zonesSentRef.current = zonesKey;
    const setup = JSON.parse(zonesKey) as ZoneSetup;
    native.setZones(JSON.stringify(setup.zones), setup.enabled).catch(() => {});
  }, [zonesKey, until]);

  // JS fallback (no native service): publish my position (throttled) while the app is open.
  useEffect(() => {
    if (native || !uid || until === null || !location) return;
    // "Until I arrive": stop at the destination instead of publishing again.
    // (Checked here, in the same effect, so a last write can't land after the stop.)
    if (arriveAt && distanceMeters(location, arriveAt) <= ARRIVAL_RADIUS_M) {
      stop();
      return;
    }
    // Zone alerts (the native service does this itself).
    if (zonesRef.current.enabled && zonesRef.current.zones.length) {
      const step = zoneStep(zoneStatesRef.current, location, zonesRef.current.zones);
      zoneStatesRef.current = step.states;
      const gid = audience.kind === 'group' ? audience.groupId : undefined;
      for (const e of step.events) notifyServer({type: 'zone', name: e.zone.name, enter: e.enter, ...(gid ? {gid} : {})});
    }
    const now = Date.now();
    if (now - lastWriteRef.current < WRITE_INTERVAL_MS) return;
    lastWriteRef.current = now;
    sharePosition(pathFor(uid, audience), location.latitude, location.longitude, until, {
      dest: arriveAt?.name,
      sos,
      path: arriveAt ? aheadPath(routeRef.current, location) : null,
    }).catch(() => {});
    if (linkPath) {
      sharePosition(linkPath, location.latitude, location.longitude, until, {
        dest: arriveAt?.name,
        sos,
        name: linkName || 'Prieten',
      }).catch(() => {});
    }
  }, [uid, until, location, arriveAt, audience, sos, linkPath, linkName, stop]);

  // JS fallback: auto-stop when the time is over (the native service does this itself).
  useEffect(() => {
    if (native || until === null) return;
    const timer = setTimeout(stop, Math.max(0, until - Date.now()));
    return () => clearTimeout(timer);
  }, [until, stop]);

  // JS fallback: leaving the map (sign-out, app closed) stops sharing.
  // Native: closing the app keeps sharing; only signing out stops it.
  const pathRef = useRef<string | null>(null);
  pathRef.current = uid && until !== null ? pathFor(uid, audience) : null;
  useEffect(() => {
    return () => {
      if (!native && pathRef.current) clearPosition(pathRef.current).catch(() => {});
    };
  }, [uid]);
  useEffect(() => {
    if (!native) return;
    return auth.onAuthStateChanged(user => {
      if (!user) native.stop().catch(() => {});
    });
  }, []);

  // A group I'm sharing with disappeared (deleted, or I left): stop sharing with it.
  // (groups is null until the list has loaded.)
  useEffect(() => {
    if (groups && until !== null && audience.kind === 'group' && !groups.some(g => g.id === audience.groupId)) {
      stop();
    }
  }, [groups, until, audience, stop]);

  // Someone sharing both with all friends and in a group shows once (the friends marker wins).
  const shownGroupLocations = groupLocations.filter(
    g => !friendLocations.some(f => f.uid === g.uid),
  );

  return {
    canShare: !!uid && hasUsername,
    sharing: until !== null,
    background: !!native,
    until,
    arriveAt,
    eta,
    audience,
    sos,
    link: linkPath ? LINK_BASE + linkPath.slice('shared/'.length) : null,
    start,
    stop,
    addLink,
    friends,
    groups: groups ?? [],
    friendLocations,
    groupLocations: shownGroupLocations,
    requestCount: uid ? requestCount : 0,
  };
}
