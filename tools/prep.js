#!/usr/bin/env node
/* 预处理（只在更新原始数据时运行）：把下载的原始数据合并成 tools/vendor/ 下的小文件。
   用法：node tools/prep.js <下载目录>
   下载目录里要有（来源和许可见 README「数据来源」）：
     yomitan-jlpt-vocab/n2.csv     Waller N2 词表 + JMdict 词条号（CC BY-SA 4.0，词表本身 CC BY）
     jmdict/JMdict_e               JMdict 英文版 XML（CC BY-SA 4.0）
     tatoeba/jpn_indices.csv jpn_sentences.tsv transcriptions.csv jpn-cmn_links.tsv cmn_sentences.tsv
             jpn-eng_links.tsv eng_sentences.tsv   Tatoeba 例句（CC BY 2.0 FR）
     kanji-data/kanji.json         KANJIDIC2 + Waller JLPT 汉字级别（只用这两部分）
     opencc/TSCharacters.txt       OpenCC 繁→简字表（Apache-2.0），把繁体中文译文转成简体
   输出：tools/vendor/words.json、examples.json、kanji.json；tools/review/*.txt（写中文释义用的清单） */
'use strict';
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const DL = path.resolve(process.argv[2] || '');
if (!process.argv[2] || !fs.existsSync(DL)) { console.error('用法：node tools/prep.js <下载目录>'); process.exit(1); }
const VENDOR = path.join(__dirname, 'vendor'), REVIEW = path.join(__dirname, 'review');
fs.mkdirSync(VENDOR, { recursive: true }); fs.mkdirSync(REVIEW, { recursive: true });
const rd = (p) => fs.readFileSync(path.join(DL, p), 'utf8');
const warns = [];
const warn = (m) => warns.push(m);
const push = (map, k, v) => { const a = map.get(k); if (a) { if (!a.includes(v)) a.push(v); } else map.set(k, [v]); };
const hira = (s) => String(s || '').replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const lines = (text) => text.split('\n').map((l) => l.replace(/\r$/, '')).filter(Boolean);

// ── CSV（支持引号）──
function parseCSV(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}

// ── 1. Waller N2 词表（stephenmk 版，已对应 JMdict 词条号）──
const words = [], bySeq = new Map();
parseCSV(rd('yomitan-jlpt-vocab/n2.csv')).slice(1).forEach((r, idx) => {
  if (!r[0] || !/^\d+$/.test(r[0])) return;
  const seq = +r[0], kana = (r[1] || '').trim(), kanji = (r[2] || '').trim(), wd = (r[3] || '').trim();
  const old = bySeq.get(seq);
  if (old) { const f = kanji || kana; if (f !== old.k && !old.alt.includes(f)) old.alt.push(f); return; } // 同一词条的另一种写法
  const w = { i: seq, k: kanji || kana, r: kana, alt: [], wl: wd, ord: idx };
  bySeq.set(seq, w); words.push(w);
});
console.log(`N2 词表：${words.length} 个词条`);

