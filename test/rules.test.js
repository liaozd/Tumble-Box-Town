'use strict';
const test = require('node:test');
const assert = require('node:assert');
const B = require('../game/core/board.js');
const R = require('../game/core/rules.js');

// 夹具：与关卡列表解耦的两个小订单
// T1：3×2，中方糕(0) + 竖放短条(1)。参考解 AAB/AAB
const T1 = { id: 't1', tiling: ['AAB', 'AAB'], pieces: { A: 'O', B: 'I2' }, startRot: { B: 1 } };
// T2：3×3，中方糕(0) + 短条(1) + 长条(2)。参考解 AAB/AAB/CCC
const T2 = { id: 't2', tiling: ['AAB', 'AAB', 'CCC'], pieces: { A: 'O', B: 'I2', C: 'I3' } };

function t1() {
  const g = R.createGame(T1);
  assert.ok(R.place(g, 0, 0, 0));
  return g;
}

test('撤销一次放置：点心回托盘、格子恢复、返工加一', () => {
  const g = t1();
  assert.equal(g.rework, 0, '首次放置不计返工');
  assert.ok(R.canUndo(g));
  assert.ok(R.undo(g));
  assert.equal(g.pieces[0].pos, null);
  assert.equal(R.placedCount(g), 0);
  assert.equal(g.rework, 1);
  assert.equal(R.canUndo(g), false);
  assert.equal(R.undo(g), false, '无操作可撤');
  assert.equal(g.rework, 1);
});

test('重置：非空盘面加返工，空盘面不变', () => {
  const g = R.createGame(T1);
  assert.equal(R.reset(g), false);
  assert.equal(g.rework, 0);
  assert.ok(R.place(g, 0, 0, 0));
  assert.ok(R.reset(g));
  assert.equal(R.placedCount(g), 0);
  assert.equal(g.rework, 1);
  assert.ok(R.undo(g), '撤销重置恢复盘面');
  assert.equal(g.pieces[0].pos.row, 0);
  assert.equal(g.rework, 2);
});

test('移动已放点心：换位置计返工，放回原位不计，放不下则保持原状', () => {
  const g = t1();
  R.place(g, 1, 0, 2);
  assert.equal(R.move(g, 0, 0, 0), false, '放回原位');
  assert.equal(R.move(g, 0, 0, 1), false, '右边被短条占着，放不下');
  assert.equal(g.pieces[0].pos.col, 0);
  assert.equal(R.placedCount(g), 2);
  assert.equal(g.rework, 0);
  // 3×3：中方糕可以从左上挪到右上
  const g2 = R.createGame(T2);
  R.place(g2, 0, 0, 0);
  assert.ok(R.move(g2, 0, 0, 1));
  assert.equal(g2.rework, 1);
  assert.equal(R.placedCount(g2), 1);
  assert.ok(R.undo(g2));
  assert.equal(g2.pieces[0].pos.col, 0);
  assert.equal(g2.rework, 2);
});

test('原地旋转：合法计返工，冲突或越界则保持不变', () => {
  const g = t1();
  R.place(g, 1, 0, 2);
  assert.equal(R.rotatePlaced(g, 1), false, '竖短条在右上角转成横的会压到中方糕');
  assert.equal(g.pieces[1].rot, 1);
  assert.equal(g.pieces[1].pos.col, 2);
  assert.equal(g.rework, 0);
  // 3×3：横放的短条在左上角可以原地转成竖的
  const g2 = R.createGame(T2);
  R.place(g2, 1, 0, 0);
  assert.ok(R.rotatePlaced(g2, 1));
  assert.equal(g2.pieces[1].rot, 1);
  assert.equal(g2.rework, 1);
  assert.ok(R.undo(g2));
  assert.equal(g2.pieces[1].rot, 0);
  assert.equal(g2.pieces[1].pos.row, 0);
  assert.equal(R.placedCount(g2), 1);
});

test('单朝向点心转不动：不计返工、不进历史、位置不变', () => {
  const g = t1();
  const history = g.history.length;
  assert.equal(R.rotatePlaced(g, 0), false);
  assert.equal(g.rework, 0);
  assert.equal(g.history.length, history);
  assert.deepEqual(g.pieces[0].pos, { row: 0, col: 0 });
  assert.equal(g.pieces[0].rot, 0);
  // 托盘里的中方糕也转不动；短条可以
  const g2 = R.createGame(T1);
  assert.equal(R.rotateTray(g2, 0), false);
  assert.equal(g2.pieces[0].rot, 0);
  assert.equal(R.rotateTray(g2, 1), true);
  assert.equal(g2.pieces[1].rot, 0, '竖放的短条转成横的');
});

test('完成判定', () => {
  const g = t1();
  assert.equal(R.isComplete(g), false);
  R.place(g, 1, 0, 2);
  assert.equal(R.isComplete(g), true);
});

test('星级四种组合', () => {
  const mk = (rework, hints) => ({ rework, hints });
  assert.equal(R.stars(mk(0, 0)), 3);
  assert.equal(R.stars(mk(3, 0)), 2);
  assert.equal(R.stars(mk(0, 1)), 2);
  assert.equal(R.stars(mk(2, 1)), 1);
  assert.deepEqual(R.stamps(mk(3, 0)), { clean: false, noHint: true });
  assert.deepEqual(R.stamps(mk(0, 1)), { clean: true, noHint: false });
});

test('拖拽已放点心落位：新位置计返工、原位不计、放不下回原位', () => {
  const g = R.createGame(T2);
  R.place(g, 0, 0, 0);
  const was = R.pickup(g, 0);
  assert.equal(g.pieces[0].pos, null, '拿起后不在盘上');
  assert.equal(R.dropMoved(g, 0, 0, 0, was), false, '放回原位');
  assert.equal(g.rework, 0);
  const was2 = R.pickup(g, 0);
  assert.equal(R.dropMoved(g, 0, 1, 1, was2), true);
  assert.equal(g.rework, 1);
  assert.equal(g.pieces[0].pos.row, 1);
  R.place(g, 2, 0, 0);
  const was3 = R.pickup(g, 0);
  assert.equal(R.dropMoved(g, 0, 0, 0, was3), false, '左上角被长条占着');
  assert.deepEqual(g.pieces[0].pos, { row: 1, col: 1 }, '回到原位');
  assert.equal(g.rework, 1);
});

test('大圆饼四角只能由小方糕填满', () => {
  // 3×3：大圆饼居中后，四个角是空格
  const lv = { id: 't3', tiling: ['ACB', 'CCC', 'DCE'], pieces: { A: 'S1', B: 'S1', C: 'R3', D: 'S1', E: 'S1' } };
  const g = R.createGame(lv);
  assert.ok(R.place(g, 2, 0, 0));
  assert.equal(g.board.occ[0], B.EMPTY, '角格为空');
  // 除小方糕外，任何点心都放不进剩下的四个角
  ['I2', 'I3', 'I4', 'O', 'S3', 'R2', 'L6'].forEach((t) => assert.equal(B.hasAnyPlacement(g.board, t), false, t));
  assert.equal(B.hasAnyPlacement(g.board, 'S1'), true);
  // 四块小方糕各放进一角，正好填满
  assert.ok(R.place(g, 0, 0, 0));
  assert.ok(R.place(g, 1, 0, 2));
  assert.ok(R.place(g, 3, 2, 0));
  assert.ok(R.place(g, 4, 2, 2));
  assert.equal(R.isComplete(g), true);
});
