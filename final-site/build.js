// Build the single self-contained HTML study site for the HUMA1710 final (Modules 4–6).
// Usage: node build.js   → ../HUMA1710_Final_Study.html and dist/index.html
// (Never writes ../index.html — that is the midterm site.)
const fs = require('fs');
const path = require('path');
const { marked } = require('marked');
const L = require('./src/logic.js');
const G = require('./gen.js');
marked.setOptions({ gfm: true, breaks: false });

const ROOT = __dirname;
const NOTES = path.join(ROOT, '..', 'notes', 'final');
const OUT = path.join(ROOT, '..', 'HUMA1710_Final_Study.html');

const topics = [
  { id: 'f41', file: 'F4-1_對確性與論證形式.md', code: 'F4-1', mod: 4, name: '對確性與論證形式', src: 'Lecture notes 4a ＋ Reading 4.1（柯比第六章）' },
  { id: 'f42', file: 'F4-2_符號邏輯與真值表.md', code: 'F4-2', mod: 4, name: '符號邏輯與真值表', src: 'Lecture notes 4b ＋ Reading 4.1 ＋ Handout Part 1' },
  { id: 'f43', file: 'F4-3_簡捷法_Proof_of_Validity.md', code: 'F4-3', mod: 4, name: '簡捷法 · Proof of Validity', src: 'Lecture notes 4b ＋ Handout Sample Questions ＋ Optional Class' },
  { id: 'f51', file: 'F5-1_定言命題.md', code: 'F5-1', mod: 5, name: '定言命題 · 四角對當 · 存在意涵', src: 'Lecture notes 5a ＋ Reading 5.1（柯比第三章）＋ Salmon §13' },
  { id: 'f52', file: 'F5-2_定言三段論.md', code: 'F5-2', mod: 5, name: '定言三段論 · 規則 · 范恩圖', src: 'Lecture notes 5b ＋ Reading 5.2（柯比第四章）＋ Salmon §14–15' },
  { id: 'f61', file: 'F6-1_謬誤總論_不一致_不相干.md', code: 'F6-1', mod: 6, name: '謬誤總論 · 不一致 · 不相干', src: 'Lecture notes 6 ＋ Reading 6.1（柯比）＋ 6.2（李天命）' },
  { id: 'f62', file: 'F6-2_不充分_不當預設_情境判斷.md', code: 'F6-2', mod: 6, name: '不充分 · 不當預設 · 情境判斷', src: 'Lecture notes 6 ＋ Reading 6.1 ＋ 6.2' },
];

const inline = (s) => marked.parseInline(String(s).trim());

function addHeadingIds(html, prefix) {
  let n = 0;
  const toc = [];
  html = html.replace(/<h([1-4])>([\s\S]*?)<\/h\1>/g, (m, lvl, inner) => {
    const id = `${prefix}-h${++n}`;
    if (lvl === '2' || lvl === '3') toc.push({ id, lvl: +lvl, text: inner.replace(/<[^>]+>/g, '') });
    return `<h${lvl} id="${id}">${inner}</h${lvl}>`;
  });
  return { html, toc };
}

// "考試速攻" tables → T/F questions (both `| q | **T** reason |` and `| q | **T** | reason |`).
function extractTF(md, topicId) {
  const lines = md.split(/\r?\n/);
  const start = lines.findIndex((l) => /^#{1,4} .*考試速攻/.test(l));
  if (start < 0) return [];
  const out = [];
  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i].trim();
    if (/^#{1,3} /.test(l)) break;
    if (!l.startsWith('|')) continue;
    const cells = l.replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim());
    if (cells.length < 2) continue;
    if (/^:?-{2,}/.test(cells[0])) continue;
    const m = cells[1].match(/^\*\*(T|F)\*\*\s*(.*)$/);
    if (!m) continue;
    const extra = [m[2], cells[2] || ''].map((x) => x.replace(/^（|）$/g, '').trim()).filter(Boolean).join('；');
    out.push({ type: 'tf', topic: topicId, q: inline(cells[0]), ans: m[1] === 'T' ? 0 : 1, exp: extra ? inline(extra) : '', tags: ['notes'], src: 'notes' });
  }
  return out;
}

