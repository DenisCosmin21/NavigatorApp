// V3: push notifications. Realtime Database triggers -> FCM to the people concerned.
// Devices register under tokens/<uid>/<token> (see database.rules.json).
const {initializeApp} = require('firebase-admin/app');
const {getDatabase} = require('firebase-admin/database');
const {getMessaging} = require('firebase-admin/messaging');
const {onValueCreated, onValueWritten} = require('firebase-functions/v2/database');
const logger = require('firebase-functions/logger');
const notify = require('./notify');

initializeApp();
// The database lives in europe-west1; triggers must run there. The local emulator treats every
// database as us-central1, so functions/.env.local (read only by the emulator) overrides it.
const REGION = process.env.NAVIGATOR_TRIGGER_REGION || 'europe-west1';
const OPTS = {instance: 'navigatorapp-eu-7c42-ff547-default-rtdb', region: REGION};
const db = () => getDatabase();

async function person(uid) {
  return (await db().ref('people/' + uid).get()).val();
}

/** Sends a note to every device of these users and forgets tokens FCM rejects. */
async function send(uids, note) {
  const targets = [];
  for (const uid of new Set(uids)) {
    const tokens = (await db().ref('tokens/' + uid).get()).val() || {};
    for (const token of Object.keys(tokens)) targets.push({uid, token});
  }
  if (!targets.length || !note) return 0;
  if (process.env.FUNCTIONS_EMULATOR === 'true' && !process.env.SEND_FROM_EMULATOR) {
    logger.info('push (emulator, not sent)', {to: targets.map(t => t.uid), note});
    return targets.length;
  }
  const result = await getMessaging().sendEach(targets.map(t => notify.toMessage(t.token, note)));
  await Promise.all(
    result.responses.map((r, i) => {
      const code = r.error && r.error.code;
      if (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token') {
        return db().ref(`tokens/${targets[i].uid}/${targets[i].token}`).remove();
      }
      return null;
    }),
  );
  return result.successCount;
}

exports.onFriendRequest = onValueCreated({...OPTS, ref: '/requests/{to}/{from}'}, async event => {
  const {to, from} = event.params;
  await send([to], notify.friendRequest(await person(from)));
});

exports.onLiveShare = onValueWritten({...OPTS, ref: '/live/{uid}'}, async event => {
  const {uid} = event.params;
  const note = notify.liveChange(event.data.before.val(), event.data.after.val(), null);
  if (!note) return;
  const [me, friends] = await Promise.all([person(uid), db().ref('friends/' + uid).get()]);
  await send(Object.keys(friends.val() || {}), notify.liveChange(event.data.before.val(), event.data.after.val(), me));
});

exports.onGroupShare = onValueCreated({...OPTS, ref: '/glive/{gid}/{uid}'}, async event => {
  const {gid, uid} = event.params;
  const group = (await db().ref('groups/' + gid).get()).val();
  if (!group) return;
  const others = Object.keys(group.members || {}).filter(m => m !== uid);
  await send(others, notify.groupShare(await person(uid), group.name));
});

exports.onAddedToGroup = onValueCreated({...OPTS, ref: '/myGroups/{uid}/{gid}'}, async event => {
  const {uid, gid} = event.params;
  const group = (await db().ref('groups/' + gid).get()).val();
  if (!group || group.owner === uid) return;
  await send([uid], notify.addedToGroup(await person(group.owner), group.name));
});
