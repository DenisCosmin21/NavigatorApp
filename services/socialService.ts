import type {
  ChangeUsernameResultDto,
  ClaimUsernameResultDto,
  FriendLocationDto,
  FriendRequestResultDto,
  PersonDto,
  SharePositionExtrasDto,
  UnsubscribeFn,
} from '../dtos';
import {
  acceptFriendRequestRecord,
  cancelFriendRequestRecord,
  changeUsernameRecord,
  checkFriendshipExists,
  checkIncomingRequestExists,
  claimUsernameRecord,
  createFriendRequestRecord,
  declineFriendRequestRecord,
  deleteLivePositionRecord,
  fetchPersonRecord,
  fetchUsernameOwnerUid,
  removeFriendRecord,
  subscribeFriendLivePosition,
  subscribeFriendUids,
  subscribeIncomingRequestUids,
  subscribeSentRequestUids,
  writeLivePositionRecord,
} from '../repositories/socialRepository';
import {notifyServer} from './pushService';

export type Person = PersonDto;
export type FriendLocation = FriendLocationDto;
export type RequestResult = FriendRequestResultDto;

export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;
export const SHARE_DURATION_MS = 60 * 60 * 1000;
/** Longest sharing session ("until I arrive"); the database rules allow up to 4h. */
export const MAX_SHARE_DURATION_MS = 4 * 60 * 60 * 1000;

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase().replace(/^@/, '');
}

export async function getPerson(uid: string): Promise<PersonDto | null> {
  return fetchPersonRecord(uid);
}

/** Claims a username once; fails if it is taken or invalid. */
export async function claimUsername(
  uid: string,
  rawUsername: string,
  displayName: string,
): Promise<ClaimUsernameResultDto> {
  const username = normalizeUsername(rawUsername);
  if (!USERNAME_PATTERN.test(username)) {
    return 'invalid';
  }
  const existingUid = await fetchUsernameOwnerUid(username);
  if (existingUid !== null && existingUid !== uid) {
    return 'taken';
  }
  try {
    await claimUsernameRecord(uid, username, displayName.trim() || username);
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
): Promise<ChangeUsernameResultDto> {
  const username = normalizeUsername(rawUsername);
  if (!USERNAME_PATTERN.test(username)) {
    return 'invalid';
  }
  if (username === oldUsername) {
    return 'same';
  }
  try {
    const existingUid = await fetchUsernameOwnerUid(username);
    if (existingUid !== null) {
      return 'taken';
    }
    await changeUsernameRecord(uid, oldUsername, username);
    return 'ok';
  } catch {
    return 'taken';
  }
}

export async function findByUsername(
  rawUsername: string,
): Promise<PersonDto | null> {
  const username = normalizeUsername(rawUsername);
  if (!USERNAME_PATTERN.test(username)) {
    return null;
  }
  const ownerUid = await fetchUsernameOwnerUid(username);
  return ownerUid ? fetchPersonRecord(ownerUid) : null;
}

export async function sendFriendRequest(
  myUid: string,
  rawUsername: string,
): Promise<FriendRequestResultDto> {
  const person = await findByUsername(rawUsername);
  if (!person) {
    return 'not_found';
  }
  if (person.uid === myUid) {
    return 'self';
  }
  const alreadyFriends = await checkFriendshipExists(myUid, person.uid);
  if (alreadyFriends) {
    return 'already_friends';
  }
  try {
    // They already asked me: accept instead of sending a second request.
    const incomingExists = await checkIncomingRequestExists(myUid, person.uid);
    if (incomingExists) {
      await acceptFriendRequest(myUid, person.uid);
      return 'accepted';
    }
    await createFriendRequestRecord(myUid, person.uid);
    notifyServer({type: 'request', to: person.uid});
    return 'sent';
  } catch {
    return 'error';
  }
}

export function acceptFriendRequest(
  myUid: string,
  fromUid: string,
): Promise<void> {
  return acceptFriendRequestRecord(myUid, fromUid);
}

export function declineFriendRequest(
  myUid: string,
  fromUid: string,
): Promise<void> {
  return declineFriendRequestRecord(myUid, fromUid);
}

export function cancelFriendRequest(
  myUid: string,
  toUid: string,
): Promise<void> {
  return cancelFriendRequestRecord(myUid, toUid);
}

export function removeFriend(myUid: string, friendUid: string): Promise<void> {
  return removeFriendRecord(myUid, friendUid);
}

async function resolvePeople(uids: string[]): Promise<PersonDto[]> {
  const people = await Promise.all(uids.map(fetchPersonRecord));
  return people.filter((person): person is PersonDto => person !== null);
}

/** Live list of incoming friend requests. Returns an unsubscribe function. */
export function watchRequests(
  myUid: string,
  onChange: (people: PersonDto[]) => void,
): UnsubscribeFn {
  return subscribeIncomingRequestUids(myUid, uids => {
    resolvePeople(uids)
      .then(onChange)
      .catch(() => onChange([]));
  });
}

/** Live list of requests I sent that are still pending. */
export function watchSentRequests(
  myUid: string,
  onChange: (people: PersonDto[]) => void,
): UnsubscribeFn {
  return subscribeSentRequestUids(myUid, uids => {
    resolvePeople(uids)
      .then(onChange)
      .catch(() => onChange([]));
  });
}

/** Live count of incoming friend requests (no profile lookups). */
export function watchRequestCount(
  myUid: string,
  onChange: (count: number) => void,
): UnsubscribeFn {
  return subscribeIncomingRequestUids(
    myUid,
    uids => onChange(uids.length),
    () => onChange(0),
  );
}

/** Live list of friends. Returns an unsubscribe function. */
export function watchFriends(
  myUid: string,
  onChange: (people: PersonDto[]) => void,
): UnsubscribeFn {
  return subscribeFriendUids(myUid, uids => {
    resolvePeople(uids)
      .then(onChange)
      .catch(() => onChange([]));
  });
}

/** Where a position is published: live/<uid> (all friends) or glive/<gid>/<uid> (a group). */
export function positionPath(myUid: string, groupId?: string): string {
  return groupId ? `glive/${groupId}/${myUid}` : `live/${myUid}`;
}

export function sharePosition(
  path: string,
  latitude: number,
  longitude: number,
  until: number,
  extra: SharePositionExtrasDto = {},
): Promise<void> {
  return writeLivePositionRecord(path, latitude, longitude, until, extra);
}

export function clearPosition(path: string): Promise<void> {
  return deleteLivePositionRecord(path);
}

export function stopSharing(myUid: string): Promise<void> {
  return deleteLivePositionRecord(`live/${myUid}`);
}

/** Watches the live location of each friend; expired or stopped shares are dropped. */
export function watchFriendLocations(
  friends: PersonDto[],
  onChange: (locations: FriendLocationDto[]) => void,
): UnsubscribeFn {
  const current = new Map<string, FriendLocationDto>();
  const emit = () => {
    const now = Date.now();
    onChange([...current.values()].filter(item => item.until > now));
  };

  const unsubscribers = friends.map(friend =>
    subscribeFriendLivePosition(friend.uid, position => {
      if (position) {
        current.set(friend.uid, {...friend, ...position});
      } else {
        current.delete(friend.uid);
      }
      emit();
    }),
  );

  return () => unsubscribers.forEach(unsubscribe => unsubscribe());
}
