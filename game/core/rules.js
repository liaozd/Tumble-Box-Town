/* 回合规则：命令栈与撤销、返工与提示计数、完成状态、星级。纯逻辑。 */
(function () {
  'use strict';
  const Board = (typeof module !== 'undefined' && module.exports) ? require('./board.js') : globalThis.TBT.Board;
  const Shapes = (typeof module !== 'undefined' && module.exports) ? require('./shapes.js') : globalThis.TBT.Shapes;

  const MAX_LEVEL = 10;

  function holesOf(level) {
    const holes = [];
    level.tiling.forEach(function (row, r) {
      for (let c = 0; c < row.length; c++) if (row[c] === '#') holes.push([r, c]);
    });
    return holes;
  }

  function dims(level) {
    return { w: level.tiling[0].length, h: level.tiling.length };
  }

  function createGame(level, index) {
    const d = dims(level);
    const letters = Object.keys(level.pieces).sort();
    const pieces = letters.map(function (L, i) {
      return { i: i, letter: L, type: level.pieces[L], rot: (level.startRot && level.startRot[L]) || 0, pos: null };
    });
    return {
      level: level,
      index: index || 0,
      board: Board.create(d.w, d.h, holesOf(level)),
      pieces: pieces,
      rework: 0,
      hints: 0,
      history: [],
    };
  }

  function cellsOfPiece(g, p) {
    return Board.cellsOf(g.board, p.type, p.rot, p.pos.row, p.pos.col);
  }

  function placedCount(g) {
    let n = 0;
    g.pieces.forEach(function (p) { if (p.pos) n++; });
    return n;
  }

  function isComplete(g) {
    return placedCount(g) === g.pieces.length;
  }

  function canUndo(g) {
    return g.history.length > 0;
  }

  // 剩余未放拼块按类型计数
  function remaining(g) {
    const counts = {};
    g.pieces.forEach(function (p) {
      if (!p.pos) counts[p.type] = (counts[p.type] || 0) + 1;
    });
    return counts;
  }

  function put(g, p, row, col) {
    const cells = Board.fits(g.board, p.type, p.rot, row, col);
    if (!cells) return false;
    p.pos = { row: row, col: col };
    Board.place(g.board, p.i, cells);
    return true;
  }

  function takeOff(g, p) {
    Board.clear(g.board, cellsOfPiece(g, p));
    p.pos = null;
  }

  // 拖拽过程中临时拿起已放点心：不进命令栈、不计返工
  function pickup(g, pieceIndex) {
    const p = g.pieces[pieceIndex];
    if (!p.pos) return null;
    const was = { row: p.pos.row, col: p.pos.col, rot: p.rot };
    takeOff(g, p);
    return was;
  }

  // 放回原位（拖拽失败或被中断时），不计返工
  function restore(g, pieceIndex, row, col, rot) {
    const p = g.pieces[pieceIndex];
    if (p.pos) return false;
    p.rot = rot;
    return put(g, p, row, col);
  }

  // 把托盘上的点心放进盒子。首次放置不计返工
  function place(g, pieceIndex, row, col) {
    const p = g.pieces[pieceIndex];
    if (p.pos) return false;
    if (!put(g, p, row, col)) return false;
    g.history.push({ kind: 'place', piece: p.i, prev: null });
    return true;
  }

  // 挪动已落位的点心；放回原位不算返工
  function move(g, pieceIndex, row, col) {
    const p = g.pieces[pieceIndex];
    if (!p.pos) return false;
    const prev = { row: p.pos.row, col: p.pos.col };
    if (prev.row === row && prev.col === col) return false;
    takeOff(g, p);
    if (!put(g, p, row, col)) {
      put(g, p, prev.row, prev.col);
      return false;
    }
    g.rework++;
    g.history.push({ kind: 'move', piece: p.i, prev: prev });
    return true;
  }

  // 拖拽已放点心后松手：新位置计返工；放回原位不计；放不下则回到原位
  function dropMoved(g, pieceIndex, row, col, was) {
    const p = g.pieces[pieceIndex];
    if (p.pos) return false;
    p.rot = was.rot;
    if (row === was.row && col === was.col) {
      put(g, p, row, col); // 放回原位，不计返工
      return false;
    }
    if (!put(g, p, row, col)) {
      put(g, p, was.row, was.col);
      return false;
    }
    g.rework++;
    g.history.push({ kind: 'move', piece: p.i, prev: { row: was.row, col: was.col } });
    return true;
  }

  // 托盘上的点心旋转，不改变盘面，不进命令栈。只有一种朝向的点心转不动
  function rotateTray(g, pieceIndex) {
    const p = g.pieces[pieceIndex];
    if (p.pos || Shapes.rotCount(p.type) === 1) return false;
    p.rot = (p.rot + 1) % Shapes.rotCount(p.type);
    return true;
  }

  // 已落位的点心原地旋转，合法则计一次返工。只有一种朝向的点心转不动，也不计返工
  function rotatePlaced(g, pieceIndex) {
    const p = g.pieces[pieceIndex];
    if (!p.pos || Shapes.rotCount(p.type) === 1) return false;
    const prevRot = p.rot;
    const pos = { row: p.pos.row, col: p.pos.col };
    const next = (p.rot + 1) % Shapes.rotCount(p.type);
    // 旋转后尽量让包围盒留在原地附近
    const b0 = Shapes.bounds(Shapes.cellsAt(p.type, p.rot));
    const b1 = Shapes.bounds(Shapes.cellsAt(p.type, next));
    const row = pos.row + Math.round((b0.h - b1.h) / 2);
    const col = pos.col + Math.round((b0.w - b1.w) / 2);
    takeOff(g, p);
    p.rot = next;
    if (!put(g, p, row, col)) {
      p.rot = prevRot;
      put(g, p, pos.row, pos.col);
      return false;
    }
    g.rework++;
    g.history.push({ kind: 'rotate', piece: p.i, prev: pos, prevRot: prevRot });
    return true;
  }

  // 全部收回托盘。盘面非空时计一次返工
  function reset(g) {
    const snapshot = [];
    g.pieces.forEach(function (p) {
      snapshot.push({ pos: p.pos ? { row: p.pos.row, col: p.pos.col } : null, rot: p.rot });
      if (p.pos) takeOff(g, p);
    });
    const empty = snapshot.every(function (s) { return !s.pos; });
    if (empty) return false;
    g.rework++;
    g.history.push({ kind: 'reset', snapshot: snapshot });
    return true;
  }

  // 撤销最近一次改变盘面的操作，计一次返工
  function undo(g) {
    const cmd = g.history.pop();
    if (!cmd) return false;
    const p = g.pieces[cmd.piece == null ? -1 : cmd.piece];
    if (cmd.kind === 'reset') {
      g.pieces.forEach(function (q, i) {
        const s = cmd.snapshot[i];
        q.rot = s.rot;
        if (s.pos) put(g, q, s.pos.row, s.pos.col);
      });
    } else {
      if (p.pos) takeOff(g, p);
      p.rot = cmd.prevRot != null ? cmd.prevRot : p.rot;
      if (cmd.prev) put(g, p, cmd.prev.row, cmd.prev.col);
    }
    g.rework++;
    return true;
  }

  function markHint(g) {
    g.hints++;
  }

  // 1 星保底，「一次码对」与「没用提示」各加 1 星
  function stars(g) {
    return 1 + (g.rework === 0 ? 1 : 0) + (g.hints === 0 ? 1 : 0);
  }

  function stamps(g) {
    return { clean: g.rework === 0, noHint: g.hints === 0 };
  }

  const api = { MAX_LEVEL: MAX_LEVEL, holesOf: holesOf, dims: dims, createGame: createGame, cellsOfPiece: cellsOfPiece, placedCount: placedCount, isComplete: isComplete, canUndo: canUndo, remaining: remaining, pickup: pickup, restore: restore, dropMoved: dropMoved, place: place, move: move, rotateTray: rotateTray, rotatePlaced: rotatePlaced, reset: reset, undo: undo, markHint: markHint, stars: stars, stamps: stamps };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') Object.assign(globalThis.TBT = globalThis.TBT || {}, { Rules: api });
})();
