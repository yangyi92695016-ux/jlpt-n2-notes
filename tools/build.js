#!/usr/bin/env node
/* 构建：node tools/build.js
   输入：tools/vendor/*.json（node tools/prep.js 从原始数据生成，见 README「数据来源」）
         tools/content/*.txt（中文释义、例句译文、自编例句；格式见文件开头的注释）
   输出：data/words.js、data/kanji.js、data/meta.js；并给 index.html 里的脚本、sw.js 换版本号。
   内容检查有错误时退出码为 1。 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const readJSON = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, 'vendor', f), 'utf8'));
const WORDS = readJSON('words.json'), EXS = readJSON('examples.json'), KJ = readJSON('kanji.json');
const errors = [], warns = [];
const err = (m) => errors.push(m), warn = (m) => warns.push(m);
const push = (map, k, v) => { const a = map.get(k); if (a) { if (!a.includes(v)) a.push(v); } else map.set(k, [v]); };

// ── 假名工具 ──
const hira = (s) => String(s || '').replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const KANJI = /[一-鿿㐀-䶿々〆]/;
const isKanaStr = (s) => /^[ぁ-ゖァ-ヺー・ゝゞヽヾ]+$/.test(s);
const isKata = (s) => /^[ァ-ヺー・]+$/.test(s);
const isHira = (s) => /^[ぁ-ゖー]*$/.test(s);
// 固定种子的随机数：每次构建结果一样，数据文件的改动只反映内容的改动
function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

/* ══════════ 1. 读中文内容 ══════════ */
const CONTENT = path.join(__dirname, 'content');
const ZH = new Map();        // 词条号 → { z, n }
const SZ = new Map();        // 句子号 → 中文（全局，第一次出现的）
const BLOCK = new Map();     // 词条号 → Map(句子号 → 中文)：写在这个词下面的 s 行
const OWN = new Map();       // 词条号 → [[日文, 中文]]
const KOV = new Map();       // 词条号 → 改用的写法
const EXCL = new Set();
for (const f of fs.readdirSync(CONTENT).filter((x) => /\.txt$/.test(x)).sort()) {
  let cur = null;
  fs.readFileSync(path.join(CONTENT, f), 'utf8').split(/\r?\n/).forEach((line, li) => {
    const where = `${f}:${li + 1}`;
    if (!line.trim() || line[0] === '#') return;
    let m;
    if ((m = /^(\d+)\|([^|]+)(?:\|(.*))?$/.exec(line))) {
      const id = +m[1];
      if (ZH.has(id)) err(`${where} 词条 ${id} 的释义重复了`);
      ZH.set(id, { z: m[2].trim(), n: (m[3] || '').trim() }); cur = id; return;
    }
    if ((m = /^s(\d+)\|(.+)$/.exec(line))) {
      const sid = +m[1], t = m[2].trim();
      if (SZ.has(sid) && SZ.get(sid) !== t) warn(`${where} 句子 ${sid} 的译文和前面写的不一样（各词用各自下面的译文）`);
      if (!SZ.has(sid)) SZ.set(sid, t);
      if (cur == null) err(`${where} s 行前面没有词条`);
      else { if (!BLOCK.has(cur)) BLOCK.set(cur, new Map()); BLOCK.get(cur).set(sid, t); }
      return;
    }
    if ((m = /^o(\d+)\|(.+)\|([^|\]]+)$/.exec(line))) { push(OWN, +m[1], [m[2].trim(), m[3].trim(), where]); return; }
    if ((m = /^k(\d+)\|(.+)$/.exec(line))) { KOV.set(+m[1], m[2].trim()); return; }
    if ((m = /^x(\d+)\s*$/.exec(line))) { EXCL.add(+m[1]); return; }
    err(`${where} 看不懂这一行：${line.slice(0, 40)}`);
  });
}