// ── 2. JMdict ──
const XENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" };
const unx = (s) => String(s).replace(/&(amp|lt|gt|quot|apos);/g, (m) => XENT[m]);
const ent = (s) => String(s).replace(/^&|;$/g, '');
function all(s, tag) {
  const out = [], re = new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>', 'g'); let m;
  while ((m = re.exec(s))) out.push(m[1]);
  return out;
}
const PRI1 = new Set(['news1', 'ichi1', 'spec1', 'gai1']), PRI2 = new Set(['news2', 'ichi2', 'spec2', 'gai2']);
function priScore(pris) {
  let best = 60;
  for (const p of pris) {
    const m = /^nf(\d\d)$/.exec(p);
    if (m) best = Math.min(best, +m[1]);
    else if (PRI1.has(p)) best = Math.min(best, 24);
    else if (PRI2.has(p)) best = Math.min(best, 40);
  }
  return best;
}
const kebIdx = new Map(), rebIdx = new Map(), ENT = new Map();
const wantK = new Set(words.map((w) => w.k));
{
  const xml = rd('jmdict/JMdict_e');
  const reEntry = /<entry>([\s\S]*?)<\/entry>/g; let m, n = 0;
  while ((m = reEntry.exec(xml))) {
    const e = m[1]; n++;
    const seq = +(/<ent_seq>(\d+)<\/ent_seq>/.exec(e)[1]);
    const kele = all(e, 'k_ele').map((k) => ({ t: all(k, 'keb')[0], inf: all(k, 'ke_inf').map(ent), pri: all(k, 'ke_pri') }));
    const rele = all(e, 'r_ele').map((r) => ({ t: all(r, 'reb')[0], nok: /<re_nokanji\s*\/>/.test(r), restr: all(r, 're_restr'), inf: all(r, 're_inf').map(ent), pri: all(r, 're_pri') }));
    kele.forEach((k) => push(kebIdx, k.t, seq));
    rele.forEach((r) => push(rebIdx, r.t, seq));
    // 词表里的写法如果对错了词条（例如 務める 被对到 勤める），后面要用写法重新找，所以写法相同的词条也存下来
    if (!bySeq.has(seq) && !kele.some((k) => wantK.has(k.t))) continue;
    let lastPos = [];
    const senses = all(e, 'sense').map((s) => {
      let pos = all(s, 'pos').map(ent);
      if (pos.length) lastPos = pos; else pos = lastPos;
      return { pos, misc: all(s, 'misc').map(ent), stagk: all(s, 'stagk'), stagr: all(s, 'stagr'), gloss: all(s, 'gloss').map(unx), inf: unx(all(s, 's_inf')[0] || ''), xref: all(s, 'xref'), ant: all(s, 'ant') };
    });
    ENT.set(seq, { seq, k: kele, r: rele, s: senses });
  }
  console.log(`JMdict：${n} 个词条`);
}
// 写法不在对应词条里时，按「写法 + 读音」改对到正确的词条（词条号就是网站里的固定编号）
for (const w of words) {
  const E = ENT.get(w.i);
  if (!E || w.k === w.r || E.k.some((x) => x.t === w.k)) continue;
  const fix = (kebIdx.get(w.k) || []).map((s) => ENT.get(s)).find((x) => x && x.r.some((r) => r.t === w.r));
  if (fix && !bySeq.has(fix.seq)) { warn(`${w.k}：词条 ${w.i} → ${fix.seq}`); bySeq.delete(w.i); w.i = fix.seq; bySeq.set(w.i, w); }
}
for (const w of words) {
  const E = ENT.get(w.i);
  if (!E) { warn(`JMdict 里没有 ${w.i} ${w.k}`); w.kebs = []; w.rebs = [w.r]; w.pos = []; w.misc = []; w.gl = [w.wl]; w.pri = 60; continue; }
  w.kebs = E.k.map((x) => x.t); w.rebs = E.r.map((x) => x.t);
  if (w.k !== w.r && !w.kebs.includes(w.k)) warn(`${w.i} 写法 ${w.k} 不在 JMdict 里（${w.kebs.join('、')}）`);
  if (!w.rebs.includes(w.r)) warn(`${w.i} 读音 ${w.r} 不在 JMdict 里（${w.rebs.join('、')}）`);
  const fits = (s) => (!s.stagk.length || s.stagk.includes(w.k) || w.k === w.r) && (!s.stagr.length || s.stagr.includes(w.r));
  const ok = E.s.filter(fits);
  const ss = ok.length ? ok : E.s;
  w.pos = [...new Set(ss.slice(0, 3).flatMap((s) => s.pos))];
  w.pos0 = ss[0] ? ss[0].pos : [];
  w.misc = [...new Set(ss.slice(0, 3).flatMap((s) => s.misc))];
  w.gl = ss.slice(0, 4).map((s) => s.gloss.slice(0, 4).join('; ') + (s.inf ? ` [${s.inf}]` : ''));
  const kp = (E.k.find((x) => x.t === w.k) || { pri: [] }).pri, rp = (E.r.find((x) => x.t === w.r) || { pri: [] }).pri;
  w.uk = !!(ss[0] && ss[0].misc.includes('uk'));
  // 常用度：词表用的是词条里次要的汉字写法时（「器械」之于「機械」），只看这个写法自己的标记
  w.pri = priScore(!w.uk && w.kebs.includes(w.k) && w.k !== w.kebs[0] ? kp : kp.concat(rp));
}

// ── 3. Tatoeba 例句 ──
const T = (p) => 'tatoeba/' + p;
const JPN = new Map();
for (const l of lines(rd(T('jpn_sentences.tsv')))) { const a = l.split('\t'); if (a.length >= 3) JPN.set(+a[0], a[2]); }
const FURI = new Map();
for (const l of lines(rd(T('transcriptions.csv')))) { const a = l.split('\t'); if (a[1] === 'jpn' && a[4]) FURI.set(+a[0], a[4]); }
const T2S = new Map();
for (const l of lines(rd('opencc/TSCharacters.txt'))) { if (l[0] === '#') continue; const a = l.split('\t'); if (a.length >= 2) T2S.set(a[0], a[1].split(' ')[0]); }
const toSimp = (s) => Array.from(String(s)).map((c) => T2S.get(c) || c).join('');
const CMN = new Map();
for (const l of lines(rd(T('cmn_sentences.tsv')))) { const a = l.split('\t'); if (a.length >= 3) CMN.set(+a[0], a[2]); }
const J2C = new Map();
for (const l of lines(rd(T('jpn-cmn_links.tsv')))) { const a = l.split('\t'); if (CMN.has(+a[1])) push(J2C, +a[0], +a[1]); }
const J2E = new Map();
for (const l of lines(rd(T('jpn-eng_links.tsv')))) { const a = l.split('\t'); push(J2E, +a[0], +a[1]); }
console.log(`Tatoeba：日语 ${JPN.size} 句，有假名注音 ${FURI.size} 句，有中文译文 ${J2C.size} 句`);

