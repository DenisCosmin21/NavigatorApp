// Rules test for V2 (usernames, friends, live). Needs: firebase emulators:start --only auth,database
const P = 'navigatorapp-eu-7c42-ff547';
const DB = `http://127.0.0.1:9000`, NS = `ns=${P}-default-rtdb`;
const TS = {'.sv': 'timestamp'};
let fails = 0;
async function signUp(email) {
  const r = await fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake`, {
    method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({email, password: 'secret123', returnSecureToken: true})});
  const j = await r.json(); return {uid: j.localId, token: j.idToken};
}
async function op(user, method, path, body) {
  const r = await fetch(`${DB}/${path}.json?${NS}&auth=${user.token}`, {method, body: body === undefined ? undefined : JSON.stringify(body)});
  return r.status === 200;
}
async function expect(label, want, p) {
  const ok = await p; const pass = ok === want;
  if (!pass) fails++;
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${want ? 'allow' : 'deny '}  ${label}`);
}
const a = await signUp(`a${Date.now()}@t.test`), b = await signUp(`b${Date.now()}@t.test`), x = await signUp(`x${Date.now()}@t.test`);
const claim = (u, name, display) => op(u, 'PATCH', '', {[`usernames/${name}`]: u.uid, [`people/${u.uid}`]: {username: name, displayName: display}});
const sa = Date.now() % 100000;
const an = `ana${sa}`, bn = `bogdan${sa}`, xn = `intrus${sa}`;
await expect('A claims username', true, claim(a, an, 'Ana'));
await expect('B claims username', true, claim(b, bn, 'Bogdan'));
await expect('X claims username', true, claim(x, xn, 'Intrus'));
await expect('X steals A username', false, claim(x, an, 'Fake'));
await expect('bad username (uppercase)', false, op(a, 'PATCH', '', {['usernames/BAD']: a.uid}));
await expect('A changes own username', false, claim(a, `ana2${sa}`, 'Ana'));
await expect('A updates displayName', true, op(a, 'PUT', `people/${a.uid}`, {username: an, displayName: 'Ana P'}));
await expect('lookup B by exact username', true, op(a, 'GET', `usernames/${bn}`));
await expect('list all usernames', false, op(a, 'GET', 'usernames'));
await expect('A sends request to B (+sent)', true, op(a, 'PATCH', '', {[`requests/${b.uid}/${a.uid}`]: {createdAt: TS}, [`sent/${a.uid}/${b.uid}`]: true}));
await expect('A reads own sent list', true, op(a, 'GET', `sent/${a.uid}`));
await expect('X reads A sent list', false, op(x, 'GET', `sent/${a.uid}`));
await expect('A fakes sent without request', false, op(a, 'PUT', `sent/${a.uid}/${x.uid}`, true));
await expect('X forges request as A', false, op(x, 'PUT', `requests/${b.uid}/${a.uid}`, {createdAt: TS}));
await expect('X reads B requests', false, op(x, 'GET', `requests/${b.uid}`));
await expect('B reads own requests', true, op(b, 'GET', `requests/${b.uid}`));
await expect('X befriends B without request', false, op(x, 'PUT', `friends/${x.uid}/${b.uid}`, true));
await expect('B accepts A (atomic, clears sent)', true, op(b, 'PATCH', '', {[`friends/${b.uid}/${a.uid}`]: true, [`friends/${a.uid}/${b.uid}`]: true, [`requests/${b.uid}/${a.uid}`]: null, [`sent/${a.uid}/${b.uid}`]: null}));
await expect('A requests X then cancels', true, op(a, 'PATCH', '', {[`requests/${x.uid}/${a.uid}`]: {createdAt: TS}, [`sent/${a.uid}/${x.uid}`]: true}).then(ok => ok && op(a, 'PATCH', '', {[`requests/${x.uid}/${a.uid}`]: null, [`sent/${a.uid}/${x.uid}`]: null})));
await expect('A re-requests existing friend', false, op(a, 'PUT', `requests/${b.uid}/${a.uid}`, {createdAt: TS}));
await expect('A shares live location', true, op(a, 'PUT', `live/${a.uid}`, {latitude: 44.42, longitude: 26.1, updatedAt: TS, until: Date.now() + 3600000}));
await expect('share longer than 4h', false, op(a, 'PUT', `live/${a.uid}`, {latitude: 44.42, longitude: 26.1, updatedAt: TS, until: Date.now() + 18000000}));
await expect('B (friend) reads A live', true, op(b, 'GET', `live/${a.uid}`));
await expect('X (stranger) reads A live', false, op(x, 'GET', `live/${a.uid}`));
await expect('X writes A live', false, op(x, 'PUT', `live/${a.uid}`, {latitude: 1, longitude: 1, updatedAt: TS, until: Date.now()}));
await expect('A shares 4h (until arrival)', true, op(a, 'PUT', `live/${a.uid}`, {latitude: 44.4, longitude: 26.1, updatedAt: TS, until: Date.now() + 4 * 3600000}));
await expect('A shares on the way (dest + eta)', true, op(a, 'PUT', `live/${a.uid}`, {latitude: 44.4, longitude: 26.1, updatedAt: TS, until: Date.now() + 3600000, dest: 'Bogdan (@b)', eta: Date.now() + 1200000}));
await expect('dest too long', false, op(a, 'PUT', `live/${a.uid}`, {latitude: 44.4, longitude: 26.1, updatedAt: TS, until: Date.now() + 3600000, dest: 'x'.repeat(101)}));
await expect('eta not a number', false, op(a, 'PUT', `live/${a.uid}`, {latitude: 44.4, longitude: 26.1, updatedAt: TS, until: Date.now() + 3600000, eta: 'soon'}));
await expect('unknown live field', false, op(a, 'PUT', `live/${a.uid}`, {latitude: 44.4, longitude: 26.1, updatedAt: TS, until: Date.now() + 3600000, speed: 3}));
await expect('A frees own name without switching', false, op(a, 'DELETE', `usernames/${an}`));
await expect('A switches name but keeps old one', false, op(a, 'PATCH', '', {[`usernames/${an}2`]: a.uid, [`people/${a.uid}/username`]: `${an}2`}));
await expect('X deletes A name', false, op(x, 'PATCH', '', {[`usernames/${an}`]: null}));
await expect('A changes username atomically', true, op(a, 'PATCH', '', {[`usernames/${an}2`]: a.uid, [`usernames/${an}`]: null, [`people/${a.uid}/username`]: `${an}2`}));
await expect('B still sees A as friend after rename', true, op(b, 'GET', `live/${a.uid}`));
await expect('X takes the freed old name', true, op(x, 'PATCH', '', {[`usernames/${an}`]: x.uid, [`usernames/${xn}`]: null, [`people/${x.uid}/username`]: an}));
await expect('A removes B as friend', true, op(a, 'PATCH', '', {[`friends/${a.uid}/${b.uid}`]: null, [`friends/${b.uid}/${a.uid}`]: null}));
await expect('B reads A live after unfriend', false, op(b, 'GET', `live/${a.uid}`));
await expect('A stops sharing', true, op(a, 'DELETE', `live/${a.uid}`));
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
