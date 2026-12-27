/* 压边规则（摆盘切片）：放置、拿起、删除、覆盖率、大连洞检测、导出与载入。纯逻辑。 */
(function () {
  'use strict';
  const Mask = (typeof module !== 'undefined' && module.exports) ? require('./mask.js') : globalThis.TBT.SpikeMask;

  // 目标覆盖率：摆盘页用它显示「码满」徽标，正式关卡以后由参考摆法定
  const TARGET = 0.9;
  // 单个连通空隙超过盒子面积这个比例时提示
  const HOLE_RATIO = 0.08;

  function createStudio(box) {
    return {
      box: { w: box.w, h: box.h },
      colBoard: Mask.create(box.w, box.h), // 已放点心碰撞轮廓的并集
      pieces: [],
      nextId: 1,
    };
  }

  function addPiece(state, type) {
    const p = { id: state.nextId++, type: type, rot: 0, pos: null };
    state.pieces.push(p);
    return p;
  }

  function visOf(piece) { return piece.type.orisV[piece.rot]; }
  function colOf(piece) { return piece.type.orisC[piece.rot]; }

  function fits(state, piece, x, y) {
    const c = colOf(piece);
    if (x < 0 || y < 0 || x + c.w > state.box.w || y + c.h > state.box.h) return false;
    return Mask.overlapCount(state.colBoard, 0, 0, c, x, y) === 0;
  }

  function place(state, piece, x, y) {
    Mask.blit(state.colBoard, colOf(piece), x, y);
    piece.pos = { x: x, y: y };
  }

  function tryDrop(state, piece, x, y) {
    if (piece.pos) return { ok: false };
    if (!fits(state, piece, x, y)) return { ok: false };
    place(state, piece, x, y);
    return { ok: true };
  }

  function pickup(state, piece) {
    if (!piece.pos) return null;
    const was = { x: piece.pos.x, y: piece.pos.y, rot: piece.rot };
    Mask.erase(state.colBoard, colOf(piece), was.x, was.y);
    piece.pos = null;
    return was;
  }

  function restore(state, piece, was) {
    piece.rot = was.rot;
    place(state, piece, was.x, was.y);
  }

  function removePiece(state, piece) {
    if (piece.pos) pickup(state, piece);
    const i = state.pieces.indexOf(piece);
    if (i >= 0) state.pieces.splice(i, 1);
  }

  // 已放点心的原地旋转：新碰撞轮廓放得下才生效
  function rotatePlaced(state, piece) {
    if (!piece.pos) return false;
    const before = visOf(piece);
    const was = pickup(state, piece);
    piece.rot = (piece.rot + 1) % 4;
    const after = visOf(piece);
    const x = was.x + Math.round((before.w - after.w) / 2);
    const y = was.y + Math.round((before.h - after.h) / 2);
    if (fits(state, piece, x, y)) {
      place(state, piece, x, y);
      return true;
    }
    restore(state, piece, was);
    return false;
  }

  // 点按命中：从最上层（数组末尾）往下找可见轮廓盖住的点心
  function pieceAt(state, x, y) {
    for (let i = state.pieces.length - 1; i >= 0; i--) {
      const p = state.pieces[i];
      if (!p.pos) continue;
      const v = visOf(p);
      const cx = x - p.pos.x;
      const cy = y - p.pos.y;
      if (cx >= 0 && cy >= 0 && cx < v.w && cy < v.h && Mask.get(v, cx, cy)) return p;
    }
    return null;
  }

  // 可见轮廓的并集（压边重叠只算一次）
  function unionVis(state) {
    const u = Mask.create(state.box.w, state.box.h);
    state.pieces.forEach(function (p) {
      if (p.pos) Mask.blit(u, visOf(p), p.pos.x, p.pos.y);
    });
    return u;
  }

  // 可见覆盖率
  function coverage(state) {
    return Mask.count(unionVis(state)) / (state.box.w * state.box.h);
  }

  // 连通空隙：在可见并集的空白处做洪水填充，返回面积超过阈值的大洞
  function holes(state) {
    const u = unionVis(state);
    const total = state.box.w * state.box.h;
    const seen = Mask.create(state.box.w, state.box.h);
    const out = [];
    for (let y = 0; y < state.box.h; y++) {
      for (let x = 0; x < state.box.w; x++) {
        if (Mask.get(u, x, y) || Mask.get(seen, x, y)) continue;
        let area = 0;
        let x0 = x, y0 = y, x1 = x, y1 = y;
        const st = [[x, y]];
        Mask.set(seen, x, y, 1);
        while (st.length) {
          const c = st.pop();
          area++;
          x0 = Math.min(x0, c[0]); y0 = Math.min(y0, c[1]);
          x1 = Math.max(x1, c[0]); y1 = Math.max(y1, c[1]);
          [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
            const nx = c[0] + d[0];
            const ny = c[1] + d[1];
            if (nx < 0 || ny < 0 || nx >= state.box.w || ny >= state.box.h) return;
            if (Mask.get(u, nx, ny) || Mask.get(seen, nx, ny)) return;
            Mask.set(seen, nx, ny, 1);
            st.push([nx, ny]);
          });
        }
        if (area > total * HOLE_RATIO) out.push({ x0: x0, y0: y0, x1: x1, y1: y1, area: area });
      }
    }
    return out;
  }

  function status(state, target) {
    const cov = coverage(state);
    const t = target == null ? TARGET : target;
    return {
      placed: state.pieces.filter(function (p) { return p.pos; }).length,
      total: state.pieces.length,
      coverage: cov,
      target: t,
      complete: cov >= t,
      holes: holes(state),
    };
  }

  // 导出与载入。data 是普通对象，由调用方负责 JSON 往返
  function serialize(state) {
    return {
      version: 1,
      box: { w: state.box.w, h: state.box.h },
      pieces: state.pieces.filter(function (p) { return p.pos; }).map(function (p) {
        return { t: p.type.id, r: p.rot, x: p.pos.x, y: p.pos.y };
      }),
    };
  }

  // load 按 data 重建；要求 TYPES 里有对应的形状。返回 { state, skipped }
  function load(data, TYPES) {
    const state = createStudio(data.box);
    const skipped = [];
    (data.pieces || []).forEach(function (d) {
      const type = TYPES[d.t];
      if (!type) { skipped.push(d.t); return; }
      const p = addPiece(state, type);
      p.rot = ((d.r % 4) + 4) % 4;
      if (!tryDrop(state, p, d.x, d.y).ok) {
        removePiece(state, p);
        skipped.push(d.t + '@' + d.x + ',' + d.y);
      }
    });
    return { state: state, skipped: skipped };
  }

  const api = { TARGET: TARGET, HOLE_RATIO: HOLE_RATIO, createStudio: createStudio, addPiece: addPiece, visOf: visOf, colOf: colOf, fits: fits, tryDrop: tryDrop, pickup: pickup, restore: restore, removePiece: removePiece, rotatePlaced: rotatePlaced, pieceAt: pieceAt, coverage: coverage, holes: holes, status: status, serialize: serialize, load: load };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') Object.assign(globalThis.TBT = globalThis.TBT || {}, { Snug: api });
})();
