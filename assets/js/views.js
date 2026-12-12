/* 首页、每日单词、单词本、单词详情、搜索、设置、关于；最后启动路由 */
(function () {
  'use strict';
  const Y = window.YK;
  const { $, esc, D, save, ALL, byId, IC } = Y;
  const ja = (s) => `<span class="ja" lang="ja">${esc(s)}</span>`;

  /* ---------- 单词列表 ---------- */
  const tagsOf = (w) => { const c = D.cards[w.i]; return c && c.q === 0 ? '<span class="tag ng">错词</span>' : ''; };
  Y.wordList = (words, opt) => {
    opt = opt || {};
    return `<ul class="wl">${words.map((w) => `<li class="w">
        <span class="acts a1">${Y.sayBtn(w.r)}</span>
        <div class="k"><a href="#/w/${w.i}">${ja(w.k)}</a>${w.k !== w.r ? ` <small>${ja(w.r)}</small>` : ''}${w.j ? ` <small class="muted">${ja(w.j)}</small>` : ''}${opt.src ? `<div class="src2">${esc(Y.srcText(w))}</div>` : ''}</div>
        <div class="z"><span class="dot ${Y.dotClass(w)}" title="学习状态"></span> <span class="p">${esc(w.p)}</span>${esc(w.z)} ${tagsOf(w)}</div>
        <span class="acts a2">${Y.starBtn(w)}</span>
        ${opt.ex && w.x[0] ? `<div class="ex">${Y.exHTML(w.x[0])}</div>` : ''}
      </li>`).join('')}</ul>`;
  };
  // 把一组词交给背单词页
  Y.ACT.drillList = (el) => {
    const items = (Y._listCache || []).slice(0, +el.dataset.n || 50);
    Y.tempList = { name: el.dataset.name || '选中的词', items };
    location.hash = '#/drill/list';
  };

  /* ---------- 首页 ---------- */
  Y.route(/^\/$/, () => {
    const due = Y.dueList().length, nw = Y.newList().length, t = Y.todayRec(), learned = Y.learnedN();
    const mastered = Object.entries(D.cards).filter(([id, c]) => byId.has(+id) && c.s >= 3).length;
    const left = Y.daysLeft(), p = Y.pace(), cd = Y.curDay(), nd = Y.plan().length;
    const onboard = !D.set.onb && !learned;
    const ne = Y.nextExams();
    const lvOrder = [...new Set(Y.planOrder().lv.concat(Y.LVS))];
    const lvP = lvOrder.map((l) => { const ws = Y.BYLV[l] || []; const seen = ws.filter((w) => D.cards[w.i]).length; const good = ws.filter((w) => D.cards[w.i] && D.cards[w.i].s >= 3).length; return { l, tot: ws.length, seen, good, inPlan: Y.planOrder().lv.includes(l) }; });
    const html = `
      ${onboard ? `<div class="card" id="onb"><h2>欢迎！先花 10 秒设置一下</h2>
        <div class="form"><label for="oOrd">学习顺序</label><select id="oOrd">${Object.entries(Y.ORDERS).map(([k, o]) => `<option value="${k}"${k === (D.set.order || 'down') ? ' selected' : ''}>${esc(o.t)}</option>`).join('')}</select>
        <label for="oNew">每天学几个新词</label><select id="oNew"><option>15</option><option>20</option><option selected>30</option><option>45</option><option>60</option></select>
        <label for="oExam">考试日期（可不填）</label><div class="row"><input type="date" id="oExam" value="${esc(D.set.exam)}">${ne.map((d) => `<button class="btn sm" data-act="oExamSet" data-d="${Y.ymd(d)}">${d.getFullYear()} 年 ${d.getMonth() + 1} 月</button>`).join('')}</div></div>
        <p class="small muted">本站收 N5～N2 的词共 ${ALL.length} 个（${lvCounts()}）：N2 考试的词汇范围包括 N3 以下的词。推荐先学 N2 新增的词，N3～N5 的词多半已经见过，背的时候已经会的点「太简单」，一个月后才会再出现。考试日期按往年规律推算（7 月、12 月的第一个周日），以官方通知为准。以后都可以在「设置」里改。</p>
        <div class="row" style="margin-top:12px"><button class="btn pri" data-act="onbOk">保存，开始学习</button></div></div>` : ''}
      <div class="card hero">
        <h1 style="margin-bottom:4px">今天</h1>
        <div class="stats">
          <div class="stat"><b>${due}</b><span>到期复习</span></div>
          <div class="stat"><b>${nw}</b><span>还可学新词</span></div>
          <div class="stat"><b>${t.n + t.r}</b><span>今天已背</span></div>
          <div class="stat"><b>${Y.streak()}</b><span>连续天数</span></div>
          ${left != null && left >= 0 ? `<div class="stat"><b>${left}</b><span>天后考试</span></div>` : ''}
        </div>
        <div class="row" style="margin-top:14px">
          <a class="btn lg" href="#/drill/mix" style="color:var(--acc-d)">开始今天的任务（${due + nw}）</a>
          <a class="btn" href="#/day/${cd}" style="color:var(--acc-d)">学习计划：第 ${cd} / ${nd} 天</a>
        </div>
        ${p && p.left ? `<p class="small" style="margin:10px 0 0">还有 ${p.left} 个词没学。按考试日期，建议每天学 ${p.per} 个新词（留出考前 30 天复习）${Y.perDay() < p.per ? '，现在设置的 ' + Y.perDay() + ' 个不够，可以到 <a href="#/settings">设置</a> 里调高' : ''}。</p>` : ''}
      </div>
      <div class="grid">
        <a class="card tile" href="#/plan"><h3>📅 每日单词</h3><p>${Y.planWords()} 个词（${esc(Y.planOrder().s)}）按级别、常用程度排好，每天 ${Y.perDay()} 个，${nd} 天学完一遍。</p></a>
        <a class="card tile" href="#/review"><h3>🔁 复习</h3><p>间隔重复：按记忆情况安排每天该复习的词。</p></a>
        <a class="card tile" href="#/quiz"><h3>📝 测验</h3><p>汉字读音、汉字写法、语境填空、词义、听力；文字词汇模拟。</p></a>
        <a class="card tile" href="#/kanji"><h3>🈶 汉字</h3><p>N5～N2 汉字的音读、训读，以及用到它们的词。</p></a>
        <a class="card tile" href="#/words"><h3>📖 单词本</h3><p>按级别、类型、学习状态筛选，支持汉字、假名、罗马字、中文搜索。</p></a>
        <a class="card tile" href="#/exam"><h3>🎯 考试</h3><p>N2 考什么、怎么算分、倒计时和每天该背多少。</p></a>
      </div>
      <div class="sec-t"><h2>学习进度</h2><span class="small muted">已学 ${learned} / ${ALL.length} 词 · 记牢（间隔 ≥ 4 天）${mastered} 词</span></div>
      <div class="grid g4">${lvP.map((x) => `<a class="card tile" href="#/words" data-act="wordsLv" data-l="${x.l}"><h3>N${x.l}${x.l === 2 ? ' 新增词' : ''}</h3><p>${x.tot} 词 · 已学 ${x.seen} · 记牢 ${x.good}${x.inPlan ? '' : ' · <span class="muted">不在学习计划里</span>'}</p><div class="prog" style="margin-top:8px"><i style="width:${x.tot ? x.seen * 100 / x.tot : 0}%"></i><i style="width:${x.tot ? x.good * 100 / x.tot : 0}%"></i></div></a>`).join('')}</div>`;
    return { html };
  });
  const lvCounts = () => Y.LVS.map((l) => `N${l} ${(Y.BYLV[l] || []).length}`).join('、');
  Y.ACT.oExamSet = (el) => { const i = $('#oExam'); if (i) i.value = el.dataset.d; };
  Y.ACT.wordsLv = (el) => { WF.l = el.dataset.l; WF.q = ''; WF.t = ''; WF.flag = ''; WF.n = 100; location.hash = '#/words'; };
  Y.ACT.onbOk = () => {
    D.set.order = $('#oOrd').value; D.set.newPerDay = +$('#oNew').value; D.set.exam = $('#oExam').value || ''; D.set.onb = true; save(); Y.resetPlan();
    Y.toast('已保存，点「开始今天的任务」就能学了'); Y.render();
  };

  /* ---------- 每日单词 ---------- */
  Y.route(/^\/plan$/, () => {
    const days = Y.plan(), cd = Y.curDay(), due = Y.dueList().length, nw = Y.newList().length, hard = Y.hardList().length, star = Y.starList().length;
    const last = D.lastDrill && D.lastDrill.length > 3 ? D.lastDrill : '';
    let curLv = 0, grid = '';
    days.forEach((ws, k) => {
      if (ws.lv !== curLv) { if (curLv) grid += '</div>'; curLv = ws.lv; grid += `<div class="sec-t"><h2>N${curLv}${curLv === 2 ? ' 新增词' : ''}</h2><span class="small muted">${(Y.BYLV[curLv] || []).length} 词 · 第 ${k + 1} 天起</span></div><div class="dgrid">`; }
      const p = Y.dayProgress(k + 1), pct = p.tot ? Math.round(p.seen * 100 / p.tot) : 0;
      grid += `<div class="di${k + 1 === cd ? ' cur' : ''}${p.seen === p.tot ? ' done' : ''}"><a class="dh" href="#/day/${k + 1}"><b>第 ${k + 1} 天</b><span>${p.seen}/${p.tot}</span></a>
        <div class="prog"><i style="width:${pct}%"></i><i style="width:${p.tot ? p.good * 100 / p.tot : 0}%"></i></div>
        <div class="dw ja" lang="ja">${esc(ws.slice(0, 4).map((w) => w.k).join('、'))}…</div>
        <div class="row"><a class="btn sm${k + 1 === cd ? ' pri' : ''}" href="#/drill/day/${k + 1}">背</a><a class="btn sm ghost" href="#/day/${k + 1}">词表</a></div></div>`;
    });
    if (curLv) grid += '</div>';
    const out = Y.LVS.filter((l) => !Y.planOrder().lv.includes(l));
    const html = `
      <div class="ph"><h1>每日单词</h1><p class="sub">${Y.planWords()} 个词，顺序：${esc(Y.planOrder().t)}。每一级里按常用程度从高到低排好（JMdict 频度标记 + Tatoeba 例句数），每天 ${Y.perDay()} 个，共 ${days.length} 天；每天的词按类型排在一起。${out.length ? `${out.map((l) => 'N' + l).join('、')} 的词不在计划里，可以在 <a href="#/words">单词本</a> 里看。` : ''}学习顺序和每天的数量在 <a href="#/settings">设置</a> 里改。</p></div>
      <div class="grid g4">
        <a class="card tile" href="#/drill/mix"><h3>今天的任务</h3><p>到期 ${due} + 新词 ${nw}</p></a>
        <a class="card tile" href="#/drill/day/${cd}"><h3>接着学</h3><p>第 ${cd} 天</p></a>
        <a class="card tile" href="#/drill/hard"><h3>错词</h3><p>${hard} 个</p></a>
        <a class="card tile" href="#/drill/star"><h3>收藏</h3><p>${star} 个</p></a>
        ${last ? `<a class="card tile" href="${esc(last)}"><h3>继续上次</h3><p>回到上次背的位置</p></a>` : ''}
      </div>
      <div class="card"><h2>怎么背最有效</h2><ol class="small" style="margin:0;padding-left:1.3em">
        <li><b>第一次学</b>：用「看日语想意思」，想一想读音和意思再看答案；一定要看例句、听读音。</li>
        <li><b>评分要诚实</b>：「不会」今天再出现，「模糊」明天复习，「记得」按 1、2、4、7、15、30、60 天拉长间隔；早就会的词点「太简单」，直接隔 30 天。</li>
        <li><b>复习时换方式</b>：「看中文想日语」检验能不能说出来，「打读音」专练汉字读音（中文母语者最容易丢分的地方）。</li>
        <li>每天先清掉 <a href="#/review">到期复习</a> 再学新词，学完做 10 道 <a href="#/quiz">测验</a>。</li></ol></div>
      ${grid}`;
    return { html, title: '每日单词' };
  });

  Y.route(/^\/day\/(\d+)$/, (n) => {
    const k = +n, days = Y.plan(), ws = days[k - 1];
    if (!ws) return '<div class="card">没有这一天。<a href="#/plan">回到每日单词</a></div>';
    const p = Y.dayProgress(k);
    Y._listCache = ws;
    const groups = Y.TYPE_ORDER.split('').map((t) => [t, ws.filter((w) => w.t === t)]).filter((g) => g[1].length);
    const html = `<div class="crumb"><a href="#/plan">每日单词</a> › 第 ${k} 天</div>
      <div class="ph"><h1>第 ${k} 天 <span class="tag">N${ws.lv}</span></h1><p class="sub">${ws.length} 个 N${ws.lv} 的词 · 已学 ${p.seen} · 记牢 ${p.good}</p></div>
      <div class="row" style="margin-bottom:12px"><a class="btn pri" href="#/drill/day/${k}">开始背这 ${ws.length} 个词</a><a class="btn" href="#/quiz/day/${k}">测一测</a>
        <span class="grow"></span>${k > 1 ? `<a class="btn sm ghost" href="#/day/${k - 1}">← 第 ${k - 1} 天</a>` : ''}${k < days.length ? `<a class="btn sm ghost" href="#/day/${k + 1}">第 ${k + 1} 天 →</a>` : ''}</div>
      <p class="small muted">点 ▶ 听读音，点词看详情（全部例句、汉字读音、同音词），☆ 收藏。例句的注音可以在设置里关掉。</p>
      ${groups.map(([t, list]) => `<div class="sec-t"><h2>${esc(Y.TYPES[t])}</h2><span class="small muted">${list.length}</span></div><div class="card">${Y.wordList(list, { ex: true })}</div>`).join('')}`;
    return { html, title: `第 ${k} 天 · N${ws.lv}` };
  });

  /* ---------- 单词本 ---------- */
  const WF = { q: '', t: '', l: '', flag: '', n: 100 };
  function matchWord(w, q) {
    if (!q) return true;
    const ql = q.toLowerCase(), qk = /[a-z]/i.test(q) ? Y.toKana(q, true) : '';
    const hq = Y.hira(q);
    return w.k.includes(q) || (w.j && w.j.includes(q)) || (w.a && w.a.some((x) => x.includes(q))) || Y.hira(w.r).startsWith(hq) ||
      (qk && Y.normKana(w.r).startsWith(Y.normKana(qk))) || w.z.toLowerCase().includes(ql);
  }
  function filterWords() {
    const q = WF.q.trim();
    let out = ALL.filter((w) => {
      if (WF.t && w.t !== WF.t) return false;
      if (WF.l && w.l !== +WF.l) return false;
      const c = D.cards[w.i];
      switch (WF.flag) {
        case 'star': if (!D.star[w.i]) return false; break;
        case 'hard': if (!c || c.q !== 0) return false; break;
        case 'new': if (c) return false; break;
        case 'seen': if (!c) return false; break;
        case 'good': if (!c || c.s < 3) return false; break;
        default: break;
      }
      return matchWord(w, q);
    });
    if (q) { const hq = Y.hira(q); const rank = (w) => (w.k === q || w.j === q || Y.hira(w.r) === hq ? 0 : w.k.startsWith(q) || Y.hira(w.r).startsWith(hq) ? 1 : w.k.includes(q) || (w.j && w.j.includes(q)) ? 2 : 3); out = out.slice().sort((a, b) => rank(a) - rank(b) || a.o - b.o); }
    return out;
  }
  Y.route(/^\/words$/, () => {
    const opt = (v, t, cur) => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}>${t}</option>`;
    const html = `<div class="ph"><h1>单词本</h1><p class="sub">N5～N2 词汇 ${ALL.length} 个（${lvCounts()}）。可以用汉字、假名、罗马字（如 aimai）或中文搜索。</p></div>
      <div class="card tight"><div class="row">
        <input type="search" id="wq" class="grow" placeholder="搜索：曖昧 / あいまい / aimai / 含糊" value="${esc(WF.q)}" aria-label="搜索单词">
        <select id="wl" aria-label="级别">${opt('', '全部级别', WF.l)}${Y.LVS.map((l) => opt(l, 'N' + l, WF.l)).join('')}</select>
        <select id="wt" aria-label="类型">${opt('', '全部类型', WF.t)}${Y.TYPE_ORDER.split('').map((t) => opt(t, Y.TYPES[t], WF.t)).join('')}</select>
        <select id="wflag" aria-label="筛选">${[['', '全部'], ['new', '没学过'], ['seen', '学过'], ['good', '记牢的'], ['hard', '错词'], ['star', '收藏']].map((x) => opt(x[0], x[1], WF.flag)).join('')}</select>
      </div></div>
      <div class="row" style="margin:10px 0"><span id="wcount" class="muted small"></span><span class="grow"></span><button class="btn sm" data-act="drillList" data-n="50" data-name="单词本筛选结果">背前 50 个</button></div>
      <div class="card" id="wbox"></div>`;
    return {
      html, title: '单词本',
      init() {
        const draw = () => {
          const list = filterWords(); Y._listCache = list;
          $('#wcount').textContent = `共 ${list.length} 个`;
          $('#wbox').innerHTML = list.length ? Y.wordList(list.slice(0, WF.n), { src: true }) + (list.length > WF.n ? '<div class="row" style="justify-content:center;margin-top:10px"><button class="btn" data-act="wMore">再显示 100 个</button></div>' : '') : '<p class="empty">没有找到</p>';
        };
        let t = 0;
        $('#wq').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { WF.q = e.target.value; WF.n = 100; draw(); }, 180); });
        [['#wt', 't'], ['#wl', 'l'], ['#wflag', 'flag']].forEach(([s, k]) => $(s).addEventListener('change', (e) => { WF[k] = e.target.value; WF.n = 100; draw(); }));
        Y.ACT.wMore = () => { WF.n += 100; draw(); };
        draw();
      }
    };
  });

  /* ---------- 单词详情 ---------- */
  Y.route(/^\/w\/(\d+)$/, (id) => {
    const w = byId.get(+id);
    if (!w) return '<div class="card">没有这个词。<a href="#/words">回到单词本</a></div>';
    const c = D.cards[w.i], day = Y.dayOf(w);
    const chars = [...new Set([...(w.k + (w.j || ''))].filter((ch) => Y.KJ[ch]))];
    const kan = chars.map((ch) => {
      const k = Y.KJ[ch];
      const others = ALL.filter((x) => x !== w && (x.k.includes(ch) || (x.j && x.j.includes(ch)))).slice(0, 8);
      return `<li><span class="kc2 ja" lang="ja">${esc(ch)}</span><div><div>${k.on.length ? `<span class="lb">音</span>${ja(k.on.map(Y.kata).join('、'))} ` : ''}${k.kun.length ? `<span class="lb">训</span><span class="ja" lang="ja">${Y.kunList(k)}</span>` : ''} <span class="muted small">${k.s} 画${k.n ? ' · N' + k.n : ''}</span></div>
        ${others.length ? `<div class="small">${others.map((x) => `<a href="#/w/${x.i}">${ja(x.j && x.j.includes(ch) ? x.j : x.k)}</a>`).join('、')}</div>` : ''}</div></li>`;
    }).join('');
    const homo = ALL.filter((x) => x !== w && Y.hira(x.r) === Y.hira(w.r));
    const qs = ['R', 'H', 'C', 'J'].map((k) => Y.G[k](w)).filter(Boolean);
    const html = `<div class="crumb"><a href="#/words">单词本</a> › ${esc(w.k)}</div>
      <div class="card wdet">
        <div class="row" style="align-items:flex-start"><div class="grow">
          <div class="wbig">${Y.wordH(w, true)}</div>
          <div class="wrd">${w.k !== w.r ? ja(w.r) : ''}${w.j ? ` <span class="muted">汉字写作</span> ${ja(w.j)}` : ''}${w.a ? ` <span class="muted">也写作</span> ${ja(w.a.join('、'))}` : ''}</div>
        </div><div class="row">${Y.sayBtn(w.r)}${Y.starBtn(w)}</div></div>
        <p class="wz"><span class="pos">${esc(w.p)}</span>${esc(w.z)}</p>
        ${w.n ? `<p class="note">${esc(w.n)}</p>` : ''}
        <p class="small muted"><span class="tag">N${w.l}</span> ${esc(Y.TYPES[w.t])} · ${day ? `学习计划第 <a href="#/day/${day}">${day}</a> 天` : '不在现在的学习计划里'} · ${c ? `已学，${c.d <= Y.dayNo() ? '今天该复习' : '下次复习 ' + Y.dayStr(c.d)}${c.q === 0 ? ' · <span class="tag ng">错词</span>' : ''}` : '还没学'}</p>
      </div>
      <div class="card"><h2>例句</h2>${w.x.map((x) => Y.exHTML(x)).join('')}</div>
      ${kan ? `<div class="card"><h2>汉字</h2><ul class="kanl">${kan}</ul></div>` : ''}
      ${homo.length ? `<div class="card"><h2>同音词</h2><p class="small muted">读音一样、写法不同，听力和「汉字写法」题容易混：</p>${Y.wordList(homo)}</div>` : ''}
      ${qs.length ? `<div class="card"><h2>小测验</h2>${Y.quiz(qs, { noScore: true })}</div>` : ''}`;
    return { html, title: w.k };
  });

  /* ---------- 搜索 ---------- */
  Y.route(/^\/search\/(.+)$/, (q) => {
    const s = q.trim();
    $('#q').value = s;
    WF.q = s; WF.t = ''; WF.l = ''; WF.flag = '';
    const words = filterWords();
    Y._listCache = words;
    const kj = [...s].filter((ch) => Y.KJ[ch]);
    const html = `<div class="ph"><h1>搜索：${esc(s)}</h1></div>
      ${kj.length && s.length <= 2 ? kj.map((ch) => { const k = Y.KJ[ch]; return `<div class="card tight"><span class="kc2 ja" lang="ja">${esc(ch)}</span> ${k.on.length ? `<span class="lb">音</span>${ja(k.on.map(Y.kata).join('、'))} ` : ''}${k.kun.length ? `<span class="lb">训</span><span class="ja" lang="ja">${Y.kunList(k)}</span>` : ''} <span class="muted small">${k.s} 画${k.n ? ' · N' + k.n : ''}</span></div>`; }).join('') : ''}
      <h2 class="sr-h">单词 ${words.length}${words.length > 60 ? '（显示前 60 个，<a href="#/words">在单词本里看全部</a>）' : ''}</h2>
      <div class="card">${words.length ? Y.wordList(words.slice(0, 60), { src: true }) : '<p class="empty">没有找到单词。本站收 N5～N2 的词，N1 的词不在这里。</p>'}</div>`;
    return { html, title: '搜索', leave() { const qi = $('#q'); if (qi) qi.value = ''; } };
  });

  /* ---------- 设置 ---------- */
  Y.route(/^\/settings$/, () => {
    const S = D.set; let fillRef = null;
    const learned = Y.learnedN();
    const html = `<div class="ph"><h1>设置</h1></div>
      <div class="card"><h2>学习</h2><div class="form">
        <label for="sOrd">学习顺序</label><select id="sOrd">${Object.entries(Y.ORDERS).map(([k, o]) => `<option value="${k}"${k === (S.order || 'down') ? ' selected' : ''}>${esc(o.t)}</option>`).join('')}</select>
        <label for="sNew">每天新词数</label><div class="row"><input type="number" id="sNew" min="5" max="200" value="${Y.perDay()}"><span class="small muted" id="sNewHint"></span></div>
        <label for="sExam">考试日期</label><input type="date" id="sExam" value="${esc(S.exam)}">
        <label for="sFuri">例句注音</label><label class="ck"><input type="checkbox" id="sFuri" ${S.furi ? 'checked' : ''}> 显示汉字上面的假名（关掉可以练习读汉字，鼠标移上去还能看）</label>
      </div><p class="small muted">学习顺序和每天新词数决定「每日单词」怎么分天：改了以后天数会重新划分，已经学过的词不受影响。</p></div>
      <div class="card"><h2>声音</h2><div class="form">
        <label for="sVoice">日语声音</label><div class="row"><select id="sVoice"></select><button class="btn sm" data-act="testVoice">${IC.play} 试听</button></div>
        <label for="sRate2">语速</label><div class="row"><input type="range" id="sRate2" min="0.5" max="1.3" step="0.05" value="${S.rate}"><span id="sRate2v" class="small muted">${S.rate}</span></div>
      </div><p class="small muted" id="voiceHint"></p></div>
      <div class="card"><h2>数据</h2>
        <p>已学 ${learned} 个词，收藏 ${Object.keys(D.star).length} 个，做过 ${Object.keys(D.qs).length} 道题。记录只存在这台设备的这个浏览器里。</p>
        <div class="row"><button class="btn pri" data-act="exportData">导出备份</button><label class="btn">导入备份<input type="file" id="impFile" accept=".json,application/json" hidden></label><button class="btn danger" data-act="resetData">清空所有记录</button></div>
        <p class="small muted">换手机、换电脑或清理浏览器之前先导出备份，到新设备上导入就能接着学。</p></div>
      <p class="small"><a href="#/about">关于与许可</a></p>`;
    return {
      html, title: '设置',
      init() {
        const hint = () => { $('#sNewHint').textContent = `${Y.planWords()} 个词，${Y.plan().length} 天学完一遍`; };
        hint();
        $('#sOrd').addEventListener('change', (e) => { S.order = e.target.value; save(); Y.resetPlan(); hint(); Y.toast('已保存'); });
        $('#sNew').addEventListener('change', (e) => { S.newPerDay = Math.max(5, Math.min(200, +e.target.value || 30)); e.target.value = S.newPerDay; save(); Y.resetPlan(); hint(); Y.toast('已保存'); });
        $('#sExam').addEventListener('change', (e) => { S.exam = e.target.value || ''; save(); Y.toast('已保存'); });
        $('#sFuri').addEventListener('change', (e) => { S.furi = e.target.checked; save(); Y.applyFuri(); });
        $('#sRate2').addEventListener('input', (e) => { S.rate = +e.target.value; $('#sRate2v').textContent = S.rate; save(); });
        const fill = () => {
          const sel = $('#sVoice'); if (!sel) return;
          const vs = Y.jaVoices();
          sel.innerHTML = vs.length ? vs.map((v) => `<option value="${esc(v.voiceURI)}">${esc(v.name.replace(/^Microsoft\s*/, '').replace(/ - Japanese.*$/, ''))}</option>`).join('') : '<option value="">没有日语声音</option>';
          const pv = Y.pickVoice('ja'); if (pv) sel.value = pv.voiceURI;
          $('#voiceHint').textContent = vs.length ? '电脑版 Edge 的「Natural」声音最自然（需要联网）；手机上用系统自带的日语声音。' : '没有找到日语声音：建议用电脑版 Microsoft Edge 打开；或在系统设置 → 时间和语言 → 语音 里添加「日语」。';
        };
        fill(); Y.voiceListeners.push(fill); fillRef = fill;
        $('#sVoice').addEventListener('change', (e) => { S.voice = e.target.value; save(); Y.say('こんにちは。よろしくお願いします。'); });
        $('#impFile').addEventListener('change', (e) => {
          const f = e.target.files[0]; if (!f) return;
          const r = new FileReader();
          r.onload = () => { try { Y.toast(Y.importData(JSON.parse(r.result)), 4000); Y.badge(); Y.render(); } catch (err) { Y.toast(err.message || '导入失败', 4000); } };
          r.readAsText(f);
        });
      },
      leave() { const k = Y.voiceListeners.indexOf(fillRef); if (k >= 0) Y.voiceListeners.splice(k, 1); }
    };
  });
  Y.ACT.testVoice = () => Y.say('日本語能力試験に合格したいです。');
  Y.ACT.exportData = () => Y.exportData();
  Y.ACT.resetData = () => {
    if (!window.confirm('确定清空所有学习记录、收藏和错题吗？清空后不能恢复（建议先导出备份）。')) return;
    Y.replaceData(Y.fresh()); Y.toast('已清空'); Y.render();
  };

  /* ---------- 关于 ---------- */
  Y.route(/^\/about$/, () => {
    const c = (Y.META && Y.META.counts) || {};
    const html = `<div class="ph"><h1>关于与许可</h1></div>
      <div class="card"><h2>这个网站</h2><p>为准备日本语能力测试（JLPT）N2 的中文母语学习者做的免费背单词网站：N5～N2 词汇的中文释义、带注音的例句、按天的学习计划、间隔复习，以及按 N2「文字・語彙」题型自动出的练习题。</p>
        <p>内容：${c.words || ALL.length} 个词（${lvCounts()}），例句中 Tatoeba 例句 ${c.tatoeba || ''} 句、本站自编 ${c.own || ''} 句；汉字 ${c.kanjiAll || ''} 个（其中 N5～N2 的汉字 ${c.kanji && typeof c.kanji === 'object' ? Object.values(c.kanji).reduce((a, b) => a + b, 0) : ''} 个）。数据版本 ${esc((Y.META && Y.META.build) || '')}。</p>
        <p>常说的「N2 要 6000 词」来自 2010 年以前旧版 2 级的出题基准，那个数字把同一个词的不同写法、派生词、复合词都分开算了。这里按词条合并：同一个词只算一次，N5～N2 合计约 ${Math.round(ALL.length / 100) * 100} 个，就是 N2 需要的全部词汇；N1 的词不在这里。</p></div>
      <div class="card"><h2>来源与许可</h2><ul>
        <li><b>N5～N2 词表</b>：Jonathan Waller 整理的 JLPT N5～N2 词表（<a href="https://www.tanos.co.uk/jlpt/" target="_blank" rel="noopener">tanos.co.uk</a>，CC BY），经开源项目 <a href="https://github.com/stephenmk/yomitan-jlpt-vocab" target="_blank" rel="noopener">yomitan-jlpt-vocab</a>（CC BY-SA 4.0）对应到 JMdict 词条。同一个词出现在几级时算在最低的一级；少数对错了意思的词条按词表的英文释义改对了。JLPT 官方从 2010 年起不再公布词表，这类词表是按旧版出题基准和历年考试整理的参考。</li>
        <li><b>读音、词性</b>：<a href="https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project" target="_blank" rel="noopener">JMdict</a>（Electronic Dictionary Research and Development Group，<a href="https://www.edrdg.org/edrdg/licence.html" target="_blank" rel="noopener">CC BY-SA 4.0</a>）。</li>
        <li><b>汉字读音、笔画</b>：<a href="https://www.edrdg.org/wiki/index.php/KANJIDIC_Project" target="_blank" rel="noopener">KANJIDIC2</a>（EDRDG，CC BY-SA 4.0），经 <a href="https://github.com/davidluzgouveia/kanji-data" target="_blank" rel="noopener">kanji-data</a>（MIT）整理；汉字的级别按 Waller 的汉字表。</li>
        <li><b>例句</b>：标「Tatoeba #编号」的来自 <a href="https://tatoeba.org/" target="_blank" rel="noopener">Tatoeba</a>（<a href="https://creativecommons.org/licenses/by/2.0/fr/" target="_blank" rel="noopener">CC BY 2.0 FR</a>），点编号可以看原句和作者；注音来自 Tatoeba 的假名标注，部分中文译文来自 Tatoeba（繁体用 OpenCC（Apache-2.0）转成了简体）。</li>
        <li><b>中文释义、备注、标「本站原创」的例句和它们的中文、其余例句的中文译文</b>：本站编写，按 <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans" target="_blank" rel="noopener">CC BY-SA 4.0</a> 发布。</li>
        <li><b>练习题</b>：按词表自动生成，不是 JLPT 真题。</li>
        <li><b>网站程序</b>：MIT 许可。源代码：<a href="https://github.com/yangyi92695016-ux/jlpt-n2-notes" target="_blank" rel="noopener">GitHub</a>。</li>
      </ul><p class="small muted">本站与日本国际交流基金会、日本国际教育支援协会（JLPT 主办方）及中国的承办机构没有任何关系。</p></div>
      <div class="card"><h2>隐私</h2><ul>
        <li>学习记录、收藏、错题只保存在你自己浏览器的本地存储里，不会上传。</li>
        <li>朗读使用系统或浏览器自带的语音合成。Edge 的「Natural」在线声音会把要朗读的文字发给微软的语音服务。</li>
      </ul></div>`;
    return { html, title: '关于' };
  });

  /* ---------- 启动 ---------- */
  const sf = $('#searchForm');
  if (sf) sf.addEventListener('submit', (e) => { e.preventDefault(); const q = $('#q').value.trim(); if (q) location.hash = '#/search/' + encodeURIComponent(q); });
  Y.render();
})();
