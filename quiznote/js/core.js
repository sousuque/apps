/* 計算だけの部分。画面にも保存にも触れないので、Node だけで試せる（tests/core.test.mjs）。
   決まりは SPEC.md の §4〜§8 にある。 */

export const STAGES = ['seed', 'draft', 'checked', 'done'];
export const STAGE_NAME = { seed: '種', draft: '下書き', checked: '裏取り済み', done: '完成' };
export const GENRES = ['歴史', '地理', '文学', '言葉', '科学', '芸術', '音楽', 'スポーツ', '芸能', '生活'];
export const MAX = { question: 2000, answer: 200, explanation: 5000, genre: 30, alts: 20, sources: 10 };
export const SPEED = { def: 150, min: 50, max: 300, step: 10 };
export const TRASH_LIFE = 30 * 864e5;

/* ---------- 問題 ---------- */
export const uid = () => crypto.randomUUID?.() ?? [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
export const fresh = (memo = '', now = Date.now()) => ({
  id: uid(), stage: 'seed', memo, question: '', answer: '', yomi: '', alts: [], altsChecked: false,
  explanation: '', sources: [], genre: '', level: null, point: null, created: now, updated: now, deleted: null,
});
/* 中身の項目。CSV で直したかどうかを比べるときにも使う */
const FIELDS = ['stage', 'memo', 'question', 'answer', 'yomi', 'alts', 'altsChecked', 'explanation', 'sources', 'genre', 'level', 'point'];
const lines = s => (typeof s === 'string' ? s.replace(/\r\n?/g, '\n') : '');
export const oneLine = s => lines(s).replace(/[\n\t]+/g, ' ').trim();
export const isDay = s => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s));
export const isLink = s => { try { return /^https?:$/.test(new URL(s).protocol); } catch { return false; } };
const time = v => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
const source = s => ({ title: oneLine(s?.title), url: oneLine(s?.url), checked: isDay(s?.checked) ? s.checked : '' });

/* 外から来たものを、決まった形にそろえる。書いてあることが何もなければ null */
export function clean(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'object') return null;
  const q = fresh('', now);
  if (typeof raw.id === 'string' && /^[\w-]{1,64}$/.test(raw.id)) q.id = raw.id;
  for (const k of ['memo', 'question', 'explanation']) q[k] = lines(raw[k]).trim();
  for (const k of ['answer', 'yomi', 'genre']) q[k] = oneLine(raw[k]);
  if (!q.memo && !q.question && !q.answer) return null;
  if (Array.isArray(raw.alts)) q.alts = raw.alts.map(oneLine).filter(Boolean);
  if (Array.isArray(raw.sources)) q.sources = raw.sources.map(source).filter(s => s.title || s.url || s.checked);
  q.altsChecked = raw.altsChecked === true;
  q.stage = STAGES.includes(raw.stage) ? raw.stage : q.question && q.answer ? 'draft' : 'seed';
  q.level = Number.isInteger(raw.level) && raw.level >= 1 && raw.level <= 5 ? raw.level : null;
  q.point = Number.isInteger(raw.point) ? snap(q.question, raw.point) : null;
  q.created = time(raw.created) ?? now;
  q.updated = time(raw.updated) ?? q.created;
  q.deleted = time(raw.deleted);
  return q;
}

/* ---------- 段階 ---------- */
export const onlyKana = s => /^[\p{sc=Hiragana}\p{sc=Katakana}ー・･=＝\s]+$/u.test(s.normalize('NFKC'));
/* その段階に足りないもの。上の段階は、下の段階の条件も含む */
export function missing(q, stage = q.stage) {
  const n = STAGES.indexOf(stage), out = [];
  if (n >= 1) {
    if (!q.question.trim()) out.push('問題文');
    if (!q.answer.trim()) out.push('答え');
  }
  if (n >= 2) {
    const src = q.sources.filter(s => s.title || s.url);
    if (!src.length) out.push('出典');
    if (!src.some(s => s.checked)) out.push('確認日');
  }
  if (n >= 3) {
    if (!q.yomi.trim() && !(q.answer.trim() && onlyKana(q.answer))) out.push('読み');
    if (!q.altsChecked) out.push('別解の確認');
  }
  return out;
}
export const nextStage = s => STAGES[STAGES.indexOf(s) + 1] ?? null;

