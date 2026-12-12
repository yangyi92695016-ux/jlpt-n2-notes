/* JLPT N2 单词（N5～N2）—— 核心：数据、存储、间隔复习、学习计划、日语朗读、注音、罗马字输入、路由、题目组件 */
(function () {
  'use strict';
  const W = window;
  const ALL = W.N2_WORDS || [], KJ = W.N2_KANJI || {}, META = W.N2_META || {};

  /* ================= 小工具 ================= */
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
  const nl2br = (s) => esc(s).replace(/\n/g, '<br>');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  const pick = (a, n) => shuffle(a).slice(0, n);
  const byId = new Map(ALL.map((w) => [w.i, w]));
  ALL.forEach((w, i) => { w.o = i; });

  /* ================= 假名 ================= */
  const hira = (s) => String(s || '').replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  const kata = (s) => String(s || '').replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
  const VOW = {}; ['あかさたなはまやらわがざだばぱぁゃ', 'いきしちにひみりぎじぢびぴぃ', 'うくすつぬふむゆるぐずづぶぷぅゅゔ', 'えけせてねへめれげぜでべぺぇ', 'おこそとのほもよろをごぞどぼぽぉょ']
    .forEach((row, k) => [...row].forEach((c) => { VOW[c] = 'あいうえお'[k]; }));
  // 比较读音用：片假名→平假名，长音符号换成元音，ぢ/づ 当作 じ/ず
  const normKana = (s) => { let out = ''; for (const c of hira(String(s || '').replace(/[\s・]/g, ''))) out += c === 'ー' ? (VOW[out[out.length - 1]] || 'ー') : c; return out.replace(/ぢ/g, 'じ').replace(/づ/g, 'ず'); };
  const hasKanji = (s) => /[一-鿿々]/.test(s || '');

  // 罗马字 → 平假名（和输入法的习惯一样：kk → っk，nn / n' → ん）
  const R2K = (() => {
    const t = { a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お' };
    const rows = { k: 'かきくけこ', s: 'さしすせそ', t: 'たちつてと', n: 'なにぬねの', h: 'はひふへほ', m: 'まみむめも', r: 'らりるれろ', g: 'がぎぐげご', z: 'ざじずぜぞ', d: 'だぢづでど', b: 'ばびぶべぼ', p: 'ぱぴぷぺぽ' };
    for (const [c, ks] of Object.entries(rows)) [...'aiueo'].forEach((v, k) => { t[c + v] = ks[k]; });
    Object.assign(t, { ya: 'や', yu: 'ゆ', yo: 'よ', wa: 'わ', wo: 'を', wi: 'うぃ', we: 'うぇ', shi: 'し', chi: 'ち', tsu: 'つ', fu: 'ふ', ji: 'じ', la: 'ぁ', li: 'ぃ', lu: 'ぅ', le: 'ぇ', lo: 'ぉ', xa: 'ぁ', xi: 'ぃ', xu: 'ぅ', xe: 'ぇ', xo: 'ぉ', lya: 'ゃ', lyu: 'ゅ', lyo: 'ょ', xya: 'ゃ', xyu: 'ゅ', xyo: 'ょ', ltu: 'っ', xtu: 'っ', ltsu: 'っ', xtsu: 'っ', fa: 'ふぁ', fi: 'ふぃ', fe: 'ふぇ', fo: 'ふぉ', va: 'ゔぁ', vi: 'ゔぃ', vu: 'ゔ', ve: 'ゔぇ', vo: 'ゔぉ', thi: 'てぃ', dhi: 'でぃ', che: 'ちぇ', she: 'しぇ', je: 'じぇ', tsa: 'つぁ' });
    const yo = { ky: 'き', sy: 'し', sh: 'し', ty: 'ち', ch: 'ち', cy: 'ち', ny: 'に', hy: 'ひ', my: 'み', ry: 'り', gy: 'ぎ', zy: 'じ', jy: 'じ', j: 'じ', dy: 'ぢ', by: 'び', py: 'ぴ' };
    for (const [c, k] of Object.entries(yo)) { t[c + 'a'] = k + 'ゃ'; t[c + 'u'] = k + 'ゅ'; t[c + 'o'] = k + 'ょ'; }
    t.ji = 'じ'; t.shi = 'し'; t.chi = 'ち';
    return t;
  })();
  function toKana(input, final) {
    const s = String(input || '').toLowerCase().replace(/[ａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
    let out = '', i = 0;
    while (i < s.length) {
      const c = s[i];
      if (!/[a-z'-]/.test(c)) { out += c; i++; continue; }
      if (c === '-') { out += 'ー'; i++; continue; }
      if (c === "'") { i++; continue; }
      if (c === 'n') {
        const nx = s[i + 1];
        if (nx === undefined) { out += final ? 'ん' : 'n'; i++; continue; }
        if (nx === 'n') { out += 'ん'; i += /[aiueoy]/.test(s[i + 2] || '') ? 1 : 2; continue; }
        if (!/[aiueoy]/.test(nx)) { out += 'ん'; i++; continue; }
      }
      if (c === s[i + 1] && /[bcdfghjkmpqrstvwxz]/.test(c)) { out += 'っ'; i++; continue; }
      if (c === 't' && s[i + 1] === 'c' && s[i + 2] === 'h') { out += 'っ'; i++; continue; }
      let hit = false;
      for (let L = 4; L >= 1; L--) { const k = s.slice(i, i + L); if (R2K[k]) { out += R2K[k]; i += L; hit = true; break; } }
      if (!hit) { out += c; i++; }
    }
    return out;
  }

  /* ================= 日语文本：[漢字|かな] 是注音，【】里是这个词 ================= */
  const RB = /\[([^[\]|]+)\|([^[\]|]+)\]/g;
  const plainJ = (s) => String(s || '').replace(RB, '$1').replace(/[【】]/g, '');
  const kanaJ = (s) => String(s || '').replace(RB, '$2').replace(/[【】]/g, '');
  const rubyH = (s) => esc(s).replace(RB, (m, b, r) => `<ruby>${b}<rt>${r}</rt></ruby>`);
  // 例句 → HTML；mark(inner) 决定【】里怎么显示（默认高亮）
  function jp(s, mark) {
    s = String(s || '');
    const m = /【(.*?)】/.exec(s);
    const body = m ? rubyH(s.slice(0, m.index)) + (mark ? mark(m[1]) : `<b class="hl">${rubyH(m[1])}</b>`) + rubyH(s.slice(m.index + m[0].length)) : rubyH(s);
    return `<span class="ja" lang="ja">${body}</span>`;
  }
  // 朗读用：【】里的词用读音念（避免念错），其余用原文
  const sayJ = (s) => { s = String(s || ''); const m = /【(.*?)】/.exec(s); return m ? plainJ(s.slice(0, m.index)) + kanaJ(m[1]) + plainJ(s.slice(m.index + m[0].length)) : plainJ(s); };
  // 单词的注音：引き受ける → 引(ひ)き受(う)ける
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function furi(k, r) {
    if (!r || k === r || !hasKanji(k)) return esc(k);
    const parts = k.match(/[ぁ-ゖァ-ヺー]+|[^ぁ-ゖァ-ヺー]+/g) || [k];
    const isK = (p) => !/^[ぁ-ゖァ-ヺー]/.test(p);
    const m = new RegExp('^' + parts.map((p) => (isK(p) ? '(.+?)' : '(' + reEsc(hira(p)) + ')')).join('') + '$').exec(hira(r));
    if (!m) return `<ruby>${esc(k)}<rt>${esc(r)}</rt></ruby>`;
    return parts.map((p, i) => (isK(p) ? `<ruby>${esc(p)}<rt>${esc(m[i + 1])}</rt></ruby>` : esc(p))).join('');
  }
  const wordH = (w, ruby) => `<span class="ja" lang="ja">${ruby ? furi(w.k, w.r) : esc(w.k)}</span>`;
  const TYPES = { K: '汉字词', W: '和语名词', V: '动词', C: '复合动词', I: 'い形容词', N: 'な形容词', A: '副词·拟声拟态', G: '外来语', O: '其他' };
  const TYPE_ORDER = 'KWVCINAGO';
  // 级别：N2 是 N2 新增的词，N3～N5 是更低级的词（N2 考试也会用到）
  const LVS = [2, 3, 4, 5];
  const BYLV = {}; ALL.forEach((w) => { (BYLV[w.l] || (BYLV[w.l] = [])).push(w); });
  const ORDERS = {
    down: { lv: [2, 3, 4, 5], t: '先学 N2，再学 N3、N4、N5（推荐）', s: 'N2 → N5' },
    up: { lv: [5, 4, 3, 2], t: '从 N5 学起，最后学 N2（基础不牢时）', s: 'N5 → N2' },
    n23: { lv: [2, 3], t: '只学 N2 和 N3', s: '只学 N2、N3' },
    n2: { lv: [2], t: '只学 N2 新增的词', s: '只学 N2' }
  };
  const shortZh = (w) => String(w.z).split('；').slice(0, 2).join('；');

  /* ================= 存储 ================= */
  const KEY = 'n2-data-v1';
  const DEF_SET = { dir: 'jp', rate: 0.9, rep: 1, readZh: false, autoPlay: true, auto: false, voice: '', newPerDay: 30, order: 'down', exam: '', furi: true, onb: false };
  const fresh = () => ({ v: 1, set: Object.assign({}, DEF_SET), cards: {}, days: {}, star: {}, qs: {}, last: '', lastDrill: '', pos: {} });
  function merge(o) {
    const d = fresh();
    if (o && typeof o === 'object') for (const k of Object.keys(d)) if (o[k] != null && typeof o[k] === typeof d[k]) d[k] = k === 'set' ? Object.assign(d.set, o.set) : o[k];
    return d;
  }
  let D;
  try { D = merge(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { D = fresh(); }
  let saveT = 0;
  function saveNow() { clearTimeout(saveT); try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { toast('保存失败：浏览器存储空间可能已满'); } }
  function save() { clearTimeout(saveT); saveT = setTimeout(saveNow, 150); }
  W.addEventListener('pagehide', saveNow);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
  function replaceData(o) { const n = merge(o); Object.keys(D).forEach((k) => { delete D[k]; }); Object.assign(D, n); saveNow(); applyFuri(); planCache = null; }
  function applyFuri() { document.body.classList.toggle('nofuri', !D.set.furi); }

  /* ================= 间隔复习 ================= */
  const dayNo = (t) => { const d = t ? new Date(t) : new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 864e5); };
  const dayStr = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
  const IV = [0, 1, 2, 4, 7, 15, 30, 60];
  function commit(id, q) {
    if (q == null || !byId.has(id)) return null;
    const t = dayNo(), c = D.cards[id] || { s: 0, d: t, n: 0, l: 0 };
    const isNew = !c.n; c.n++; c.t = Date.now(); c.q = q;
    if (q === 0) { c.s = 0; c.d = t; c.l = (c.l || 0) + 1; }
    else if (q === 1) { c.s = Math.max(1, Math.min(c.s, 2)); c.d = t + 1; }
    else if (q === 3) { c.s = Math.max(c.s, 6); c.d = t + IV[c.s]; } // 太简单：直接隔 30 天
    else { c.s = Math.min(c.s + 1, IV.length - 1); c.d = t + IV[c.s]; }
    D.cards[id] = c;
    const day = D.days[t] || (D.days[t] = { n: 0, r: 0 });
    if (isNew) day.n++; else day.r++;
    save(); badge();
    return c;
  }
  const todayRec = () => D.days[dayNo()] || { n: 0, r: 0 };
  function dueList() { const t = dayNo(); return ALL.filter((w) => { const c = D.cards[w.i]; return c && c.d <= t; }).sort((a, b) => D.cards[a.i].d - D.cards[b.i].d); }
  const hardList = () => ALL.filter((w) => { const c = D.cards[w.i]; return c && c.q === 0; });
  const starList = () => ALL.filter((w) => D.star[w.i]);
  function streak() { let t = dayNo(); if (!D.days[t]) t--; let n = 0; while (D.days[t]) { n++; t--; } return n; }
  const dotClass = (w) => { const c = D.cards[w.i]; if (!c) return ''; if (c.q === 0) return 'bad'; return c.s >= 3 ? 'good' : 'mid'; };
  const learnedN = () => Object.keys(D.cards).filter((k) => byId.has(+k)).length;

  /* ================= 学习计划：按设置的顺序一级一级学，每级里按常用程度排好，每天一组（每组里按词的类型排） ================= */
  let planCache = null;
  const perDay = () => Math.max(5, Math.min(200, D.set.newPerDay || 30));
  const planOrder = () => ORDERS[D.set.order] || ORDERS.down;
  function plan() {
    const n = perDay(), ord = D.set.order;
    if (planCache && planCache.n === n && planCache.ord === ord) return planCache.days;
    const days = [], idx = new Map();
    for (const lv of planOrder().lv) {
      const ws = BYLV[lv] || [];
      for (let i = 0; i < ws.length; i += n) {
        const d = ws.slice(i, i + n).sort((a, b) => TYPE_ORDER.indexOf(a.t) - TYPE_ORDER.indexOf(b.t) || a.o - b.o);
        d.lv = lv; days.push(d); d.forEach((w) => idx.set(w.i, days.length));
      }
    }
    planCache = { n, ord, days, idx };
    return days;
  }
  // 这个词在学习计划的第几天（不在计划里是 0）
  const dayOf = (w) => { plan(); return planCache.idx.get(w.i) || 0; };
  const planWords = () => plan().reduce((a, d) => a + d.length, 0);
  const planLeft = () => plan().reduce((a, d) => a + d.filter((w) => !D.cards[w.i]).length, 0);
  // 「N3 · 第 12 天 · 动词」
  const srcText = (w) => { const d = dayOf(w); return `N${w.l}${d ? ` · 第 ${d} 天` : ''} · ${TYPES[w.t] || ''}`; };
  function newList(extra) {
    const left = extra || Math.max(0, perDay() - todayRec().n), out = [];
    if (!left) return out;
    for (const day of plan()) for (const w of day) if (!D.cards[w.i]) { out.push(w); if (out.length >= left) return out; }
    return out;
  }
  function dayProgress(k) {
    const ws = plan()[k - 1] || []; let seen = 0, good = 0;
    ws.forEach((w) => { const c = D.cards[w.i]; if (c) { seen++; if (c.s >= 3) good++; } });
    return { tot: ws.length, seen, good };
  }
  // 现在学到第几天（第一个还有没学过的词的那一天）
  function curDay() { const days = plan(); for (let k = 0; k < days.length; k++) if (days[k].some((w) => !D.cards[w.i])) return k + 1; return days.length; }

  /* ================= 日语朗读 ================= */
  const synth = W.speechSynthesis; let voices = []; const keep = []; let ttsTok = 0;
  const langOf = (v) => (v.lang || '').toLowerCase().replace('_', '-');
  const jaVoices = () => voices.filter((v) => langOf(v).startsWith('ja'));
  const vrank = (v) => (/natural|neural|online/i.test(v.name) ? 3 : /google/i.test(v.name) ? 2 : 1);
  function pickVoice(lang) {
    const vs = voices.filter((v) => langOf(v).startsWith(lang)).sort((a, b) => vrank(b) - vrank(a));
    if (!vs.length) return null;
    if (lang === 'ja' && D.set.voice) { const pref = vs.find((v) => v.voiceURI === D.set.voice); if (pref) return pref; }
    return vs[0];
  }
  function speakOne(text, lang, rate) {
    return new Promise((res) => {
      if (!synth || !text) { res(); return; }
      const u = new SpeechSynthesisUtterance(text), v = pickVoice(lang);
      if (v) u.voice = v;
      u.lang = lang === 'ja' ? 'ja-JP' : 'zh-CN';
      u.rate = rate || (lang === 'ja' ? D.set.rate : 1.05);
      let done = false;
      const fin = () => { if (done) return; done = true; clearTimeout(t); const k = keep.indexOf(u); if (k >= 0) keep.splice(k, 1); res(); };
      u.onend = fin; u.onerror = fin;
      const t = setTimeout(fin, 3000 + text.length * 380 / u.rate);
      keep.push(u); synth.speak(u);
    });
  }
  async function speak(text, lang, rate) {
    lang = lang || 'ja';
    const t = String(text || '').replace(/[【】]/g, '');
    const parts = t.length > 100 ? (t.match(/[^。？！]+[。？！」]*/g) || [t]) : [t];
    const tok = ttsTok;
    for (const p of parts) { if (tok !== ttsTok) return; await speakOne(p.trim(), lang, rate); }
  }
  function stopSpeak() { ttsTok++; if (synth) synth.cancel(); }
  function say(text) { stopSpeak(); return speak(text, 'ja'); }
  const voiceListeners = [];
  function loadVoices() { voices = synth ? synth.getVoices() : []; voiceListeners.forEach((f) => { try { f(); } catch (e) { /* 页面已关闭 */ } }); }
  if (synth) { loadVoices(); synth.onvoiceschanged = loadVoices; }

  /* ================= 路由与事件 ================= */
  const routes = []; let leaveFn = null;
  const NAVMAP = { day: 'plan', drill: 'plan', w: 'words', search: 'words', about: 'settings' };
  function route(re, fn) { routes.push([re, fn]); }
  function render() {
    const raw = location.hash.replace(/^#/, '') || '/';
    let path = raw; try { path = decodeURIComponent(raw); } catch (e) { /* 保持原样 */ }
    if (path[0] !== '/') path = '/' + path;
    if (leaveFn) { try { leaveFn(); } catch (e) { console.error(e); } leaveFn = null; }
    stopSpeak();
    for (const [re, fn] of routes) {
      const m = path.match(re);
      if (!m) continue;
      let out;
      try { out = fn.apply(null, m.slice(1)); } catch (e) { console.error(e); out = `<div class="card"><h2>页面出错了</h2><p>${esc(e.message)}</p><p><a href="#/">回到首页</a></p></div>`; }
      mount(out); return;
    }
    mount('<div class="card"><h2>找不到这个页面</h2><p><a href="#/">回到首页</a></p></div>');
  }
  function mount(out) {
    const app = $('#app'), o = typeof out === 'string' ? { html: out } : out || {};
    app.innerHTML = o.html || '';
    document.title = (o.title ? o.title + ' · ' : '') + 'JLPT N2 单词';
    leaveFn = o.leave || null;
    const seg = (location.hash.replace(/^#\/?/, '').split('/')[0]) || '';
    const nav = '/' + (NAVMAP[seg] != null ? NAVMAP[seg] : seg);
    $$('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.nav === nav));
    if (!o.keepScroll) W.scrollTo(0, 0);
    if (o.init) { try { o.init(app); } catch (e) { console.error(e); } }
    badge();
  }
  W.addEventListener('hashchange', render);
  const ACT = {};
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const f = ACT[el.dataset.act];
    if (f) { e.preventDefault(); f(el, e); }
  });
  let toastT = 0;
  function toast(msg, ms) { const t = $('#toast'); if (!t) return; t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms || 2800); }
  function badge() { const b = $('#dueBadge'); if (b) { const n = dueList().length; b.textContent = n ? String(n) : ''; } }

  /* ================= 小组件 ================= */
  const IC = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>',
    star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 17.3l6.2 3.7-1.6-7 5.4-4.7-7.1-.6L12 2 9.1 8.7 2 9.3l5.4 4.7-1.6 7z"/></svg>'
  };
  const sayBtn = (t, lbl) => `<button class="ib" data-act="say" data-t="${esc(t)}" title="${lbl || '朗读'}" aria-label="${lbl || '朗读'}">${IC.play}</button>`;
  const starBtn = (w) => `<button class="ib st${D.star[w.i] ? ' on' : ''}" data-act="star" data-id="${w.i}" title="收藏" aria-label="收藏" aria-pressed="${!!D.star[w.i]}">${IC.star}</button>`;
  const srcLink = (sid) => (sid ? `<a class="src" href="https://tatoeba.org/zh-cn/sentences/show/${sid}" target="_blank" rel="noopener" title="例句来自 Tatoeba（CC BY 2.0 FR）">Tatoeba #${sid}</a>` : '<span class="src">本站原创</span>');
  // 例句行：朗读 + 注音句子 + 中文 + 出处
  const exHTML = (x) => `<div class="exi">${sayBtn(sayJ(x[0]), '朗读例句')}<div class="t">${jp(x[0])}<span class="zh">${esc(x[1])} ${srcLink(x[2])}</span></div></div>`;
  ACT.say = (el) => { say(el.dataset.t); };
  ACT.stopTTS = () => { stopSpeak(); };
  ACT.skip = () => { const m = $('#app'); if (m) m.focus(); };
  ACT.star = (el) => {
    const id = +el.dataset.id;
    if (D.star[id]) delete D.star[id]; else D.star[id] = 1;
    $$(`.ib.st[data-id="${id}"]`).forEach((b) => { b.classList.toggle('on', !!D.star[id]); b.setAttribute('aria-pressed', String(!!D.star[id])); });
    save();
  };

  /* ================= 题目组件（四选一） ================= */
  const QZ = {}; let qzSeq = 0;
  const NUM = '①②③④⑤';
  function quiz(list, opt) {
    opt = opt || {};
    const id = 'q' + (++qzSeq);
    QZ[id] = { list, opt, done: 0, ok: 0 };
    const html = list.map((q, i) => `<div class="qi" data-qz="${id}" data-i="${i}">
        <div class="qh"><span class="qn">${(opt.start || 0) + i + 1}</span><div class="qq">${q.qz ? `<div class="qz">${esc(q.qz)}</div>` : ''}${q.qh}${q.src && opt.showSrc ? `<div class="qsrc">${esc(q.src)}</div>` : ''}</div>${q.say ? sayBtn(q.say, '再听一遍') : ''}</div>
        <div class="opts">${q.o.map((o, j) => `<button class="opt" data-act="ans" data-j="${j}"><span class="on">${NUM[j]}</span><span>${o}</span></button>`).join('')}</div>
        <div class="qe" hidden></div></div>`).join('');
    return `<div class="quiz">${opt.noScore ? '' : `<div class="qscore" data-score="${id}">共 ${list.length} 题</div>`}${html}</div>`;
  }
  ACT.ans = (el) => {
    const qi = el.closest('.qi');
    if (!qi || qi.classList.contains('done')) return;
    const Q = QZ[qi.dataset.qz], q = Q.list[+qi.dataset.i], j = +el.dataset.j, ok = j === q.a;
    qi.classList.add('done');
    $$('.opt', qi).forEach((b, k) => { b.disabled = true; if (k === q.a) b.classList.add('right'); else if (k === j) b.classList.add('wrong'); });
    const e = $('.qe', qi); e.hidden = false;
    e.innerHTML = `<b class="${ok ? 'ok' : 'ng'}">${ok ? '✓ 答对了' : '✗ 正确答案是 ' + NUM[q.a]}</b> ${q.e || ''}`;
    Q.done++; if (ok) Q.ok++;
    if (q.id) { const r = D.qs[q.id] || (D.qs[q.id] = { c: 0, w: 0 }); if (ok) r.c++; else r.w++; r.last = ok ? 1 : 0; r.t = Date.now(); save(); }
    const sc = $(`[data-score="${qi.dataset.qz}"]`);
    if (sc) sc.textContent = `已答 ${Q.done}/${Q.list.length} · 答对 ${Q.ok}` + (Q.done === Q.list.length ? ` · 正确率 ${Math.round(Q.ok * 100 / Q.list.length)}%` : '');
    if (Q.opt.onAnswer) Q.opt.onAnswer(q, ok, Q);
  };

  /* ================= 备份 ================= */
  function exportData() {
    saveNow();
    const blob = new Blob([JSON.stringify(D)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `jlpt-n2-backup-${dayStr(dayNo())}.json`;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function importData(obj) {
    if (obj && obj.v === 1 && obj.cards && obj.set) { replaceData(obj); return '已恢复备份'; }
    throw new Error('看不懂这个文件：请选择本站「导出备份」得到的 JSON 文件');
  }

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { /* 离线缓存不可用时照常使用 */ });
  applyFuri();

  W.YK = {
    $, $$, esc, nl2br, sleep, shuffle, pick, ALL, byId, KJ, META, hira, kata, normKana, hasKanji, toKana,
    RB, plainJ, kanaJ, rubyH, jp, sayJ, furi, wordH, TYPES, TYPE_ORDER, LVS, BYLV, ORDERS, shortZh,
    D, save, saveNow, fresh, replaceData, applyFuri, dayNo, dayStr, IV, commit, todayRec, dueList, newList, hardList, starList, streak, dotClass, learnedN,
    plan, perDay, planOrder, planWords, planLeft, dayOf, srcText, dayProgress, curDay, resetPlan: () => { planCache = null; },
    speak, say, stopSpeak, jaVoices, pickVoice, loadVoices, voiceListeners,
    route, render, ACT, toast, badge, IC, sayBtn, starBtn, srcLink, exHTML, quiz, QZ, exportData, importData
  };
})();