/* ══════════ 2. 汉字读音（KANJIDIC2）══════════ */
const K = {};
for (const [ch, d] of Object.entries(KJ)) {
  K[ch] = {
    on: [...new Set((d.on || []).map(hira))],
    kun: [...new Set((d.kun || []).map((x) => hira(x.replace(/^-|-$/g, '').split('.')[0])).filter(Boolean))]
  };
}
const DAK = { か: 'が', き: 'ぎ', く: 'ぐ', け: 'げ', こ: 'ご', さ: 'ざ', し: 'じ', す: 'ず', せ: 'ぜ', そ: 'ぞ', た: 'だ', ち: 'ぢ', つ: 'づ', て: 'で', と: 'ど', は: 'ば', ひ: 'び', ふ: 'ぶ', へ: 'べ', ほ: 'ぼ' };
const HAN = { は: 'ぱ', ひ: 'ぴ', ふ: 'ぷ', へ: 'ぺ', ほ: 'ぽ' };
const UNDAK = {}; for (const [a, b] of Object.entries(DAK)) UNDAK[b] = a; for (const [a, b] of Object.entries(HAN)) UNDAK[b] = a;
// 一个读音在词里可能的样子：连浊（f=1）、促音化（f=2）
function forms(x, notFirst) {
  const out = [[x, 0]];
  if (notFirst && DAK[x[0]]) out.push([DAK[x[0]] + x.slice(1), 1]);
  if (notFirst && HAN[x[0]]) out.push([HAN[x[0]] + x.slice(1), 1]);
  if (x.length >= 2 && 'くきちつ'.includes(x[x.length - 1])) out.slice().forEach(([v, f]) => out.push([v.slice(0, -1) + 'っ', f ? 3 : 2]));
  return out;
}
// 把读音分到每个汉字上：率直 そっちょく → 率=そっ(そつ) 直=ちょく。分不开（熟字训等）返回 null
function splitReading(k, r) {
  const units = [];
  for (const ch of [...k]) {
    if (ch === '々' && units.length && units[units.length - 1].kanji) units.push({ o: ch, c: units[units.length - 1].c, kanji: true });
    else if (KANJI.test(ch)) units.push({ o: ch, c: ch, kanji: true });
    else if (units.length && !units[units.length - 1].kanji) units[units.length - 1].o += ch, units[units.length - 1].c += ch;
    else units.push({ o: ch, c: ch, kanji: false });
  }
  const R = hira(r), res = [], allK = units.every((u) => u.kanji);
  function go(ui, pos) {
    if (ui === units.length) return pos === R.length;
    const u = units[ui];
    if (!u.kanji) {
      const t = hira(u.c);
      if (!R.startsWith(t, pos)) return false;
      res.push({ o: u.o, c: u.c, r: t, kind: 'kana' });
      if (go(ui + 1, pos + t.length)) return true;
      res.pop(); return false;
    }
    const kd = K[u.c]; if (!kd) return false;
    const cands = [];
    const add = (list, kind) => list.forEach((x) => forms(x, ui > 0).forEach(([v, f]) => cands.push({ v, base: x, kind, f })));
    if (allK) { add(kd.on, 'on'); add(kd.kun, 'kun'); } else { add(kd.kun, 'kun'); add(kd.on, 'on'); }
    const pri = { on: allK ? 0 : 1, kun: allK ? 1 : 0 };
    cands.sort((a, b) => pri[a.kind] - pri[b.kind] || b.v.length - a.v.length || a.f - b.f);
    for (const c of cands) {
      if (!R.startsWith(c.v, pos)) continue;
      res.push({ o: u.o, c: u.c, r: c.v, base: c.base, kind: c.kind, f: c.f });
      if (go(ui + 1, pos + c.v.length)) return true;
      res.pop();
    }
    return false;
  }
  return go(0, 0) ? res.slice() : null;
}

/* ══════════ 3. 词条 ══════════ */
const words = WORDS.filter((w) => !EXCL.has(w.i));
const byId = new Map(words.map((w) => [w.i, w]));
for (const id of [...ZH.keys(), ...OWN.keys(), ...KOV.keys()]) if (!byId.has(id) && !EXCL.has(id)) err(`内容里的词条号 ${id} 不在词表里`);
for (const id of EXCL) if (!WORDS.some((w) => w.i === id)) warn(`x${id} 不在词表里`);

// 写法：k 行改用的写法要在 JMdict 词条里；全假名的写法同时改读音（タイヤ）；通常写假名的词只改括号里的汉字写法
for (const w of words) {
  w.j = '';
  const o = KOV.get(w.i);
  if (o) {
    if (!w.kebs.includes(o) && !w.rebs.includes(o)) err(`k${w.i} 「${o}」不是这个词条的写法（${w.kebs.concat(w.rebs).join('、')}）`);
    else if (isKanaStr(o)) { if (w.rebs.includes(o)) { w.k = o; w.r = o; } else w.k = o; }
    else w.k = o;
  }
  if (w.uk) { // 通常写假名：显示假名，汉字写法放在后面
    if (w.k !== w.r) w.j = w.k;
    else if (w.kebs.length) w.j = w.kebs[0];
    w.k = w.r;
  } else if (w.k === w.r && w.kebs.length && !isKata(w.k)) w.j = w.kebs[0]; // 词表给的是假名（あいかわらず → 相変わらず）
}

