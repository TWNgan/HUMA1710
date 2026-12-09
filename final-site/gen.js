// Build-time question generators. Every answer is computed by src/logic.js; seeds keep ids stable.
const L = require('./src/logic.js');

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Term triples (any of the three can become S, P or M).
const TERMS = [
  ['學生', '運動員', '素食者'], ['詩人', '夢想家', '哲學家'], ['政客', '誠實的人', '律師'], ['鯨魚', '哺乳類', '海洋動物'],
  ['科學家', '無神論者', '大學教授'], ['貓', '寵物', '夜行動物'], ['醫生', '富有的人', '專業人士'], ['機械人', '有意識的東西', '電腦'],
  ['歌手', '名人', '演員'], ['蘋果', '水果', '紅色的東西'], ['小說', '暢銷書', '翻譯作品'], ['投資者', '冒險家', '賭徒'],
  ['法官', '公正的人', '公務員'], ['企鵝', '會飛的動物', '鳥'], ['程式員', '咖啡愛好者', '夜貓子'], ['老師', '有耐性的人', '父母'],
  ['電動車', '環保的東西', '汽車'], ['恐龍', '爬行動物', '已絕種的動物'], ['藝術家', '自我主義者', '叫化子'], ['科大學生', '勤力的人', '工程系學生'],
  ['足球員', '高大的人', '運動員'], ['網紅', '有影響力的人', '年輕人'],
];
const EMPTYISH = [['鬼', '透明的東西'], ['獨角獸', '白色的動物'], ['火星居民', '紅髮的人'], ['會飛的豬', '粉紅色的動物'], ['十九世紀的太空人', '男性']];

const YN = (b) => (b ? '✔' : '✘');
function sylExplain(a, T) {
  const [maj, min] = a.props;
  const d = (p, t) => (p.subj === t ? p.sd : p.pd) ? 'd' : 'u';
  const mk = (p) => `${p.subj}<sub>${d(p, p.subj)}</sub> ${p.kind} ${p.pred}<sub>${d(p, p.pred)}</sub>`;
  const c = a.props[2];
  const copiBad = Object.keys(L.COPI_NAMES).filter((k) => k !== 'r5b' && a.copi[k]).map((k) => L.COPI_NAMES[k]);
  return `S＝${esc(T.S)}、P＝${esc(T.P)}、M＝${esc(T.M)}。標準次序：大前提（有 P）${mk(maj)}／小前提（有 S）${mk(min)}／結論 ${mk(c)} ⇒ <b>${a.form}</b>${a.name ? `（${a.name}）` : ''}。`
    + `Salmon：R1 M 周延 ${a.salmon.r1.count} 次 ${YN(a.salmon.r1.ok)}｜R2 S ${a.salmon.r2.S} 次、P ${a.salmon.r2.P} 次 ${YN(a.salmon.r2.ok)}｜R3 否定前提 ${a.salmon.r3.negP} vs 否定結論 ${a.salmon.r3.negC} ${YN(a.salmon.r3.ok)}`
    + ` ⇒ ${a.valid ? '<b>對確</b>' : '<b>不對確</b>'}。${copiBad.length ? 'Copi：' + copiBad.join('、') + '。' : ''}`
    + (a.cond ? `（傳統邏輯假設「${esc(T[a.cond])}」存在就對確——布氏解釋下係存在的謬誤。）` : '');
}

