'use strict';
const test = require('node:test');
const assert = require('node:assert');
const S = require('../game/core/shapes.js');
const B = require('../game/core/board.js');
const Sv = require('../game/core/solver.js');
const { LEVELS } = require('../game/core/levels.js');
const R = require('../game/core/rules.js');

test('共 10 单，且 id 与顾客文案互不相同', () => {
  assert.equal(LEVELS.length, 10);
  assert.equal(new Set(LEVELS.map((l) => l.id)).size, 10);
  assert.equal(new Set(LEVELS.map((l) => l.customer.want)).size, 10);
  assert.equal(new Set(LEVELS.map((l) => l.customer.praise)).size, 10);
});

test('每单：尺寸、覆盖、字母对应、格数守恒、可拼满', () => {
  LEVELS.forEach((level) => {
    const d = R.dims(level);
    level.tiling.forEach((row) => assert.equal(row.length, d.w, level.id + ' 行宽'));
    const seen = {};
    const cells = {};
    level.tiling.forEach((row, r) => [...row].forEach((ch, c) => {
      assert.ok(ch === '#' || level.pieces[ch], level.id + ' 未知字母 ' + ch);
      if (ch !== '#') { seen[ch] = true; (cells[ch] = cells[ch] || []).push([r, c]); }
    }));
    let area = 0;
    Object.keys(level.pieces).forEach((L) => {
      assert.ok(seen[L], level.id + ' 字母 ' + L + ' 未出现在参考解中');
      const type = level.pieces[L];
      const k = S.keyOf(S.normalize(cells[L]));
      assert.ok(S.ORI[type].some((cs) => S.keyOf(cs) === k), level.id + ' 字母 ' + L + ' 不是 ' + type + ' 的旋转');
      area += S.size(type);
    });
    assert.equal(area, B.cellCount(R.createGame(level).board), level.id + ' 格数不守恒');

    const g = R.createGame(level);
    const counts = {};
    g.pieces.forEach((p) => { counts[p.type] = (counts[p.type] || 0) + 1; });
    assert.equal(Sv.solveSync(g.board, counts).status, 'solvable', level.id + ' 不可拼满');
  });
});

test('难度递进：盒子 3×2 起、7×7 止，件数 2 到 8，新元素依次出现', () => {
  const first = {};
  LEVELS.forEach((l, i) => {
    assert.deepEqual(R.holesOf(l), [], l.id + ' 不应有卡槽');
    Object.values(l.pieces).forEach((t) => {
      if (first[t] == null) first[t] = i + 1;
    });
  });
  assert.equal(R.dims(LEVELS[0]).w * 10 + R.dims(LEVELS[0]).h, 32);
  assert.deepEqual(R.dims(LEVELS[9]), { w: 7, h: 7 });
  assert.equal(R.createGame(LEVELS[0]).pieces.length, 2);
  assert.equal(R.createGame(LEVELS[9]).pieces.length, 8);
  assert.deepEqual([first.R2, first.I4, first.S3, first.L6, first.R3], [2, 2, 3, 4, 6]);
});

test('第 1 单不旋转即可完成；第 3 单不转长条就填不满', () => {
  const g1 = R.createGame(LEVELS[0]);
  const p1 = g1.pieces[1];
  const v1 = S.bounds(S.cellsAt(p1.type, p1.rot));
  assert.ok(B.hasAnyPlacement(g1.board, p1.type) && v1.h > v1.w, '第 1 单的短条初始就是竖的');
  assert.ok(B.fits(g1.board, 'O', 0, 0, 0) && B.fits(g1.board, 'I2', 1, 0, 2), '第 1 单按初始朝向就能放下');

  // 第 3 单 4×4：大方糕 3×3 只能占四个角之一，剩下一条 L 形（一行 3 格 + 一列 4 格）
  const g3 = R.createGame(LEVELS[2]);
  const b = g3.board;
  [[0, 0], [0, 1], [1, 0], [1, 1]].forEach(([r, c]) => {
    const a = B.fits(b, 'S3', 0, r, c);
    assert.ok(a);
    B.place(b, 0, a);
    // 横放的长条（rot 0）只能落在 L 形那一行；不论放哪里，剩下的格子横放的短条都放不进去
    const rows = [];
    for (let rr = 0; rr < 4; rr++) for (let cc = 0; cc < 2; cc++) if (B.fits(b, 'I3', 0, rr, cc)) rows.push([rr, cc]);
    assert.ok(rows.length > 0, '大方糕在 ' + r + ',' + c + ' 时横放长条有处可放');
    rows.forEach(([rr, cc]) => {
      const bar = B.fits(b, 'I3', 0, rr, cc);
      B.place(b, 1, bar);
      let any = false;
      for (let r2 = 0; r2 < 4; r2++) for (let c2 = 0; c2 < 3; c2++) if (B.fits(b, 'I2', 0, r2, c2)) any = true;
      assert.equal(any, false, '不转长条填不满');
      B.clear(b, bar);
    });
    B.clear(b, a);
  });
});

test('第 2 单恰好两种摆法，且长条酥必须转成竖的', () => {
  const g = R.createGame(LEVELS[1]);
  const counts = {};
  g.pieces.forEach((p) => { counts[p.type] = (counts[p.type] || 0) + 1; });
  const r = Sv.solveSync(g.board, counts, { maxSolutions: 50 });
  assert.equal(r.count, 2);
  // 盒子只有 3 格宽：横放的 1×4 长条酥无处可放，竖放有处可放
  const spots = (o) => {
    let n = 0;
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) if (B.fits(g.board, 'I4', o, r, c)) n++;
    return n;
  };
  assert.equal(spots(0), 0, '横放应放不进');
  assert.ok(spots(1) > 0, '竖放有处可放');
});
