// The production path end to end, with Google (keys, OAuth, database, FCM) simulated by a fake fetch.
import assert from 'node:assert/strict';
import test from 'node:test';

import worker, {verifyIdToken} from '../src/index.js';

const PROJECT = 'navigatorapp-eu-7c42-ff547';
const enc = new TextEncoder();
const b64url = bytes => Buffer.from(bytes).toString('base64url');
const algo = {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1])};

const firebaseKeys = await crypto.subtle.generateKey(algo, true, ['sign', 'verify']);
const accountKeys = await crypto.subtle.generateKey(algo, true, ['sign', 'verify']);
const jwk = {...(await crypto.subtle.exportKey('jwk', firebaseKeys.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig'};
const pkcs8 = Buffer.from(await crypto.subtle.exportKey('pkcs8', accountKeys.privateKey)).toString('base64');
const account = {client_email: 'push@test.iam.gserviceaccount.com', private_key: `-----BEGIN PRIVATE KEY-----\n${pkcs8}\n-----END PRIVATE KEY-----\n`};

async function idToken(claims, key = firebaseKeys.privateKey) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(enc.encode(JSON.stringify({alg: 'RS256', kid: 'k1'})));
  const body = b64url(enc.encode(JSON.stringify({
    aud: PROJECT, iss: 'https://securetoken.google.com/' + PROJECT, iat: now, exp: now + 3600, sub: 'ana', ...claims,
  })));
  return `${head}.${body}.${b64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(head + '.' + body)))}`;
}

const db = {
  people: {ana: {displayName: 'Ana'}},
  requests: {bogdan: {ana: {createdAt: 1}}},
  tokens: {bogdan: {'device-1': true}},
};
const calls = [];
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  calls.push({url, init});
  if (url.includes('/jwk/securetoken')) return Response.json({keys: [jwk]});
  if (url === 'https://oauth2.googleapis.com/token') {
    const assertion = new URLSearchParams(init.body).get('assertion').split('.');
    const ok = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5', accountKeys.publicKey, Buffer.from(assertion[2], 'base64url'), enc.encode(assertion[0] + '.' + assertion[1]),
    );
    const claims = JSON.parse(Buffer.from(assertion[1], 'base64url'));
    assert.ok(ok, 'service-account JWT signature');
    assert.equal(claims.iss, account.client_email);
    assert.match(claims.scope, /firebase\.messaging/);
    return Response.json({access_token: 'ya29.test', expires_in: 3600});
  }
  if (url.includes('firebasedatabase.app/')) {
    assert.equal(init.headers.Authorization, 'Bearer ya29.test');
    const path = url.split('firebasedatabase.app/')[1].replace(/\.json$/, '').split('/');
    if (init.method === 'GET') return Response.json(path.reduce((node, key) => node?.[key], db) ?? null);
    let node = db;
    for (const key of path.slice(0, -1)) node = node[key] ??= {};
    if (init.method === 'PUT') node[path.at(-1)] = JSON.parse(init.body);
    else delete node[path.at(-1)];
    return Response.json(null);
  }
  if (url.startsWith('https://fcm.googleapis.com/')) return Response.json({name: 'sent'});
  throw new Error('unexpected fetch ' + url);
};

const env = {SERVICE_ACCOUNT: JSON.stringify(account)};
const post = (token, body) =>
  worker.fetch(new Request('https://x.workers.dev/notify', {method: 'POST', headers: {authorization: 'Bearer ' + token}, body: JSON.stringify(body)}), env);

test('ID tokens: genuine accepted, forged / wrong project / expired refused', async () => {
  assert.equal(await verifyIdToken(await idToken({})), 'ana');
  const other = await crypto.subtle.generateKey(algo, true, ['sign', 'verify']);
  assert.equal(await verifyIdToken(await idToken({}, other.privateKey)), null);
  assert.equal(await verifyIdToken(await idToken({aud: 'someone-else'})), null);
  assert.equal(await verifyIdToken(await idToken({exp: 1})), null);
  const [h, b, s] = (await idToken({})).split('.');
  const tampered = b64url(enc.encode(JSON.stringify({...JSON.parse(Buffer.from(b, 'base64url')), sub: 'bogdan'})));
  assert.equal(await verifyIdToken(`${h}.${tampered}.${s}`), null);
  const none = b64url(enc.encode(JSON.stringify({alg: 'none'})));
  assert.equal(await verifyIdToken(`${none}.${b}.`), null);
});

test('friend request end to end: notification sent to FCM', async () => {
  const response = await post(await idToken({}), {type: 'request', to: 'bogdan'});
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {sent: 1});
  const fcm = calls.find(c => c.url.startsWith('https://fcm.googleapis.com/'));
  const message = JSON.parse(fcm.init.body).message;
  assert.equal(message.token, 'device-1');
  assert.equal(message.data.title, 'Cerere de prietenie');
  assert.equal(typeof db.pushlog.ana.request_bogdan, 'number');
});

test('without a valid login nothing happens', async () => {
  assert.equal((await post('junk', {type: 'request', to: 'bogdan'})).status, 401);
  const get = await worker.fetch(new Request('https://x.workers.dev/notify'), env);
  assert.equal(get.status, 404);
});