function syllogisms(seed, n) {
  const R = L.rng(seed);
  const out = [];
  const mirror = { 1: 4, 4: 1, 2: 3, 3: 2 };
  const flip = { 1: 2, 2: 1, 3: 4, 4: 3 };
  for (let i = 0; i < n; i++) {
    const roll = R.next();
    let mood, fig;
    if (roll < 0.4) [mood, fig] = R.pick(L.VALID_FORMS);
    else if (roll < 0.55) [mood, fig] = R.pick(L.COND_FORMS);
    else { do { [mood, fig] = R.pick(L.ALL_FORMS); } while (L.sylValid(mood, fig)); }
    const tt = R.shuffle(R.pick(TERMS));
    const T = { S: tt[0], P: tt[1], M: tt[2] };
    const a = L.sylAnalyze(mood, fig);
    const [maj, min, con] = a.props;
    const sMaj = L.sentence(maj.kind, T[maj.subj], T[maj.pred]);
    const sMin = L.sentence(min.kind, T[min.subj], T[min.pred]);
    const sCon = L.sentence(con.kind, T.S, T.P);
    const minorFirst = R.next() < 0.5;
    const lines = minorFirst ? [sMin, sMaj] : [sMaj, sMin];
    const arg = `<div class="arg">${lines.map((l) => esc(l) + '。').join('<br>')}<br>∴ ${esc(sCon)}。</div>`;
    const exp = sylExplain(a, T);
    let kind = ['form', 'valid', 'fallacy', 'terms'][i % 4];
    if (kind === 'fallacy' && a.valid) kind = 'valid';
    if (kind === 'form') {
      const opts = [a.form];
      const cands = [mood[1] + mood[0] + mood[2] + '-' + fig, mood + '-' + mirror[fig], mood + '-' + flip[fig], mood[1] + mood[0] + mood[2] + '-' + mirror[fig], mood + '-' + mirror[flip[fig]]];
      for (const c of cands) if (!opts.includes(c) && opts.length < 4) opts.push(c);
      out.push({ type: 'mc', topic: 'f52', q: `以下論證嘅標準形式（樣態-格）係？${arg}`, opts, ans: 0, exp, tags: ['gen', 'syl'] });
    } else if (kind === 'valid') {
      out.push({ type: 'tf', topic: 'f52', q: `以下論證係對確嘅（按 Salmon／Copi 規則，即布氏解釋）。${arg}`, ans: a.valid ? 0 : 1, exp, tags: ['gen', 'syl'] });
    } else if (kind === 'fallacy') {
      const keys = ['r2', 'r3maj', 'r3min', 'r4', 'r5', 'r6'];
      const bad = keys.filter((k) => a.copi[k]);
      const good = keys.filter((k) => !a.copi[k]);
      const pickBad = R.pick(bad);
      const opts = [L.COPI_NAMES[pickBad], ...R.shuffle(good).slice(0, 2).map((k) => L.COPI_NAMES[k]), '冇犯任何謬誤（對確）'];
      out.push({ type: 'mc', topic: 'f52', q: `以下論證犯咗以下邊一個謬誤（Copi 規則）？${arg}`, opts, ans: 0, exp, tags: ['gen', 'syl'] });
    } else {
      const f = (s, p, m) => `S＝${s}、P＝${p}、M＝${m}`;
      const opts = [f(T.S, T.P, T.M), f(T.P, T.S, T.M), f(T.S, T.M, T.P), f(T.M, T.P, T.S)];
      out.push({ type: 'mc', topic: 'f52', q: `以下論證入面，小詞 S、大詞 P、中詞 M 分別係？${arg}`, opts, ans: 0, exp, tags: ['gen', 'syl'] });
    }
  }
  return out;
}

const SQ_RULE = {
  contradictory: '對角（A↔O、E↔I）互相矛盾：永遠一真一假',
  contrary: 'A、E 正對反：唔可以同真，但可以同假',
  subcontrary: 'I、O 負對反：唔可以同假，但可以同真',
  sub: '屬涵蘊：真向下傳（A→I、E→O），假向上傳（I 假→A 假、O 假→E 假）；反方向未定',
};
function squareQuestions(seed, n) {
  const R = L.rng(seed);
  const out = [];
  const pairs = [];
  for (const k of L.KINDS) for (const o of L.KINDS) if (k !== o) for (const v of [1, 0]) pairs.push([k, o, v]);
  const order = R.shuffle(pairs);
  for (let i = 0; i < n; i++) {
    const [K, O, v] = order[i % order.length];
    const boolean = i % 3 === 2;
    let S, P;
    if (boolean && R.next() < 0.6) [S, P] = R.pick(EMPTYISH);
    else { const tt = R.shuffle(R.pick(TERMS)); S = tt[0]; P = tt[1]; }
    const res = L.squareInfer(K, v, O, boolean);
    const rel = L.RELATION(K, O);
    const rk = /矛盾/.test(rel) ? 'contradictory' : /負對反/.test(rel) ? 'subcontrary' : /正對反/.test(rel) ? 'contrary' : 'sub';
    const opts = ['真', '假', '真假不定'];
    const exp = `${K} → ${O}：${rel}。` + (boolean
      ? (rk === 'contradictory' ? '布氏解釋下矛盾關係仍然成立：一真一假。' : `布氏解釋（主詞可能係空類）下，只剩矛盾關係（A↔O、E↔I）；${rel.replace(/ \(.*\)/, '')}關係唔再成立 → 真假不定。`)
      : SQ_RULE[rk] + '。');
    out.push({
      type: 'mc', topic: 'f51',
      q: `已知「${esc(L.sentence(K, S, P))}」為<b>${v ? '真' : '假'}</b>。按<b>${boolean ? '布氏（現代）解釋' : '傳統四角對當表（有存在預設）'}</b>，「${esc(L.sentence(O, S, P))}」為？`,
      opts, ans: res === 1 ? 0 : res === 0 ? 1 : 2, exp, tags: ['gen', 'square'], fixed: true,
    });
  }
  return out;
}