const VCLS = /^(v1|v1-s|v5.*|vk|vs-i|vs-s|vs-c|vz|v4.*|v2.*)$/;
const LBL = { n: '名', 'n-adv': '名', 'n-t': '名', 'n-pref': '名', 'n-suf': '名', 'adj-no': '名', pn: '代', 'adj-na': '形动', 'adj-i': '形', 'adj-ix': '形', 'adj-pn': '连体', 'adj-t': '副', adv: '副', 'adv-to': '副', conj: '接续', int: '感', pref: '接头', suf: '接尾', exp: '惯用', prt: '助', ctr: '量', num: '数', aux: '助动', 'aux-v': '助动', 'aux-adj': '助动', cop: '助动' };
function verbLabel(codes, all) {
  const vc = codes.find((p) => VCLS.test(p)); if (!vc) return '';
  const grp = /^v1/.test(vc) ? '2' : /^v[54]/.test(vc) ? '1' : '3';
  const vi = all.has('vi'), vt = all.has('vt');
  return (vi && vt ? '自他' : vt ? '他' : vi ? '自' : '') + '动' + grp;
}
function posZh(w) {
  const P = w.pos0 && w.pos0.length ? w.pos0 : w.pos, all = new Set(w.pos);
  const out = [];
  const vl = verbLabel(P, all); if (vl) out.push(vl);
  for (const p of P) { const l = LBL[p]; if (l && !out.includes(l)) out.push(l); }
  if (out.length > 1 && out.includes('名') && P.includes('adj-no') && !P.some((p) => /^n/.test(p))) out.splice(out.indexOf('名'), 1); // 相変わらず（副、の形）不标「名」
  let s = out.slice(0, 2).join('・');
  if (/名/.test(s) && (all.has('vs') || P.includes('vs'))) s = s.replace('名', '名・サ变');
  if (!s && all.has('vs')) s = '名・サ变';
  return s || '惯用';
}
function conjClass(w) {
  const P = w.pos0 && w.pos0.length ? w.pos0 : w.pos;
  const v = P.find((p) => VCLS.test(p)); if (v) return v;
  if (P.includes('adj-i')) return 'ai';
  if (P.includes('adj-ix')) return 'aix';
  if (P.includes('adj-na')) return 'na';
  if (P.some((p) => /^n/.test(p)) || P.includes('vs')) return 'n';
  if (P.includes('adv') || P.includes('adv-to')) return 'adv';
  return P[0] || 'o';
}
// 词的类型：K 汉字词 W 和语名词 V 动词 C 复合动词 I い形 N な形 A 副词·拟声拟态 G 外来语 O 其他
function typeOf(w, sp) {
  const P = w.pos0 && w.pos0.length ? w.pos0 : w.pos;
  if (isKata(w.k)) return 'G';
  if (P.some((p) => VCLS.test(p))) return /^[一-鿿々]+[ぁ-ゖ]+[一-鿿々]+[ぁ-ゖ]+$/.test(w.k) ? 'C' : 'V';
  if (P.includes('adj-i') || P.includes('adj-ix')) return 'I';
  if (P.includes('adj-na')) return 'N';
  if (P.includes('adv') || P.includes('adv-to') || P.includes('adj-t') || w.misc.includes('on-mim')) return 'A';
  if (P.some((p) => /^n/.test(p)) || P.includes('vs') || P.includes('adj-no')) {
    const kango = sp && sp.every((s) => s.kind === 'on') && /^[一-鿿々]+$/.test(w.k);
    return kango ? 'K' : 'W';
  }
  return 'O';
}

