/* 试验页绘制（试验切片）：盒子、未盖住细格、点心的伪 3D、轮廓预览。只画图，不碰平台能力。 */
(function () {
  'use strict';
  const TBT = globalThis.TBT;
  const Mask = TBT.SpikeMask;
  const Pack = TBT.SpikePack;
  const Fx = TBT.Fx;

  const W = 750;
  const H = 1334;
  const FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif';
  const C = {
    bg: '#f7e8d0', ink: '#4a2c14', sub: '#8a6440', accent: '#e2703a', box: '#c9402e', boxDark: '#9c2c1f',
    liner: '#f6e2bf', gap: '#f8d6b6', tray: '#efdcb8', trayEdge: '#d9bf92',
    ok: 'rgba(120,190,100,0.55)', bad: 'rgba(220,80,70,0.55)',
  };
  const COLORS = { long: '#e8c078', big: '#ad3a30', mid: '#d08a3c', cake: '#d9a95c', slice: '#f6c6d2', sq: '#e2a844' };

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function txt(ctx, s, x, y, size, color, align, bold) {
    ctx.fillStyle = color;
    ctx.font = (bold ? '800 ' : '400 ') + size + 'px ' + FONT;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(s, x, y);
  }

  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const f = function (v) { return Math.max(0, Math.min(255, Math.round(v * k))); };
    return 'rgb(' + f((n >> 16) & 255) + ',' + f((n >> 8) & 255) + ',' + f(n & 255) + ')';
  }

  // 布局：盒子放大到刚好放得下，下方依次是留缝计量、托盘
  function buildLayout(level, safeTop, safeBottom) {
    const cell = Mask.CELL;
    const top = Math.max(30, safeTop);
    const z = Math.min(600 / (level.box.w * cell), 560 / (level.box.h * cell));
    const box = { x: Math.round((W - level.box.w * cell * z) / 2), y: top + 160, w: level.box.w * cell * z, h: level.box.h * cell * z, z: z, cellPx: cell * z };
    const meterY = box.y + box.h + 52;
    const trayTop = meterY + 62;
    const trayBottom = H - Math.max(30, safeBottom) - 150;
    const slots = [];
    const ts = 0.62;
    let x = 44;
    let y = trayTop + 16;
    let rowH = 0;
    const availW = W - 88;
    level.pieces.forEach(function (t, i) {
      let w = 0;
      let h = 0;
      t.poses.forEach(function (p) { p.oris.forEach(function (m) { w = Math.max(w, m.w); h = Math.max(h, m.h); }); });
      const sw = w * cell * ts + 28;
      const sh = h * cell * ts + 28;
      if (x + sw > 44 + availW) { x = 44; y += rowH + 10; rowH = 0; }
      slots.push({ x: x, y: y, w: sw, h: sh });
      x += sw + 10;
      rowH = Math.max(rowH, sh);
    });
    const tray = { x: 24, y: trayTop, w: W - 48, h: Math.max(rowH + 32, trayBottom - trayTop) };
    const bottomY = H - Math.max(30, safeBottom) - 110;
    return { top: top, box: box, meterY: meterY, slots: slots, tray: tray, trayScale: ts, bottomY: bottomY };
  }

  function shapePath(ctx, shape, x, y, w, h) {
    if (shape.kind === 'circle') {
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2, 0, Math.PI * 2);
    } else {
      rr(ctx, x, y, w, h, shape.kind === 'capsule' ? h / 2 : Math.min(w, h) * 0.12);
    }
  }

  function isStanding(piece) {
    return piece.type.poses.length > 1 && piece.pose > 0;
  }

  // 伪 3D：底下一层深色侧面，上面是顶面，再叠落影。flip 为切换姿态时的压扁比例
  function drawPiece(ctx, piece, x, y, z, opts) {
    opts = opts || {};
    const p = piece.type.poses[piece.pose];
    const m = p.oris[piece.rot];
    const cell = Mask.CELL;
    const w = m.w * cell * z;
    const h = m.h * cell * z;
    const base = COLORS[piece.type.id] || '#e8c078';
    const up = isStanding(piece);
    const side = shade(base, 0.72);
    const off = Math.min(h, w) * 0.08 + p.thick * 0.06 * z;
    ctx.save();
    ctx.translate(x, y);
    if (opts.flip != null && opts.flip < 1) {
      const s = Math.max(0.12, Math.abs(1 - 2 * opts.flip));
      ctx.translate(w / 2, h / 2);
      ctx.scale(1, s);
      ctx.translate(-w / 2, -h / 2);
    }
    ctx.globalAlpha = opts.alpha == null ? 1 : opts.alpha;
    // 落影
    ctx.fillStyle = 'rgba(90,45,10,0.28)';
    shapePath(ctx, p.shape, -2, off + 6 * z, w + 4, h);
    ctx.fill();
    // 侧面
    ctx.fillStyle = side;
    shapePath(ctx, p.shape, 0, off, w, h);
    ctx.fill();
    // 顶面
    ctx.fillStyle = up ? shade(base, 1.08) : base;
    shapePath(ctx, p.shape, 0, 0, w, h);
    ctx.fill();
    ctx.lineWidth = 3 * z;
    ctx.strokeStyle = shade(base, 0.6);
    shapePath(ctx, p.shape, 0, 0, w, h);
    ctx.stroke();
    // 高光
    ctx.fillStyle = 'rgba(255,255,255,0.30)';
    if (p.shape.kind === 'circle') {
      ctx.beginPath();
      ctx.ellipse(w * 0.38, h * 0.3, w * 0.2, h * 0.13, -0.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      rr(ctx, w * 0.1, h * 0.12, w * 0.36, h * 0.2, Math.min(w, h) * 0.1);
      ctx.fill();
    }
    // 纹样
    ctx.strokeStyle = shade(base, 0.62);
    if (up) {
      // 立着的点心看到的是侧面：画几道分层
      const n = 3;
      ctx.lineWidth = 2.5 * z;
      for (let i = 1; i <= n; i++) {
        const yy = (h * i) / (n + 1);
        ctx.beginPath();
        ctx.moveTo(w * 0.08, yy);
        ctx.lineTo(w * 0.92, yy);
        ctx.stroke();
      }
    } else if (p.shape.kind === 'circle') {
      ctx.lineWidth = 4 * z;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = shade(base, 0.62);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(w / 2 + Math.cos(a) * w * 0.12, h / 2 + Math.sin(a) * w * 0.12, 3.5 * z, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = shade(base, 0.62);
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.ellipse(w * (0.25 + i * 0.17), h * 0.5, 3.2 * z, 2.2 * z, 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // 可立标记
    if (piece.type.poses.length > 1 && opts.badge !== false) {
      ctx.fillStyle = C.accent;
      ctx.beginPath();
      ctx.arc(w - 6 * z, 8 * z, 11 * z, 0, Math.PI * 2);
      ctx.fill();
      txt(ctx, '立', w - 6 * z, 8.5 * z, 14 * z, '#ffffff', 'center', true);
    }
    ctx.restore();
  }

  // 未盖住的细格，合并成横条后填充
  function gapRuns(state) {
    const b = state.occ;
    const runs = [];
    for (let y = 0; y < b.h; y++) {
      let start = -1;
      for (let x = 0; x <= b.w; x++) {
        const on = x < b.w && !Mask.get(b, x, y);
        if (on && start < 0) start = x;
        if (!on && start >= 0) { runs.push([start, y, x - start]); start = -1; }
      }
    }
    return runs;
  }

  function draw(ctx, app) {
    const L = app.layout;
    const level = app.pack.level;
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);
    txt(ctx, '试验页 · 真实轮廓装盒', 36, L.top + 16, 32, C.ink, 'left', true);
    txt(ctx, '点一下转 · 长按立起来 · 拖动放置', 36, L.top + 58, 26, C.sub);

    // 盒子
    const b = L.box;
    rr(ctx, b.x - 22, b.y - 22, b.w + 44, b.h + 44, 22);
    ctx.fillStyle = C.box;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = C.boxDark;
    ctx.stroke();
    ctx.strokeStyle = C.boxDark;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(b.x + b.w / 2, b.y - 22, 34, Math.PI, 0);
    ctx.stroke();
    rr(ctx, b.x, b.y, b.w, b.h, 10);
    ctx.fillStyle = C.liner;
    ctx.fill();
    // 未盖住的细格
    ctx.fillStyle = C.gap;
    app.gapRuns.forEach(function (r) {
      ctx.fillRect(b.x + r[0] * b.cellPx, b.y + r[1] * b.cellPx, r[2] * b.cellPx, b.cellPx);
    });
    // 细格
    ctx.strokeStyle = 'rgba(160,90,30,0.10)';
    ctx.lineWidth = 1;
    for (let x = 1; x < level.box.w; x++) { ctx.beginPath(); ctx.moveTo(b.x + x * b.cellPx, b.y); ctx.lineTo(b.x + x * b.cellPx, b.y + b.h); ctx.stroke(); }
    for (let y = 1; y < level.box.h; y++) { ctx.beginPath(); ctx.moveTo(b.x, b.y + y * b.cellPx); ctx.lineTo(b.x + b.w, b.y + y * b.cellPx); ctx.stroke(); }

    // 托盘
    rr(ctx, L.tray.x, L.tray.y, L.tray.w, L.tray.h, 24);
    ctx.fillStyle = C.tray;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = C.trayEdge;
    ctx.stroke();

    // 托盘里的点心
    app.pack.pieces.forEach(function (p) {
      if (p.pos || (app.drag && app.drag.piece === p)) return;
      const slot = L.slots[p.i];
      const m = Pack.maskOf(p);
      const w = m.w * Mask.CELL * L.trayScale;
      const h = m.h * Mask.CELL * L.trayScale;
      drawPiece(ctx, p, slot.x + (slot.w - w) / 2, slot.y + (slot.h - h) / 2, L.trayScale, { badge: true });
    });

    // 已放的点心
    app.pack.pieces.forEach(function (p) {
      if (!p.pos || (app.drag && app.drag.piece === p)) return;
      const f = app.flip[p.i];
      const shake = app.shakeOf(p.i);
      drawPiece(ctx, p, b.x + p.pos.x * b.cellPx + shake, b.y + p.pos.y * b.cellPx, b.z, { flip: f ? Math.min(1, f.t / f.dur) : null });
    });

    // 拖动中的轮廓预览：先在点心下面铺色
    if (app.drag && app.drag.cells) {
      const d = app.drag;
      ctx.fillStyle = d.valid ? C.ok : C.bad;
      d.cells.forEach(function (c) {
        ctx.fillRect(b.x + (d.cx + c[0]) * b.cellPx, b.y + (d.cy + c[1]) * b.cellPx, b.cellPx, b.cellPx);
      });
    }

    // 拖动中的点心
    if (app.drag) {
      const d = app.drag;
      drawPiece(ctx, d.piece, d.drawX, d.drawY, d.scale, { badge: false });
    }

    // 轮廓预览的边线：画在点心之上，看得出细格轮廓落在哪里
    if (app.drag && app.drag.cells) {
      const d = app.drag;
      ctx.strokeStyle = d.valid ? '#4f9a3c' : '#c0392b';
      ctx.lineWidth = 1.5;
      d.cells.forEach(function (c) {
        ctx.strokeRect(b.x + (d.cx + c[0]) * b.cellPx + 0.5, b.y + (d.cy + c[1]) * b.cellPx + 0.5, b.cellPx - 1, b.cellPx - 1);
      });
    }

    // 留缝计量
    const st = Pack.status(app.pack);
    const ratio = Math.min(1, st.uncovered / st.budget);
    txt(ctx, '留缝 ' + st.uncovered + ' 格 / 预算 ' + st.budget + ' 格', 36, L.meterY, 28, C.ink, 'left', true);
    txt(ctx, '已放 ' + st.placed + ' / ' + st.total, W - 36, L.meterY, 28, C.sub, 'right', true);
    const barW = W - 72;
    rr(ctx, 36, L.meterY + 22, barW, 18, 9);
    ctx.fillStyle = '#e6d6bc';
    ctx.fill();
    rr(ctx, 36, L.meterY + 22, Math.max(18, barW * ratio), 18, 9);
    ctx.fillStyle = st.complete ? '#7bb661' : st.placed === st.total ? '#d9534f' : C.accent;
    ctx.fill();
    if (st.complete) txt(ctx, '码满了，严丝合缝', W / 2, L.meterY + 80, 34, '#4f8a3c', 'center', true);
    else if (st.placed === st.total) txt(ctx, '缝太大了，再紧凑一点', W / 2, L.meterY + 80, 30, '#b3352a', 'center', true);

    // 重置按钮
    rr(ctx, 36, L.bottomY, 200, 80, 40);
    ctx.fillStyle = '#fffaf0';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = C.trayEdge;
    ctx.stroke();
    txt(ctx, '重置', 136, L.bottomY + 41, 30, C.ink, 'center', true);
    app.hit('reset', 36, L.bottomY, 200, 80);
    txt(ctx, '带「立」标记的点心可以立起来', 260, L.bottomY + 41, 24, C.sub);

    if (app.showFps) txt(ctx, app.fpsText, W - 20, 20, 24, '#2a7a2a', 'right', true);
  }

  const api = { W: W, H: H, buildLayout: buildLayout, draw: draw, gapRuns: gapRuns };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') Object.assign(globalThis.TBT = globalThis.TBT || {}, { SpikeView: api });
})();
