'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Art = require('../game/render/art.js');

// 只记录调用的假画布：矢量占位走路径填充，位图走 drawImage
function recorder() {
  const calls = [];
  const ctx = { globalAlpha: 1, calls: calls };
  ['save', 'restore', 'beginPath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'closePath', 'fill', 'stroke', 'arc', 'ellipse', 'translate', 'rotate', 'drawImage'].forEach((m) => {
    ctx[m] = (...args) => calls.push([m].concat(args));
  });
  ctx.of = (m) => calls.filter((c) => c[0] === m);
  return ctx;
}

test('没注入位图时回退到矢量占位', () => {
  const ctx = recorder();
  Art.drawPastry(ctx, 'R3', 0, 100);
  assert.equal(ctx.of('drawImage').length, 0);
  assert.ok(ctx.of('fill').length > 0, '矢量占位应有填充');
});

test('注入位图后画位图：先落影再本体，圆饼下面仍垫纸托', () => {
  const ctx = recorder();
  Art.setBitmap('R3', {});
  try {
    Art.drawPastry(ctx, 'R3', 0, 100);
  } finally {
    Art.setBitmap('R3', null);
  }
  const draws = ctx.of('drawImage');
  assert.equal(draws.length, 2, '落影一遍 + 本体一遍');
  const bw = 300 * Art.BITMAP_SCALE;
  const bh = 300 * Art.BITMAP_SCALE;
  assert.deepEqual(draws[1].slice(1), [{}, -bw / 2, -bh / 2, bw, bh]);
  assert.equal(ctx.of('rotate').length, 0, '大圆饼转不动，不旋转');
  const firstFill = ctx.calls.findIndex((c) => c[0] === 'fill');
  const firstDraw = ctx.calls.findIndex((c) => c[0] === 'drawImage');
  assert.ok(firstFill >= 0 && firstFill < firstDraw, '纸托要先垫在位图下面');
});

test('长条按朝向顺时针转 90°，画进宽高互换后的包围盒', () => {
  const ctx = recorder();
  Art.setBitmap('I3', {});
  try {
    Art.drawPastry(ctx, 'I3', 1, 100);
  } finally {
    Art.setBitmap('I3', null);
  }
  assert.deepEqual(ctx.of('rotate')[0].slice(1), [Math.PI / 2]);
  assert.deepEqual(ctx.of('translate')[0].slice(1), [50, 150], '竖放时包围盒是 100 宽 × 300 高');
  const bw = 300 * Art.BITMAP_SCALE;
  const bh = 100 * Art.BITMAP_SCALE;
  assert.deepEqual(ctx.of('drawImage')[1].slice(2), [-bw / 2, -bh / 2, bw, bh]);
});
