#!/usr/bin/env node
// 把 index.html 引用的脚本按顺序内联，生成单文件 dist/tumble-box-town.html。
// 用法：node build.js            生成产物
//       node build.js --check    只校验产物是否与源码一致（不一致则非零退出）
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const ENTRY = path.join(ROOT, 'index.html');
const OUT = path.join(ROOT, 'dist', 'tumble-box-town.html');

function build() {
  const html = fs.readFileSync(ENTRY, 'utf8');
  return html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => {
    const code = fs.readFileSync(path.join(ROOT, src), 'utf8');
    return '<script>\n/* ==== ' + src + ' ==== */\n' + code.replace(/<\/script/gi, '<\\/script') + '\n</script>';
  });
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
