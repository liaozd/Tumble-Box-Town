'use strict';
const test = require('node:test');
const assert = require('node:assert');
const M = require('../game/core/mask.js');
const S2 = require('../game/core/shapes2.js');
const T = S2.TYPES;

test('尺寸单位：所有边长都是 U/4（3 格）的倍数，圆饼直径只有四档', () => {
  Object.values(T).forEach((t) => {
    assert.equal(t.vis.w % S2.LATTICE, 0, t.id + ' 宽 ' + t.vis.w);
    assert.equal(t.vis.h % S2.LATTICE, 0, t.id + ' 高 ' + t.vis.h);
  });
  assert.deepEqual(['smallRound', 'midRound', 'largeRound', 'bigRound'].map((id) => T[id].vis.w), [9, 12, 15, 18]);
  assert.equal(T.bigRound.vis.w, T.smallRound.vis.w * 2, '最大直径是最小的 2 倍');
  assert.deepEqual(S2.box(5, 6), { w: 60, h: 72 });
  assert.equal(S2.UNIT, 12);
});

test('同一单位能拼满一行：1.5U + 1.25U + 1.25U + 1U = 5U，上下边缘对齐', () => {
  const row = ['bigRound', 'largeRound', 'largeRound', 'midRound'];
  let x = 0;
  row.forEach((id) => {
    x += T[id].vis.w;
  });
  assert.equal(x, 5 * S2.UNIT);
});

test('压边内收按最短边分档：不小于 1U 内收 1 格，否则不内收', () => {
  ['bigRound', 'largeRound', 'oval', 'midRound', 'midSquare', 'roundSquare', 'fan'].forEach((id) => {
    assert.equal(T[id].erode, 1, id);
    assert.ok(M.count(T[id].col) < M.count(T[id].vis), id + ' 内收后格数减少');
  });
  ['bar', 'shortBar', 'halfMoon', 'smallRound', 'smallSquare', 'smallFan'].forEach((id) => {
    assert.equal(T[id].erode, 0, id);
    assert.equal(M.count(T[id].col), M.count(T[id].vis), id + ' 不内收');
  });
  const bounds = (m) => { let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; M.toCells(m).forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }); return [x0, y0, x1, y1]; };
  assert.deepEqual(bounds(T.midRound.col), [1, 1, 10, 10], '1U 圆饼碰撞轮廓每边小 1 格');
  // 内收格仍在可见轮廓内
  Object.values(T).forEach((t) => M.toCells(t.col).forEach(([x, y]) => assert.equal(M.get(t.vis, x, y), 1, t.id)));
});

test('扇形：真正的四分之一圆，两条直边互相垂直', () => {
  const f = T.fan.vis;
  for (let x = 0; x < f.w; x++) assert.equal(M.get(f, x, f.h - 1), 1, '底边 x=' + x);
  for (let y = 0; y < f.h; y++) assert.equal(M.get(f, f.w - 1, y), 1, '右边 y=' + y);
  const ratio = M.count(f) / (f.w * f.h);
  assert.ok(ratio >= 0.70 && ratio <= 0.82, '占比 ' + ratio.toFixed(3));
  assert.equal(M.get(f, 0, 0), 0, '左上角被弧切掉');
  assert.equal(M.get(f, 0, f.h - 2), 1, '左下角附近实心');
});

test('半圆：直径边是直的，弧在另一侧', () => {
  const h = T.halfMoon.vis;
  for (let x = 0; x < h.w; x++) assert.equal(M.get(h, x, 0), 1, '顶边（直径）x=' + x);
  let top = 0;
  let bottom = 0;
  for (let x = 0; x < h.w; x++) { top += M.get(h, x, 0); bottom += M.get(h, x, h.h - 1); }
  assert.ok(bottom < top, '底行 ' + bottom + ' 应窄于顶行 ' + top);
});

test('圆角方的四个角比方块少格', () => {
  const r = T.roundSquare.vis;
  assert.equal(M.get(r, 0, 0), 0, '角是圆的');
  assert.equal(M.get(r, r.w >> 1, r.h >> 1), 1);
  assert.ok(M.count(r) < M.count(T.midSquare.vis), '圆角方应少于方块');
});

test('椭圆是椭圆：中部最宽、上下收窄、四角为空', () => {
  const e = T.oval.vis;
  const rowCells = (y) => { let n = 0; for (let x = 0; x < e.w; x++) n += M.get(e, x, y); return n; };
  assert.equal(M.get(e, 0, 0), 0, '左上角为空');
  assert.ok(rowCells(0) < rowCells(e.h >> 1), '顶行应窄于中行');
});

test('共 13 种形状，四种朝向都非空', () => {
  assert.equal(Object.keys(T).length, 13);
  assert.equal(T.petite, undefined);
  assert.equal(T.bigSquare, undefined);
  Object.values(T).forEach((t) => {
    assert.equal(t.orisV.length, 4);
    assert.equal(t.orisC.length, 4);
    t.orisV.forEach((m) => assert.ok(M.count(m) > 0));
  });
});

test('分档：三档都非空，各档面积中位数大 > 中 > 小', () => {
  const median = (a) => { const s = a.slice().sort((x, y) => x - y); const n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
  const area = (id) => M.count(T[id].vis);
  const big = median(S2.TIERS.big.map(area));
  const mid = median(S2.TIERS.mid.map(area));
  const small = median(S2.TIERS.small.map(area));
  assert.ok(S2.TIERS.big.length && S2.TIERS.mid.length && S2.TIERS.small.length);
  assert.ok(big > mid, '大 ' + big + ' > 中 ' + mid);
  assert.ok(mid > small, '中 ' + mid + ' > 小 ' + small);
});
