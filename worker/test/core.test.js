import assert from 'node:assert/strict';
import test from 'node:test';

import {handleEvent} from '../src/core.js';

function fakeDb(data) {
  const sent = [];
  const at = path => path.split('/').reduce((node, key) => (node == null ? undefined : node[key]), data);
  const ctx = {
    get: async path => at(path) ?? null,
    set: async (path, value) => {
      const keys = path.split('/');
      let node = data;
      for (const key of keys.slice(0, -1)) node = node[key] ??= {};
      node[keys.at(-1)] = value;
    },
    remove: async path => {
      const keys = path.split('/');
      delete keys.slice(0, -1).reduce((node, key) => node[key], data)[keys.at(-1)];
    },
    send: async (token, note) => {
      sent.push({token, title: note.title});
      return token === 'dead' ? 'gone' : 'ok';
    },
    now: () => 1_000_000,
    wait: async () => {},
  };
  return {ctx, sent, data};
}

const base = () => ({
  people: {a: {displayName: 'Ana', username: 'ana'}, b: {displayName: 'Bogdan'}, c: {displayName: 'Cris'}},
  friends: {a: {b: true, c: true}},
  tokens: {b: {tb: true}, c: {tc: true, dead: true}},
});

test('friend request: only if it exists, then throttled', async () => {
  const {ctx, sent, data} = fakeDb(base());
  assert.equal((await handleEvent('a', {type: 'request', to: 'b'}, ctx)).status, 404);
  data.requests = {b: {a: {createdAt: 1}}};
  assert.deepEqual(await handleEvent('a', {type: 'request', to: 'b'}, ctx), {status: 200, sent: 1});
  assert.match(sent[0].title, /Cerere de prietenie/);
  assert.equal((await handleEvent('a', {type: 'request', to: 'b'}, ctx)).status, 429);
});

test('live and SOS go to friends; dead tokens are forgotten', async () => {
  const {ctx, sent, data} = fakeDb(base());
  assert.equal((await handleEvent('a', {type: 'live'}, ctx)).status, 404);
  data.live = {a: {latitude: 1, longitude: 2, dest: 'Piața Romană'}};
  assert.deepEqual(await handleEvent('a', {type: 'live'}, ctx), {status: 200, sent: 2});
  assert.match(sent[0].title, /Ana îți arată locația/);
  assert.equal(data.tokens.c.dead, undefined);
  assert.equal((await handleEvent('a', {type: 'live', sos: true}, ctx)).status, 404);
  data.live.a.sos = true;
  const sos = await handleEvent('a', {type: 'live', sos: true}, ctx);
  assert.equal(sos.status, 200);
  assert.match(sent.at(-1).title, /^SOS/);
});

test('groups: only members share, only the owner announces', async () => {
  const {ctx, sent, data} = fakeDb(base());
  data.groups = {g1: {name: 'Munte', owner: 'a', members: {a: true, b: true, c: true}}};
  assert.equal((await handleEvent('b', {type: 'added', gid: 'g1'}, ctx)).status, 403);
  assert.equal((await handleEvent('x', {type: 'group', gid: 'g1'}, ctx)).status, 404);
  assert.deepEqual(await handleEvent('a', {type: 'added', gid: 'g1'}, ctx), {status: 200, sent: 2});
  data.glive = {g1: {b: {latitude: 1, longitude: 2}}};
  assert.deepEqual(await handleEvent('b', {type: 'group', gid: 'g1'}, ctx), {status: 200, sent: 1});
  assert.match(sent.at(-1).title, /Bogdan partajează/);
});

test('rejects bad input', async () => {
  const {ctx} = fakeDb(base());
  assert.equal((await handleEvent('a', {type: 'request', to: '../x'}, ctx)).status, 400);
  assert.equal((await handleEvent('a', {type: 'nope'}, ctx)).status, 400);
  assert.equal((await handleEvent('a', null, ctx)).status, 400);
});

test('arrived: friends are told once, repeats are throttled', async () => {
  const {ctx, sent} = fakeDb(base());
  assert.deepEqual(await handleEvent('a', {type: 'arrived', dest: 'Acasă'}, ctx), {status: 200, sent: 2});
  assert.match(sent.at(-1).title, /Ana a ajuns/);
  assert.equal((await handleEvent('a', {type: 'arrived', dest: 'Acasă'}, ctx)).status, 429);
  // Someone with no friends reaches nobody.
  assert.deepEqual(await handleEvent('b', {type: 'arrived'}, ctx), {status: 200, sent: 0});
});

test('zone: only while sharing, to who sees me, throttled per place and direction', async () => {
  const {ctx, sent, data} = fakeDb(base());
  assert.equal((await handleEvent('a', {type: 'zone', name: 'Acasă', enter: true}, ctx)).status, 404);
  data.live = {a: {latitude: 1, longitude: 2}};
  assert.equal((await handleEvent('a', {type: 'zone', name: '', enter: true}, ctx)).status, 400);
  assert.equal((await handleEvent('a', {type: 'zone', name: 'Acasă'}, ctx)).status, 400);
  assert.deepEqual(await handleEvent('a', {type: 'zone', name: 'Acasă', enter: true}, ctx), {status: 200, sent: 2});
  assert.match(sent.at(-1).title, /Ana a ajuns la Acasă/);
  assert.equal((await handleEvent('a', {type: 'zone', name: 'Acasă', enter: true}, ctx)).status, 429);
  assert.deepEqual(await handleEvent('a', {type: 'zone', name: 'Acasă', enter: false}, ctx), {status: 200, sent: 2});
  assert.match(sent.at(-1).title, /Ana a plecat de la Acasă/);
  // Groups: members only, and only while sharing with that group.
  data.groups = {g1: {name: 'Munte', owner: 'a', members: {a: true, b: true}}};
  assert.equal((await handleEvent('a', {type: 'zone', name: 'Birou', enter: true, gid: 'g1'}, ctx)).status, 404);
  data.glive = {g1: {a: {latitude: 1, longitude: 2}}};
  assert.deepEqual(await handleEvent('a', {type: 'zone', name: 'Birou', enter: true, gid: 'g1'}, ctx), {status: 200, sent: 1});
  assert.equal((await handleEvent('c', {type: 'zone', name: 'Birou', enter: true, gid: 'g1'}, ctx)).status, 404);
});
