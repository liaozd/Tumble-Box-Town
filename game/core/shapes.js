/* 拼块定义：格坐标、归一化、旋转与去重后的朝向。
 * 拼块只能旋转、不能翻转。
 * 只有九种基本点心：小方糕 1×1、中方糕 2×2、大方糕 3×3、中圆饼 2×2、
 * 大圆饼 3×3、长条 1×2 / 1×3 / 1×4、长方 2×3。
 * 圆饼按同尺寸方糕占格（中圆 2×2、大圆 3×3），画面上垫纸托补住四角。 */
(function () {
  'use strict';

  // 每种拼块的基础朝向（rot 0），坐标为 [行, 列]
  const CELLS = {
    S1: [[0, 0]],
    I2: [[0, 0], [0, 1]],
    I3: [[0, 0], [0, 1], [0, 2]],
    I4: [[0, 0], [0, 1], [0, 2], [0, 3]],
    O:  [[0, 0], [0, 1], [1, 0], [1, 1]],
    S3: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]],
    R2: [[0, 0], [0, 1], [1, 0], [1, 1]],
    R3: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]],
    L6: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]],
  };

  // 泛化品类名，全部为原创造型。kind 决定绘制轮廓
  const PASTRY = {
    S1: { name: '小方糕', kind: 'square' },
    I2: { name: '短条', kind: 'bar' },
    I3: { name: '长条', kind: 'bar' },
    I4: { name: '长条酥', kind: 'bar' },
    O:  { name: '中方糕', kind: 'square' },
    S3: { name: '大方糕', kind: 'square' },
    R2: { name: '中圆饼', kind: 'round' },
    R3: { name: '大圆饼', kind: 'round' },
    L6: { name: '长方糕', kind: 'rect' },
  };

  function normalize(cells) {
    const mr = Math.min.apply(null, cells.map(function (c) { return c[0]; }));
    const mc = Math.min.apply(null, cells.map(function (c) { return c[1]; }));
    return cells
      .map(function (c) { return [c[0] - mr, c[1] - mc]; })
      .sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
  }

  function keyOf(cells) {
    return cells.map(function (c) { return c[0] + ',' + c[1]; }).join(';');
  }

  // 顺时针旋转 90° 并归一化
  function rotateCW(cells) {
    return normalize(cells.map(function (c) { return [c[1], -c[0]]; }));
  }

  function bounds(cells) {
    let w = 0;
    let h = 0;
    cells.forEach(function (c) {
      if (c[0] + 1 > h) h = c[0] + 1;
      if (c[1] + 1 > w) w = c[1] + 1;
    });
    return { w: w, h: h };
  }

  const TYPES = Object.keys(CELLS);
  // 去重后的朝向列表，rot 即其下标
  const ORI = {};
  TYPES.forEach(function (t) {
    const list = [];
    const seen = {};
    let cur = normalize(CELLS[t]);
    for (let i = 0; i < 4; i++) {
      const k = keyOf(cur);
      if (!seen[k]) {
        seen[k] = true;
        list.push(cur);
      }
      cur = rotateCW(cur);
    }
    ORI[t] = list;
  });

  function cellsAt(type, rot) {
    const list = ORI[type];
    const n = list.length;
    return list[((rot % n) + n) % n];
  }

  function rotCount(type) {
    return ORI[type].length;
  }

  function size(type) {
    return CELLS[type].length;
  }

  function kindOf(type) {
    return PASTRY[type] ? PASTRY[type].kind : 'square';
  }

  // 任意朝向下包围盒的较大边长，用于排托盘槽位
  function maxSpan(type) {
    let m = 0;
    ORI[type].forEach(function (cells) {
      const b = bounds(cells);
      m = Math.max(m, b.w, b.h);
    });
    return m;
  }

  const api = { CELLS: CELLS, PASTRY: PASTRY, TYPES: TYPES, ORI: ORI, normalize: normalize, rotateCW: rotateCW, bounds: bounds, cellsAt: cellsAt, rotCount: rotCount, size: size, kindOf: kindOf, maxSpan: maxSpan, keyOf: keyOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') Object.assign(globalThis.TBT = globalThis.TBT || {}, { Shapes: api });
})();
