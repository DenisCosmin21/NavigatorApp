// V2: share my location with friends for up to 1 hour (foreground only) and
// watch friends who are sharing theirs.
import {useCallback, useEffect, useRef, useState} from 'react';

import {
  getPerson,
  SHARE_DURATION_MS,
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

export function useLiveSharing(uid: string | undefined, location: Coordinates | null) {
  const [hasUsername, setHasUsername] = useState(false);
  const [friends, setFriends] = useState<Person[]>([]);
  const [friendLocations, setFriendLocations] = useState<FriendLocation[]>([]);
  const [requestCount, setRequestCount] = useState(0);
  const [until, setUntil] = useState<number | null>(null);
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
    lastWriteRef.current = 0;
    if (uid) stopSharing(uid).catch(() => {});
  }, [uid]);

  const start = useCallback(() => {
    setUntil(Date.now() + SHARE_DURATION_MS);
    lastWriteRef.current = 0;
  }, []);

  // Publish my position (throttled) while sharing.
  useEffect(() => {
    if (!uid || until === null || !location) return;
    const now = Date.now();
    if (now - lastWriteRef.current < WRITE_INTERVAL_MS) return;
    lastWriteRef.current = now;
    shareLocation(uid, location.latitude, location.longitude, until).catch(() => {});
  }, [uid, until, location]);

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
    start,
    stop,
    friendLocations,
    requestCount: uid ? requestCount : 0,
  };
}
