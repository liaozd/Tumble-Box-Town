'use strict';
const test = require('node:test');
const assert = require('node:assert');
const S = require('../game/core/shapes.js');

test('只有九种基本点心，朝向数符合预期', () => {
  const expect = { S1: 1, I2: 2, I3: 2, I4: 2, O: 1, S3: 1, R2: 1, R3: 1, L6: 2 };
  assert.deepStrictEqual(Object.keys(expect).sort(), S.TYPES.slice().sort());
  S.TYPES.forEach((t) => assert.equal(S.rotCount(t), expect[t], t));
});

test('每种点心都有品类名和轮廓类型', () => {
  const kinds = ['round', 'square', 'bar', 'rect'];
  S.TYPES.forEach((t) => {
    assert.ok(S.PASTRY[t].name, t);
    assert.ok(kinds.includes(S.kindOf(t)), t + ' kind=' + S.kindOf(t));
  });
  assert.equal(S.kindOf('R3'), 'round');
  assert.equal(S.kindOf('L6'), 'rect');
});

test('尺寸只有小中大三档：1×1、2×2、3×3', () => {
  assert.deepEqual(S.bounds(S.cellsAt('S1', 0)), { w: 1, h: 1 });
  assert.deepEqual(S.bounds(S.cellsAt('O', 0)), { w: 2, h: 2 });
  assert.deepEqual(S.bounds(S.cellsAt('S3', 0)), { w: 3, h: 3 });
  assert.deepEqual(S.bounds(S.cellsAt('L6', 0)), { w: 3, h: 2 });
  assert.deepEqual(S.bounds(S.cellsAt('L6', 1)), { w: 2, h: 3 });
});

test('任意朝向旋转四次回到原状', () => {
  S.TYPES.forEach((t) => {
    for (let r = 0; r < 4; r++) {
      let c = S.cellsAt(t, r);
      for (let k = 0; k < 4; k++) c = S.rotateCW(c);
      assert.equal(S.keyOf(c), S.keyOf(S.cellsAt(t, r)), t + ' rot ' + r);
    }
  });
});

test('大圆饼是 3×3 去四角的十字，四角为空，且四连通', () => {
  const c = S.cellsAt('R3', 0);
  assert.equal(S.keyOf(c), S.keyOf(S.normalize([[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]])));
  assert.equal(S.size('R3'), 5);
  const set = new Set(c.map((q) => q[0] + ',' + q[1]));
  [[0, 0], [0, 2], [2, 0], [2, 2]].forEach((q) => assert.ok(!set.has(q.join(',')), '角 ' + q + ' 应为空'));
  // 从任一格出发，只走上右下左就能走遍全部格子
  const seen = new Set([c[0].join(',')]);
  const stack = [c[0]];
  while (stack.length) {
    const [r, col] = stack.pop();
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dr, dc]) => {
      const k = (r + dr) + ',' + (col + dc);
      if (set.has(k) && !seen.has(k)) { seen.add(k); stack.push([r + dr, col + dc]); }
    });
  }
  assert.equal(seen.size, 5, '大圆饼应四连通');
});

test('中圆饼与中方糕占格相同，只是造型不同', () => {
  assert.equal(S.keyOf(S.cellsAt('R2', 0)), S.keyOf(S.cellsAt('O', 0)));
  assert.notEqual(S.kindOf('R2'), S.kindOf('O'));
});

test('cellsAt 对越界下标取模', () => {
  assert.equal(S.keyOf(S.cellsAt('L6', 3)), S.keyOf(S.cellsAt('L6', 1)));
  assert.equal(S.keyOf(S.cellsAt('R3', 7)), S.keyOf(S.cellsAt('R3', 0)));
});
