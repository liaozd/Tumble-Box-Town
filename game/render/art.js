/* 点心绘制：唯一的美术入口。换正式美术时只改这个文件，保持 drawPastry 的签名不变。
 * drawPastry(ctx, type, rot, cell, opts) 在当前坐标系下绘制，包围盒左上角为 (0,0)。
 * BITMAPS 里登记了的点心画位图；位图还没加载到、或没出图的类型，回退到矢量占位。
 * 矢量占位把每块点心画成一条连续的平滑轮廓（圆 / 圆角方 / 圆角长条），不逐格画方块。
 * opts.shadow 为 true 时带接触阴影；opts.alpha 为整体透明度。 */
(function () {
  'use strict';
  const Shapes = (typeof module !== 'undefined' && module.exports) ? require('../core/shapes.js') : globalThis.TBT.Shapes;

  // 每种点心的三色：高光 / 主体 / 深色纹样
  const PALETTE = {
    S1: ['#fdf0cf', '#f1c684', '#a8742c'],
    I2: ['#fbe8bf', '#e8c078', '#a8742c'],
    I3: ['#fde3a0', '#e2a844', '#94631a'],
    I4: ['#f0d3a6', '#cb9352', '#85521e'],
    O:  ['#fde3a0', '#e2a844', '#94631a'],
    S3: ['#f0d3a6', '#d9a95c', '#8a6122'],
    R2: ['#e6ad70', '#c98a3e', '#7f4c14'],
    R3: ['#d96a56', '#ad3a30', '#5e1713'],
    L6: ['#dca877', '#b96c26', '#6a3a0c'],
  };
  // 圆饼垫的纸托
  const CUP = '#e4cd98';

  // 位图点心：type → 图片路径（相对仓库根目录）。按 rot0 朝向、包围盒比例出图，透明底。
  // 路径由 build.js 构建时内联成 data URL，dist 仍是单文件；
  // 加载在 game/platform/，每张就绪后经 setBitmap 注入。
  const BITMAPS = {
    R3: 'game/art/pastries/512/R3_jujube-flower.webp',
    I3: 'game/art/pastries/512/I3_ox-tongue.webp',
  };
  // 出图时主体四周留了安全边，整体放大一点让主体贴住格子
  const BITMAP_SCALE = 1.12;
  const images = {};

  // 平台层加载到位图后调用；传 null 撤掉，回到矢量占位
  function setBitmap(type, img) {
    images[type] = img;
  }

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

  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const f = function (v) { return Math.max(0, Math.min(255, Math.round(v * k))); };
    return 'rgb(' + f((n >> 16) & 255) + ',' + f((n >> 8) & 255) + ',' + f(n & 255) + ')';
  }

  // 整块轮廓的路径。dy 为向下偏移，画侧面与落影用。返回包围盒的像素尺寸
  function silhouette(ctx, type, rot, cell, dy) {
    const bd = Shapes.bounds(Shapes.cellsAt(type, rot));
    const w = bd.w * cell;
    const h = bd.h * cell;
    const kind = Shapes.kindOf(type);
    if (kind === 'round') {
      ctx.beginPath();
      ctx.arc(w / 2, h / 2 + dy, Math.min(w, h) / 2, 0, Math.PI * 2);
      return { w: w, h: h };
    }
    // 其余放大一点，邻块之间不露衬纸
    const grow = cell * 0.02;
    const r = kind === 'bar' ? cell * 0.28 : kind === 'rect' ? cell * 0.22 : cell * 0.16;
    rr(ctx, -grow, -grow + dy, w + grow * 2, h + grow * 2, r);
    return { w: w, h: h };
  }

  // 位图按 rot0 出图：绕包围盒中心顺时针转 rot 个 90°，画进当前朝向的包围盒。
  // 落影靠 canvas 投影：先半透明画一遍，再不透明画本体把它盖住，只留下投影
  function drawBitmap(ctx, type, rot, cell, w, h, off, opts) {
    const k = ((rot % 4) + 4) % 4;
    const bw = (k % 2 ? h : w) * BITMAP_SCALE;
    const bh = (k % 2 ? w : h) * BITMAP_SCALE;
    ctx.translate(w / 2, h / 2);
    if (k) ctx.rotate((k * Math.PI) / 2);
    ctx.save();
    ctx.globalAlpha *= opts.shadow ? 0.5 : 0.16;
    ctx.shadowColor = '#5a2d0a';
    ctx.shadowBlur = cell * 0.2;
    ctx.shadowOffsetY = off + 2 + (opts.shadow ? cell * 0.09 : 0);
    ctx.drawImage(images[type], -bw / 2, -bh / 2, bw, bh);
    ctx.restore();
    ctx.drawImage(images[type], -bw / 2, -bh / 2, bw, bh);
  }

  function drawPastry(ctx, type, rot, cell, opts) {
    opts = opts || {};
    const pal = PALETTE[type] || PALETTE.S1;
    const kind = Shapes.kindOf(type);
    const bd = Shapes.bounds(Shapes.cellsAt(type, rot));
    const w = bd.w * cell;
    const h = bd.h * cell;
    const off = cell * 0.06 + 1; // 侧面厚度，只跟格子大小走，大点心不会厚得离谱

    ctx.save();
    if (opts.alpha != null) ctx.globalAlpha = opts.alpha;

    // 圆饼：先垫一块纸托，四角不露盒底
    if (kind === 'round') {
      ctx.fillStyle = 'rgba(90,45,10,0.12)';
      rr(ctx, w * 0.03, h * 0.03 + off * 0.6, w * 0.94, h * 0.94, cell * 0.2);
      ctx.fill();
      ctx.fillStyle = CUP;
      rr(ctx, w * 0.03, h * 0.03, w * 0.94, h * 0.94, cell * 0.2);
      ctx.fill();
    }

    if (images[type]) {
      drawBitmap(ctx, type, rot, cell, w, h, off, opts);
      ctx.restore();
      return;
    }

    // 落影
    ctx.save();
    if (opts.shadow) {
      ctx.shadowColor = 'rgba(90,45,10,0.38)';
      ctx.shadowBlur = cell * 0.2;
      ctx.shadowOffsetY = cell * 0.09;
    }
    ctx.fillStyle = 'rgba(90,45,10,0.16)';
    silhouette(ctx, type, rot, cell, off + 2);
    ctx.fill();
    ctx.restore();

    // 侧面
    ctx.fillStyle = shade(pal[1], 0.78);
    silhouette(ctx, type, rot, cell, off);
    ctx.fill();

    // 顶面
    ctx.fillStyle = pal[1];
    silhouette(ctx, type, rot, cell, 0);
    ctx.fill();
    ctx.lineWidth = Math.max(1, cell * 0.03);
    ctx.strokeStyle = 'rgba(120,60,20,0.35)';
    ctx.stroke();

    // 高光
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    if (kind === 'round') {
      ctx.beginPath();
      ctx.ellipse(w * 0.38, h * 0.3, w * 0.18, h * 0.12, -0.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      rr(ctx, w * 0.1, h * 0.12, w * 0.34, h * 0.2, Math.min(w, h) * 0.1);
      ctx.fill();
    }

    // 纹样
    if (kind === 'round') {
      // 圆饼：中间一圈印花加六个点
      const R = Math.min(w, h) / 2;
      ctx.lineWidth = cell * 0.07;
      ctx.strokeStyle = pal[2];
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, R * 0.55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = pal[2];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(w / 2 + Math.cos(a) * R * 0.27, h / 2 + Math.sin(a) * R * 0.27, cell * 0.07, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // 方糕与长条：每格中心附近撒两粒芝麻
      ctx.fillStyle = pal[2];
      Shapes.cellsAt(type, rot).forEach(function (c, i) {
        const mx = c[1] * cell + cell / 2;
        const my = c[0] * cell + cell / 2;
        for (let j = 0; j < 2; j++) {
          const a = (j / 2) * Math.PI * 2 + i;
          ctx.beginPath();
          ctx.ellipse(mx + Math.cos(a) * cell * 0.16, my + Math.sin(a) * cell * 0.16, cell * 0.045, cell * 0.03, a, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }
    ctx.restore();
  }

  // 拖动时的落点预览：同一条轮廓，填半透明色并描边
  function drawGhost(ctx, type, rot, cell, fill, stroke) {
    silhouette(ctx, type, rot, cell, 0);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }

  function crumbColor(type) {
    return (PALETTE[type] || PALETTE.S1)[1];
  }

  const api = { PALETTE: PALETTE, BITMAPS: BITMAPS, BITMAP_SCALE: BITMAP_SCALE, setBitmap: setBitmap, drawPastry: drawPastry, drawGhost: drawGhost, silhouette: silhouette, crumbColor: crumbColor, rr: rr };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') Object.assign(globalThis.TBT = globalThis.TBT || {}, { Art: api });
})();
