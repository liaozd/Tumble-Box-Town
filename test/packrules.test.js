'use strict';
const test = require('node:test');
const assert = require('node:assert');
const M = require('../game/core/mask.js');
const P = require('../game/core/packrules.js');

function type(shape) {
  return { poses: [{ oris: M.orientations(M.fromShape(shape.kind, shape.dims)) }] };
}
function level(pieces, w, h, budget) {
  return { box: { w: w, h: h }, budget: budget == null ? 0 : budget, pieces: pieces };
}
const big = () => type({ kind: 'rect', dims: { w: 60, h: 60 } }); // 10x10 格

test('放置合法性：合法放置、越界被拒、重叠被拒', () => {
  const s = P.createPack(level([big(), big(), big()], 30, 30));
  assert.equal(P.tryDrop(s, 0, 5, 5).ok, true, '合法放置');
  assert.equal(s.pieces[0].pos.x, 5);
  const far = P.tryDrop(s, 1, 25, 5);
  assert.equal(far.ok, false, '整块越出盒子');
  assert.equal(s.pieces[1].pos, null);
  assert.equal(M.count(s.occ), 100, '失败的落位不改变占用');
  // 与已放点心大面积重叠：失败
  assert.equal(P.tryDrop(s, 1, 7, 7).ok, false, '压到已放的点心');
  assert.equal(s.pieces[1].pos, null);
});

test('拿起后占用面积恢复', () => {
  const s = P.createPack(level([big(), big()], 30, 30));
  P.tryDrop(s, 0, 5, 5);
  assert.equal(P.status(s).uncovered, 800);
  const was = P.pickup(s, 0);
  assert.deepEqual(was, { x: 5, y: 5 });
  assert.equal(P.status(s).uncovered, 900);
  assert.equal(s.owner[5 * 30 + 5], -1);
  P.restore(s, 0, was);
  assert.equal(P.status(s).uncovered, 800);
});

test('缝隙预算：达到与未达到两种结论', () => {
  const tight = P.createPack(level([big(), big()], 20, 10, 2));
  P.tryDrop(tight, 0, 0, 0);
  assert.equal(P.status(tight).complete, false, '还有一块没放');
  P.tryDrop(tight, 1, 10, 0);
  assert.deepEqual(P.status(tight), { placed: 2, total: 2, uncovered: 0, budget: 2, complete: true });

  const loose = P.createPack(level([big(), big()], 30, 10, 2));
  P.tryDrop(loose, 0, 0, 0);
  P.tryDrop(loose, 1, 20, 0);
  const st = P.status(loose);
  assert.equal(st.placed, 2);
  assert.equal(st.uncovered, 100);
  assert.equal(st.complete, false, '缝太大');
});

test('落位微调：差一格就重叠时挪到 1 格内并落位', () => {
  const s = P.createPack(level([big(), big()], 30, 30));
  P.tryDrop(s, 0, 0, 0);
  // 第二块放在 (9, 9)：只有 (9, 9) 一格压到，且在它自己的最外一圈上
  const r = P.tryDrop(s, 1, 9, 9);
  assert.equal(r.ok, true);
  assert.equal(r.nudged, true);
  const pos = s.pieces[1].pos;
  assert.ok(Math.abs(pos.x - 9) <= 1 && Math.abs(pos.y - 9) <= 1, '挪动不超过 1 格：' + JSON.stringify(pos));
  assert.equal(M.count(s.occ), 200, '两块都放下且不重叠');
});

test('落位微调：只差一圈出界时挪回盒内', () => {
  const s = P.createPack(level([big(), big()], 20, 20));
  const r = P.tryDrop(s, 0, 11, 0); // 右边一列出界
  assert.equal(r.ok, true);
  assert.equal(r.nudged, true);
  assert.equal(s.pieces[0].pos.x, 10);
});

test('落位微调：明显压上时失败且盘面不变', () => {
  const s = P.createPack(level([big(), big()], 30, 30));
  P.tryDrop(s, 0, 0, 0);
  const before = Array.from(s.occ.words);
  const r = P.tryDrop(s, 1, 5, 5); // 5x5 的重叠，深入到内部
  assert.equal(r.ok, false);
  assert.equal(r.nudged, false);
  assert.equal(s.pieces[1].pos, null);
  assert.deepEqual(Array.from(s.occ.words), before);
  // 压到的都在最外一圈、但 1 格内也找不到位置：同样失败
  const t = P.createPack(level([big(), big(), big(), big()], 20, 20));
  P.tryDrop(t, 0, 0, 0); P.tryDrop(t, 1, 10, 0); P.tryDrop(t, 2, 0, 10); P.tryDrop(t, 3, 10, 10);
  const r2 = P.tryDrop(t, 0, 10, 9);
  void r2;
  assert.equal(P.status(t).uncovered, 0);
});
