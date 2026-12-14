import {onValue, push, ref, serverTimestamp, update} from 'firebase/database';

import type {
  RawGroupRecordDto,
  RawLivePositionDto,
  UnsubscribeFn,
} from '../dtos';
import {firebaseDb} from './firebaseClient';

export async function createGroupRecord(
  ownerUid: string,
  name: string,
  allMemberUids: string[],
): Promise<string> {
  const id = push(ref(firebaseDb, 'groups')).key as string;
  const changes: Record<string, unknown> = {
    [`groups/${id}`]: {
      name,
      owner: ownerUid,
      createdAt: serverTimestamp(),
      members: Object.fromEntries(allMemberUids.map(uid => [uid, true])),
    },
  };
  for (const uid of allMemberUids) {
    changes[`myGroups/${uid}/${id}`] = true;
  }
  await update(ref(firebaseDb), changes);
  return id;
}

export async function leaveGroupRecord(
  myUid: string,
  groupId: string,
): Promise<void> {
  await update(ref(firebaseDb), {
    [`groups/${groupId}/members/${myUid}`]: null,
    [`myGroups/${myUid}/${groupId}`]: null,
    [`glive/${groupId}/${myUid}`]: null,
  });
}

export async function deleteGroupRecord(
  groupId: string,
  memberUids: string[],
): Promise<void> {
  const changes: Record<string, unknown> = {
    [`groups/${groupId}`]: null,
    [`glive/${groupId}`]: null,
  };
  for (const uid of memberUids) {
    changes[`myGroups/${uid}/${groupId}`] = null;
  }
  await update(ref(firebaseDb), changes);
}

export function subscribeUserGroupIds(
  myUid: string,
  onChange: (groupIds: string[]) => void,
): UnsubscribeFn {
  return onValue(ref(firebaseDb, `myGroups/${myUid}`), snapshot => {
    onChange(Object.keys(snapshot.val() ?? {}));
  });
}

export function subscribeGroupRecord(
  groupId: string,
  onChange: (record: RawGroupRecordDto | null) => void,
  onError: () => void,
): UnsubscribeFn {
  return onValue(
    ref(firebaseDb, `groups/${groupId}`),
    snapshot => onChange((snapshot.val() as RawGroupRecordDto | null) ?? null),
    onError,
  );
}

export function subscribeGroupLiveRecords(
  groupId: string,
  onChange: (positions: Record<string, RawLivePositionDto>) => void,
  onError: () => void,
): UnsubscribeFn {
  return onValue(
    ref(firebaseDb, `glive/${groupId}`),
    snapshot => {
      onChange(
        (snapshot.val() as Record<string, RawLivePositionDto> | null) ?? {},
      );
    },
    onError,
  );
}
