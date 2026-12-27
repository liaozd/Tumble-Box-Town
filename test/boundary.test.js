'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FORBIDDEN = /\b(window|document|localStorage|navigator|requestAnimationFrame)\b/;
const DIRS = ['game/core', 'game/render'];

function sources() {
  const out = [];
  DIRS.forEach((dir) => {
    fs.readdirSync(path.join(ROOT, dir)).forEach((f) => {
      if (f.endsWith('.js')) out.push(path.join(dir, f));
    });
  });
  return out;
}

test('核心与渲染代码不直接调用浏览器专属能力', () => {
  const files = sources();
  assert.ok(files.length >= 8, '应扫描到核心与渲染文件');
  const bad = files.filter((f) => FORBIDDEN.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
  assert.deepEqual(bad, [], '这些文件出现了浏览器专属 API：' + bad.join(', '));
});