// 词头 → N2 词条（汉字写法总是用；假名写法只在这个词通常写假名、或者本来就没有汉字时用）
const HEAD = new Map();
for (const w of words) {
  w.kebs.forEach((k) => push(HEAD, k, w));
  if (!w.kebs.length || w.uk || w.k === w.r) w.rebs.forEach((r) => push(HEAD, r, w));
}
// 例句里的写法要和词表一致：汉字词看开头的汉字（遭う 要 遭った，不要 会った）；平假名词、通常写假名的词不限
const stemOf = (k) => (String(k).match(/^[^ぁ-ゟァ-ヿ]+/) || [''])[0];
const formOk = (w, surf) => w.k === w.r || (w.uk && !/[一-鿿]/.test(surf)) || (stemOf(w.k) !== '' && surf.includes(stemOf(w.k)));
const TOK = /^([^([{~]+)(?:\(([^)]+)\))?(?:\[(\d+)\])?(?:\{([^}]+)\})?(~)?$/;
const cands = new Map(); // seq → [{s, a, b, chk, amb}]
let idxLines = 0;
for (const l of lines(rd(T('jpn_indices.csv')))) {
  const a = l.split('\t'); if (a.length < 3) continue;
  const sid = +a[0], text = JPN.get(sid); if (!text) continue;
  idxLines++;
  let cur = 0;
  for (const tk of a[2].split(' ')) {
    const m = TOK.exec(tk); if (!m) continue;
    const head = m[1], rdg = m[2], surf = m[4] || head, chk = !!m[5];
    const at = text.indexOf(surf, cur);
    if (at >= 0) cur = at + surf.length;
    const ws = HEAD.get(head); if (!ws) continue;
    for (const w of ws) {
      if (rdg && !w.rebs.some((r) => hira(r) === hira(rdg))) continue;
      const isKana = !w.kebs.includes(head);
      const n = (isKana ? rebIdx.get(head) : kebIdx.get(head)) || [];
      const amb = !rdg && n.length > 1;
      push(cands, w.i, { s: sid, a: at, b: at >= 0 ? at + surf.length : -1, surf, head, chk, amb, form: formOk(w, surf) ? 1 : 0 });
    }
  }
}
console.log(`jpn_indices：${idxLines} 句`);

const NAMES = /トム|メアリー|メアリ|ジョン|ボブ|ケン|ジム|ベティ/;
function score(c) {
  const text = JPN.get(c.s), L = Array.from(text).length;
  let s = 0;
  if (J2C.has(c.s)) s += 100;
  if (c.form) s += 150; else s -= 80; // 例句里用的就是词表里的写法（遭う 不要用 会う 的例句）
  if (c.chk) s += 30;
  if (FURI.has(c.s)) s += 25;
  if (c.amb) s -= 60;
  if (c.a < 0) s -= 300;
  if (L < 8) s -= (8 - L) * 6; else if (L > 30) s -= (L - 30) * 3;
  if (NAMES.test(text)) s -= 12;
  if (/[a-zA-Z]{3,}/.test(text)) s -= 20;
  return s;
}
const examples = {}; const needEng = new Set();
let withEx = 0, withZh = 0;
for (const w of words) {
  const cs = (cands.get(w.i) || []).filter((c) => c.a >= 0);
  // 排序用的例句数：写成别的汉字的（「器械」借到「機械」的句子）、只标了假名分不清是哪个词的，只算五分之一
  const all = new Set(cs.map((c) => c.s)), full = new Set(cs.filter((c) => !c.amb && (c.form || !/[一-鿿々]/.test(c.surf))).map((c) => c.s));
  w.cnt = full.size + Math.round((all.size - full.size) / 5);
  const seen = new Set(), pickd = [];
  for (const c of cs.map((c) => Object.assign(c, { sc: score(c) })).sort((x, y) => y.sc - x.sc)) {
    const text = JPN.get(c.s);
    if (seen.has(text)) continue;
    seen.add(text); pickd.push(c);
    if (pickd.length >= 3) break;
  }
  if (!pickd.length) continue;
  withEx++;
  examples[w.i] = pickd.map((c) => {
    const zh = (J2C.get(c.s) || []).map((id) => toSimp(CMN.get(id)))[0] || '';
    const e = { s: c.s, t: JPN.get(c.s), a: c.a, b: c.b, c: c.chk ? 1 : 0, h: c.form ? 1 : 0 };
    if (FURI.has(c.s)) e.f = FURI.get(c.s);
    if (zh) e.z = zh;
    (J2E.get(c.s) || []).slice(0, 1).forEach((id) => { e.eid = id; needEng.add(id); });
    return e;
  });
  if (examples[w.i][0].z) withZh++;
}

// 英文译文（只读需要的那些句子）
async function loadEng() {
  const ENG = new Map();
  const rl = readline.createInterface({ input: fs.createReadStream(path.join(DL, T('eng_sentences.tsv')), 'utf8'), crlfDelay: Infinity });
  for await (const l of rl) { const t1 = l.indexOf('\t'); const id = +l.slice(0, t1); if (needEng.has(id)) ENG.set(id, l.slice(l.indexOf('\t', t1 + 1) + 1)); }
  return ENG;
}

(async () => {
  const ENG = await loadEng();
  for (const list of Object.values(examples)) list.forEach((e) => { if (e.eid && ENG.has(e.eid)) e.e = ENG.get(e.eid); delete e.eid; });

  // ── 4. 汉字（常用汉字 + 有 JLPT 级别的字）──
  const KJ = JSON.parse(rd('kanji-data/kanji.json'));
  const kanji = {};
  for (const [ch, d] of Object.entries(KJ)) {
    if (!(d.grade && d.grade <= 8) && !d.jlpt_new) continue;
    kanji[ch] = { s: d.strokes, g: d.grade || 0, f: d.freq || 0, n: d.jlpt_new || 0, on: d.readings_on || [], kun: d.readings_kun || [], m: (d.meanings || []).slice(0, 4) };
  }

  // ── 输出 ──
  const out = words.map((w) => ({ i: w.i, k: w.k, r: w.r, alt: w.alt, kebs: w.kebs, rebs: w.rebs, pos: w.pos, pos0: w.pos0, misc: w.misc, uk: w.uk, pri: w.pri, cnt: w.cnt || 0, gl: w.gl, wl: w.wl, ord: w.ord }));
  fs.writeFileSync(path.join(VENDOR, 'words.json'), '[\n' + out.map((o) => JSON.stringify(o)).join(',\n') + '\n]\n');
  fs.writeFileSync(path.join(VENDOR, 'examples.json'), '{\n' + Object.entries(examples).map(([k, v]) => JSON.stringify(k) + ':' + JSON.stringify(v)).join(',\n') + '\n}\n');
  fs.writeFileSync(path.join(VENDOR, 'kanji.json'), '{\n' + Object.entries(kanji).map(([k, v]) => JSON.stringify(k) + ':' + JSON.stringify(v)).join(',\n') + '\n}\n');
  // 写中文释义用的清单：词条号｜写法（读音）｜词性｜英文释义｜第一条例句（【】是这个词）｜英文译文｜已有的中文译文
  const mark = (e) => e.t.slice(0, e.a) + '【' + e.t.slice(e.a, e.b) + '】' + e.t.slice(e.b);
  fs.writeFileSync(path.join(REVIEW, 'zh-words.txt'), out.slice().sort((x, y) => x.ord - y.ord).map((w) => {
    const e = (examples[w.i] || [])[0];
    // 精简：英文释义只留前两个义项、每项两个词；例句已有中文译文的标 Z，不用再翻
    const gl = (w.gl || []).slice(0, 2).map((g) => g.replace(/ \[[^\]]*\]$/, '').split('; ').slice(0, 2).join('; ')).join(' / ');
    return [w.i, w.k + (w.k !== w.r ? `（${w.r}）` : '') + (w.uk ? '[uk]' : ''), w.pos.filter((p) => !/^(vi|vt)$/.test(p)).join(','), gl,
      e ? 's' + e.s + (e.h ? '' : '*') + (e.z ? 'Z' : '') + ' ' + mark(e) : '-'].join('｜');
  }).join('\n') + '\n');
  console.log(`有例句 ${withEx}/${words.length}，第一条例句带中文译文 ${withZh}；汉字 ${Object.keys(kanji).length} 个`);
  if (warns.length) { console.log(`\n提示 ${warns.length} 条：`); warns.slice(0, 40).forEach((m) => console.log('  - ' + m)); }
})();
