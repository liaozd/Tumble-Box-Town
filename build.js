#!/usr/bin/env node
// 把 index.html 引用的脚本按顺序内联，生成单文件 dist/tumble-box-town.html。
// 用法：node build.js            生成产物
//       node build.js --check    只校验产物是否与源码一致（不一致则非零退出）
'use strict';
const fs = require('fs');
const path = require('path');
const Art = require('./game/render/art.js');

const ROOT = __dirname;
const ENTRY = path.join(ROOT, 'index.html');
const OUT = path.join(ROOT, 'dist', 'tumble-box-town.html');
const MIME = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg' };

function build() {
  const html = fs.readFileSync(ENTRY, 'utf8');
  let out = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => {
    const code = fs.readFileSync(path.join(ROOT, src), 'utf8');
    return '<script>\n/* ==== ' + src + ' ==== */\n' + code.replace(/<\/script/gi, '<\\/script') + '\n</script>';
  });
  // 位图点心：把 art.js 的 BITMAPS 登记的图片换成 data URL，产物仍是单文件、无网络请求
  Object.keys(Art.BITMAPS).forEach((type) => {
    const file = Art.BITMAPS[type];
    const mime = MIME[file.split('.').pop()];
    if (!mime) throw new Error('不认识的位图格式：' + file);
    const data = 'data:' + mime + ';base64,' + fs.readFileSync(path.join(ROOT, file)).toString('base64');
    out = out.split("'" + file + "'").join("'" + data + "'");
  });
  if (/["']game\/art\//.test(out)) throw new Error('产物中仍有未内联的位图路径');
  return out;
}

const out = build();
if (/<script src=/.test(out)) throw new Error('产物中仍有外链脚本');
if (/https?:\/\//.test(out)) throw new Error('产物中含网络地址引用');

if (process.argv.includes('--check')) {
  if (!fs.existsSync(OUT)) {
    console.error('dist/tumble-box-town.html 不存在，请先运行 node build.js');
    process.exit(1);
  }
  if (fs.readFileSync(OUT, 'utf8') !== out) {
    console.error('dist/tumble-box-town.html 与源码不一致，请重新运行 node build.js');
    process.exit(1);
  }
  console.log('dist/tumble-box-town.html 与源码一致');
} else {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, out);
  console.log('已生成 dist/tumble-box-town.html（' + (out.length / 1024).toFixed(1) + ' KB）');
}
