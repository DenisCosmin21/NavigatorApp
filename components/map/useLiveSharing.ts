// V2/V3: share my location with friends or a group, and watch who shares with me.
// On Android the sharing runs in a native foreground service (LiveShareService), so it
// keeps going in the background and with the app closed, and can carry an ETA
// ("Sunt pe drum") or an SOS flag. Elsewhere it falls back to foreground-only JS writes.
import {useCallback, useEffect, useRef, useState} from 'react';

import type {
  CoordinatesDto,
  FriendLocationDto,
  GroupDto,
  GroupLocationDto,
  NamedPlaceDto,
  PersonDto,
  ShareAudienceDto,
  ShareOptionsDto,
  ZoneSetupDto,
  ZoneStatesDto,
} from '../../dtos';
import {watchAuthUser} from '../../services/authService';
import {watchGroupLocations, watchGroups} from '../../services/groupsService';
import {
  audiencePositionPath,
  createTrackingLinkPath,
  distanceMeters,
  fetchBackgroundLiveShareStatus,
  FRIENDS_AUDIENCE,
  isBackgroundSharingSupported,
  isNativeZoneUpdateSupported,
  LIVE_LINK_BASE,
  startBackgroundLiveShare,
  stopBackgroundLiveShare,
  syncBackgroundZones,
} from '../../services/liveShareService';
import {PREF, readPreference} from '../../services/preferencesService';
import {notifyServer} from '../../services/pushService';
import {
  clearPosition,
  getPerson,
  sharePosition,
  watchFriendLocations,
  watchFriends,
  watchRequestCount,
} from '../../services/socialService';
import {aheadPath} from './pathMath';
import {zoneStep} from './zoneMath';

export {distanceMeters};
export const LINK_BASE = LIVE_LINK_BASE;
export type Audience = ShareAudienceDto;
export type ShareOptions = ShareOptionsDto;
export type ZoneSetup = ZoneSetupDto;

const WRITE_INTERVAL_MS = 10_000;
/** "Until I arrive" stops once I'm this close to the destination. */
const ARRIVAL_RADIUS_M = 80;
/** A share that ends within this distance of its destination counts as "arrived". */
const ARRIVED_NOTIFY_RADIUS_M = 200;
const NO_ZONES: ZoneSetupDto = {zones: [], enabled: false};

