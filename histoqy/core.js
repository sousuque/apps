// histoqy の計算だけの部分（画面に触れない）。index.html と tests/core.test.mjs が使う。
(function (root) {
  'use strict';
  const BLANK = /［[\s　]*］/g;
  const DAY = 86400000;
  const STEPS = [0, 1, 3, 7, 14, 30, 60]; // 続けて正解した数に応じた、次に出すまでの日数

  // ---- CSV ----
  function parseCSV(text) {
    text = String(text).replace(/^\uFEFF/, '');
    const rows = []; let row = [], cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
        else cell += c;
      } else if (c === '"' && cell === '') quoted = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(v => v.trim() !== ''));
  }

  const HEAD = {
    q: ['question', '問題', '問題文'], a: ['answer', '答え', '解答'], g: ['genre', '分野', 'ジャンル'], x: ['explanation', '解説', '説明'],
    o1: ['option1', '選択肢1'], o2: ['option2', '選択肢2'], o3: ['option3', '選択肢3'], o4: ['option4', '選択肢4'],
  };
  // CSV を問題の一覧にする。kind は c（四択）・w（空欄に書く）・t（一問一答）
  function readDeck(text, name) {
    const rows = parseCSV(text);
    if (!rows.length) throw new Error('中身がありません');
    const head = rows[0].map(v => v.trim().toLowerCase()), col = {};
    for (const k in HEAD) col[k] = head.findIndex(h => HEAD[k].includes(h));
    if (col.q < 0 || col.a < 0) throw new Error('1行目に question と answer の見出しがありません');
    const get = (r, k) => (col[k] < 0 ? '' : r[col[k]] ?? '').trim();
    const items = [], seen = new Set(); let skipped = 0;
    for (const r of rows.slice(1)) {
      const q = get(r, 'q'), a = get(r, 'a');
      if (!q || !a) { skipped++; continue; }
      const o = [...new Set(['o1', 'o2', 'o3', 'o4'].map(k => get(r, k)).filter(Boolean))];
      const kind = o.length > 1 ? 'c' : blanks(q) ? 'w' : 't';
      if (kind === 'c' && !o.includes(a)) { skipped++; continue; }
      const k = kind + hash(q);
      if (seen.has(k)) { skipped++; continue; }
      seen.add(k);
      const it = { k, kind, q, a, g: get(r, 'g') || name, x: get(r, 'x') };
      if (kind === 'c') it.o = o;
      items.push(it);
    }
    if (!items.length) throw new Error('読み込める問題がありません');
    return { items, skipped };
  }

  // 配る CSV の型。見出しと記入例（例は書き換えて使ってもらう）
  const SAMPLE = {
    c: { name: '四択問題の型.csv', rows: [
      ['#', 'question', 'option1', 'option2', 'option3', 'option4', 'answer', 'genre', 'explanation'],
      ['1', '1789年、パリの民衆が［　　］牢獄を襲撃し、フランス革命が始まった。', 'バスティーユ', 'ロンドン塔', 'ヴェルサイユ', 'テュイルリー', 'バスティーユ', '近代欧米史（革命・国民国家）', '【正解】バスティーユ牢獄は、圧政の象徴とみなされていた。【誤答】ロンドン塔はイギリスの城塞、ヴェルサイユとテュイルリーはフランスの宮殿である。'],
      ['2', '［　　］は、1206年に［　　］帝国を建てた。', 'チンギス＝カン，モンゴル', 'ティムール，オスマン', 'バーブル，ムガル', 'フレグ，ビザンツ', 'チンギス＝カン，モンゴル', '中国史（宋・元）', '空欄が2つ以上あるときは、選択肢の中を「，」で区切る。'],
    ] },
    w: { name: '語句記述問題の型.csv', rows: [
      ['#', 'question', 'answer', 'genre', 'explanation'],
      ['1', '［　　］は、1206年に［　　］帝国を建てた。', 'チンギス＝カン（テムジン），モンゴル', '中国史（宋・元）', '答えは空欄の順に「，」で区切る。全角の（ ）の中は別名で、どちらを書いても正解になる。'],
      ['2', '1789年、［　　］牢獄の襲撃から［　　］革命が始まった。', 'バスティーユ(牢獄)，フランス(革命)', '近代欧米史（革命・国民国家）', '半角の( )の中は問題文にもある語で、書いても書かなくても正解になる。'],
      ['3', '第一次世界大戦前、三国協商を結んだのはイギリスと、［　　］・［　　］〈順不同〉である。', 'フランス，ロシア', '帝国主義の時代', '空欄のすぐ後ろに〈順不同〉と書くと、順番が入れ替わっていても正解になる。'],
    ] },
  };
  // Excel でそのまま開けるように、BOM を付けて CRLF で書く
  const sample = kind => ({ name: SAMPLE[kind].name, text: '\uFEFF' + SAMPLE[kind].rows.map(r => r.map(v => `"${v.replace(/"/g, '""')}"`).join(',')).join('\r\n') + '\r\n' });

  // 問題文から作る番号。CSV を読み直しても成績が引き継がれる
  function hash(s) {
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }

  // ---- 答え ----
  const blanks = q => (q.match(BLANK) || []).length;

  // かっこの外にある区切りだけで分ける
  function splitTop(s, sep) {
    const out = []; let d = 0, cur = '';
    for (const c of s) {
      if ('（(［'.includes(c)) d++;
      else if ('）)］'.includes(c)) d--;
      if (c === sep && d <= 0) { out.push(cur); cur = ''; } else cur += c;
    }
    out.push(cur);
    return out.map(v => v.trim()).filter(Boolean);
  }
  const parts = a => splitTop(a, '，');

  // （別名）を取り出す。[ 前, 中, 後 ] を返す
  function alias(s) {
    let d = 0, st = -1;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '（') { if (!d) st = i; d++; }
      else if (s[i] === '）' && d) { d--; if (!d) return [s.slice(0, st), s.slice(st + 1, i), s.slice(i + 1)]; }
    }
    return null;
  }
  const drop = s => s.replace(/\([^()]*\)/g, '').replace(/［[^］]*］/g, '');
  const open = s => s.replace(/[()［］]/g, '');

  // 1つの空欄の答え → 正解として認める書き方
  function forms(part) {
    const out = new Set();
    const put = s => { for (const v of [drop(s), open(s), open(s.replace(/［[^］]*］/g, '')), open(s.replace(/\([^()]*\)/g, ''))]) if (norm(v)) out.add(norm(v)); };
    (function walk(s) {
      const m = alias(s);
      if (!m) { put(s); return; }
      const [pre, mid, post] = m;
      walk(pre + post);
      const inner = drop(post).trim() !== ''; // 語の途中にある別名（ハギア（セント）＝ソフィア）
      for (const v of splitTop(mid, '，')) walk(inner ? pre.slice(0, pre.lastIndexOf('＝') + 1) + v + post : v + post);
    })(part);
    out.add(norm(part)); // 答えの表示のとおりに書いたもの
    return out;
  }
  // 問題文の空欄に入れる形。「マムルーク(朝)」は、朝が問題文にあるので「マムルーク」
  function fill(part) {
    let s = part, m;
    while ((m = alias(s))) s = m[0] + m[2];
    return drop(s).trim() || open(s);
  }

  const SAME = { '蔣': '蒋', '曾': '曽', '莾': '莽', '髙': '高', '濵': '浜', '騈': '駢', '龍': '竜', '國': '国', '澤': '沢', '廣': '広', '釋': '釈', '佛': '仏', '灣': '湾', '辯': '弁', '辮': '弁', '欽': '欽' };
  // 書き方の違い（全角と半角、＝や・、ヴとバ行、長音など）をならす
  function norm(s) {
    return String(s).normalize('NFKC').toLowerCase()
      .replace(/十(?=[一二三四五六七八九])/g, '1').replace(/十/g, '10').replace(/[一二三四五六七八九]/g, c => '一二三四五六七八九'.indexOf(c) + 1)
      .replace(/[\u3041-\u3096]/g, c => String.fromCharCode(c.charCodeAt(0) + 96))
      .replace(/ヴァ/g, 'バ').replace(/ヴィ/g, 'ビ').replace(/ヴェ/g, 'ベ').replace(/ヴォ/g, 'ボ').replace(/ヴ/g, 'ブ')
      .replace(/ヶ/g, 'カ').replace(/[ァィゥェォャュョッヵ]/g, c => 'アイウエオヤユヨツカ'['ァィゥェォャュョッヵ'.indexOf(c)])
      .replace(/[\s=・･.,，、。「」『』()（）［］\[\]〈〉<>\-‐‑–—―－ー~〜～'’"“”]/g, '')
      .replace(/./gu, c => SAME[c] || c);
  }

  // 〈順不同〉の直前に並ぶ空欄は、入れ替わっていてもよい。[[0], [1, 2]] のように組で返す
  function groups(q) {
    const pieces = q.split(BLANK), n = pieces.length - 1, group = Array.from({ length: n }, (_, i) => i);
    for (let i = 0; i < n; i++) {
      if (!/^[^、。［]{0,8}〈順不同〉/.test(pieces[i + 1])) continue;
      for (let j = i; j > 0 && /^.{0,6}$/.test(pieces[j]) && !/[をはがにで。]|[^、・]の/.test(pieces[j]); j--) group[j - 1] = group[i];
    }
    const out = new Map();
    group.forEach((g, i) => out.set(g, [...(out.get(g) || []), i]));
    return [...out.values()];
  }

  // 入力した答えを採点する。ok は空欄ごと
  function judge(item, inputs) {
    const ps = item.kind === 'w' ? parts(item.a) : [item.a], fs = ps.map(forms), v = ps.map((_, i) => norm(inputs[i] ?? ''));
    const hit = (i, j) => v[i] !== '' && fs[j].has(v[i]);
    const ok = ps.map(() => false), gs = item.kind === 'w' && ps.length === blanks(item.q) ? groups(item.q) : ps.map((_, i) => [i]);
    for (const g of gs) {
      const used = new Set(); // 同じ答えを2回書いても、1つとしか数えない
      for (const i of g) { if (hit(i, i)) { ok[i] = true; used.add(i); } }
      for (const i of g) {
        if (ok[i]) continue;
        const j = g.find(j => !used.has(j) && hit(i, j));
        if (j !== undefined) { ok[i] = true; used.add(j); }
      }
    }
    return { ok, all: ok.every(Boolean) };
  }

  // ---- 成績と復習 ----
  const dayStart = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const addDays = (t, n) => { const d = new Date(dayStart(t)); d.setDate(d.getDate() + n); return d.getTime(); };
  const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  function answered(rec, ok, now) {
    const r = { n: 0, ok: 0, box: 0, ...rec };
    r.n++; if (ok) r.ok++;
    // 同じ日に何度解いても、段は1日に1つしか上げない
    const again = ok && rec?.last && rec.hit && dayStart(rec.last) === dayStart(now);
    r.box = ok ? (again ? r.box : Math.min(r.box + 1, STEPS.length - 1)) : 0;
    r.hit = !!ok; r.last = now; r.due = addDays(now, STEPS[r.box]);
    return r;
  }
  const inScope = {
    all: () => true,
    due: (r, now) => !!r?.n && r.due <= now,
    miss: r => !!r?.n && !r.hit,
    fresh: r => !r?.n,
    star: r => !!r?.star,
  };
  function shuffle(a, rnd = Math.random) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  // 続けて学習した日数。今日まだなら、昨日までの分を数える
  function streak(days, now) {
    let t = now, n = 0;
    if (!days[dayKey(t)]) t = addDays(t, -1);
    while (days[dayKey(t)]) { n++; t = addDays(t, -1); }
    return n;
  }
  // 「【正解】…【誤答】…」を分ける
  function explain(x) {
    const m = /^【正解】([\s\S]*?)(?:【誤答】([\s\S]*))?$/.exec(x || '');
    return m ? { right: m[1].replace(/^「[\s\S]*?」。(?=.)/, '').trim(), wrong: (m[2] || '').trim() } : { right: (x || '').trim(), wrong: '' };
  }

  const api = { BLANK, DAY, STEPS, parseCSV, readDeck, sample, hash, blanks, splitTop, parts, forms, fill, norm, groups, judge, answered, inScope, shuffle, streak, explain, dayKey, dayStart, addDays };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HQ = api;
})(typeof window === 'undefined' ? globalThis : window);
