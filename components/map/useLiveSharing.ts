// V2: share my location with friends for up to 1 hour (foreground only) and
// watch friends who are sharing theirs.
import {useCallback, useEffect, useRef, useState} from 'react';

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

const WRITE_INTERVAL_MS = 10_000;
/** "Until I arrive" stops once I'm this close to the destination. */
const ARRIVAL_RADIUS_M = 80;

export function distanceMeters(a: Coordinates, b: Coordinates) {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

export function useLiveSharing(uid: string | undefined, location: Coordinates | null) {
  const [hasUsername, setHasUsername] = useState(false);
  const [friends, setFriends] = useState<Person[]>([]);
  const [friendLocations, setFriendLocations] = useState<FriendLocation[]>([]);
  const [requestCount, setRequestCount] = useState(0);
  const [until, setUntil] = useState<number | null>(null);
  const [arriveAt, setArriveAt] = useState<(Coordinates & {name: string}) | null>(null);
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

  const stop = useCallback(() => {
    setUntil(null);
    setArriveAt(null);
    lastWriteRef.current = 0;
    if (uid) stopSharing(uid).catch(() => {});
  }, [uid]);

  /** Share for durationMs; with a target, also stop on arrival there. */
  const start = useCallback(
    (durationMs: number, target?: Coordinates & {name: string}) => {
      setUntil(Date.now() + durationMs);
      setArriveAt(target ?? null);
      lastWriteRef.current = 0;
    },
    [],
  );

  // Publish my position (throttled) while sharing.
  useEffect(() => {
    if (!uid || until === null || !location) return;
    // "Until I arrive": stop at the destination instead of publishing again.
    // (Checked here, in the same effect, so a last write can't land after the stop.)
    if (arriveAt && distanceMeters(location, arriveAt) <= ARRIVAL_RADIUS_M) {
      stop();
      return;
    }
    const now = Date.now();
    if (now - lastWriteRef.current < WRITE_INTERVAL_MS) return;
    lastWriteRef.current = now;
    shareLocation(uid, location.latitude, location.longitude, until).catch(() => {});
  }, [uid, until, location, arriveAt, stop]);

  // Auto-stop when the hour is over.
  useEffect(() => {
    if (until === null) return;
    const timer = setTimeout(stop, Math.max(0, until - Date.now()));
    return () => clearTimeout(timer);
  }, [until, stop]);

  // Leaving the map (sign-out, app closed) stops sharing.
  useEffect(() => {
    return () => {
      if (uid) stopSharing(uid).catch(() => {});
    };
  }, [uid]);

  return {
    canShare: !!uid && hasUsername,
    sharing: until !== null,
    until,
    arriveAt,
    start,
    stop,
    friendLocations,
    requestCount: uid ? requestCount : 0,
  };
}
