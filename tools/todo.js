#!/usr/bin/env node
/* 列出还没写中文的词：node tools/todo.js [每批个数]
   输出 tools/review/todo-NN.txt，每行：词条号｜写法（读音）｜词性｜英文释义｜级别｜要翻译的第一条例句（已有中文的不列）
   写好的内容放进 tools/content/*.txt（格式见那些文件开头的注释），然后再运行 node tools/build.js */
'use strict';
const fs = require('fs');
const path = require('path');

const per = +process.argv[2] || 180;
const W = JSON.parse(fs.readFileSync(path.join(__dirname, 'vendor', 'words.json'), 'utf8'));
const E = JSON.parse(fs.readFileSync(path.join(__dirname, 'vendor', 'examples.json'), 'utf8'));
const ZH = new Set(), SZ = new Set(), EXCL = new Set();
const CONTENT = path.join(__dirname, 'content');
for (const f of fs.readdirSync(CONTENT).filter((x) => /\.txt$/.test(x))) {
  for (const l of fs.readFileSync(path.join(CONTENT, f), 'utf8').split(/\r?\n/)) {
    let m;
    if ((m = /^(\d+)\|/.exec(l))) ZH.add(+m[1]);
    if ((m = /^s(\d+)\|/.exec(l))) SZ.add(+m[1]);
    if ((m = /^x(\d+)\s*$/.exec(l))) EXCL.add(+m[1]);
  }
}
const rank = (w) => w.pri - Math.min(24, 4 * Math.log2(1 + (w.cnt || 0)));
const todo = W.filter((w) => !ZH.has(w.i) && !EXCL.has(w.i)).sort((a, b) => b.lv - a.lv || rank(a) - rank(b) || a.ord - b.ord);
const mark = (e) => e.t.slice(0, e.a) + '【' + e.t.slice(e.a, e.b) + '】' + e.t.slice(e.b);
const lines = todo.map((w) => {
  const e = (E[w.i] || [])[0];
  const gl = (w.gl || []).slice(0, 2).map((g) => g.replace(/ \[[^\]]*\]$/, '').split('; ').slice(0, 2).join('; ')).join(' / ');
  const ex = !e ? '无例句' : e.z || SZ.has(e.s) ? '' : 's' + e.s + ' ' + mark(e);
  return [w.i, w.k + (w.k !== w.r ? `（${w.r}）` : '') + (w.uk ? '[uk]' : ''), w.pos.filter((p) => !/^(vi|vt)$/.test(p)).join(','), gl, 'N' + w.lv, ex].join('｜');
});
const REVIEW = path.join(__dirname, 'review');
fs.mkdirSync(REVIEW, { recursive: true });
fs.readdirSync(REVIEW).filter((f) => /^todo-\d+\.txt$/.test(f)).forEach((f) => fs.unlinkSync(path.join(REVIEW, f)));
for (let i = 0, n = 1; i < lines.length; i += per, n++) fs.writeFileSync(path.join(REVIEW, `todo-${String(n).padStart(2, '0')}.txt`), lines.slice(i, i + per).join('\n') + '\n');
const byLv = {}; todo.forEach((w) => { byLv[w.lv] = (byLv[w.lv] || 0) + 1; });
console.log(`还没写中文的词 ${todo.length} 个（${Object.entries(byLv).map(([k, v]) => `N${k} ${v}`).join('，')}），分成 ${Math.ceil(lines.length / per)} 批`);