/* ---------- 文字数と読み上げ時間 ---------- */
const seg = globalThis.Intl?.Segmenter ? new Intl.Segmenter('ja', { granularity: 'grapheme' }) : null;
export const graphemes = s => (seg ? Array.from(seg.segment(s), x => x.segment) : Array.from(s));
const blank = c => /^\s*$/.test(c);
export const countChars = s => graphemes(s).filter(c => !blank(c)).length;
/* 1 文字ごとの表示の予定。at はその文字が出る時刻（ミリ秒）、end は文字列の中の終わりの位置。
   「、」のあとは 1 字分、「。？！」のあとは 2 字分待つ。文の最後の記号のあとは待たない */
export function schedule(text, ms = SPEED.def) {
  let at = 0, end = 0, rest = 0, n = 0;
  return graphemes(text).map(ch => {
    end += ch.length;
    if (!blank(ch)) {
      at += ms * (1 + rest); n++;
      rest = /^[、，]$/.test(ch) ? 1 : /^[。．？！?!]$/.test(ch) ? 2 : 0;
    }
    return { ch, end, at, n };
  });
}
export const readTime = (text, ms = SPEED.def) => (schedule(text, ms).at(-1)?.at ?? 0) / 1000;

/* ---------- 印（答えが決まる位置） ---------- */
/* 文字の途中を指していたら、その文字の後ろにそろえる。置けない位置なら null */
export function snap(text, p) {
  if (p == null || p <= 0 || !text) return null;
  let end = 0;
  for (const g of graphemes(text)) { end += g.length; if (end >= p) return end; }
  return end;
}
/* 問題文を直したとき、変わった範囲を前後から比べて、印を追いかけさせる */
export function movePoint(p, before, after) {
  if (p == null) return null;
  const min = Math.min(before.length, after.length);
  let a = 0, b = 0;
  while (a < min && before[a] === after[a]) a++;
  while (b < min - a && before[before.length - 1 - b] === after[after.length - 1 - b]) b++;
  const to = p <= a ? p : p >= before.length - b ? p + after.length - before.length : after.length - b;
  return after.trim() ? snap(after, to) : null;
}
/* 印を n 文字ずらす。空白と改行は数えずに飛ばす */
export function stepPoint(text, p, n) {
  const ends = schedule(text).filter(c => !blank(c.ch)).map(c => c.end);
  if (!ends.length) return null;
  const i = p == null ? -1 : ends.findLastIndex(e => e <= p);
  return ends[Math.max(0, Math.min(ends.length - 1, i + n))];
}

/* ---------- 文字をそろえる ---------- */
const VU = { 'ゔぁ': 'ば', 'ゔぃ': 'び', 'ゔぇ': 'べ', 'ゔぉ': 'ぼ', 'ゔ': 'ぶ' };
const base = s => s.normalize('NFKC').toLowerCase()
  .replace(/[\u30a1-\u30f6]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60))
  .replace(/ゔ[ぁぃぇぉ]?/g, m => VU[m] ?? m);
