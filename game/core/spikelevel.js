/* 试验关卡（试验切片）：一个盒子、七块占位点心的参考摆法。
 * 盒子尺寸与缝隙预算由参考摆法得出：参考摆法用脚本压到最紧后取外接矩形，
 * 预算 = 参考摆法的未盖住格数 + 盒子格数的 3%。 */
(function () {
  'use strict';
  const Mask = (typeof module !== 'undefined' && module.exports) ? require('./mask.js') : globalThis.TBT.SpikeMask;

  // shape 的尺寸单位是逻辑像素；thick 是伪 3D 的厚度，仅用于绘制
  function pose(label, shape, thick) {
    return { label: label, oris: Mask.orientations(Mask.fromShape(shape.kind, shape)), shape: shape, thick: thick };
  }

  const TYPES = {
    long:  { id: 'long', name: '长条', poses: [pose('平放', { kind: 'capsule', w: 230, h: 62 }, 22)] },
    big:   { id: 'big', name: '大圆饼', poses: [pose('平放', { kind: 'circle', d: 190 }, 36)] },
    mid:   { id: 'mid', name: '中圆饼', poses: [pose('平放', { kind: 'circle', d: 140 }, 30)] },
    cake:  { id: 'cake', name: '圆饼', poses: [pose('平放', { kind: 'circle', d: 150 }, 44), pose('立起', { kind: 'rect', w: 150, h: 44 }, 150)] },
    slice: { id: 'slice', name: '方切块', poses: [pose('平放', { kind: 'rect', w: 150, h: 95 }, 38), pose('立起', { kind: 'rect', w: 150, h: 38 }, 95)] },
    sq:    { id: 'sq', name: '小方糕', poses: [pose('平放', { kind: 'rect', w: 92, h: 92 }, 28)] },
  };

  const LEVEL = {
    id: 'spike-1',
    box: { w: 53, h: 58 },
    budget: 810,
    pieces: [TYPES.long, TYPES.big, TYPES.mid, TYPES.cake, TYPES.slice, TYPES.sq, TYPES.sq],
    // 参考摆法：每块点心的姿态、朝向与左上角格坐标。可立的两块都立着
    reference: [
      { pose: 0, rot: 0, x: 9, y: 47 },
      { pose: 0, rot: 0, x: 0, y: 0 },
      { pose: 0, rot: 0, x: 27, y: 23 },
      { pose: 1, rot: 1, x: 0, y: 31 },
      { pose: 1, rot: 1, x: 46, y: 2 },
      { pose: 0, rot: 0, x: 9, y: 32 },
      { pose: 0, rot: 0, x: 32, y: 4 },
    ],
  };

  const api = { TYPES: TYPES, LEVEL: LEVEL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') Object.assign(globalThis.TBT = globalThis.TBT || {}, { SpikeLevel: api });
})();
