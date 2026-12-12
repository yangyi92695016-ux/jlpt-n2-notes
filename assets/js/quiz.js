/* 测验（读音、写法、语境填空、词义、听力）、文字词汇模拟、错题本、汉字、考试信息 */
(function () {
  'use strict';
  const Y = window.YK;
  const { $, $$, esc, D, save, ALL, byId } = Y;
  const ja = (s) => `<span class="ja" lang="ja">${esc(s)}</span>`;
  const tabsHTML = (base, cur, list) => `<div class="tabs">${list.map(([k, t]) => `<a class="${k === cur ? 'on' : ''}" href="#${base}/${k}">${t}</a>`).join('')}</div>`;

  /* ================= 出题 ================= */
  // w.q = [第几句例句, 词典形的词尾, 句中的词尾, 句中写法和词条一致]
  const exOf = (w) => (w.q ? w.x[w.q[0]] : null);
  const surf = (w) => { const x = exOf(w); const m = x && /【(.*?)】/.exec(x[0]); return m ? Y.plainJ(m[1]) : ''; };
  const inflect = (form, b, s) => (b ? (form.endsWith(b) ? form.slice(0, form.length - b.length) + s : null) : form + s);
  const surfKana = (w) => inflect(w.r, w.q[1], w.q[2]);
  const afterOf = (w) => { const x = exOf(w); return x ? Y.plainJ(x[0].split('】')[1] || '') : ''; };
  const tokens = (z) => String(z).split(/[；;，,、（）()「」]/).map((t) => t.trim()).filter(Boolean);
  const clash = (a, b) => { const ta = new Set(tokens(a.z)); return tokens(b.z).some((t) => ta.has(t)); };
  const BYT = {}, BYC = {};
  ALL.forEach((w) => { (BYT[w.t] || (BYT[w.t] = [])).push(w); (BYC[w.c] || (BYC[w.c] = [])).push(w); });
  const NOQ = new Set(['小便']); // 不拿来当干扰项
  function pickOthers(w, pool, n, ok) {
    const out = [];
    for (const x of Y.shuffle(pool)) {
      if (out.length >= n) break;
      if (x === w || x.k === w.k || NOQ.has(x.k) || clash(w, x) || (ok && !ok(x, out))) continue;
      out.push(x);
    }
    return out;
  }
  const exLine = (x) => (x ? `<div class="qex">${Y.jp(x[0])}<span class="zh">${esc(x[1])}</span></div>` : '');
  const ansLine = (w) => `<span class="ja" lang="ja">${Y.furi(w.k, w.r)}</span> <span class="muted small">${esc(w.p)}</span> ${esc(w.z)} ${Y.sayBtn(w.r)} <a class="small" href="#/w/${w.i}">详情</a>`;
  const others4 = (list) => `<div class="small muted">其他选项：${list.map((d) => `${esc(d.k)}${d.k !== d.r ? '（' + esc(d.r) + '）' : ''} ${esc(Y.shortZh(d))}`).join('；')}</div>`;
  function mk(id, qz, qh, ans, opts, e, extra) {
    const o = Y.shuffle([ans].concat(opts));
    return Object.assign({ id, qz, qh, o, a: o.indexOf(ans), e }, extra || {});
  }
  function lev(a, b) { const m = a.length, n = b.length; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; }

  const G = {};
  // 汉字读音（漢字読み）：看汉字选读音
  G.R = (w) => {
    if (!w.rd) return null;
    const ds = Y.shuffle(w.rd).slice(0, 3);
    if (w.q && w.q[3]) {
      const ans = surfKana(w), opts = ds.map((d) => inflect(d, w.q[1], w.q[2]));
      if (ans && opts.every(Boolean) && new Set(opts.concat(ans)).size === 4) {
        const x = exOf(w);
        return mk('R:' + w.i, '画线的词怎么读？', `<div class="qs">${Y.jp(x[0], (inner) => `<u>${esc(Y.plainJ(inner))}</u>`)}</div>`, ja(ans), opts.map(ja), ansLine(w) + exLine(x));
      }
    }
    return mk('R:' + w.i, '这个词怎么读？', `<div class="qw">${ja(w.k)}</div>`, ja(w.r), ds.map(ja), ansLine(w) + exLine(w.x[0]));
  };
  // 汉字写法（表記）：看假名选汉字
  G.H = (w) => {
    if (!w.hy) return null;
    const ds = Y.shuffle(w.hy).slice(0, 3);
    if (w.q && w.q[3]) {
      const ans = surf(w), opts = ds.map((d) => inflect(d, w.q[1], w.q[2])), kana = surfKana(w);
      if (ans && kana && opts.every(Boolean) && new Set(opts.concat(ans)).size === 4) {
        const x = exOf(w);
        return mk('H:' + w.i, '画线的词用汉字怎么写？', `<div class="qs">${Y.jp(x[0], () => `<u>${esc(kana)}</u>`)}</div>`, ja(ans), opts.map(ja), ansLine(w) + exLine(x));
      }
    }
    return mk('H:' + w.i, '这个词用汉字怎么写？', `<div class="qw">${ja(w.r)}</div><div class="qz">${esc(Y.shortZh(w))}</div>`, ja(w.k), ds.map(ja), ansLine(w) + exLine(w.x[0]));
  };
  // 语境填空（文脈規定）：选出放进（　）里最合适的词；干扰项和答案同词类、变成同样的形式
  G.C = (w) => {
    if (!w.q) return null;
    const x = exOf(w), b = w.q[1], s = w.q[2], ans = inflect(w.k, b, s) || surf(w);
    if (!ans) return null;
    const suru = w.c === 'n' && (/^[さしすせ]/.test(s) || (!s && /^[さしすせ]/.test(afterOf(w))));
    const base = /^v|^ai/.test(w.c) ? (BYC[w.c] || []).filter((d) => !b || d.k.endsWith(b))
      : w.c === 'n' ? (BYC.n || []).filter((d) => (!suru || d.v) && (d.t === 'G') === (w.t === 'G'))
        : (BYC[w.c] || []);
    let pool = base.filter((d) => d.t === w.t); if (pool.length < 8) pool = base;
    const others = pickOthers(w, pool, 3, (d, got) => { const f = inflect(d.k, b, s); return f && f !== ans && !got.some((g) => inflect(g.k, b, s) === f); });
    if (others.length < 3) return null;
    return mk('C:' + w.i, '（　　）里放哪个词最合适？', `<div class="qs">${Y.jp(x[0], () => '<span class="blank">（　　　）</span>')}</div>`,
      ja(ans), others.map((d) => ja(inflect(d.k, b, s))), ansLine(w) + exLine(x) + others4(others));
  };
  // 词义：看日语选中文
  const zhPool = (w) => (BYT[w.t].length > 12 ? BYT[w.t] : ALL);
  G.J = (w) => {
    const z = Y.shortZh(w);
    const others = pickOthers(w, zhPool(w), 3, (d, got) => Y.shortZh(d) !== z && !got.some((g) => Y.shortZh(g) === Y.shortZh(d)));
    if (others.length < 3) return null;
    return mk('J:' + w.i, '这个词是什么意思？', `<div class="qw">${Y.wordH(w, true)}</div>`, esc(z), others.map((d) => esc(Y.shortZh(d))), ansLine(w) + exLine(w.x[0]) + others4(others), { say: w.r });
  };
  // 词义：看中文选日语
  G.Z = (w) => {
    const others = pickOthers(w, zhPool(w), 3, (d, got) => !got.some((g) => g.k === d.k));
    if (others.length < 3) return null;
    return mk('Z:' + w.i, '哪个词是这个意思？', `<div class="qw zh">${esc(w.z)}</div>`, ja(w.k), others.map((d) => ja(d.k)), ansLine(w) + others4(others));
  };
  // 听力：听读音选意思，干扰项是读音相近的词
  G.L = (w) => {
    const R = Y.hira(w.r), z = Y.shortZh(w);
    const near = ALL.filter((d) => d !== w && Math.abs(d.r.length - R.length) <= 1).map((d) => [d, lev(R, Y.hira(d.r)) + Math.random() * 0.5]).sort((a, c) => a[1] - c[1]).slice(0, 14).map((v) => v[0]);
    const others = pickOthers(w, near, 3, (d, got) => Y.hira(d.r) !== R && Y.shortZh(d) !== z && !got.some((g) => Y.shortZh(g) === Y.shortZh(d)));
    if (others.length < 3) return null;
    return mk('L:' + w.i, '听读音，选出意思', `<div class="qw"><button class="btn pri" data-act="say" data-t="${esc(w.r)}">${Y.IC.play} 播放</button></div>`, esc(z), others.map((d) => esc(Y.shortZh(d))),
      ansLine(w) + `<div class="small muted">读音相近的词：${others.map((d) => `${esc(d.k)}（${esc(d.r)}）${esc(Y.shortZh(d))}`).join('；')}</div>`);
  };
  const KINDS = [['R', '汉字读音'], ['H', '汉字写法'], ['C', '语境填空'], ['J', '看日语选意思'], ['Z', '看中文选日语'], ['L', '听读音选意思']];
  const KN = Object.fromEntries(KINDS);
  function makeSet(words, kinds, n) {
    const out = [];
    for (const w of Y.shuffle(words)) {
      if (out.length >= n) break;
      for (const k of Y.shuffle(kinds)) { const q = G[k](w); if (q) { q.src = KN[k]; out.push(q); break; } }
    }
    return out;
  }
  function qById(id) { const [k, i] = id.split(':'); const w = byId.get(+i); const q = w && G[k] ? G[k](w) : null; if (q) q.src = KN[k]; return q; }
  Y.G = G; Y.makeSet = makeSet; Y.qById = qById; Y.KINDS = KINDS;
  Y.ACT.reload = () => Y.render();

  /* ================= 测验页 ================= */
  const QS = { scope: 'auto', kind: 'mix', day: 0, mock: 'all' };
  function scopeWords() {
    const learned = ALL.filter((w) => D.cards[w.i]);
    switch (QS.scope) {
      case 'learned': return learned;
      case 'day': return Y.plan()[(QS.day || Y.curDay()) - 1] || [];
      case 'hard': return Y.hardList();
      case 'star': return Y.starList();
      case 'all': return ALL;
      case 'l2': case 'l3': case 'l4': case 'l5': return Y.BYLV[+QS.scope[1]] || [];
      default: return learned.length >= 20 ? learned : Y.plan()[Y.curDay() - 1] || ALL;
    }
  }
  Y.route(/^\/quiz(?:\/(\w+)(?:\/(\d+))?)?$/, (tab, arg) => {
    if (tab === 'day') { QS.scope = 'day'; QS.day = +arg || Y.curDay(); tab = 'practice'; history.replaceState(null, '', '#/quiz/practice'); }
    tab = tab || 'practice';
    let body = '';
    const learnedN = Y.learnedN();
    if (tab === 'practice') {
      const ws = scopeWords();
      const kinds = QS.kind === 'mix' ? KINDS.map((k) => k[0]) : [QS.kind];
      const list = makeSet(ws, kinds, 10);
      const opt = (v, t, cur) => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}>${t}</option>`;
      const nd = Y.plan().length;
      body = `<div class="card tight"><div class="row">
          <label class="ck">范围 <select id="qScope">${opt('auto', `自动（${learnedN >= 20 ? '学过的词' : '今天这一天'}）`, QS.scope)}${opt('learned', `学过的词（${learnedN}）`, QS.scope)}${opt('day', '某一天的词', QS.scope)}${opt('hard', '错词', QS.scope)}${opt('star', '收藏', QS.scope)}${Y.LVS.map((l) => opt('l' + l, `N${l} 的词`, QS.scope)).join('')}${opt('all', '全部 N5～N2 词', QS.scope)}</select></label>
          <label class="ck" id="dayPick"${QS.scope === 'day' ? '' : ' hidden'}>第 <select id="qDay">${Array.from({ length: nd }, (_, k) => opt(k + 1, k + 1, QS.day || Y.curDay())).join('')}</select> 天</label>
          <label class="ck">题型 <select id="qKind">${opt('mix', '混合', QS.kind)}${KINDS.map(([k, t]) => opt(k, t, QS.kind)).join('')}</select></label>
          <span class="grow"></span><button class="btn sm" data-act="reload">换一组</button></div></div>
        ${list.length ? `<div class="card">${Y.quiz(list, { showSrc: QS.kind === 'mix' })}</div>` : `<div class="card empty">${ws.length ? '这些词出不了这种题，换个题型试试。' : '这个范围里还没有词。先去 <a href="#/plan">每日单词</a> 背几天吧。'}</div>`}
        <p class="small muted">每组 10 题，从选定范围里随机抽词出题。做错的题会进 <a href="#/quiz/wrong">错题本</a>。题目是按词表自动生成的练习题，不是真题。</p>`;
    } else if (tab === 'mock') {
      const pool = QS.mock === 'learned' && learnedN >= 60 ? ALL.filter((w) => D.cards[w.i]) : Y.BYLV[2];
      const secs = [['R', '漢字読み · 汉字读音', 5], ['H', '表記 · 汉字写法', 5], ['C', '文脈規定 · 语境填空', 7], ['J', '词义', 5]];
      const T = { n: 0, done: 0, ok: 0, per: {} };
      let start = 0;
      const parts = secs.map(([k, t, n]) => {
        const list = makeSet(pool, [k], n); T.n += list.length; T.per[k] = { n: list.length, ok: 0 };
        const h = list.length ? `<div class="card"><h2>${t}</h2>${Y.quiz(list, { noScore: true, start, onAnswer: (q, ok) => onMock(T, k, ok) })}</div>` : '';
        start += list.length; return h;
      }).join('');
      body = `<div class="row" style="margin-bottom:10px"><div class="seg"><a class="btn sm ${QS.mock !== 'learned' ? 'pri' : 'ghost'}" href="#/quiz/mock" data-act="mockScope" data-v="all">N2 的词</a><a class="btn sm ${QS.mock === 'learned' ? 'pri' : 'ghost'}" href="#/quiz/mock" data-act="mockScope" data-v="learned">只考学过的词</a></div><span class="grow"></span><button class="btn sm" data-act="reload">换一套</button></div>
        ${QS.mock === 'learned' && learnedN < 60 ? '<p class="small muted">学过的词还不到 60 个，先从 N2 的词里出题。</p>' : ''}
        <p class="small muted">按 N2「文字・語彙」的几种题型出 ${T.n} 题（题数和真题不同）。做完会显示各部分的正确率，错题进错题本。</p>
        <div class="qscore" id="mockScore">已答 0/${T.n}</div>${parts}<div id="mockRes"></div>`;
    } else if (tab === 'wrong') {
      const ids = Object.entries(D.qs).filter(([, r]) => r.last === 0).sort((a, b) => b[1].t - a[1].t).map(([k]) => k);
      const list = ids.slice(0, 50).map(qById).filter(Boolean);
      body = list.length ? `<p class="small muted">最近一次做错的 ${ids.length} 题${ids.length > 50 ? '（显示最近 50 题）' : ''}，选项会重新随机。重新做对的题，下次打开错题本时会自动移出。</p><div class="card">${Y.quiz(list, { showSrc: true })}</div>`
        : '<div class="empty card">错题本是空的。做 <a href="#/quiz/practice">题型练习</a> 或 <a href="#/quiz/mock">模拟</a> 时做错的题会出现在这里。</div>';
    }
    const html = `<div class="ph"><h1>测验</h1><p class="sub">汉字读音 · 汉字写法 · 语境填空 · 词义 · 听力，都用 N5～N2 词表自动出题。</p></div>
      ${tabsHTML('/quiz', tab, [['practice', '题型练习'], ['mock', '文字词汇模拟'], ['wrong', '错题本']])}${body}`;
    return {
      html, title: '测验',
      init() {
        const sc = $('#qScope'); if (!sc) return;
        sc.addEventListener('change', () => { QS.scope = sc.value; if (QS.scope === 'day' && !QS.day) QS.day = Y.curDay(); Y.render(); });
        $('#qDay').addEventListener('change', (e) => { QS.day = +e.target.value; Y.render(); });
        $('#qKind').addEventListener('change', (e) => { QS.kind = e.target.value; Y.render(); });
      }
    };
  });
  Y.ACT.mockScope = (el) => { QS.mock = el.dataset.v; Y.render(); };
  const SECN = { R: '汉字读音', H: '汉字写法', C: '语境填空', J: '词义' };
  function onMock(T, k, ok) {
    T.done++; if (ok) { T.ok++; T.per[k].ok++; }
    const sc = $('#mockScore'); if (sc) sc.textContent = `已答 ${T.done}/${T.n} · 答对 ${T.ok}`;
    if (T.done < T.n) return;
    const r = $('#mockRes'), pct = Math.round(T.ok * 100 / T.n);
    const weak = Object.entries(T.per).filter(([, v]) => v.n && v.ok / v.n < 0.6).map(([kk]) => SECN[kk]);
    r.innerHTML = `<div class="card hero"><h2>完成：答对 ${T.ok} / ${T.n}（${pct}%）</h2>
      <p>${Object.entries(T.per).filter(([, v]) => v.n).map(([kk, v]) => `${SECN[kk]} ${v.ok}/${v.n}`).join(' · ')}</p>
      <p>${pct >= 80 ? '很稳，继续保持每天背词、复习。' : pct >= 60 ? '基本过关，去错题本把错的弄懂。' : '词汇量还不够，先按「每日单词」把词背下来，再来做模拟。'}${weak.length ? ' 比较弱的是：' + weak.join('、') + '。' : ''}</p>
      <div class="row"><a class="btn" href="#/quiz/wrong" style="color:var(--acc-d)">看错题本</a><button class="btn" data-act="reload" style="color:var(--acc-d)">再来一套</button></div></div>`;
    r.scrollIntoView({ behavior: 'smooth' });
  }

  /* ================= 汉字 ================= */
  const KW = new Map(); // 字 → 用到它的词（简单的词在前：N5 → N2）
  ALL.forEach((w) => { new Set([...(w.k + (w.j || ''))].filter((c) => Y.KJ[c])).forEach((c) => { if (!KW.has(c)) KW.set(c, []); KW.get(c).push(w); }); });
  KW.forEach((ws) => ws.sort((a, b) => b.l - a.l || a.o - b.o));
  const kunH = (x) => esc(x).replace(/\.(.+)$/, '<span class="okuri">$1</span>');
  // 训读去重（刺：さ.し 和 さし 只显示一个）
  const kunList = (k, n) => { const seen = new Set(); return k.kun.filter((x) => { const p = x.replace(/[.-]/g, ''); if (seen.has(p)) return false; seen.add(p); return true; }).slice(0, n || 6).map(kunH).join('、'); };
  Y.kunList = kunList;
  const KF = { tab: 'n2', q: '', n: 200 };
  function kanjiRows(list) {
    return list.map(([c, k]) => {
      const ws = KW.get(c) || [];
      return `<div class="kj"><a class="kc ja" lang="ja" href="#/search/${encodeURIComponent(c)}" title="搜索含「${esc(c)}」的词">${esc(c)}</a><div class="kd">
        <div class="kr">${k.on.length ? `<span class="lb">音</span><span class="ja" lang="ja">${k.on.map((x) => esc(Y.kata(x))).join('、')}</span>` : ''}
        ${k.kun.length ? `<span class="lb">训</span><span class="ja" lang="ja">${kunList(k)}</span>` : ''}
        <span class="muted small">${k.s} 画${k.n ? ' · N' + k.n : ''}</span></div>
        ${ws.length ? `<div class="kw">${ws.slice(0, 10).map((w) => `<a href="#/w/${w.i}" class="ja" lang="ja">${esc(w.j && w.j.includes(c) ? w.j : w.k)}<small>${esc(w.r)}</small></a>`).join('')}${ws.length > 10 ? `<span class="muted small">等 ${ws.length} 个</span>` : ''}</div>` : ''}
      </div></div>`;
    }).join('');
  }
  function kanjiList() {
    const q = KF.q.trim(), qk = /[a-z]/i.test(q) ? Y.toKana(q, true) : Y.hira(q);
    let list = Object.entries(Y.KJ).filter(([c, k]) => (KF.tab === 'all' ? KW.has(c) : k.n === +KF.tab[1]));
    if (q) list = list.filter(([c, k]) => c === q || q.includes(c) || k.on.some((x) => x.replace(/[.-]/g, '') === qk) || k.kun.some((x) => Y.hira(x).replace(/[.-]/g, '').startsWith(qk)));
    return list.sort((a, b) => (KW.get(b[0]) || []).length - (KW.get(a[0]) || []).length || a[1].s - b[1].s);
  }
  Y.route(/^\/kanji(?:\/(\w+))?$/, (tab) => {
    KF.tab = /^(n[2-5]|all)$/.test(tab || '') ? tab : 'n2'; KF.n = 200;
    const nLv = {}; Object.values(Y.KJ).forEach((k) => { if (k.n >= 2 && k.n <= 5) nLv[k.n] = (nLv[k.n] || 0) + 1; });
    const nAll = Object.values(nLv).reduce((a, b) => a + b, 0);
    const html = `<div class="ph"><h1>汉字</h1><p class="sub">N5～N2 的汉字共 ${nAll} 个（${[5, 4, 3, 2].map((l) => `N${l} ${nLv[l] || 0}`).join('、')}）。日语汉字的难点不在意思而在读音：音读（片假名）、训读（平假名，灰色部分是送假名），每个字下面是词表里用到它的词（简单的在前）。</p></div>
      ${tabsHTML('/kanji', KF.tab, [['n2', `N2 汉字 ${nLv[2] || 0}`], ['n3', `N3 ${nLv[3] || 0}`], ['n4', `N4 ${nLv[4] || 0}`], ['n5', `N5 ${nLv[5] || 0}`], ['all', `词表用到的全部汉字 ${KW.size}`]])}
      <div class="card tight"><div class="row"><input type="search" id="kq" class="grow" placeholder="筛选：汉字或读音，例如 率、そつ、sotsu" aria-label="筛选汉字" value="${esc(KF.q)}"><span id="kcount" class="small muted"></span></div></div>
      <div class="card"><div id="kbox" class="kgrid"></div><div id="kmore"></div></div>
      <p class="small muted">汉字读音来自 KANJIDIC2（EDRDG，CC BY-SA 4.0）；级别按 Jonathan Waller 的 JLPT 汉字表。字形按日本的写法，和简体字可能不同（如「鉄」「歩」「圧」）。</p>`;
    return {
      html, title: '汉字',
      init() {
        const draw = () => {
          const list = kanjiList();
          $('#kcount').textContent = `${list.length} 个`;
          $('#kbox').innerHTML = list.length ? kanjiRows(list.slice(0, KF.n)) : '<p class="empty">没有找到</p>';
          $('#kmore').innerHTML = list.length > KF.n ? '<div class="row" style="justify-content:center;margin-top:10px"><button class="btn" data-act="kMore">再显示 200 个</button></div>' : '';
        };
        let t = 0;
        $('#kq').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { KF.q = e.target.value; KF.n = 200; draw(); }, 180); });
        Y.ACT.kMore = () => { KF.n += 200; draw(); };
        draw();
      }
    };
  });

  /* ================= 考试信息 ================= */
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  function nextExams() { // 往年在 7 月、12 月的第一个周日
    const now = new Date(), out = [];
    for (let y = now.getFullYear(); out.length < 2; y++) {
      for (const m of [6, 11]) {
        const d = new Date(y, m, 1); while (d.getDay() !== 0) d.setDate(d.getDate() + 1);
        if (d > now && out.length < 2) out.push(d);
      }
    }
    return out;
  }
  const daysLeft = () => (D.set.exam ? Math.ceil((new Date(D.set.exam + 'T09:00:00') - Date.now()) / 864e5) : null);
  // 按考试日期算每天该学几个新词：留出最后 30 天只复习
  function pace() {
    const n = daysLeft(); if (n == null || n < 0) return null;
    const left = Y.planLeft();
    const days = Math.max(1, n - 30);
    return { n, left, per: Math.ceil(left / days) };
  }
  Y.daysLeft = daysLeft; Y.pace = pace; Y.nextExams = nextExams; Y.ymd = ymd;
  Y.route(/^\/exam$/, () => {
    const ne = nextExams(), p = pace();
    const html = `<div class="ph"><h1>考试</h1><p class="sub">日本语能力测试（JLPT）N2：考什么、怎么算分、离考试还有多少天。</p></div>
      <div class="card ${p ? 'hero' : ''}">
        ${p ? `<div class="stats"><div class="stat"><b>${p.n}</b><span>天后考试</span></div><div class="stat"><b>${p.left}</b><span>个词还没学</span></div><div class="stat"><b>${p.per}</b><span>建议每天新词</span></div></div>
          <p class="small" style="margin:10px 0 0">建议留出考前 30 天只复习、做题。现在每天学 ${Y.perDay()} 个新词${Y.perDay() < p.per ? '，<b>不够</b>，可以在设置里调高' : '，按这个速度来得及'}。</p>` : '<h2>设置考试日期</h2><p class="muted">设好日期后，首页会显示倒计时，并按剩下的天数建议每天背多少个词。</p>'}
        <div class="row" style="margin-top:10px"><label class="ck">考试日期 <input type="date" id="exDate" value="${esc(D.set.exam)}"></label>
          ${ne.map((d) => `<button class="btn sm" data-act="setExam" data-d="${ymd(d)}">设为 ${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日</button>`).join('')}</div>
        <p class="small ${p ? '' : 'muted'}" style="margin:8px 0 0">JLPT 一般每年 7 月和 12 月各考一次，往年都在第一个星期日。上面按往年的规律推算，具体日期、报名时间以官方通知为准（中国大陆由教育部教育考试院承办报名）。</p>
      </div>
      <div class="card"><h2>N2 的考试科目</h2><div class="tbl-wrap"><table class="cmp"><thead><tr><th>科目</th><th>内容</th><th>时间</th><th>计分</th></tr></thead><tbody>
        <tr><td>言語知識・読解</td><td>文字・語彙（词汇）、文法（语法）、読解（阅读）</td><td>105 分钟</td><td>言語知識 0~60 分<br>読解 0~60 分</td></tr>
        <tr><td>聴解</td><td>听力</td><td>50 分钟</td><td>0~60 分</td></tr></tbody></table></div>
        <p>满分 180 分。<b>合格要同时满足</b>：总分 90 分以上，而且「言語知識」「読解」「聴解」三部分每部分都在 19 分以上（有一部分不到 19 分，总分再高也不合格）。</p>
        <p class="small muted">考试时间、题数以 JLPT 官方网站公布的为准。</p></div>
      <div class="card"><h2>「文字・語彙」考哪些题，本站怎么练</h2><ul class="tlist">
        <li><b>漢字読み（汉字读音）</b>：句子里一个汉字词，选它的读音。长音、促音、浊音是最常见的陷阱（そうぞう / そうぞ / そぞう）。→ 背单词用「打读音」；测验选「汉字读音」。</li>
        <li><b>表記（汉字写法）</b>：句子里一个平假名的词，选正确的汉字。干扰项多是同音字。→ 测验选「汉字写法」。</li>
        <li><b>語形成（构词）</b>：前缀、后缀，比如 「非～」「～化」「再～」。→ 单词本里筛选「其他」类型能看到常考的接头、接尾词。</li>
        <li><b>文脈規定（语境填空）</b>：句子里挖一个空，选最合适的词。→ 测验选「语境填空」，每个词的例句都要读。</li>
        <li><b>言い換え類義（近义替换）、用法（用法）</b>：要求理解词的细微意思和搭配。→ 多读例句、看词条的「备注」（很多写了和中文的区别）。</li>
      </ul></div>
      <div class="card"><h2>备考建议</h2><ol class="tlist">
        <li>先把词汇打牢：N2 的阅读、听力题都建立在词汇上。N2 考的词汇包括 N3 以下的词，本站收了 N5～N2 共 ${ALL.length} 个；默认先学 N2 新增的 ${(Y.BYLV[2] || []).length} 个，再学 N3～N5，已经会的词背的时候点「太简单」。</li>
        <li>每天固定时间：先清掉 <a href="#/review">到期复习</a>，再学 <a href="#/plan">今天的新词</a>，最后做 10 道 <a href="#/quiz">测验</a>。</li>
        <li>汉字读音单独练：中文母语者看汉字就懂意思，最容易丢分的是读音（尤其长音、促音、浊音）。</li>
        <li>语法、阅读、听力要配合语法书和真题练习：本站只管词汇和汉字。考前一个月每周做一套完整的真题或模拟题，掐时间。</li>
      </ol></div>`;
    return {
      html, title: '考试',
      init() { $('#exDate').addEventListener('change', (e) => { D.set.exam = e.target.value || ''; save(); Y.toast('已保存'); Y.render(); }); }
    };
  });
  Y.ACT.setExam = (el) => { D.set.exam = el.dataset.d; save(); Y.toast('已设好考试日期'); Y.render(); };
})();
