'use strict';
const test = require('node:test');
const assert = require('node:assert');
const M = require('../game/core/mask.js');
const N = require('../game/core/snugrules.js');
const S2 = require('../game/core/shapes2.js');
const Snap = require('../game/core/snap.js');

const T = S2.TYPES;
const BOX = S2.box(5, 6);

function studio() { return N.createStudio(BOX); }
// 直接放到指定格位（不经吸附）
function put(s, id, x, y, rot) {
  const p = N.addPiece(s, T[id]);
  p.rot = rot || 0;
  assert.ok(N.tryDrop(s, p, x, y).ok, id + ' 放不下 @' + x + ',' + y);
  return p;
}
// 按手指落位走吸附
function drop(s, id, fx, fy, rot) {
  const p = N.addPiece(s, T[id]);
  p.rot = rot || 0;
  const r = Snap.snap(s, p, fx, fy);
  assert.ok(N.tryDrop(s, p, r.x, r.y).ok, id + ' 吸附位放不下 @' + r.x + ',' + r.y);
  return r;
}
// 可见重叠格数
function visOverlap(a, b) { return M.overlapCount(N.visOf(a), a.pos.x, a.pos.y, N.visOf(b), b.pos.x, b.pos.y); }

test('一行圆饼自动排直：手指偏 ±2 格，落在 0/12/24/36/48 并贴住三面盒壁', () => {
  const s = studio();
  const got = [[1, -2], [13, 1], [26, -1], [35, 2], [47, -2]].map((f) => drop(s, 'midRound', f[0], f[1]));
  assert.deepEqual(got.map((r) => r.x), [0, 12, 24, 36, 48]);
  got.forEach((r) => assert.equal(r.y, 0, '顶边贴住盒壁'));
  assert.ok(got.every((r) => r.contact > 0));
});

test('混合一行自动对齐：1.5U + 1.25U + 1.25U + 1U 落在 0/18/33/48，恰好 5U', () => {
  const s = studio();
  const xs = [['bigRound', 1, 1], ['largeRound', 19, -2], ['largeRound', 32, 2], ['midRound', 46, -1]].map((a) => drop(s, a[0], a[1], a[2]));
  assert.deepEqual(xs.map((r) => r.x), [0, 18, 33, 48]);
  xs.forEach((r) => assert.equal(r.y, 0));
  assert.equal(xs[3].x + T.midRound.vis.w, BOX.w, '末块贴住右壁');
});

test('山谷位优先：同时与下方两块精确相贴', () => {
  const s = studio();
  [0, 12, 24].forEach((x) => put(s, 'midRound', x, 0));
  const p = N.addPiece(s, T.midRound);
  const r = Snap.snap(s, p, 5, 9);
  assert.deepEqual([r.x, r.y], [6, 10]);
  N.tryDrop(s, p, r.x, r.y);
  s.pieces.slice(0, 2).forEach((q) => {
    assert.equal(visOverlap(p, q), 0, '不重叠');
    assert.ok(M.overlapCount(N.visOf(p), r.x - 1, r.y - 1, N.visOf(q), q.pos.x, q.pos.y) > 0, '与下方圆饼 8 邻接');
  });
});

test('精确相贴优先于压边', () => {
  const s = studio();
  put(s, 'midSquare', 0, 0);
  put(s, 'midSquare', 24, 0);
  const p = N.addPiece(s, T.midSquare);
  // 手指偏到离压边位更近的地方（9），精确位 12 仍在半径内
  const r = Snap.snap(s, p, 9, 0);
  assert.deepEqual([r.x, r.y], [12, 0]);
});

test('精确放不进时压边：10 格缝里的 1U 方块两侧各重叠不超过 1 格', () => {
  const s = studio();
  const a = put(s, 'midSquare', 0, 0);
  const b = put(s, 'midSquare', 22, 0);
  // 缝只有 10 格、方块 12 格：任何放得下的位置都必然压边
  for (let x = 11; x <= 21; x++) {
    const q = N.addPiece(s, T.midSquare);
    if (N.fits(s, q, x, 0)) {
      q.pos = { x: x, y: 0 };
      assert.ok(visOverlap(q, a) + visOverlap(q, b) > 0, 'x=' + x + ' 必然有可见重叠');
      q.pos = null;
    }
    N.removePiece(s, q);
  }
  const p = N.addPiece(s, T.midSquare);
  const r = Snap.snap(s, p, 11, 0);
  N.tryDrop(s, p, r.x, r.y);
  assert.ok(r.contact > 0, '压边落位');
  assert.ok(r.x === 11 || r.x === 12, '落位 ' + r.x);
  assert.ok(visOverlap(p, a) + visOverlap(p, b) > 0, '确有压边');
  assert.ok(visOverlap(p, a) + visOverlap(p, b) <= 24, '两侧重叠合计 ' + (visOverlap(p, a) + visOverlap(p, b)) + ' 格，不超过 2 格宽');
});

test('靠近盒壁贴墙，靠近角落吸到角', () => {
  const s = studio();
  const q = N.addPiece(s, T.midSquare);
  assert.deepEqual(snapXY(q, 2, 30), [0, 30], '贴左壁');
  assert.deepEqual(snapXY(q, 4, 2), [0, 0], '吸到左上角');
  const r = Snap.snap(s, q, 6, 6);
  assert.equal(r.contact, 0, '离墙 6 格不吸');
});

test('格点回退：空盒中央落在 3 的倍数格点，不贴墙', () => {
  const s = studio();
  const q = N.addPiece(s, T.midSquare);
  assert.deepEqual(snapXY(q, 13, 20), [12, 21]);
  assert.deepEqual(snapXY(q, 16, 31), [15, 30]);
});

function snapXY(p, fx, fy) { const r = Snap.snap(studio(), p, fx, fy); return [r.x, r.y]; }

test('半径：超出 3 格的位置不被吸走', () => {
  const s = studio();
  put(s, 'midSquare', 0, 0);
  const q = N.addPiece(s, T.midSquare);
  const r = Snap.snap(s, q, 20, 20); // 精确位 (0,20) 距 base(21,21) 超过 3 格
  assert.equal(r.contact, 0);
  assert.deepEqual([r.x, r.y], [21, 21]);
});

test('拖动中的点心自身不参与打分', () => {
  const s = studio();
  const p = put(s, 'midSquare', 0, 0);
  const was = N.pickup(s, p);
  const r = Snap.snap(s, p, was.x, was.y);
  N.tryDrop(s, p, r.x, r.y);
  assert.deepEqual(p.pos, { x: 0, y: 0 });
});
