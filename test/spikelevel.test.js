'use strict';
const test = require('node:test');
const assert = require('node:assert');
const M = require('../game/core/mask.js');
const P = require('../game/core/packrules.js');
const { LEVEL, TYPES } = require('../game/core/spikelevel.js');

test('参考摆法逐块放入：全部成功、不需微调、未盖住面积在预算内', () => {
  const s = P.createPack(LEVEL);
  LEVEL.reference.forEach(function (r, i) {
    const p = s.pieces[i];
    p.pose = r.pose;
    p.rot = r.rot;
    const res = P.tryDrop(s, i, r.x, r.y);
    assert.equal(res.ok, true, LEVEL.pieces[i].name + ' 放不下');
    assert.equal(res.nudged, false, LEVEL.pieces[i].name + ' 需要微调，说明参考摆法有重叠');
    assert.deepEqual([res.x, res.y], [r.x, r.y]);
  });
  const st = P.status(s);
  assert.equal(st.placed, 7);
  assert.equal(st.uncovered, 718, '参考摆法的未盖住格数');
  assert.equal(st.budget, 718 + Math.round(53 * 58 * 0.03), '预算 = 参考未盖住格数 + 盒子格数的 3%');
  assert.ok(st.uncovered <= st.budget);
  assert.equal(st.complete, true);
});

test('松散摆法：全部放入但缝太大，不算完成', () => {
  const loose = Object.assign({}, LEVEL, { box: { w: 70, h: 70 } });
  const s = P.createPack(loose);
  LEVEL.reference.forEach(function (r, i) {
    const p = s.pieces[i];
    p.pose = r.pose;
    p.rot = r.rot;
    assert.equal(P.tryDrop(s, i, r.x, r.y).ok, true);
  });
  const st = P.status(s);
  assert.equal(st.placed, 7);
  assert.ok(st.uncovered > st.budget, '未盖住 ' + st.uncovered + ' 应超过预算 ' + st.budget);
  assert.equal(st.complete, false);
});

test('可立的点心：平放与立起的轮廓不同，立起是细长条', () => {
  const cake = TYPES.cake.poses;
  assert.equal(cake.length, 2);
  const flat = cake[0].oris[0];
  const up = cake[1].oris[0];
  assert.equal(flat.w, flat.h, '平放是圆');
  assert.ok(up.w > up.h * 3, '立起是细长条：' + up.w + 'x' + up.h);
  assert.ok(M.count(up) < M.count(flat) / 2);
  // 只有一种姿态的点心
  assert.equal(TYPES.big.poses.length, 1);
  assert.equal(TYPES.sq.poses.length, 1);
});
