import {
  get,
  onValue,
  ref,
  remove,
  serverTimestamp,
  set,
  update,
} from 'firebase/database';

import type {
  PersonDto,
  RawLivePositionDto,
  RawPersonRecordDto,
  SharePositionExtrasDto,
  UnsubscribeFn,
} from '../dtos';
import {firebaseDb} from './firebaseClient';

export async function fetchPersonRecord(uid: string): Promise<PersonDto | null> {
  const snapshot = await get(ref(firebaseDb, `people/${uid}`));
  const value = snapshot.val() as RawPersonRecordDto | null;
  if (!value || typeof value.username !== 'string') {
    return null;
  }
  return {
    uid,
    username: value.username,
    displayName:
      typeof value.displayName === 'string' ? value.displayName : value.username,
  };
}

export async function fetchUsernameOwnerUid(
  username: string,
): Promise<string | null> {
  const snapshot = await get(ref(firebaseDb, `usernames/${username}`));
  return snapshot.exists() ? (snapshot.val() as string) : null;
}

export async function claimUsernameRecord(
  uid: string,
  username: string,
  displayName: string,
): Promise<void> {
  await update(ref(firebaseDb), {
    [`usernames/${username}`]: uid,
    [`people/${uid}`]: {username, displayName},
  });
}

export async function changeUsernameRecord(
  uid: string,
  oldUsername: string,
  newUsername: string,
): Promise<void> {
  await update(ref(firebaseDb), {
    [`usernames/${newUsername}`]: uid,
    [`usernames/${oldUsername}`]: null,
    [`people/${uid}/username`]: newUsername,
  });
}

export async function checkFriendshipExists(
  myUid: string,
  otherUid: string,
): Promise<boolean> {
  const snapshot = await get(ref(firebaseDb, `friends/${myUid}/${otherUid}`));
  return snapshot.exists();
}

export async function checkIncomingRequestExists(
  myUid: string,
  fromUid: string,
): Promise<boolean> {
  const snapshot = await get(ref(firebaseDb, `requests/${myUid}/${fromUid}`));
  return snapshot.exists();
}

export async function createFriendRequestRecord(
  myUid: string,
  targetUid: string,
): Promise<void> {
  await update(ref(firebaseDb), {
    [`requests/${targetUid}/${myUid}`]: {createdAt: serverTimestamp()},
    [`sent/${myUid}/${targetUid}`]: true,
  });
}

export async function acceptFriendRequestRecord(
  myUid: string,
  fromUid: string,
): Promise<void> {
  await update(ref(firebaseDb), {
    [`friends/${myUid}/${fromUid}`]: true,
    [`friends/${fromUid}/${myUid}`]: true,
    [`requests/${myUid}/${fromUid}`]: null,
    [`sent/${fromUid}/${myUid}`]: null,
  });
}

export async function declineFriendRequestRecord(
  myUid: string,
  fromUid: string,
): Promise<void> {
  await update(ref(firebaseDb), {
    [`requests/${myUid}/${fromUid}`]: null,
    [`sent/${fromUid}/${myUid}`]: null,
  });
}

export async function cancelFriendRequestRecord(
  myUid: string,
  toUid: string,
): Promise<void> {
  await update(ref(firebaseDb), {
    [`requests/${toUid}/${myUid}`]: null,
    [`sent/${myUid}/${toUid}`]: null,
  });
}

export async function removeFriendRecord(
  myUid: string,
  friendUid: string,
): Promise<void> {
  await update(ref(firebaseDb), {
    [`friends/${myUid}/${friendUid}`]: null,
    [`friends/${friendUid}/${myUid}`]: null,
  });
}

export function subscribeIncomingRequestUids(
  myUid: string,
  onChange: (uids: string[]) => void,
  onError?: () => void,
): UnsubscribeFn {
  return onValue(
    ref(firebaseDb, `requests/${myUid}`),
    snapshot => onChange(Object.keys(snapshot.val() ?? {})),
    () => onError?.(),
  );
}

export function subscribeSentRequestUids(
  myUid: string,
  onChange: (uids: string[]) => void,
): UnsubscribeFn {
  return onValue(ref(firebaseDb, `sent/${myUid}`), snapshot =>
    onChange(Object.keys(snapshot.val() ?? {})),
  );
}

export function subscribeFriendUids(
  myUid: string,
  onChange: (uids: string[]) => void,
): UnsubscribeFn {
  return onValue(ref(firebaseDb, `friends/${myUid}`), snapshot =>
    onChange(Object.keys(snapshot.val() ?? {})),
  );
}

export async function writeLivePositionRecord(
  path: string,
  latitude: number,
  longitude: number,
  until: number,
  extra: SharePositionExtrasDto = {},
): Promise<void> {
  await set(ref(firebaseDb, path), {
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

export async function deleteLivePositionRecord(path: string): Promise<void> {
  await remove(ref(firebaseDb, path));
}

export function subscribeFriendLivePosition(
  friendUid: string,
  onChange: (position: RawLivePositionDto | null) => void,
): UnsubscribeFn {
  return onValue(
    ref(firebaseDb, `live/${friendUid}`),
    snapshot => {
      const value = snapshot.val() as RawLivePositionDto | null;
      if (value && typeof value.latitude === 'number') {
        onChange(value);
      } else {
        onChange(null);
      }
    },
    () => onChange(null),
  );
}