/* ══════════ 4. 例句 ══════════ */
// Tatoeba 注音 [手入|て|い]れ → 记号串；在 [a, b) 处插入【】（落在注音中间时，能按字拆就拆，拆不开就扩到整组）
const SAFE = (s) => s.replace(/\[/g, '［').replace(/\]/g, '］').replace(/\|/g, '｜').replace(/【/g, '〖').replace(/】/g, '〗');
function furiTokens(f, text) {
  const toks = []; const re = /\[([^\]|]+)((?:\|[^\]|]*)+)\]/g; let last = 0, m;
  const plain = (s) => { for (const ch of s) toks.push({ t: SAFE(ch), n: ch.length, r: '' }); };
  while ((m = re.exec(f))) {
    plain(f.slice(last, m.index));
    const base = m[1], rs = m[2].slice(1).split('|'), bc = [...base];
    const parts = rs.length === bc.length && rs.every(Boolean) ? bc.map((c, i) => ({ t: c, n: c.length, r: rs[i] })) : null;
    toks.push({ t: base, n: base.length, r: rs.join(''), parts });
    last = re.lastIndex;
  }
  plain(f.slice(last));
  // 去掉注音后要和原句一模一样，否则不用注音
  return toks.map((t) => t.t).join('') === SAFE(text) ? toks : null;
}
function cut(toks, x, isStart) {
  let p = 0;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i], e = p + t.n;
    if (x > p && x < e) {
      if (t.parts) { toks.splice(i, 1, ...t.parts.map((q) => ({ t: q.t, n: q.n, r: q.r }))); return cut(toks, x, isStart); }
      return isStart ? p : e;
    }
    p = e;
  }
  return x;
}
function markTatoeba(e) {
  let toks = e.f ? furiTokens(e.f, e.t) : null;
  if (!toks) toks = [...e.t].map((ch) => ({ t: SAFE(ch), n: ch.length, r: '' }));
  const A = cut(toks, e.a, true), B = cut(toks, e.b, false);
  let p = 0, out = '';
  for (const t of toks) {
    if (p === A) out += '【';
    if (p === B && B > A) out += '】';
    out += t.r ? `[${t.t}|${t.r}]` : t.t;
    p += t.n;
  }
  if (p === B && B > A) out += '】';
  return out;
}
const RUBY = /\[([^[\]|]+)\|([^[\]|]+)\]/g;
const plainOf = (s) => s.replace(RUBY, '$1').replace(/[【】]/g, '');
const markOf = (s) => { const m = /【(.*?)】/.exec(s); return m ? m[1].replace(RUBY, '$1') : ''; };
function checkOwn(w, s, where) {
  const marks = (s.match(/【/g) || []).length, ends = (s.match(/】/g) || []).length;
  if (marks !== 1 || ends !== 1 || !/【.+】/.test(s)) err(`${where} 自编例句要有且只有一处【】`);
  let bad = '';
  s.replace(RUBY, (m0, b, r) => { if (!KANJI.test(b)) bad = `「${b}」不是汉字`; if (!isKanaStr(r)) bad = `「${r}」不是假名`; return ''; });
  if (/[[\]|]/.test(s.replace(RUBY, ''))) bad = '注音括号不成对';
  if (bad) err(`${where} 注音有问题：${bad}`);
  const lack = [...plainOf(s)].filter((ch) => KANJI.test(ch) && ch !== '々');
  const covered = new Set(); s.replace(RUBY, (m0, b) => { [...b].forEach((c) => covered.add(c)); return ''; });
  const miss = lack.filter((c) => !covered.has(c));
  if (miss.length) warn(`${where} 这些汉字没有注音：${[...new Set(miss)].join('')}`);
  const mk = markOf(s);
  const kj = (x) => (x.match(/[一-鿿々]+/) || [''])[0];
  const ok = !mk ? false : w.k === w.r || mk.includes(kj(w.k) || w.k) || mk.includes(w.r.slice(0, 2)) || w.kebs.some((x) => kj(x) && mk.includes(kj(x))) || w.rebs.some((x) => mk.includes(x.slice(0, 2)));
  if (mk && !ok) warn(`${where} 【${mk}】和词条 ${w.k}（${w.r}）对不上`);
}
// 例句里这个词的样子 → 词尾变化：词典形 B = P + b，句中 S = P + s（b、s 都是平假名）
function tails(w, surf, cls) {
  const fs0 = [...new Set([w.j || '', w.k, ...w.kebs, w.r, ...w.rebs].filter(Boolean))];
  let best = null;
  for (const B of fs0) {
    let p = 0; while (p < B.length && p < surf.length && B[p] === surf[p]) p++;
    if (!p) continue;
    const b = B.slice(p), s = surf.slice(p);
    if (!isHira(b) || !isHira(s) || KANJI.test(b)) continue;
    if (b && !hira(w.r).endsWith(b)) continue;
    if (b && !(VCLS.test(cls) ? b.length <= 2 : /^ai/.test(cls) ? b === 'い' : false)) continue; // 名词、副词不变形（おじいさん ≠ おじさん）
    const score = p * 10 + (B === (w.j || w.k) ? 5 : 0) + (B === w.k ? 3 : 0);
    if (!best || score > best.score) best = { B, b, s, score };
  }
  return best;
}

