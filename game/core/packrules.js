/* 硬碰硬规则（试验切片）：放置、拿起、落位微调、未盖住面积与缝隙预算。纯逻辑。 */
(function () {
  'use strict';
  const Mask = (typeof module !== 'undefined' && module.exports) ? require('./mask.js') : globalThis.TBT.SpikeMask;

  // 盒子的一个格子同时最多属于一块点心；owner 记录每格属于哪块点心，没有为 -1
  function createPack(level) {
    const w = level.box.w;
    const h = level.box.h;
    return {
      level: level,
      occ: Mask.create(w, h),
      owner: new Int16Array(w * h).fill(-1),
      pieces: level.pieces.map(function (type, i) {
        return { i: i, type: type, pose: 0, rot: 0, pos: null };
      }),
    };
  }

  function maskOf(piece) {
    return piece.type.poses[piece.pose].oris[piece.rot];
  }

  // 轮廓最外一圈的格：至少有一个相邻格不在轮廓内
  function edgeMask(m) {
    if (!m.edge) {
      const e = Mask.create(m.w, m.h);
      for (let y = 0; y < m.h; y++) {
        for (let x = 0; x < m.w; x++) {
          if (!Mask.get(m, x, y)) continue;
          if (x === 0 || y === 0 || x === m.w - 1 || y === m.h - 1 || !Mask.get(m, x - 1, y) || !Mask.get(m, x + 1, y) || !Mask.get(m, x, y - 1) || !Mask.get(m, x, y + 1)) Mask.set(e, x, y, 1);
        }
      }
      m.edge = e;
    }
    return m.edge;
  }

  // 落在 (x, y) 时的「坏格」：压到已放点心或跑出盒子的格。返回坏格数，以及它们是否都在轮廓最外一圈
  function badness(state, m, x, y) {
    let bad = 0;
    let ringOnly = true;
    const edge = edgeMask(m);
    const b = state.occ;
    for (let sy = 0; sy < m.h; sy++) {
      for (let sx = 0; sx < m.w; sx++) {
        if (!Mask.get(m, sx, sy)) continue;
        const bx = x + sx;
        const by = y + sy;
        const outside = bx < 0 || by < 0 || bx >= b.w || by >= b.h;
        if (outside || Mask.get(b, bx, by)) {
          bad++;
          if (!Mask.get(edge, sx, sy)) ringOnly = false;
        }
      }
    }
    return { bad: bad, ringOnly: ringOnly };
  }

  function fits(state, m, x, y) {
    return badness(state, m, x, y).bad === 0;
  }

  function put(state, piece, x, y) {
    const m = maskOf(piece);
    Mask.blit(state.occ, m, x, y);
    Mask.toCells(m).forEach(function (c) { state.owner[(y + c[1]) * state.occ.w + (x + c[0])] = piece.i; });
    piece.pos = { x: x, y: y };
  }

  // 1 格内的候选偏移，按由近到远排序
  function nudgeOffsets() {
    const out = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx || dy) out.push([dx, dy]);
      }
    }
    out.sort(function (a, b) { return (Math.abs(a[0]) + Math.abs(a[1])) - (Math.abs(b[0]) + Math.abs(b[1])) || a[0] - b[0] || a[1] - b[1]; });
    return out;
  }
  const NUDGES = nudgeOffsets();

  // 松手：完全放得下就直接落位；只有最外一圈压到时在 1 格内微调；否则失败
  function tryDrop(state, i, x, y) {
    const piece = state.pieces[i];
    const m = maskOf(piece);
    const first = badness(state, m, x, y);
    if (first.bad === 0) {
      put(state, piece, x, y);
      return { ok: true, nudged: false, x: x, y: y };
    }
    if (first.ringOnly) {
      for (let k = 0; k < NUDGES.length; k++) {
        const nx = x + NUDGES[k][0];
        const ny = y + NUDGES[k][1];
        if (fits(state, m, nx, ny)) {
          put(state, piece, nx, ny);
          return { ok: true, nudged: true, x: nx, y: ny };
        }
      }
    }
    return { ok: false, nudged: false, x: x, y: y };
  }

  // 拿起，返回原位置
  function pickup(state, i) {
    const piece = state.pieces[i];
    if (!piece.pos) return null;
    const was = { x: piece.pos.x, y: piece.pos.y };
    const m = maskOf(piece);
    Mask.erase(state.occ, m, was.x, was.y);
    Mask.toCells(m).forEach(function (c) { state.owner[(was.y + c[1]) * state.occ.w + (was.x + c[0])] = -1; });
    piece.pos = null;
    return was;
  }

  function restore(state, i, was) {
    put(state, state.pieces[i], was.x, was.y);
  }

  // 改变姿态或朝向后，让新旧轮廓的中心尽量对齐
  function centered(piece, before, pos) {
    const after = maskOf(piece);
    return { x: pos.x + Math.round((before.w - after.w) / 2), y: pos.y + Math.round((before.h - after.h) / 2) };
  }

  function placedCount(state) {
    let n = 0;
    state.pieces.forEach(function (p) { if (p.pos) n++; });
    return n;
  }

  function status(state) {
    const total = state.occ.w * state.occ.h;
    const uncovered = total - Mask.count(state.occ);
    const placed = placedCount(state);
    return {
      placed: placed,
      total: state.pieces.length,
      uncovered: uncovered,
      budget: state.level.budget,
      complete: placed === state.pieces.length && uncovered <= state.level.budget,
    };
  }

  const api = { createPack: createPack, maskOf: maskOf, badness: badness, fits: fits, tryDrop: tryDrop, pickup: pickup, restore: restore, centered: centered, placedCount: placedCount, status: status };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') Object.assign(globalThis.TBT = globalThis.TBT || {}, { SpikePack: api });
})();
