/* 互补形状库（摆盘切片）：所有尺寸以单位 U 计，边长是 U/4 的整数倍。
 * UNIT = 一块典型点心 = 12 细格 = 72 逻辑像素。加腐蚀（按最短边分档）与朝向缓存。
 * 只新增，不修改 mask.js。心形、动物头等异形先用圆角方占位。 */
(function () {
  'use strict';
  const Mask = (typeof module !== 'undefined' && module.exports) ? require('./mask.js') : globalThis.TBT.SpikeMask;
  const CELL = Mask.CELL;

  // 单位 U 与对齐格，单位是细格
  const UNIT = 12;
  const LATTICE = UNIT / 4;
  const ERODE_MIN = UNIT; // 最短边不小于 1U 才内收一圈

  // 以 U 计的盒子尺寸换算成细格
  function box(w, h) {
    return { w: w * UNIT, h: h * UNIT };
  }

  // 腐蚀：实心格在 k 圈内（切比雪夫距离）有任一空邻格则去掉。k 为 0 时原样复制
  function erode(m, k) {
    const e = Mask.create(m.w, m.h);
    if (!k) {
      e.words.set(m.words);
      return e;
    }
    Mask.toCells(m).forEach(function (c) {
      const x = c[0];
      const y = c[1];
      let ok = true;
      for (let dy = -k; dy <= k && ok; dy++) {
        for (let dx = -k; dx <= k && ok; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= m.w || yy >= m.h || !Mask.get(m, xx, yy)) ok = false;
        }
      }
      if (ok) Mask.set(e, x, y, 1);
    });
    return e;
  }

  // 以下 inside(px, py) 的参数是格中心的逻辑像素坐标，w/h 是包围盒的像素尺寸
  function insideEllipse(w, h) {
    return function (px, py) {
      const a = (px - w / 2) / (w / 2);
      const b = (py - h / 2) / (h / 2);
      return a * a + b * b <= 1;
    };
  }

  // 半圆：直径边在上，圆心在上边中点，实心部分在直径以下
  function insideHalf(w) {
    return function (px, py) {
      return Math.hypot(px - w / 2, py) <= w / 2;
    };
  }

  // 四分之一圆：弧心在包围盒右下角，两条直边分别是底边与右边
  function insideQuarter(w) {
    return function (px, py) {
      return Math.hypot(px - w, py - w) <= w;
    };
  }

  // 圆角方：角半径明显大于 fromShape('rect') 自带的 0.12，作异形占位
  function insideRounded(w, h) {
    const R = 0.35 * Math.min(w, h);
    return function (px, py) {
      const qx = Math.max(R - px, 0, px - (w - R));
      const qy = Math.max(R - py, 0, py - (h - R));
      return Math.hypot(qx, qy) <= R;
    };
  }

  // d 的尺寸单位是 U
  function shapeMask(kind, d) {
    const w = (d.w || d.d) * UNIT * CELL;
    const h = (d.h || d.d) * UNIT * CELL;
    if (kind === 'circle') return Mask.fromShape('circle', { d: w });
    if (kind === 'rect') return Mask.fromShape('rect', { w: w, h: h });
    if (kind === 'capsule') return Mask.fromShape('capsule', { w: w, h: h });
    if (kind === 'ellipse') return Mask.fromTest(w / CELL, h / CELL, insideEllipse(w, h));
    if (kind === 'half') return Mask.fromTest(w / CELL, h / CELL, insideHalf(w));
    if (kind === 'quarter') return Mask.fromTest(w / CELL, h / CELL, insideQuarter(w));
    if (kind === 'rounded') return Mask.fromTest(w / CELL, h / CELL, insideRounded(w, h));
    throw new Error('未知形状 ' + kind);
  }

  // 每种点心：可见轮廓、碰撞轮廓、四个朝向。碰撞轮廓的内收量按最短边分档
  function makeType(id, name, color, kind, d) {
    const vis = shapeMask(kind, d);
    const k = Math.min(vis.w, vis.h) >= ERODE_MIN ? 1 : 0;
    const col = erode(vis, k);
    return { id: id, name: name, color: color, kind: kind, d: d, erode: k, vis: vis, col: col, orisV: Mask.orientations(vis), orisC: Mask.orientations(col) };
  }

  // 尺寸单位是 U（可以是 0.25 的倍数）
  const TYPES = {
    bigRound:    makeType('bigRound',    '大圆饼', '#ad3a30', 'circle',  { d: 1.5 }),
    largeRound:  makeType('largeRound',  '中圆饼', '#b8552f', 'circle',  { d: 1.25 }),
    oval:        makeType('oval',        '椭圆',   '#d9a95c', 'ellipse', { w: 1.5, h: 1 }),
    bar:         makeType('bar',         '长条',   '#cb9352', 'capsule', { w: 2, h: 0.5 }),
    midRound:    makeType('midRound',    '圆饼',   '#d08a3c', 'circle',  { d: 1 }),
    midSquare:   makeType('midSquare',   '方糕',   '#b96c26', 'rect',    { w: 1, h: 1 }),
    roundSquare: makeType('roundSquare', '圆角方', '#d4698a', 'rounded', { w: 1, h: 1 }),
    halfMoon:    makeType('halfMoon',    '半圆',   '#e2a844', 'half',    { w: 1, h: 0.5 }),
    fan:         makeType('fan',         '扇形',   '#e8c078', 'quarter', { w: 1, h: 1 }),
    shortBar:    makeType('shortBar',    '短条',   '#a9682f', 'capsule', { w: 1.5, h: 0.5 }),
    smallRound:  makeType('smallRound',  '小圆饼', '#8aa15a', 'circle',  { d: 0.75 }),
    smallSquare: makeType('smallSquare', '小方糕', '#f6c6d2', 'rect',    { w: 0.75, h: 0.75 }),
    smallFan:    makeType('smallFan',    '小扇形', '#e8c078', 'quarter', { w: 0.75, h: 0.75 }),
  };

  // 按最长边分档：大件撑住盒子，中件填大缝，小件填角与弧形缝
  const TIERS = {
    big: ['bigRound', 'oval', 'bar', 'shortBar'],
    mid: ['largeRound', 'midRound', 'midSquare', 'roundSquare', 'halfMoon', 'fan'],
    small: ['smallRound', 'smallSquare', 'smallFan'],
  };

  const api = { CELL: CELL, UNIT: UNIT, LATTICE: LATTICE, ERODE_MIN: ERODE_MIN, box: box, erode: erode, TYPES: TYPES, TIERS: TIERS, shapeMask: shapeMask };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') Object.assign(globalThis.TBT = globalThis.TBT || {}, { Shapes2: api });
})();
