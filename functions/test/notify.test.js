const test = require('node:test');
const assert = require('node:assert');
const n = require('../notify');

const ana = {displayName: 'Ana', username: 'ana'};

test('friend request names the sender', () => {
  assert.match(n.friendRequest(ana).body, /Ana \(@ana\) vrea/);
});

test('live: new share and new SOS notify, updates do not', () => {
  const pos = {latitude: 1, longitude: 2};
  assert.strictEqual(n.liveChange(null, pos, ana).kind, 'live');
  assert.match(n.liveChange(null, {...pos, dest: 'Mall'}, ana).body, /spre Mall/);
  assert.strictEqual(n.liveChange(pos, {...pos, latitude: 3}, ana), null);
  assert.strictEqual(n.liveChange(pos, {...pos, sos: true}, ana).kind, 'sos');
  assert.strictEqual(n.liveChange({...pos, sos: true}, {...pos, sos: true}, ana), null);
  assert.strictEqual(n.liveChange(pos, null, ana), null);
});

test('messages are high-priority data messages', () => {
  const m = n.toMessage('tok', n.liveChange(null, {sos: true}, ana));
  assert.strictEqual(m.android.priority, 'high');
  assert.strictEqual(m.data.kind, 'sos');
  assert.ok(!m.notification);
});
