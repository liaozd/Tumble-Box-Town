#!/usr/bin/env node
// 打印每单的摆法数量（上限 500）与证明死局的最坏耗时，供调难度时参考。
// 用法：node tools/levels-report.js
'use strict';
const path = require('path');
const ROOT = path.join(__dirname, '..');
const B = require(path.join(ROOT, 'game/core/board.js'));
const S = require(path.join(ROOT, 'game/core/shapes.js'));
const Sv = require(path.join(ROOT, 'game/core/solver.js'));
const R = require(path.join(ROOT, 'game/core/rules.js'));
const { LEVELS } = require(path.join(ROOT, 'game/core/levels.js'));

const CAP = 500;
let totalMax = 0;
console.log('单   盒子     件数  摆法数      证明死局最坏耗时   首步死局数/总首步');
LEVELS.forEach((level, i) => {
  const g = R.createGame(level);
  const counts = {};
  g.pieces.forEach((p) => { counts[p.type] = (counts[p.type] || 0) + 1; });
  const t0 = process.hrtime.bigint();
  const r = Sv.solveSync(g.board, counts, { maxSolutions: CAP, nodeCap: 50000000 });
  const countMs = Number(process.hrtime.bigint() - t0) / 1e6;

  // 枚举空盘面上的所有首步，逐个判断剩下能否拼满，量证明死局的耗时
  const b = g.board;
  const types = Object.keys(counts);
  let worst = 0;
  let dead = 0;
  let total = 0;
  let unknown = 0;
  types.forEach((t) => {
    S.ORI[t].forEach((cs, o) => {
      const bd = S.bounds(cs);
      for (let row = 0; row <= b.h - bd.h; row++) {
        for (let col = 0; col <= b.w - bd.w; col++) {
          const cells = B.fits(b, t, o, row, col);
          if (!cells) continue;
          total++;
          B.place(b, 99, cells);
          const rest = Object.assign({}, counts);
          rest[t]--;
          const t1 = process.hrtime.bigint();
          const q = Sv.solveSync(b, rest, { nodeCap: 50000000 });
          const ms = Number(process.hrtime.bigint() - t1) / 1e6;
          B.clear(b, cells);
          if (q.status === 'unknown') unknown++;
          if (q.status === 'unsolvable') { dead++; worst = Math.max(worst, ms); }
        }
      }
    });
  });
  totalMax = Math.max(totalMax, worst);
  const d = R.dims(level);
  console.log(
    String(i + 1).padEnd(5) + (d.w + '×' + d.h).padEnd(9) + String(g.pieces.length).padEnd(6) +
    (r.status === 'counted' || r.status === 'solvable' ? r.count + '（达上限）' : r.status).padEnd(12) +
    (worst.toFixed(1) + 'ms').padEnd(19) + dead + '/' + total + (unknown ? '  未知 ' + unknown : '') +
    '   （数解耗时 ' + countMs.toFixed(0) + 'ms）'
  );
});
console.log('全部订单中证明死局的最坏耗时：' + totalMax.toFixed(1) + 'ms（本机，同步整段执行）');
