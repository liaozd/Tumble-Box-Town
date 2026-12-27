/* 摆盘台（摆盘切片）：启动、主循环与交互。
 * 模板无限取用、拖回托盘删除、点按旋转、导出/载入 JSON。复用平台适配层与动效工具。 */
(function () {
  'use strict';
  const TBT = globalThis.TBT;
  const Mask = TBT.SpikeMask;
  const Snug = TBT.Snug;
  const Shapes2 = TBT.Shapes2;
  const Snap = TBT.Snap;
  const View = TBT.StudioView;
  const Fx = TBT.Fx;

  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');
  const P = TBT.WebPlatform.createPlatform(canvas);
  const bar = document.getElementById('bar');
  const jsonBox = document.getElementById('json');

  const BOX = Shapes2.box(5, 6); // 5U x 6U 的摆盘用盒子，导出后即关卡数据
  const MOVE_PX = 12;

  const app = {
    P: P,
    state: Snug.createStudio(BOX),
    layout: null,
    fit: { scale: 1, ox: 0, oy: 0 },
    drag: null,
    press: null,
    templateRot: {},
    shakes: {},
    shakeFx: Fx.createShake(),
    particles: Fx.createParticles(),
    toast: null,
    time: 0,
    showFps: P.queryFlag('fps'),
  };

  function sfx(name) { P.audio.play(name); }

  function toast(text) { app.toast = { text: text, until: app.time + 2200 }; }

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
    app.layout = View.buildLayout(BOX, P.viewport.safe().t / scale, P.viewport.safe().b / scale);
  }
  P.viewport.onChange(refit);

  // ---------- 命中 ----------
  function templateAt(x, y) {
    const slots = app.layout.slots;
    for (let i = slots.length - 1; i >= 0; i--) {
      const s = slots[i];
      if (x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) return s.type;
    }
    return null;
  }

  function inTray(x, y) {
    const t = app.layout.tray;
    return x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h;
  }

  function inBox(x, y) {
    const b = app.layout.box;
    return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  }

  function fail(piece) {
    app.shakes[piece.id] = 0;
    sfx('invalid');
  }

  app.shakeOf = function (id) {
    const t = app.shakes[id];
    return t == null ? 0 : Math.sin(t / 22) * 7 * (1 - t / 260);
  };

  // ---------- 拖拽 ----------
  function beginDrag(pt) {
    const pr = app.press;
    let piece;
    let scale;
    let tl;
    let fromTemplate = null;
    let was = null;
    if (pr.kind === 'template') {
      fromTemplate = pr.type;
      piece = Snug.addPiece(app.state, pr.type);
      piece.rot = app.templateRot[pr.type.id] || 0;
      const m = Snug.visOf(piece);
      scale = app.layout.trayScale;
      tl = { x: pr.x - m.w * Mask.CELL * scale / 2, y: pr.y - m.h * Mask.CELL * scale / 2 };
    } else {
      piece = pr.piece;
      const m = Snug.visOf(piece);
      if (piece.pos) {
        was = Snug.pickup(app.state, piece);
        scale = app.layout.box.z;
        tl = { x: app.layout.box.x + was.x * app.layout.box.cellPx, y: app.layout.box.y + was.y * app.layout.box.cellPx };
      } else {
        scale = app.layout.trayScale;
        tl = { x: pt.x - m.w * Mask.CELL * scale / 2, y: pt.y - m.h * Mask.CELL * scale / 2 };
      }
    }
    const m = Snug.visOf(piece);
    app.drag = {
      piece: piece,
      fromTemplate: fromTemplate,
      was: was,
      fx: Fx.clamp((pr.x - tl.x) / (m.w * Mask.CELL * scale), 0.1, 0.9),
      fy: Fx.clamp((pr.y - tl.y) / (m.h * Mask.CELL * scale), 0.1, 0.9),
      x: pt.x,
      y: pt.y - 40,
      scale: scale,
      drawX: tl.x,
      drawY: tl.y,
      target: null,
      contact: 0,
      valid: false,
      cx: 0,
      cy: 0,
    };
    updateSnap();
    sfx('pick');
  }

  function updateSnap() {
    const d = app.drag;
    const L = app.layout;
    const m = Snug.visOf(d.piece);
    const w = m.w * Mask.CELL * L.box.z;
    const h = m.h * Mask.CELL * L.box.z;
    d.drawX = d.x - d.fx * w;
    d.drawY = d.y - d.fy * h;
    // 贴靠吸附：落点不是手指位置，而是附近最好的贴靠位
    const fx = Math.round((d.drawX - L.box.x) / L.box.cellPx);
    const fy = Math.round((d.drawY - L.box.y) / L.box.cellPx);
    const r = Snap.snap(app.state, d.piece, fx, fy);
    d.cx = r.x;
    d.cy = r.y;
    d.contact = r.contact;
    d.valid = Snug.fits(app.state, d.piece, d.cx, d.cy);
    // 吸附目标变化时反馈一次
    const key = r.x + ',' + r.y;
    if (d.target !== key) {
      d.target = key;
      if (r.contact > 0) { P.haptics.tap(); sfx('click'); }
    }
    // 缩放平滑过渡到盒子大小
    d.scale += (L.box.z - d.scale) * 0.25;
  }

  function drop() {
    const d = app.drag;
    app.drag = null;
    const piece = d.piece;
    const fresh = !!d.fromTemplate;
    if (d.valid) {
      const r = Snug.tryDrop(app.state, piece, d.cx, d.cy);
      if (r.ok) {
        sfx('place');
        P.haptics.tap();
        return;
      }
    }
    if (inTray(d.x, d.y + 40)) {
      // 拖回托盘：删除
      Snug.removePiece(app.state, piece);
      sfx('click');
      return;
    }
    if (fresh) {
      Snug.removePiece(app.state, piece);
      sfx('invalid');
      return;
    }
    if (d.was) {
      Snug.restore(app.state, piece, d.was);
      fail(piece);
    } else {
      Snug.removePiece(app.state, piece);
    }
  }

  function cancelDrag() {
    const d = app.drag;
    app.drag = null;
    if (!d) return;
    if (d.fromTemplate) Snug.removePiece(app.state, d.piece);
    else if (d.was) Snug.restore(app.state, d.piece, d.was);
  }

  // ---------- 输入 ----------
  function onDown(pt) {
    if (app.drag) return; // 拖拽进行中忽略新输入
    let piece = null;
    if (inBox(pt.x, pt.y)) {
      const c = boxCellHit(pt);
      piece = Snug.pieceAt(app.state, c.x, c.y);
    }
    const tpl = templateAt(pt.x, pt.y);
    if (tpl) app.press = { kind: 'template', type: tpl, x: pt.x, y: pt.y };
    else if (piece) app.press = { kind: 'piece', piece: piece, x: pt.x, y: pt.y };
  }

  // 命中已放点心用的坐标换算：pieceAt 接收格坐标
  function boxCellHit(pt) {
    const b = app.layout.box;
    return { x: Math.floor((pt.x - b.x) / b.cellPx), y: Math.floor((pt.y - b.y) / b.cellPx) };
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
      // 点按：模板切换「下次拖出时的朝向」，已放点心原地旋转
      if (app.press.kind === 'template') {
        const id = app.press.type.id;
        app.templateRot[id] = ((app.templateRot[id] || 0) + 1) % 4;
        sfx('rotate');
      } else if (app.press.piece.pos) {
        if (!Snug.rotatePlaced(app.state, app.press.piece)) fail(app.press.piece);
        else sfx('rotate');
      }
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

  // ---------- 导出 / 载入 / 清空 ----------
  document.getElementById('b-export').addEventListener('click', function () {
    bar.classList.add('showing');
    const data = JSON.stringify(Snug.serialize(app.state));
    jsonBox.value = data;
    jsonBox.select();
    try {
      if (navigator.clipboard) navigator.clipboard.writeText(data);
      toast('已导出并复制到剪贴板');
    } catch (e) {
      toast('已导出到下方文本框');
    }
    sfx('click');
  });
  document.getElementById('b-load').addEventListener('click', function () {
    try {
      const data = JSON.parse(jsonBox.value);
      const back = Snug.load(data, Shapes2.TYPES);
      app.state = back.state;
      sfx('click');
      toast(back.skipped.length ? '载入 ' + back.state.pieces.length + ' 块，跳过 ' + back.skipped.length + ' 块' : '载入成功');
    } catch (e) {
      toast('载入失败：' + e.message);
    }
  });
  document.getElementById('b-clear').addEventListener('click', function () {
    cancelDrag();
    app.state = Snug.createStudio(BOX);
    app.drag = null;
    app.press = null;
    sfx('click');
  });

  // ---------- 每帧 ----------
  function update(dt) {
    app.time += dt;
    for (const k in app.shakes) {
      app.shakes[k] += dt;
      if (app.shakes[k] > 260) delete app.shakes[k];
    }
    app.shakeFx.update(dt);
    app.particles.update(dt);
    if (app.drag) updateSnap();
  }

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

  function step(dt) {
    update(dt);
    const off = app.shakeFx.offset();
    ctx.save();
    ctx.translate(off.x, off.y);
    View.draw(ctx, app);
    app.particles.draw(ctx);
    ctx.restore();
  }

  refit();
  if (P.queryFlag('debug')) {
    app.step = step;
    globalThis.__studio = app;
  }
  P.requestFrame(frame);
})();
