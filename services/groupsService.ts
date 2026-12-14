import type {
  GroupDto,
  GroupLocationDto,
  PersonDto,
  UnsubscribeFn,
} from '../dtos';
import {
  createGroupRecord,
  deleteGroupRecord,
  leaveGroupRecord,
  subscribeGroupLiveRecords,
  subscribeGroupRecord,
  subscribeUserGroupIds,
} from '../repositories/groupsRepository';
import {notifyServer} from './pushService';
import {getPerson} from './socialService';

export type Group = GroupDto;
export type GroupLocation = GroupLocationDto;

export const GROUP_NAME_MAX = 40;

export async function createGroup(
  ownerUid: string,
  rawName: string,
  memberUids: string[],
): Promise<string> {
  const name = rawName.trim().slice(0, GROUP_NAME_MAX);
  if (!name) {
    throw new Error('Dă un nume grupului.');
  }
  if (!memberUids.length) {
    throw new Error('Alege cel puțin un prieten.');
  }

  const allMemberUids = [...new Set([ownerUid, ...memberUids])];
  const groupId = await createGroupRecord(ownerUid, name, allMemberUids);
  notifyServer({type: 'added', gid: groupId});
  return groupId;
}

/** A member leaves: drops their membership, list entry and position. */
export function leaveGroup(myUid: string, groupId: string): Promise<void> {
  return leaveGroupRecord(myUid, groupId);
}

/** The owner deletes the group for everyone. */
export function deleteGroup(group: GroupDto): Promise<void> {
  return deleteGroupRecord(
    group.id,
    group.members.map(member => member.uid),
  );
}

/** Live list of my groups with their members. Returns an unsubscribe function. */
export function watchGroups(
  myUid: string,
  onChange: (groups: GroupDto[]) => void,
): UnsubscribeFn {
  const groups = new Map<string, GroupDto>();
  const subscriptions = new Map<string, UnsubscribeFn>();
  /** Groups not loaded yet: the list is only reported once all of them are known. */
  const pending = new Set<string>();

  const emit = () => {
    if (pending.size) {
      return;
    }
    onChange([...groups.values()].sort((a, b) => a.name.localeCompare(b.name)));
  };

  const stopList = subscribeUserGroupIds(myUid, ids => {
    for (const [id, unsubscribe] of subscriptions) {
      if (!ids.includes(id)) {
        unsubscribe();
        subscriptions.delete(id);
        groups.delete(id);
        pending.delete(id);
      }
    }

    for (const id of ids) {
      if (subscriptions.has(id)) {
        continue;
      }
      pending.add(id);
      const drop = () => {
        groups.delete(id);
        pending.delete(id);
        emit();
      };

      subscriptions.set(
        id,
        subscribeGroupRecord(
          id,
          async value => {
            if (
              !value ||
              !value.members?.[myUid] ||
              typeof value.name !== 'string' ||
              typeof value.owner !== 'string'
            ) {
              drop();
              return;
            }
            const people = await Promise.all(
              Object.keys(value.members).map(getPerson),
            );
            groups.set(id, {
              id,
              name: value.name,
              owner: value.owner,
              members: people.filter(
                (person): person is PersonDto => person !== null,
              ),
            });
            pending.delete(id);
            emit();
          },
          drop,
        ),
      );
    }

    emit();
  });

  return () => {
    stopList();
    subscriptions.forEach(unsubscribe => unsubscribe());
  };
}

/** Positions of the other members of my groups (expired ones dropped). */
export function watchGroupLocations(
  myUid: string,
  groups: GroupDto[],
  onChange: (locations: GroupLocationDto[]) => void,
): UnsubscribeFn {
  const byGroup = new Map<string, GroupLocationDto[]>();
  const emit = () => {
    const now = Date.now();
    onChange([...byGroup.values()].flat().filter(item => item.until > now));
  };

  const unsubscribers = groups.map(group =>
    subscribeGroupLiveRecords(
      group.id,
      positions => {
        byGroup.set(
          group.id,
          Object.entries(positions)
            .filter(
              ([uid, pos]) => uid !== myUid && typeof pos?.latitude === 'number',
            )
            .flatMap(([uid, pos]) => {
              const person = group.members.find(member => member.uid === uid);
              return person
                ? [{...person, ...pos, groupId: group.id, groupName: group.name}]
                : [];
            }),
        );
        emit();
      },
      () => {
        byGroup.delete(group.id);
        emit();
      },
    ),
  );

  return () => unsubscribers.forEach(unsubscribe => unsubscribe());
}
