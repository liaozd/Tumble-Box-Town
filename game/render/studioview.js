/* 摆盘台绘制（摆盘切片）：盒子、衬纸、点心的伪 3D（描边与落影减淡）、覆盖率、大连洞提示。
 * 落点预览是半透明平滑轮廓，衬纸只画单位格，细格不画出来。缝隙不涂醒目色。只画图，不碰平台能力。 */
(function () {
  'use strict';
  const TBT = globalThis.TBT;
  const Mask = TBT.SpikeMask;
  const Snug = TBT.Snug;

  const W = 750;
  const H = 1334;
  const FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif';
  const C = {
    bg: '#f7e8d0', ink: '#4a2c14', sub: '#8a6440', accent: '#e2703a', box: '#c9402e', boxDark: '#9c2c1f',
    liner: '#f2dcae', tray: '#efdcb8', trayEdge: '#d9bf92', ok: 'rgba(120,190,100,0.4)', bad: 'rgba(220,80,70,0.4)',
  };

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

  // 布局：盒子、计量条、托盘（模板行）
  function buildLayout(box, safeTop, safeBottom) {
    const cell = Mask.CELL;
    const top = Math.max(30, safeTop);
    const bottom = Math.max(120, safeBottom) + 150; // 给底部 DOM 工具条留位
    const z = Math.min(600 / (box.w * cell), 520 / (box.h * cell));
    const bx = { x: Math.round((W - box.w * cell * z) / 2), y: top + 96, w: box.w * cell * z, h: box.h * cell * z, z: z, cellPx: cell * z };
    const meterY = bx.y + bx.h + 30;
    const trayTop = meterY + 92;
    const ts = Math.min(0.5, z);
    // 模板槽位：每行按宽度排
    const types = Object.keys(TBT.Shapes2.TYPES).map(function (id) { return TBT.Shapes2.TYPES[id]; });
    const slots = [];
    let x = 30;
    let y = trayTop + 12;
    let rowH = 0;
    types.forEach(function (t) {
      let w = 0;
      let h = 0;
      t.orisV.forEach(function (m) { w = Math.max(w, m.w); h = Math.max(h, m.h); });
      const sw = w * cell * ts + 24;
      const sh = h * cell * ts + 24;
      if (x + sw > W - 30) { x = 30; y += rowH + 10; rowH = 0; }
      slots.push({ type: t, x: x, y: y, w: sw, h: sh });
      x += sw + 10;
      rowH = Math.max(rowH, sh);
    });
    const tray = { x: 24, y: trayTop, w: W - 48, h: y + rowH + 24 - trayTop };
    return { top: top, box: bx, meterY: meterY, tray: tray, trayScale: ts, slots: slots, bottomY: tray.y + tray.h + 10 };
  }

  function shapePath(ctx, shape, x, y, w, h) {
    if (shape.kind === 'circle') {
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2, 0, Math.PI * 2);
    } else {
      rr(ctx, x, y, w, h, shape.kind === 'capsule' ? h / 2 : Math.min(w, h) * 0.14);
    }
  }

  // 伪 3D：减淡版。落影更浅、描边更细，边缘看起来是「贴着」
  function drawPiece(ctx, type, rot, x, y, z, opts) {
    opts = opts || {};
    const m = type.orisV[rot];
    const cell = Mask.CELL;
    const w = m.w * cell * z;
    const h = m.h * cell * z;
    const base = type.color;
    const off = Math.min(h, w) * 0.07 + 4 * z;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = opts.alpha == null ? 1 : opts.alpha;
    ctx.fillStyle = 'rgba(90,45,10,0.16)';
    shapePath(ctx, type, 0, off + 4 * z, w, h);
    ctx.fill();
    ctx.fillStyle = shade(base, 0.78);
    shapePath(ctx, type, 0, off, w, h);
    ctx.fill();
    ctx.fillStyle = base;
    shapePath(ctx, type, 0, 0, w, h);
    ctx.fill();
    ctx.lineWidth = 1.6 * z;
    ctx.strokeStyle = 'rgba(120,60,20,0.35)';
    shapePath(ctx, type, 0, 0, w, h);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    if (type.kind === 'circle') {
      ctx.beginPath();
      ctx.ellipse(w * 0.38, h * 0.3, w * 0.18, h * 0.12, -0.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      rr(ctx, w * 0.1, h * 0.12, w * 0.34, h * 0.2, Math.min(w, h) * 0.1);
      ctx.fill();
    }
    ctx.restore();
  }

  // 模板的包围盒（含名字留白），拖出时用
  function templateMask(t, rot) {
    return t.orisV[rot];
  }

  function draw(ctx, app) {
    const L = app.layout;
    const st = app.state;
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);
    txt(ctx, '摆盘台 · 亲手码满一盒', 36, L.top + 14, 32, C.ink, 'left', true);
    txt(ctx, '拖模板进盒 · 松手前会自动贴齐 · 点一下转 · 拖回托盘删除', 36, L.top + 52, 25, C.sub);

    // 盒子
    const b = L.box;
    rr(ctx, b.x - 20, b.y - 20, b.w + 40, b.h + 40, 20);
    ctx.fillStyle = C.box;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = C.boxDark;
    ctx.stroke();
    rr(ctx, b.x, b.y, b.w, b.h, 10);
    ctx.fillStyle = C.liner;
    ctx.fill();
    // 衬纸参考线：只画单位格（U），不画碰撞细格
    ctx.strokeStyle = 'rgba(160,90,30,0.10)';
    ctx.lineWidth = 1;
    const unit = TBT.Shapes2.UNIT * b.cellPx;
    for (let x = unit; x < b.w - 1; x += unit) { ctx.beginPath(); ctx.moveTo(b.x + x, b.y); ctx.lineTo(b.x + x, b.y + b.h); ctx.stroke(); }
    for (let y = unit; y < b.h - 1; y += unit) { ctx.beginPath(); ctx.moveTo(b.x, b.y + y); ctx.lineTo(b.x + b.w, b.y + y); ctx.stroke(); }

    // 落点预览：半透明平滑轮廓（在点心之下）
    if (app.drag) {
      const d = app.drag;
      const m = TBT.Snug.visOf(d.piece);
      const gx = b.x + d.cx * b.cellPx;
      const gy = b.y + d.cy * b.cellPx;
      ctx.fillStyle = d.valid ? C.ok : C.bad;
      shapePath(ctx, d.piece.type, gx, gy, m.w * Mask.CELL * b.z, m.h * Mask.CELL * b.z);
      ctx.fill();
      drawPiece(ctx, d.piece.type, d.piece.rot, gx, gy, b.z, { alpha: 0.5 });
    }

    // 已放点心
    st.pieces.forEach(function (p) {
      if (!p.pos || (app.drag && app.drag.piece === p)) return;
      const shake = app.shakeOf(p.id);
      drawPiece(ctx, p.type, p.rot, b.x + p.pos.x * b.cellPx + shake, b.y + p.pos.y * b.cellPx, b.z);
    });

    // 轮廓预览的边线（画在点心之上）
    if (app.drag) {
      const d = app.drag;
      const m = TBT.Snug.visOf(d.piece);
      ctx.strokeStyle = d.valid ? 'rgba(90,150,60,0.8)' : 'rgba(190,60,50,0.8)';
      ctx.lineWidth = 2;
      shapePath(ctx, d.piece.type, b.x + d.cx * b.cellPx, b.y + d.cy * b.cellPx, m.w * Mask.CELL * b.z, m.h * Mask.CELL * b.z);
      ctx.stroke();
    }

    // 拖动中的点心
    if (app.drag) {
      const d = app.drag;
      drawPiece(ctx, d.piece.type, d.piece.rot, d.drawX, d.drawY, d.scale);
    }

    // 覆盖率
    const s = Snug.status(st, Snug.TARGET);
    const pct = Math.round(s.coverage * 1000) / 10;
    txt(ctx, '覆盖率 ' + pct.toFixed(1) + '%', 36, L.meterY, 30, C.ink, 'left', true);
    txt(ctx, '目标 ' + Math.round(s.target * 100) + '% · 已放 ' + s.placed + ' 块', W - 36, L.meterY, 25, C.sub, 'right', true);
    const barW = W - 72;
    rr(ctx, 36, L.meterY + 24, barW, 16, 8);
    ctx.fillStyle = '#e6d6bc';
    ctx.fill();
    rr(ctx, 36, L.meterY + 24, Math.max(16, barW * Math.min(1, s.coverage / s.target)), 16, 8);
    ctx.fillStyle = s.complete ? '#7bb661' : C.accent;
    ctx.fill();
    if (s.complete) txt(ctx, '码满了，就是这样！', 36, L.meterY + 62, 28, '#4f8a3c', 'left', true);
    else if (s.holes.length) txt(ctx, '还有 ' + s.holes.length + ' 处大空隙', 36, L.meterY + 62, 25, '#b3352a', 'left', true);
    else txt(ctx, '只剩细缝，填角试试', 36, L.meterY + 62, 25, C.sub, 'left');

    // 大洞提示：淡淡的虚线框
    s.holes.forEach(function (h2) {
      ctx.setLineDash([10, 8]);
      ctx.strokeStyle = 'rgba(180,90,40,0.4)';
      ctx.lineWidth = 3;
      rr(ctx, b.x + h2.x0 * b.cellPx - 4, b.y + h2.y0 * b.cellPx - 4, (h2.x1 - h2.x0 + 1) * b.cellPx + 8, (h2.y1 - h2.y0 + 1) * b.cellPx + 8, 14);
      ctx.stroke();
      ctx.setLineDash([]);
    });

    // 托盘：模板
    rr(ctx, L.tray.x, L.tray.y, L.tray.w, L.tray.h, 24);
    ctx.fillStyle = C.tray;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = C.trayEdge;
    ctx.stroke();
    L.slots.forEach(function (sl) {
      if (app.drag && app.drag.fromTemplate === sl.type) return;
      const rot = app.templateRot[sl.type.id] || 0;
      const m = templateMask(sl.type, rot);
      const w = m.w * Mask.CELL * L.trayScale;
      const h = m.h * Mask.CELL * L.trayScale;
      drawPiece(ctx, sl.type, rot, sl.x + (sl.w - w) / 2, sl.y + (sl.h - h) / 2, L.trayScale);
      txt(ctx, sl.type.name, sl.x + sl.w / 2, sl.y + sl.h - 12, 17, C.sub, 'center');
    });

    if (app.toast && app.time < app.toast.until) {
      ctx.font = '800 26px ' + FONT;
      const tw = ctx.measureText(app.toast.text).width + 48;
      rr(ctx, (W - tw) / 2, L.meterY - 84, tw, 54, 27);
      ctx.fillStyle = 'rgba(74,44,20,0.88)';
      ctx.fill();
      txt(ctx, app.toast.text, W / 2, L.meterY - 56, 26, '#ffffff', 'center', true);
    }
    if (app.showFps) txt(ctx, app.fpsText, W - 20, 20, 24, '#2a7a2a', 'right', true);
  }

  const api = { W: W, H: H, C: C, buildLayout: buildLayout, draw: draw, drawPiece: drawPiece, templateMask: templateMask };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') Object.assign(globalThis.TBT = globalThis.TBT || {}, { StudioView: api });
})();