export const answerKey = s => base(s).replace(/[\s・･=‐「」『』"'“”‘’]/g, '').replace(/-(?!\d)/g, '').replace(/(?<!\d)\.|\.(?!\d)/g, '') || base(s).trim();
export const textKey = s => base(s).replace(/[\s\p{P}\p{S}]/gu, '');

/* ---------- 重複 ---------- */
/* 続く 2 文字の組を数にして、小さい順に並べておく */
const grams = t => { const m = new Set(); for (let i = 0; i + 2 <= t.length; i++) m.add(t.charCodeAt(i) * 65536 + t.charCodeAt(i + 1)); return Uint32Array.from(m).sort(); };
export function dice(a, b) {
  if (!a || !b) return 0;
  const n = a.length, m = b.length;
  if (2 * Math.min(n, m) / (n + m) < SIM.same) return 0; // 長さが違いすぎて、しきい値に届かない
  let k = 0;
  for (let i = 0, j = 0; i < n && j < m;) { const x = a[i], y = b[j]; if (x === y) { k++; i++; j++; } else if (x < y) i++; else j++; }
  return 2 * k / (n + m);
}
export const SIM = { same: .45, noAnswer: .55, text: .7, min: 10 };
/* 問題は書き換えずに作り直すので、比べるための値は問題そのものに結び付けて覚えておける */
const memo = new WeakMap();
export function keys(q) {
  let k = memo.get(q);
  if (!k) {
    const own = q.answer.trim() || (q.stage === 'seed' && q.memo.trim().length <= 20 ? q.memo.trim() : '');
    const t = textKey(q.question.trim() || q.memo);
    k = {
      ans: new Set([own, ...q.alts].filter(Boolean).map(answerKey).filter(Boolean)),
      yomi: q.yomi.trim() ? answerKey(q.yomi) : '',
      text: t.length >= SIM.min ? grams(t) : null,
      find: [q.memo, q.question, q.answer, q.yomi, ...q.alts, q.explanation, ...q.sources.map(s => s.title), q.genre].filter(Boolean).map(answerKey).join('\n'),
    };
    memo.set(q, k);
  }
  return k;
}
export function sameAnswer(a, b) {
  const x = keys(a), y = keys(b);
  for (const k of x.ans) if (y.ans.has(k)) return true;
  return !!(x.yomi && y.ans.has(x.yomi)) || !!(y.yomi && x.ans.has(y.yomi));
}
/* same: 同じ問題かもしれない、answer: 答えが同じ、text: 問題文が似ている */
export function compare(a, b) {
  const s = dice(keys(a).text, keys(b).text);
  if (sameAnswer(a, b)) return { kind: s >= SIM.same ? 'same' : 'answer', s };
  const min = a.answer.trim() && b.answer.trim() ? SIM.text : SIM.noAnswer;
  return s >= min ? { kind: 'text', s } : null;
}
/* 問題文だけが似ている組を、全問から探す。1 問ごとに { q, near } を返すので、途中で休める。
   1 組ずつ比べずに、同じ 2 文字の組を持つ問題だけを数える（1,000 問で、1 組ずつなら 1〜2 秒、これなら 0.05 秒ほど） */
export function* scanText(all) {
  const has = new Map(), n = new Uint32Array(all.length);
  for (let i = 0; i < all.length; i++) {
    const t = keys(all[i]).text, near = [], seen = [];
    for (const g of t ?? []) {
      const at = has.get(g);
      if (!at) { has.set(g, [i]); continue; }
      for (const j of at) if (!n[j]++) seen.push(j);
      at.push(i);
    }
    for (const j of seen) {
      if (2 * n[j] / (t.length + keys(all[j]).text.length) >= SIM.noAnswer && compare(all[i], all[j])?.kind === 'text') near.push(all[j]);
      n[j] = 0;
    }
    yield { q: all[i], near };
  }
}
const RANK = { same: 0, answer: 1, text: 2 };
export const findDup = (q, all) => all.filter(o => o.id !== q.id && !o.deleted).map(o => ({ q: o, ...compare(q, o) })).filter(d => d.kind)
  .sort((x, y) => RANK[x.kind] - RANK[y.kind] || y.s - x.s);
/* 答えが同じ問題がある id を、まとめて出す（全問でもすぐ終わる） */
export function sameAnswerIds(all) {
  const m = new Map(), out = new Set();
  const at = k => m.get(k) ?? m.set(k, { ans: 0, ids: new Set() }).get(k);
  for (const q of all) {
    const k = keys(q);
    for (const a of k.ans) { const e = at(a); e.ans++; e.ids.add(q.id); }
    if (k.yomi) at(k.yomi).ids.add(q.id);
  }
  for (const e of m.values()) if (e.ans && e.ids.size > 1) for (const id of e.ids) out.add(id);
  return out;
}

/* ---------- 検索と絞り込み ---------- */
export const NO_GENRE = '\t'; // 分野にはタブが入らないので、ぶつからない
export const terms = s => s.split(/\s+/).filter(Boolean).map(answerKey);
export function match(q, f) {
  if (f.genre && (f.genre === NO_GENRE ? q.genre : q.genre !== f.genre)) return false;
  if (f.levels?.size && !f.levels.has(q.level ?? 0)) return false;
  if (f.dup && !f.dup.has(q.id)) return false;
  return !f.terms?.length || f.terms.every(t => keys(q).find.includes(t));
}
export const sorter = key => (a, b) => b[key] - a[key] || (a.id < b.id ? 1 : -1);
/* 使ったことのある分野を多い順に。そのあとに、はじめから用意した候補 */
export function genreList(all) {
  const n = new Map();
  for (const q of all) if (q.genre) n.set(q.genre, (n.get(q.genre) ?? 0) + 1);
  const used = [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ja')).map(x => x[0]);
  return { used, all: [...used, ...GENRES.filter(g => !n.has(g))] };
}

/* ---------- CSV ---------- */
export const COLS = ['question', 'answer', 'genre', 'status', 'yomi', 'alts', 'level', 'point', 'explanation', 'sources', 'memo', 'stage', 'altsChecked', 'id', 'created', 'updated'];
const STATUS = { seed: '作成途中', draft: '作成途中', checked: '裏取り中', done: '完成' }; // quizstudio のことば
export const unparseCSV = rows => rows.map(r => r.map(v => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s; }).join(',')).join('\r\n');
export function parseCSV(text) {
  const rows = [];
  let row = [], f = '', q = false;
  const cell = () => { row.push(f); f = ''; };
  const line = () => { cell(); if (row.length > 1 || row[0].trim()) rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c !== '"') f += c; else if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
    else if (c === '"' && !f) q = true;
    else if (c === ',') cell();
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; line(); }
    else f += c;
  }
  if (f || row.length) line();
  return rows;
}
const cellOf = {
  status: q => STATUS[q.stage], alts: q => q.alts.join('\n'), level: q => q.level ?? '', point: q => q.point ?? '',
  sources: q => q.sources.map(s => [s.title, s.url, s.checked].join('\t')).join('\n'), altsChecked: q => (q.altsChecked ? 1 : ''),
  created: q => new Date(q.created).toISOString(), updated: q => new Date(q.updated).toISOString(),
};
export const toCSV = list => '\uFEFF' + unparseCSV([COLS, ...list.map(q => COLS.map(c => (cellOf[c] ? cellOf[c](q) : q[c])))]) + '\r\n';

