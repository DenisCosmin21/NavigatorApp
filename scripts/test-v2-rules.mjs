// Rules test for V2/V3 (usernames, friends, live, groups, SOS). Needs: firebase emulators:start --only auth,database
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
await expect('A shares the route ahead (path)', true, op(a, 'PUT', `live/${a.uid}`, {latitude: 44.4, longitude: 26.1, updatedAt: TS, until: Date.now() + 3600000, dest: 'Acasă', path: '44.40000,26.10000;44.41000,26.11000'}));
await expect('path too long', false, op(a, 'PUT', `live/${a.uid}`, {latitude: 44.4, longitude: 26.1, updatedAt: TS, until: Date.now() + 3600000, path: 'x'.repeat(4001)}));
await expect('path not a string', false, op(a, 'PUT', `live/${a.uid}`, {latitude: 44.4, longitude: 26.1, updatedAt: TS, until: Date.now() + 3600000, path: 5}));
await expect('dest too long', false, op(a, 'PUT', `live/${a.uid}`, {latitude: 44.4, longitude: 26.1, updatedAt: TS, until: Date.now() + 3600000, dest: 'x'.repeat(101)}));
await expect('eta not a number', false, op(a, 'PUT', `live/${a.uid}`, {latitude: 44.4, longitude: 26.1, updatedAt: TS, until: Date.now() + 3600000, eta: 'soon'}));
await expect('unknown live field', false, op(a, 'PUT', `live/${a.uid}`, {latitude: 44.4, longitude: 26.1, updatedAt: TS, until: Date.now() + 3600000, speed: 3}));
await expect('A frees own name without switching', false, op(a, 'DELETE', `usernames/${an}`));
await expect('A switches name but keeps old one', false, op(a, 'PATCH', '', {[`usernames/${an}2`]: a.uid, [`people/${a.uid}/username`]: `${an}2`}));
await expect('X deletes A name', false, op(x, 'PATCH', '', {[`usernames/${an}`]: null}));
await expect('A changes username atomically', true, op(a, 'PATCH', '', {[`usernames/${an}2`]: a.uid, [`usernames/${an}`]: null, [`people/${a.uid}/username`]: `${an}2`}));
await expect('B still sees A as friend after rename', true, op(b, 'GET', `live/${a.uid}`));
await expect('X takes the freed old name', true, op(x, 'PATCH', '', {[`usernames/${an}`]: x.uid, [`usernames/${xn}`]: null, [`people/${x.uid}/username`]: an}));
// V3 stage 3: SOS flag, groups (outing with several friends, all on one map)
await expect('A shares with SOS flag', true, op(a, 'PUT', `live/${a.uid}`, {latitude: 44.4, longitude: 26.1, updatedAt: TS, until: Date.now() + 3600000, sos: true}));
await expect('SOS flag not boolean', false, op(a, 'PUT', `live/${a.uid}`, {latitude: 44.4, longitude: 26.1, updatedAt: TS, until: Date.now() + 3600000, sos: 'yes'}));
const c = await signUp(`c${Date.now()}@t.test`), cn = `cris${sa}`;
await claim(c, cn, 'Cris');
await op(a, 'PATCH', '', {[`requests/${c.uid}/${a.uid}`]: {createdAt: TS}, [`sent/${a.uid}/${c.uid}`]: true});
await op(c, 'PATCH', '', {[`friends/${c.uid}/${a.uid}`]: true, [`friends/${a.uid}/${c.uid}`]: true, [`requests/${c.uid}/${a.uid}`]: null, [`sent/${a.uid}/${c.uid}`]: null});
const g = `g${sa}`, group = (owner, members) => ({name: 'Ieșire', owner, createdAt: TS, members: Object.fromEntries(members.map(m => [m, true]))});
await expect('A creates group with non-friend X', false, op(a, 'PATCH', '', {[`groups/${g}x`]: group(a.uid, [a.uid, x.uid]), [`myGroups/${a.uid}/${g}x`]: true}));
await expect('X creates group as A', false, op(x, 'PUT', `groups/${g}y`, group(a.uid, [a.uid])));
await expect('A creates group with B and C', true, op(a, 'PATCH', '', {[`groups/${g}`]: group(a.uid, [a.uid, b.uid, c.uid]), [`myGroups/${a.uid}/${g}`]: true, [`myGroups/${b.uid}/${g}`]: true, [`myGroups/${c.uid}/${g}`]: true}));
await expect('B reads the group', true, op(b, 'GET', `groups/${g}`));
await expect('X reads the group', false, op(x, 'GET', `groups/${g}`));
await expect('B reads own group list', true, op(b, 'GET', `myGroups/${b.uid}`));
await expect('A adds group to X list', false, op(a, 'PUT', `myGroups/${x.uid}/${g}`, true));
await expect('B shares in the group', true, op(b, 'PUT', `glive/${g}/${b.uid}`, {latitude: 44.4, longitude: 26.1, updatedAt: TS, until: Date.now() + 3600000}));
await expect('B shares the group route ahead', true, op(b, 'PUT', `glive/${g}/${b.uid}`, {latitude: 44.4, longitude: 26.1, updatedAt: TS, until: Date.now() + 3600000, dest: 'Munte', path: '44.40000,26.10000;44.41000,26.11000'}));
await expect('C (not B friend) sees B in group', true, op(c, 'GET', `glive/${g}`));
await expect('X reads group positions', false, op(x, 'GET', `glive/${g}`));
await expect('B writes C group position', false, op(b, 'PUT', `glive/${g}/${c.uid}`, {latitude: 1, longitude: 1, updatedAt: TS, until: Date.now()}));
await expect('X writes into the group', false, op(x, 'PUT', `glive/${g}/${x.uid}`, {latitude: 1, longitude: 1, updatedAt: TS, until: Date.now()}));
await expect('B renames the group', false, op(b, 'PUT', `groups/${g}/name`, 'Al meu'));
await expect('A (owner) leaves own group', false, op(a, 'DELETE', `groups/${g}/members/${a.uid}`));
await expect('B leaves the group', true, op(b, 'PATCH', '', {[`groups/${g}/members/${b.uid}`]: null, [`myGroups/${b.uid}/${g}`]: null, [`glive/${g}/${b.uid}`]: null}));
await expect('B reads group positions after leaving', false, op(b, 'GET', `glive/${g}`));
await expect('A deletes the group', true, op(a, 'PATCH', '', {[`groups/${g}`]: null, [`glive/${g}`]: null, [`myGroups/${a.uid}/${g}`]: null, [`myGroups/${c.uid}/${g}`]: null}));
await expect('C reads deleted group', false, op(c, 'GET', `groups/${g}`));
// V3 stage 4: public tracking link shared/<uid>/<token> (readable by anyone with the link)
const tok = 'Tk' + 'x'.repeat(30);
const linkBody = {latitude: 44.4, longitude: 26.1, updatedAt: TS, until: Date.now() + 3600000, name: 'Ana', eta: Date.now() + 600000, dest: 'Acasă'};
await expect('A publishes a link', true, op(a, 'PUT', `shared/${a.uid}/${tok}`, linkBody));
await expect('anyone reads the link', true, fetch(`${DB}/shared/${a.uid}/${tok}.json?${NS}`).then(r => r.status === 200));
await expect('nobody lists the links', false, fetch(`${DB}/shared/${a.uid}.json?${NS}`).then(r => r.status === 200));
await expect('X lists the links', false, op(x, 'GET', `shared/${a.uid}`));
await expect('X writes into A link', false, op(x, 'PUT', `shared/${a.uid}/${tok}`, linkBody));
await expect('link token too short', false, op(a, 'PUT', `shared/${a.uid}/short`, linkBody));
await expect('link without name', false, op(a, 'PUT', `shared/${a.uid}/${tok}`, {...linkBody, name: undefined}));
await expect('link unknown field', false, op(a, 'PUT', `shared/${a.uid}/${tok}`, {...linkBody, phone: '07'}));
await expect('A removes the link', true, op(a, 'DELETE', `shared/${a.uid}/${tok}`));
// V3 stage 4: push tokens, private to their owner
const fcm = 'fcmTok:' + 'y'.repeat(40);
await expect('A registers a push token', true, op(a, 'PUT', `tokens/${a.uid}/${fcm}`, true));
await expect('X reads A tokens', false, op(x, 'GET', `tokens/${a.uid}`));
await expect('X adds a token for A', false, op(x, 'PUT', `tokens/${a.uid}/${fcm}2`, true));
await expect('token value not true', false, op(a, 'PUT', `tokens/${a.uid}/${fcm}`, 'x'));
await expect('A removes own token', true, op(a, 'DELETE', `tokens/${a.uid}/${fcm}`));
await expect('A removes B as friend', true, op(a, 'PATCH', '', {[`friends/${a.uid}/${b.uid}`]: null, [`friends/${b.uid}/${a.uid}`]: null}));
await expect('B reads A live after unfriend', false, op(b, 'GET', `live/${a.uid}`));
await expect('A stops sharing', true, op(a, 'DELETE', `live/${a.uid}`));
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
