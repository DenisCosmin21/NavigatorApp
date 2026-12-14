// V2/V3: usernames, friends and live location sharing (Realtime Database).
// Security lives in database.rules.json; see scripts/test-v2-rules.mjs.
import {
  get,
  onValue,
  ref,
  remove,
  serverTimestamp,
  set,
  update,
} from 'firebase/database';

import {db} from './firebase';
import {notifyServer} from './push';

export type Person = {uid: string; username: string; displayName: string};
export type FriendLocation = Person & {
  latitude: number;
  longitude: number;
  updatedAt: number;
  until: number;
  /** "Sunt pe drum": where they're heading and when they should arrive (ms). */
  dest?: string;
  eta?: number;
  /** SOS: they asked for help. */
  sos?: boolean;
  /** "Sunt pe drum": the planned route still ahead, "lat,lng;…" (see components/map/pathMath.ts). */
  path?: string;
};

export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;
export const SHARE_DURATION_MS = 60 * 60 * 1000;
/** Longest sharing session ("until I arrive"); the database rules allow up to 4h. */
export const MAX_SHARE_DURATION_MS = 4 * 60 * 60 * 1000;

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase().replace(/^@/, '');
}

export async function getPerson(uid: string): Promise<Person | null> {
  const snapshot = await get(ref(db, 'people/' + uid));
  const value = snapshot.val();
  if (!value || typeof value.username !== 'string') return null;
  return {uid, username: value.username, displayName: value.displayName};
}

/** Claims a username once; fails if it is taken or invalid. */
export async function claimUsername(
  uid: string,
  rawUsername: string,
  displayName: string,
): Promise<'ok' | 'invalid' | 'taken'> {
  const username = normalizeUsername(rawUsername);
  if (!USERNAME_PATTERN.test(username)) return 'invalid';
  const existing = await get(ref(db, 'usernames/' + username));
  if (existing.exists() && existing.val() !== uid) return 'taken';
  try {
    await update(ref(db), {
      ['usernames/' + username]: uid,
      ['people/' + uid]: {username, displayName: displayName.trim() || username},
    });
    return 'ok';
  } catch {
    return 'taken';
  }
}

/** Switch to a new username; the old one is released in the same write. */
export async function changeUsername(
  uid: string,
  oldUsername: string,
  rawUsername: string,
): Promise<'ok' | 'invalid' | 'taken' | 'same'> {
  const username = normalizeUsername(rawUsername);
  if (!USERNAME_PATTERN.test(username)) return 'invalid';
  if (username === oldUsername) return 'same';
  try {
    const existing = await get(ref(db, 'usernames/' + username));
    if (existing.exists()) return 'taken';
    await update(ref(db), {
      ['usernames/' + username]: uid,
      ['usernames/' + oldUsername]: null,
      [`people/${uid}/username`]: username,
    });
    return 'ok';
  } catch {
    return 'taken';
  }
}

export async function findByUsername(rawUsername: string): Promise<Person | null> {
  const username = normalizeUsername(rawUsername);
  if (!USERNAME_PATTERN.test(username)) return null;
  const snapshot = await get(ref(db, 'usernames/' + username));
  return snapshot.exists() ? getPerson(snapshot.val()) : null;
}

export type RequestResult = 'sent' | 'accepted' | 'not_found' | 'self' | 'already_friends' | 'error';

export async function sendFriendRequest(myUid: string, rawUsername: string): Promise<RequestResult> {
  const person = await findByUsername(rawUsername);
  if (!person) return 'not_found';
  if (person.uid === myUid) return 'self';
  const friend = await get(ref(db, `friends/${myUid}/${person.uid}`));
  if (friend.exists()) return 'already_friends';
  try {
    // They already asked me: accept instead of sending a second request.
    const incoming = await get(ref(db, `requests/${myUid}/${person.uid}`));
    if (incoming.exists()) {
      await acceptFriendRequest(myUid, person.uid);
      return 'accepted';
    }
    await update(ref(db), {
      [`requests/${person.uid}/${myUid}`]: {createdAt: serverTimestamp()},
      [`sent/${myUid}/${person.uid}`]: true,
    });
    notifyServer({type: 'request', to: person.uid});
    return 'sent';
  } catch {
    return 'error';
  }
}