const NAMES = { // quizstudio が見分ける見出し
  question: ['question', '問題', '問題文', 'q'], answer: ['answer', '答え', '解答', 'a'],
  genre: ['genre', 'category', 'ジャンル', 'カテゴリ', '分類', '分野'], status: ['status', 'ステータス', '状態'],
};
const int = s => (/^\d+$/.test(s.trim()) ? +s : null);
const fromCell = {
  alts: s => s.split('\n'), level: int, point: int, altsChecked: s => /^(1|true)$/i.test(s.trim()),
  sources: s => s.split('\n').map(l => { const [title = '', url = '', checked = ''] = l.split('\t'); return { title, url, checked }; }),
  created: s => Date.parse(s), updated: s => Date.parse(s),
};
/* { items: [{ q, id: 番号が書いてあったか, has: 列にあった項目 }], bad: 読めなかった行の数 } */
export function fromCSV(text, now = Date.now()) {
  const rows = parseCSV(text.replace(/^\uFEFF/, ''));
  if (!rows.length) return { items: [], bad: 0 };
  const col = {};
  rows[0].forEach((h, i) => {
    const t = h.trim().toLowerCase();
    const k = COLS.find(c => c.toLowerCase() === t) ?? Object.keys(NAMES).find(n => NAMES[n].includes(t));
    if (k && col[k] === undefined) col[k] = i;
  });
  const head = col.question !== undefined || col.memo !== undefined;
  if (!head) Object.assign(col, { question: 0, answer: 1, genre: 2, status: 3 });
  const items = [];
  let bad = 0;
  for (const r of head ? rows.slice(1) : rows) {
    const raw = {};
    for (const [k, i] of Object.entries(col)) { const v = lines(r[i] ?? ''); raw[k] = fromCell[k] ? fromCell[k](v) : v.trim(); }
    if (!STAGES.includes(raw.stage) && raw.status) raw.stage = raw.status === '完成' ? 'done' : raw.question && raw.answer ? 'draft' : 'seed';
    const q = clean(raw, now);
    if (q) items.push({ q, id: q.id === raw.id, has: FIELDS.filter(k => k in col) });
    else bad++;
  }
  return { items, bad };
}

