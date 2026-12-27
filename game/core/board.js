/* 盘面：格子占用、卡槽、放置合法性。纯逻辑，不依赖任何平台能力。 */
(function () {
  'use strict';
  const Shapes = (typeof module !== 'undefined' && module.exports) ? require('./shapes.js') : globalThis.TBT.Shapes;

  const EMPTY = -1;
  const BLOCKED = -2;

  function create(w, h, holes) {
    const occ = new Int16Array(w * h).fill(EMPTY);
    (holes || []).forEach(function (c) { occ[c[0] * w + c[1]] = BLOCKED; });
    return { w: w, h: h, occ: occ };
  }

  function idx(b, r, c) {
    return r * b.w + c;
  }

  function inside(b, r, c) {
    return r >= 0 && c >= 0 && r < b.h && c < b.w;
  }

  function canPlace(b, cells) {
    for (let i = 0; i < cells.length; i++) {
      if (b.occ[cells[i]] !== EMPTY) return false;
    }
    return true;
  }

  // 以 (row, col) 为包围盒左上角放置 type/rot，返回格下标数组；放不下返回 null
  function fits(b, type, rot, row, col) {
    const cs = Shapes.cellsAt(type, rot);
    const cells = [];
    for (let i = 0; i < cs.length; i++) {
      const r = row + cs[i][0];
      const c = col + cs[i][1];
      if (!inside(b, r, c)) return null;
      const k = idx(b, r, c);
      if (b.occ[k] !== EMPTY) return null;
      cells.push(k);
    }
    return cells;
  }

  // 只算格下标、不检查占用（用于已落位的拼块自己的格子）
  function cellsOf(b, type, rot, row, col) {
    const cs = Shapes.cellsAt(type, rot);
    const cells = [];
    for (let i = 0; i < cs.length; i++) {
      const r = row + cs[i][0];
      const c = col + cs[i][1];
      if (!inside(b, r, c)) return null;
      cells.push(idx(b, r, c));
    }
    return cells;
  }

  function place(b, pieceIndex, cells) {
    for (let i = 0; i < cells.length; i++) b.occ[cells[i]] = pieceIndex;
  }

  function clear(b, cells) {
    for (let i = 0; i < cells.length; i++) b.occ[cells[i]] = EMPTY;
  }

  function hasAnyPlacement(b, type) {
    const oris = Shapes.ORI[type];
    for (let o = 0; o < oris.length; o++) {
      const cs = oris[o];
      const bd = Shapes.bounds(cs);
      for (let r = 0; r <= b.h - bd.h; r++) {
        for (let c = 0; c <= b.w - bd.w; c++) {
          if (fits(b, type, o, r, c)) return true;
        }
      }
    }
    return false;
  }

  function emptyCount(b) {
    let n = 0;
    for (let i = 0; i < b.occ.length; i++) if (b.occ[i] === EMPTY) n++;
    return n;
  }

  function cellCount(b) {
    let n = 0;
    for (let i = 0; i < b.occ.length; i++) if (b.occ[i] !== BLOCKED) n++;
    return n;
  }

  function snapshot(b) {
    return Int16Array.from(b.occ);
  }

  const api = { EMPTY: EMPTY, BLOCKED: BLOCKED, create: create, idx: idx, inside: inside, canPlace: canPlace, fits: fits, cellsOf: cellsOf, place: place, clear: clear, hasAnyPlacement: hasAnyPlacement, emptyCount: emptyCount, cellCount: cellCount, snapshot: snapshot };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') Object.assign(globalThis.TBT = globalThis.TBT || {}, { Board: api });
})();
