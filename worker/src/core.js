// V3 push without Blaze: the app reports an event, this decides who gets which notification.
// Nothing is trusted from the request except "what happened": every claim is checked against
// the database (read with admin rights), and repeats are throttled through pushlog/<uid>.
import notify from '../../functions/notify.js';

const MINUTE = 60 * 1000;
/** Minimum gap between two notifications of the same kind from the same sender. */
export const THROTTLE = {request: 10 * MINUTE, live: 5 * MINUTE, sos: 2 * MINUTE, group: 5 * MINUTE, added: 24 * 60 * MINUTE, arrived: 10 * MINUTE, zone: 10 * MINUTE};

const ID = /^[A-Za-z0-9_-]{1,128}$/;
/** Short stable id for a zone name (names can hold characters a database key can't). */
const hash = text => {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return h.toString(36);
};
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/**
 * @param sender uid from a verified ID token
 * @param event {type: 'request', to} | {type: 'live', sos?} | {type: 'group', gid} | {type: 'added', gid} | {type: 'arrived', dest?}
 *   | {type: 'zone', name, enter, gid?}
 * @param ctx {get(path), set(path, value), remove(path), send(token, note) -> 'ok'|'gone'|'error', now(), wait?}
 * @returns {status, sent}
 */
export async function handleEvent(sender, event, ctx) {
  const wait = ctx.wait ?? sleep;
  const type = event && event.type;
  const person = uid => ctx.get('people/' + uid);
  let key;
  let targets;
  let note;

  if (type === 'request') {
    if (!ID.test(event.to || '')) return {status: 400};
    if (!(await ctx.get(`requests/${event.to}/${sender}`))) return {status: 404};
    key = 'request_' + event.to;
    targets = [event.to];
    note = notify.friendRequest(await person(sender));
  } else if (type === 'live') {
    // The native service writes live/<uid> a moment after the app reports the start.
    // For an SOS, an older plain share may still be there: wait for the SOS version.
    const ready = value => value && (!event.sos || value.sos);
    let live = await ctx.get('live/' + sender);
    for (let i = 0; !ready(live) && i < 4; i++) {
      await wait(1500);
      live = await ctx.get('live/' + sender);
    }
    if (!ready(live)) return {status: 404};
    note = notify.liveChange(live.sos ? {} : null, live, await person(sender));
    key = live.sos ? 'sos' : 'live';
    targets = Object.keys((await ctx.get('friends/' + sender)) || {});
  } else if (type === 'arrived') {
    // Nothing to verify beyond "this is my friend list": the sender only reaches their own friends.
    const dest = typeof event.dest === 'string' ? event.dest.trim().slice(0, 60) : '';
    note = notify.arrived(await person(sender), dest);
    key = 'arrived';
    targets = Object.keys((await ctx.get('friends/' + sender)) || {});
  } else if (type === 'zone') {
    // Only while sharing: the people who already see me on the map (my friends, or one group).
    const name = typeof event.name === 'string' ? event.name.trim().slice(0, 40) : '';
    if (!name || typeof event.enter !== 'boolean') return {status: 400};
    if (event.gid !== undefined) {
      if (!ID.test(event.gid || '')) return {status: 400};
      const group = await ctx.get('groups/' + event.gid);
      if (!group || !group.members || !group.members[sender]) return {status: 404};
      if (!(await ctx.get(`glive/${event.gid}/${sender}`))) return {status: 404};
      targets = Object.keys(group.members).filter(uid => uid !== sender);
    } else {
      if (!(await ctx.get('live/' + sender))) return {status: 404};
      targets = Object.keys((await ctx.get('friends/' + sender)) || {});
    }
    note = notify.zone(await person(sender), name, event.enter);
    key = `zone_${event.enter ? 'in' : 'out'}${hash(name)}`;
  } else if (type === 'group' || type === 'added') {
    if (!ID.test(event.gid || '')) return {status: 400};
    const group = await ctx.get('groups/' + event.gid);
    if (!group || !group.members || !group.members[sender]) return {status: 404};
    const others = Object.keys(group.members).filter(uid => uid !== sender);
    if (type === 'added') {
      if (group.owner !== sender) return {status: 403};
      note = notify.addedToGroup(await person(sender), group.name);
    } else {
      let position = await ctx.get(`glive/${event.gid}/${sender}`);
      for (let i = 0; !position && i < 3; i++) {
        await wait(1500);
        position = await ctx.get(`glive/${event.gid}/${sender}`);
      }
      if (!position) return {status: 404};
      note = notify.groupShare(await person(sender), group.name);
    }
    key = `${type}_${event.gid}`;
    targets = others;
  } else {
    return {status: 400};
  }

  const logPath = `pushlog/${sender}/${key}`;
  const last = await ctx.get(logPath);
  const now = ctx.now();
  if (typeof last === 'number' && now - last < THROTTLE[key.split('_')[0]]) return {status: 429, sent: 0};
  await ctx.set(logPath, now);

  let sent = 0;
  for (const uid of new Set(targets)) {
    const tokens = (await ctx.get('tokens/' + uid)) || {};
    for (const token of Object.keys(tokens)) {
      const result = await ctx.send(token, note);
      if (result === 'ok') sent++;
      if (result === 'gone') await ctx.remove(`tokens/${uid}/${token}`);
    }
  }
  return {status: 200, sent};
}
