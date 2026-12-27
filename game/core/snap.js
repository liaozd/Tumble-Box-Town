/* 贴靠吸附（摆盘切片）：在手指落点附近找「贴墙、精确相贴、压边」的最佳位置。纯逻辑。 */
(function () {
  'use strict';
  const Mask = (typeof module !== 'undefined' && module.exports) ? require('./mask.js') : globalThis.TBT.SpikeMask;
  const Shapes2 = (typeof module !== 'undefined' && module.exports) ? require('./shapes2.js') : globalThis.TBT.Shapes2;
  const Snug = (typeof module !== 'undefined' && module.exports) ? require('./snugrules.js') : globalThis.TBT.Snug;

  // 吸附半径（细格）与三种接触的权重
  const R = 3;
  const W_WALL = 2;
  const W_EXACT = 2;
  const W_SNUG = 1;
  const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
  const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  // 某个落点的接触得分
  function contact(state, piece, x, y) {
    const v = Snug.visOf(piece);
    const c = Snug.colOf(piece);
    const W = state.box.w;
    const H = state.box.h;
    let score = 0;
    // 贴墙：可见轮廓落在盒子最外一圈
    M_toCells(v).forEach(function (q) {
      const X = x + q[0];
      const Y = y + q[1];
      if (X === 0 || Y === 0 || X === W - 1 || Y === H - 1) score += W_WALL;
    });
    for (let i = 0; i < state.pieces.length; i++) {
      const q = state.pieces[i];
      if (!q.pos || q === piece) continue;
      const qv = Snug.visOf(q);
      const qx = q.pos.x;
      const qy = q.pos.y;
      // 包围盒膨胀 1 格后不相交则跳过
      if (qx + qv.w < x || x + v.w < qx || qy + qv.h < y || y + v.h < qy) continue;
      const ov = Mask.overlapCount(v, x, y, qv, qx, qy);
      if (ov > 0) {
        // 压边：可见有重叠，数碰撞轮廓的 4 邻接
        const qc = Snug.colOf(q);
        for (let d = 0; d < 4; d++) score += W_SNUG * Mask.overlapCount(c, x + DIRS4[d][0], y + DIRS4[d][1], qc, qx, qy);
      } else {
        // 精确相贴：可见不重叠，数 8 邻接
        for (let d = 0; d < 8; d++) score += W_EXACT * Mask.overlapCount(v, x + DIRS8[d][0], y + DIRS8[d][1], qv, qx, qy);
      }
    }
    return score;
  }
  function M_toCells(m) { return Mask.toCells(m); }

  // fx/fy 是四舍五入到细格的手指落点。返回 { x, y, contact }；contact 为 0 表示落在格点上
  function snap(state, piece, fx, fy) {
    const L = Shapes2.LATTICE;
    const bx = Math.round(fx / L) * L;
    const by = Math.round(fy / L) * L;
    let best = null;
    for (let y = by - R; y <= by + R; y++) {
      for (let x = bx - R; x <= bx + R; x++) {
        if (!Snug.fits(state, piece, x, y)) continue;
        const s = contact(state, piece, x, y);
        if (s === 0) continue;
        const d = (x - bx) * (x - bx) + (y - by) * (y - by);
        if (!best || s > best.contact || (s === best.contact && d < best.d)) best = { x: x, y: y, contact: s, d: d };
      }
    }
    if (best) return { x: best.x, y: best.y, contact: best.contact };
    return { x: bx, y: by, contact: 0 };
  }

  const api = { R: R, W_WALL: W_WALL, W_EXACT: W_EXACT, W_SNUG: W_SNUG, contact: contact, snap: snap };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') Object.assign(globalThis.TBT = globalThis.TBT || {}, { Snap: api });
})();
