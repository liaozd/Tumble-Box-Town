'use strict';
const test = require('node:test');
const assert = require('node:assert');
const P = require('../game/core/progress.js');
const { LEVELS } = require('../game/core/levels.js');

function mem() {
  const m = {};
  return { get: (k) => (k in m ? m[k] : null), set: (k, v) => { m[k] = v; } };
}

test('首次进入仅第 1 单可玩', () => {
  const p = P.load(mem());
  assert.equal(P.isUnlocked(p, 0), true);
  assert.equal(P.isUnlocked(p, 1), false);
});

test('完成第 n 单解锁第 n+1 单', () => {
  const p = P.fresh();
  P.recordResult(p, LEVELS[2], 2, 3);
  assert.equal(P.isUnlocked(p, 3), true);
  assert.equal(P.isUnlocked(p, 4), false);
  P.recordResult(p, LEVELS[9], 9, 1);
  assert.equal(p.unlocked, 9, '最后一单之后不越界');
});

test('重玩得低星仍保留高星', () => {
  const p = P.fresh();
  P.recordResult(p, LEVELS[0], 0, 3);
  assert.equal(P.recordResult(p, LEVELS[0], 0, 1), 3);
  assert.equal(P.starsOf(p, LEVELS[0]), 3);
});

test('退出再进入：进度保留', () => {
  const s = mem();
  const p = P.load(s);
  P.recordResult(p, LEVELS[0], 0, 2);
  P.recordResult(p, LEVELS[1], 1, 3);
  P.setSound(p, false);
  P.save(s, p);
  const q = P.load(s);
  assert.equal(q.unlocked, 2);
  assert.deepEqual(q.stars, { o01: 2, o02: 3 });
  assert.equal(q.sound, false);
});

test('读到未知版本或坏数据时重置', () => {
  const bad = { get: () => '{"version":99,"unlocked":5}', set: () => {} };
  assert.equal(P.load(bad).unlocked, 0);
  const broken = { get: () => 'not json', set: () => {} };
  assert.equal(P.load(broken).unlocked, 0);
  const throwing = { get: () => { throw new Error('nope'); }, set: () => {} };
  assert.equal(P.load(throwing).unlocked, 0);
});
