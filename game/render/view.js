/* 界面绘制与布局。只画图，不碰任何平台能力；可点击区域通过 app.hit 登记，由 app 处理输入。 */
(function () {
  'use strict';
  const TBT = globalThis.TBT;
  const Shapes = TBT.Shapes;
  const Art = TBT.Art;
  const Rules = TBT.Rules;
  const Fx = TBT.Fx;

  const W = 750;
  const H = 1334;
  const FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif';
  const C = {
    bg: '#f7e8d0', card: '#fffaf0', ink: '#4a2c14', sub: '#8a6440', accent: '#e2703a',
    box: '#c9402e', boxDark: '#9c2c1f', liner: '#f6e2bf', line: 'rgba(160,90,30,0.20)', notch: '#8c5a2b',
    ok: 'rgba(120,190,100,0.55)', bad: 'rgba(220,80,70,0.50)', tray: '#efdcb8', trayEdge: '#d9bf92',
    star: '#f5b53a', starOff: '#e4d5bd', disabled: '#d9c9b0',
  };
  const rr = Art.rr;

  function txt(ctx, s, x, y, size, color, align, bold) {
    ctx.fillStyle = color;
    ctx.font = (bold ? '800 ' : '400 ') + size + 'px ' + FONT;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(s, x, y);
  }

  // 超宽时截断加省略号
  function fitText(ctx, s, maxW, size, bold) {
    ctx.font = (bold ? '800 ' : '400 ') + size + 'px ' + FONT;
    if (ctx.measureText(s).width <= maxW) return s;
    while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
    return s + '…';
  }

  function button(ctx, app, id, x, y, w, h, label, opts) {
    opts = opts || {};
    const enabled = opts.enabled !== false;
    ctx.save();
    if (enabled) {
      ctx.shadowColor = 'rgba(90,45,10,0.25)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 5;
    }
    rr(ctx, x, y, w, h, opts.radius == null ? h / 2 : opts.radius);
    ctx.fillStyle = enabled ? (opts.fill || C.accent) : C.disabled;
    ctx.fill();
    ctx.restore();
    txt(ctx, label, x + w / 2, y + h / 2 + 2, opts.size || 34, opts.color || '#ffffff', 'center', true);
    app.hit(id, x, y, w, h);
  }

  function circleButton(ctx, app, id, cx, cy, d, label, enabled, active) {
    ctx.beginPath();
    ctx.arc(cx, cy, d / 2, 0, Math.PI * 2);
    ctx.fillStyle = active ? C.accent : enabled ? C.card : C.disabled;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = enabled ? C.trayEdge : 'transparent';
    ctx.stroke();
    txt(ctx, label, cx, cy + 2, 24, active ? '#ffffff' : enabled ? C.ink : '#a79880', 'center', true);
    app.hit(id, cx - d / 2 - 10, cy - d / 2 - 10, d + 20, d + 20);
  }

  function drawStars(ctx, cx, cy, earned, size, gap, scaleMid) {
    for (let i = 0; i < 3; i++) {
      const s = i === 1 && scaleMid ? size * 1.2 : size;
      txt(ctx, '★', cx + (i - 1) * gap, cy, s, i < earned ? C.star : C.starOff, 'center', true);
    }
  }

  function formatTime(ms) {
    const s = Math.floor(ms / 1000);
    return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
  }

  // 依据订单与安全区计算布局。盒子和托盘一起算：格子从大到小试，直到托盘排得下
  function buildLayout(g, safeTop, safeBottom) {
    const b = g.board;
    const n = g.pieces.length;
    const top = Math.max(36, safeTop);
    const bottomY = H - Math.max(30, safeBottom) - 150;
    const spans = g.pieces.map(function (p) { return Shapes.maxSpan(p.type); });
    const maxCell = Math.min(150, Math.floor(620 / b.w), Math.floor(500 / b.h));
    let best = null;
    for (let cell = maxCell; cell >= 44; cell -= 2) {
      const box = { x: Math.round((W - cell * b.w) / 2), y: top + 186, w: cell * b.w, h: cell * b.h };
      const trayTop = box.y + box.h + 34;
      const avail = Math.max(100, bottomY - 30 - trayTop);
      const packed = packTray(spans, avail);
      // 始终保留最近一次尝试，循环走完也没排下时就用它兜底
      best = { cell: cell, box: box, trayTop: trayTop, avail: avail, packed: packed };
      // 托盘点心太小时继续把盒子让小一点，保证托盘里的点心看得清、点得中
      if (packed.fit && (packed.tcell >= 42 || cell <= 50)) {
        best = { cell: cell, box: box, trayTop: trayTop, avail: avail, packed: packed };
        break;
      }
    }
    return finishLayout(top, bottomY, n, best);
  }

  // 在给定高度内排托盘槽位：点心缩放从 min(cell,84) 逐级减小，直到行数放得下
  function packTray(spans, avail) {
    for (let tcell = 84; ; tcell -= 6) {
      const pad = tcell < 50 ? 26 : 36;
      const rows = packRows(spans, tcell, pad);
      let need = -12;
      rows.forEach(function (r) { need += r.h + 12; });
      if (need <= avail || tcell <= 30) return { tcell: Math.max(30, tcell), rows: rows, need: need, fit: need <= avail };
    }
  }

  function finishLayout(top, bottomY, n, c) {
    const rows = c.packed.rows;
    let y = c.trayTop + Math.max(0, (c.avail - c.packed.need) / 2);
    const slots = new Array(n);
    rows.forEach(function (r) {
      let x = (W - r.w) / 2;
      r.items.forEach(function (i, k) {
        slots[i] = { x: x, y: y, w: r.widths[k], h: r.h };
        x += r.widths[k] + 12;
      });
      y += r.h + 12;
    });
    return {
      top: top, cell: c.cell, box: c.box, tcell: c.packed.tcell, slots: slots, bottomY: bottomY,
      tray: { x: 24, y: c.trayTop - 14, w: W - 48, h: c.avail + 28 },
    };
  }

  function packRows(spans, tcell, pad) {
    const rows = [];
    let cur = { items: [], widths: [], w: 0, h: 0 };
    spans.forEach(function (s, i) {
      const w = s * tcell + pad;
      const h = s * tcell + pad;
      if (cur.items.length && cur.w + w > W - 60) {
        rows.push(cur);
        cur = { items: [], widths: [], w: 0, h: 0 };
      }
      cur.items.push(i);
      cur.widths.push(w);
      cur.w += w + 12;
      cur.h = Math.max(cur.h, h);
    });
    if (cur.items.length) rows.push(cur);
    return rows;
  }

  function drawPiece(ctx, app, p, x, y, scale, shadow) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    Art.drawPastry(ctx, p.type, p.rot, app.layout.cell, { shadow: shadow });
    ctx.restore();
  }

  // 已落位点心的落位回弹 / 旋转失败的抖动
  function pieceFxOffset(app, i) {
    const f = app.pieceFx[i];
    if (!f) return { sx: 1, sy: 1, dx: 0 };
    const p = Math.min(1, f.t / 180);
    if (f.kind === 'shake') return { sx: 1, sy: 1, dx: Math.sin(p * Math.PI * 4) * 10 * (1 - p) };
    return { sx: 1 + 0.16 * Math.sin(p * Math.PI), sy: 1 - 0.24 * Math.sin(p * Math.PI), dx: 0 };
  }

  // 已放点心按占格数从小到大画：小方糕先画，大圆饼压在它四角的小方糕上面
  function drawPlaced(ctx, app, ox, oy) {
    const L = app.layout;
    const cell = L.cell;
    app.game.pieces.slice().sort(function (a, b) {
      return Shapes.size(a.type) - Shapes.size(b.type) || a.i - b.i;
    }).forEach(function (p) {
      if (!p.pos || (app.drag && app.drag.piece === p)) return;
      const x = L.box.x + ox + p.pos.col * cell;
      const y = L.box.y + oy + p.pos.row * cell;
      const f = pieceFxOffset(app, p.i);
      const bd = Shapes.bounds(Shapes.cellsAt(p.type, p.rot));
      ctx.save();
      ctx.translate(x + (bd.w * cell) / 2 + f.dx, y + (bd.h * cell) / 2);
      ctx.scale(f.sx, f.sy);
      drawPiece(ctx, app, p, -(bd.w * cell) / 2, -(bd.h * cell) / 2, 1, false);
      ctx.restore();
    });
  }

  function drawBox(ctx, app, ox, oy, lifted) {
    const L = app.layout;
    const b = L.box;
    const cell = L.cell;
    ctx.save();
    ctx.translate(ox, oy);
    if (lifted) {
      ctx.shadowColor = 'rgba(90,45,10,0.45)';
      ctx.shadowBlur = 40;
      ctx.shadowOffsetY = 26;
    }
    rr(ctx, b.x - 22, b.y - 22, b.w + 44, b.h + 44, 22);
    ctx.fillStyle = C.box;
    ctx.fill();
    ctx.restore();
    // 盒沿
    rr(ctx, b.x - 22 + ox, b.y - 22 + oy, b.w + 44, b.h + 44, 22);
    ctx.lineWidth = 6;
    ctx.strokeStyle = C.boxDark;
    ctx.stroke();
    // 衬纸
    rr(ctx, b.x + ox, b.y + oy, b.w, b.h, 10);
    ctx.fillStyle = C.liner;
    ctx.fill();
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 2;
    for (let r = 1; r < app.game.board.h; r++) {
      ctx.beginPath();
      ctx.moveTo(b.x + ox, b.y + oy + r * cell);
      ctx.lineTo(b.x + ox + b.w, b.y + oy + r * cell);
      ctx.stroke();
    }
    for (let c = 1; c < app.game.board.w; c++) {
      ctx.beginPath();
      ctx.moveTo(b.x + ox + c * cell, b.y + oy);
      ctx.lineTo(b.x + ox + c * cell, b.y + oy + b.h);
      ctx.stroke();
    }
    // 卡槽
    const bd = app.game.board;
    for (let i = 0; i < bd.occ.length; i++) {
      if (bd.occ[i] !== TBT.Board.BLOCKED) continue;
      const r = (i / bd.w) | 0;
      const c = i % bd.w;
      rr(ctx, b.x + ox + c * cell + 6, b.y + oy + r * cell + 6, cell - 12, cell - 12, cell * 0.2);
      ctx.fillStyle = C.notch;
      ctx.fill();
    }
    // 提绳
    ctx.strokeStyle = C.boxDark;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(b.x + ox + b.w / 2, b.y + oy - 22, 34, Math.PI, 0);
    ctx.stroke();
  }

  function drawPlay(ctx, app) {
    const g = app.game;
    const L = app.layout;
    const lv = g.level;
    const t = app.time;

    // 顶栏：第几单 + 顾客
    txt(ctx, '第 ' + (g.index + 1) + ' 单', 36, L.top + 30, 34, C.ink, 'left', true);
    ctx.font = '400 27px ' + FONT;
    const name = lv.customer.name + '：';
    const nameW = ctx.measureText(name).width;
    txt(ctx, name, 186, L.top + 30, 27, C.accent, 'left', true);
    txt(ctx, fitText(ctx, lv.customer.want, W - 36 - 186 - nameW, 27, false), 186 + nameW, L.top + 30, 27, C.ink);

    // 操作按钮
    const by = L.top + 112;
    circleButton(ctx, app, 'undo', 70, by, 68, '撤销', Rules.canUndo(g));
    circleButton(ctx, app, 'reset', 158, by, 68, '重置', Rules.placedCount(g) > 0);
    circleButton(ctx, app, 'hint', 246, by, 68, '提示', !Rules.isComplete(g) && !app.carry);
    circleButton(ctx, app, 'sound', 334, by, 68, app.progress.sound ? '音效' : '静音', true);
    txt(ctx, '已放 ' + Rules.placedCount(g) + ' / ' + g.pieces.length, W - 36, by, 28, C.sub, 'right', true);

    const carry = app.carry;
    const lift = carry ? Fx.ease.outCubic(Math.min(1, carry.t / 300)) : 0;
    let ox = 0;
    let oy = -34 * lift;
    if (carry) {
      for (let i = 0; i < 4; i++) {
        const p = (carry.t - (350 + i * 300)) / 170;
        if (p > 0 && p < 1) oy -= 16 * Math.sin(p * Math.PI);
      }
      ox = Math.sin(carry.t / 110) * 10 * lift;
    }

    // 托盘
    if (!carry) {
      rr(ctx, L.tray.x, L.tray.y, L.tray.w, L.tray.h, 24);
      ctx.fillStyle = C.tray;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = C.trayEdge;
      ctx.stroke();
      g.pieces.forEach(function (p) {
        if (p.pos) return;
        const s = L.slots[p.i];
        if (!(app.drag && app.drag.piece === p)) {
          // 空槽
          ctx.setLineDash([8, 8]);
          rr(ctx, s.x + 6, s.y + 6, s.w - 12, s.h - 12, 14);
          ctx.strokeStyle = 'rgba(140,90,40,0.35)';
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.setLineDash([]);
          const bd = Shapes.bounds(Shapes.cellsAt(p.type, p.rot));
          const pw = bd.w * L.tcell;
          const ph = bd.h * L.tcell;
          const sc = L.tcell / L.cell;
          drawPiece(ctx, app, p, s.x + (s.w - pw) / 2, s.y + (s.h - ph) / 2, sc, false);
        }
      });
    }

    drawBox(ctx, app, ox, oy, !!carry);

    // 拖拽预览：整块的半透明平滑轮廓，只画落在盒子里的部分
    if (app.drag && app.drag.cells) {
      const d = app.drag;
      ctx.save();
      rr(ctx, L.box.x, L.box.y, L.box.w, L.box.h, 10);
      ctx.clip();
      ctx.translate(L.box.x + d.col * L.cell, L.box.y + d.row * L.cell);
      Art.drawGhost(ctx, d.piece.type, d.piece.rot, L.cell, d.valid ? C.ok : C.bad, d.valid ? 'rgba(90,150,60,0.8)' : 'rgba(190,60,50,0.8)');
      ctx.restore();
    }

    // 提示高亮
    if (app.hint && t < app.hint.until) {
      const pulse = 0.45 + 0.35 * Math.sin(t / 110);
      ctx.globalAlpha = pulse;
      app.hint.cells.forEach(function (i) {
        const r = (i / g.board.w) | 0;
        const c = i % g.board.w;
        rr(ctx, L.box.x + c * L.cell + 5, L.box.y + r * L.cell + 5, L.cell - 10, L.cell - 10, L.cell * 0.22);
        ctx.fillStyle = C.accent;
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      const s = L.slots[app.hint.pieceI];
      ctx.setLineDash([10, 8]);
      rr(ctx, s.x, s.y, s.w, s.h, 16);
      ctx.lineWidth = 6;
      ctx.strokeStyle = C.accent;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    drawPlaced(ctx, app, ox, oy);

    // 拖动中的点心
    if (app.drag) {
      const d = app.drag;
      const bd = Shapes.bounds(Shapes.cellsAt(d.piece.type, d.piece.rot));
      const x = d.x - d.fx * bd.w * L.cell * d.scale;
      const y = d.y - d.fy * bd.h * L.cell * d.scale;
      drawPiece(ctx, app, d.piece, x, y, d.scale, true);
    }

    app.particles.draw(ctx);

    // 提盒验收的印章
    if (carry && carry.t >= 1300) {
      const sp = Fx.clamp((carry.t - 1300) / 220, 0, 1);
      ctx.save();
      ctx.translate(L.box.x + L.box.w / 2, L.box.y + L.box.h / 2);
      ctx.rotate(-0.18);
      const s = 1.9 - 0.9 * Fx.ease.outCubic(sp);
      ctx.scale(s, s);
      ctx.globalAlpha = sp;
      ctx.lineWidth = 9;
      ctx.strokeStyle = '#b3352a';
      rr(ctx, -190, -66, 380, 132, 20);
      ctx.stroke();
      txt(ctx, '严丝合缝', 0, 4, 70, '#b3352a', 'center', true);
      ctx.restore();
    }

    // 底栏
    if (!carry) {
      txt(ctx, '用时 ' + formatTime(app.elapsed), 36, L.bottomY + 48, 28, C.sub, 'left', true);
      const ready = Rules.isComplete(g);
      const bounce = ready ? Math.abs(Math.sin(t / 180)) * 6 : 0;
      button(ctx, app, 'carry', W - 36 - 220, L.bottomY + bounce, 220, 96, ready ? '提走' : '还差 ' + (g.pieces.length - Rules.placedCount(g)) + ' 块', { enabled: ready });

      // 引导文案
      const coach = coachText(app);
      if (coach) {
          ctx.font = '800 26px ' + FONT;
        rr(ctx, 36, L.bottomY - 62, ctx.measureText(coach).width + 48, 52, 26);
        ctx.fillStyle = 'rgba(255,250,240,0.92)';
        ctx.fill();
        txt(ctx, coach, 60, L.bottomY - 35, 26, C.accent, 'left', true);
      }
    }

    // 求助气泡
    if (app.bubble) drawBubble(ctx, app);
    if (app.toast && t < app.toast.until) {
      const s = fitText(ctx, app.toast.text, W - 200, 28, true);
      ctx.font = '800 28px ' + FONT;
      const w = ctx.measureText(s).width + 56;
      rr(ctx, (W - w) / 2, L.box.y + L.box.h + 4, w, 60, 30);
      ctx.fillStyle = 'rgba(74,44,20,0.88)';
      ctx.fill();
      txt(ctx, s, W / 2, L.box.y + L.box.h + 35, 28, '#ffffff', 'center', true);
    }
  }

  function coachText(app) {
    const lv = app.game.level;
    if (!lv.teach) return '';
    if (lv.teach === 'drag' && !app.taught.drag) return '把点心拖进盒子里';
    if (lv.teach === 'rotate' && app.taught.picked && !app.taught.rotate) return '点一下可以转个方向';
    if (lv.teach === 'tuck' && !Rules.isComplete(app.game)) return '把小方糕塞进大圆饼的四个角';
    return '';
  }

  function drawBubble(ctx, app) {
    const L = app.layout;
    const y = L.bottomY - 232;
    rr(ctx, 55, y, 640, 196, 26);
    ctx.fillStyle = C.card;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = C.accent;
    ctx.stroke();
    const hard = app.bubble.reason === 'hard';
    txt(ctx, hard ? '剩下的点心放不进去了！' : '这样码，路上要碎的……', W / 2, y + 42, 32, C.ink, 'center', true);
    txt(ctx, hard ? '剩下的空位塞不进任何一块点心' : '有空隙，提起来一颠就碎', W / 2, y + 84, 24, C.sub, 'center');
    const bw = 180;
    const gap = (640 - 40 - bw * 3) / 2;
    button(ctx, app, 'bubble-undo', 75, y + 114, bw, 64, '撤一步', { size: 28, fill: C.accent, enabled: Rules.canUndo(app.game) });
    button(ctx, app, 'bubble-hint', 75 + bw + gap, y + 114, bw, 64, '提示', { size: 28, fill: '#6fa86a' });
    button(ctx, app, 'bubble-close', 75 + (bw + gap) * 2, y + 114, bw, 64, '再想想', { size: 28, fill: C.trayEdge, color: C.ink });
  }

  function drawTitle(ctx, app) {
    rr(ctx, 95, 250, 560, 330, 36);
    ctx.fillStyle = C.box;
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = C.boxDark;
    ctx.stroke();
    rr(ctx, 125, 280, 500, 270, 24);
    ctx.fillStyle = C.liner;
    ctx.fill();
    txt(ctx, '不碎点心铺', W / 2, 400, 88, C.ink, 'center', true);
    txt(ctx, '码得严丝合缝，提在路上不碎', W / 2, 490, 30, C.sub, 'center');
    const started = app.progress.unlocked > 0 || Object.keys(app.progress.stars).length > 0;
    button(ctx, app, 'start', 175, 680, 400, 110, started ? '继续打包' : '开始打包', { size: 42 });
    button(ctx, app, 'orders', 175, 820, 400, 96, '订单列表', { size: 32, fill: C.card, color: C.ink });
    circleButton(ctx, app, 'sound', W - 70, 80, 68, app.progress.sound ? '音效' : '静音', true);
    const total = Object.keys(app.progress.stars).length;
    if (total) txt(ctx, '已完成 ' + total + ' 单', W / 2, 960, 28, C.sub, 'center');
  }

  function drawOrders(ctx, app) {
    txt(ctx, '订单', 36, 80, 44, C.ink, 'left', true);
    button(ctx, app, 'back', W - 36 - 150, 40, 150, 72, '返回', { size: 30, fill: C.card, color: C.ink });
    TBT.LEVELS.forEach(function (lv, i) {
      const col = i % 2;
      const row = (i / 2) | 0;
      const x2 = 36 + col * 359;
      const y = 150 + row * 200;
      const open = TBT.Progress.isUnlocked(app.progress, i);
      rr(ctx, x2, y, 339, 176, 24);
      ctx.fillStyle = open ? C.card : '#eee0c8';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = open ? C.trayEdge : 'transparent';
      ctx.stroke();
      txt(ctx, '第 ' + (i + 1) + ' 单', x2 + 28, y + 44, 32, open ? C.ink : '#a79880', 'left', true);
      txt(ctx, fitText(ctx, lv.customer.name, 283, 26, false), x2 + 28, y + 86, 26, open ? C.sub : '#a79880');
      if (open) {
        drawStars(ctx, x2 + 28 + 60, y + 134, TBT.Progress.starsOf(app.progress, lv), 34, 44);
        app.hit('level-' + i, x2, y, 339, 176);
      } else {
        txt(ctx, '未解锁', x2 + 28, y + 134, 26, '#a79880', 'left', true);
      }
    });
  }

  function drawResult(ctx, app) {
    const r = app.result;
    ctx.fillStyle = 'rgba(60,30,10,0.55)';
    ctx.fillRect(0, 0, W, H);
    const x = 75;
    const y = 230;
    const w = 600;
    const h = 920;
    rr(ctx, x, y, w, h, 36);
    ctx.fillStyle = C.card;
    ctx.fill();
    const last = app.game.index === TBT.LEVELS.length - 1;
    txt(ctx, last ? '全部订单完成！' : '这一单，稳了', W / 2, y + 76, 52, C.ink, 'center', true);
    // 星星依次弹出
    for (let i = 0; i < 3; i++) {
      const at = r.t - (250 + i * 260);
      const s = at < 0 ? 0 : Fx.ease.outBack(Math.min(1, at / 260));
      if (s > 0) txt(ctx, '★', W / 2 + (i - 1) * 120, y + 210, 96 * (i === 1 ? 1.15 : 1) * s, i < r.stars ? C.star : C.starOff, 'center', true);
    }
    // 两枚印记
    const stamps = [['一次码对', r.stamps.clean, '返工 ' + r.rework + ' 次'], ['没用提示', r.stamps.noHint, r.hints ? '用了提示' : '0 次提示']];
    stamps.forEach(function (s, i) {
      const sx = x + 40 + i * 270;
      rr(ctx, sx, y + 300, 250, 120, 20);
      ctx.fillStyle = s[1] ? 'rgba(255,226,150,0.9)' : '#efe4d0';
      ctx.fill();
      txt(ctx, s[0], sx + 125, y + 340, 32, s[1] ? C.ink : '#a79880', 'center', true);
      txt(ctx, s[1] ? '✓ ' + s[2] : s[2], sx + 125, y + 386, 24, s[1] ? '#8a6a1a' : '#a79880', 'center');
    });
    txt(ctx, '用时 ' + formatTime(r.time) + '　·　返工 ' + r.rework + ' 次', W / 2, y + 462, 28, C.sub, 'center');
    // 顾客好评
    const praise = app.game.level.customer;
    rr(ctx, x + 40, y + 510, w - 80, 150, 24);
    ctx.fillStyle = C.liner;
    ctx.fill();
    txt(ctx, praise.name + '：', W / 2, y + 556, 28, C.accent, 'center', true);
    txt(ctx, fitText(ctx, praise.praise, w - 140, 30, true), W / 2, y + 606, 30, C.ink, 'center', true);
    if (!last) button(ctx, app, 'next', 115, y + 690, 520, 92, '下一单', { size: 36 });
    const by = last ? y + 690 : y + 800;
    button(ctx, app, 'retry', 115, by, 250, 84, '再码一次', { size: 30, fill: C.card, color: C.ink });
    button(ctx, app, 'to-orders', 385, by, 250, 84, '订单列表', { size: 30, fill: C.card, color: C.ink });
  }

  function draw(ctx, app) {
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);
    if (app.scene === 'title') drawTitle(ctx, app);
    else if (app.scene === 'orders') drawOrders(ctx, app);
    else if (app.scene === 'play') {
      drawPlay(ctx, app);
      if (app.result) drawResult(ctx, app);
    }
    if (app.showFps) txt(ctx, app.fpsText, W - 20, 20, 24, '#2a7a2a', 'right', true);
  }

  const api = { W: W, H: H, C: C, buildLayout: buildLayout, draw: draw, formatTime: formatTime, rr: rr, txt: txt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') Object.assign(globalThis.TBT = globalThis.TBT || {}, { View: api });
})();
