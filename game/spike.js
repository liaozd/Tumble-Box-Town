/* 试验页（试验切片）：启动、主循环与三种手势。点一下旋转、长按切换姿态、拖动放置。
   复用现有的平台适配层与动效工具，不改动它们。 */
(function () {
  'use strict';
  const TBT = globalThis.TBT;
  const Mask = TBT.SpikeMask;
  const Pack = TBT.SpikePack;
  const View = TBT.SpikeView;
  const Fx = TBT.Fx;
  const LEVEL = TBT.SpikeLevel.LEVEL;

  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');
  const P = TBT.WebPlatform.createPlatform(canvas);

  const LONG_MS = 350;   // 按住多久算长按
  const MOVE_PX = 12;    // 移动超过这个距离算拖动

  const app = {
    P: P,
    pack: Pack.createPack(LEVEL),
    layout: null,
    fit: { scale: 1, ox: 0, oy: 0 },
    drag: null,
    press: null,
    flip: {},      // 每块点心的压扁动画进度
    shakes: {},    // 失败时的抖动
    shakeFx: Fx.createShake(),
    particles: Fx.createParticles(),
    gapRuns: [],
    hits: [],
    time: 0,
    showFps: P.queryFlag('fps'),
    fpsText: '',
    hit: function (id, x, y, w, h) { this.hits.push({ id: id, x: x, y: y, w: w, h: h }); },
  };

  function sfx(name) {
    P.audio.play(name);
  }

  function refreshGaps() {
    app.gapRuns = View.gapRuns(app.pack);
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
    app.layout = View.buildLayout(app.pack.level, P.viewport.safe().t / scale, P.viewport.safe().b / scale);
  }
  P.viewport.onChange(refit);

  // ---------- 命中 ----------
  function hitAt(x, y) {
    for (let i = app.hits.length - 1; i >= 0; i--) {
      const h = app.hits[i];
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
    }
    return null;
  }

  function cellOf(x, y) {
    const b = app.layout.box;
    return { cx: Math.floor((x - b.x) / b.cellPx), cy: Math.floor((y - b.y) / b.cellPx) };
  }

  function placedPieceAt(x, y) {
    const c = cellOf(x, y);
    const occ = app.pack.occ;
    if (c.cx < 0 || c.cy < 0 || c.cx >= occ.w || c.cy >= occ.h) return null;
    const k = app.pack.owner[c.cy * occ.w + c.cx];
    return k >= 0 ? app.pack.pieces[k] : null;
  }

  function trayPieceAt(x, y) {
    const pieces = app.pack.pieces;
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i];
      if (p.pos) continue;
      const s = app.layout.slots[p.i];
      if (x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) return p;
    }
    return null;
  }

  // ---------- 操作 ----------
  function fail(piece) {
    app.shakes[piece.i] = 0;
    sfx('invalid');
    app.shakeFx.hit(2, 100);
  }

  function squash(piece, dur) {
    app.flip[piece.i] = { t: 0, dur: dur };
  }

  // 点一下：平面内旋转 90 度
  function rotate(piece) {
    if (!piece.pos) {
      piece.rot = (piece.rot + 1) % 4;
      sfx('rotate');
      return;
    }
    const before = Pack.maskOf(piece);
    const was = Pack.pickup(app.pack, piece.i);
    piece.rot = (piece.rot + 1) % 4;
    const at = Pack.centered(piece, before, was);
    if (Pack.fits(app.pack, Pack.maskOf(piece), at.x, at.y)) {
      Pack.tryDrop(app.pack, piece.i, at.x, at.y);
      sfx('rotate');
    } else {
      piece.rot = (piece.rot + 3) % 4;
      Pack.restore(app.pack, piece.i, was);
      fail(piece);
    }
    refreshGaps();
  }

  // 长按：在姿态之间循环
  function switchPose(piece) {
    const n = piece.type.poses.length;
    if (n < 2) return false;
    const prev = piece.pose;
    const apply = function () { piece.pose = (piece.pose + 1) % n; };
    if (!piece.pos) {
      apply();
      squash(piece, 260);
      sfx('rotate');
      return true;
    }
    const before = Pack.maskOf(piece);
    const was = Pack.pickup(app.pack, piece.i);
    apply();
    const at = Pack.centered(piece, before, was);
    if (Pack.fits(app.pack, Pack.maskOf(piece), at.x, at.y)) {
      Pack.tryDrop(app.pack, piece.i, at.x, at.y);
      squash(piece, 260);
      sfx('rotate');
    } else {
      piece.pose = prev;
      Pack.restore(app.pack, piece.i, was);
      fail(piece);
      return false;
    }
    refreshGaps();
    return true;
  }

  function reset() {
    app.pack.pieces.forEach(function (p) {
      if (p.pos) Pack.pickup(app.pack, p.i);
      p.pose = 0;
      p.rot = 0;
    });
    app.drag = null;
    app.press = null;
    refreshGaps();
    sfx('click');
  }

  // ---------- 拖拽 ----------
  function topLeftOf(piece) {
    const L = app.layout;
    const m = Pack.maskOf(piece);
    if (piece.pos) {
      return { x: L.box.x + piece.pos.x * L.box.cellPx, y: L.box.y + piece.pos.y * L.box.cellPx, scale: L.box.z };
    }
    const s = L.slots[piece.i];
    return { x: s.x + (s.w - m.w * Mask.CELL * L.trayScale) / 2, y: s.y + (s.h - m.h * Mask.CELL * L.trayScale) / 2, scale: L.trayScale };
  }

  function beginDrag(pt) {
    const piece = app.press.piece;
    const m = Pack.maskOf(piece);
    const tl = topLeftOf(piece);
    const was = piece.pos ? Pack.pickup(app.pack, piece.i) : null;
    refreshGaps();
    app.drag = {
      piece: piece,
      was: was,
      fx: Fx.clamp((app.press.x - tl.x) / (m.w * Mask.CELL * tl.scale), 0.1, 0.9),
      fy: Fx.clamp((app.press.y - tl.y) / (m.h * Mask.CELL * tl.scale), 0.1, 0.9),
      x: pt.x,
      y: pt.y - 40,
      cells: null,
      valid: false,
      cx: 0,
      cy: 0,
      // 画面上的缩放从托盘大小平滑过渡到盒子里的大小
      scale: tl.scale,
      drawX: tl.x,
      drawY: tl.y,
    };
    updateSnap();
    sfx('pick');
  }

  function updateSnap() {
    const d = app.drag;
    const L = app.layout;
    const m = Pack.maskOf(d.piece);
    const w = m.w * Mask.CELL * L.box.z;
    const h = m.h * Mask.CELL * L.box.z;
    d.px = d.x - d.fx * w;
    d.py = d.y - d.fy * h;
    d.cx = Math.round((d.px - L.box.x) / L.box.cellPx);
    d.cy = Math.round((d.py - L.box.y) / L.box.cellPx);
    d.cells = Mask.toCells(m);
    d.valid = Pack.fits(app.pack, m, d.cx, d.cy);
    d.drawX = d.x - d.fx * m.w * Mask.CELL * d.scale;
    d.drawY = d.y - d.fy * m.h * Mask.CELL * d.scale;
  }

  function drop() {
    const d = app.drag;
    app.drag = null;
    const piece = d.piece;
    const r = Pack.tryDrop(app.pack, piece.i, d.cx, d.cy);
    if (r.ok) {
      squash(piece, 200);
      const L = app.layout;
      const m = Pack.maskOf(piece);
      app.particles.burst(L.box.x + (r.x + m.w / 2) * L.box.cellPx, L.box.y + (r.y + m.h / 2) * L.box.cellPx, '#d9a95c', 6, 40);
      app.shakeFx.hit(2, 100);
      sfx('place');
      P.haptics.tap();
    } else {
      if (d.was) Pack.restore(app.pack, piece.i, d.was);
      fail(piece);
    }
    refreshGaps();
  }

  function cancelDrag() {
    const d = app.drag;
    app.drag = null;
    if (d && d.was) Pack.restore(app.pack, d.piece.i, d.was);
    refreshGaps();
  }

  // ---------- 输入 ----------
  function onDown(pt) {
    const h = hitAt(pt.x, pt.y);
    if (h) {
      if (h.id === 'reset') { reset(); return; }
      return;
    }
    if (app.drag) return;
    const piece = placedPieceAt(pt.x, pt.y) || trayPieceAt(pt.x, pt.y);
    if (piece) app.press = { piece: piece, x: pt.x, y: pt.y, t0: app.time, long: false };
  }

  function onMove(pt) {
    if (app.press && !app.drag) {
      const dx = pt.x - app.press.x;
      const dy = pt.y - app.press.y;
      if (dx * dx + dy * dy > MOVE_PX * MOVE_PX) beginDrag(pt);
    }
    if (app.drag) {
      app.drag.x = pt.x;
      app.drag.y = pt.y - 40;
      updateSnap();
    }
  }

  function onUp() {
    if (app.drag) { drop(); app.press = null; return; }
    if (app.press) {
      // 没触发过长按就松手，算点按（不留 300 到 350 毫秒之间的死区）
      if (!app.press.long) rotate(app.press.piece);
      app.press = null;
    }
  }

  function onCancel() {
    cancelDrag();
    app.press = null;
  }

  P.input.on('down', function (pt) { P.audio.unlock(); onDown(pt); });
  P.input.on('move', onMove);
  P.input.on('up', onUp);
  P.input.on('cancel', onCancel);
  P.lifecycle.onHide(onCancel);

  // ---------- 每帧 ----------
  function update(dt) {
    app.time += dt;
    // 长按：按住达到时长且还没开始拖动
    if (app.press && !app.drag && !app.press.long && app.time - app.press.t0 >= LONG_MS) {
      app.press.long = true;
      if (switchPose(app.press.piece)) P.haptics.tap();
    }
    for (const k in app.flip) {
      app.flip[k].t += dt;
      if (app.flip[k].t >= app.flip[k].dur) delete app.flip[k];
    }
    for (const k in app.shakes) {
      app.shakes[k] += dt;
      if (app.shakes[k] > 260) delete app.shakes[k];
    }
    app.shakeFx.update(dt);
    app.particles.update(dt);
    if (app.drag) {
      app.drag.scale += (app.layout.box.z - app.drag.scale) * Math.min(1, dt / 70);
      updateSnap();
    }
  }

  app.shakeOf = function (i) {
    const t = app.shakes[i];
    return t == null ? 0 : Math.sin(t / 22) * 7 * (1 - t / 260);
  };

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
    step(dt);
    P.requestFrame(frame);
  }

  // 推进一帧：更新 + 绘制
  function step(dt) {
    update(dt);
    const off = app.shakeFx.offset();
    app.hits.length = 0;
    ctx.save();
    ctx.translate(off.x, off.y);
    View.draw(ctx, app);
    app.particles.draw(ctx);
    ctx.restore();
  }

  refit();
  refreshGaps();
  if (P.queryFlag('debug')) {
    // 调试句柄：可手动推进帧，供自动化验证使用
    app.step = step;
    globalThis.__spike = app;
  }
  P.requestFrame(frame);
})();
