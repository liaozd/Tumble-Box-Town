/* 细格轮廓（试验切片）：位掩码、占位形状量化、旋转、重叠判定。纯逻辑，不依赖任何平台能力。 */
(function () {
  'use strict';

  // 一个细格的逻辑像素数
  const CELL = 6;

  function wordsFor(n) {
    return (n + 31) >> 5;
  }

  function create(w, h) {
    return { w: w, h: h, words: new Uint32Array(wordsFor(w * h)) };
  }

  function get(m, x, y) {
    const i = y * m.w + x;
    return (m.words[i >> 5] >>> (i & 31)) & 1;
  }

  function set(m, x, y, v) {
    const i = y * m.w + x;
    if (v) m.words[i >> 5] |= 1 << (i & 31);
    else m.words[i >> 5] &= ~(1 << (i & 31));
  }

  function clear(m) {
    m.words.fill(0);
  }

  function popcount(v) {
    v = v - ((v >>> 1) & 0x55555555);
    v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
    return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  }

  function count(m) {
    let n = 0;
    for (let i = 0; i < m.words.length; i++) n += popcount(m.words[i]);
    return n;
  }

  // 覆盖 px 个逻辑像素需要的格数
  function cells(px) {
    return Math.ceil(px / CELL);
  }

  // 按格中心是否落在形状内量化。inside(px, py) 的参数是格中心的逻辑像素坐标
  function fromTest(w, h, inside) {
    const m = create(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (inside((x + 0.5) * CELL, (y + 0.5) * CELL)) set(m, x, y, 1);
      }
    }
    return m;
  }

  // 占位形状：circle { d }、rect { w, h }、capsule { w, h }，尺寸单位为逻辑像素
  function fromShape(kind, d) {
    if (kind === 'circle') {
      const w = cells(d.d);
      return fromTest(w, w, function (px, py) {
        return Math.hypot(px - (w * CELL) / 2, py - (w * CELL) / 2) <= d.d / 2;
      });
    }
    const w = cells(d.w);
    const h = cells(d.h);
    const r = kind === 'capsule' ? (d.h / 2) : Math.min(d.w, d.h) * 0.12;
    return fromTest(w, h, function (px, py) {
      // 圆角矩形：把四个角收到圆心，判断是否在半径内
      const qx = Math.max(r - px, 0, px - (d.w - r));
      const qy = Math.max(r - py, 0, py - (d.h - r));
      return Math.hypot(qx, qy) <= r;
    });
  }

  // 从透明通道量化：alphaAt(x, y) 返回该格的透明度，不低于 threshold 记为实
  function fromAlpha(w, h, alphaAt, threshold) {
    const th = threshold == null ? 128 : threshold;
    const m = create(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (alphaAt(x, y) >= th) set(m, x, y, 1);
      }
    }
    return m;
  }

  function clone(m) {
    return { w: m.w, h: m.h, words: Uint32Array.from(m.words) };
  }

  // 顺时针旋转 90 度
  function rotateCW(m) {
    const r = create(m.h, m.w);
    for (let y = 0; y < m.h; y++) {
      for (let x = 0; x < m.w; x++) {
        if (get(m, x, y)) set(r, m.h - 1 - y, x, 1);
      }
    }
    return r;
  }

  // 四个朝向
  function orientations(m) {
    const out = [m];
    for (let i = 1; i < 4; i++) out.push(rotateCW(out[i - 1]));
    return out;
  }

  function toCells(m) {
    const out = [];
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (get(m, x, y)) out.push([x, y]);
    return out;
  }

  // 轮廓边缘的格数：至少有一个相邻格在轮廓之外。用于界定「一圈细格」
  function edgeCount(m) {
    let n = 0;
    for (let y = 0; y < m.h; y++) {
      for (let x = 0; x < m.w; x++) {
        if (!get(m, x, y)) continue;
        if (x === 0 || y === 0 || x === m.w - 1 || y === m.h - 1 || !get(m, x - 1, y) || !get(m, x + 1, y) || !get(m, x, y - 1) || !get(m, x, y + 1)) n++;
      }
    }
    return n;
  }

  // 两个掩码按各自原点的偏移求重叠格数
  function overlapCount(a, ax, ay, b, bx, by) {
    const x0 = Math.max(ax, bx);
    const y0 = Math.max(ay, by);
    const x1 = Math.min(ax + a.w, bx + b.w);
    const y1 = Math.min(ay + a.h, by + b.h);
    if (x1 <= x0 || y1 <= y0) return 0;
    let n = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        if (get(a, x - ax, y - ay) && get(b, x - bx, y - by)) n++;
      }
    }
    return n;
  }

  function collides(a, ax, ay, b, bx, by) {
    return overlapCount(a, ax, ay, b, bx, by) > 0;
  }

  function blit(dst, src, x, y) {
    for (let sy = 0; sy < src.h; sy++) {
      for (let sx = 0; sx < src.w; sx++) {
        if (get(src, sx, sy)) set(dst, x + sx, y + sy, 1);
      }
    }
  }

  function erase(dst, src, x, y) {
    for (let sy = 0; sy < src.h; sy++) {
      for (let sx = 0; sx < src.w; sx++) {
        if (get(src, sx, sy)) set(dst, x + sx, y + sy, 0);
      }
    }
  }

  // 横向连续的实心格，合并成条，供绘制使用
  function runs(m) {
    const out = [];
    for (let y = 0; y < m.h; y++) {
      let start = -1;
      for (let x = 0; x <= m.w; x++) {
        const on = x < m.w && get(m, x, y);
        if (on && start < 0) start = x;
        if (!on && start >= 0) {
          out.push([start, y, x - start]);
          start = -1;
        }
      }
    }
    return out;
  }

  const api = { CELL: CELL, create: create, get: get, set: set, clear: clear, count: count, cells: cells, fromShape: fromShape, fromAlpha: fromAlpha, fromTest: fromTest, clone: clone, rotateCW: rotateCW, orientations: orientations, toCells: toCells, edgeCount: edgeCount, overlapCount: overlapCount, collides: collides, blit: blit, erase: erase, runs: runs };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') Object.assign(globalThis.TBT = globalThis.TBT || {}, { SpikeMask: api });
})();
