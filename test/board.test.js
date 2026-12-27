'use strict';
const test = require('node:test');
const assert = require('node:assert');
const B = require('../game/core/board.js');

test('放置合法性：合法、越界、卡槽、重叠', () => {
  const b = B.create(4, 4, [[1, 3]]);
  assert.deepEqual(Array.from(B.fits(b, 'O', 0, 0, 0)), [0, 1, 4, 5]);
  assert.equal(B.fits(b, 'O', 0, 3, 0), null, '越界');
  assert.equal(B.fits(b, 'O', 0, 0, 2), null, '压到卡槽');
  B.place(b, 0, [0, 1, 4, 5]);
  assert.equal(B.fits(b, 'O', 0, 0, 0), null, '与已放重叠');
  assert.deepEqual(Array.from(B.fits(b, 'O', 0, 2, 2)), [10, 11, 14, 15]);
});

test('拿起后格子恢复为空', () => {
  const b = B.create(3, 3, []);
  const cells = B.fits(b, 'I3', 1, 0, 1);
  assert.deepEqual(Array.from(cells), [1, 4, 7]);
  B.place(b, 2, cells);
  assert.equal(B.emptyCount(b), 6);
  B.clear(b, cells);
  assert.equal(B.emptyCount(b), 9);
});

test('全部放下后空格为零', () => {
  const b = B.create(3, 2, []);
  const a = B.fits(b, 'O', 0, 0, 0);
  const c = B.fits(b, 'I2', 1, 0, 2);
  assert.ok(a && c);
  B.place(b, 0, a); B.place(b, 1, c);
  assert.equal(B.emptyCount(b), 0);
});

test('有无可放位置', () => {
  const b = B.create(3, 3, [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1]]);
  assert.equal(B.hasAnyPlacement(b, 'O'), false);
  assert.equal(B.hasAnyPlacement(b, 'I2'), true);
});
