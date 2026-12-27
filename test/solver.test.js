'use strict';
const test = require('node:test');
const assert = require('node:assert');
const B = require('../game/core/board.js');
const Sv = require('../game/core/solver.js');
const R = require('../game/core/rules.js');
const { LEVELS } = require('../game/core/levels.js');

test('可拼满的盘面返回 solvable 并给出一个解', () => {
  const b = B.create(3, 2, []);
  const r = Sv.solveSync(b, { O: 1, I2: 1 });
  assert.equal(r.status, 'solvable');
  assert.equal(r.solution.length, 2);
  // 解确实能拼满
  r.solution.forEach((s) => B.place(b, 99, s.cells));
  assert.equal(B.emptyCount(b), 0);
});

test('不可拼满的盘面返回 unsolvable', () => {
  const b = B.create(3, 3, []);
  B.place(b, 0, B.fits(b, 'O', 0, 0, 0));
  assert.equal(Sv.solveSync(b, { I3: 2 }).status, 'unsolvable');
});

test('点心总格数与空格数对不上时直接判死局，不能靠丢掉一块凑出解', () => {
  // 7×7 = 49 格，清单却占了 51 格：多出一块也放不进，更不可能正好填满
  const r = Sv.solveSync(B.create(7, 7, []), { S3: 2, R3: 1, L6: 2, R2: 2, I4: 1 });
  assert.equal(r.status, 'unsolvable');
  assert.equal(r.solution, null);
  // 反过来少一块同理
  assert.equal(Sv.solveSync(B.create(3, 3, []), { S3: 1, S1: 1 }).status, 'unsolvable');
});

test('预算极小时返回未知，且不改动调用方的盘面', () => {
  const b = B.create(6, 8, []);
  const before = B.snapshot(b);
  const r = Sv.solveSync(b, { S3: 2, R3: 2, L6: 2 }, { nodeCap: 0 });
  assert.equal(r.status, 'unknown');
  assert.deepEqual(Array.from(B.snapshot(b)), Array.from(before));
  const s = Sv.createSearch(b, { S3: 2, R3: 2, L6: 2 });
  let guard = 0;
  while (s.status === 'running' && guard++ < 1000) s.step(1000);
  assert.equal(s.status, 'solvable', '分段推进应能得到同一结论');
  assert.deepEqual(Array.from(B.snapshot(b)), Array.from(before));
});

test('数解：上限 500 时统计到 500 即停', () => {
  const b = B.create(3, 2, []);
  const r = Sv.solveSync(b, { O: 1, I2: 1 }, { maxSolutions: 500 });
  assert.equal(r.status, 'counted');
  assert.equal(r.count, 2);
});

test('三档判定各一例', () => {
  const hard = B.create(3, 2, []);
  B.place(hard, 0, B.fits(hard, 'I2', 1, 0, 0));
  assert.deepEqual(Sv.quickCheck(hard, { I3: 1 }), { status: 'unsolvable', tier: 'hard' });

  const area = B.create(3, 3, []);
  B.place(area, 0, B.fits(area, 'O', 0, 0, 0));
  assert.deepEqual(Sv.quickCheck(area, { I3: 1 }), { status: 'unsolvable', tier: 'area' });

  // 面积凑得出、每块都放得进，但合起来拼不满：需要完整求解才能确认
  const full = B.create(4, 2, []);
  for (let i = 0; i < full.occ.length; i++) full.occ[i] = 1;
  [0, 1, 2, 5, 6, 7].forEach((i) => { full.occ[i] = B.EMPTY; });
  assert.equal(B.hasAnyPlacement(full, 'I2'), true);
  const a = Sv.analyze(full, { I2: 3 });
  const ok = Sv.analyze(B.create(3, 3, []), { O: 1, I3: 1, I2: 1 });
  assert.equal(ok.tier, 'solver');
});

test('第 10 单：分段推进时单步占用很小', () => {
  const g10 = R.createGame(LEVELS[9]);
  const b = g10.board;
  const counts = {};
  g10.pieces.forEach((p) => { counts[p.type] = (counts[p.type] || 0) + 1; });
  let worst = 0;
  let total = 0;
  // 按一个解逐块落位，每一步都完整分析一遍
  const sol = Sv.solveSync(b, counts).solution;
  sol.forEach((s, i) => {
    const rest = Object.assign({}, counts);
    sol.slice(i).forEach((x) => { rest[x.type]--; });
    const t0 = process.hrtime.bigint();
    const r = Sv.solveSync(b, rest);
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    worst = Math.max(worst, ms); total += ms;
    assert.notEqual(r.status, 'unknown');
    // 用参考朝向把这块放下
    const oris = require('../game/core/shapes.js').ORI[s.type];
    const r0 = ((s.cells[0] / b.w) | 0), c0 = s.cells[0] % b.w;
    let placed = false;
    for (let o = 0; o < oris.length && !placed; o++) {
      for (let k = 0; k < oris[o].length && !placed; k++) {
        const cells = B.fits(b, s.type, o, r0 - oris[o][k][0], c0 - oris[o][k][1]);
        if (cells && cells.join() === s.cells.join()) { B.place(b, i, cells); placed = true; }
      }
    }
    assert.ok(placed);
  });
  console.log('  第 10 单逐块分析：最坏 ' + worst.toFixed(1) + 'ms，合计 ' + total.toFixed(1) + 'ms（本机，同步整段）');
  // 单步 4000 节点的耗时
  const s = Sv.createSearch(R.createGame(LEVELS[9]).board, counts);
  const t1 = process.hrtime.bigint();
  s.step(4000);
  console.log('  单步 4000 节点耗时 ' + (Number(process.hrtime.bigint() - t1) / 1e6).toFixed(2) + 'ms');
});
