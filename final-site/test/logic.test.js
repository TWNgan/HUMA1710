// Sanity checks for src/logic.js. Run: node test/logic.test.js
const L = require('../src/logic.js');
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.log('FAIL', msg); } };

// 1. Official answers (handout sample questions, optional class, slides)
const official = [
  ['((p → q) & ~p) → ~q', 'contin'], ['((p → q) & p) → q', 'taut'],
  ['((p V q) & ((p → r) & (q → s))) → (r V s)', 'taut'], ['((p → q) & q) → p', 'contin'],
  ['~p ≡ ((p & q) V (p → r))', 'contin'], ['(p & q) ≡ ~(p & q)', 'contra'], ['((p → q) & ~q) → ~p', 'taut'],
  ['p → (~p → (q v ~q))', 'taut'], ['(p → q) ≡ (~q → ~p)', 'taut'], ['(p ≡ q) ≡ ((~p → ~q) & (p → q))', 'taut'],
  ['(p & (q v r)) ≡ ((p v q) & (p v r))', 'contin'], ['((p → q) → r) ≡ ((q → p) → r)', 'contin'],
  ['p → (p → (q & ~q))', 'contin'], ['(((p → q) & (r → s)) & (q v s)) → (p v r)', 'contin'],
  ['(p & (q v r)) ≡ ((p & q) v (p & r))', 'taut'],
  ['(((p V r) & (p → q)) & (r → q)) → q', 'taut'], ['(p → q) ≡ ((p V q) ≡ q)', 'taut'],
  ['(p V (q & r)) ≡ ((p & q) V (p & r))', 'contin'], ['(((p → q) & p) → q) → (p & ~p)', 'contra'],
  ['~(p V ~p) → ((s V t) V (u & v))', 'taut'], ['((p → q) → p) → p', 'taut'],
  ['(p ⊃ q) · ~q ⊃ ~p', 'taut'], ['p -> (q -> p)', 'taut'], ['p <-> ~p', 'contra'],
];
for (const [src, kind] of official) {
  let f;
  try { f = L.parse(src); } catch (e) { ok(false, 'parse ' + src + ' ' + e.message); continue; }
  ok(L.classify(f) === kind, `classify ${src}: got ${L.classify(f)} want ${kind}`);
}
// O6 uses v as a variable: 7 distinct variables? p s t u v → 5
ok(L.parse('~(p V ~p) → ((s V t) V (u & v))').vars.join('') === 'pstuv', 'O6 vars ' + L.parse('~(p V ~p) → ((s V t) V (u & v))').vars.join(''));
ok(L.parse('q v ~q').vars.join('') === 'q', 'lowercase v as or');
ok(L.parse('((p → q) & ~p) → ~q').cells.map((c) => L.cellText(c)).join(' | ') === '((p | → | q) | & | ~ | p) | → | ~ | q', 'cells DA: ' + L.parse('((p → q) & ~p) → ~q').cells.map((c) => L.cellText(c)).join(' | '));
ok(L.parse('p → (~p → (q v ~q))').cells.map((c) => L.cellText(c)).join(' | ') === 'p | → | (~ | p | → | (q | V | ~ | q))', 'cells Q1');

// 2. Shortcut solver agrees with truth tables
function check(src) {
  const f = L.parse(src);
  const kind = L.classify(f);
  const s0 = L.solve(f, 0), s1 = L.solve(f, 1);
  if (s0.truncated || s1.truncated) return 'trunc';
  ok(s0.possible === (kind !== 'taut'), `solve0 ${src} kind=${kind} possible=${s0.possible}`);
  ok(s1.possible === (kind !== 'contra'), `solve1 ${src} kind=${kind} possible=${s1.possible}`);
  for (const s of [s0, s1]) {
    for (const c of s.cases) {
      if (c.result === 'ok') {
        // the displayed values must be a genuine assignment
        const vals = L.evalAll(f, c.env);
        ok(vals[f.root.id] === s.target, `env check ${src}`);
        f.cells.forEach((cell, i) => ok(c.cells[i].v === vals[cell.node.id], `cell value ${src} cell ${i}`));
        // every free variable really is free
        for (const v of c.free) { const e = Object.assign({}, c.env); e[v] = 1 - e[v]; ok(L.evalAll(f, e)[f.root.id] === s.target, `free ${v} in ${src}`); }
      } else {
        ok(c.conflict, 'contra case has conflict ' + src);
      }
      c.cells.forEach((cell) => { if (cell.v !== null) ok(cell.step >= 1, `step number ${src}`); });
    }
  }
  return kind;
}
official.forEach(([src]) => check(src));
const R = L.rng(12345);
const cnt = { taut: 0, contra: 0, contin: 0, trunc: 0 };
for (let i = 0; i < 3000; i++) {
  const vars = ['p', 'q', 'r', 's'].slice(0, 2 + R.int(3));
  const src = L.randomFormula(R, vars, 2 + R.int(3));
  cnt[check(src)]++;
}
console.log('random formulas', cnt);

