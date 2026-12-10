// Dev helper: a second user ("bogdan") on the Firebase emulators, for manual V2 tests.
// node scripts/v2-friend-bot.mjs create | accept <username> | share <lat> <lng> | state
import {readFileSync, writeFileSync} from 'node:fs';
const P = 'navigatorapp-eu-7c42-ff547', NS = `ns=${P}-default-rtdb`, DB = 'http://127.0.0.1:9000';
const STATE = process.env.BOT_STATE || 'bot-state.json';
const db = (path, method = 'GET', body, token) =>
  fetch(`${DB}/${path}.json?${NS}${token ? '&auth=' + token : ''}`, {method, body: body && JSON.stringify(body)})
    .then(async r => ({status: r.status, body: await r.json()}));
const [cmd, ...args] = process.argv.slice(2);
if (cmd === 'create') {
  const r = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake', {
    method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({email: 'bogdan@local.test', password: 'secret123', returnSecureToken: true})});
  const j = await r.json();
  writeFileSync(STATE, JSON.stringify({uid: j.localId, token: j.idToken}));
  console.log(await db('', 'PATCH', {['usernames/bogdan']: j.localId, [`people/${j.localId}`]: {username: 'bogdan', displayName: 'Bogdan'}}, j.idToken));
} else {
  const me = JSON.parse(readFileSync(STATE, 'utf8'));
  if (cmd === 'accept') {
    const other = (await db(`usernames/${args[0]}`, 'GET', undefined, me.token)).body;
    console.log(await db('', 'PATCH', {[`friends/${me.uid}/${other}`]: true, [`friends/${other}/${me.uid}`]: true, [`requests/${me.uid}/${other}`]: null}, me.token));
  } else if (cmd === 'share') {
    console.log(await db(`live/${me.uid}`, 'PUT', {latitude: +args[0], longitude: +args[1], updatedAt: {'.sv': 'timestamp'}, until: Date.now() + 3500000}, me.token));
  } else {
    console.log(JSON.stringify((await db('', 'GET', undefined, 'owner')).body ?? (await fetch(`${DB}/.json?${NS}`, {headers: {Authorization: 'Bearer owner'}}).then(r => r.json())), null, 1));
  }
}
