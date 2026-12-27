'use strict';
const test = require('node:test');
const assert = require('node:assert');
const M = require('../game/core/mask.js');

test('圆形量化结果关于中心对称，且是一个圆而不是方块', () => {
  const c = M.fromShape('circle', { d: 120 });
  assert.equal(c.w, c.h);
  for (let y = 0; y < c.h; y++) {
    for (let x = 0; x < c.w; x++) {
      const v = M.get(c, x, y);
      assert.equal(M.get(c, c.w - 1 - x, y), v, '左右对称');
      assert.equal(M.get(c, x, c.h - 1 - y), v, '上下对称');
    }
  }
  // 四个角是空的，中心是实的
  assert.equal(M.get(c, 0, 0), 0);
  assert.equal(M.get(c, c.w - 1, 0), 0);
  assert.equal(M.get(c, c.w >> 1, c.h >> 1), 1);
  // 实心格数接近圆面积
  const area = Math.PI * 60 * 60;
  const covered = M.count(c) * M.CELL * M.CELL;
  assert.ok(covered > area * 0.9 && covered < area * 1.1, '覆盖面积 ' + covered + '，圆面积 ' + Math.round(area));
});

test('任一掩码旋转四次回到原样，旋转一次宽高互换', () => {
  [M.fromShape('circle', { d: 90 }), M.fromShape('capsule', { w: 230, h: 62 }), M.fromShape('rect', { w: 150, h: 38 })].forEach((m) => {
    const r1 = M.rotateCW(m);
    assert.equal(r1.w, m.h);
    assert.equal(r1.h, m.w);
    let r = m;
    for (let i = 0; i < 4; i++) r = M.rotateCW(r);
    assert.deepEqual(Array.from(r.words), Array.from(m.words));
    assert.equal(M.count(r1), M.count(m));
  });
  // 四个朝向互不相同（非正方形）
  const cap = M.fromShape('capsule', { w: 230, h: 62 });
  const oris = M.orientations(cap).map((m) => Array.from(m.words).join(','));
  assert.equal(new Set(oris.slice(0, 2)).size, 2);
});

test('重叠的掩码与运算非零，分开的掩码与运算为零', () => {
  const a = M.fromShape('rect', { w: 60, h: 60 });
  assert.equal(M.collides(a, 0, 0, a, 4, 4), true);
  assert.ok(M.overlapCount(a, 0, 0, a, 4, 4) > 0);
  assert.equal(M.collides(a, 0, 0, a, a.w, 0), false, '紧挨着不算重叠');
  assert.equal(M.overlapCount(a, 0, 0, a, 20, 20), 0);
});

test('从透明通道量化：左半透明、右半不透明', () => {
  const data = [];
  for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) data.push(x < 5 ? 0 : 255);
  const m = M.fromAlpha(10, 10, (x, y) => data[y * 10 + x]);
  assert.equal(M.count(m), 50);
  for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) assert.equal(M.get(m, x, y), x < 5 ? 0 : 1);
});

test('边缘格数、写入与擦除、横向合并', () => {
  const r = M.fromShape('rect', { w: 36, h: 36 });
  assert.ok(M.edgeCount(r) > 0 && M.edgeCount(r) < M.count(r));
  const board = M.create(12, 12);
  M.blit(board, r, 2, 3);
  assert.equal(M.count(board), M.count(r));
  M.erase(board, r, 2, 3);
  assert.equal(M.count(board), 0);
  M.blit(board, r, 0, 0);
  const runs = M.runs(board);
  assert.equal(runs.length, r.h, '每行一条');
  assert.deepEqual(runs[0], [0, 0, r.w]);
});