// 3. Syllogisms
ok(L.VALID_FORMS.length === 15, 'valid forms ' + L.VALID_FORMS.length);
ok(L.COND_FORMS.length === 9, 'cond forms ' + L.COND_FORMS.length);
console.log('valid:', L.VALID_FORMS.map(([m, g]) => m + '-' + g).join(' '));
console.log('conditional:', L.COND_FORMS.map(([m, g, n]) => `${m}-${g}(${n})`).join(' '));
for (const [m, g] of L.ALL_FORMS) {
  const a = L.sylAnalyze(m, g);
  const salmonOK = a.salmon.r1.ok && a.salmon.r2.ok && a.salmon.r3.ok;
  ok(salmonOK === a.valid, `salmon ${m}-${g}`);
  const c = a.copi;
  const copiOK = !c.r2 && !c.r3maj && !c.r3min && !c.r4 && !c.r5 && !c.r6;
  ok(copiOK === a.valid, `copi ${m}-${g}`);
  ok(a.venn.ok === a.valid, `venn ${m}-${g} venn=${a.venn.ok} valid=${a.valid}`);
}
const ex = { 'AAA-1': true, 'AAA-2': false, 'AOO-2': true, 'AEE-1': false, 'OOO-1': false, 'EIO-1': true, 'EAE-2': true, 'AII-4': false, 'IAI-3': true, 'EAE-4': false, 'EOI-4': false, 'AOE-1': false, 'AIE-1': false, 'EIO-4': true, 'AEE-4': true };
for (const [k, v] of Object.entries(ex)) { const [m, g] = k.split('-'); ok(L.sylAnalyze(m, +g).valid === v, 'example ' + k); }
const a2 = L.sylAnalyze('AAA', 2);
ok(a2.salmon.r1.ok === false && a2.salmon.r2.ok === false && a2.copi.r2 && !a2.copi.r3maj && !a2.copi.r3min, 'AAA-2 rule profile');
const a4 = L.sylAnalyze('AEE', 1);
ok(a4.copi.r3maj && !a4.salmon.r1.ok, 'AEE-1 illicit major');
const v4 = L.sylAnalyze('AII', 4).venn;
ok(JSON.stringify(v4.shaded) === '[2,4]' && JSON.stringify(v4.xs[0].regions) === '[5,7]', 'AII-4 venn ' + JSON.stringify(v4));

// 4. Square / immediate inference
ok(L.squareInfer('A', 1, 'I', false) === 1 && L.squareInfer('A', 1, 'I', true) === null, 'square subalternation');
ok(L.squareInfer('I', 0, 'O', false) === 1 && L.squareInfer('O', 0, 'E', false) === 0, 'square misc');
ok(L.specText(L.immediate('contra', 'A').plain, '學生', '運動員') === '所有非運動員都是非學生', 'contraposition text ' + L.specText(L.immediate('contra', 'A').plain, '學生', '運動員'));
ok(L.specText(L.immediate('obv', 'O').plain, '學生', '運動員') === '有些學生是非運動員', 'obversion text');

// 5. Print two worked proofs for eyeballing
function show(src, t) {
  const f = L.parse(src);
  const s = L.solve(f, t);
  console.log('\n' + src + '  assume main=' + t + '  possible=' + s.possible);
  for (const c of s.cases) {
    console.log(' Case', c.name || '-', c.result, c.path.map((p) => p.text).join(' / '));
    console.log('  ' + f.cells.map((x) => L.cellText(x).padStart(4)).join(''));
    console.log('  ' + c.cells.map((x) => ((x.v === null ? '' : x.v + (x.alt !== undefined ? '/' + x.alt : '')) + (x.red ? '!' : '')).padStart(4)).join(''));
    console.log('  ' + c.cells.map((x) => String(x.step || '').padStart(4)).join(''));
    c.log.forEach((l) => console.log('   ' + l.step + ': ' + l.text.replace(/<[^>]+>/g, '')));
  }
  console.log(' ', s.conclusion.en);
}
show('((p → q) & ~p) → ~q', 0);
show('((p → q) & p) → q', 0);
show('(p → q) ≡ (~q → ~p)', 0);
show('p → (p → (q & ~q))', 0);
show('(((p → q) & (r → s)) & (q v s)) → (p v r)', 0);
show('(((p → q) & (r → s)) & (q v s)) → (p v r)', 1);
show('(p & (q v r)) ≡ ((p v q) & (p v r))', 0);
show('(p ≡ q) ≡ ((~p → ~q) & (p → q))', 0);
console.log(fails ? `\n${fails} FAILURES` : '\nALL OK');
