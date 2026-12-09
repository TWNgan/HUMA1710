// Shared logic engine: propositional formulas (parser, truth tables, shortcut method),
// categorical syllogisms (validity, rules, Venn), square of opposition, immediate inference.
// Works in the browser (window.LOGIC) and in Node (module.exports) so build.js can generate questions.
(function (root) {
  'use strict';

  // =====================================================================
  // 1. Propositional formulas
  // =====================================================================
  const SYM = {
    slides: { not: '~', and: '&', or: 'V', imp: '→', iff: '≡' },
    copi: { not: '~', and: '·', or: 'v', imp: '⊃', iff: '≡' },
  };
  const OPNAME = { not: '否定 ~', and: '並取 &', or: '或取 V', imp: '涵蘊 →', iff: '全等 ≡' };

  function tokenize(src) {
    const toks = [];
    const s = String(src);
    let i = 0;
    const prevOperand = () => { const t = toks[toks.length - 1]; return !!t && (t.k === 'var' || t.k === ')'); };
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      const rest = s.slice(i);
      let m;
      if ((m = rest.match(/^(<->|<=>)/))) { toks.push({ k: 'op', op: 'iff' }); i += m[1].length; continue; }
      if ((m = rest.match(/^(->|=>|→|⊃|⇒|>)/))) { toks.push({ k: 'op', op: 'imp' }); i += m[1].length; continue; }
      if ((m = rest.match(/^(↔|≡|⇔|=)/))) { toks.push({ k: 'op', op: 'iff' }); i += 1; continue; }
      if ((m = rest.match(/^(&|·|∧|\^|\*|\.|＆)/))) { toks.push({ k: 'op', op: 'and' }); i += 1; continue; }
      if ((m = rest.match(/^(∨|\||\+|V)/))) { toks.push({ k: 'op', op: 'or' }); i += 1; continue; }
      if ((m = rest.match(/^(~|¬|-|!|～|－)/))) { toks.push({ k: 'not' }); i += 1; continue; }
      if ('([{（'.includes(c)) { toks.push({ k: '(' }); i++; continue; }
      if (')]}）'.includes(c)) { toks.push({ k: ')' }); i++; continue; }
      // lowercase v: disjunction when it follows an operand, otherwise a variable
      if (c === 'v' && prevOperand()) { toks.push({ k: 'op', op: 'or' }); i++; continue; }
      if (/[a-zA-Z]/.test(c)) { toks.push({ k: 'var', name: c.toLowerCase() }); i++; continue; }
      throw new Error('唔識呢個符號：「' + c + '」');
    }
    return toks;
  }

  const PREC = { iff: 1, imp: 2, or: 3, and: 4 };

  // Parse into an AST and the official "one symbol per cell" layout (parentheses stick to the neighbouring cell).
  function parse(src) {
    const toks = tokenize(src);
    if (!toks.length) throw new Error('公式係空白嘅');
    let pos = 0;
    const nodes = [];
    const mk = (o) => { o.id = nodes.length; nodes.push(o); return o; };
    function unary() {
      const t = toks[pos];
      if (!t) throw new Error('公式唔完整（結尾欠咗嘢）');
      if (t.k === 'not') { const ti = pos++; const a = unary(); return mk({ t: 'not', a, tok: ti }); }
      if (t.k === '(') {
        pos++;
        const e = binary(1);
        if (!toks[pos] || toks[pos].k !== ')') throw new Error('括號唔齊');
        pos++;
        return e;
      }
      if (t.k === 'var') { pos++; return mk({ t: 'var', name: t.name, tok: pos - 1 }); }
      if (t.k === ')') throw new Error('多咗一個「)」或者括號入面冇嘢');
      throw new Error('連詞前面欠咗變量');
    }
    function binary(minPrec) {
      let left = unary();
      for (;;) {
        const t = toks[pos];
        if (!t || t.k !== 'op') break;
        const p = PREC[t.op];
        if (p < minPrec) break;
        const ti = pos++;
        const right = binary(t.op === 'imp' ? p : p + 1);
        left = mk({ t: t.op, a: left, b: right, tok: ti });
      }
      return left;
    }
    const rootNode = binary(1);
    if (pos !== toks.length) throw new Error(toks[pos].k === ')' ? '多咗一個「)」' : '兩個變量之間欠咗連詞');
    const byTok = {};
    nodes.forEach((n) => { byTok[n.tok] = n; });
    const cells = [];
    let pre = '';
    toks.forEach((t, i) => {
      if (t.k === '(') pre += '(';
      else if (t.k === ')') cells[cells.length - 1].post += ')';
      else { cells.push({ node: byTok[i], pre, post: '' }); pre = ''; }
    });
    cells.forEach((c, i) => { c.node.cell = i; });
    // parent / depth
    (function walk(n, parent, depth) {
      n.parent = parent; n.depth = depth;
      if (n.a) walk(n.a, n, depth + 1);
      if (n.b) walk(n.b, n, depth + 1);
    })(rootNode, null, 0);
    const vars = [...new Set(nodes.filter((n) => n.t === 'var').map((n) => n.name))].sort();
    return { src: String(src), root: rootNode, nodes, cells, vars };
  }

  function symOf(n, style) { const S = SYM[style || 'slides']; return n.t === 'var' ? n.name : S[n.t]; }
  function cellText(c, style) { return c.pre + symOf(c.node, style) + c.post; }
  function text(n, style, top) {
    const S = SYM[style || 'slides'];
    if (n.t === 'var') return n.name;
    if (n.t === 'not') return S.not + (n.a.t === 'var' || n.a.t === 'not' ? text(n.a, style) : '(' + text(n.a, style, true) + ')');
    const w = (x) => (x.t === 'var' || x.t === 'not' ? text(x, style) : '(' + text(x, style, true) + ')');
    const s = w(n.a) + ' ' + S[n.t] + ' ' + w(n.b);
    return top === false ? '(' + s + ')' : s;
  }
  function formulaText(f, style) { return text(f.root, style, true); }
  // label for explanations: compound sub-formulas in brackets; the main connective is called 主項
  function lab(n, style) {
    if (n.t === 'var') return n.name;
    if (!n.parent) return '主項「' + SYM[style || 'slides'][n.t] + '」';
    return n.t === 'not' ? text(n, style) : '(' + text(n, style, true) + ')';
  }

  function evalNode(n, env) {
    switch (n.t) {
      case 'var': return env[n.name] ? 1 : 0;
      case 'not': return 1 - evalNode(n.a, env);
      case 'and': return evalNode(n.a, env) & evalNode(n.b, env);
      case 'or': return evalNode(n.a, env) | evalNode(n.b, env);
      case 'imp': return evalNode(n.a, env) && !evalNode(n.b, env) ? 0 : 1;
      case 'iff': return evalNode(n.a, env) === evalNode(n.b, env) ? 1 : 0;
    }
    throw new Error('bad node');
  }
  function evalAll(f, env) { const out = {}; f.nodes.forEach((n) => { out[n.id] = evalNode(n, env); }); return out; }

  // Rows follow the slides: p = 1100…, q = 1010… (1 first).
  function truthTable(f) {
    const n = f.vars.length;
    const rows = [];
    for (let i = 0; i < 1 << n; i++) {
      const env = {};
      f.vars.forEach((v, k) => { env[v] = 1 - ((i >> (n - 1 - k)) & 1); });
      rows.push({ env, vals: evalAll(f, env) });
    }
    const main = rows.map((r) => r.vals[f.root.id]);
    const kind = main.every((x) => x === 1) ? 'taut' : main.every((x) => x === 0) ? 'contra' : 'contin';
    return { rows, main, kind };
  }
  function classify(f) { return truthTable(f).kind; }
  const KIND_ZH = { taut: '恆真句（對確）', contra: '矛盾句（不對確）', contin: '適然句（不對確）' };

  // ---------- shortcut method (歸謬法) ----------
  // Assume the main connective = target, propagate forced values in rounds ("steps"),
  // split into cases when stuck, stop when a case completes without contradiction.
  function cloneSt(st) {
    return { val: new Map(st.val), step: new Map(st.step), log: st.log.slice(), path: st.path.slice(), assumedAt: Object.assign({}, st.assumedAt) };
  }
  function known(st, n) { return st.val.has(n.id); }
  function V(st, n) { return st.val.get(n.id); }
  function upValue(st, n) {
    const a = n.a && known(st, n.a) ? V(st, n.a) : undefined;
    const b = n.b && known(st, n.b) ? V(st, n.b) : undefined;
    switch (n.t) {
      case 'not': return a === undefined ? undefined : 1 - a;
      case 'and': if (a === 0 || b === 0) return 0; if (a === 1 && b === 1) return 1; return undefined;
      case 'or': if (a === 1 || b === 1) return 1; if (a === 0 && b === 0) return 0; return undefined;
      case 'imp': if (a === 0 || b === 1) return 1; if (a === 1 && b === 0) return 0; return undefined;
      case 'iff': return a === undefined || b === undefined ? undefined : (a === b ? 1 : 0);
    }
    return undefined;
  }
  function satisfied(st, n) { return n.t === 'var' || !known(st, n) || upValue(st, n) === V(st, n); }

  // Deductions come in three phases, tried in order each round (mirrors how the official answers read):
  //  A = values forced outright (~, & = 1, V = 0, → = 0) and copying a variable's value to its other occurrences
  //  B = computing a connective from sub-formulas that are already known (this is where most contradictions show up)
  //  C = forced values that need one known side (& = 0 with one side 1, V = 1 with one side 0, → = 1 with p = 1 or q = 0, ≡ with one side known)
  function deductions(f, st, phase, style, onlyFrom) {
    const out = [];
    const L = (n) => lab(n, style);
    const push = (node, v, why) => { out.push({ node, v, why }); };
    if (phase === 'A' || phase === 'C') {
      for (const c of f.cells) {
        const n = c.node;
        if (onlyFrom && n !== onlyFrom) continue;
        if (!known(st, n)) continue;
        const v = V(st, n);
        const ka = n.a && known(st, n.a), kb = n.b && known(st, n.b);
        const a = ka ? V(st, n.a) : undefined, b = kb ? V(st, n.b) : undefined;
        if (phase === 'A') {
          switch (n.t) {
            case 'var':
              for (const o of f.nodes) if (o.t === 'var' && o.name === n.name && o !== n) push(o, v, `同一變量 ${n.name} 喺其他位置都要 = ${v}`);
              break;
            case 'not': push(n.a, 1 - v, `${L(n)} = ${v}`); break;
            case 'and': if (v === 1) { push(n.a, 1, `${L(n)} = 1（& 要兩邊都係 1）`); push(n.b, 1, `${L(n)} = 1（& 要兩邊都係 1）`); } break;
            case 'or': if (v === 0) { push(n.a, 0, `${L(n)} = 0（V 要兩邊都係 0）`); push(n.b, 0, `${L(n)} = 0（V 要兩邊都係 0）`); } break;
            case 'imp': if (v === 0) { push(n.a, 1, `${L(n)} = 0（→ 只有「1 → 0」先係 0）`); push(n.b, 0, `${L(n)} = 0（→ 只有「1 → 0」先係 0）`); } break;
          }
        } else {
          switch (n.t) {
            case 'and': if (v === 0) { if (a === 1) push(n.b, 0, `${L(n)} = 0 而 ${L(n.a)} = 1`); if (b === 1) push(n.a, 0, `${L(n)} = 0 而 ${L(n.b)} = 1`); } break;
            case 'or': if (v === 1) { if (a === 0) push(n.b, 1, `${L(n)} = 1 而 ${L(n.a)} = 0`); if (b === 0) push(n.a, 1, `${L(n)} = 1 而 ${L(n.b)} = 0`); } break;
            case 'imp': if (v === 1) { if (a === 1) push(n.b, 1, `${L(n)} = 1 而前件 ${L(n.a)} = 1`); if (b === 0) push(n.a, 0, `${L(n)} = 1 而後件 ${L(n.b)} = 0`); } break;
            case 'iff':
              if (ka) push(n.b, v ? a : 1 - a, `${L(n)} = ${v} 而 ${L(n.a)} = ${a}`);
              if (kb) push(n.a, v ? b : 1 - b, `${L(n)} = ${v} 而 ${L(n.b)} = ${b}`);
              break;
          }
        }
      }
    } else {
      for (const c of f.cells) {
        const n = c.node;
        if (n.t === 'var') continue;
        const u = upValue(st, n);
        if (u === undefined) continue;
        if (known(st, n) && V(st, n) === u) continue;
        const parts = [n.a, n.b].filter((x) => x && known(st, x)).map((x) => `${L(x)} = ${V(st, x)}`).join('、');
        push(n, u, `由 ${parts} 計出 ${L(n)} = ${u}`);
      }
    }
    // keep only new information or conflicts
    return out.filter((d) => !known(st, d.node) || V(st, d.node) !== d.v);
  }

  function applyRound(f, st, ded, k, style) {
    const groups = new Map();
    const whyNow = new Map();
    for (const d of ded) {
      const n = d.node;
      if (known(st, n)) {
        if (V(st, n) !== d.v) {
          const old = V(st, n), oldStep = st.step.get(n.id);
          const bodyNew = d.why.startsWith('由 ') ? d.why.replace(/ = \d$/, '') + ` 要係 ${d.v}` : `${d.why} ⇒ ${lab(n, style)} 要係 ${d.v}`;
          const text = whyNow.has(n.id)
            ? `${bodyNew}；但同一步 ${whyNow.get(n.id)} ⇒ ${lab(n, style)} 要係 ${old} ⇒ <b class="contra">矛盾 ✗</b>`
            : `${bodyNew}，但 Step ${oldStep} 已經係 ${old} ⇒ <b class="contra">矛盾 ✗</b>`;
          st.log.push({ step: k, text, conflict: true });
          return { conflict: { node: n, want: d.v, had: old, step: k, oldStep } };
        }
        continue;
      }
      st.val.set(n.id, d.v);
      st.step.set(n.id, k);
      whyNow.set(n.id, d.why);
      if (!groups.has(d.why)) groups.set(d.why, []);
      groups.get(d.why).push(`${lab(n, style)} = ${d.v}`);
    }
    for (const [why, list] of groups) st.log.push({ step: k, text: why.startsWith('由 ') ? why : `${why} ⇒ ${[...new Set(list)].join('、')}` });
    return null;
  }

  function propagate(f, st, k, style) {
    for (;;) {
      let ded = [];
      for (const ph of ['A', 'B', 'C']) { ded = deductions(f, st, ph, style); if (ded.length) break; }
      if (!ded.length) return { ok: true, step: k };
      k++;
      const r = applyRound(f, st, ded, k, style);
      if (r) return { ok: false, step: k, conflict: r.conflict };
    }
  }

  function solve(f, target, opts) {
    opts = opts || {};
    const style = opts.style || 'slides';
    const maxLeaves = opts.maxLeaves || 64;
    const leaves = [];
    let truncated = false;
    const st0 = { val: new Map(), step: new Map(), log: [], path: [], assumedAt: {} };
    st0.val.set(f.root.id, target);
    st0.step.set(f.root.id, 1);
    st0.log.push({ step: 1, text: `假設${f.root.t === 'var' ? '主項 ' + f.root.name : lab(f.root, style)} = ${target}` });
    if (f.root.t !== 'var') {
      const r = applyRound(f, st0, deductions(f, st0, 'A', style, f.root), 1, style);
      if (r) { leaves.push({ name: '', st: st0, result: 'contra', conflict: r.conflict }); return finish(); }
    }
    const caseName = (parent, depth, i) => (depth === 0 ? String(i + 1) : depth === 1 ? parent + 'ab'[i] : parent + '-' + (i + 1));

    function explore(st, k, name, depth) {
      if (leaves.length >= maxLeaves) { truncated = true; return; }
      const r = propagate(f, st, k, style);
      if (!r.ok) { leaves.push({ name, st, result: 'contra', conflict: r.conflict }); return; }
      const unknownVars = f.vars.filter((v) => !f.nodes.some((n) => n.t === 'var' && n.name === v && known(st, n)));
      const allSat = f.nodes.every((n) => satisfied(st, n));
      if (allSat) {
        // every constraint is already met: remaining variables are free
        if (unknownVars.length) {
          const kk = r.step + 1;
          unknownVars.forEach((v) => { st.assumedAt[v] = kk; });
          st.log.push({ step: kk, text: `其餘變量 ${unknownVars.join('、')} 填 1 或 0 都唔會矛盾（寫 1/0）` });
          st.freeFill = { vars: unknownVars, step: kk };
        }
        leaves.push({ name, st, result: 'ok' });
        return;
      }
      // choose a split: a known ≡ whose two sides are both unknown (official Case 1 / Case 2), else the first unknown variable
      const iffNode = f.cells.map((c) => c.node).filter((n) => n.t === 'iff' && known(st, n) && !known(st, n.a) && !known(st, n.b)).sort((x, y) => x.depth - y.depth)[0];
      // official layout: when the main connective is ≡, its Case 1 / Case 2 values are written in Step 1
      const kk = iffNode === f.root && r.step === 1 ? 1 : r.step + 1;
      const branches = [];
      if (iffNode) {
        const v = V(st, iffNode);
        for (const left of [1, 0]) {
          const right = v ? left : 1 - left;
          branches.push({ text: `假設左邊 ${lab(iffNode.a, style)} = ${left}、右邊 ${lab(iffNode.b, style)} = ${right}`, set: [[iffNode.a, left], [iffNode.b, right]] });
        }
      } else {
        const v = unknownVars[0];
        for (const val of [1, 0]) branches.push({ text: `假設 ${v} = ${val}`, set: f.nodes.filter((n) => n.t === 'var' && n.name === v).map((n) => [n, val]), assume: v });
      }
      for (let i = 0; i < branches.length; i++) {
        const br = branches[i];
        const st2 = cloneSt(st);
        const nm = caseName(name, depth, i);
        st2.path.push({ name: nm, text: br.text, step: kk, assume: br.assume || null });
        st2.log.push({ step: kk, text: `<b>Case ${nm}</b>：${br.text}`, caseStart: nm });
        for (const [n, val] of br.set) { st2.val.set(n.id, val); st2.step.set(n.id, kk); }
        if (br.assume) st2.assumedAt[br.assume] = kk;
        explore(st2, kk, nm, depth + 1);
        if (leaves.length && leaves[leaves.length - 1].result === 'ok') return; // one consistent case is enough
      }
    }
    explore(st0, 1, '', 0);
    return finish();

    function finish() {
      const possible = leaves.some((l) => l.result === 'ok');
      const out = leaves.map((l) => render(l));
      return { target, possible, truncated, cases: out, conclusion: conclusion(f, target, possible, leaves, style) };
    }
    function render(l) {
      const st = l.st;
      const cells = f.cells.map((c) => {
        const n = c.node;
        if (!known(st, n)) return { v: null, step: null };
        return { v: V(st, n), step: st.step.get(n.id) };
      });
      if (l.result === 'contra' && l.conflict) cells[l.conflict.node.cell].red = true;
      if (l.result === 'ok') {
        // complete the assignment (free variables default to 1) and work out which variables are genuinely free
        const env = {};
        f.vars.forEach((v) => {
          const o = f.nodes.find((n) => n.t === 'var' && n.name === v && known(st, n));
          env[v] = o ? V(st, o) : 1;
        });
        // variables left over at the end are free together; then test split variables, latest assumption first
        const fillVars = st.freeFill ? st.freeFill.vars : [];
        const cand = fillVars.concat(f.vars.filter((v) => st.assumedAt[v] !== undefined && !fillVars.includes(v)).sort((x, y) => st.assumedAt[y] - st.assumedAt[x]));
        const free = [];
        for (const v of cand) {
          const trial = free.concat([v]);
          const fixedBefore = f.nodes.filter((n) => known(st, n) && st.step.get(n.id) < st.assumedAt[v]);
          let ok = true;
          for (let m = 0; m < 1 << trial.length && ok; m++) {
            const e = Object.assign({}, env);
            trial.forEach((x, i) => { if (m >> i & 1) e[x] = 1 - e[x]; });
            const vals = evalAll(f, e);
            if (vals[f.root.id] !== target) ok = false;
            else if (fixedBefore.some((n) => vals[n.id] !== V(st, n))) ok = false;
          }
          if (ok) free.push(v);
        }
        const combos = [];
        for (let m = 0; m < 1 << free.length; m++) {
          const e = Object.assign({}, env);
          free.forEach((x, i) => { if (m >> i & 1) e[x] = 1 - e[x]; });
          combos.push(evalAll(f, e));
        }
        const fill = st.freeFill;
        f.cells.forEach((c, i) => {
          const n = c.node;
          const vs = [...new Set(combos.map((vals) => vals[n.id]))];
          const base = combos[0][n.id];
          if (cells[i].v === null) {
            cells[i].v = base;
            cells[i].step = fill ? fill.step : null;
          }
          if (vs.length > 1) cells[i].alt = 1 - cells[i].v;
        });
        l.env = env;
        l.free = free;
        // a split variable that turns out to be free: say so (the official answers write 1/0 there)
        l.st.path.forEach((p) => {
          if (p.assume && free.includes(p.assume) && !p.note) {
            p.note = `（其實 ${p.assume} 填 1 或 0 都得）`;
            const lg = l.st.log.find((x) => x.caseStart === p.name);
            if (lg) lg.text += p.note;
          }
        });
      }
      return { name: l.name, path: l.st.path, result: l.result, cells, log: l.st.log, conflict: l.conflict ? { cell: l.conflict.node.cell, label: lab(l.conflict.node, style), step: l.conflict.step } : null, env: l.env || null, free: l.free || [] };
    }
  }

  function conclusion(f, target, possible, leaves, style) {
    const multi = leaves.length > 1;
    if (target === 0) {
      if (possible) {
        const c = leaves.find((l) => l.result === 'ok');
        return {
          en: `There is no contradiction in completing the assignment of truth-values${c && c.name ? ` (Case ${c.name})` : ''}, i.e. there is at least one "0" in the main column. Thus, it is invalid.`,
          zh: `推論過程中${c && c.name ? `（Case ${c.name}）` : ''}沒有出現矛盾，代表主項有「0」的存在，所以這論證形式是不對確的。`,
        };
      }
      const which = leaves.map((l) => l.conflict && lab(l.conflict.node, style)).filter(Boolean);
      return {
        en: multi ? `We have contradictions in all the cases above, i.e. there is no "0" in the main column. Thus, the formula is a tautology and it is valid.`
          : `We have a contradiction for ${which[0] || 'the assignment'}, i.e. there is no "0" in the main column. Thus, it is valid.`,
        zh: multi ? '所有 Case 都出現矛盾，因此主項並沒有出現「0」的可能性，即係恆真句，這論證形式是對確的。'
          : `因為 ${which[0] || ''} 出現矛盾，因此這論證形式的主項並沒有出現「0」的可能性，也就是說這論證形式是對確的。`,
      };
    }
    if (possible) {
      return {
        en: 'There is no contradiction in completing the assignment of truth-values, i.e. there is at least one "1" in the main column. Thus, the formula is not a contradiction.',
        zh: '推論過程中沒有出現矛盾，代表主項有「1」的存在，所以這條式唔係矛盾句。',
      };
    }
    return {
      en: `We have ${multi ? 'contradictions in all the cases' : 'a contradiction'}, i.e. there is no "1" in the main column. Thus, the formula is a contradiction.`,
      zh: '所有情況都出現矛盾，主項冇可能係「1」，所以這條式是矛盾句。',
    };
  }

  // Claim judging: 'valid' | 'taut' | 'invalid' | 'contra' | 'contin'
  const CLAIM_ZH = { valid: '對確', taut: '恆真句', invalid: '不對確', contra: '矛盾句', contin: '適然句' };
  function judge(f, claim, opts) {
    const kind = classify(f);
    const answer = { valid: kind === 'taut', taut: kind === 'taut', invalid: kind !== 'taut', contra: kind === 'contra', contin: kind === 'contin' }[claim];
    const needs = claim === 'contra' ? [1] : claim === 'contin' ? [0, 1] : [0];
    const proofs = {};
    for (const t of needs) {
      proofs[t] = solve(f, t, opts);
      if (claim === 'contin' && !proofs[t].possible) break; // one side impossible is already enough
    }
    return { kind, answer, needs, proofs };
  }

  // =====================================================================
  // 2. Categorical propositions & syllogisms
  // =====================================================================
  const FIG = { 1: [['M', 'P'], ['S', 'M']], 2: [['P', 'M'], ['S', 'M']], 3: [['M', 'P'], ['M', 'S']], 4: [['P', 'M'], ['M', 'S']] };
  // region number -> [s, p, m] membership (numbering used in the notes: ①S only … ⑦ all three, ⑧ outside)
  const REG = { 1: [1, 0, 0], 2: [0, 1, 0], 3: [0, 0, 1], 4: [1, 1, 0], 5: [1, 0, 1], 6: [0, 1, 1], 7: [1, 1, 1], 8: [0, 0, 0] };
  const IDX = { S: 0, P: 1, M: 2 };
  const DIST = { A: [1, 0], E: [1, 1], I: [0, 0], O: [0, 1] };
  const KINDS = ['A', 'E', 'I', 'O'];
  const isNeg = (k) => k === 'E' || k === 'O';
  const isUniv = (k) => k === 'A' || k === 'E';

  function holds(kind, a, b, nonEmpty) {
    const ia = IDX[a], ib = IDX[b];
    const regs = nonEmpty.map((r) => REG[r]);
    if (kind === 'A') return !regs.some((r) => r[ia] && !r[ib]);
    if (kind === 'E') return !regs.some((r) => r[ia] && r[ib]);
    if (kind === 'I') return regs.some((r) => r[ia] && r[ib]);
    return regs.some((r) => r[ia] && !r[ib]);
  }
  function sylValid(mood, fig, exist) {
    const [[a1, b1], [a2, b2]] = FIG[fig];
    for (let m = 0; m < 256; m++) {
      const ne = [];
      for (let r = 1; r <= 8; r++) if (m >> (r - 1) & 1) ne.push(r);
      if (exist && !exist.every((t) => ne.some((r) => REG[r][IDX[t]]))) continue;
      if (holds(mood[0], a1, b1, ne) && holds(mood[1], a2, b2, ne) && !holds(mood[2], 'S', 'P', ne)) return false;
    }
    return true;
  }
  const ALL_FORMS = [];
  for (const a of KINDS) for (const b of KINDS) for (const c of KINDS) for (const g of [1, 2, 3, 4]) ALL_FORMS.push([a + b + c, g]);
  const VALID_FORMS = ALL_FORMS.filter(([m, g]) => sylValid(m, g));
  const COND_FORMS = ALL_FORMS.filter(([m, g]) => !sylValid(m, g)).map(([m, g]) => {
    const need = ['S', 'P', 'M'].find((t) => sylValid(m, g, [t]));
    return need ? [m, g, need] : null;
  }).filter(Boolean);

  const FORM_NAMES = { 'AAA-1': 'Barbara', 'EAE-1': 'Celarent', 'AII-1': 'Darii', 'EIO-1': 'Ferio', 'AEE-2': 'Camestres', 'EAE-2': 'Cesare', 'AOO-2': 'Baroko', 'EIO-2': 'Festino', 'IAI-3': 'Disamis', 'AII-3': 'Datisi', 'OAO-3': 'Bokardo', 'EIO-3': 'Ferison', 'AEE-4': 'Camenes', 'IAI-4': 'Dimaris', 'EIO-4': 'Fresison' };

  function sylAnalyze(mood, fig) {
    const [[a1, b1], [a2, b2]] = FIG[fig];
    const props = [
      { kind: mood[0], subj: a1, pred: b1, role: 'major' },
      { kind: mood[1], subj: a2, pred: b2, role: 'minor' },
      { kind: mood[2], subj: 'S', pred: 'P', role: 'concl' },
    ];
    props.forEach((p) => { p.sd = DIST[p.kind][0]; p.pd = DIST[p.kind][1]; });
    const occ = { S: [], P: [], M: [] };
    props.forEach((p, i) => { occ[p.subj].push({ i, d: p.sd }); occ[p.pred].push({ i, d: p.pd }); });
    const cnt = (t) => occ[t].filter((o) => o.d).length;
    const negP = props.slice(0, 2).filter((p) => isNeg(p.kind)).length;
    const negC = isNeg(mood[2]) ? 1 : 0;
    const salmon = {
      r1: { ok: cnt('M') === 1, count: cnt('M') },
      r2: { ok: cnt('S') !== 1 && cnt('P') !== 1, S: cnt('S'), P: cnt('P') },
      r3: { ok: negP === negC, negP, negC },
      r4: { ok: isUniv(mood[0]) || isUniv(mood[1]) },
    };
    const inConcl = (t) => occ[t].some((o) => o.i === 2 && o.d);
    const inPrem = (t) => occ[t].some((o) => o.i < 2 && o.d);
    const copi = {
      r2: !occ.M.some((o) => o.d), // undistributed middle
      r3maj: inConcl('P') && !inPrem('P'),
      r3min: inConcl('S') && !inPrem('S'),
      r4: negP === 2,
      r5: negP === 1 && !negC,
      r5b: negP === 0 && negC === 1, // affirmative premises, negative conclusion
      r6: !isUniv(mood[2]) && isUniv(mood[0]) && isUniv(mood[1]),
    };
    const valid = sylValid(mood, fig);
    const cond = valid ? null : (['S', 'P', 'M'].find((t) => sylValid(mood, fig, [t])) || null);
    return { mood, fig, form: mood + '-' + fig, name: FORM_NAMES[mood + '-' + fig] || null, props, occ, salmon, copi, valid, cond, venn: venn(mood, fig) };
  }
  const COPI_NAMES = {
    r2: '中詞不周延的謬誤 (undistributed middle)',
    r3maj: '大詞不當周延 (illicit major)',
    r3min: '小詞不當周延 (illicit minor)',
    r4: '排斥性前提的謬誤 (exclusive premises)',
    r5: '否定前提推出肯定結論的謬誤',
    r5b: '肯定前提推出否定結論',
    r6: '存在的謬誤 (existential fallacy)',
  };
  const COPI_RULE = { r2: 'Copi 規則 2', r3maj: 'Copi 規則 3', r3min: 'Copi 規則 3', r4: 'Copi 規則 4', r5: 'Copi 規則 5', r5b: '（質的規則）', r6: 'Copi 規則 6' };

  // Venn: universal premises shade, particular premises put an X in the candidate regions (on the line if two remain).
  function regionsWhere(x, xv, y, yv) {
    const out = [];
    for (let r = 1; r <= 7; r++) if (REG[r][IDX[x]] === xv && REG[r][IDX[y]] === yv) out.push(r);
    return out;
  }
  function venn(mood, fig) {
    const [[a1, b1], [a2, b2]] = FIG[fig];
    const prem = [{ kind: mood[0], a: a1, b: b1 }, { kind: mood[1], a: a2, b: b2 }];
    const shaded = new Set();
    const steps = [];
    const order = prem.slice().sort((x, y) => (isUniv(y.kind) ? 1 : 0) - (isUniv(x.kind) ? 1 : 0));
    const xs = [];
    for (const p of order) {
      if (p.kind === 'A') { const rs = regionsWhere(p.a, 1, p.b, 0); rs.forEach((r) => shaded.add(r)); steps.push({ p, shade: rs }); }
      else if (p.kind === 'E') { const rs = regionsWhere(p.a, 1, p.b, 1); rs.forEach((r) => shaded.add(r)); steps.push({ p, shade: rs }); }
      else {
        const cand = regionsWhere(p.a, 1, p.b, p.kind === 'I' ? 1 : 0).filter((r) => !shaded.has(r));
        xs.push({ regions: cand, p });
        steps.push({ p, x: cand });
      }
    }
    const c = mood[2];
    let ok;
    if (c === 'A') ok = [1, 5].every((r) => shaded.has(r));
    else if (c === 'E') ok = [4, 7].every((r) => shaded.has(r));
    else if (c === 'I') ok = xs.some((x) => x.regions.length && x.regions.every((r) => r === 4 || r === 7));
    else ok = xs.some((x) => x.regions.length && x.regions.every((r) => r === 1 || r === 5));
    const need = { A: [1, 5], E: [4, 7], I: [4, 7], O: [1, 5] }[c];
    return { shaded: [...shaded].sort(), xs: xs.map((x) => ({ regions: x.regions, kind: x.p.kind, a: x.p.a, b: x.p.b })), steps, ok, need };
  }

  function sentence(kind, x, y) {
    if (kind === 'A') return `所有${x}都是${y}`;
    if (kind === 'E') return `沒有${x}是${y}`;
    if (kind === 'I') return `有些${x}是${y}`;
    return `有些${x}不是${y}`;
  }

  // =====================================================================
  // 3. Square of opposition & immediate inference
  // =====================================================================
  // returns 1 (true), 0 (false) or null (undetermined)
  function squareInfer(known, v, other, boolean) {
    if (known === other) return v;
    const contra = { A: 'O', O: 'A', E: 'I', I: 'E' };
    if (contra[known] === other) return 1 - v;
    if (boolean) return null;
    const T = {
      A: { 1: { E: 0, I: 1, O: 0 }, 0: { E: null, I: null, O: 1 } },
      E: { 1: { A: 0, I: 0, O: 1 }, 0: { A: null, I: 1, O: null } },
      I: { 1: { A: null, E: 0, O: null }, 0: { A: 0, E: 1, O: 1 } },
      O: { 1: { A: 0, E: null, I: null }, 0: { A: 1, E: 0, I: 1 } },
    };
    return T[known][v][other];
  }
  const RELATION = (x, y) => {
    const k = [x, y].sort().join('');
    return { AO: '互相矛盾 (contradictory)', EI: '互相矛盾 (contradictory)', AE: '正對反 (contrary)', IO: '負對反 (sub-contrary)', AI: '屬涵蘊 (sub-alternation)', EO: '屬涵蘊 (sub-alternation)' }[k] || '';
  };
  // Immediate inferences. plain = the result of the operation; ok = equivalent to the original;
  // limited = the traditional "by limitation" version (valid only with existential import).
  // negS / negP: replace the ORIGINAL subject / predicate by its complement (非X); swap: exchange subject and predicate.
  function immediate(op, kind) {
    if (op === 'conv') return { plain: { kind, swap: true, negS: false, negP: false }, ok: kind === 'E' || kind === 'I', limited: kind === 'A' ? { kind: 'I', swap: true, negS: false, negP: false } : null };
    if (op === 'obv') return { plain: { kind: { A: 'E', E: 'A', I: 'O', O: 'I' }[kind], swap: false, negS: false, negP: true }, ok: true, limited: null };
    return { plain: { kind, swap: true, negS: true, negP: true }, ok: kind === 'A' || kind === 'O', limited: kind === 'E' ? { kind: 'O', swap: true, negS: true, negP: true } : null };
  }
  function specText(spec, S, P) {
    const s = spec.negS ? '非' + S : S, p = spec.negP ? '非' + P : P;
    return spec.swap ? sentence(spec.kind, p, s) : sentence(spec.kind, s, p);
  }
  const OP_ZH = { conv: '換位 (conversion)', obv: '換質 (obversion)', contra: '異質換位 (contraposition)' };

  // =====================================================================
  // 4. Seeded random
  // =====================================================================
  function rng(seed) {
    let a = seed >>> 0;
    const next = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    return {
      next,
      int: (n) => Math.floor(next() * n),
      pick: (arr) => arr[Math.floor(next() * arr.length)],
      shuffle: (arr) => { arr = arr.slice(); for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; },
    };
  }

  // Random well-formed formula over the given variables (used for extra proof practice).
  function randomFormula(R, vars, depth) {
    const ops = ['and', 'or', 'imp', 'imp', 'iff'];
    function gen(d) {
      if (d <= 0 || (d < depth && R.next() < 0.25)) return R.next() < 0.25 ? { t: 'not', a: { t: 'var', name: R.pick(vars) } } : { t: 'var', name: R.pick(vars) };
      if (R.next() < 0.12) return { t: 'not', a: gen(d - 1) };
      return { t: R.pick(ops), a: gen(d - 1), b: gen(d - 1) };
    }
    const n = gen(depth);
    return text(n, 'slides', true);
  }

  const LOGIC = {
    SYM, OPNAME, tokenize, parse, text, formulaText, cellText, symOf, lab, evalNode, evalAll, truthTable, classify, KIND_ZH,
    solve, judge, CLAIM_ZH,
    FIG, REG, DIST, KINDS, isNeg, isUniv, sylValid, ALL_FORMS, VALID_FORMS, COND_FORMS, FORM_NAMES, sylAnalyze, COPI_NAMES, COPI_RULE, venn, sentence,
    squareInfer, RELATION, immediate, specText, OP_ZH,
    rng, randomFormula,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = LOGIC;
  else root.LOGIC = LOGIC;
})(typeof window !== 'undefined' ? window : this);
