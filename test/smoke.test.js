'use strict';
const test = require('node:test');
const assert = require('node:assert');

test('冒烟：核心模块可被加载', () => {
  const Shapes = require('../game/core/shapes.js');
  assert.ok(Shapes.cellsAt, 'shapes 模块应导出 cellsAt');
});
