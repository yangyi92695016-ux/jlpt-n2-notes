/* 背单词（卡片 + 评分）、复习中心 */
(function () {
  'use strict';
  const Y = window.YK;
  const { $, $$, esc, D, save, IC } = Y;

  /* ---------- 队列来源 ---------- */
  function buildQueue(kind, arg) {
    switch (kind) {
      case 'day': { const k = +arg, ws = Y.plan()[k - 1]; return ws ? { name: `第 ${k} 天 · N${ws.lv}`, items: ws.slice(), day: k } : null; }
      case 'due': return { name: '到期复习', items: Y.dueList() };
      case 'new': return { name: '今日新词', items: Y.newList() };
      case 'more': return { name: '再学 10 个新词', items: Y.newList(10) };
      case 'hard': return { name: '错词集中练', items: Y.hardList() };
      case 'star': return { name: '收藏的词', items: Y.starList() };
      case 'list': return Y.tempList && Y.tempList.items.length ? { name: Y.tempList.name, items: Y.tempList.items.slice() } : null;
      case 'mix': { // 到期 + 新词，一次做完今天的任务
        const due = Y.dueList(), ids = new Set(due.map((w) => w.i));
        return { name: '今天的任务', items: due.concat(Y.newList().filter((w) => !ids.has(w.i))) };
      }
      default: return null;
    }
  }

  /* ---------- 背单词页 ---------- */
  const MODES = [['jp', '看日语想意思'], ['zh', '看中文想日语'], ['kana', '打读音'], ['au', '只听不看']];
  const MODE_TIP = {
    jp: '先自己想读音和意思，再按空格看答案，按记得的程度评分；早就会的词点「太简单」，一个月后才再出现。第一次学新词用这个。',
    zh: '只看中文，自己说出日语（读音、汉字怎么写）。复习时用，最能检验是不是真记住了。',
    kana: '看汉字，用罗马字或日文输入法打出读音（假名）。专练「汉字读音」，N2 文字词汇第一大题就考这个。只有假名的词改成看中文打出来。',
    au: '不看字，只听读音想意思。练听力：很多词看得懂却听不出来。'
  };
  let interacted = false;
  ['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, () => { interacted = true; }, { once: true, capture: true }));

  Y.route(/^\/drill\/(\w+)(?:\/(\d+))?$/, (kind, arg) => {
    const Q = buildQueue(kind, arg);
    if (!Q) return '<div class="card"><h2>没有找到这组单词</h2><p><a href="#/plan">回到每日单词</a></p></div>';
    const S = D.set;
    const st = { Q, items: Q.items, i: 0, cur: null, pending: null, shown: false, typed: null, tok: 0, tally: [0, 0, 0, 0], done: new Set(), wrong: [] };
    const posKey = kind === 'day' ? 'day:' + arg : '';
    if (posKey && D.pos[posKey] && D.pos[posKey] < st.items.length) st.i = D.pos[posKey];
    if (kind === 'day') D.last = String(arg);
    D.lastDrill = '#/drill/' + kind + (arg ? '/' + arg : ''); save();

    const modeSeg = MODES.map(([k, t]) => `<button class="${S.dir === k ? 'on' : ''}" data-mode="${k}">${t}</button>`).join('');
    const back = kind === 'day' ? `#/day/${arg}` : kind === 'list' ? '#/words' : '#/review';
    const html = `
      <div class="crumb"><a href="#/plan">每日单词</a> › ${esc(Q.name)}</div>
      <div class="row" style="margin-bottom:10px"><div class="seg" id="modeSeg">${modeSeg}</div><span class="grow"></span><a class="btn sm ghost" href="${back}">返回</a></div>
      <p class="small muted" id="modeTip">${MODE_TIP[S.dir] || ''}</p>
      <div id="noVoice" class="card warn tight small" hidden></div>
      <div class="drill">
        <div>
          <div class="card dk" id="dk">
            <div class="dk-top"><span id="dkPos"></span><span id="dkSrc"></span><span class="grow"></span><span id="dkTag"></span></div>
            <div class="dkw" id="dkW"></div>
            <div class="dkr" id="dkR"></div>
            <div class="mean" id="dkMean"></div>
            <div class="typebox" id="typeBox" hidden>
              <input id="typeIn" type="text" lang="ja" placeholder="输入读音：罗马字或假名，回车确认" autocomplete="off" autocapitalize="off" spellcheck="false">
              <button class="btn" data-act="dTypeOk">确认</button>
              <div class="typeprev ja" id="typePrev" lang="ja"></div>
            </div>
            <div class="verdict" id="dkVerdict"></div>
            <div id="dkEx"></div>
            <div class="ctl">
              <button class="btn" data-act="dPlay">${IC.play} 听读音 <kbd>P</kbd></button>
              <button class="btn" data-act="dSlow">慢速</button>
              <button class="btn pri" id="btnReveal" data-act="dReveal">看答案 <kbd>空格</kbd></button>
              <a class="btn ghost" id="dkMore" href="#/words">详情</a>
            </div>
            <div class="grade" id="dkGrade">
              <button class="g0" data-g="0">不会 <kbd>1</kbd><small>今天再练</small></button>
              <button class="g1" data-g="1">模糊 <kbd>2</kbd><small>明天复习</small></button>
              <button class="g2" data-g="2">记得 <kbd>3</kbd><small>间隔拉长</small></button>
              <button class="g3" data-g="3">太简单 <kbd>4</kbd><small>一个月后再看</small></button>
            </div>
            <div class="nav2"><button class="btn sm ghost" data-act="dPrev">← 上一个</button><button class="btn sm" data-act="dNext">下一个 →</button></div>
          </div>
          <div class="card" id="dkDone" hidden></div>
          <details class="card dset" id="dset">
            <summary>设置（语速、自动朗读、自动翻卡……）</summary>
            <div class="row"><label class="ck">语速 <input type="range" id="sRate" min="0.5" max="1.3" step="0.05" value="${S.rate}"></label><span id="sRateV" class="small muted">${S.rate}</span>
              <label class="ck">每次读 <select id="sRep"><option value="1">1 遍</option><option value="2">2 遍</option><option value="3">3 遍</option></select></label></div>
            <div class="row">
              <label class="ck"><input type="checkbox" id="sAutoPlay" ${S.autoPlay ? 'checked' : ''}> 看答案时自动朗读</label>
              <label class="ck"><input type="checkbox" id="sReadZh" ${S.readZh ? 'checked' : ''}> 读完日语再读中文</label>
              <label class="ck"><input type="checkbox" id="sAuto" ${S.auto ? 'checked' : ''}> 自动翻卡（不评分，适合通勤时听）</label>
              <label class="ck"><input type="checkbox" id="sFuri" ${S.furi ? 'checked' : ''}> 例句显示注音</label>
            </div>
            <p class="small muted">快捷键：空格 看答案 · P 听读音 · 1/2/3/4 评分 · ←/→ 上一个/下一个 · Esc 停止。日语声音在「设置」里选。</p>
          </details>
        </div>
        <div class="card tight"><div class="row small muted" style="margin-bottom:6px"><b id="qTitle"></b></div><ul class="queue" id="queue"></ul></div>
      </div>`;

    let voiceWarn = null;
    function init(app) {
      $('#sRep').value = String(S.rep);
      voiceWarn = () => {
        const nv = $('#noVoice'); if (!nv) return;
        let msg = '';
        if (!window.speechSynthesis) msg = '这个浏览器不能朗读。';
        else if (Y.jaVoices().length === 0 && speechSynthesis.getVoices().length) msg = '没有找到日语声音：建议用电脑版 Microsoft Edge 打开（自带日语自然语音），或在系统「语音」设置里添加日语。';
        nv.hidden = !msg; nv.textContent = msg;
      };
      voiceWarn(); Y.voiceListeners.push(voiceWarn);
      renderQueue();
      if (!st.items.length) { finish(true); return; }
      show(true);
      document.addEventListener('keydown', onKey);
      $('#queue').addEventListener('click', (e) => { const li = e.target.closest('li'); if (li) go(+li.dataset.k); });
      $('#dkGrade').addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b) grade(+b.dataset.g); });
      $('#modeSeg').addEventListener('click', (e) => {
        const b = e.target.closest('[data-mode]'); if (!b) return;
        S.dir = b.dataset.mode; save();
        $$('#modeSeg button').forEach((x) => x.classList.toggle('on', x === b));
        $('#modeTip').textContent = MODE_TIP[S.dir];
        show(true);
      });
      const inp = $('#typeIn');
      inp.addEventListener('input', () => { const v = inp.value.trim(); $('#typePrev').textContent = /[a-z]/i.test(v) ? Y.toKana(v) : ''; });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (st.typed) next(); else checkTyped(); } });
      const bind = (id, key) => { const el = $('#' + id); el.addEventListener('change', () => { S[key] = el.checked; save(); if (key === 'furi') Y.applyFuri(); if (key === 'auto' && S.auto) run(); }); };
      bind('sAutoPlay', 'autoPlay'); bind('sReadZh', 'readZh'); bind('sAuto', 'auto'); bind('sFuri', 'furi');
      $('#sRep').addEventListener('change', (e) => { S.rep = +e.target.value; save(); });
      $('#sRate').addEventListener('input', (e) => { S.rate = +e.target.value; $('#sRateV').textContent = S.rate; save(); });
      $('#dkDone').addEventListener('click', onDone);
      app.dataset.drill = '1';
    }
    function leave() {
      stopAll(); document.removeEventListener('keydown', onKey);
      const vi = Y.voiceListeners.indexOf(voiceWarn); if (vi >= 0) Y.voiceListeners.splice(vi, 1);
      if (posKey && !st.finished) { D.pos[posKey] = st.i; save(); }
    }

    /* ---------- 卡片 ---------- */
    const kanaOnly = (w) => !Y.hasKanji(w.k);
    function show(auto) {
      stopAll();
      st.cur = st.items[st.i]; st.pending = null; st.shown = false; st.typed = null;
      if (posKey) { D.pos[posKey] = st.i; save(); }
      $('#dkVerdict').textContent = ''; $('#dkVerdict').className = 'verdict';
      $('#typeBox').hidden = S.dir !== 'kana'; $('#typeIn').value = ''; $('#typePrev').textContent = '';
      $('#typeIn').placeholder = kanaOnly(st.cur) ? '看中文，打出这个词：罗马字或假名，回车确认' : '输入读音：罗马字或假名，回车确认';
      renderCard(); markQueue(); markGrade();
      if (S.dir === 'kana') setTimeout(() => { const inp = $('#typeIn'); if (inp) inp.focus(); }, 50);
      if (auto && (interacted || (navigator.userActivation && navigator.userActivation.hasBeenActive))) run();
    }
    function renderCard() {
      const w = st.cur; if (!w) return;
      const d = S.dir, shown = st.shown;
      $('#dkPos').textContent = `${st.i + 1} / ${st.items.length}`;
      $('#dkSrc').textContent = Y.srcText(w);
      const c = D.cards[w.i];
      $('#dkTag').innerHTML = c ? (c.q === 0 ? '<span class="tag ng">错词</span>' : '') : '<span class="tag core">新词</span>';
      $('#dkMore').href = '#/w/' + w.i;
      const big = $('#dkW'), rd = $('#dkR'), m = $('#dkMean');
      const zhPrompt = !shown && (d === 'zh' || (d === 'kana' && kanaOnly(w)));
      if (zhPrompt) big.innerHTML = `<div class="zhq"><span class="pos">${esc(w.p)}</span>${esc(w.z)}</div>`;
      else if (!shown && d === 'au') big.innerHTML = '<div class="aud" aria-label="只听不看">♪</div>';
      else big.innerHTML = `<div class="wd${[...w.k].length > 6 ? ' long' : ''}">${Y.wordH(w)}</div>`;
      if (shown) {
        const parts = [];
        if (w.k !== w.r) parts.push(`<span class="ja" lang="ja">${esc(w.r)}</span>`);
        if (w.j) parts.push(`<span class="muted">汉字写作</span> <span class="ja" lang="ja">${esc(w.j)}</span>`);
        if (w.a) parts.push(`<span class="muted">也写作</span> <span class="ja" lang="ja">${esc(w.a.join('、'))}</span>`);
        rd.innerHTML = parts.join('<span class="sep">·</span>');
        m.innerHTML = `<span class="pos">${esc(w.p)}</span>${esc(w.z)}${w.n ? `<div class="note">${esc(w.n)}</div>` : ''}`;
      } else {
        rd.innerHTML = d === 'jp' && w.k !== w.r ? '<span class="q">读音？</span>' : '';
        m.innerHTML = zhPrompt ? '' : `<span class="q">${d === 'au' ? '先听，想想是什么词、什么意思' : d === 'kana' ? '打出读音，回车确认' : '想一想读音和意思，按空格看答案'}</span>`;
      }
      $('#dkEx').innerHTML = shown && w.x && w.x.length ? `<div class="dex">${Y.exHTML(w.x[0])}</div>` : '';
      $('#btnReveal').hidden = shown;
    }
    function renderQueue() {
      $('#qTitle').textContent = `${Q.name}（${st.items.length}）`;
      $('#queue').innerHTML = st.items.map((w, k) => `<li data-k="${k}"><span class="dot ${Y.dotClass(w)}"></span><span class="k ja" lang="ja">${esc(w.k)}</span><span class="z">${esc(Y.shortZh(w))}</span></li>`).join('');
    }
    function markQueue() {
      const q = $('#queue'); if (!q) return; const lis = q.children;
      for (const li of lis) li.classList.toggle('cur', +li.dataset.k === st.i);
      const c = lis[st.i];
      if (c && q.scrollHeight > q.clientHeight) { const top = c.offsetTop - q.offsetTop; if (top < q.scrollTop || top + c.offsetHeight > q.scrollTop + q.clientHeight) q.scrollTop = Math.max(0, top - q.clientHeight / 2); }
    }
    function refreshDot(k) { const li = $('#queue') && $('#queue').children[k]; const w = st.items[k]; if (li && w) li.firstElementChild.className = 'dot ' + Y.dotClass(w); }
    function markGrade() { $$('#dkGrade [data-g]').forEach((b) => b.classList.toggle('sel', st.pending != null && +b.dataset.g === st.pending)); }

    /* ---------- 流程 ---------- */
    const playCur = (rate) => Y.speak(st.cur.r, 'ja', rate);
    async function playFull(tok) {
      for (let k = 0; k < S.rep; k++) { await playCur(); if (tok !== st.tok) return false; if (k < S.rep - 1) await Y.sleep(450); }
      if (S.readZh) { await Y.sleep(250); if (tok !== st.tok) return false; await Y.speak(Y.shortZh(st.cur), 'zh'); }
      return tok === st.tok;
    }
    async function run() {
      const tok = ++st.tok;
      await Y.sleep(150); if (tok !== st.tok) return;
      if (S.dir === 'au') { if (!(await playFull(tok))) return; }
      if (!S.auto || S.dir === 'kana') return;
      await Y.sleep(S.dir === 'au' ? 2500 : S.dir === 'zh' ? 4000 : 3000); if (tok !== st.tok) return;
      st.shown = true; renderCard();
      if (!(await playFull(tok))) return;
      await Y.sleep(1500); if (tok !== st.tok) return;
      if (st.i < st.items.length - 1) { st.i++; show(true); } else finish();
    }
    function stopAll() { st.tok++; Y.stopSpeak(); }
    function reveal(silent) {
      if (!st.cur || st.shown) return;
      st.shown = true; renderCard();
      if (!silent && S.autoPlay) { const tok = ++st.tok; Y.stopSpeak(); playFull(tok); }
    }
    function checkTyped() {
      const w = st.cur, raw = $('#typeIn').value.trim(); if (!raw || !w) return;
      const val = /[a-z]/i.test(raw) ? Y.toKana(raw, true) : raw;
      const ok = Y.normKana(val) === Y.normKana(w.r);
      st.typed = val; st.pending = ok ? 2 : 0; markGrade();
      const v = $('#dkVerdict');
      v.innerHTML = ok ? '✓ 读音正确（回车进入下一个）' : `✗ 你打的是 <span class="ja" lang="ja">${esc(val)}</span>，正确读音是 <span class="ja" lang="ja">${esc(w.r)}</span>（回车进入下一个，也可以按 1/2/3 改评分）`;
      v.className = 'verdict' + (ok ? '' : ' bad');
      reveal(false);
    }
    function commitCur() {
      const w = st.cur; if (!w || st.pending == null || st.done.has(w.i)) return;
      st.done.add(w.i); st.tally[st.pending]++;
      if (st.pending === 0) st.wrong.push(w);
      Y.commit(w.i, st.pending);
    }
    function next() { commitCur(); refreshDot(st.i); if (st.i < st.items.length - 1) { st.i++; show(true); } else finish(); }
    function prev() { commitCur(); refreshDot(st.i); if (st.i > 0) { st.i--; show(true); } }
    function go(k) { commitCur(); refreshDot(st.i); st.i = Math.max(0, Math.min(k, st.items.length - 1)); st.finished = false; $('#dk').hidden = false; $('#dkDone').hidden = true; show(true); }
    function grade(q) { if (!st.cur) return; st.pending = q; markGrade(); next(); }
    function finish(empty) {
      stopAll(); st.pending = null; markGrade(); st.finished = true;
      if (posKey) { D.pos[posKey] = 0; save(); }
      $('#dk').hidden = true; const d = $('#dkDone'); d.hidden = false;
      if (empty) {
        d.innerHTML = `<div class="done-box"><h2>${kind === 'due' ? '今天没有到期的词 🎉' : kind === 'hard' ? '错词本是空的' : kind === 'star' ? '还没有收藏的词' : kind === 'new' ? '今天的新词已经学完' : '这里没有单词'}</h2>
          <p class="muted">${kind === 'new' ? '想多学可以点「再学 10 个」。' : '去「每日单词」选一天开始吧。'}</p>
          <div class="row" style="justify-content:center">${kind === 'new' ? '<a class="btn pri" href="#/drill/more">再学 10 个</a>' : ''}<a class="btn" href="#/plan">每日单词</a></div></div>`;
        return;
      }
      const due = Y.dueList().length, nd = Q.day && Q.day < Y.plan().length ? Q.day + 1 : 0;
      const graded = st.tally[0] + st.tally[1] + st.tally[2] + st.tally[3];
      d.innerHTML = `<div class="done-box"><h2>这一组背完了</h2>
        <div class="stats">${st.tally[3] ? `<div class="stat"><b style="color:var(--acc-d)">${st.tally[3]}</b><span>太简单</span></div>` : ''}<div class="stat"><b style="color:var(--ok)">${st.tally[2]}</b><span>记得</span></div><div class="stat"><b style="color:var(--mid)">${st.tally[1]}</b><span>模糊</span></div><div class="stat"><b style="color:var(--ng)">${st.tally[0]}</b><span>不会</span></div></div>
        ${st.tally[0] ? '<p class="muted">「不会」的词已放进错词本，今天之内会再出现。</p>' : ''}
        ${graded ? '' : '<p class="muted">没有评分的词不会记进复习计划。</p>'}
        <div class="row" style="justify-content:center">
          <button class="btn" data-do="again">再来一遍</button>
          ${st.wrong.length ? `<button class="btn" data-do="wrong">只练不会的 ${st.wrong.length} 个</button>` : ''}
          ${Q.day ? `<a class="btn" href="#/quiz/day/${Q.day}">测一测这一天的词</a>` : ''}
          ${nd ? `<a class="btn pri" href="#/drill/day/${nd}">下一天：第 ${nd} 天</a>` : ''}
          ${due && kind !== 'due' ? `<a class="btn pri" href="#/drill/due">复习到期的 ${due} 个词</a>` : ''}
          ${kind === 'new' || kind === 'more' ? '<a class="btn" href="#/drill/more">再学 10 个</a>' : ''}
          <a class="btn ghost" href="#/plan">回到每日单词</a>
        </div></div>`;
    }
    function onDone(e) {
      const a = e.target.closest('[data-do]'); if (!a) return;
      if (a.dataset.do === 'again') { st.done = new Set(); st.tally = [0, 0, 0, 0]; st.wrong = []; go(0); }
      if (a.dataset.do === 'wrong') { st.items = st.wrong.slice(); st.done = new Set(); st.tally = [0, 0, 0, 0]; st.wrong = []; renderQueue(); go(0); }
    }

    /* ---------- 按钮与键盘 ---------- */
    Y.ACT.dPlay = () => { stopAll(); playCur(); };
    Y.ACT.dSlow = () => { stopAll(); playCur(Math.max(0.5, S.rate - 0.3)); };
    Y.ACT.dReveal = () => { if (S.dir === 'kana' && !st.typed && !st.shown) { st.pending = 0; markGrade(); } reveal(false); };
    Y.ACT.dNext = () => next();
    Y.ACT.dPrev = () => prev();
    Y.ACT.dTypeOk = () => { if (st.typed) next(); else checkTyped(); };
    function onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tg = e.target; if (tg && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName)) return;
      if ($('#dk').hidden) return;
      const k = e.key;
      if (k === ' ') { e.preventDefault(); if (!st.shown) Y.ACT.dReveal(); else Y.ACT.dPlay(); }
      else if (k === 'p' || k === 'P') Y.ACT.dPlay();
      else if (k === 'h' || k === 'H') Y.ACT.dReveal();
      else if (k === 'ArrowRight') next();
      else if (k === 'ArrowLeft') prev();
      else if (k === 'Escape') stopAll();
      else if (k === 'Enter' && st.typed) next();
      else if (k === '1' || k === '2' || k === '3' || k === '4') grade(+k - 1);
    }

    return { html, init, leave, title: Q.name };
  });

  /* ---------- 复习中心 ---------- */
  Y.route(/^\/review$/, () => {
    const due = Y.dueList(), nw = Y.newList().length, hard = Y.hardList().length, star = Y.starList().length, t = Y.todayRec();
    const cards = Object.entries(D.cards).filter(([id]) => Y.byId.has(+id)).map(([, c]) => c), learned = cards.length;
    const boxes = [0, 0, 0, 0, 0, 0, 0, 0]; cards.forEach((c) => { boxes[Math.min(7, c.s || 0)]++; });
    const today = Y.dayNo();
    const days = []; for (let k = 13; k >= 0; k--) { const r = D.days[today - k] || { n: 0, r: 0 }; days.push({ k, n: r.n, r: r.r }); }
    const mx = Math.max(1, ...days.map((d) => d.n + d.r));
    const fut = []; for (let k = 1; k <= 7; k++) fut.push(cards.filter((c) => c.d === today + k).length);
    const bl = ['当天', '1 天', '2 天', '4 天', '7 天', '15 天', '30 天', '60 天'];
    const last = D.lastDrill && D.lastDrill.length > 3 ? D.lastDrill : '';
    const html = `
      <div class="ph"><h1>复习</h1><p class="sub">间隔重复：快忘的时候复习一次，记得最牢、最省时间。每天先清掉到期的词，再学新词。</p></div>
      <div class="card hero">
        <div class="stats">
          <div class="stat"><b>${due.length}</b><span>今天到期</span></div>
          <div class="stat"><b>${nw}</b><span>今天还可学新词</span></div>
          <div class="stat"><b>${t.n + t.r}</b><span>今天已背</span></div>
          <div class="stat"><b>${Y.streak()}</b><span>连续学习天数</span></div>
        </div>
        <div class="row" style="margin-top:14px">
          <a class="btn lg" href="#/drill/mix" style="color:var(--acc-d)">开始今天的任务</a>
          <a class="btn" href="#/drill/due" style="color:var(--acc-d)">只复习到期 ${due.length}</a>
          <a class="btn" href="#/drill/new" style="color:var(--acc-d)">只学新词 ${nw}</a>
        </div>
        <p class="small" style="margin:10px 0 0">背的方式在背单词页顶部切换：复习时建议用「看中文想日语」或「打读音」。</p>
      </div>
      <div class="grid g4">
        <a class="card tile" href="#/drill/hard"><h3>错词集中练</h3><p>${hard} 个</p></a>
        <a class="card tile" href="#/drill/star"><h3>收藏的词</h3><p>${star} 个</p></a>
        <a class="card tile" href="#/quiz/wrong"><h3>错题本</h3><p>测验里做错的题</p></a>
        ${last ? `<a class="card tile" href="${esc(last)}"><h3>继续上次</h3><p>回到上次背的位置</p></a>` : ''}
      </div>
      <div class="grid g2" style="margin-top:14px">
        <div class="card"><h2>最近 14 天</h2>
          <div class="chart" aria-label="最近 14 天学习量">${days.map((d) => `<div title="${Y.dayStr(today - d.k)}：新词 ${d.n}，复习 ${d.r}"><i class="r" style="height:${d.r * 100 / mx}%"></i><i style="height:${d.n * 100 / mx}%"></i>${d.k === 0 ? '今' : ''}</div>`).join('')}</div>
          <p class="small muted"><span class="lg-dot"></span>新词 · <span class="lg-dot r"></span>复习</p></div>
        <div class="card"><h2>记忆强度</h2>
          ${learned ? bl.map((l, k) => `<div class="row small"><span style="width:56px" class="muted">${l}</span><div class="prog grow"><i style="width:${boxes[k] * 100 / learned}%"></i></div><span style="width:40px;text-align:right">${boxes[k]}</span></div>`).join('') : '<p class="muted">还没有背过的词。</p>'}
          <p class="small muted">已学 ${learned} 个词。复习间隔越长，说明记得越牢。</p></div>
        <div class="card"><h2>未来 7 天到期</h2>
          <div class="chart">${fut.map((n, k) => `<div title="${n} 个"><i style="height:${n * 100 / Math.max(1, ...fut)}%"></i>${k + 1}</div>`).join('')}</div>
          <p class="small muted">天数（从明天算起）</p></div>
      </div>
      <div class="card"><h2>到期的词</h2>${due.length ? Y.wordList(due.slice(0, 60)) + (due.length > 60 ? `<p class="muted small">……还有 ${due.length - 60} 个</p>` : '') : '<p class="empty">今天没有到期的词。</p>'}</div>`;
    return { html, title: '复习' };
  });
})();
