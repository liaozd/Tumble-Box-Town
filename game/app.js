/* 启动、场景状态机与主循环。把纯逻辑核心、绘制和平台适配层接在一起。 */
(function () {
  'use strict';
  const TBT = globalThis.TBT;
  const Shapes = TBT.Shapes;
  const Board = TBT.Board;
  const Solver = TBT.Solver;
  const Rules = TBT.Rules;
  const Progress = TBT.Progress;
  const View = TBT.View;
  const Fx = TBT.Fx;
  const Art = TBT.Art;
  const LEVELS = TBT.LEVELS;

  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');
  const P = TBT.WebPlatform.createPlatform(canvas);

  const STEP_NODES = 4000;     // 每帧最多推进的搜索节点
  const ANALYSIS_MS = 600;     // 单次分析的总时间预算
  const ANALYSIS_DELAY = 220;  // 落位动效结束后再开始分析
  const IDLE_MS = 6000;        // 软卡住：闲置多久才提醒
  const HINT_MS = 2500;
  const CARRY_MS = 2000;

  const app = {
    P: P,
    progress: Progress.load(P.storage),
    scene: 'title',
    game: null,
    layout: null,
    fit: { scale: 1, ox: 0, oy: 0 },

    drag: null,
    press: null,
    tweens: Fx.createTweens(),
    particles: Fx.createParticles(),
    shake: Fx.createShake(),
    pieceFx: {},

    analysisState: 'idle',
    analysisAt: 0,
    search: null,
    searchStarted: 0,
    analysisResult: null,
    analysisDoneAt: 0,
    changeAt: 0,
    bubbleHiddenAt: 0,
    lastInputAt: 0,

    bubble: null,
    hint: null,
    toast: null,
    carry: null,
    result: null,

    taught: { drag: false, picked: false, rotate: false },
    elapsed: 0,
    time: 0,
    showFps: P.queryFlag('fps'),
    fpsText: '',
    hits: [],
    hit: function (id, x, y, w, h) { this.hits.push({ id: id, x: x, y: y, w: w, h: h }); },
  };
  P.audio.setEnabled(app.progress.sound);

  function sfx(name) {
    P.audio.play(name);
  }

  function persist() {
    Progress.save(P.storage, app.progress);
  }

  function toast(text) {
    app.toast = { text: text, until: app.time + 1800 };
  }

  // ---------- 画面适配 ----------
  function refit() {
    const vw = P.viewport.vw();
    const vh = P.viewport.vh();
    const dpr = P.viewport.dpr();
    const scale = Math.min(vw / View.W, vh / View.H);
    app.fit = { scale: scale, ox: (vw - View.W * scale) / 2, oy: (vh - View.H * scale) / 2 };
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    canvas.style.width = vw + 'px';
    canvas.style.height = vh + 'px';
    P.input.setTransform(app.fit);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * app.fit.ox, dpr * app.fit.oy);
    if (app.game) app.layout = View.buildLayout(app.game, safeTop(), safeBottom());
  }
  function safeTop() { return P.viewport.safe().t / app.fit.scale; }
  function safeBottom() { return P.viewport.safe().b / app.fit.scale; }
  P.viewport.onChange(function () { refit(); });

  // ---------- 关卡流转 ----------
  function clearTable() {
    app.drag = null;
    app.press = null;
    app.bubble = null;
    app.hint = null;
    app.toast = null;
    app.carry = null;
    app.result = null;
    app.analysisState = 'idle';
    app.analysisResult = null;
    app.search = null;
    app.pieceFx = {};
    app.tweens.clear();
    app.particles.clear();
  }

  function startLevel(index) {
    clearTable();
    app.game = Rules.createGame(LEVELS[index], index);
    app.layout = View.buildLayout(app.game, safeTop(), safeBottom());
    app.elapsed = 0;
    app.changeAt = app.time;
    app.lastInputAt = app.time;
    app.bubbleHiddenAt = 0;
    app.scene = 'play';
  }

  // ---------- 盘面变化后的统一处理 ----------
  function afterChange() {
    app.bubble = null;
    app.hint = null;
    app.analysisResult = null;
    app.search = null;
    app.changeAt = app.time;
    app.bubbleHiddenAt = 0;
    if (Rules.isComplete(app.game)) {
      app.analysisState = 'idle';
      sfx('done');
    } else {
      app.analysisState = 'pending';
      app.analysisAt = app.time + ANALYSIS_DELAY;
    }
  }

  function finishAnalysis(res) {
    app.analysisState = 'done';
    app.analysisResult = res;
    app.analysisDoneAt = app.time;
  }

  function showBubble(reason) {
    app.bubble = { reason: reason };
    app.hint = null;
    if (reason === 'hard') {
      sfx('stuck');
      app.shake.hit(4, 160);
    } else {
      sfx('hint');
    }
  }

  function doHint() {
    const g = app.game;
    if (Rules.isComplete(g)) return;
    const counts = Rules.remaining(g);
    const quick = Solver.quickCheck(g.board, counts);
    let sol = null;
    if (!quick) {
      const s = Solver.createSearch(g.board, counts, { nodeCap: 1500000 });
      let guard = 0;
      while (s.status === 'running' && guard++ < 4000) s.step(2000);
      if (s.status === 'solvable' || s.status === 'counted') sol = s.solution[0];
      if (s.status === 'unknown') {
        toast('这一步有点复杂，先自己试试');
        return;
      }
    }
    if (!sol) {
      toast('这样拼不满了，先撤一步吧');
      return;
    }
    const p = g.pieces.find(function (q) { return !q.pos && q.type === sol.type; });
    if (!p) return;
    app.hint = { pieceI: p.i, cells: sol.cells, until: app.time + HINT_MS };
    Rules.markHint(g);
    app.bubble = null;
    sfx('hint');
  }

  function doUndo() {
    if (!app.game || app.result || app.carry) return false;
    if (Rules.undo(app.game)) {
      afterChange();
      sfx('click');
    }
    return true;
  }

  // ---------- 输入 ----------
  function hitAt(x, y) {
    for (let i = app.hits.length - 1; i >= 0; i--) {
      const h = app.hits[i];
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
    }
    return null;
  }

  function onButton(id) {
    if (id === 'sound') {
      Progress.setSound(app.progress, !app.progress.sound);
      P.audio.setEnabled(app.progress.sound);
      persist();
      sfx('click');
      return true;
    }
    if (app.scene === 'title') {
      if (id === 'start') { sfx('click'); startLevel(Math.min(app.progress.unlocked, LEVELS.length - 1)); return true; }
      if (id === 'orders') { sfx('click'); app.scene = 'orders'; return true; }
      return false;
    }
    if (app.scene === 'orders') {
      if (id === 'back') { sfx('click'); app.scene = 'title'; return true; }
      if (id.indexOf('level-') === 0) {
        const i = Number(id.slice(6));
        if (Progress.isUnlocked(app.progress, i)) { sfx('click'); startLevel(i); }
        return true;
      }
      return false;
    }
    if (app.scene !== 'play') return false;
    if (app.result) {
      if (id === 'next') { sfx('click'); startLevel(app.game.index + 1); return true; }
      if (id === 'retry') { sfx('click'); startLevel(app.game.index); return true; }
      if (id === 'to-orders') { sfx('click'); clearTable(); app.scene = 'orders'; return true; }
      return false;
    }
    if (app.carry) return false;
    if (id === 'undo' || id === 'bubble-undo') return doUndo();
    if (id === 'reset') {
      if (Rules.reset(app.game)) { afterChange(); sfx('click'); }
      return true;
    }
    if (id === 'hint' || id === 'bubble-hint') { doHint(); return true; }
    if (id === 'bubble-close') {
      app.bubbleHiddenAt = app.time;
      app.bubble = null;
      sfx('click');
      return true;
    }
    if (id === 'carry') {
      if (Rules.isComplete(app.game)) {
        app.carry = { t: 0, steps: 0, stamped: false };
        app.analysisState = 'idle';
      }
      return true;
    }
    return false;
  }

  function pieceAt(x, y) {
    const g = app.game;
    const L = app.layout;
    // 点在已放大圆饼的圆内就取大圆饼，哪怕该格属于角上的小方糕
    for (let i = g.pieces.length - 1; i >= 0; i--) {
      const p = g.pieces[i];
      if (!p.pos || Shapes.kindOf(p.type) !== 'round' || p.type !== 'R3') continue;
      const bd = Shapes.bounds(Shapes.cellsAt(p.type, p.rot));
      const dx = x - (L.box.x + (p.pos.col + bd.w / 2) * L.cell);
      const dy = y - (L.box.y + (p.pos.row + bd.h / 2) * L.cell);
      const r = (bd.w * L.cell) / 2;
      if (dx * dx + dy * dy <= r * r) return p;
    }
    const c = Math.floor((x - L.box.x) / L.cell);
    const r = Math.floor((y - L.box.y) / L.cell);
    if (r >= 0 && c >= 0 && r < g.board.h && c < g.board.w) {
      const k = g.board.occ[r * g.board.w + c];
      if (k >= 0) return g.pieces[k];
    }
    return null;
  }

  function trayPieceAt(x, y) {
    const g = app.game;
    for (let i = 0; i < g.pieces.length; i++) {
      const p = g.pieces[i];
      if (p.pos) continue;
      const s = app.layout.slots[p.i];
      if (x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) return p;
    }
    return null;
  }

  function onDown(pt) {
    app.lastInputAt = app.time;
    const h = hitAt(pt.x, pt.y);
    if (h && onButton(h.id)) return;
    if (app.scene !== 'play' || app.result || app.carry) return;
    const placed = pieceAt(pt.x, pt.y);
    if (placed) { app.press = { piece: placed, x: pt.x, y: pt.y }; return; }
    const tray = trayPieceAt(pt.x, pt.y);
    if (tray) app.press = { piece: tray, x: pt.x, y: pt.y };
  }

  function beginDrag(pt) {
    const pr = app.press;
    const p = pr.piece;
    const L = app.layout;
    const bd = Shapes.bounds(Shapes.cellsAt(p.type, p.rot));
    const fromPlaced = !!p.pos;
    let was = null;
    let x0;
    let y0;
    let size;
    if (fromPlaced) {
      x0 = L.box.x + p.pos.col * L.cell;
      y0 = L.box.y + p.pos.row * L.cell;
      size = L.cell;
      was = Rules.pickup(app.game, p.i);
    } else {
      const s = L.slots[p.i];
      size = L.tcell;
      x0 = s.x + (s.w - bd.w * size) / 2;
      y0 = s.y + (s.h - bd.h * size) / 2;
    }
    app.drag = {
      piece: p,
      fromPlaced: fromPlaced,
      was: was,
      // 用按下点（而不是第一次移动的位置）算抓取比例，快速拖动时点心不会相对手指跳位
      fx: Fx.clamp((pr.x - x0) / (bd.w * size), 0.1, 0.9),
      fy: Fx.clamp((pr.y - y0) / (bd.h * size), 0.1, 0.9),
      x: pt.x,
      y: pt.y - 40,
      scale: fromPlaced ? 1 : L.tcell / L.cell,
      cells: null,
      valid: false,
      row: -1,
      col: -1,
    };
    app.taught.picked = true;
    updateSnap();
    sfx('pick');
  }

  function updateSnap() {
    const d = app.drag;
    const L = app.layout;
    const bd = Shapes.bounds(Shapes.cellsAt(d.piece.type, d.piece.rot));
    const left = d.x - d.fx * bd.w * L.cell;
    const top = d.y - d.fy * bd.h * L.cell;
    d.col = Math.round((left - L.box.x) / L.cell);
    d.row = Math.round((top - L.box.y) / L.cell);
    const cells = Board.fits(app.game.board, d.piece.type, d.piece.rot, d.row, d.col);
    d.cells = cells || Board.cellsOf(app.game.board, d.piece.type, d.piece.rot, d.row, d.col);
    d.valid = !!cells;
  }

  function endDrag() {
    const d = app.drag;
    app.drag = null;
    return d;
  }

  function drop() {
    const d = endDrag();
    const p = d.piece;
    const L = app.layout;
    if (d.valid) {
      const ok = d.fromPlaced ? Rules.dropMoved(app.game, p.i, d.row, d.col, d.was) : Rules.place(app.game, p.i, d.row, d.col);
      if (ok || p.pos) {
        afterChange();
        app.pieceFx[p.i] = { t: 0 };
        const bd = Shapes.bounds(Shapes.cellsAt(p.type, p.rot));
        app.particles.burst(L.box.x + (p.pos.col + bd.w / 2) * L.cell, L.box.y + (p.pos.row + bd.h / 2) * L.cell, Art.crumbColor(p.type), 8, L.cell);
        app.shake.hit(3, 120);
        sfx('place');
        P.haptics.tap();
        app.taught.drag = true;
        return;
      }
    }
    // 放不下：回到原位
    if (d.fromPlaced) Rules.restore(app.game, p.i, d.was.row, d.was.col, d.was.rot);
    sfx('invalid');
    app.shake.hit(2, 100);
  }

  function cancelDrag() {
    const d = endDrag();
    if (d && d.fromPlaced) Rules.restore(app.game, d.piece.i, d.was.row, d.was.col, d.was.rot);
  }

  function tap(pr) {
    const p = pr.piece;
    // 只有一种朝向的点心转不动：不抖动、不播音效、不计返工
    if (Shapes.rotCount(p.type) === 1) return;
    if (p.pos) {
      if (Rules.rotatePlaced(app.game, p.i)) {
        afterChange();
        app.pieceFx[p.i] = { t: 0 };
        sfx('rotate');
        app.taught.rotate = true;
      } else {
        app.pieceFx[p.i] = { t: 0, kind: 'shake' };
        sfx('invalid');
      }
      return;
    }
    if (Rules.rotateTray(app.game, p.i)) {
      sfx('rotate');
      app.taught.rotate = true;
    }
  }

  function onMove(pt) {
    app.lastInputAt = app.time;
    if (app.press && !app.drag) {
      const dx = pt.x - app.press.x;
      const dy = pt.y - app.press.y;
      if (dx * dx + dy * dy > 12 * 12) beginDrag(pt);
    }
    if (app.drag) {
      app.drag.x = pt.x;
      app.drag.y = pt.y - 40;
      updateSnap();
    }
  }

  function onUp(pt) {
    app.lastInputAt = app.time;
    if (app.carry) {
      // 提盒验收播放期间点按可跳过（刚按下「提走」的那一次松手不算）
      if (app.carry.t > 300) app.carry.t = CARRY_MS;
      return;
    }
    if (app.drag) { drop(); app.press = null; return; }
    if (app.press) { tap(app.press); app.press = null; }
  }

  function onCancel() {
    if (app.drag) cancelDrag();
    app.press = null;
  }

  P.input.on('down', function (pt) { P.audio.unlock(); onDown(pt); });
  P.input.on('move', onMove);
  P.input.on('up', onUp);
  P.input.on('cancel', onCancel);

  P.lifecycle.onHide(function () { onCancel(); });
  P.lifecycle.onShow(function () { app.lastInputAt = app.time; });

  // ---------- 每帧更新 ----------
  function update(dt) {
    app.time += dt;
    app.tweens.update(dt);
    app.particles.update(dt);
    app.shake.update(dt);
    for (const k in app.pieceFx) {
      app.pieceFx[k].t += dt;
      if (app.pieceFx[k].t > 200) delete app.pieceFx[k];
    }
    if (app.drag) app.drag.scale += (1 - app.drag.scale) * Math.min(1, dt / 60);

    if (app.scene !== 'play') return;
    const g = app.game;

    if (app.carry) {
      const c = app.carry;
      c.t += dt;
      const steps = Math.max(0, Math.min(4, Math.floor((c.t - 350) / 300) + 1));
      if (steps > c.steps && c.t < 1550) { c.steps = steps; sfx('step'); app.shake.hit(5, 120); }
      if (!c.stamped && c.t >= 1300) { c.stamped = true; sfx('stamp'); app.shake.hit(6, 160); }
      if (c.t >= CARRY_MS) finishCarry();
      return;
    }
    if (app.result) {
      app.result.t += dt;
      const r = app.result;
      const due = Math.max(0, Math.min(r.stars, Math.floor((r.t - 250) / 260) + 1));
      if (r.t >= 250 && due > r.played) { r.played = due; sfx('star'); }
      return;
    }

    if (!P.lifecycle.isHidden()) app.elapsed += dt;

    // 盘面分析：延后开始、每帧限量、总预算封顶
    if (app.analysisState === 'pending' && app.time >= app.analysisAt) {
      const res = Solver.analyze(g.board, Rules.remaining(g));
      if (res.status !== 'running') finishAnalysis(res);
      else {
        app.search = res.search;
        app.searchStarted = app.time;
        app.analysisState = 'running';
      }
    }
    if (app.analysisState === 'running') {
      app.search.step(STEP_NODES);
      if (app.search.status !== 'running') finishAnalysis(app.search);
      else if (app.time - app.searchStarted > ANALYSIS_MS) finishAnalysis({ status: 'unknown' });
    }

    // 求助气泡
    const res = app.analysisResult;
    if (res && res.status === 'unsolvable' && !app.bubble) {
      if (res.tier === 'hard') {
        if (app.time - app.changeAt >= 260 && app.bubbleHiddenAt < app.changeAt) showBubble('hard');
      } else {
        const since = Math.max(app.lastInputAt, app.analysisDoneAt, app.bubbleHiddenAt);
        if (app.time - since >= IDLE_MS) showBubble('soft');
      }
    }
  }

  function finishCarry() {
    const g = app.game;
    const stamps = Rules.stamps(g);
    Progress.recordResult(app.progress, g.level, g.index, Rules.stars(g));
    persist();
    app.result = { t: 0, played: 0, stars: Rules.stars(g), stamps: stamps, time: app.elapsed, rework: g.rework, hints: g.hints };
    app.carry = null;
  }

  // ---------- 主循环 ----------
  let last = 0;
  let fpsFrames = 0;
  let fpsTime = 0;
  function frame(ts) {
    const dt = Math.min(50, last ? ts - last : 16);
    last = ts;
    if (app.showFps) {
      fpsFrames++;
      fpsTime += dt;
      if (fpsTime >= 500) {
        app.fpsText = Math.round((fpsFrames * 1000) / fpsTime) + ' fps';
        fpsFrames = 0;
        fpsTime = 0;
      }
    }
    update(dt);
    app.hits.length = 0;
    View.draw(ctx, app);
    P.requestFrame(frame);
  }

  refit();
  // 调试句柄：仅在地址带 ?debug 时暴露，供自动化验证读取状态
  if (P.queryFlag('debug')) globalThis.__tbt = app;
  P.requestFrame(frame);
})();