const notes = {};
const tocs = {};
let questions = [];
for (const t of topics) {
  const md = fs.readFileSync(path.join(NOTES, t.file), 'utf8');
  let html = marked.parse(md);
  const idx = html.search(/<h[1-4]>[^<]*考試速攻/);
  if (idx >= 0) html = html.slice(0, idx) + html.slice(idx).replace(/<table>/g, '<table class="selftest">');
  const r = addHeadingIds(html, t.id);
  notes[t.id] = r.html;
  tocs[t.id] = r.toc;
  questions.push(...extractTF(md, t.id));
}

// Hand-written questions: [topic, q, opts | 'TF', ans, exp, tags]
for (const [topic, q, opts, ans, exp, tags] of require('./data/mc.js')) {
  if (!topics.find((t) => t.id === topic)) throw new Error('unknown topic in mc.js: ' + topic);
  if (opts === 'TF') questions.push({ type: 'tf', topic, q: inline(q), ans, exp: inline(exp || ''), tags: tags || [], src: 'mc' });
  else {
    if (!(Number.isInteger(ans) && ans >= 0 && ans < opts.length)) throw new Error('bad answer index: ' + q);
    if (new Set(opts).size !== opts.length) throw new Error('duplicate options: ' + q);
    questions.push({ type: 'mc', topic, q: inline(q), opts: opts.map(inline), ans, exp: inline(exp || ''), tags: tags || [], src: 'mc' });
  }
}

// Generated questions (answers computed by the logic engine).
const proofBank = require('./data/proofs.js');
const fallacy = require('./data/fallacy.js');
const gen = [
  ...G.proofQuestions(proofBank, 404),
  ...G.syllogisms(101, 48),
  ...G.squareQuestions(202, 36),
  ...G.immediateQuestions(303),
  ...G.fallacyQuestions(fallacy, 505),
].map((q) => ({ ...q, src: 'gen' }));
questions.push(...gen);

function hash(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) >>> 0; return h.toString(36).slice(0, 5); }
// Stable ids: counters per topic+type+source so adding notes rows never shifts generated ids (and vice versa).
const counters = {};
questions = questions.map((q) => {
  const k = q.topic + q.type + q.src;
  counters[k] = (counters[k] || 0) + 1;
  return { id: `${q.topic}-${q.type}-${q.src[0]}${counters[k]}-${hash(q.q)}`, ...q };
});

const cards = require('./data/cards.js').map(([topic, front, back], i) => ({ id: `c${i}-${hash(front)}`, topic, front: inline(front), back: marked.parse(back) }));

function page(file) {
  const p = path.join(ROOT, 'content', file);
  return fs.existsSync(p) ? marked.parse(fs.readFileSync(p, 'utf8')) : '';
}
const pages = { method: page('method.md'), cheat: page('cheat.md'), confuse: page('confuse.md') };

// Proof bank for the trainer (classification computed here so the page can show it instantly).
const proofs = proofBank.map(([group, label, f, claim]) => ({ group, label, f, claim, kind: L.classify(L.parse(f)) }));

const DATA = {
  built: new Date().toISOString(), topics: topics.map(({ file, ...t }) => t), notes, tocs, questions, cards, pages,
  proofs, fallacy: { cats: fallacy.cats, list: fallacy.list, near: fallacy.near, items: fallacy.items }, terms: G.TERMS, emptyish: G.EMPTYISH,
};

const LS = String.fromCharCode(0x2028), PS = String.fromCharCode(0x2029);
const json = JSON.stringify(DATA).split('</script').join('<\\/script').split(LS).join('\\u2028').split(PS).join('\\u2029');

const read = (f) => fs.readFileSync(path.join(ROOT, 'src', f), 'utf8');
const html = read('template.html')
  .replace('/*__CSS__*/', () => read('styles.css'))
  .replace('/*__DATA__*/', () => 'window.DATA=' + json + ';')
  .replace('/*__LOGIC__*/', () => read('logic.js'))
  .replace('/*__APP__*/', () => read('app.js'));
fs.writeFileSync(OUT, html);
fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'dist', 'index.html'), html);

const byTopic = {};
for (const q of questions) { byTopic[q.topic] = byTopic[q.topic] || { tf: 0, mc: 0 }; byTopic[q.topic][q.type]++; }
console.log('wrote', OUT, (html.length / 1024).toFixed(0) + ' KB');
console.log('questions', questions.length, JSON.stringify(byTopic));
console.log('generated', gen.length, '· cards', cards.length, '· proofs', proofs.length, '· fallacy items', fallacy.items.length);