export function acceptFriendRequest(myUid: string, fromUid: string) {
  return update(ref(db), {
    [`friends/${myUid}/${fromUid}`]: true,
    [`friends/${fromUid}/${myUid}`]: true,
    [`requests/${myUid}/${fromUid}`]: null,
    [`sent/${fromUid}/${myUid}`]: null,
  });
}

export function declineFriendRequest(myUid: string, fromUid: string) {
  return update(ref(db), {
    [`requests/${myUid}/${fromUid}`]: null,
    [`sent/${fromUid}/${myUid}`]: null,
  });
}

export function cancelFriendRequest(myUid: string, toUid: string) {
  return update(ref(db), {
    [`requests/${toUid}/${myUid}`]: null,
    [`sent/${myUid}/${toUid}`]: null,
  });
}

export function removeFriend(myUid: string, friendUid: string) {
  return update(ref(db), {
    [`friends/${myUid}/${friendUid}`]: null,
    [`friends/${friendUid}/${myUid}`]: null,
  });
}

async function peopleFor(uids: string[]): Promise<Person[]> {
  const people = await Promise.all(uids.map(getPerson));
  return people.filter((p): p is Person => p !== null);
}

/** Live list of incoming friend requests. Returns an unsubscribe function. */
export function watchRequests(myUid: string, onChange: (people: Person[]) => void) {
  return onValue(ref(db, 'requests/' + myUid), snapshot => {
    peopleFor(Object.keys(snapshot.val() ?? {})).then(onChange).catch(() => onChange([]));
  });
}

/** Live list of requests I sent that are still pending. */
export function watchSentRequests(myUid: string, onChange: (people: Person[]) => void) {
  return onValue(ref(db, 'sent/' + myUid), snapshot => {
    peopleFor(Object.keys(snapshot.val() ?? {})).then(onChange).catch(() => onChange([]));
  });
}

/** Live count of incoming friend requests (no profile lookups). */
export function watchRequestCount(myUid: string, onChange: (count: number) => void) {
  return onValue(
    ref(db, 'requests/' + myUid),
    snapshot => onChange(Object.keys(snapshot.val() ?? {}).length),
    () => onChange(0),
  );
}

/** Live list of friends. Returns an unsubscribe function. */
export function watchFriends(myUid: string, onChange: (people: Person[]) => void) {
  return onValue(ref(db, 'friends/' + myUid), snapshot => {
    peopleFor(Object.keys(snapshot.val() ?? {})).then(onChange).catch(() => onChange([]));
  });
}

/** Where a position is published: live/<uid> (all friends) or glive/<gid>/<uid> (a group). */
export function positionPath(myUid: string, groupId?: string) {
  return groupId ? `glive/${groupId}/${myUid}` : 'live/' + myUid;
}

export function sharePosition(
  path: string,
  latitude: number,
  longitude: number,
  until: number,
  extra: {dest?: string; sos?: boolean; name?: string; path?: string | null} = {},
) {
  return set(ref(db, path), {
    latitude,
    longitude,
    updatedAt: serverTimestamp(),
    until,
    ...(extra.dest ? {dest: extra.dest.slice(0, 100)} : {}),
    ...(extra.sos ? {sos: true} : {}),
    ...(extra.name ? {name: extra.name.slice(0, 120)} : {}),
    ...(extra.path ? {path: extra.path.slice(0, 4000)} : {}),
  });
}

export function clearPosition(path: string) {
  return remove(ref(db, path));
}

export function stopSharing(myUid: string) {
  return remove(ref(db, 'live/' + myUid));
}

/** Watches the live location of each friend; expired or stopped shares are dropped. */
export function watchFriendLocations(
  friends: Person[],
  onChange: (locations: FriendLocation[]) => void,
) {
  const current = new Map<string, FriendLocation>();
  const emit = () => {
    const now = Date.now();
    onChange([...current.values()].filter(item => item.until > now));
  };
  const unsubscribers = friends.map(friend =>
    onValue(
      ref(db, 'live/' + friend.uid),
      snapshot => {
        const value = snapshot.val();
        if (value && typeof value.latitude === 'number') {
          current.set(friend.uid, {...friend, ...value});
        } else {
          current.delete(friend.uid);
        }
        emit();
      },
      () => {
        current.delete(friend.uid);
        emit();
      },
    ),
  );
  return () => unsubscribers.forEach(unsubscribe => unsubscribe());
}
