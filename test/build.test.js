'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'dist', 'tumble-box-town.html');

test('单文件产物与源码一致，且不含外链与网络地址', () => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'build.js'), '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, '产物过期或缺失：' + (r.stderr || r.stdout));
  const out = fs.readFileSync(OUT, 'utf8');
  assert.ok(!/<script src=/.test(out), '不应有外链脚本');
  assert.ok(!/https?:\/\//.test(out), '不应有网络地址');
  assert.ok(!/<link[^>]+href=/.test(out), '不应有外链样式');
});

test('位图点心内联在单文件里，不依赖外部图片', () => {
  const Art = require('../game/render/art.js');
  const files = Object.values(Art.BITMAPS);
  assert.ok(files.length >= 2, 'art.js 应登记位图点心');
  const out = fs.readFileSync(OUT, 'utf8');
  files.forEach((file) => {
    assert.ok(fs.existsSync(path.join(ROOT, file)), '位图文件不存在：' + file);
    assert.ok(!out.includes("'" + file + "'"), '位图路径没有被内联：' + file);
  });
  assert.ok(out.includes('data:image/'), '产物应含内联的位图');
});
