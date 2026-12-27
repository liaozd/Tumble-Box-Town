/* 10 个订单。参考解中一个字母代表一块点心，# 为卡槽。
 * 参考解已用脚本验证：格子覆盖完整、每个字母都是对应拼块的旋转、格数守恒、可拼满。
 * startRot 是托盘上的初始朝向下标（0 为横放）。
 * 一块小方糕 = 一格；大圆饼占 3×3 去四角，四角由小方糕填满。 */
(function () {
  'use strict';

  const LEVELS = [
    {
      id: 'o01', teach: 'drag',
      customer: { name: '邻居王奶奶', want: '给小孙女带的', praise: '板正！比你爷爷当年码得还好' },
      tiling: ['AAB', 'AAB'], pieces: { A: 'O', B: 'I2' }, startRot: { B: 1 },
    },
    {
      id: 'o02', teach: 'tuck',
      customer: { name: '拼单同事', want: '下午茶拼单，一人一块，少一块要打架', praise: '严丝合缝，全组投来羡慕的目光' },
      tiling: ['ACB', 'CCC', 'DCE'], pieces: { A: 'S1', B: 'S1', C: 'R3', D: 'S1', E: 'S1' },
    },
    {
      id: 'o03', teach: 'rotate',
      customer: { name: '领导', want: '给部门团建的，碎了显得我不靠谱', praise: '领导点头了，年终奖保住一半' },
      tiling: ['AAAB', 'AAAB', 'AAAB', 'CCDD'], pieces: { A: 'S3', B: 'I3', C: 'I2', D: 'I2' },
    },
    {
      id: 'o04',
      customer: { name: '健身教练', want: '练后碳水，多一点少一点都不行', praise: '热量精确到块，教练沉默了' },
      tiling: ['AAAB', 'AAAB', 'DCCC', 'DCCC'], pieces: { A: 'L6', B: 'I2', C: 'L6', D: 'I2' },
    },
    {
      id: 'o05',
      customer: { name: '丈母娘', want: '第一次上门，你懂的', praise: '这匣子稳得像你的态度' },
      tiling: ['AABBC', 'AABBC', 'DDEEE', 'DDEEE', 'FFGGG'], pieces: { A: 'R2', B: 'R2', C: 'I2', D: 'R2', E: 'L6', F: 'I2', G: 'I3' },
    },
    {
      id: 'o06',
      customer: { name: '室友', want: '说好平摊的，谁也别多拿', praise: '零空隙，公平得让人想哭' },
      tiling: ['ABCDD', 'BBBDD', 'EBFDD', 'GGGHH', 'GGGHH'], pieces: { A: 'S1', B: 'R3', C: 'S1', D: 'L6', E: 'S1', F: 'S1', G: 'L6', H: 'R2' },
    },
    {
      id: 'o07',
      customer: { name: '相亲对象', want: '网友面基，带点京味儿', praise: '没掉一块渣，第一印象稳了' },
      tiling: ['ACCCB', 'ACCCB', 'ADDDB', 'ADDDB', 'EEEFF'], pieces: { A: 'I4', B: 'I4', C: 'L6', D: 'L6', E: 'I3', F: 'I2' },
    },
    {
      id: 'o08',
      customer: { name: '房东', want: '下个月……你懂的', praise: '提得稳，住得也稳' },
      tiling: ['AAABB', 'AAABB', 'CC#DD', 'CCEEE', 'FFEEE'], pieces: { A: 'L6', B: 'R2', C: 'R2', D: 'I2', E: 'L6', F: 'I2' },
    },
    {
      id: 'o09',
      customer: { name: '前同事', want: '十年没见，压压惊', praise: '一路颠簸一块没碎，你这十年过得挺稳' },
      tiling: ['AAABFC', 'AAAFFF', 'AAADFE', 'GGHHII', 'GGHHII', 'GGHHII'], pieces: { A: 'S3', B: 'S1', C: 'S1', D: 'S1', E: 'S1', F: 'R3', G: 'L6', H: 'L6', I: 'L6' },
    },
    {
      id: 'o10',
      customer: { name: '自己', want: '打工人，也该吃点好的', praise: '这一盒，是你自己码的人生' },
      tiling: ['AAABCDE', 'AAACCCE', 'AAAFCGE', 'HHH#III', 'HHHJIII', 'KKKJLLL', 'KKKJLLL'],
      pieces: { A: 'S3', B: 'S1', C: 'R3', D: 'S1', E: 'I3', F: 'S1', G: 'S1', H: 'L6', I: 'L6', J: 'I3', K: 'L6', L: 'L6' },
    },
  ];

  if (typeof module !== 'undefined' && module.exports) module.exports = { LEVELS: LEVELS };
  if (typeof globalThis !== 'undefined') Object.assign(globalThis.TBT = globalThis.TBT || {}, { LEVELS: LEVELS });
})();