function immediateQuestions(seed) {
  const R = L.rng(seed);
  const out = [];
  const ZH = { conv: '換位句 (converse)', obv: '換質句 (obverse)', contra: '異質換位句 (contrapositive)' };
  for (const op of ['conv', 'obv', 'contra']) {
    for (const k of L.KINDS) {
      const tt = R.shuffle(R.pick(TERMS));
      const S = tt[0], P = tt[1];
      const orig = L.sentence(k, S, P);
      const r = L.immediate(op, k);
      const right = L.specText(r.plain, S, P);
      // MC: what is the result of the operation?
      const wrongs = new Set();
      const add = (spec) => { const t = L.specText(spec, S, P); if (t !== right) wrongs.add(t); };
      const other = ['conv', 'obv', 'contra'].filter((x) => x !== op);
      other.forEach((x) => add(L.immediate(x, k).plain));
      add({ kind: r.plain.kind, swap: !r.plain.swap, negS: r.plain.negP, negP: r.plain.negS });
      add({ kind: { A: 'E', E: 'A', I: 'O', O: 'I' }[r.plain.kind], swap: r.plain.swap, negS: r.plain.negS, negP: r.plain.negP });
      add({ kind: k, swap: false, negS: true, negP: true });
      const opts = [right, ...R.shuffle([...wrongs]).slice(0, 3)];
      const how = { conv: '主詞、賓詞對調（質唔變）', obv: '改質（肯定↔否定）＋ 賓詞換成補類「非P」', contra: '主詞換成「非賓詞」、賓詞換成「非主詞」' }[op];
      const okText = r.ok ? '同原句<b>等值</b>' : `同原句<b>唔等值</b>${r.limited ? `（傳統可以「有限」推出「${esc(L.specText(r.limited, S, P))}」，布氏解釋下無效）` : ''}`;
      out.push({ type: 'mc', topic: 'f51', q: `「${esc(orig)}」嘅${ZH[op]}係？`, opts, ans: 0, exp: `${L.OP_ZH[op]}：${how}。結果「${esc(right)}」，${okText}。`, tags: ['gen', 'immediate'] });
      // TF: is it equivalent?
      const tt2 = R.shuffle(R.pick(TERMS));
      const S2 = tt2[0], P2 = tt2[1];
      const o2 = L.sentence(k, S2, P2), r2 = L.specText(r.plain, S2, P2);
      out.push({ type: 'tf', topic: 'f51', q: `由「${esc(o2)}」推出佢嘅${ZH[op].replace(/ \(.*\)/, '')}「${esc(r2)}」係有效（等值）嘅推論。`, ans: r.ok ? 0 : 1, exp: `${L.OP_ZH[op]}：A/E/I/O 之中，${{ conv: '只有 E、I 可以換位', obv: '四種都可以換質', contra: '只有 A、O 可以異質換位' }[op]}。`, tags: ['gen', 'immediate'] });
      if (r.limited) {
        const lt = L.specText(r.limited, S2, P2);
        const nm = op === 'conv' ? '有限換位' : '有限異質換位';
        out.push({ type: 'tf', topic: 'f51', q: `按<b>傳統邏輯</b>，由「${esc(o2)}」可以${nm}推出「${esc(lt)}」。`, ans: 0, exp: `傳統（存在預設）下${nm}有效。`, tags: ['gen', 'immediate'] });
        out.push({ type: 'tf', topic: 'f51', q: `按<b>布氏解釋</b>，由「${esc(o2)}」可以${nm}推出「${esc(lt)}」。`, ans: 1, exp: `${nm}係由全稱推特稱，布氏解釋下無效（全稱句冇存在意涵）。`, tags: ['gen', 'immediate'] });
      }
    }
  }
  return out;
}