/* ---------- quizstudio へ送る ----------
   同じドメインなので、quizstudio の「quiznote から」の置き場（localStorage）に直接入れる。
   メインの一覧には触れない。形を変えるときは、quizstudio の readBox も合わせる（SPEC.md の §9） */
export const STUDIO_KEY = 'quizstudio.quiznote';
export const canSend = q => !!(q.question.trim() && q.answer.trim());
export const toStudio = q => ({ id: 'qn-' + q.id, question: q.question.trim(), answer: q.answer.trim(), yomi: q.yomi.trim(), alts: q.alts, explanation: q.explanation.trim(), genre: q.genre, status: STATUS[q.stage] });
/* 送る中身の印。メモや出典のように、送らないものを直しても変わらない */
export function stamp(q) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (const c of JSON.stringify(toStudio(q))) { const x = c.codePointAt(0); a = Math.imul(a ^ x, 2654435761); b = Math.imul(b ^ x, 1597334677); }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
/* '' 送っていない、sent 送信済み、changed 送ったあとに直した */
export const sentState = q => (!q.sent ? '' : q.sent.key === stamp(q) ? 'sent' : 'changed');
/* 置き場の今の中身に加える。前に送った問題は、その場所で新しい内容に替える */
export function putStudio(raw, list) {
  let d = null;
  try { d = JSON.parse(raw); } catch { }
  if (d?.v > 1) throw new Error('quizstudio のほうが新しい版です。ページを読み込み直してください');
  const m = new Map((Array.isArray(d?.items) ? d.items : []).filter(x => x?.id).map(x => [x.id, x]));
  for (const q of list) m.set('qn-' + q.id, toStudio(q));
  return JSON.stringify({ v: 1, items: [...m.values()] });
}

/* ---------- JSON ---------- */
/* 送った印（sent）は、このブラウザの quizstudio のことなので、ファイルには入れない */
export const toJSON = (list, now = new Date()) => JSON.stringify({ app: 'quiznote', format: 1, exported: now.toISOString(), questions: list.map(({ sent, ...q }) => q) }, null, 1);
export function fromJSON(text, now = Date.now()) {
  let d;
  try { d = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new Error('JSON として読めません'); }
  if (d?.app !== 'quiznote' || !Array.isArray(d.questions)) throw new Error('quiznote のファイルではありません');
  if (d.format > 1) throw new Error('新しい版の quiznote で書き出したファイルです。ページを読み込み直してください');
  const all = d.questions.map(r => { const q = clean(r, now); return q && { q, id: q.id === r.id, has: null }; });
  return { items: all.filter(Boolean), bad: all.filter(x => !x).length };
}
/* UTF-8 で読めないときだけ Shift_JIS とみなす（表計算ソフトで保存した CSV） */
export function decode(buf) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('shift_jis').decode(buf); }
}

/* 取り込んだら何が変わるかを決める。今の問題は消さない。
   JSON：更新の新しいほうを残す。CSV：表計算ソフトで直しても更新日時は変わらないので、日時が同じで中身が違えば取り込む */
export function planImport(items, now, at = Date.now()) {
  const add = new Map(), update = new Map(), same = q => q.question + '\n\n' + q.answer;
  const known = new Set([...now.values()].filter(q => !q.deleted).map(same));
  let skip = 0;
  for (const { q, id, has } of items) {
    const old = id && now.get(q.id);
    if (old) {
      const patch = {}, o = clean(old) ?? old; // 前後の空白だけの違いは、違いとみなさない
      for (const k of has ?? [...FIELDS, 'deleted']) if (JSON.stringify(q[k]) !== JSON.stringify(o[k])) patch[k] = q[k];
      if (!Object.keys(patch).length || (has ? q.updated < Math.floor(old.updated) : q.updated <= old.updated)) { skip++; continue; }
      update.set(q.id, { ...patch, updated: has ? at : q.updated });
    } else if (id ? add.has(q.id) : known.has(same(q))) skip++;
    else { add.set(q.id, q); if (!id) known.add(same(q)); }
  }
  return { add: [...add.values()], update: [...update].map(([id, patch]) => ({ id, patch })), skip };
}