/* ══════════ 5. 读音、写法的干扰项 ══════════ */
// 罕见读音（突 か）不拿来出题：只用每个字的第一个音读/训读，或者在词表的词里真的出现过的读音
const SEEN = new Set();
for (const w of words) { const sp = w.k !== w.r ? splitReading(w.j || w.k, w.r) : null; if (sp) sp.forEach((g) => { if (g.kind !== 'kana') SEEN.add(g.c + ':' + g.kind + ':' + g.base); }); }
const realReading = (ch, x, kind, n) => { const kd = K[ch]; if (!kd) return false; return (kind === 'on' ? kd.on : kd.kun).slice(0, n || 1).includes(x) || SEEN.has(ch + ':' + kind + ':' + x); };
const SMALLY = { ゃ: 'a', ゅ: 'u', ょ: 'o' };
const ROWOF = { き: 'か', し: 'さ', ち: 'た', に: 'な', ひ: 'は', み: 'ま', り: 'ら', ぎ: 'が', じ: 'ざ', び: 'ば', ぴ: 'ぱ' };
const ROWS = { か: 'かきくけこ', さ: 'さしすせそ', た: 'たちつてと', な: 'なにぬねの', は: 'はひふへほ', ま: 'まみむめも', ら: 'らりるれろ', が: 'がぎぐげご', ざ: 'ざじずぜぞ', ば: 'ばびぶべぼ', ぱ: 'ぱぴぷぺぽ' };
const VIDX = { a: 0, u: 2, o: 4 };
const YOON = {}; // こ → きょ、く → きゅ、か → きゃ
for (const [i, row] of Object.entries(ROWOF)) for (const [v, k] of Object.entries(VIDX)) YOON[ROWS[row][k]] = i + { a: 'ゃ', u: 'ゅ', o: 'ょ' }[v];
const OROW = 'おこごそぞとどのほぼぽもよろょ', UROW = 'うくぐすずつづぬふぶぷむゆるゅ';
const SOKU_OK = /[かきくけこさしすせそたちつてとぱぴぷぺぽ]/;
function validKana(s) {
  if (!s || /^[っんゃゅょー]/.test(s) || /っ$/.test(s)) return false;
  if (/っ[^かきくけこさしすせそたちつてとぱぴぷぺぽ]/.test(s) || /[んっ]っ/.test(s)) return false;
  if (/[^きしちにひみりぎじびぴぢ][ゃゅょ]/.test(s)) return false;
  if (/(.)\1\1/.test(s) || /うう|んん/.test(s)) return false;
  return true;
}
// 一处变化：清浊、长音、促音、拗音。返回 [读音, 分数]，分数高的更像真题的干扰项
function edits(s, lo, hi) {
  const out = [];
  const put = (t, sc) => out.push([t, sc]);
  for (let p = lo; p < hi; p++) {
    const c = s[p], nx = s[p + 1];
    if (DAK[c] && p > 0 && p === lo) put(s.slice(0, p) + DAK[c] + s.slice(p + 1), 4); // 只在一个字的读音开头变浊（こうそう ↔ こうぞう）
    if (UNDAK[c]) put(s.slice(0, p) + UNDAK[c] + s.slice(p + 1), 4);
    if (HAN[c] && p > 0) put(s.slice(0, p) + HAN[c] + s.slice(p + 1), 3);
    if ((OROW.includes(c) || UROW.includes(c)) && nx === 'う' && p + 1 < hi) put(s.slice(0, p + 1) + s.slice(p + 2), 4);
    if ((OROW.includes(c) || c === 'ゅ') && c !== 'お' && !'くきつちっんう'.includes(nx || '')) put(s.slice(0, p + 1) + 'う' + s.slice(p + 1), 4);
    if ('えけげせぜてでねへべぺめれ'.includes(c) && nx === 'い' && p + 1 < hi) put(s.slice(0, p + 1) + s.slice(p + 2), 3);
    if (c === 'っ') { put(s.slice(0, p) + 'つ' + s.slice(p + 1), 4); put(s.slice(0, p) + 'く' + s.slice(p + 1), 3); }
    if ('つくちき'.includes(c) && p > 0 && nx && SOKU_OK.test(nx) && p + 1 < hi) put(s.slice(0, p) + 'っ' + s.slice(p + 1), 4);
    if (ROWOF[c] && SMALLY[nx]) put(s.slice(0, p) + ROWS[ROWOF[c]][VIDX[SMALLY[nx]]] + s.slice(p + 2), 3);
    if (YOON[c] && nx === 'う') put(s.slice(0, p) + YOON[c] + s.slice(p + 1), 3); // こう → きょう
  }
  return out;
}
const ALLREB = new Set(words.flatMap((w) => w.rebs.map(hira)));
const okuri = (k) => (k.match(/[ぁ-ゖ]+$/) || [''])[0];
function readingDistractors(w, sp, rnd) {
  const R = hira(w.r), real = new Set(w.rebs.map(hira));
  const cand = new Map();
  const add = (s, sc) => { if (!validKana(s) || real.has(s) || s === R) return; cand.set(s, Math.max(cand.get(s) || 0, sc)); };
  const onSegs = sp ? sp.filter((g) => g.kind === 'on') : [];
  if (onSegs.length) {
    // 音读部分：换成这个字的别的音读（家屋 → けおく），或者清浊、长音、促音、拗音的变化
    let pos = 0;
    sp.forEach((seg, i) => {
      const st = pos; pos += seg.r.length;
      if (seg.kind !== 'on') return;
      for (const x of K[seg.c].on.filter((x) => x !== seg.base && realReading(seg.c, x, 'on', 2))) {
        let v = x;
        if (seg.f & 1) { if (DAK[v[0]]) v = DAK[v[0]] + v.slice(1); }
        if (seg.f >= 2) { if ('くきちつ'.includes(v[v.length - 1])) v = v.slice(0, -1) + 'っ'; else continue; }
        add(sp.map((t, j) => (j === i ? v : t.r)).join(''), 6 - Math.min(3, Math.abs(v.length - seg.r.length)));
      }
      edits(R, st, pos).forEach(([t, sc]) => add(t, sc));
    });
    if (DAK[R[0]] && sp[0].kind === 'on') add(DAK[R[0]] + R.slice(1), 2);
  }
  // 别把词表里别的词的读音当成音读变化出来的干扰项（两个都可能被当成对的）
  if (onSegs.length) for (const t of [...cand.keys()]) if (ALLREB.has(t)) cand.set(t, cand.get(t) - 3);
  // 训读的复合词（夕闇、街角）：把一个字换成它的音读或别的训读（ゆうあん、まちかく），最像真题；
  // 后面紧跟送假名的字（手入れ 的 入）不换
  if (!onSegs.length && sp && sp.filter((g) => g.kind === 'kun').length >= 2) {
    const subs = sp.map((seg, i) => {
      if (seg.kind !== 'kun' || seg.f >= 2 || (sp[i + 1] && sp[i + 1].kind === 'kana')) return [];
      const alts = [];
      K[seg.c].on.filter((x) => realReading(seg.c, x, 'on', 2)).forEach((x) => alts.push([x, 4.5]));
      // 别的训读只用名词那样的整读（上 うえ、かみ），不用动词词干（上 のぼ）
      [...new Set((KJ[seg.c].kun || []).filter((x) => !/[.-]/.test(x)).map(hira))].filter((x) => x !== seg.base && x.length > 1 && realReading(seg.c, x, 'kun', 3))
        .forEach((x) => alts.push([seg.f & 1 && DAK[x[0]] ? DAK[x[0]] + x.slice(1) : x, 4]));
      return alts;
    });
    const put = (t, sc) => { if (!ALLREB.has(t)) add(t, sc); };
    subs.forEach((alts, i) => alts.forEach(([v, sc]) => put(sp.map((g, j) => (j === i ? v : g.r)).join(''), sc)));
    for (let i = 0; i < sp.length; i++) for (let j = i + 1; j < sp.length; j++) {
      for (const [a] of subs[i]) for (const [b] of subs[j]) put(sp.map((g, k) => (k === i ? a : k === j ? b : g.r)).join(''), 3.2);
    }
  }
  // 训读词（以及变化太少的音读词）：用词表里别的词的真实读音（词类、送假名相同，长度相近，读法同类），
  // 但不能是这个写法可能的读法（開く ひらく/あく）
  if (!onSegs.length || [...cand.values()].filter((v) => v >= 2).length < 3) {
    const cls = conjClass(w), ok = okuri(w.k), kun = !onSegs.length;
    const kunLike = (x) => (x._sp ? x._sp.every((g) => g.kind !== 'on') : !/^[一-鿿々]+$/.test(x.k));
    const pool = (sameTail) => words.filter((x) => x !== w && x.k !== x.r && !x.uk && KANJI.test(x.k) && conjClass(x) === cls && kunLike(x) === kun &&
      (sameTail ? okuri(x.k) === ok : hira(x.r).slice(-1) === R.slice(-1)) && Math.abs(x.r.length - R.length) <= 1);
    let ps = pool(true); if (ps.length < 3) ps = ps.concat(pool(false));
    for (const x of ps) {
      const t = hira(x.r);
      if (real.has(t) || t === R || splitReading(w.k, t)) continue;
      add(t, (kun ? 3 : 2.2) + (t.length === R.length ? 0.5 : 0) + (t[0] === R[0] ? 0.4 : 0));
    }
  }
  const list = [...cand.entries()].filter(([, sc]) => sc >= 2).map(([t, sc]) => [t, sc + rnd() * 1.5]).sort((x, y) => y[1] - x[1]);
  const out = [];
  for (const [t] of list) { if (out.length >= 4) break; if (!out.includes(t)) out.push(t); }
  return out.length >= 3 ? out : null;
}
// 同音的常用汉字
const ONIX = new Map();
for (const [ch, d] of Object.entries(KJ)) { if (!(d.g >= 1 && d.g <= 8)) continue; (K[ch].on || []).forEach((x) => { if (realReading(ch, x, 'on')) push(ONIX, x, ch); }); }
const ALLKEB = new Set(words.flatMap((w) => w.kebs));
function writingDistractors(w, sp, rnd) {
  if (!sp || !sp.some((s) => s.kind === 'on')) return null;
  const cand = new Map();
  sp.forEach((seg, i) => {
    if (seg.kind !== 'on') return;
    for (const ch of ONIX.get(seg.base) || []) {
      if (ch === seg.c) continue;
      const s = sp.map((t, j) => (j === i ? ch : t.o)).join('');
      if (ALLKEB.has(s) || s === w.k) continue;
      const d = KJ[ch]; const fr = d.f || 2500;
      cand.set(s, (d.n >= 2 ? 3 : d.n === 1 ? 1.5 : 2) - fr / 2500 + rnd() * 1.2);
    }
  });
  const list = [...cand.entries()].sort((a, b) => b[1] - a[1]);
  // 尽量换不同位置的字
  const out = [], usedPos = new Map();
  for (const [s] of list) {
    if (out.length >= 4) break;
    const pos = [...s].findIndex((c, i) => c !== [...w.k][i]);
    if ((usedPos.get(pos) || 0) >= 2 && list.length > 6) continue;
    usedPos.set(pos, (usedPos.get(pos) || 0) + 1); out.push(s);
  }
  return out.length >= 3 ? out : null;
}

