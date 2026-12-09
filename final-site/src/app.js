(function () {
  'use strict';
  const D = window.DATA;
  const L = window.LOGIC;
  const KEY = 'huma1710_final_v1';
  const blankTr = () => ({ prove: { n: 0, ok: 0, seen: {} }, syl: { n: 0, ok: 0 }, square: { n: 0, ok: 0 }, fal: {} });
  const blank = () => ({ q: {}, c: {}, plan: {}, exams: [], settings: {}, active: null, lastResult: null, tr: blankTr() });
  function load() {
    try {
      const o = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || '{}'));
      o.tr = Object.assign(blankTr(), o.tr || {});
      o.tr.prove.seen = o.tr.prove.seen || {};
      return o;
    } catch (e) { return blank(); }
  }
  let S = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage full or disabled */ } };

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const app = $('#app');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const T = Object.fromEntries(D.topics.map((t) => [t.id, t]));
  const TIDS = D.topics.map((t) => t.id);
  const MODS = [4, 5, 6];
  const QS = D.questions;
  const QBY = Object.fromEntries(QS.map((q) => [q.id, q]));
  const CBY = Object.fromEntries(D.cards.map((c) => [c.id, c]));
  const CIRC = ['', '①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];
  const pill = (tid) => `<span class="pill m${T[tid].mod}">${esc(T[tid].code)}</span>`;
  const typePill = (q) => (q.type === 'tf' ? '<span class="pill tf">T/F</span>' : '<span class="pill">MC</span>') + (q.proof ? ' <span class="pill pf">🧮 Proof</span>' : '');
  const seg = (name, items, val) => `<div class="seg">${items.map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" ${String(val) === String(v) ? 'checked' : ''}>${l}</label>`).join('')}</div>`;
  const optOrder = (q) => (q.type === 'tf' ? [0, 1] : q.fixed ? q.opts.map((_, k) => k) : shuffle(q.opts.map((_, k) => k)));
  function toast(msg) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; document.body.appendChild(d); setTimeout(() => d.remove(), 2200); }
  // 1–5 / A–E for MC, T/F (or 1/2) for true-false; returns option position or -1
  function keyIndex(e, type, n) {
    const k = e.key.toUpperCase();
    if (type === 'tf') return k === 'T' || k === '1' ? 0 : k === 'F' || k === '2' ? 1 : -1;
    let i = '12345'.indexOf(k);
    if (i < 0) i = 'ABCDE'.indexOf(k);
    return i < n ? i : -1;
  }

  // ---------- settings ----------
  function applySettings() {
    const dark = S.settings.theme ? S.settings.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.style.setProperty('--fs', (S.settings.fs || 16) + 'px');
  }
  $('#themeBtn').onclick = () => { S.settings.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; save(); applySettings(); };
  $('#fontUp').onclick = () => { S.settings.fs = Math.min(22, (S.settings.fs || 16) + 1); save(); applySettings(); };
  $('#fontDown').onclick = () => { S.settings.fs = Math.max(13, (S.settings.fs || 16) - 1); save(); applySettings(); };

  // ---------- progress model ----------
  // per question: a=attempts c=correct w=wrong k=current correct streak r=last right x=last wrong
  function record(id, ok) {
    const st = S.q[id] || (S.q[id] = { a: 0, c: 0, w: 0, k: 0 });
    st.a++;
    if (ok) { st.c++; st.k++; st.r = Date.now(); } else { st.w++; st.k = 0; st.x = Date.now(); }
    save();
  }
  // A question stays in the wrong-book until answered right twice in a row.
  const isWrongNow = (st) => !!(st && st.w > 0 && st.k < 2);
  function topicStats(tid) {
    const qs = QS.filter((q) => q.topic === tid);
    let seen = 0, att = 0, cor = 0, wrongNow = 0;
    for (const q of qs) {
      const st = S.q[q.id];
      if (!st) continue;
      seen++; att += st.a; cor += st.c;
      if (isWrongNow(st)) wrongNow++;
    }
    return { total: qs.length, seen, att, cor, wrongNow };
  }

  // ---------- router ----------
  let onKey = null;
  let cleanup = null;
  const views = {
    home, plan: () => pageView('method', '🧭 讀書方法 & 衝刺計劃'), notes,
    cheat: () => pageView('cheat', '⚡ 速記表 High-yield'), confuse: () => pageView('confuse', '🔀 易混淆概念對照'),
    prove, syl, square, fallacy, quiz, exam, cards, wrong, search,
  };
  function route() {
    if (cleanup) { try { cleanup(); } catch (e) { /* ignore */ } cleanup = null; }
    onKey = null;
    const parts = location.hash.replace(/^#\/?/, '').split('/').map((p) => { try { return decodeURIComponent(p); } catch (e) { return p; } });
    const name = views[parts[0]] ? parts[0] : 'home';
    $$('#nav a').forEach((a) => a.classList.toggle('active', a.dataset.r === name));
    views[name](...parts.slice(1));
    if (!route.keepScroll) window.scrollTo(0, 0);
    route.keepScroll = false;
  }
  window.addEventListener('hashchange', route);
  document.addEventListener('keydown', (e) => {
    if (!onKey || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest && e.target.closest('input, textarea, select')) return;
    onKey(e);
  });
  $('#searchForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('#searchInput').value.trim();
    if (v) location.hash = '#/search/' + encodeURIComponent(v);
  });

  // ---------- home ----------
  const PLAN = [
    { id: 'pre', sec: '熱身', min: 15, text: '🎯 <b>診斷測驗</b> 20 題——未溫都照做，估錯都會令之後記得更牢（pretesting）', href: '#/quiz/pre' },
    { id: 'f41', sec: 'Module 4（proof 係重中之重）', min: 30, text: '📚 <b>F4-1 對確性與論證形式</b> → 撳「測試呢章」', href: '#/notes/f41' },
    { id: 'f42', sec: 'Module 4（proof 係重中之重）', min: 40, text: '📚 <b>F4-2 符號邏輯與真值表</b> → 測試呢章', href: '#/notes/f42' },
    { id: 'f43', sec: 'Module 4（proof 係重中之重）', min: 20, text: '📚 <b>F4-3 簡捷法</b>：被迫真值表＋官方格式', href: '#/notes/f43' },
    { id: 'pw', sec: 'Module 4（proof 係重中之重）', min: 30, text: '🧮 <b>Proof 訓練器</b>：逐步睇 slides 3 例＋Sample Q1–Q8（worked examples）', href: '#/prove/bank/sample' },
    { id: 'po', sec: 'Module 4（proof 係重中之重）', min: 30, text: '✏️ <b>紙筆</b>做 Optional Class O1–O6，做完先對答案', href: '#/prove/bank/optional' },
    { id: 'pr', sec: 'Module 4（proof 係重中之重）', min: 30, text: '🎲 <b>隨機新 proof 5 條</b>（目標每條 ≤ 6 分鐘）', href: '#/prove/random' },
    { id: 'f51', sec: 'Module 5', min: 45, text: '📚 <b>F5-1 定言命題</b> → 🔲 四角對當訓練 15 題', href: '#/notes/f51' },
    { id: 'f52', sec: 'Module 5', min: 60, text: '📚 <b>F5-2 定言三段論</b> → 🔺 三段論訓練 10 條', href: '#/notes/f52' },
    { id: 'f6', sec: 'Module 6', min: 50, text: '📚 <b>F6-1</b>、<b>F6-2</b> 謬誤（四不架構）', href: '#/notes/f61' },
    { id: 'fd', sec: 'Module 6', min: 40, text: '🎭 <b>謬誤情境訓練</b> 30 題（先揀四不大類，再揀具體謬誤）', href: '#/fallacy' },
    { id: 'mock', sec: '實戰', min: 80, text: '⏱️ <b>模擬考 80 分鐘</b>（Part C proof 用紙筆寫完整表格）', href: '#/exam' },
    { id: 'redo', sec: '實戰', min: 30, text: '❌ <b>錯題本</b>：重做到每題連續答啱兩次', href: '#/wrong' },
    { id: 'sleep', sec: '實戰', min: 0, text: '😴 <b>瞓覺！</b>——瞓覺會鞏固記憶；通頂反而蝕底', href: '#/plan' },
    { id: 'd1', sec: '考試當日（考前 30–45 分鐘）', min: 10, text: '🧮 熱身 <b>1 條 ≡ 主項 proof</b>（練 Case 1／Case 2）', href: '#/prove/random/iff' },
    { id: 'd2', sec: '考試當日（考前 30–45 分鐘）', min: 20, text: '❌ 錯題本最後一 round ＋ ⚡ 速記表 ＋ 🃏 閃卡（只溫未熟）', href: '#/wrong' },
    { id: 'd3', sec: '考試當日（考前 30–45 分鐘）', min: 0, text: '🎒 <b>準時到</b>：開考 30 分鐘內唔准離場；<b>遲到超過 30 分鐘唔准入場</b>', href: '#/home' },
  ];
  function home() {
    const att = QS.reduce((s, q) => s + (S.q[q.id] ? S.q[q.id].a : 0), 0);
    const cor = QS.reduce((s, q) => s + (S.q[q.id] ? S.q[q.id].c : 0), 0);
    const seen = QS.filter((q) => S.q[q.id]).length;
    const wrongN = QS.filter((q) => isWrongNow(S.q[q.id])).length;
    const known = D.cards.filter((c) => (S.c[c.id] || 0) >= 3).length;
    const last = S.exams[S.exams.length - 1];
    const tr = S.tr;
    const falA = Object.values(tr.fal).reduce((s, r) => s + r.a, 0), falC = Object.values(tr.fal).reduce((s, r) => s + r.c, 0);
    const rows = D.topics.map((t) => {
      const s = topicStats(t.id);
      const cov = pct(s.seen, s.total), acc = pct(s.cor, s.att);
      return `<div class="topicrow"><div>${pill(t.id)} <a href="#/notes/${t.id}">${esc(t.name)}</a></div>
        <div><div class="bar" title="做過 ${s.seen}/${s.total}"><i style="width:${cov}%"></i></div>
        <div class="small muted">做過 ${s.seen}/${s.total} · 準確率 ${s.att ? acc + '%' : '—'}${s.wrongNow ? ` · <span style="color:var(--bad)">錯題 ${s.wrongNow}</span>` : ''}</div></div>
        <a class="btn small" href="#/quiz/topic/${t.id}">練 ▶</a></div>`;
    }).join('');
    const secs = [...new Set(PLAN.map((p) => p.sec))];
    const planHtml = secs.map((w) => `<h3>${w}</h3><ul class="checklist">${PLAN.filter((p) => p.sec === w).map((p) => `
        <li><input type="checkbox" data-plan="${p.id}" ${S.plan[p.id] ? 'checked' : ''} aria-label="完成">
        <div class="${S.plan[p.id] ? 'done' : ''}">${p.text}${p.min ? ` <span class="muted small">≈${p.min} 分鐘</span>` : ''} <a href="${p.href}" class="small">前往 →</a></div></li>`).join('')}</ul>`).join('');
    const trainer = (href, icon, name, desc, stat) => `<a class="card tcard" href="${href}"><div class="ticon">${icon}</div><div><b>${name}</b><div class="small muted">${desc}</div><div class="small">${stat}</div></div></a>`;
    app.innerHTML = `
      <div class="card hero">
        <h1>HUMA1710 Final 衝刺站</h1>
        <div>Modules 4–6 · MC ＋ True/False ＋ <b>Proof of validity</b> · 80 分鐘</div>
        <div class="countdown" id="cd"></div>
        <div class="small" style="opacity:.95">考試時間：<input type="datetime-local" id="examAt" value="${esc(S.settings.examAt || '')}"> <span>（講師未公布日期／地點；知道之後喺度填，就會倒數）</span></div>
        <div class="row" style="margin-top:.8rem">
          <a class="btn primary big" href="#/quiz/pre">🎯 由診斷測驗開始</a>
          <a class="btn" href="#/prove">🧮 Proof 訓練器</a>
          <a class="btn" href="#/quiz">✍️ 智能練習</a>
          <a class="btn" href="#/exam">⏱️ 模擬考</a>
          <a class="btn" href="#/plan">🧭 點樣溫最有效？</a>
        </div>
      </div>
      <div class="card" style="border-color:var(--warn);background:var(--warn-soft)">
        <b>⭐ 考試須知（講師公布）＋ 出題風格</b>
        <ul style="margin:.4rem 0 0">
          <li>範圍 <b>Modules 4–6</b>；<b>80 分鐘</b>；題型：<b>MC、True/False、proof of validity</b>。座位自由、分開坐。</li>
          <li><b>開考後 30 分鐘內唔准離場</b>；<b>遲到超過 30 分鐘唔准入場</b>。</li>
          <li>Midterm 經驗：幾乎冇背誦題，全部係「<b>簡單格式＋複雜情境</b>」嘅判斷題——呢度嘅題目都係咁設計：<b>先認出係乜形式／乜規則／乜謬誤，再判斷</b>。</li>
          <li>Proof 題：照<a href="#/notes/f43">官方格式</a>寫 <b>Truth-value 行＋Step 行</b>，矛盾格圈起，最後寫結論句。</li>
        </ul>
      </div>
      <div class="grid">
        ${trainer('#/prove', '🧮', 'Proof 訓練器', '簡捷法逐步示範：Truth-value／Step／紅色矛盾格', `做咗 ${tr.prove.n} 條 · 答啱 ${tr.prove.n ? pct(tr.prove.ok, tr.prove.n) + '%' : '—'}`)}
        ${trainer('#/syl', '🔺', '三段論訓練器', 'S/P/M → 樣態格 → USNP → Salmon／Copi → 范恩圖', `做咗 ${tr.syl.n} 條 · 全對 ${tr.syl.ok}`)}
        ${trainer('#/square', '🔲', '定言命題訓練', '四角對當（傳統 vs 布氏）、換位換質、翻譯周延', `做咗 ${tr.square.n} 題 · 答啱 ${tr.square.n ? pct(tr.square.ok, tr.square.n) + '%' : '—'}`)}
        ${trainer('#/fallacy', '🎭', '謬誤情境訓練', '先分四不大類，再揀具體謬誤（易混選項）', `做咗 ${Object.keys(tr.fal).length}/${D.fallacy.items.length} 個情境 · 全對率 ${falA ? pct(falC, falA) + '%' : '—'}`)}
      </div>
      <div class="grid">
        <div class="card"><div class="muted small">題庫</div><div class="stat">${seen}<span class="muted" style="font-size:1rem"> / ${QS.length} 題做過</span></div><div class="bar"><i style="width:${pct(seen, QS.length)}%"></i></div></div>
        <div class="card"><div class="muted small">整體準確率</div><div class="stat">${att ? pct(cor, att) + '%' : '—'}</div><div class="bar ok"><i style="width:${pct(cor, att)}%"></i></div></div>
        <div class="card"><div class="muted small">錯題本（未掌握）</div><div class="stat" style="color:var(--bad)">${wrongN}</div><a href="#/wrong">重做錯題 →</a></div>
        <div class="card"><div class="muted small">閃卡已熟（盒 ≥ 3）</div><div class="stat">${known}<span class="muted" style="font-size:1rem"> / ${D.cards.length}</span></div><a href="#/cards">溫閃卡 →</a></div>
        <div class="card"><div class="muted small">最近模擬考</div><div class="stat">${last ? pct(last.correct, last.n) + '%' : '—'}</div><div class="small muted">${last ? `${last.correct}/${last.n} · ${new Date(last.at).toLocaleString('zh-HK')}` : '未做過'}</div></div>
      </div>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(340px,1fr))">
        <div class="card"><h2 style="margin-top:0">🗓️ 衝刺計劃（約 8–9 個鐘；撳完剔走）</h2>
          <p class="small muted" style="margin:0">有幾日就分開幾日做（spacing）；得一日就照次序做，中間抖下，一定要瞓覺。詳見 <a href="#/plan">讀書方法</a>。</p>${planHtml}</div>
        <div class="card"><h2 style="margin-top:0">📈 各課題進度</h2>${rows}
          <div class="row" style="margin-top:.8rem"><button class="btn danger small" id="resetBtn">重設所有進度</button></div></div>
      </div>`;
    const cd = $('#cd');
    const tick = () => {
      if (!S.settings.examAt) { cd.textContent = '⏳ 設定考試時間就會倒數'; cd.classList.add('dim'); return; }
      cd.classList.remove('dim');
      const ms = new Date(S.settings.examAt) - Date.now();
      if (isNaN(ms)) { cd.textContent = ''; return; }
      if (ms <= 0) { cd.textContent = '考試已開始／完結 — 加油！'; return; }
      const d = Math.floor(ms / 86400000), h = Math.floor((ms % 86400000) / 3600000), m = Math.floor((ms % 3600000) / 60000);
      cd.textContent = `距離開考 ${d ? d + ' 日 ' : ''}${h} 小時 ${m} 分`;
    };
    tick();
    const iv = setInterval(tick, 20000);
    cleanup = () => clearInterval(iv);
    $('#examAt').addEventListener('change', (e) => { S.settings.examAt = e.target.value; save(); tick(); });
    $$('[data-plan]').forEach((cb) => cb.addEventListener('change', () => { S.plan[cb.dataset.plan] = cb.checked; save(); cb.nextElementSibling.classList.toggle('done', cb.checked); }));
    $('#resetBtn').onclick = () => { if (confirm('真係要清除所有練習記錄、閃卡、訓練器同計劃進度？')) { S = blank(); save(); applySettings(); home(); toast('已重設'); } };
  }

  // ---------- simple content pages ----------
  let pendingFind = null;
  function pageView(key, title) {
    const html = D.pages[key] || '<p class="muted">（未有內容）</p>';
    app.innerHTML = `<div class="row no-print" style="justify-content:space-between"><h1>${title}</h1>
      <button class="btn" onclick="window.print()">🖨️ 列印 / 存 PDF</button></div><article class="card prose">${html}</article>`;
    wireSelfTest(app);
    if (pendingFind && pendingFind.where === key) jumpToHit(pendingFind.k);
    pendingFind = null;
  }

  // ---------- notes ----------
  const TRAINER_FOR = {
    f41: ['#/prove/bank/classic', '🧮 經典論證形式 proof'], f42: ['#/prove/bank/handout', '🧮 真值表／proof 練習'], f43: ['#/prove/bank/sample', '🧮 Proof 訓練器'],
    f51: ['#/square', '🔲 定言命題訓練'], f52: ['#/syl', '🔺 三段論訓練器'], f61: ['#/fallacy', '🎭 謬誤情境訓練'], f62: ['#/fallacy', '🎭 謬誤情境訓練'],
  };
  function sideNav(active, tocKey) {
    const list = (mod) => D.topics.filter((t) => t.mod === mod).map((t) => `<a href="#/notes/${t.id}" class="${t.id === active ? 'active' : ''}">${esc(t.code)} ${esc(t.name)}</a>`).join('');
    const toc = (D.tocs[tocKey] || []).map((h) => `<a href="javascript:void 0" data-goto="${h.id}" class="l${h.lvl}">${esc(h.text)}</a>`).join('');
    return `<aside class="card notes-side">${MODS.map((m) => `<h4>Module ${m}</h4>${list(m)}`).join('')}<h4>其他</h4>
      <a href="#/cheat">⚡ 速記表</a><a href="#/confuse">🔀 易混淆</a><a href="#/prove">🧮 Proof 訓練器</a><a href="#/syl">🔺 三段論訓練器</a><a href="#/square">🔲 定言命題訓練</a><a href="#/fallacy">🎭 謬誤情境訓練</a>
      ${toc ? `<h4>本頁目錄</h4><div class="toc">${toc}</div>` : ''}</aside>`;
  }
  function wireToc() {
    $$('[data-goto]').forEach((a) => a.addEventListener('click', () => { const el = document.getElementById(a.dataset.goto); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
  }
  function wireSelfTest(root) {
    $$('table.selftest td', root).forEach((td) => td.addEventListener('click', () => td.classList.toggle('shown')));
  }
  function notes(tid) {
    if (!T[tid]) tid = 'f41';
    const t = T[tid];
    const nq = QS.filter((q) => q.topic === tid).length;
    const idx = D.topics.findIndex((x) => x.id === tid);
    const prev = D.topics[idx - 1], next = D.topics[idx + 1];
    const tr = TRAINER_FOR[tid];
    app.innerHTML = `<div class="notes-layout">${sideNav(tid, tid)}
      <div><div class="card"><div class="row" style="justify-content:space-between">
        <div>${pill(tid)} <span class="muted small">${esc(t.src)}</span></div>
        <div class="row"><a class="btn primary" href="#/quiz/topic/${tid}">✍️ 測試呢章（${nq} 題）</a>${tr ? `<a class="btn" href="${tr[0]}">${tr[1]}</a>` : ''}<button class="btn small" id="revealAll">👁️ 顯示/隱藏 T/F 答案</button></div></div>
        <p class="selftest-hint">💡 先自己諗答案再睇：章尾「考試速攻」表嘅答案已模糊化，撳一下先顯示（active recall）。</p></div>
        <article class="card prose">${D.notes[tid]}</article>
        <div class="card row" style="justify-content:space-between">
          ${prev ? `<a class="btn" href="#/notes/${prev.id}">◀ ${esc(prev.code)}</a>` : '<span></span>'}
          <a class="btn primary big" href="#/quiz/topic/${tid}">讀完？即刻做 15 題 ▶</a>
          ${next ? `<a class="btn" href="#/notes/${next.id}">${esc(next.code)} ▶</a>` : '<span></span>'}</div></div></div>`;
    wireToc();
    wireSelfTest(app);
    let shown = false;
    $('#revealAll').onclick = () => { shown = !shown; $$('table.selftest td').forEach((td) => td.classList.toggle('shown', shown)); };
    if (pendingFind && pendingFind.where === tid) jumpToHit(pendingFind.k);
    pendingFind = null;
  }
  const BLOCKS = 'h1,h2,h3,h4,p,li,td,th,blockquote,pre';
  const blocksOf = (root) => $$(BLOCKS, root).filter((el) => !(el.tagName === 'LI' && el.querySelector('p')) && !(el.tagName === 'BLOCKQUOTE' && el.querySelector('p')));
  function jumpToHit(k) {
    const el = blocksOf($('article.prose'))[k];
    if (!el) return;
    setTimeout(() => {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.style.transition = 'background .3s'; el.style.background = 'var(--warn-soft)';
      if (el.tagName === 'TD') el.classList.add('shown');
      setTimeout(() => { el.style.background = ''; }, 2500);
    }, 60);
  }

  // ---------- search ----------
  let SIDX = null;
  function buildIndex() {
    SIDX = [];
    const add = (where, html, label) => {
      const div = document.createElement('div');
      div.innerHTML = html;
      blocksOf(div).forEach((el, k) => SIDX.push({ where, k, label, text: el.textContent }));
    };
    D.topics.forEach((t) => add(t.id, D.notes[t.id], t.code + ' ' + t.name));
    add('cheat', D.pages.cheat || '', '⚡ 速記表');
    add('confuse', D.pages.confuse || '', '🔀 易混淆');
  }
  function search(term) {
    term = (term || '').trim();
    $('#searchInput').value = term;
    if (!term) { app.innerHTML = '<h1>🔎 搜尋</h1><p class="muted">喺上面輸入關鍵字。</p>'; return; }
    if (!SIDX) buildIndex();
    const lc = term.toLowerCase();
    const mark = (s) => esc(s).replace(new RegExp(esc(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), (m) => `<mark>${m}</mark>`);
    const snip = (s) => { const i = s.toLowerCase().indexOf(lc); const a = Math.max(0, i - 40); return (a ? '…' : '') + s.slice(a, i + lc.length + 90) + (i + lc.length + 90 < s.length ? '…' : ''); };
    const hits = SIDX.filter((x) => x.text.toLowerCase().includes(lc)).slice(0, 80);
    const qh = QS.filter((q) => (q.q + ' ' + (q.opts || []).join(' ') + ' ' + q.exp).replace(/<[^>]+>/g, '').toLowerCase().includes(lc)).slice(0, 40);
    app.innerHTML = `<h1>🔎「${esc(term)}」</h1>
      <div class="card"><h2 style="margin-top:0">筆記（${hits.length}${hits.length === 80 ? '+' : ''}）</h2>
      ${hits.map((h, i) => `<div class="hit"><span class="pill">${esc(h.label)}</span> ${mark(snip(h.text))} <a href="javascript:void 0" data-hit="${i}" class="small">前往 →</a></div>`).join('') || '<p class="muted">冇結果</p>'}</div>
      <div class="card"><h2 style="margin-top:0">題目（${qh.length}）</h2>
      ${qh.map((q) => `<div class="hit">${pill(q.topic)} ${typePill(q)} ${q.q}<div class="small"><b>答案：</b>${q.type === 'tf' ? (q.ans === 0 ? '正確 T' : '錯誤 F') : q.opts[q.ans]}${q.exp ? ' — ' + q.exp : ''}</div></div>`).join('') || '<p class="muted">冇結果</p>'}</div>`;
    $$('[data-hit]').forEach((a) => a.addEventListener('click', () => {
      const h = hits[+a.dataset.hit];
      pendingFind = h;
      location.hash = h.where === 'cheat' || h.where === 'confuse' ? '#/' + h.where : '#/notes/' + h.where;
    }));
  }

  // ---------- practice quiz ----------
  let sess = null;
  function quiz(a, b) {
    if (a === 'topic' && T[b]) return startQuiz({ topics: [b], type: 'all', count: 15, mode: 'smart', title: `✍️ ${T[b].code} ${T[b].name}` });
    if (a === 'pre') return startQuiz({ topics: TIDS, type: 'all', count: 20, mode: 'unseen', noProof: true, title: '🎯 診斷測驗 Pretest' });
    if (a === 'proof') return startQuiz({ topics: ['f43'], type: 'proof', count: 10, mode: 'smart', title: '🧮 Proof 判斷題（建議用紙筆做）' });
    if (a === 'wrong') {
      const ids = QS.filter((q) => isWrongNow(S.q[q.id])).map((q) => q.id);
      if (!ids.length) { toast('錯題本係空嘅 👍'); return renderSetup(); }
      return startQuiz({ ids: shuffle(ids), title: '❌ 重做錯題', mode: 'wrong' });
    }
    if (a === 'run' && sess) return renderQ();
    renderSetup();
  }
  function renderSetup() {
    const st = Object.assign({ topics: TIDS, type: 'all', count: 20, mode: 'smart' }, S.settings.quiz || {});
    const tchk = (mod) => D.topics.filter((t) => t.mod === mod).map((t) => `<label class="chk"><input type="checkbox" name="t" value="${t.id}" ${st.topics.includes(t.id) ? 'checked' : ''}> ${pill(t.id)} ${esc(t.name)} <span class="muted small">(${QS.filter((q) => q.topic === t.id).length})</span></label>`).join('<br>');
    app.innerHTML = `<h1>✍️ 練習 Practice</h1>
      <p class="muted">做題（retrieval practice）係研究證實最有效嘅溫書方法；🧠 智能模式會<b>混合唔同課題</b>（interleaving）、錯題優先，答錯嘅題目會喺幾題之後自動再出現。快捷鍵：<span class="kbd">1</span>–<span class="kbd">4</span>/<span class="kbd">A</span>–<span class="kbd">D</span> 揀答案、<span class="kbd">T</span>/<span class="kbd">F</span> 判斷題、<span class="kbd">Enter</span> 下一題。</p>
      <div class="row" style="margin-bottom:1rem"><a class="btn primary" href="#/quiz/pre">🎯 診斷測驗（20 題）</a><a class="btn" href="#/quiz/wrong">❌ 重做錯題</a><a class="btn" href="#/quiz/proof">🧮 Proof 判斷題</a></div>
      <form class="card setup" id="qsetup">
        <fieldset><legend>課題 Topics</legend>
          <div class="row small" style="margin-bottom:.4rem"><button type="button" class="btn small" data-sel="all">全選</button><button type="button" class="btn small" data-sel="none">全不選</button>${MODS.map((m) => `<button type="button" class="btn small" data-sel="${m}">只揀 M${m}</button>`).join('')}</div>
          ${MODS.map((m) => `<b class="small">Module ${m}</b><br>${tchk(m)}`).join('<br>')}
        </fieldset>
        <fieldset><legend>題型</legend>${seg('type', [['all', '全部'], ['mc', 'MC 多項選擇'], ['tf', 'T/F 判斷'], ['proof', '🧮 Proof 判斷']], st.type)}</fieldset>
        <fieldset><legend>題數</legend>${seg('count', [[10, '10'], [20, '20'], [30, '30'], [50, '50'], [9999, '全部']], st.count)}</fieldset>
        <fieldset><legend>模式</legend>${seg('mode', [['smart', '🧠 智能（錯題＋未做優先）'], ['random', '🎲 隨機'], ['unseen', '🆕 未做過'], ['wrong', '❌ 只做錯題']], st.mode)}</fieldset>
        <button class="btn primary big" type="submit">開始 ▶</button>
      </form>`;
    const f = $('#qsetup');
    $$('[data-sel]', f).forEach((b) => b.addEventListener('click', () => {
      const v = b.dataset.sel;
      $$('input[name=t]', f).forEach((c) => { c.checked = v === 'all' ? true : v === 'none' ? false : T[c.value].mod === +v; });
    }));
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const o = { topics: $$('input[name=t]:checked', f).map((c) => c.value), type: f.type.value, count: +f.count.value, mode: f.mode.value };
      if (!o.topics.length) { toast('揀最少一個課題'); return; }
      S.settings.quiz = o; save();
      startQuiz(o);
    });
  }
  function interleave(arr, keyOf) {
    keyOf = keyOf || ((x) => x.topic);
    arr = shuffle(arr);
    for (let i = 1; i < arr.length; i++) {
      if (keyOf(arr[i]) !== keyOf(arr[i - 1])) continue;
      const j = arr.findIndex((x, k) => k > i && keyOf(x) !== keyOf(arr[i - 1]));
      if (j > 0) [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  function pickSmart(pool, n, mode) {
    if (mode === 'random') return shuffle(pool).slice(0, n);
    const scored = pool.map((q) => {
      const st = S.q[q.id];
      const p = !st ? 2 : isWrongNow(st) ? 3 : 1 - Math.min(st.k, 4) * 0.2;
      return { q, p: p + Math.random() * 0.9 };
    });
    scored.sort((x, y) => y.p - x.p);
    return interleave(scored.slice(0, n).map((x) => x.q));
  }
  function startQuiz(o) {
    let ids = o.ids;
    if (!ids) {
      let pool = QS.filter((q) => o.topics.includes(q.topic) && (o.type === 'all' || (o.type === 'proof' ? !!q.proof : q.type === o.type)));
      if (o.noProof) pool = pool.filter((q) => !q.proof);
      if (o.mode === 'wrong') pool = pool.filter((q) => isWrongNow(S.q[q.id]));
      if (o.mode === 'unseen') { const un = pool.filter((q) => !S.q[q.id]); if (un.length) pool = un; }
      if (!pool.length) { toast(o.mode === 'wrong' ? '呢個範圍冇錯題 👍' : '冇符合條件嘅題目'); return renderSetup(); }
      ids = pickSmart(pool, Math.min(o.count, pool.length), o.mode).map((q) => q.id);
    }
    sess = { title: o.title || '✍️ 練習', list: ids.slice(), i: 0, orders: {}, attempted: {}, requeued: {}, done: 0, correct: 0, wrongIds: [], cur: null };
    if (location.hash === '#/quiz/run') renderQ(); else location.hash = '#/quiz/run';
  }
  function renderQ() {
    if (!sess) return renderSetup();
    if (sess.i >= sess.list.length) return renderEnd();
    const id = sess.list[sess.i], q = QBY[id];
    if (!q) { sess.i++; return renderQ(); }
    sess.cur = null;
    const order = q.type === 'tf' ? [0, 1] : (sess.orders[sess.i] = sess.orders[sess.i] || optOrder(q));
    const labels = q.type === 'tf' ? ['⭕ 正確 True', '❌ 錯誤 False'] : order.map((k) => q.opts[k]);
    const keys = q.type === 'tf' ? ['T', 'F'] : ['A', 'B', 'C', 'D', 'E'];
    const again = sess.attempted[id];
    const uniq = new Set(sess.list).size;
    app.innerHTML = `<div class="qbox">
      <div class="qhead"><b>${esc(sess.title)}</b><span class="muted small">第 ${sess.i + 1} / ${sess.list.length} 題 · 首答啱 ${sess.correct}/${sess.done}</span></div>
      <div class="progress"><i style="width:${pct(sess.done, uniq)}%"></i></div>
      <div class="card">
        <div class="row">${pill(q.topic)} ${typePill(q)} ${again ? '<span class="pill lec">🔁 再試</span>' : ''}</div>
        <div class="qtext">${q.q}</div>
        ${q.proof ? '<div class="small muted" style="margin:-.5rem 0 .8rem">📝 建議喺紙上做：假設主項 → 推被迫真值（Truth-value／Step）→ 有冇矛盾，先答。</div>' : ''}
        <div class="opts ${q.type === 'tf' ? 'tfopts' : ''}">${labels.map((l, i) => `<button class="opt" data-orig="${order[i]}"><span class="key">${keys[i]}</span><span>${l}</span></button>`).join('')}</div>
        <div id="fb"></div>
      </div>
      <div class="sticky-actions"><button class="btn" id="quitBtn">結束</button><button class="btn primary big" id="nextBtn" style="display:none">下一題 ▶</button></div></div>`;
    $$('.opt').forEach((b) => b.addEventListener('click', () => answerQ(+b.dataset.orig)));
    $('#nextBtn').onclick = nextQ;
    $('#quitBtn').onclick = () => { sess.list = sess.list.slice(0, sess.i + (sess.cur ? 1 : 0)); renderEnd(); };
    onKey = (e) => {
      if (!sess.cur) {
        const idx = keyIndex(e, q.type, labels.length);
        if (idx >= 0) { e.preventDefault(); answerQ(order[idx]); }
      } else if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); nextQ(); }
    };
  }
  function answerQ(orig) {
    if (!sess || sess.cur) return;
    const id = sess.list[sess.i], q = QBY[id];
    const ok = orig === q.ans;
    sess.cur = { orig, ok };
    record(id, ok);
    if (!sess.attempted[id]) { sess.attempted[id] = true; sess.done++; if (ok) sess.correct++; else sess.wrongIds.push(id); }
    if (!ok && !sess.requeued[id]) { sess.requeued[id] = true; sess.list.splice(Math.min(sess.list.length, sess.i + 4), 0, id); }
    $$('.opt').forEach((b) => {
      b.disabled = true;
      const o = +b.dataset.orig;
      if (o === q.ans) b.classList.add('correct');
      else if (o === orig) b.classList.add('wrong');
    });
    const right = q.type === 'tf' ? (q.ans === 0 ? '正確 True' : '錯誤 False') : q.opts[q.ans];
    $('#fb').innerHTML = `<div class="feedback ${ok ? 'ok' : 'bad'}">
      <div class="verdict">${ok ? '✅ 答啱！' : '❌ 答錯——呢題會喺幾題之後再出現'}</div>
      ${ok ? '' : `<div>正確答案：<b>${right}</b></div>`}
      ${q.exp ? `<div style="margin-top:.3rem">💡 ${q.exp}</div>` : ''}
      <div class="small muted" style="margin-top:.4rem">${esc(T[q.topic].code)} ${esc(T[q.topic].name)} · <a href="#/notes/${q.topic}">睇返筆記</a></div></div>`;
    $('#nextBtn').style.display = '';
    $('#nextBtn').focus({ preventScroll: true });
  }
  function nextQ() { if (!sess || !sess.cur) return; sess.i++; renderQ(); window.scrollTo(0, 0); }
  function renderEnd() {
    onKey = null;
    const s = sess;
    const wl = s.wrongIds.map((id) => QBY[id]).filter(Boolean);
    app.innerHTML = `<div class="qbox"><div class="card"><h1>🏁 完成：${esc(s.title)}</h1>
      <div class="stat">${s.done ? pct(s.correct, s.done) : 0}%</div><div class="muted">首次作答答啱 ${s.correct} / ${s.done} 題</div>
      <div class="row" style="margin-top:1rem">${wl.length ? '<button class="btn primary" id="redoBtn">🔁 即刻重做今輪錯題</button>' : ''}<a class="btn" href="#/quiz">新一輪</a><a class="btn" href="#/home">返首頁</a></div></div>
      ${wl.length ? `<div class="card"><h2 style="margin-top:0">今輪錯題（${wl.length}）</h2>${wl.map((q) => reviewHtml(q, null)).join('')}</div>` : '<div class="card">全中 🎉 好嘢！試吓模擬考或者揀第二個課題。</div>'}</div>`;
    const r = $('#redoBtn');
    if (r) r.onclick = () => startQuiz({ ids: shuffle(s.wrongIds), title: '🔁 重做錯題', mode: 'wrong' });
  }
  function reviewHtml(q, mine, num) {
    const lab = (k) => (q.type === 'tf' ? (k === 0 ? '正確 True' : '錯誤 False') : q.opts[k]);
    const opts = q.type === 'tf' ? [0, 1] : q.opts.map((_, k) => k);
    return `<div class="review-item"><div class="row">${num ? `<b>${num}.</b>` : ''}${pill(q.topic)} ${typePill(q)}</div>
      <div style="margin:.3rem 0;font-weight:600">${q.q}</div>
      ${q.type === 'mc' ? `<ol type="A" class="small" style="margin:.2rem 0 .4rem">${opts.map((k) => `<li ${k === q.ans ? 'style="color:var(--ok);font-weight:700"' : ''}>${lab(k)}${k === q.ans ? ' ✔' : ''}${mine === k && k !== q.ans ? ' <span style="color:var(--bad)">← 你揀</span>' : ''}</li>`).join('')}</ol>` : ''}
      ${mine !== null && mine !== undefined ? `<div class="small mine ${mine === q.ans ? 'ok' : 'bad'}">你答：${lab(mine)}</div>` : ''}
      ${q.type === 'tf' ? `<div class="small"><b>答案：${lab(q.ans)}</b></div>` : ''}
      ${q.exp ? `<div class="small">💡 ${q.exp}</div>` : ''}</div>`;
  }

  // ---------- mock exam ----------
  let examTimer = null;
  function exam(a) {
    if (S.active && !S.active.submitted) return renderExam();
    if (a === 'result' && S.lastResult) return renderResult(S.lastResult);
    renderExamSetup();
  }
  function renderExamSetup() {
    const hist = S.exams.slice(-8).reverse();
    app.innerHTML = `<h1>⏱️ 模擬考 Mock Exam</h1>
      <p class="muted">仿真 final：<b>Part A True/False → Part B MC → Part C Proof of validity</b>。期間<b>唔會</b>顯示答案或課題（要自己認出係邊個概念）；Part C 要<b>用紙筆</b>寫晒簡捷法表格先揀 T/F。交卷後先有詳細解釋同完整證明。練習同真考試格式一致，效果最好。</p>
      <form class="card setup" id="esetup">
        <fieldset><legend>Part A＋B 題數（T/F＋MC）</legend>${seg('n', [[20, '20'], [30, '30'], [40, '40']], 30)}</fieldset>
        <fieldset><legend>Part C Proof 題數</legend>${seg('np', [[0, '0'], [3, '3'], [4, '4'], [5, '5']], 4)}</fieldset>
        <fieldset><legend>時間（分鐘）</legend>${seg('min', [[40, '40'], [60, '60'], [80, '80']], 80)}</fieldset>
        <fieldset><legend>範圍</legend>${seg('scope', [['all', 'Module 4–6'], ['4', '只 M4'], ['5', '只 M5'], ['6', '只 M6']], 'all')}</fieldset>
        <button class="btn primary big" type="submit">開始考試 ▶</button>
      </form>
      ${hist.length ? `<div class="card"><h2 style="margin-top:0">過往成績</h2>${hist.map((h) => `<div class="topicrow"><div>${new Date(h.at).toLocaleString('zh-HK')}</div><div><div class="bar ok"><i style="width:${pct(h.correct, h.n)}%"></i></div></div><b>${h.correct}/${h.n}（${pct(h.correct, h.n)}%）</b></div>`).join('')}
        ${S.lastResult ? '<a class="btn" href="#/exam/result" style="margin-top:.6rem">睇上次詳細結果</a>' : ''}</div>` : ''}`;
    $('#esetup').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      startExam(+f.n.value, +f.min.value, f.scope.value, +f.np.value);
    });
  }
  function roundRobin(pool, n) {
    const by = {};
    for (const q of shuffle(pool)) (by[q.topic] = by[q.topic] || []).push(q);
    const out = [];
    const keys = Object.keys(by);
    while (out.length < n && keys.some((k) => by[k].length)) {
      for (const k of shuffle(keys)) if (by[k].length && out.length < n) out.push(by[k].pop());
    }
    return out;
  }
  function startExam(n, min, scope, nProof) {
    const pool = QS.filter((q) => scope === 'all' || T[q.topic].mod === +scope);
    const plain = pool.filter((q) => !q.proof);
    const tf = roundRobin(plain.filter((q) => q.type === 'tf'), Math.round(n * 0.45));
    const mc = roundRobin(plain.filter((q) => q.type === 'mc'), n - tf.length);
    const pf = [];
    const seenF = new Set();
    if (scope === 'all' || scope === '4') {
      for (const q of shuffle(pool.filter((x) => x.proof))) {
        if (pf.length >= nProof) break;
        if (seenF.has(q.proof.f)) continue;
        seenF.add(q.proof.f);
        pf.push(q);
      }
    }
    const list = [...shuffle(tf), ...shuffle(mc), ...pf];
    S.active = { ids: list.map((q) => q.id), orders: list.map(optOrder), parts: [tf.length, mc.length, pf.length], ans: {}, flags: {}, cur: 0, start: Date.now(), dur: min * 60000, submitted: false };
    save();
    renderExam();
  }
  const partOf = (A, i) => (i < A.parts[0] ? 0 : i < A.parts[0] + A.parts[1] ? 1 : 2);
  const PART_NAME = ['Part A：True / False', 'Part B：Multiple Choice', 'Part C：Proof of validity'];
  function renderExam() {
    clearInterval(examTimer);
    const A = S.active;
    const q = QBY[A.ids[A.cur]];
    const order = A.orders[A.cur];
    const keys = q.type === 'tf' ? ['T', 'F'] : ['A', 'B', 'C', 'D', 'E'];
    const labels = q.type === 'tf' ? ['⭕ 正確 True', '❌ 錯誤 False'] : order.map((k) => q.opts[k]);
    const part = partOf(A, A.cur);
    // In the exam the proof questions must not leak the bank label or the trainer link.
    const qtext = q.proof ? q.q.replace(/<span class="src-tag">[\s\S]*?<\/span>/, '') : q.q;
    app.innerHTML = `<div class="exam-top"><div><b>⏱️ 模擬考</b> <span class="muted small">${PART_NAME[part]} · 第 ${A.cur + 1}/${A.ids.length} 題 · 已答 ${Object.keys(A.ans).length}</span></div>
        <div class="timer" id="timer">--:--</div><button class="btn primary" id="submitBtn">交卷</button></div>
      <div class="card qbox"><div class="row">${q.type === 'tf' ? '<span class="pill tf">T/F</span>' : '<span class="pill">MC</span>'}${q.proof ? ' <span class="pill pf">🧮 Proof</span>' : ''}${A.flags[A.cur] ? ' <span class="pill lec">🚩</span>' : ''}</div>
        <div class="qtext">${A.cur + 1}. ${qtext}</div>
        ${q.proof ? '<div class="note-box">📝 Part C：喺紙上用簡捷法（或者 2 個變量用真值表）寫晒 <b>Truth-value 行＋Step 行</b>、圈出矛盾、寫埋結論句，先揀 T/F。建議每題 ≤ 6–8 分鐘。</div>' : ''}
        <div class="opts ${q.type === 'tf' ? 'tfopts' : ''}">${labels.map((l, i) => `<button class="opt ${A.ans[A.cur] === order[i] ? 'picked' : ''}" data-orig="${order[i]}"><span class="key">${keys[i]}</span><span>${l}</span></button>`).join('')}</div>
        <div class="row" style="margin-top:1rem;justify-content:space-between"><button class="btn" id="prevBtn" ${A.cur === 0 ? 'disabled' : ''}>◀ 上一題</button>
        <button class="btn" id="flagBtn">${A.flags[A.cur] ? '🚩 取消標記' : '🏳️ 標記（遲啲再睇）'}</button>
        <button class="btn primary" id="nextBtn" ${A.cur === A.ids.length - 1 ? 'disabled' : ''}>下一題 ▶</button></div></div>
      <div class="card"><div class="small muted" style="margin-bottom:.4rem">題目導航（藍＝已答、黃＝標記）</div>${[0, 1, 2].filter((p) => A.parts[p]).map((p) => `<div class="small" style="margin:.3rem 0 .2rem"><b>${PART_NAME[p]}</b></div><div class="qgrid">${A.ids.map((_, i) => i).filter((i) => partOf(A, i) === p).map((i) => `<button data-go="${i}" class="${A.ans[i] !== undefined ? 'ans' : ''} ${A.flags[i] ? 'flag' : ''} ${i === A.cur ? 'cur' : ''}">${i + 1}</button>`).join('')}</div>`).join('')}</div>`;
    const go = (i) => { A.cur = Math.max(0, Math.min(A.ids.length - 1, i)); save(); renderExam(); window.scrollTo(0, 0); };
    const choose = (orig) => { A.ans[A.cur] = orig; save(); if (A.cur < A.ids.length - 1) setTimeout(() => go(A.cur + 1), 180); else renderExam(); };
    $$('.opt').forEach((b) => b.addEventListener('click', () => choose(+b.dataset.orig)));
    $('#prevBtn').onclick = () => go(A.cur - 1);
    $('#nextBtn').onclick = () => go(A.cur + 1);
    $('#flagBtn').onclick = () => { A.flags[A.cur] = !A.flags[A.cur]; save(); renderExam(); };
    $$('[data-go]').forEach((b) => b.addEventListener('click', () => go(+b.dataset.go)));
    $('#submitBtn').onclick = () => submitExam(false);
    onKey = (e) => {
      const idx = keyIndex(e, q.type, labels.length);
      if (idx >= 0) { e.preventDefault(); choose(order[idx]); }
      else if (e.key === 'ArrowRight') go(A.cur + 1);
      else if (e.key === 'ArrowLeft') go(A.cur - 1);
    };
    const tick = () => {
      const ms = A.start + A.dur - Date.now();
      const el = $('#timer');
      if (ms <= 0) { submitExam(true); return; }
      if (el) { const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000); el.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`; el.classList.toggle('low', ms < 5 * 60000); }
    };
    tick();
    examTimer = setInterval(tick, 1000);
    cleanup = () => clearInterval(examTimer);
  }
  function submitExam(auto) {
    const A = S.active;
    if (!A || A.submitted) return;
    if (!auto) {
      const un = A.ids.length - Object.keys(A.ans).length;
      if (!confirm(`確定交卷？${un ? `仲有 ${un} 題未答。` : ''}`)) return;
    }
    clearInterval(examTimer);
    const end = Date.now();
    let correct = 0;
    const per = {};
    const parts = [0, 1, 2].map(() => ({ n: 0, c: 0 }));
    A.ids.forEach((id, i) => {
      const q = QBY[id];
      if (!q) return;
      const ok = A.ans[i] === q.ans;
      if (ok) correct++;
      per[q.topic] = per[q.topic] || { n: 0, c: 0 };
      per[q.topic].n++;
      if (ok) per[q.topic].c++;
      const p = parts[partOf(A, i)];
      p.n++; if (ok) p.c++;
      record(id, ok);
    });
    const res = { at: end, n: A.ids.length, correct, used: Math.min(end - A.start, A.dur), per, parts, ids: A.ids, ans: A.ans, auto };
    S.exams.push({ at: end, n: res.n, correct, used: res.used });
    S.lastResult = res;
    S.active = null;
    save();
    if (auto) toast('時間到，已自動交卷');
    if (location.hash === '#/exam/result') renderResult(res); else location.hash = '#/exam/result';
  }
  function renderResult(res) {
    const mins = Math.round(res.used / 60000);
    const per = Object.entries(res.per).sort((a, b) => TIDS.indexOf(a[0]) - TIDS.indexOf(b[0]));
    const parts = (res.parts || []).map((p, i) => (p.n ? `<span class="pill">${PART_NAME[i].split('：')[0]}　${p.c}/${p.n}</span>` : '')).join(' ');
    app.innerHTML = `<div class="card"><h1>📊 模擬考結果</h1><div class="stat">${pct(res.correct, res.n)}%</div>
      <div class="muted">${res.correct} / ${res.n} 題 · 用時 ${mins} 分鐘${res.auto ? '（時間到自動交卷）' : ''}</div><div class="row" style="margin-top:.4rem">${parts}</div>
      <div class="row" style="margin-top:.8rem"><a class="btn primary" href="#/quiz/wrong">❌ 重做錯題</a><button class="btn" id="newExam">再考一次</button><a class="btn" href="#/home">返首頁</a></div></div>
      <div class="card"><h2 style="margin-top:0">各課題表現（最弱嗰啲要返去睇筆記）</h2>${per.map(([t, v]) => `<div class="topicrow"><div>${pill(t)} <a href="#/notes/${t}">${esc(T[t].name)}</a></div><div class="bar ${pct(v.c, v.n) < 60 ? 'bad' : 'ok'}"><i style="width:${pct(v.c, v.n)}%"></i></div><b>${v.c}/${v.n}</b></div>`).join('')}</div>
      <div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">逐題檢討</h2><div class="seg"><label><input type="radio" name="rv" value="wrong" checked>只睇錯題</label><label><input type="radio" name="rv" value="all">全部</label></div></div><div id="rvList"></div></div>`;
    const draw = (mode) => {
      $('#rvList').innerHTML = res.ids.map((id, i) => ({ q: QBY[id], mine: res.ans[i], i })).filter((x) => x.q && (mode === 'all' || x.mine !== x.q.ans))
        .map((x) => reviewHtml(x.q, x.mine === undefined ? null : x.mine, x.i + 1) + (x.mine === undefined ? '<div class="small" style="color:var(--bad)">（未作答）</div>' : '')).join('') || '<p>全中！🎉</p>';
    };
    draw('wrong');
    $$('input[name=rv]').forEach((r) => r.addEventListener('change', () => draw(r.value)));
    $('#newExam').onclick = () => renderExamSetup();
  }

  // ---------- flashcards (Leitner boxes 1-5) ----------
  let cs = null;
  function cards(a) {
    if (a === 'run' && cs) return renderCard();
    renderCardSetup();
  }
  function renderCardSetup() {
    const boxes = [0, 1, 2, 3, 4, 5].map((b) => D.cards.filter((c) => (S.c[c.id] || 0) === b).length);
    const tchk = D.topics.map((t) => `<label class="chk"><input type="checkbox" name="t" value="${t.id}" checked> ${pill(t.id)} ${esc(t.name)} <span class="muted small">(${D.cards.filter((c) => c.topic === t.id).length})</span></label>`).join('<br>');
    app.innerHTML = `<h1>🃏 閃卡 Flashcards</h1>
      <p class="muted">睇正面 → <b>喺心入面講出答案</b> → 先揭開對答案（主動回憶，唔係被動睇）。唔記得嘅卡會喺幾張之後再出現；記得嘅升盒，盒數越高越少出現（Leitner system）。閃卡只係輔助——<b>主力係做題同訓練器</b>。快捷鍵：<span class="kbd">Space</span> 揭卡、<span class="kbd">1</span>/<span class="kbd">2</span>/<span class="kbd">3</span> 評分。</p>
      <div class="card"><div class="boxes">${boxes.map((n, b) => `<span>${b === 0 ? '未溫' : '盒 ' + b} : <b>${n}</b></span>`).join('')}</div></div>
      <form class="card setup" id="csetup"><fieldset><legend>課題</legend>${tchk}</fieldset>
        <fieldset><legend>範圍</legend><label class="chk"><input type="checkbox" name="weak" checked> 只溫未熟（盒 &lt; 3）</label></fieldset>
        <fieldset><legend>張數</legend><div class="seg">${[[20, '20'], [40, '40'], [999, '全部']].map(([v, l], i) => `<label><input type="radio" name="n" value="${v}" ${i === 0 ? 'checked' : ''}>${l}</label>`).join('')}</div></fieldset>
        <button class="btn primary big" type="submit">開始 ▶</button></form>`;
    $('#csetup').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      const topics = $$('input[name=t]:checked', f).map((c) => c.value);
      let pool = D.cards.filter((c) => topics.includes(c.topic));
      if (f.weak.checked) pool = pool.filter((c) => (S.c[c.id] || 0) < 3);
      if (!pool.length) { toast('呢個範圍全部已熟 👍（剔走「只溫未熟」可以再溫）'); return; }
      pool = shuffle(pool).sort((x, y) => (S.c[x.id] || 0) - (S.c[y.id] || 0)).slice(0, +f.n.value);
      cs = { list: interleave(pool).map((c) => c.id), i: 0, flipped: false, re: {}, n: { 1: 0, 2: 0, 3: 0 } };
      if (location.hash === '#/cards/run') renderCard(); else location.hash = '#/cards/run';
    });
  }
  function renderCard() {
    if (cs.i >= cs.list.length) {
      onKey = null;
      app.innerHTML = `<div class="card qbox"><h1>🏁 閃卡完成</h1><p>😵 唔記得 ${cs.n[1]} · 🙂 記得 ${cs.n[2]} · 😎 好熟 ${cs.n[3]}</p>
        <div class="row"><a class="btn primary" href="#/cards">再嚟一輪</a><a class="btn" href="#/quiz">去做題</a></div></div>`;
      return;
    }
    const c = CBY[cs.list[cs.i]];
    const box = S.c[c.id] || 0;
    app.innerHTML = `<div class="qbox"><div class="qhead"><b>🃏 閃卡</b><span class="muted small">${cs.i + 1} / ${cs.list.length} · ${box ? '盒 ' + box : '新卡'}</span></div>
      <div class="progress"><i style="width:${pct(cs.i, cs.list.length)}%"></i></div>
      <div class="flash ${cs.flipped ? 'flipped' : ''}" id="flash"><div class="flash-inner">
        <div class="flash-face front"><div>${pill(c.topic)}</div><div style="margin-top:.6rem">${c.front}</div><div class="small muted" style="margin-top:1rem">（撳一下或者 Space 揭開）</div></div>
        <div class="flash-face back prose">${c.back}</div></div></div>
      <div class="row" style="justify-content:center;margin-top:1rem" id="grades">${cs.flipped ? `
        <button class="btn" data-g="1">😵 唔記得 <span class="kbd">1</span></button>
        <button class="btn" data-g="2">🙂 記得 <span class="kbd">2</span></button>
        <button class="btn primary" data-g="3">😎 好熟 <span class="kbd">3</span></button>` : '<button class="btn primary big" id="flipBtn">揭開 ↻</button>'}</div></div>`;
    const flip = () => { cs.flipped = true; renderCard(); };
    $('#flash').addEventListener('click', () => { if (!cs.flipped) flip(); });
    const fb = $('#flipBtn'); if (fb) fb.onclick = flip;
    $$('[data-g]').forEach((b) => b.addEventListener('click', () => gradeCard(+b.dataset.g)));
    onKey = (e) => {
      if (!cs.flipped && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); flip(); }
      else if (cs.flipped && '123'.includes(e.key)) { e.preventDefault(); gradeCard(+e.key); }
    };
  }
  function gradeCard(g) {
    const id = cs.list[cs.i];
    let b = S.c[id] || 0;
    if (g === 1) { b = 1; if (!cs.re[id]) { cs.re[id] = 1; cs.list.splice(Math.min(cs.list.length, cs.i + 4), 0, id); } }
    else b = Math.min(5, Math.max(b, 1) + (g === 3 ? 2 : 1));
    S.c[id] = b;
    cs.n[g]++;
    save();
    cs.i++;
    cs.flipped = false;
    renderCard();
  }

  // ---------- wrong book ----------
  function wrong() {
    const items = QS.filter((q) => isWrongNow(S.q[q.id]));
    const fixed = QS.filter((q) => S.q[q.id] && S.q[q.id].w > 0 && !isWrongNow(S.q[q.id])).length;
    const groups = D.topics.map((t) => ({ t, qs: items.filter((q) => q.topic === t.id) })).filter((g) => g.qs.length);
    app.innerHTML = `<h1>❌ 錯題本</h1>
      <p class="muted">答錯過、而未試過<b>連續答啱兩次</b>嘅題目會留喺度。考試前最有效率嘅溫習 = 重做呢度嘅題目。已攻克：${fixed} 題。（訓練器嘅記錄另計，見各訓練器頁面。）</p>
      <div class="row" style="margin-bottom:1rem"><a class="btn primary big" href="#/quiz/wrong">🔁 重做全部錯題（${items.length}）</a></div>
      ${groups.map((g) => `<div class="card"><h2 style="margin-top:0">${pill(g.t.id)} ${esc(g.t.name)}（${g.qs.length}）</h2>${g.qs.map((q) => reviewHtml(q, null)).join('')}</div>`).join('') || '<div class="card">暫時冇錯題 👍 去<a href="#/quiz">做多啲題</a>先！</div>'}`;
  }

  // =====================================================================
  // 🧮 Proof-of-validity trainer (shortcut method, official layout)
  // =====================================================================
  const CLAIMS = ['valid', 'invalid', 'taut', 'contra', 'contin'];
  const GROUP_ZH = { sample: '⭐ Sample Questions for the Final（官方答案）', optional: '✏️ Optional Class 練習 O1–O6', slides: '📽️ Lecture slides 例子', handout: '📄 Handout Part 1', classic: '🧩 經典形式／似是而非（加操）' };
  const claimAnswer = (kind, claim) => ({ valid: kind === 'taut', taut: kind === 'taut', invalid: kind !== 'taut', contra: kind === 'contra', contin: kind === 'contin' }[claim]);
  const ASSUME = { valid: '0', taut: '0', invalid: '0', contra: '1', contin: 'both' };
  const ASSUME_WHY = {
    valid: '講「對確」＝ 主項冇可能係 0 ⇒ 假設主項 = 0，睇吓會唔會<b>全部</b>矛盾。',
    taut: '講「恆真句」＝ 主項冇可能係 0 ⇒ 假設主項 = 0，睇吓會唔會<b>全部</b>矛盾。',
    invalid: '講「不對確」＝ 主項可以係 0 ⇒ 假設主項 = 0，睇吓搵唔搵到<b>冇矛盾</b>嘅填法。',
    contra: '講「矛盾句」＝ 主項冇可能係 1 ⇒ 假設主項 = <b>1</b>，睇吓會唔會全部矛盾。',
    contin: '講「適然句」＝ 主項有 0 又有 1 ⇒ 主項 = 0、主項 = 1 <b>兩邊都要</b>搵到冇矛盾嘅填法。',
  };
  const sty = () => S.settings.sym || 'slides';
  let PV = null;
  let proveFrom = 'new';
  function randomClaim(kind) {
    const wantTrue = Math.random() < 0.5;
    const pool = CLAIMS.filter((c) => claimAnswer(kind, c) === wantTrue);
    return pick(pool.length ? pool : CLAIMS);
  }
  function symToggle() {
    return `<div class="seg small" title="符號"><label><input type="radio" name="sym" value="slides" ${sty() === 'slides' ? 'checked' : ''}>&amp; V →（slides）</label><label><input type="radio" name="sym" value="copi" ${sty() === 'copi' ? 'checked' : ''}>· v ⊃（Copi）</label></div>`;
  }
  function wireSym(rerender) {
    $$('input[name=sym]').forEach((r) => r.addEventListener('change', () => { S.settings.sym = r.value; save(); rerender(); }));
  }
  function prove(a, b) {
    if (a === 'bank') return proveHome(b);
    if (a === 'random') return proveRandom(b || 'new', true);
    if (a) return proveLoad(a, CLAIMS.includes(b) ? b : null);
    proveHome();
  }
  function goProblem(src, claim, replace) {
    const h = '#/prove/' + encodeURIComponent(src) + '/' + claim;
    if (location.hash === h) proveLoad(src, claim);
    else if (replace) location.replace(h);
    else location.hash = h;
  }
  function newFormula() {
    const wantTaut = Math.random() < 0.4;
    for (let t = 0; t < 400; t++) {
      const R = L.rng((Date.now() + t * 7919 + Math.floor(Math.random() * 1e6)) >>> 0);
      const nv = R.next() < 0.3 ? 2 : R.next() < 0.8 ? 3 : 4;
      const src = L.randomFormula(R, ['p', 'q', 'r', 's'].slice(0, nv), R.next() < 0.5 ? 2 : 3);
      let f;
      try { f = L.parse(src); } catch (e) { continue; }
      if (f.vars.length < 2 || f.cells.length < 7 || f.cells.length > 19) continue;
      const s0 = L.solve(f, 0, { maxLeaves: 8 });
      if (s0.truncated || s0.cases.length > 4) continue;
      if (wantTaut && s0.possible && t < 300) continue;
      return src;
    }
    return pick(D.proofs).f;
  }
  function proveRandom(mode, replace) {
    proveFrom = mode;
    if (mode === 'bank' || mode === 'iff') {
      let pool = D.proofs;
      if (mode === 'iff') pool = pool.filter((p) => { try { return L.parse(p.f).root.t === 'iff'; } catch (e) { return false; } });
      const p = pick(pool);
      return goProblem(p.f, p.claim || randomClaim(p.kind), replace);
    }
    const src = newFormula();
    goProblem(src, randomClaim(L.classify(L.parse(src))), replace);
  }
  function proveHome(openGroup) {
    PV = null;
    const st = sty();
    const P0 = S.tr.prove;
    const item = (p) => {
      const enc = encodeURIComponent(p.f);
      const seen = P0.seen[p.f + '|' + (p.claim || '')];
      let disp;
      try { disp = L.formulaText(L.parse(p.f), st); } catch (e) { disp = p.f; }
      return `<a class="bank-item" href="#/prove/${enc}${p.claim ? '/' + p.claim : ''}"><span>${seen === 1 ? '✅' : seen === 0 ? '❌' : '◻️'}</span><span class="bl">${esc(p.label)}</span><span class="formula">${esc(disp)}</span>${p.claim ? `<span class="src-tag">講「${L.CLAIM_ZH[p.claim]}」</span>` : ''}</a>`;
    };
    const groups = Object.keys(GROUP_ZH);
    const open = openGroup && GROUP_ZH[openGroup] ? openGroup : 'sample';
    app.innerHTML = `<h1>🧮 Proof of Validity 訓練器（簡捷法）</h1>
      <div class="card">
        <p style="margin-top:0"><b>考試題型</b>：「<span class="formula">((p → q) &amp; p) → q</span> 這個論證形式是<b>對確／恆真句／不對確／矛盾句／適然句</b>」——判斷 T/F 並<b>寫出證明</b>（Truth-value 行＋Step 行＋結論句）。</p>
        <div class="ptable-wrap"><table class="mini">
          <tr><th>題目話佢係…</th><th>假設主項</th><th>全部 Case 矛盾 ⇒</th><th>有一個 Case 冇矛盾 ⇒</th></tr>
          <tr><td>對確／恆真句</td><td><b>0</b></td><td>T</td><td>F</td></tr>
          <tr><td>不對確</td><td><b>0</b></td><td>F</td><td>T</td></tr>
          <tr><td>矛盾句</td><td><b>1</b></td><td>T</td><td>F</td></tr>
          <tr><td>適然句</td><td><b>0 同 1 都試</b></td><td>任何一邊全矛盾 ⇒ F</td><td>兩邊都冇矛盾 ⇒ T</td></tr></table></div>
        <p class="small muted">學習次序（worked example → 自己做）：① ⭐ Sample Questions 用「逐步」睇示範，每撳下一步之前<b>先自己講出下一格填咩、點解</b> → ② ✏️ Optional O1–O6 用<b>紙筆</b>做完先對 → ③ 🎲 隨機新題，每條目標 ≤ 6 分鐘。</p>
        <div class="row"><button class="btn primary" id="rndNew">🎲 隨機新題</button><button class="btn" id="rndBank">🎲 題庫隨機</button><button class="btn" id="rndIff">🎲 ≡ 主項題（練 Case 1／2）</button>${symToggle()}</div>
        <div class="small muted" style="margin-top:.4rem">已做 ${P0.n} 題 · 答啱 ${P0.n ? pct(P0.ok, P0.n) + '%' : '—'}</div>
      </div>
      <form class="card" id="pvForm" autocomplete="off">
        <b>✍️ 自己輸入公式</b> <span class="small muted">（可以打 ~ &amp; V → ≡，或者 - &amp; v -&gt; = 都得；變量用細楷字母）</span>
        <div class="row" style="margin-top:.4rem"><input id="pvIn" class="formula-in" placeholder="((p → q) & p) → q" spellcheck="false">
          <select id="pvClaim">${CLAIMS.map((c) => `<option value="${c}">講「${L.CLAIM_ZH[c]}」</option>`).join('')}</select>
          <button class="btn primary" type="submit">開始 ▶</button></div>
        <div class="symkeys">${['~', '&', 'V', '→', '≡', '(', ')', 'p', 'q', 'r', 's'].map((k) => `<button type="button" data-k="${k}">${esc(k)}</button>`).join('')}<button type="button" data-k="⌫">⌫</button></div>
        <div id="pvPrev" class="small"></div>
      </form>
      ${groups.map((g) => `<details class="card bank" id="g-${g}" ${g === open ? 'open' : ''}><summary><b>${GROUP_ZH[g]}</b> <span class="muted small">(${D.proofs.filter((p) => p.group === g).length})</span></summary>${D.proofs.filter((p) => p.group === g).map(item).join('')}</details>`).join('')}`;
    $('#rndNew').onclick = () => proveRandom('new');
    $('#rndBank').onclick = () => proveRandom('bank');
    $('#rndIff').onclick = () => proveRandom('iff');
    wireSym(() => proveHome(openGroup));
    const inp = $('#pvIn');
    const preview = () => {
      const v = inp.value.trim();
      if (!v) { $('#pvPrev').textContent = ''; return; }
      try {
        const f = L.parse(v);
        $('#pvPrev').innerHTML = `解讀成：<span class="formula">${esc(L.formulaText(f, sty()))}</span> · 主項：<b>${esc(L.symOf(f.root, sty()))}</b> · ${f.vars.length} 個變量（真值表 ${1 << f.vars.length} 行）`;
      } catch (e) { $('#pvPrev').innerHTML = `<span style="color:var(--bad)">⚠️ ${esc(e.message)}</span>`; }
    };
    inp.addEventListener('input', preview);
    $$('.symkeys button').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.k;
      const s = inp.selectionStart ?? inp.value.length, e = inp.selectionEnd ?? inp.value.length;
      if (k === '⌫') {
        const from = s === e ? Math.max(0, s - 1) : s;
        inp.value = inp.value.slice(0, from) + inp.value.slice(e);
        inp.setSelectionRange(from, from);
      } else {
        const ins = /[&V→≡]/.test(k) ? ' ' + k + ' ' : k;
        inp.value = inp.value.slice(0, s) + ins + inp.value.slice(e);
        inp.setSelectionRange(s + ins.length, s + ins.length);
      }
      inp.focus();
      preview();
    }));
    $('#pvForm').addEventListener('submit', (e) => {
      e.preventDefault();
      try {
        const f = L.parse(inp.value.trim());
        if (f.vars.length > 6) throw new Error('最多 6 個變量');
        if (f.cells.length > 40) throw new Error('公式太長');
        proveFrom = 'new';
        goProblem(L.formulaText(f, 'slides'), $('#pvClaim').value);
      } catch (err) { toast('⚠️ ' + err.message); }
    });
    if (openGroup && GROUP_ZH[openGroup]) setTimeout(() => { const el = document.getElementById('g-' + openGroup); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
  }
  function proveLoad(src, claim) {
    let f;
    try { f = L.parse(src); } catch (e) { toast('公式有問題：' + e.message); return proveHome(); }
    if (f.vars.length > 6 || f.cells.length > 40) { toast('公式太長（最多 6 個變量）'); return proveHome(); }
    const kind = L.classify(f);
    if (!claim) claim = randomClaim(kind);
    const bank = D.proofs.find((p) => p.f === src && p.claim === claim) || D.proofs.find((p) => p.f === src && !p.claim) || D.proofs.find((p) => p.f === src);
    PV = { src, f, kind, claim, label: bank ? bank.label : '', official: !!(bank && bank.claim === claim), stage: 'assume', assume: null, tf: null, j: null, jStyle: null, steps: {}, stepMode: 'full' };
    renderProve();
  }
  function renderProve() {
    const P = PV;
    const disp = L.formulaText(P.f, sty());
    app.innerHTML = `<div class="qbox">
      <div class="row" style="justify-content:space-between;margin-bottom:.6rem"><h1 style="margin:0">🧮 Proof of Validity</h1>
        <div class="row"><a class="btn small" href="#/prove">📚 題庫</a><button class="btn small" id="pvNew">🎲 下一題</button>${symToggle()}</div></div>
      <div class="card">
        <div class="row">${pill('f43')}<span class="src-tag">${P.label ? esc(P.label) + (P.official ? '（官方題目）' : '') : '隨機新題'}</span></div>
        <div class="qtext">「<span class="formula">${esc(disp)}</span>」這個論證形式是<b>${L.CLAIM_ZH[P.claim]}</b>。True or False？</div>
        <div id="pvQ"></div>
      </div>
      <div id="pvSol"></div></div>`;
    $('#pvNew').onclick = () => proveRandom(proveFrom === 'manual' ? 'new' : proveFrom);
    wireSym(() => { renderProve(); });
    renderProveQ();
    if (P.stage === 'done') renderSolution();
  }
  function renderProveQ() {
    const P = PV;
    const box = $('#pvQ');
    const assumeLab = { 0: '主項 = 0', 1: '主項 = 1', both: '0 同 1 都要試' };
    const right = ASSUME[P.claim];
    const fbAssume = P.assume === null ? '' : `<div class="feedback ${P.assume === right ? 'ok' : 'bad'}" style="margin:0 0 .8rem"><b>${P.assume === right ? '✅' : '❌'} ① 應該假設：${assumeLab[right]}</b><div class="small">${ASSUME_WHY[P.claim]}</div></div>`;
    if (P.stage === 'assume') {
      box.innerHTML = `<div class="small muted" style="margin-bottom:.3rem"><b>①</b> 用簡捷法：第一步要假設主項係幾多？</div>
        <div class="opts">${['0', '1', 'both'].map((v, i) => `<button class="opt" data-as="${v}"><span class="key">${i + 1}</span><span>${assumeLab[v]}</span></button>`).join('')}</div>
        <div class="row" style="margin-top:.6rem"><button class="btn small" id="pvSkip">🙋 唔識，直接睇逐步示範</button></div>`;
      const choose = (v) => { P.assume = v; P.stage = 'tf'; renderProveQ(); };
      $$('[data-as]', box).forEach((b) => b.addEventListener('click', () => choose(b.dataset.as)));
      $('#pvSkip').onclick = () => { P.stage = 'done'; P.stepMode = 'step'; renderProveQ(); renderSolution(); };
      onKey = (e) => { const i = '123'.indexOf(e.key); if (i >= 0) { e.preventDefault(); choose(['0', '1', 'both'][i]); } };
    } else if (P.stage === 'tf') {
      box.innerHTML = `${fbAssume}<div class="small muted" style="margin-bottom:.3rem"><b>②</b> 喺紙上寫好 Truth-value／Step 兩行做完，題目講法係？</div>
        <div class="opts tfopts"><button class="opt" data-tf="0"><span class="key">T</span><span>⭕ True</span></button><button class="opt" data-tf="1"><span class="key">F</span><span>❌ False</span></button></div>`;
      const choose = (v) => {
        P.tf = v;
        P.stage = 'done';
        const ok = (v === 0) === claimAnswer(P.kind, P.claim);
        S.tr.prove.n++;
        if (ok) S.tr.prove.ok++;
        S.tr.prove.seen[P.src + '|' + (P.official ? P.claim : '')] = ok ? 1 : 0;
        save();
        renderProveQ();
        renderSolution();
      };
      $$('[data-tf]', box).forEach((b) => b.addEventListener('click', () => choose(+b.dataset.tf)));
      onKey = (e) => { const i = keyIndex(e, 'tf', 2); if (i >= 0) { e.preventDefault(); choose(i); } };
    } else {
      const ans = claimAnswer(P.kind, P.claim);
      const tfLine = P.tf === null ? '' : `<div class="feedback ${(P.tf === 0) === ans ? 'ok' : 'bad'}" style="margin:0"><b>${(P.tf === 0) === ans ? '✅ 答啱！' : '❌ 答錯'}</b> 正確答案：<b>${ans ? 'True' : 'False'}</b>（下面有完整證明）</div>`;
      box.innerHTML = fbAssume + tfLine;
      onKey = (e) => { if (e.key === 'n' || e.key === 'N') { e.preventDefault(); proveRandom(proveFrom); } };
    }
  }
  function verdictText(claim, j) {
    const p0 = j.proofs[0], p1 = j.proofs[1];
    const okName = (s) => { const c = s.cases.find((x) => x.result === 'ok'); return c && c.name ? `（Case ${c.name}）` : ''; };
    const allC = (s) => (s.cases.length > 1 ? '所有 Case 都出現矛盾' : '出現矛盾');
    switch (claim) {
      case 'valid': case 'taut':
        return p0.possible ? `假設主項 = 0，填完${okName(p0)}冇矛盾 ⇒ 主項可以係 0 ⇒ 唔係恆真句 ⇒ <b>不對確</b>，所以講「${L.CLAIM_ZH[claim]}」係 <b>F</b>。`
          : `假設主項 = 0，${allC(p0)} ⇒ 主項冇可能係 0 ⇒ 恆真句 ⇒ <b>對確</b>，所以講「${L.CLAIM_ZH[claim]}」係 <b>T</b>。`;
      case 'invalid':
        return p0.possible ? `假設主項 = 0，填完${okName(p0)}冇矛盾 ⇒ 主項可以係 0 ⇒ <b>不對確</b> ⇒ <b>T</b>。`
          : `假設主項 = 0，${allC(p0)} ⇒ 主項冇可能係 0 ⇒ 恆真句（對確）⇒ 講「不對確」係 <b>F</b>。`;
      case 'contra':
        return p1.possible ? `假設主項 = 1，填完${okName(p1)}冇矛盾 ⇒ 主項可以係 1 ⇒ <b>唔係矛盾句</b> ⇒ <b>F</b>。`
          : `假設主項 = 1，${allC(p1)} ⇒ 主項冇可能係 1 ⇒ <b>矛盾句</b> ⇒ <b>T</b>。`;
      case 'contin':
        if (!p0.possible) return `假設主項 = 0，${allC(p0)} ⇒ 主項冇 0 ⇒ 恆真句，唔係適然句 ⇒ <b>F</b>（唔使再試主項 = 1）。`;
        if (!p1.possible) return `主項可以係 0，但假設主項 = 1 ${allC(p1)} ⇒ 主項冇 1 ⇒ 矛盾句，唔係適然句 ⇒ <b>F</b>。`;
        return '主項 = 0、主項 = 1 都搵到冇矛盾嘅填法 ⇒ 主項有 0 又有 1 ⇒ <b>適然句</b> ⇒ <b>T</b>。';
    }
    return '';
  }
  const caseMax = (c) => Math.max(1, ...c.log.map((g) => g.step), ...c.cells.map((x) => x.step || 0));
  function caseHtml(t, i) {
    const P = PV, st = sty();
    const c = P.j.proofs[t].cases[i];
    const max = caseMax(c);
    const key = t + '-' + i;
    const k = P.steps[key] !== undefined ? P.steps[key] : P.stepMode === 'step' ? 1 : max;
    const root = P.f.root.cell;
    const shown = (x) => x.v !== null && (x.step === null ? k >= max : x.step <= k);
    const red = (x) => x.red && c.conflict && k >= c.conflict.step;
    const val = (x) => (!shown(x) ? '' : x.alt !== undefined && k >= max ? '1/0' : String(x.v));
    const cls = (x, idx) => [idx === root ? 'main' : '', red(x) ? 'red' : '', shown(x) && x.step === k && k < max + 1 ? 'new' : ''].join(' ');
    const head = c.name ? `<b>Case ${esc(c.name)}</b>：${c.path.map((p) => esc(p.text + (p.note || ''))).join(' → ')}` : '<b>唯一情況</b>（冇需要分 Case）';
    const badge = c.result === 'contra'
      ? `<span class="badge bad">✗ 矛盾${c.conflict ? `（Step ${c.conflict.step}：${esc(c.conflict.label)}）` : ''}</span>`
      : '<span class="badge ok">✓ 填完冇矛盾</span>';
    const logs = c.log.filter((g) => g.step <= k).map((g) => `<li class="${g.step === k ? 'cur' : ''}"><span class="stepno">Step ${g.step}</span>${g.text}</li>`).join('');
    return `<div class="case-head">${head} ${k >= max ? badge : ''}</div>
      <div class="ptable-wrap"><table class="ptable">
        <tr><th class="rh"></th>${c.cells.map((x, idx) => `<th class="${idx === root ? 'main' : ''}">${esc(L.cellText(P.f.cells[idx], st))}</th>`).join('')}</tr>
        <tr><th class="rh">Truth-value</th>${c.cells.map((x, idx) => `<td class="${cls(x, idx)}">${val(x)}</td>`).join('')}</tr>
        <tr><th class="rh">Step</th>${c.cells.map((x, idx) => `<td class="${cls(x, idx)} stepcell">${shown(x) && x.step !== null ? x.step : ''}</td>`).join('')}</tr>
      </table></div>
      <div class="stepper"><button class="btn small" data-st="first" data-key="${key}" ${k <= 1 ? 'disabled' : ''}>⏮</button><button class="btn small" data-st="prev" data-key="${key}" ${k <= 1 ? 'disabled' : ''}>◀ 上一步</button>
        <span class="small"><b>Step ${k}</b> / ${max}</span>
        <button class="btn small ${k < max ? 'primary' : ''}" data-st="next" data-key="${key}" ${k >= max ? 'disabled' : ''}>下一步 ▶</button><button class="btn small" data-st="all" data-key="${key}" ${k >= max ? 'disabled' : ''}>⏭ 全部</button>
        ${k < max ? '<span class="small muted">💭 撳之前：下一步邊一格會填咩？點解？</span>' : ''}</div>
      <ol class="plog">${logs}</ol>`;
  }
  function wireCase(t, i) {
    const el = document.getElementById(`case-${t}-${i}`);
    if (!el) return;
    $$('[data-st]', el).forEach((b) => b.addEventListener('click', () => {
      const P = PV, c = P.j.proofs[t].cases[i], max = caseMax(c), key = t + '-' + i;
      const cur = P.steps[key] !== undefined ? P.steps[key] : P.stepMode === 'step' ? 1 : max;
      const nx = { first: 1, prev: Math.max(1, cur - 1), next: Math.min(max, cur + 1), all: max }[b.dataset.st];
      P.steps[key] = nx;
      el.innerHTML = caseHtml(t, i);
      wireCase(t, i);
    }));
  }
  function renderSolution() {
    const P = PV, st = sty();
    if (!P.j || P.jStyle !== st) { P.j = L.judge(P.f, P.claim, { style: st }); P.jStyle = st; }
    const j = P.j;
    const ans = j.answer;
    let html = `<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">📝 答案：${ans ? 'True ⭕' : 'False ❌'}</h2>
        <div class="row"><button class="btn small" id="allStep">▶ 逐步模式（由 Step 1 開始）</button><button class="btn small" id="allFull">⏭ 全部顯示</button></div></div>
      <p style="margin:.5rem 0 0">呢條式係 <b>${L.KIND_ZH[j.kind]}</b>。${verdictText(P.claim, j)}</p></div>`;
    for (const t of j.needs) {
      const s = j.proofs[t];
      if (!s) { html += '<div class="card small muted">（主項冇可能係 0，已經足夠判斷，唔使再試主項 = 1。）</div>'; continue; }
      const okCase = s.cases.find((c) => c.result === 'ok');
      html += `<div class="card"><h2 style="margin-top:0">假設主項 = ${t}${s.cases.length > 1 ? `（${s.cases.length} 個 Case）` : ''}</h2>
        ${s.truncated ? '<p class="small" style="color:var(--warn)">⚠️ Case 太多，只顯示部分。</p>' : ''}
        ${okCase && okCase.name ? `<p class="small muted" style="margin:.2rem 0">搵到一個填完冇矛盾嘅 Case（Case ${esc(okCase.name)}）就已經證明主項可以係 ${t}——其他 Case 唔使再做。</p>` : ''}
        ${s.cases.map((c, i) => `<div class="case ${c.result}" id="case-${t}-${i}">${caseHtml(t, i)}</div>`).join('')}
        <div class="concl"><div><b>結論（照抄落考卷）：</b><i>${esc(s.conclusion.en)}</i></div><div class="small muted">${esc(s.conclusion.zh)}</div></div></div>`;
    }
    html += truthTableHtml(P.f, st);
    html += `<div class="row" style="justify-content:center;margin:1rem 0"><button class="btn primary big" id="pvNext2">🎲 下一題 <span class="kbd">N</span></button><a class="btn" href="#/prove">📚 返題庫</a></div>`;
    $('#pvSol').innerHTML = html;
    for (const t of j.needs) if (j.proofs[t]) j.proofs[t].cases.forEach((_, i) => wireCase(t, i));
    $('#allStep').onclick = () => { P.stepMode = 'step'; P.steps = {}; renderSolution(); };
    $('#allFull').onclick = () => { P.stepMode = 'full'; P.steps = {}; renderSolution(); };
    $('#pvNext2').onclick = () => proveRandom(proveFrom);
  }
  function truthTableHtml(f, st) {
    const n = f.vars.length;
    if (n > 5) return '';
    const tt = L.truthTable(f);
    const full = n <= 4;
    const root = f.root.cell;
    const head = f.vars.map((v) => `<th class="tv">${v}</th>`).join('') + (full ? f.cells.map((c, i) => `<th class="${i === root ? 'main' : ''}">${esc(L.cellText(c, st))}</th>`).join('') : '<th class="main">主項</th>');
    const rows = tt.rows.map((r) => `<tr>${f.vars.map((v) => `<td class="tv">${r.env[v]}</td>`).join('')}${full ? f.cells.map((c, i) => `<td class="${i === root ? 'main' : ''}">${r.vals[c.node.id]}</td>`).join('') : `<td class="main">${r.vals[f.root.id]}</td>`}</tr>`).join('');
    const word = tt.kind === 'taut' ? '全 1' : tt.kind === 'contra' ? '全 0' : '有 1 有 0';
    return `<details class="card"><summary><b>📋 用真值表核對</b> <span class="small muted">（${tt.rows.length} 行 · 主項欄${word} ⇒ ${L.KIND_ZH[tt.kind]}）</span></summary>
      <p class="small muted">考試 2 個變量（4 行）直接用真值表最穩陣；3 個或以上用簡捷法快好多。行序：p＝1100…、q＝1010…（1 先）。</p>
      <div class="ptable-wrap"><table class="ptable tt"><tr>${head}</tr>${rows}</table></div></details>`;
  }

  // =====================================================================
  // 🔺 Syllogism trainer
  // =====================================================================
  const SAL = { r1: 'R1 中詞恰好周延一次', r2: 'R2 端詞唔可以只周延一次', r3: 'R3 否定前提數 ＝ 否定結論數' };
  const COPI_KEYS = ['r2', 'r3maj', 'r3min', 'r4', 'r5', 'r6'];
  const ROLE_ZH = { major: '大前提', minor: '小前提', concl: '結論' };
  let SY = null;
  function syl() { if (!SY) newSyl(); renderSyl(); }
  function newSyl() {
    const roll = Math.random();
    let form;
    if (roll < 0.4) form = pick(L.VALID_FORMS);
    else if (roll < 0.55) form = pick(L.COND_FORMS);
    else { do { form = pick(L.ALL_FORMS); } while (L.sylValid(form[0], form[1])); }
    const [mood, fig] = form;
    const tt = shuffle(pick(D.terms));
    const Tm = { S: tt[0], P: tt[1], M: tt[2] };
    const a = L.sylAnalyze(mood, fig);
    const [maj, min, con] = a.props;
    const sMaj = L.sentence(maj.kind, Tm[maj.subj], Tm[maj.pred]);
    const sMin = L.sentence(min.kind, Tm[min.subj], Tm[min.pred]);
    SY = { mood, fig, Tm, a, lines: Math.random() < 0.5 ? [sMin, sMaj] : [sMaj, sMin], concl: L.sentence(con.kind, Tm.S, Tm.P), terms: shuffle(tt), res: null, mine: null, shown: false, vstage: 0 };
  }
  function renderSyl() {
    const Y = SY;
    const opt = () => '<option value="">—</option>' + Y.terms.map((t) => `<option>${esc(t)}</option>`).join('');
    const kindSel = (name) => `<select name="${name}"><option value="">—</option>${L.KINDS.map((k) => `<option>${k}</option>`).join('')}</select>`;
    app.innerHTML = `<h1>🔺 三段論訓練器</h1>
      <p class="muted">自己答晒 ①–⑤ 先撳「對答案」。SOP：由<b>結論</b>搵 S、P → 排標準次序（大前提有 P）→ USNP 標周延 → Salmon 三條規則 → 要講名就用 Copi → 范恩圖核對。</p>
      <div class="card">
        <div class="row" style="justify-content:space-between">${pill('f52')}<span class="small muted">做咗 ${S.tr.syl.n} 條 · 全對 ${S.tr.syl.ok}</span></div>
        <div class="arg">${Y.lines.map((l) => esc(l) + '。').join('<br>')}<br>∴ ${esc(Y.concl)}。</div>
        <form id="syF" class="sylform">
          <div class="sf-row"><b>① 詞項</b><label>小詞 S <select name="S">${opt()}</select></label><label>大詞 P <select name="P">${opt()}</select></label><label>中詞 M <select name="M">${opt()}</select></label></div>
          <div class="sf-row"><b>② 標準形式</b><label>大前提 ${kindSel('m0')}</label><label>小前提 ${kindSel('m1')}</label><label>結論 ${kindSel('m2')}</label><label>第 <select name="fig"><option value="">—</option>${[1, 2, 3, 4].map((g) => `<option>${g}</option>`).join('')}</select> 格</label></div>
          <div class="sf-row"><b>③ 對確？</b><span class="small muted">（布氏解釋）</span><label class="chk"><input type="radio" name="v" value="1"> 對確</label><label class="chk"><input type="radio" name="v" value="0"> 不對確</label></div>
          <div class="sf-row"><b>④ Salmon：違反邊幾條？</b>${Object.entries(SAL).map(([k, l]) => `<label class="chk"><input type="checkbox" name="sal" value="${k}"> ${l}</label>`).join('')}<span class="small muted">（全部符合就唔使剔）</span></div>
          <div class="sf-row"><b>⑤ Copi：犯咗咩謬誤？</b>${COPI_KEYS.map((k) => `<label class="chk"><input type="checkbox" name="copi" value="${k}"> ${esc(L.COPI_NAMES[k])}</label>`).join('')}</div>
          <div class="row" style="margin-top:.6rem"><button class="btn primary" type="submit">✔ 對答案</button><button class="btn" type="button" id="syShow">🙋 唔識，直接睇答案</button><button class="btn" type="button" id="syNext">🎲 下一條</button></div>
        </form>
      </div>
      <div id="sySol"></div>`;
    const f = $('#syF');
    if (Y.mine) {
      const m = Y.mine;
      ['S', 'P', 'M', 'm0', 'm1', 'm2', 'fig'].forEach((n) => { f[n].value = m[n]; });
      $$('input[name=v]', f).forEach((r) => { r.checked = r.value === m.v; });
      $$('input[name=sal]', f).forEach((c) => { c.checked = m.sal.includes(c.value); });
      $$('input[name=copi]', f).forEach((c) => { c.checked = m.copi.includes(c.value); });
    }
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const mine = { S: f.S.value, P: f.P.value, M: f.M.value, m0: f.m0.value, m1: f.m1.value, m2: f.m2.value, fig: f.fig.value, v: (f.querySelector('input[name=v]:checked') || {}).value || '', sal: $$('input[name=sal]:checked', f).map((c) => c.value), copi: $$('input[name=copi]:checked', f).map((c) => c.value) };
      if (!mine.S || !mine.P || !mine.M || !mine.m0 || !mine.m1 || !mine.m2 || !mine.fig || !mine.v) { toast('①–③ 要答晒先對答案（④⑤ 冇犯就唔使剔）'); return; }
      const a = Y.a, Tm = Y.Tm;
      const salBad = Object.keys(SAL).filter((k) => !a.salmon[k].ok);
      const copiBad = COPI_KEYS.filter((k) => a.copi[k]);
      const same = (x, y) => x.length === y.length && x.every((v) => y.includes(v));
      const res = [
        mine.S === Tm.S && mine.P === Tm.P && mine.M === Tm.M,
        mine.m0 + mine.m1 + mine.m2 === Y.mood && +mine.fig === Y.fig,
        (mine.v === '1') === a.valid,
        same(mine.sal, salBad),
        same(mine.copi, copiBad),
      ];
      if (!Y.res) { S.tr.syl.n++; if (res.every(Boolean)) S.tr.syl.ok++; save(); }
      Y.res = res; Y.mine = mine; Y.shown = true;
      Y.vstage = Y.a.venn.steps.length + 1;
      renderSylSol();
    });
    $('#syShow').onclick = () => { Y.shown = true; Y.vstage = 0; renderSylSol(); };
    $('#syNext').onclick = () => { newSyl(); renderSyl(); window.scrollTo(0, 0); };
    if (Y.shown) renderSylSol();
  }
  function renderSylSol() {
    const Y = SY, a = Y.a, Tm = Y.Tm;
    const sal = a.salmon;
    const salBad = Object.keys(SAL).filter((k) => !sal[k].ok);
    const copiBad = COPI_KEYS.filter((k) => a.copi[k]);
    const d = (p, t) => (p.subj === t ? p.sd : p.pd);
    const term = (p, t) => `${esc(Tm[t])}<sub class="${d(p, t) ? 'd' : 'u'}">${d(p, t) ? 'd' : 'u'}</sub>`;
    const rows = a.props.map((p) => `<tr><td>${ROLE_ZH[p.role]}</td><td>${esc(L.sentence(p.kind, Tm[p.subj], Tm[p.pred]))}</td><td><b>${p.kind}</b></td><td>${term(p, p.subj)}　${term(p, p.pred)}</td></tr>`).join('');
    const ok = (b) => (b ? '<span class="gok">✔</span>' : '<span class="gbad">✘</span>');
    const partsAns = [
      `S＝${esc(Tm.S)}、P＝${esc(Tm.P)}、M＝${esc(Tm.M)}`,
      `<b>${a.form}</b>${a.name ? `（${a.name}）` : ''}`,
      a.valid ? '對確' : '不對確',
      salBad.length ? salBad.map((k) => SAL[k]).join('、') : '全部符合',
      copiBad.length ? copiBad.map((k) => esc(L.COPI_NAMES[k])).join('、') : '冇犯（對確）',
    ];
    const names = ['① 詞項', '② 標準形式', '③ 對確？', '④ Salmon', '⑤ Copi'];
    const grade = `<table class="grade">${names.map((n, i) => `<tr><td>${Y.res ? ok(Y.res[i]) : ''}</td><td><b>${n}</b></td><td>${partsAns[i]}</td></tr>`).join('')}</table>`;
    // Salmon R2 detail: which occurrence is distributed
    const occTxt = (t) => {
      const o = a.occ[t];
      const n = o.filter((x) => x.d).length;
      const where = o.map((x) => `${ROLE_ZH[a.props[x.i].role]}${x.d ? '周延' : '唔周延'}`).join('、');
      let note = '';
      if (n === 1) {
        const inC = o.find((x) => x.i === 2);
        note = inC && inC.d ? `⇒ 結論周延、前提唔周延（Copi：${t === 'P' ? '大' : '小'}詞不當周延）` : `⇒ 前提周延、結論唔周延（Salmon 當犯規；Copi 規則 3 唔管呢個方向，${a.copi.r6 ? '會喺規則 6 捉到：存在的謬誤' : '會喺其他規則捉到'}）`;
      }
      return `${t === 'S' ? '小詞' : '大詞'}「${esc(Tm[t])}」：${where} → ${n} 次 ${n === 1 ? '✘ ' + note : '✔'}`;
    };
    const salHtml = `<ul>
      <li>R1：中詞「${esc(Tm.M)}」周延 <b>${sal.r1.count}</b> 次 ${sal.r1.ok ? '✔ 恰好一次' : sal.r1.count === 0 ? '✘ 一次都冇（中詞不周延）' : `✘ 兩次都周延（Salmon 唔准；Copi 規則 2 只要求「至少一次」，所以 Copi ${a.copi.r6 ? '會喺規則 6 捉到：存在的謬誤' : '會喺其他規則捉到'}）`}</li>
      <li>R2：${occTxt('S')}；${occTxt('P')}</li>
      <li>R3：否定前提 <b>${sal.r3.negP}</b> 個、否定結論 <b>${sal.r3.negC}</b> 個 ${sal.r3.ok ? '✔ 相等' : '✘ 唔相等'}</li>
      ${sal.r4.ok ? '' : '<li>*R4：兩個都係特稱前提 ✘</li>'}</ul>`;
    const copiHtml = copiBad.length
      ? `<ul>${copiBad.map((k) => `<li><b>${esc(L.COPI_RULE[k])}</b> → ${esc(L.COPI_NAMES[k])}</li>`).join('')}${a.copi.r5b ? '<li class="small muted">（另外：兩個肯定前提得出否定結論——Salmon R3 嘅情況）</li>' : ''}</ul>`
      : '<p>冇違反任何一條 ⇒ 對確。</p>';
    const cond = a.cond ? `<div class="note-box">🏛️ 呢個形式喺<b>傳統邏輯</b>（假設「${esc(Tm[a.cond])}」存在）係對確嘅；布氏解釋下由兩個全稱前提推出特稱結論 ⇒ <b>存在的謬誤</b>（Copi 規則 6）。</div>` : '';
    $('#sySol').innerHTML = `<div class="card">
        <h2 style="margin-top:0">${Y.res ? `${Y.res.filter(Boolean).length}/5 正確` : '答案'}${a.valid ? ' · ✅ 對確' : ' · ❌ 不對確'}</h2>${grade}
        <h3>標準次序 ＋ 周延（USNP）</h3>
        <div class="ptable-wrap"><table class="mini"><tr><th></th><th>句子</th><th>類型</th><th>周延（d＝周延，u＝唔周延）</th></tr>${rows}</table></div>
        <p class="small muted">格：中詞喺大前提做${a.props[0].subj === 'M' ? '主詞' : '賓詞'}、喺小前提做${a.props[1].subj === 'M' ? '主詞' : '賓詞'} ⇒ 第 ${a.fig} 格。</p>
        <h3>Salmon 規則</h3>${salHtml}
        <h3>Copi 規則／謬誤名</h3>${copiHtml}${cond}
        <h3>范恩圖</h3><div id="vennBox"></div>
        <div class="row" style="justify-content:center;margin-top:1rem"><button class="btn primary big" id="syNext2">🎲 下一條</button></div></div>`;
    renderVennBox();
    $('#syNext2').onclick = () => { newSyl(); renderSyl(); window.scrollTo(0, 0); };
  }
  function renderVennBox() {
    const Y = SY, v = Y.a.venn, Tm = Y.Tm;
    const n = v.steps.length;
    const k = Y.vstage;
    const stepLine = (s) => {
      const sent = L.sentence(s.p.kind, Tm[s.p.a], Tm[s.p.b]);
      if (s.shade) return `畫「${esc(sent)}」：塗黑 ${s.shade.map((r) => CIRC[r]).join('')}（${s.p.kind === 'A' ? `${s.p.a} 圓喺 ${s.p.b} 圓外面嘅部分` : `${s.p.a}、${s.p.b} 重疊嘅部分`}）`;
      if (s.x.length === 1) return `畫「${esc(sent)}」：候選區之中只有 ${CIRC[s.x[0]]} 未塗黑 ⇒ X 落 ${CIRC[s.x[0]]}`;
      if (s.x.length === 2) {
        const dd = [0, 1, 2].find((q) => L.REG[s.x[0]][q] !== L.REG[s.x[1]][q]);
        return `畫「${esc(sent)}」：候選區 ${CIRC[s.x[0]]}、${CIRC[s.x[1]]} 都未塗黑 ⇒ X 放喺分界線上（${'SPM'[dd]} 圓嘅邊）`;
      }
      return `畫「${esc(sent)}」`;
    };
    const c = Y.a.mood[2];
    const needTxt = c === 'A' || c === 'E' ? `${v.need.map((r) => CIRC[r]).join('')} 全部塗黑` : `有一個 X <b>肯定</b>喺 ${v.need.map((r) => CIRC[r]).join(' 或 ')}`;
    const lines = v.steps.map((s, i) => `<li class="${i + 1 === k ? 'cur' : ''} ${i + 1 > k ? 'todo' : ''}">${i === 0 && v.steps.length > 1 && !L.isUniv(s.p.kind) ? '' : ''}${stepLine(s)}</li>`).join('')
      + `<li class="${k === n + 1 ? 'cur' : ''} ${k <= n ? 'todo' : ''}">檢查結論「${esc(Y.concl)}」：要見到 ${needTxt} ⇒ ${v.ok ? '<b class="gok">已經畫咗 ⇒ 對確</b>' : '<b class="gbad">未畫到 ⇒ 不對確</b>'}</li>`;
    $('#vennBox').innerHTML = `<div class="venn-wrap"><div class="venn">${vennSvg(Tm, v, k)}</div>
      <div><ol class="plog vsteps">${lines}</ol>
        <div class="stepper"><button class="btn small" id="vPrev" ${k <= 0 ? 'disabled' : ''}>◀</button><span class="small">${k === 0 ? '空白三圓圖' : k <= n ? `畫第 ${k} 個前提` : '檢查結論'}</span><button class="btn small ${k <= n ? 'primary' : ''}" id="vNext" ${k > n ? 'disabled' : ''}>下一步 ▶</button></div>
        <p class="small muted">次序：<b>先畫全稱（塗黑），後畫特稱（打 X）</b>；唔好畫結論。X 喺線上 ⇒ 唔知喺邊邊 ⇒ 特稱結論唔成立。</p></div></div>`;
    $('#vPrev').onclick = () => { Y.vstage = Math.max(0, k - 1); renderVennBox(); };
    $('#vNext').onclick = () => { Y.vstage = Math.min(n + 1, k + 1); renderVennBox(); };
  }
  // Venn: S top-left, P top-right, M bottom; regions numbered as in the notes (①S only … ⑦ all three).
  const VC = { S: [110, 100], P: [200, 100], M: [155, 178] };
  const VR = 80;
  const VCEN = { 1: [74, 80], 2: [236, 80], 3: [155, 222], 4: [155, 74], 5: [112, 151], 6: [198, 151], 7: [155, 128] };
  let vennUid = 0;
  function vennSvg(Tm, v, stage) {
    const uid = 'vn' + (++vennUid);
    const TK = ['S', 'P', 'M'];
    const shaded = new Set();
    const xs = [];
    v.steps.slice(0, stage).forEach((s) => { if (s.shade) s.shade.forEach((r) => shaded.add(r)); else xs.push(s.x); });
    const check = stage > v.steps.length;
    const circ = (t, attrs) => `<circle cx="${VC[t][0]}" cy="${VC[t][1]}" r="${VR}" ${attrs}/>`;
    const defs = `<defs>${TK.map((t) => `<clipPath id="${uid}c${t}">${circ(t, '')}</clipPath>`).join('')}
      <pattern id="${uid}h" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="7" class="hatch"/></pattern>
      ${[1, 2, 3, 4, 5, 6, 7].map((r) => `<mask id="${uid}m${r}"><rect width="310" height="290" fill="#fff"/>${TK.filter((t, i) => !L.REG[r][i]).map((t) => circ(t, 'fill="#000"')).join('')}</mask>`).join('')}</defs>`;
    const region = (r, cls) => {
      let s = `<rect width="310" height="290" class="${cls}" ${cls === 'need' ? `fill="url(#${uid}h)"` : ''} mask="url(#${uid}m${r})"/>`;
      TK.forEach((t, i) => { if (L.REG[r][i]) s = `<g clip-path="url(#${uid}c${t})">${s}</g>`; });
      return s;
    };
    const xPos = (regs) => {
      if (regs.length === 1) return VCEN[regs[0]];
      const [a, b] = regs;
      const dd = [0, 1, 2].find((i) => L.REG[a][i] !== L.REG[b][i]);
      const C = VC[TK[dd]];
      const mx = (VCEN[a][0] + VCEN[b][0]) / 2, my = (VCEN[a][1] + VCEN[b][1]) / 2;
      const dx = mx - C[0], dy = my - C[1], len = Math.hypot(dx, dy) || 1;
      return [C[0] + (VR * dx) / len, C[1] + (VR * dy) / len];
    };
    const shade = [...shaded].map((r) => region(r, 'shade')).join('');
    const need = check ? v.need.map((r) => region(r, 'need')).join('') : '';
    const xMarks = xs.filter((r) => r.length).map((r) => { const [x, y] = xPos(r); return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="vx" text-anchor="middle" dominant-baseline="central">X</text>`; }).join('');
    const nums = [1, 2, 3, 4, 5, 6, 7].map((r) => `<text x="${VCEN[r][0]}" y="${VCEN[r][1] - 14}" class="rno" text-anchor="middle">${CIRC[r]}</text>`).join('');
    const labels = `<text x="6" y="16" class="vl">S <tspan class="vt">${esc(Tm.S)}</tspan></text><text x="304" y="16" class="vl" text-anchor="end">P <tspan class="vt">${esc(Tm.P)}</tspan></text><text x="155" y="284" class="vl" text-anchor="middle">M <tspan class="vt">${esc(Tm.M)}</tspan></text>`;
    return `<svg viewBox="0 0 310 290" class="vennsvg" role="img" aria-label="范恩圖">${defs}${need}${shade}${TK.map((t) => circ(t, 'class="vc"')).join('')}${nums}${xMarks}${labels}</svg>`;
  }

  // =====================================================================
  // 🔲 Categorical propositions: square of opposition, immediate inference, translation
  // =====================================================================
  const SQM = { all: '全部混合', square: '四角對當', imm: '換位／換質／異質換位', trans: '翻譯＋周延' };
  const TRANS = [
    ['並非所有{S}都是{P}', 'O', '「並非所有」＝ A 嘅矛盾句 ＝ O'],
    ['不是所有{S}都是{P}', 'O', '「不是所有」＝ O（唔係 E！）'],
    ['並非有些{S}是{P}', 'E', '否定 I ＝ 佢嘅矛盾句 E'],
    ['並非有些{S}不是{P}', 'A', '否定 O ＝ 佢嘅矛盾句 A'],
    ['並非沒有{S}是{P}', 'I', '否定 E ＝ 佢嘅矛盾句 I'],
    ['沒有{S}不是{P}', 'A', '雙重否定：冇一個 S 唔係 P ＝ 所有 S 都是 P'],
    ['只有{P}才是{S}', 'A', '「只有 X 才是 Y」＝ 所有 Y 都是 X（方向倒轉！）'],
    ['除了{P}，沒有東西是{S}', 'A', '＝「只有 P 才是 S」＝ 所有 S 都是 P'],
    ['凡是{S}都是{P}', 'A', '「凡是」＝ 所有'],
    ['任何{S}都不是{P}', 'E', '「任何…都不是」＝ 沒有 S 是 P'],
    ['大部分{S}都是{P}', 'I', '「大部分」唔係「所有」⇒ 只可以譯做特稱'],
    ['許多{S}都不是{P}', 'O', '「許多」⇒ 特稱；否定 ⇒ O'],
    ['至少有一個{S}是{P}', 'I', '「有些」＝ 至少一個'],
    ['{S}之中有不是{P}的', 'O', '＝ 有些 S 不是 P'],
  ];
  let SQ = null;
  function square() { if (!SQ) newSQ(); renderSQ(); }
  function newSQ() {
    const mode = S.settings.sqMode || 'all';
    const kind = mode === 'all' ? pick(['square', 'square', 'imm', 'trans']) : mode;
    SQ = kind === 'square' ? genSquare() : kind === 'imm' ? genImm() : genTrans();
    SQ.picked = null;
    SQ.order = SQ.fixed ? SQ.opts.map((_, k) => k) : shuffle(SQ.opts.map((_, k) => k));
  }
  function sqExplain(K, v, O, boolean, res) {
    const rel = L.RELATION(K, O).replace(/ \(.*\)/, '');
    const tv = res === 1 ? '真' : res === 0 ? '假' : '真假不定';
    let why;
    if (rel === '互相矛盾') why = '對角互相矛盾：永遠一真一假' + (boolean ? '（布氏解釋下都成立）' : '');
    else if (boolean) why = `布氏解釋下主詞類可能係空類，「${rel}」關係唔再成立——只剩對角嘅矛盾關係`;
    else if (rel === '正對反') why = 'A、E 正對反：唔可以同真，但可以同假' + (v ? '' : '——知道一句假，推唔到另一句');
    else if (rel === '負對反') why = 'I、O 負對反：唔可以同假，但可以同真' + (v ? '——知道一句真，推唔到另一句' : '');
    else {
      const univ = L.isUniv(K);
      why = univ ? (v ? '屬涵蘊：全稱真 ⇒ 對應特稱真（真向下傳）' : '屬涵蘊：全稱假，對應特稱未定（假唔會向下傳）')
        : (v ? '屬涵蘊：特稱真，對應全稱未定（真唔會向上傳）' : '屬涵蘊：特稱假 ⇒ 對應全稱假（假向上傳）');
    }
    return `${K}（${v ? '真' : '假'}）同 ${O}：<b>${rel}</b>。${why} ⇒ <b>${tv}</b>。`;
  }
  function genSquare() {
    const K = pick(L.KINDS);
    let O;
    do { O = pick(L.KINDS); } while (O === K);
    const v = Math.random() < 0.5 ? 1 : 0;
    const boolean = Math.random() < 0.35;
    let Sx, Px;
    if (boolean && Math.random() < 0.6) [Sx, Px] = pick(D.emptyish);
    else { const tt = shuffle(pick(D.terms)); Sx = tt[0]; Px = tt[1]; }
    const res = L.squareInfer(K, v, O, boolean);
    return {
      kind: 'square', fixed: true, diag: { K, O, boolean },
      q: `已知「${esc(L.sentence(K, Sx, Px))}」為 <b>${v ? '真' : '假'}</b>。<br>按<b>${boolean ? '布氏（現代）解釋' : '傳統四角對當表'}</b>，「${esc(L.sentence(O, Sx, Px))}」為？`,
      opts: ['真', '假', '真假不定'], ans: res === 1 ? 0 : res === 0 ? 1 : 2,
      exp: sqExplain(K, v, O, boolean, res),
    };
  }
  function genImm() {
    const op = pick(['conv', 'obv', 'contra']);
    const k = pick(L.KINDS);
    const tt = shuffle(pick(D.terms));
    const Sx = tt[0], Px = tt[1];
    const orig = L.sentence(k, Sx, Px);
    const r = L.immediate(op, k);
    const right = L.specText(r.plain, Sx, Px);
    const OPN = { conv: '換位', obv: '換質', contra: '異質換位' }[op];
    const how = { conv: '主詞、賓詞對調（質、量唔變）', obv: '改質（肯定↔否定）＋ 賓詞換成補類「非P」', contra: '主詞換成「非賓詞」、賓詞換成「非主詞」（質、量唔變）' }[op];
    const rule = { conv: '只有 E、I 可以換位', obv: '四種都可以換質', contra: '只有 A、O 可以異質換位' }[op];
    const lim = r.limited ? L.specText(r.limited, Sx, Px) : null;
    const limTxt = lim ? `；傳統邏輯可以「有限${OPN}」推出「${esc(lim)}」（布氏解釋下無效）` : '';
    const roll = Math.random();
    if (lim && roll < 0.3) {
      const boolean = Math.random() < 0.5;
      return { kind: 'imm', fixed: true, q: `按<b>${boolean ? '布氏（現代）解釋' : '傳統邏輯'}</b>，由「${esc(orig)}」<b>有限${OPN}</b>推出「${esc(lim)}」。呢個推論……`, opts: ['有效', '無效'], ans: boolean ? 1 : 0, exp: `有限${OPN}係由<b>全稱</b>推<b>特稱</b>：傳統邏輯（全稱有存在預設）有效；布氏解釋下全稱句冇存在意涵 ⇒ 無效。` };
    }
    if (roll < 0.65) {
      const wrongs = new Set();
      const add = (spec) => { const t = L.specText(spec, Sx, Px); if (t !== right) wrongs.add(t); };
      ['conv', 'obv', 'contra'].filter((x) => x !== op).forEach((x) => add(L.immediate(x, k).plain));
      add({ kind: r.plain.kind, swap: !r.plain.swap, negS: r.plain.negP, negP: r.plain.negS });
      add({ kind: { A: 'E', E: 'A', I: 'O', O: 'I' }[r.plain.kind], swap: r.plain.swap, negS: r.plain.negS, negP: r.plain.negP });
      add({ kind: k, swap: false, negS: true, negP: true });
      return { kind: 'imm', q: `「${esc(orig)}」嘅<b>${OPN}句</b>係？`, opts: [right, ...shuffle([...wrongs]).slice(0, 3)].map(esc), ans: 0, exp: `${OPN}：${how}。結果「${esc(right)}」——${r.ok ? '同原句<b>等值</b>' : '同原句<b>唔等值</b>'}（${rule}${limTxt}）。` };
    }
    return { kind: 'imm', fixed: true, q: `由「${esc(orig)}」${OPN}得出「${esc(right)}」。呢個推論……`, opts: ['有效（同原句等值）', '無效（唔等值）'], ans: r.ok ? 0 : 1, exp: `${OPN}：${how}。${rule} ⇒ ${k} 句${r.ok ? '<b>可以</b>' : '<b>唔可以</b>'}${OPN}${limTxt}。` };
  }
  function genTrans() {
    const [tpl, kind, note] = pick(TRANS);
    const tt = shuffle(pick(D.terms));
    const Sx = tt[0], Px = tt[1];
    const text = tpl.replace('{S}', Sx).replace('{P}', Px);
    const std = L.sentence(kind, Sx, Px);
    if (Math.random() < 0.55) {
      const rev = L.sentence('A', Px, Sx);
      let ds = shuffle([rev, ...L.KINDS.filter((x) => x !== kind).map((x) => L.sentence(x, Sx, Px))].filter((x) => x !== std));
      if (/只有|除了/.test(tpl)) ds = [rev, ...ds.filter((x) => x !== rev)];
      return { kind: 'trans', q: `「${esc(text)}」譯成標準式係？`, opts: [std, ...ds.slice(0, 3)].map(esc), ans: 0, exp: `${esc(note)} ⇒ <b>${kind}</b>：「${esc(std)}」。` };
    }
    const [sd, pd] = { A: [1, 0], E: [1, 1], I: [0, 0], O: [0, 1] }[kind];
    const usnp = { A: '全稱 ⇒ 主詞周延；肯定 ⇒ 賓詞唔周延', E: '全稱 ⇒ 主詞周延；否定 ⇒ 賓詞周延', I: '特稱 ⇒ 主詞唔周延；肯定 ⇒ 賓詞唔周延', O: '特稱 ⇒ 主詞唔周延；否定 ⇒ 賓詞周延' }[kind];
    return {
      kind: 'trans', fixed: true, q: `「${esc(text)}」譯成標準式之後，邊個詞項<b>周延</b>？`,
      opts: [`只有「${esc(Sx)}」`, `只有「${esc(Px)}」`, '兩個都周延', '兩個都唔周延'], ans: sd && pd ? 2 : sd ? 0 : pd ? 1 : 3,
      exp: `${esc(note)} ⇒ <b>${kind}</b>「${esc(std)}」。USNP：${usnp}。`,
    };
  }
  function squareSvg(K, O, boolean) {
    const P = { A: [70, 40], E: [250, 40], I: [70, 180], O: [250, 180] };
    const R = 19;
    const seg2 = (x, y) => {
      const [x1, y1] = P[x], [x2, y2] = P[y];
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
      return [x1 + (dx * R) / len, y1 + (dy * R) / len, x2 - (dx * (R + 3)) / len, y2 - (dy * (R + 3)) / len];
    };
    const sel = (x, y) => (x === K && y === O) || (x === O && y === K);
    const LINES = [['A', 'E'], ['I', 'O'], ['A', 'I'], ['E', 'O'], ['A', 'O'], ['E', 'I']];
    const lines = LINES.map(([x, y]) => {
      const contra = (x === 'A' && y === 'O') || (x === 'E' && y === 'I');
      const off = boolean && !contra;
      const [a, b, c, d] = seg2(x, y);
      const arrow = (x === 'A' && y === 'I') || (x === 'E' && y === 'O');
      return `<line x1="${a.toFixed(1)}" y1="${b.toFixed(1)}" x2="${c.toFixed(1)}" y2="${d.toFixed(1)}" class="${sel(x, y) ? 'sel' : ''} ${off ? 'off' : ''}" ${arrow ? 'marker-end="url(#sqarr)"' : ''}/>`;
    }).join('');
    const lab = (x, y, t, anchor, off) => `<text x="${x}" y="${y}" class="lab ${off ? 'off' : ''}" text-anchor="${anchor}">${t}${off ? ' ✘' : ''}</text>`;
    const corners = Object.entries(P).map(([c, [x, y]]) => `<g class="corner ${c === K ? 'known' : c === O ? 'ask' : ''}"><circle cx="${x}" cy="${y}" r="${R}"/><text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central">${c}</text></g>`).join('');
    return `<svg viewBox="0 0 320 222" class="sqsvg" role="img" aria-label="四角對當表"><defs><marker id="sqarr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="arrowhead"/></marker></defs>
      ${lines}${lab(160, 30, '正對反', 'middle', boolean)}${lab(160, 206, '負對反', 'middle', boolean)}${lab(56, 114, '屬涵蘊', 'end', boolean)}${lab(264, 114, '屬涵蘊', 'start', boolean)}${lab(160, 100, '互相矛盾', 'middle', false)}${corners}</svg>`;
  }
  function renderSQ() {
    const Q = SQ;
    const mode = S.settings.sqMode || 'all';
    const tag = { square: '四角對當', imm: '直接推理', trans: '翻譯／周延' }[Q.kind];
    const n = Q.opts.length;
    app.innerHTML = `<h1>🔲 定言命題訓練</h1>
      <div class="row" style="margin-bottom:.8rem">${seg('sqmode', Object.entries(SQM), mode)}<span class="small muted">做咗 ${S.tr.square.n} 題 · 答啱 ${S.tr.square.n ? pct(S.tr.square.ok, S.tr.square.n) + '%' : '—'}</span></div>
      <div class="qbox"><div class="card">
        <div class="row">${pill('f51')}<span class="pill">${tag}</span></div>
        <div class="qtext">${Q.q}</div>
        <div class="opts">${Q.order.map((k, i) => `<button class="opt" data-orig="${k}" ${Q.picked !== null ? 'disabled' : ''}><span class="key">${i + 1}</span><span>${Q.opts[k]}</span></button>`).join('')}</div>
        <div id="sqFb"></div></div>
      <div class="sticky-actions"><button class="btn primary big" id="sqNext">${Q.picked !== null ? '下一題 ▶' : '跳過 ▶'}</button></div></div>`;
    $$('input[name=sqmode]').forEach((r) => r.addEventListener('change', () => { S.settings.sqMode = r.value; save(); newSQ(); renderSQ(); }));
    const answer = (k) => {
      if (Q.picked !== null) return;
      Q.picked = k;
      const ok = k === Q.ans;
      S.tr.square.n++;
      if (ok) S.tr.square.ok++;
      save();
      showSQFb();
    };
    $$('.opt').forEach((b) => b.addEventListener('click', () => answer(+b.dataset.orig)));
    $('#sqNext').onclick = () => { newSQ(); renderSQ(); };
    onKey = (e) => {
      if (Q.picked === null) { const i = keyIndex(e, 'mc', n); if (i >= 0) { e.preventDefault(); answer(Q.order[i]); } }
      else if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); newSQ(); renderSQ(); }
    };
    if (Q.picked !== null) showSQFb();
  }
  function showSQFb() {
    const Q = SQ;
    const ok = Q.picked === Q.ans;
    $$('.opt').forEach((b) => {
      b.disabled = true;
      const o = +b.dataset.orig;
      if (o === Q.ans) b.classList.add('correct');
      else if (o === Q.picked) b.classList.add('wrong');
    });
    $('#sqFb').innerHTML = `<div class="feedback ${ok ? 'ok' : 'bad'}"><div class="verdict">${ok ? '✅ 答啱！' : `❌ 答錯——正確答案：${Q.opts[Q.ans]}`}</div><div style="margin-top:.3rem">💡 ${Q.exp}</div>
      ${Q.diag ? `<div class="sq-wrap">${squareSvg(Q.diag.K, Q.diag.O, Q.diag.boolean)}<div class="small muted">實心＝已知嗰句；橙框＝問緊嗰句。${Q.diag.boolean ? '布氏解釋：虛線關係全部唔成立，只剩對角矛盾。' : '箭咀：真向下傳、假向上傳。'}</div></div>` : ''}</div>`;
    $('#sqNext').textContent = '下一題 ▶';
  }

  // =====================================================================
  // 🎭 Fallacy drill (two stages: 四不 category → specific fallacy)
  // =====================================================================
  const F = D.fallacy;
  const CATS = ['inc', 'irr', 'ins', 'pre', 'none'];
  const catOf = (key) => F.list[key][2];
  const fname = (k) => `${F.list[k][0]}（${F.list[k][1]}）`;
  let FD = null;
  function fallacy(a) {
    if (a === 'run' && FD) return renderFD();
    fdSetup();
  }
  function fdRef() {
    return ['inc', 'irr', 'ins', 'pre'].map((c) => `<h3>${F.cats[c]}的謬誤</h3><ul>${Object.entries(F.list).filter(([k, v]) => k !== 'none' && v[2] === c).map(([, v]) => `<li><b>${esc(v[0])}</b>（${esc(v[1])}）：${esc(v[3])}</li>`).join('')}</ul>`).join('')
      + '<p class="small muted">分類以 slides 為準：假因 → 不相干；合稱、分稱 → 不充分；混合問題、乞求論點 → 不當預設。檢查次序：不一致 → 不相干／不充分 → 不當預設。</p>';
  }
  function fdSetup() {
    const st = Object.assign({ cat: 'all', n: 30 }, S.settings.fd || {});
    const items = F.items.map((it, i) => ({ i, key: it[1], cat: catOf(it[1]) }));
    const count = (c) => items.filter((x) => c === 'all' || x.cat === c).length;
    const recs = Object.values(S.tr.fal);
    const a = recs.reduce((s, r) => s + r.a, 0), c = recs.reduce((s, r) => s + r.c, 0);
    app.innerHTML = `<h1>🎭 謬誤情境訓練</h1>
      <p class="muted">兩步判斷（同考試思路一樣）：<b>① 先按四不架構分大類</b>（或者「唔係謬誤」）→ <b>② 再揀具體謬誤</b>。選項專登放<b>最易撈亂嘅相鄰謬誤</b>——研究發現相似類別混埋練，分辨力進步最多（Brunmair &amp; Richter, 2019）。答錯過嘅情境會優先再出。快捷鍵：<span class="kbd">1</span>–<span class="kbd">5</span> 揀、<span class="kbd">Enter</span> 下一題。</p>
      <form class="card setup" id="fdF">
        <fieldset><legend>範圍</legend>${seg('cat', [['all', `全部混合（${count('all')}）`], ['inc', `不一致（${count('inc')}）`], ['irr', `不相干（${count('irr')}）`], ['ins', `不充分（${count('ins')}）`], ['pre', `不當預設（${count('pre')}）`]], st.cat)}</fieldset>
        <fieldset><legend>題數</legend>${seg('n', [[15, '15'], [30, '30'], [999, '全部']], st.n)}</fieldset>
        <div class="row"><button class="btn primary big" type="submit">開始 ▶</button><span class="small muted">做過 ${recs.length}/${F.items.length} 個情境 · 兩步全對率 ${a ? pct(c, a) + '%' : '—'}</span></div>
      </form>
      <details class="card"><summary><b>📖 四不架構速查（slides 分類）</b></summary>${fdRef()}</details>`;
    $('#fdF').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      const o = { cat: f.cat.value, n: +f.n.value };
      S.settings.fd = o; save();
      const pool = items.filter((x) => o.cat === 'all' || x.cat === o.cat);
      const chosen = pool.map((x) => {
        const r = S.tr.fal[x.i];
        const p = !r ? 2 : r.k === 0 ? 3 : 1 - Math.min(r.k, 4) * 0.2;
        return { x, p: p + Math.random() * 0.9 };
      }).sort((p, q) => q.p - p.p).slice(0, o.n).map((y) => y.x);
      FD = { list: interleave(chosen, (x) => x.key).map((x) => x.i), i: 0, n: 0, ok: 0, wrong: [], cur: null };
      if (location.hash === '#/fallacy/run') renderFD(); else location.hash = '#/fallacy/run';
    });
  }
  function renderFD() {
    if (FD.i >= FD.list.length) return fdEnd();
    const idx = FD.list[FD.i];
    const [sc] = F.items[idx];
    FD.cur = { idx, stage: 'cat', cat: null, name: null, opts: null };
    app.innerHTML = `<div class="qbox">
      <div class="qhead"><b>🎭 謬誤情境訓練</b><span class="muted small">第 ${FD.i + 1} / ${FD.list.length} 題 · 兩步全對 ${FD.ok}/${FD.n}</span></div>
      <div class="progress"><i style="width:${pct(FD.i, FD.list.length)}%"></i></div>
      <div class="card">
        <div class="scenario">${esc(sc)}</div>
        <div class="small muted" style="margin:.5rem 0 .3rem"><b>①</b> 按 slides 嘅四不架構，呢段說話……</div>
        <div class="opts" id="fdCats">${CATS.map((c, i) => `<button class="opt" data-c="${c}"><span class="key">${i + 1}</span><span>${c === 'none' ? '✅ 唔係謬誤（推論合理）' : '犯咗<b>' + F.cats[c] + '</b>的謬誤'}</span></button>`).join('')}</div>
        <div id="fdS2"></div><div id="fdFb"></div>
      </div>
      <div class="sticky-actions"><button class="btn" id="fdQuit">結束</button><button class="btn primary big" id="fdNext" style="display:none">下一題 ▶</button></div></div>`;
    $$('#fdCats .opt').forEach((b) => b.addEventListener('click', () => fdPickCat(b.dataset.c)));
    $('#fdNext').onclick = fdNext;
    $('#fdQuit').onclick = () => { FD.list = FD.list.slice(0, FD.i + (FD.cur && FD.cur.stage === 'done' ? 1 : 0)); fdEnd(); };
    onKey = (e) => {
      const C = FD.cur;
      if (C.stage === 'cat') { const i = '12345'.indexOf(e.key); if (i >= 0) { e.preventDefault(); fdPickCat(CATS[i]); } }
      else if (C.stage === 'name') { const i = '1234'.indexOf(e.key); if (i >= 0 && i < C.opts.length) { e.preventDefault(); fdPickName(C.opts[i]); } }
      else if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); fdNext(); }
    };
  }
  function fdPickCat(c) {
    const C = FD.cur;
    if (C.stage !== 'cat') return;
    const key = F.items[C.idx][1];
    const right = catOf(key);
    C.cat = c;
    $$('#fdCats .opt').forEach((b) => { b.disabled = true; if (b.dataset.c === right) b.classList.add('correct'); else if (b.dataset.c === c) b.classList.add('wrong'); });
    if (key === 'none') return fdFinish();
    const near = (F.near[key] || []).filter((k) => F.list[k] && k !== key && k !== 'none');
    const same = Object.keys(F.list).filter((k) => k !== key && k !== 'none' && catOf(k) === right && !near.includes(k));
    C.opts = shuffle([key, ...shuffle(near).slice(0, 3), ...shuffle(same)].slice(0, 4));
    if (!C.opts.includes(key)) C.opts[0] = key;
    C.opts = shuffle(C.opts);
    C.stage = 'name';
    $('#fdS2').innerHTML = `<div class="small muted" style="margin:.8rem 0 .3rem">${c === right ? '✅ 大類啱！' : `❌ 大類應該係「${F.cats[right]}」。`} <b>②</b> 具體係邊一個謬誤？</div>
      <div class="opts" id="fdNames">${C.opts.map((k, i) => `<button class="opt" data-k="${k}"><span class="key">${i + 1}</span><span>${esc(fname(k))}</span></button>`).join('')}</div>`;
    $$('#fdNames .opt').forEach((b) => b.addEventListener('click', () => fdPickName(b.dataset.k)));
    $('#fdS2').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function fdPickName(k) {
    const C = FD.cur;
    if (C.stage !== 'name') return;
    const key = F.items[C.idx][1];
    C.name = k;
    $$('#fdNames .opt').forEach((b) => { b.disabled = true; if (b.dataset.k === key) b.classList.add('correct'); else if (b.dataset.k === k) b.classList.add('wrong'); });
    fdFinish();
  }
  function fdFinish() {
    const C = FD.cur;
    C.stage = 'done';
    const [, key, why, looks] = F.items[C.idx];
    const right = catOf(key);
    const catOk = C.cat === right;
    const allOk = catOk && (key === 'none' || C.name === key);
    FD.n++;
    if (allOk) FD.ok++; else FD.wrong.push(C.idx);
    const r = S.tr.fal[C.idx] || (S.tr.fal[C.idx] = { a: 0, c: 0, k: 0 });
    r.a++;
    if (allOk) { r.c++; r.k++; } else r.k = 0;
    save();
    const nearTxt = (F.near[key] || []).filter((k) => F.list[k]).slice(0, 3).map((k) => F.list[k][0]).join('、');
    $('#fdFb').innerHTML = `<div class="feedback ${allOk ? 'ok' : 'bad'}">
      <div class="verdict">${allOk ? '✅ 兩步都啱！' : key === 'none' ? '❌ 呢個其實唔係謬誤' : catOk ? '❌ 大類啱，具體謬誤揀錯' : '❌ 大類揀錯'}</div>
      ${key === 'none' ? `<div><b>唔係謬誤</b>${looks && F.list[looks] ? `——表面似「${esc(F.list[looks][0])}」，但推論合理` : ''}</div>` : `<div><b>${esc(fname(key))}</b> · 四不：<b>${F.cats[right]}</b></div>`}
      <div style="margin-top:.3rem">💡 ${esc(why)}</div>
      ${key !== 'none' ? `<div class="small muted" style="margin-top:.3rem">定義：${esc(F.list[key][3])}${nearTxt ? ` · 易混：${esc(nearTxt)}` : ''}</div>` : ''}</div>`;
    $('#fdNext').style.display = '';
    $('#fdNext').focus({ preventScroll: true });
    $('#fdFb').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function fdNext() { if (!FD.cur || FD.cur.stage !== 'done') return; FD.i++; renderFD(); window.scrollTo(0, 0); }
  function fdEnd() {
    onKey = null;
    const wl = FD.wrong;
    app.innerHTML = `<div class="qbox"><div class="card"><h1>🏁 謬誤訓練完成</h1><div class="stat">${pct(FD.ok, FD.n)}%</div><div class="muted">兩步全對 ${FD.ok} / ${FD.n}</div>
      <div class="row" style="margin-top:1rem">${wl.length ? '<button class="btn primary" id="fdRedo">🔁 即刻重做今輪錯題</button>' : ''}<a class="btn" href="#/fallacy">新一輪</a><a class="btn" href="#/home">返首頁</a></div></div>
      ${wl.length ? `<div class="card"><h2 style="margin-top:0">今輪錯題（${wl.length}）</h2>${wl.map((i) => { const [sc, key, why] = F.items[i]; return `<div class="review-item"><div class="scenario">${esc(sc)}</div><div><b>${key === 'none' ? '唔係謬誤' : esc(fname(key)) + ' · ' + F.cats[catOf(key)]}</b></div><div class="small">💡 ${esc(why)}</div></div>`; }).join('')}</div>` : '<div class="card">全中 🎉</div>'}</div>`;
    const r = $('#fdRedo');
    if (r) r.onclick = () => { FD = { list: shuffle(wl), i: 0, n: 0, ok: 0, wrong: [], cur: null }; renderFD(); };
  }

  applySettings();
  route();
})();
