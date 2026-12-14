// V3: groups ("ieșire cu mai mulți prieteni, toți pe aceeași hartă").
// A group is made by its owner from their friends; members see each other's
// positions under glive/<gid> while sharing with the group, even if they aren't
// friends with each other. Security: database.rules.json, scripts/test-v2-rules.mjs.
import {onValue, push, ref, serverTimestamp, update} from 'firebase/database';

import {db} from './firebase';
import {notifyServer} from './push';
import {getPerson, type FriendLocation, type Person} from './social';

export type Group = {id: string; name: string; owner: string; members: Person[]};
/** A group member's position, as shown on the map. */
export type GroupLocation = FriendLocation & {groupId: string; groupName: string};

export const GROUP_NAME_MAX = 40;

export async function createGroup(ownerUid: string, rawName: string, memberUids: string[]) {
  const name = rawName.trim().slice(0, GROUP_NAME_MAX);
  if (!name) throw new Error('Dă un nume grupului.');
  if (!memberUids.length) throw new Error('Alege cel puțin un prieten.');
  const id = push(ref(db, 'groups')).key as string;
  const all = [...new Set([ownerUid, ...memberUids])];
  const changes: Record<string, unknown> = {
    ['groups/' + id]: {
      name,
      owner: ownerUid,
      createdAt: serverTimestamp(),
      members: Object.fromEntries(all.map(uid => [uid, true])),
    },
  };
  for (const uid of all) changes[`myGroups/${uid}/${id}`] = true;
  await update(ref(db), changes);
  notifyServer({type: 'added', gid: id});
  return id;
}

/** A member leaves: drops their membership, list entry and position. */
export function leaveGroup(myUid: string, groupId: string) {
  return update(ref(db), {
    [`groups/${groupId}/members/${myUid}`]: null,
    [`myGroups/${myUid}/${groupId}`]: null,
    [`glive/${groupId}/${myUid}`]: null,
  });
}

/** The owner deletes the group for everyone. */
export function deleteGroup(group: Group) {
  const changes: Record<string, unknown> = {
    ['groups/' + group.id]: null,
    ['glive/' + group.id]: null,
  };
  for (const member of group.members) changes[`myGroups/${member.uid}/${group.id}`] = null;
  return update(ref(db), changes);
}

/** Live list of my groups with their members. Returns an unsubscribe function. */
export function watchGroups(myUid: string, onChange: (groups: Group[]) => void) {
  const groups = new Map<string, Group>();
  const subscriptions = new Map<string, () => void>();
  /** Groups not loaded yet: the list is only reported once all of them are known. */
  const pending = new Set<string>();
  const emit = () => {
    if (pending.size) return;
    onChange([...groups.values()].sort((a, b) => a.name.localeCompare(b.name)));
  };

  const stopList = onValue(ref(db, 'myGroups/' + myUid), snapshot => {
    const ids = Object.keys(snapshot.val() ?? {});
    for (const [id, unsubscribe] of subscriptions) {
      if (!ids.includes(id)) {
        unsubscribe();
        subscriptions.delete(id);
        groups.delete(id);
        pending.delete(id);
      }
    }
    for (const id of ids) {
      if (subscriptions.has(id)) continue;
      pending.add(id);
      const drop = () => {
        groups.delete(id);
        pending.delete(id);
        emit();
      };
      subscriptions.set(
        id,
        onValue(
          ref(db, 'groups/' + id),
          async group => {
            const value = group.val();
            if (!value || !value.members?.[myUid]) return drop();
            const people = await Promise.all(Object.keys(value.members).map(getPerson));
            groups.set(id, {
              id,
              name: value.name,
              owner: value.owner,
              members: people.filter((p): p is Person => p !== null),
            });
            pending.delete(id);
            emit();
          },
          drop, // deleted group or no longer a member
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
  groups: Group[],
  onChange: (locations: GroupLocation[]) => void,
) {
  const byGroup = new Map<string, GroupLocation[]>();
  const emit = () => {
    const now = Date.now();
    onChange([...byGroup.values()].flat().filter(item => item.until > now));
  };
  const unsubscribers = groups.map(group =>
    onValue(
      ref(db, 'glive/' + group.id),
      snapshot => {
        const value: Record<string, Omit<FriendLocation, keyof Person>> = snapshot.val() ?? {};
        byGroup.set(
          group.id,
          Object.entries(value)
            .filter(([uid, pos]) => uid !== myUid && typeof pos?.latitude === 'number')
            .flatMap(([uid, pos]) => {
              const person = group.members.find(m => m.uid === uid);
              return person ? [{...person, ...pos, groupId: group.id, groupName: group.name}] : [];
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