/* ══════════ 6. 组装 ══════════ */
for (const w of words) { w._sp = w.k !== w.r && !w.uk ? splitReading(w.k, w.r) : null; w._t = typeOf(w, w._sp); }
const BAD = /殺|死ね|セックス|麻薬|自殺|売春|ちくしょう|くそ|野郎|酔っ払/;
let ownN = 0, tatN = 0, extraN = 0, noEx = 0, droppedZ = 0, rdN = 0, hyN = 0, ctxN = 0;
const out = [];
for (const w of words) {
  const c = ZH.get(w.i);
  if (!c) { err(`词条 ${w.i} ${w.k} 没有中文释义`); continue; }
  const sp = w._sp, t = w._t;
  const rnd = rng(w.i);
  // 例句
  const ex = [];
  const own = OWN.get(w.i) || [];
  own.forEach(([s, z, where]) => { checkOwn(w, s, where); ex.push([s, z, 0]); ownN++; });
  const tl = EXS[w.i] || [];
  const blk = BLOCK.get(w.i) || new Map();
  if (tl.length) {
    const e0 = tl[0];
    if (own.length) {
      if (blk.has(e0.s)) { ex.push([markTatoeba(e0), blk.get(e0.s), e0.s]); tatN++; }
      else if (e0.z) droppedZ++;
    } else {
      const z = blk.get(e0.s) || e0.z || SZ.get(e0.s);
      if (z) { ex.push([markTatoeba(e0), z, e0.s]); tatN++; }
      else warn(`词条 ${w.i} ${w.k} 的例句 ${e0.s} 没有中文译文，没收`);
      // 另外两句：Tatoeba 已有中文、写法和词表一致、不太长、内容合适的才收
      for (const e of tl.slice(1)) {
        if (!e.z || !e.h || [...e.t].length > 40 || BAD.test(e.t)) continue;
        const mt = markTatoeba(e);
        if (!tails(w, markOf(mt), conjClass(w))) continue;
        ex.push([mt, blk.get(e.s) || e.z, e.s]); extraN++;
      }
    }
  }
  for (const [sid] of blk) if (!tl.some((e) => e.s === sid)) warn(`词条 ${w.i} ${w.k} 下面的 s${sid} 不是它的例句`);
  if (!ex.length) { noEx++; warn(`词条 ${w.i} ${w.k} 没有例句`); }
  // 用来出题的那句：词尾变化
  let q = null;
  for (let ei = 0; ei < ex.length; ei++) {
    const surf = markOf(ex[ei][0]); if (!surf) continue;
    const tt = tails(w, surf, conjClass(w)); if (!tt) continue;
    const cand = [ei, tt.b, tt.s, tt.B === w.k && w.k !== w.r && !w.uk && KANJI.test(surf) ? 1 : 0];
    if (!q || (cand[3] && !q[3])) q = cand;
    if (q[3]) break;
  }
  if (q) ctxN++;
  const o = { i: w.i, k: w.k, r: w.r, l: w.lv };
  if (w.j) o.j = w.j;
  const alt = (w.alt || []).filter((x) => x !== w.k && x !== w.j && x !== w.r);
  if (alt.length) o.a = alt;
  o.p = posZh(w); o.t = t; o.c = conjClass(w);
  if (w.pos.includes('vs') && o.c === 'n') o.v = 1;
  o.z = c.z; if (c.n) o.n = c.n;
  o.x = ex;
  if (q) o.q = q;
  if (w.k !== w.r && !w.uk && KANJI.test(w.k)) {
    const rd = readingDistractors(w, sp, rnd); if (rd) { o.rd = rd; rdN++; }
    const hy = writingDistractors(w, sp, rnd); if (hy) { o.hy = hy; hyN++; }
  }
  o._pri = w.pri; o._cnt = w.cnt; o._ord = w.ord;
  out.push(o);
}
// 顺序：按级别 N2 → N3 → N4 → N5，每级里常用的在前（JMdict 频度标记，其次 Tatoeba 例句数）
const rank = (o) => o._pri - Math.min(24, 4 * Math.log2(1 + o._cnt));
out.sort((a, b) => a.l - b.l || rank(a) - rank(b) || a._ord - b._ord);
out.forEach((o) => { delete o._pri; delete o._cnt; delete o._ord; });

