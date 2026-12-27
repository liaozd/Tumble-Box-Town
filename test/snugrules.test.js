'use strict';
const test = require('node:test');
const assert = require('node:assert');
const M = require('../game/core/mask.js');
const N = require('../game/core/snugrules.js');
const S2 = require('../game/core/shapes2.js');

const T = S2.TYPES;

test('压边：可见边缘重叠但碰撞轮廓不重叠时落位成功', () => {
  const s = N.createStudio({ w: 40, h: 40 });
  const a = N.addPiece(s, T.midRound); // 圆饼 12 格见方
  assert.equal(N.tryDrop(s, a, 0, 0).ok, true);
  const b = N.addPiece(s, T.midRound);
  // 相距 10 格（两件的碰撞轮廓各内收 1 格）：可见轮廓相交（压边），碰撞轮廓不相交
  const r = N.tryDrop(s, b, 10, 0);
  assert.equal(r.ok, true, '压边落位');
  const overlapVis = M.overlapCount(N.visOf(a), 0, 0, N.visOf(b), 10, 0);
  assert.ok(overlapVis > 0, '可见轮廓确实有压边重叠：' + overlapVis);
  const overlapCol = M.overlapCount(N.colOf(a), 0, 0, N.colOf(b), 10, 0);
  assert.equal(overlapCol, 0, '碰撞轮廓不重叠');
});

test('碰撞轮廓重叠时拒绝，盘面不变', () => {
  const s = N.createStudio({ w: 40, h: 40 });
  const a = N.addPiece(s, T.midRound);
  N.tryDrop(s, a, 0, 0);
  const before = Array.from(s.colBoard.words);
  const b = N.addPiece(s, T.midRound);
  assert.equal(N.tryDrop(s, b, 5, 5).ok, false, '压得太深');
  assert.equal(b.pos, null);
  assert.deepEqual(Array.from(s.colBoard.words), before);
});

test('拿起后碰撞占用恢复，覆盖率下降', () => {
  const s = N.createStudio({ w: 40, h: 40 });
  const a = N.addPiece(s, T.midRound);
  N.tryDrop(s, a, 0, 0);
  const cov1 = N.coverage(s);
  const was = N.pickup(s, a);
  assert.deepEqual(was, { x: 0, y: 0, rot: 0 });
  assert.equal(N.coverage(s), 0);
  N.restore(s, a, was);
  assert.ok(Math.abs(N.coverage(s) - cov1) < 1e-9);
  // 删除
  N.removePiece(s, a);
  assert.equal(s.pieces.length, 0);
  assert.equal(N.coverage(s), 0);
});

test('覆盖率按可见轮廓并集计算：压边重叠只算一次', () => {
  const s = N.createStudio({ w: 40, h: 40 });
  const a = N.addPiece(s, T.midRound);
  N.tryDrop(s, a, 0, 0);
  const b = N.addPiece(s, T.midRound);
  N.tryDrop(s, b, 10, 2);
  const total = 40 * 40;
  const u = N.coverage(s) * total;
  const sum = M.count(N.visOf(a)) + M.count(N.visOf(b));
  assert.ok(u < sum, '并集 ' + u + ' 应小于面积和 ' + sum + '（压边重叠部分只算一次）');
  assert.ok(u > sum * 0.9, '并集接近面积和');
});

test('原地旋转：放得下生效，放不下保持原状', () => {
  const s = N.createStudio({ w: 40, h: 40 });
  const a = N.addPiece(s, T.bar); // 长条可见 24x6，不内收
  N.tryDrop(s, a, 8, 10);
  assert.equal(N.rotatePlaced(s, a), true, '原地转成竖的放得下');
  assert.equal(a.rot, 1);
  assert.deepEqual(a.pos, { x: 17, y: 1 }, '绕中心旋转');
  // 在角落的长条：旋转后中心化会把轮廓推出盒外，应保持原状
  const t = N.createStudio({ w: 40, h: 40 });
  const c = N.addPiece(t, T.bar);
  N.tryDrop(t, c, 0, 0);
  assert.equal(N.rotatePlaced(t, c), false, '角上转不过去');
  assert.equal(c.rot, 0);
  assert.deepEqual(c.pos, { x: 0, y: 0 });
});

test('大连洞检测：小缝不报，大洞报', () => {
  const s = N.createStudio({ w: 40, h: 40 }); // 1600 格，阈值 128 格
  const a = N.addPiece(s, T.bigRound);
  N.tryDrop(s, a, 0, 0);
  const hs = N.holes(s);
  assert.equal(hs.length, 1, '一块饼时剩一个大洞');
  assert.ok(hs[0].area > 1600 * 0.08);
  // 盒子恰好等于方糕：完全盖住，无大洞
  const t2 = N.createStudio({ w: 12, h: 12 });
  const q = N.addPiece(t2, T.midSquare);
  N.tryDrop(t2, q, 0, 0);
  assert.deepEqual(N.holes(t2), [], '完全盖住时不应有大洞');
  void s;
});

test('导出与载入：往返后覆盖率一致', () => {
  const s = N.createStudio({ w: 40, h: 40 });
  N.addPiece(s, T.midRound);
  const b = N.addPiece(s, T.midRound);
  N.tryDrop(s, b, 10, 2);
  const a0 = s.pieces[0];
  N.tryDrop(s, a0, 0, 0);
  const data = JSON.parse(JSON.stringify(N.serialize(s)));
  assert.equal(data.pieces.length, 2);
  const back = N.load(data, T);
  assert.equal(back.skipped.length, 0);
  assert.deepEqual(back.state.box, s.box);
  assert.equal(back.state.pieces.length, 2);
  assert.ok(Math.abs(N.coverage(back.state) - N.coverage(s)) < 1e-9);
  // 载入后每块的位置一致
  data.pieces.forEach((d, i) => {
    assert.equal(back.state.pieces[i].type.id, d.t);
    assert.deepEqual(back.state.pieces[i].pos, { x: d.x, y: d.y });
    assert.equal(back.state.pieces[i].rot, d.r);
  });
});

test('载入越界或重叠的摆法会跳过并报告', () => {
  const back = N.load({ box: { w: 20, h: 20 }, pieces: [{ t: 'midRound', r: 0, x: 0, y: 0 }, { t: 'midRound', r: 0, x: 2, y: 2 }, { t: 'midRound', r: 0, x: 99, y: 0 }, { t: 'ghost', r: 0, x: 0, y: 0 }] }, T);
  assert.equal(back.state.pieces.length, 1);
  assert.deepEqual(back.skipped, ['midRound@2,2', 'midRound@99,0', 'ghost']);
});

test('按目标覆盖率判满', () => {
  const s = N.createStudio({ w: 12, h: 12 });
  const st0 = N.status(s, 0.9);
  assert.equal(st0.complete, false);
  void s;
  const t = N.createStudio({ w: 12, h: 12 });
  const q = N.addPiece(t, T.midSquare);
  N.tryDrop(t, q, 0, 0);
  const st = N.status(t, 0.9);
  assert.equal(st.placed, 1);
  assert.ok(st.coverage > 0.9, '覆盖率 ' + st.coverage);
  assert.equal(st.complete, true);
});