const CLAIMS = ['valid', 'invalid', 'taut', 'contra', 'contin'];
function proofQuestions(bank, seed) {
  const R = L.rng(seed);
  const out = [];
  bank.forEach(([group, label, src, official], i) => {
    const f = L.parse(src);
    const kind = L.classify(f);
    let claim = official;
    if (!claim) {
      // aim for roughly half true / half false
      const wantTrue = R.next() < 0.5;
      const pool = CLAIMS.filter((c) => L.judge(f, c).answer === wantTrue);
      claim = R.pick(pool.length ? pool : CLAIMS);
    }
    const j = L.judge(f, claim);
    const s0 = L.solve(f, 0);
    const okCase = s0.cases.find((c) => c.result === 'ok');
    const row = okCase ? Object.entries(okCase.env).map(([v, x]) => `${v} = ${x}`).join('、') : '';
    const hint = kind === 'taut' ? '假設主項 = 0，所有 Case 都出現矛盾 → 主項冇 0'
      : kind === 'contra' ? '主項永遠係 0（假設主項 = 1 會矛盾）'
        : `主項可以係 0（例如 ${row}），亦可以係 1`;
    const disp = L.formulaText(f);
    out.push({
      type: 'tf', topic: 'f43',
      q: `「<span class="formula">${esc(disp)}</span>」這個論證形式是<b>${L.CLAIM_ZH[claim]}</b>。<span class="src-tag">${esc(label)}</span>`,
      ans: j.answer ? 0 : 1,
      exp: `呢條式係<b>${L.KIND_ZH[kind]}</b>：${hint}。<a href="#/prove/${encodeURIComponent(src)}/${claim}">🧮 睇完整簡捷法證明</a>`,
      tags: ['gen', 'proof', group], proof: { f: src, claim },
    });
  });
  return out;
}

function fallacyQuestions(F, seed) {
  const R = L.rng(seed);
  const out = [];
  F.items.forEach(([sc, key, why, looks], i) => {
    const [name, en, cat] = F.list[key];
    const topic = cat === 'inc' || cat === 'irr' ? 'f61' : 'f62';
    const nameOf = (k) => `${F.list[k][0]}（${F.list[k][1]}）`;
    let pool;
    if (key === 'none') pool = [looks, ...(F.near[looks] || [])];
    else pool = (F.near[key] || []).slice();
    pool = [...new Set(pool)].filter((k) => k !== key);
    const distract = R.shuffle(pool).slice(0, 3).map(nameOf);
    if (key !== 'none' && i % 3 === 0) distract[2] = '唔係謬誤（推論合理）';
    const right = key === 'none' ? '唔係謬誤（推論合理）' : nameOf(key);
    out.push({
      type: 'mc', topic,
      q: `以下情境犯咗咩謬誤？（可能冇犯）<div class="scenario">${esc(sc)}</div>`,
      opts: [right, ...distract], ans: 0,
      exp: key === 'none' ? `唔係謬誤：${esc(why)}` : `<b>${name}</b>（四不：${F.cats[cat]}）——${esc(why)}`,
      tags: ['gen', 'scenario'],
    });
    if (key !== 'none' && i % 2 === 0) {
      const order = ['inc', 'irr', 'ins', 'pre'];
      out.push({
        type: 'mc', topic,
        q: `以下情境犯嘅謬誤，按講師 slides 嘅四不架構屬於邊一類？<div class="scenario">${esc(sc)}</div>`,
        opts: order.map((c) => `${F.cats[c]}的謬誤`), ans: order.indexOf(cat),
        exp: `呢個係<b>${name}</b>，slides 歸入<b>${F.cats[cat]}</b>。${esc(why)}`,
        tags: ['gen', 'scenario', 'category'], fixed: true,
      });
    }
  });
  return out;
}

module.exports = { syllogisms, squareQuestions, immediateQuestions, proofQuestions, fallacyQuestions, TERMS, EMPTYISH };