// 汉字：N5～N2 的字 + 词表里用到的字
const KOUT = {};
const used = new Map();
out.forEach((w) => [...new Set([...(w.j || w.k)].filter((ch) => /[一-鿿]/.test(ch)))].forEach((ch) => used.set(ch, (used.get(ch) || 0) + 1)));
for (const [ch, d] of Object.entries(KJ)) {
  if (!(d.n >= 2 && d.n <= 5) && !used.has(ch)) continue;
  KOUT[ch] = { s: d.s, g: d.g, n: d.n, on: K[ch].on, kun: (d.kun || []).map((x) => x.replace(/^-|-$/g, '')).filter(Boolean) };
}
const rare = [...used.keys()].filter((ch) => !KOUT[ch]);
if (rare.length) console.log(`非常用汉字（没有读音资料，汉字页不收）${rare.length} 个：${rare.join('')}`);

/* ══════════ 7. 输出 ══════════ */
const OUT = path.join(ROOT, 'data');
fs.mkdirSync(OUT, { recursive: true });
const stamp = new Date();
const build = stamp.toISOString().slice(0, 10).replace(/-/g, '') + '-' + stamp.getTime().toString(36).slice(-5);
const head = '/* 自动生成，请勿手改：node tools/build.js。词表：Waller JLPT N5～N2（CC BY）、JMdict（EDRDG，CC BY-SA 4.0）；例句：Tatoeba（CC BY 2.0 FR）；中文释义、自编例句：本站原创（CC BY-SA 4.0）。*/\n';
fs.writeFileSync(path.join(OUT, 'words.js'), head + 'window.N2_WORDS=[\n' + out.map((o) => JSON.stringify(o)).join(',\n') + '\n];\n');
fs.writeFileSync(path.join(OUT, 'kanji.js'), '/* 自动生成，请勿手改：node tools/build.js。汉字读音：KANJIDIC2（EDRDG，CC BY-SA 4.0），经 kanji-data（MIT）整理。*/\nwindow.N2_KANJI={\n' + Object.entries(KOUT).map(([k, v]) => JSON.stringify(k) + ':' + JSON.stringify(v)).join(',\n') + '\n};\n');
const TN = {}, LVN = {}, KLV = {};
out.forEach((w) => { TN[w.t] = (TN[w.t] || 0) + 1; LVN[w.l] = (LVN[w.l] || 0) + 1; });
Object.values(KOUT).forEach((k) => { if (k.n >= 2 && k.n <= 5) KLV[k.n] = (KLV[k.n] || 0) + 1; });
const counts = {
  words: out.length, lv: LVN, own: ownN, tatoeba: tatN + extraN, withEx: out.filter((w) => w.x.length).length,
  kanji: KLV, kanjiAll: Object.keys(KOUT).length,
  rd: rdN, hy: hyN, ctx: ctxN, types: TN
};
fs.writeFileSync(path.join(OUT, 'meta.js'), 'window.N2_META=' + JSON.stringify({ build, counts }) + ';\n');
const swPath = path.join(ROOT, 'sw.js');
if (fs.existsSync(swPath)) fs.writeFileSync(swPath, fs.readFileSync(swPath, 'utf8').replace(/const VERSION = '[^']*';/, `const VERSION = '${build}';`));
const idxPath = path.join(ROOT, 'index.html');
if (fs.existsSync(idxPath)) fs.writeFileSync(idxPath, fs.readFileSync(idxPath, 'utf8').replace(/(\.(?:js|css))\?v=[\w-]+/g, `$1?v=${build}`));

const size = (f) => (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0) + 'KB';
console.log(`build ${build}`);
console.log(`词条 ${counts.words}（类型 ${Object.entries(TN).map(([k, v]) => k + v).join(' ')}）`);
console.log(`例句：自编 ${ownN}，Tatoeba 第一句 ${tatN}，另收 ${extraN}；没有例句 ${noEx}；有自编例句时不收的已有中文的 Tatoeba 句 ${droppedZ}`);
console.log(`出题：读音干扰项 ${rdN}，写法干扰项 ${hyN}，可做语境题 ${ctxN}`);
console.log(`词条按级别：${[2, 3, 4, 5].map((l) => `N${l} ${LVN[l] || 0}`).join('，')}`);
console.log(`汉字：${[5, 4, 3, 2].map((l) => `N${l} ${KLV[l] || 0}`).join('，')}，共输出 ${counts.kanjiAll}`);
console.log(`文件：words ${size('words.js')}  kanji ${size('kanji.js')}`);
if (warns.length) { console.log(`\n提示 ${warns.length} 条：`); warns.slice(0, 60).forEach((m) => console.log('  - ' + m)); if (warns.length > 60) console.log('  …'); }
if (errors.length) { console.log(`\n错误 ${errors.length} 条：`); errors.forEach((e) => console.log('  ✗ ' + e)); process.exit(1); }
console.log('\n✓ 内容检查通过');