export function useLiveSharing(
  uid: string | undefined,
  location: CoordinatesDto | null,
  zoneSetup: ZoneSetupDto = NO_ZONES,
) {
  const hasNativeService = isBackgroundSharingSupported();
  const [hasUsername, setHasUsername] = useState(false);
  const [friends, setFriends] = useState<PersonDto[]>([]);
  const [friendLocations, setFriendLocations] = useState<FriendLocationDto[]>(
    [],
  );
  const [groups, setGroups] = useState<GroupDto[] | null>(null);
  const [groupLocations, setGroupLocations] = useState<GroupLocationDto[]>([]);
  const [requestCount, setRequestCount] = useState(0);
  const [until, setUntil] = useState<number | null>(null);
  const [arriveAt, setArriveAt] = useState<NamedPlaceDto | null>(null);
  const [eta, setEta] = useState<number | null>(null);
  const [audience, setAudience] = useState<ShareAudienceDto>(FRIENDS_AUDIENCE);
  const [sos, setSos] = useState(false);
  /** shared/<uid>/<token> while a public tracking link is active. */
  const [linkPath, setLinkPath] = useState<string | null>(null);
  const [linkName, setLinkName] = useState('');
  const lastWriteRef = useRef(0);
  const locationRef = useRef(location);
  locationRef.current = location;
  const targetRef = useRef<NamedPlaceDto | null>(null);
  const zonesRef = useRef(zoneSetup);
  zonesRef.current = zoneSetup;
  const zoneStatesRef = useRef<ZoneStatesDto>({});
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
    if (hasNativeService || !previous || arriveAt) {
      return;
    }
    const here = locationRef.current;
    if (!here || distanceMeters(here, previous) > ARRIVED_NOTIFY_RADIUS_M) {
      return;
    }
    readPreference(PREF.arrivalNotify).then(on => {
      if (on) {
        notifyServer({type: 'arrived', dest: previous.name});
      }
    });
  }, [arriveAt, hasNativeService]);

  useEffect(() => {
    if (!uid) {
      return;
    }
    let active = true;
    getPerson(uid)
      .then(person => {
        if (active) {
          setHasUsername(person !== null);
        }
      })
      .catch(() => {});
    const stopFriends = watchFriends(uid, list => {
      if (active) {
        setFriends(list);
      }
    });
    const stopCount = watchRequestCount(uid, count => {
      if (active) {
        setRequestCount(count);
      }
    });
    const stopGroups = watchGroups(uid, list => {
      if (active) {
        setGroups(list);
      }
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
    setAudience(FRIENDS_AUDIENCE);
    setSos(false);
    setLinkPath(null);
    lastWriteRef.current = 0;
  }, []);

  // Native: mirror the service's state (it may have been started before the app
  // was reopened, or stopped on its own on arrival / from the notification).
  useEffect(() => {
    if (!hasNativeService || !uid) {
      return;
    }
    let active = true;
    const sync = async () => {
      const status = await fetchBackgroundLiveShareStatus();
      if (!active || !status) {
        return;
      }
      if (status.running && status.uid === uid) {
        setUntil(status.until ?? null);
        setArriveAt(status.dest ?? null);
        setEta(status.eta ?? null);
        setAudience(status.meta?.audience ?? FRIENDS_AUDIENCE);
        setSos(!!status.sos);
        setLinkPath(
          (status.paths ?? []).find(p => p.startsWith('shared/')) ?? null,
        );
      } else {
        reset();
      }
    };
    sync();
    const timer = setInterval(sync, 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [uid, hasNativeService, reset]);

  const stop = useCallback(() => {
    const paths = uid ? [audiencePositionPath(uid, audience), linkPath] : [];
    reset();
    if (hasNativeService) {
      stopBackgroundLiveShare();
    }
    for (const path of paths) {
      if (path) {
        clearPosition(path).catch(() => {});
      }
    }
  }, [uid, audience, linkPath, hasNativeService, reset]);

  /** While sharing: also publish to a public link anyone can open; returns its URL. */
  const addLink = useCallback(
    async (name: string) => {
      if (!uid || until === null) {
        throw new Error('Pornește întâi partajarea.');
      }
      let path = linkPath;
      if (!path) {
        path = await createTrackingLinkPath(uid, name);
        setLinkName(name.slice(0, 120));
        setLinkPath(path);
        lastWriteRef.current = 0;
      }
      return LIVE_LINK_BASE + path.slice('shared/'.length);
    },
    [uid, until, linkPath],
  );

  /** Share for durationMs with friends (default) or a group. */
  const start = useCallback(
    async (durationMs: number, options: ShareOptionsDto = {}) => {
      const end = Date.now() + durationMs;
      const next = options.audience ?? FRIENDS_AUDIENCE;
      // Switching audience: the old position must not stay visible to the old one.
      if (
        uid &&
        until !== null &&
        audiencePositionPath(uid, audience) !== audiencePositionPath(uid, next)
      ) {
        clearPosition(audiencePositionPath(uid, audience)).catch(() => {});
      }
      if (hasNativeService && uid) {
        await startBackgroundLiveShare(uid, end, options, zonesRef.current);
        zonesSentRef.current = JSON.stringify(zonesRef.current);
      }
      setUntil(end);
      setArriveAt(options.target ?? null);
      routeRef.current = options.target ? options.route ?? null : null;
      setEta(null);
      setAudience(next);
      setSos(!!options.sos);
      // A new share starts without the old public link (the native service dropped it).
      if (linkPath) {
        clearPosition(linkPath).catch(() => {});
      }
      setLinkPath(null);
      lastWriteRef.current = 0;
      zoneStatesRef.current = {};
      // Friends (or the group) get a notification; the server waits for the first position.
      if (uid) {
        notifyServer(
          next.kind === 'group'
            ? {type: 'group', gid: next.groupId}
            : {type: 'live', sos: !!options.sos},
        );
      }
    },
    [uid, until, audience, linkPath, hasNativeService],
  );

  // Places or the switch changed while sharing: the native service picks them up at once.
  const zonesKey = JSON.stringify(zoneSetup);
  useEffect(() => {
    if (
      !isNativeZoneUpdateSupported() ||
      until === null ||
      zonesSentRef.current === zonesKey
    ) {
      return;
    }
    zonesSentRef.current = zonesKey;
    const setup = JSON.parse(zonesKey) as ZoneSetupDto;
    syncBackgroundZones(setup.zones, setup.enabled);
  }, [zonesKey, until]);

  // JS fallback (no native service): publish my position (throttled) while the app is open.
  useEffect(() => {
    if (hasNativeService || !uid || until === null || !location) {
      return;
    }
    // "Until I arrive": stop at the destination instead of publishing again.
    // (Checked here, in the same effect, so a last write can't land after the stop.)
    if (arriveAt && distanceMeters(location, arriveAt) <= ARRIVAL_RADIUS_M) {
      stop();
      return;
    }
    // Zone alerts (the native service does this itself).
    if (zonesRef.current.enabled && zonesRef.current.zones.length) {
      const step = zoneStep(
        zoneStatesRef.current,
        location,
        zonesRef.current.zones,
      );
      zoneStatesRef.current = step.states;
      const gid = audience.kind === 'group' ? audience.groupId : undefined;
      for (const e of step.events) {
        notifyServer({
          type: 'zone',
          name: e.zone.name,
          enter: e.enter,
          ...(gid ? {gid} : {}),
        });
      }
    }
    const now = Date.now();
    if (now - lastWriteRef.current < WRITE_INTERVAL_MS) {
      return;
    }
    lastWriteRef.current = now;
    sharePosition(
      audiencePositionPath(uid, audience),
      location.latitude,
      location.longitude,
      until,
      {
        dest: arriveAt?.name,
        sos,
        path: arriveAt ? aheadPath(routeRef.current, location) : null,
      },
    ).catch(() => {});
    if (linkPath) {
      sharePosition(linkPath, location.latitude, location.longitude, until, {
        dest: arriveAt?.name,
        sos,
        name: linkName || 'Prieten',
      }).catch(() => {});
    }
  }, [
    hasNativeService,
    uid,
    until,
    location,
    arriveAt,
    audience,
    sos,
    linkPath,
    linkName,
    stop,
  ]);

  // JS fallback: auto-stop when the time is over (the native service does this itself).
  useEffect(() => {
    if (hasNativeService || until === null) {
      return;
    }
    const timer = setTimeout(stop, Math.max(0, until - Date.now()));
    return () => clearTimeout(timer);
  }, [hasNativeService, until, stop]);

  // JS fallback: leaving the map (sign-out, app closed) stops sharing.
  // Native: closing the app keeps sharing; only signing out stops it.
  const pathRef = useRef<string | null>(null);
  pathRef.current =
    uid && until !== null ? audiencePositionPath(uid, audience) : null;
  useEffect(() => {
    return () => {
      if (!hasNativeService && pathRef.current) {
        clearPosition(pathRef.current).catch(() => {});
      }
    };
  }, [uid, hasNativeService]);

  useEffect(() => {
    if (!hasNativeService) {
      return;
    }
    return watchAuthUser(user => {
      if (!user) {
        stopBackgroundLiveShare();
      }
    });
  }, [hasNativeService]);

  // A group I'm sharing with disappeared (deleted, or I left): stop sharing with it.
  // (groups is null until the list has loaded.)
  useEffect(() => {
    if (
      groups &&
      until !== null &&
      audience.kind === 'group' &&
      !groups.some(g => g.id === audience.groupId)
    ) {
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
    background: hasNativeService,
    until,
    arriveAt,
    eta,
    audience,
    sos,
    link: linkPath ? LIVE_LINK_BASE + linkPath.slice('shared/'.length) : null,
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
