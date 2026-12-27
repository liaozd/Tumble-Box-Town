#!/usr/bin/env node
// 自动压紧基线（摆盘切片任务 2.2）：把一盒典型清单用贪心搜索压到最紧，
// 输出可见覆盖率与空白分布，作为人工摆盘的对照下限。用法：node tools/snug-baseline.js
'use strict';
const path = require('path');
const M = require(path.join(__dirname, '..', 'game', 'core', 'mask.js'));
const S2 = require(path.join(__dirname, '..', 'game', 'core', 'shapes2.js'));

// 一盒典型清单：模仿真实照片（大圆饼撑住，方块长条填缝，小件补角）
const LIST = ['bigRound', 'largeRound', 'oval', 'midRound', 'midRound', 'midSquare', 'midSquare', 'bar', 'bar', 'halfMoon', 'fan', 'shortBar', 'smallRound', 'smallSquare', 'smallFan'];

const CANVAS = 72;
const pieces = LIST.map(function (id) { return S2.TYPES[id]; });
const totalVis = pieces.reduce(function (a, t) { return a + M.count(t.vis); }, 0);

function solve(order) {
  const occ = M.create(CANVAS, CANVAS);
  const placed = [];
  for (const idx of order) {
    const t = pieces[idx];
    let best = null;
    for (let r = 0; r < 4; r++) {
      const c = t.orisC[r];
      for (let y = 0; y + c.h <= CANVAS; y++) {
        for (let x = 0; x + c.w <= CANVAS; x++) {
          if (Mask_overlap(occ, c, x, y)) continue;
          let touch = 0;
          M.toCells(c).forEach(function (q) {
            [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].forEach(function (d) {
              if (M.get(occ, x + q[0] + d[0], y + q[1] + d[1])) touch++;
            });
          });
          const pull = (x + c.w / 2 - CANVAS / 2) ** 2 + (y + c.h / 2 - CANVAS / 2) ** 2;
          const score = placed.length ? touch * 10 - pull * 0.002 : -pull;
          if (!best || score > best.score) best = { score: score, r: r, x: x, y: y };
        }
      }
    }
    if (!best) return null;
    M.blit(occ, t.orisC[best.r], best.x, best.y);
    placed.push({ i: idx, r: best.r, x: best.x, y: best.y });
  }
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  placed.forEach(function (q) {
    const v = pieces[q.i].orisV[q.r];
    x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y);
    x1 = Math.max(x1, q.x + v.w); y1 = Math.max(y1, q.y + v.h);
  });
  return { placed: placed, W: x1 - x0, H: y1 - y0, x0: x0, y0: y0 };
}

function Mask_overlap(occ, c, x, y) {
  return M.overlapCount(occ, 0, 0, c, x, y) > 0;
}

let best = null;
const t0 = Date.now();
const base = pieces.map(function (_, i) { return i; }).sort(function (a, b) { return M.count(pieces[b].vis) - M.count(pieces[a].vis); });
for (let run = 0; run < 60 && Date.now() - t0 < 60000; run++) {
  const order = base.slice();
  if (run) {
    for (let i = order.length - 1; i > 0; i--) {
      if (Math.random() < 0.4) { const j = (Math.random() * (i + 1)) | 0; const t = order[i]; order[i] = order[j]; order[j] = t; }
    }
  }
  const r = solve(order);
  if (r && (!best || r.W * r.H < best.W * best.H)) best = r;
}

const vis = M.create(best.W, best.H);
best.placed.forEach(function (q) { M.blit(vis, pieces[q.i].orisV[q.r], q.x - best.x0, q.y - best.y0); });
const cov = M.count(vis);
const box = best.W * best.H;
console.log('清单 ' + LIST.length + ' 块，可见面积合计 ' + totalVis + ' 格；压边 = 碰撞轮廓腐蚀 1 格（' + M.CELL + ' 逻辑像素）');
console.log('自动压紧后盒子 ' + best.W + 'x' + best.H + ' 格（' + best.W * M.CELL + 'x' + best.H * M.CELL + ' 逻辑像素）');
console.log('可见覆盖 ' + cov + ' 格 = ' + (100 * cov / box).toFixed(1) + '%   点心面积/盒子 = ' + (100 * totalVis / box).toFixed(1) + '%');
const tally = {};
best.placed.forEach(function (q) { const id = LIST[q.i]; tally[id] = (tally[id] || 0) + 1; });
console.log('用量：' + JSON.stringify(tally));
console.log('（自动算法只会贴着长，不会补角；人工摆盘的对照下限）');
