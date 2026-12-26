// 作品の形と計算。画面にも保存にも触れない（画面・書き出し・テストの共通）
//   曲     { id, title, composer, part, tags[], files[{hash,type,name,pw?}], pages[{f,n,w,h,crop,cut}], layers[{id,name,on}], jumps[], made, at, last{p,b} }
//   書き込み { song, page, items[] }（ページごと）。位置は、切り取る前のページに対する割合。太さと大きさは、ページの幅に対する割合
//   移動の印 { id, kind, from{p,x,y}, to{p,x,y} }
//   曲順   { id, name, note, songs[曲の id], made, at, last{i,p,b} }
export const uid = () => crypto.randomUUID().replaceAll("-", "").slice(0, 16);
export const FORMAT = "standia", VERSION = 1;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const r5 = v => Math.round(v * 1e5) / 1e5;
export const point = (x, y) => [r5(clamp(x, 0, 1)), r5(clamp(y, 0, 1))];

export const newLayers = () => [{ id: "practice", name: "練習用", on: true }, { id: "stage", name: "本番用", on: true }];
export const newSong = o => ({ id: uid(), title: "無題", composer: "", part: "", tags: [], files: [], pages: [], layers: newLayers(), jumps: [], made: Date.now(), at: Date.now(), last: { p: 0, b: 0 }, ...o });
export const newSet = o => ({ id: uid(), name: "新しい曲順", note: "", songs: [], made: Date.now(), at: Date.now(), last: { i: 0, p: 0, b: 0 }, ...o });
export const parseTags = s => [...new Set(String(s).split(/[,、，\s]+/).map(t => t.trim().slice(0, 40)).filter(Boolean))].slice(0, 30);

/* ---------- 移動の印 ---------- */
export const JUMPS = { dc: { name: "D.C.", to: "はじめ", hint: "曲のはじめへ" }, ds: { name: "D.S.", to: "Segno", hint: "セーニョへ" }, coda: { name: "To Coda", to: "Coda", hint: "コーダへ" }, rep: { name: "くり返し", to: "くり返し", hint: "くり返しの頭へ" }, free: { name: "移動", to: "ここへ", hint: "好きな所へ" } };

/* ---------- 書き込みの範囲 ---------- */
/** 書き込み 1 つが占める範囲（割合）。asp はページの 高さ ÷ 幅 */
export function bounds(it, asp) {
  if (it.t === "pen" || it.t === "mk") {
    let a = 1, b = 1, c = 0, d = 0; for (let i = 0; i < it.p.length; i += 2) { a = Math.min(a, it.p[i]); c = Math.max(c, it.p[i]); b = Math.min(b, it.p[i + 1]); d = Math.max(d, it.p[i + 1]); }
    const m = it.w / 2; return [a - m, b - m / asp, c + m, d + m / asp];
  }
  if (it.t === "tx") { const L = it.s.split("\n"), w = Math.max(...L.map(s => [...s].reduce((n, c) => n + (c.codePointAt(0) > 0x2e7f ? 1 : .6), 0))) * it.z, h = L.length * it.z * 1.35; return [it.x, it.y, it.x + w, it.y + h / asp]; }
  const [w, h] = symbolSize(it); return [it.x - w / 2, it.y - h / 2 / asp, it.x + w / 2, it.y + h / 2 / asp];
}
/** 記号の大きさ（ページの幅に対する割合）。symbols.js が、輪郭から求めたものを入れる */
let symbolSize = it => [it.z * 3, it.z * 3];
export const setSymbolSize = f => { symbolSize = f; };

/** 消しゴム：点 (x, y) から r（幅に対する割合）の中に、書き込みがあるか */
export function hit(it, x, y, r, asp) {
  const [a, b, c, d] = bounds(it, asp); if (x < a - r || x > c + r || y < b - r / asp || y > d + r / asp) return false;
  if (it.t !== "pen" && it.t !== "mk") return true;
  const R = r + it.w / 2, p = it.p, Y = y * asp; if (p.length === 2) return Math.hypot(p[0] - x, p[1] * asp - Y) <= R;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i], ay = p[i + 1] * asp, dx = p[i + 2] - ax, dy = p[i + 3] * asp - ay, l = dx * dx + dy * dy, k = l ? clamp(((x - ax) * dx + (Y - ay) * dy) / l, 0, 1) : 0;
    if (Math.hypot(ax + dx * k - x, ay + dy * k - Y) <= R) return true;
  }
  return false;
}

/** 余白を切り取って見せる範囲。書き込みと移動の印が切れないように広げる */
export function cropOf(page, items = [], marks = []) {
  if (!page.crop) return [0, 0, 1, 1];
  let [a, b, c, d] = page.crop; const asp = page.h / page.w, grow = (x0, y0, x1, y1) => { a = Math.min(a, x0); b = Math.min(b, y0); c = Math.max(c, x1); d = Math.max(d, y1); };
  for (const it of items) grow(...bounds(it, asp)); for (const m of marks) grow(m.x - .02, m.y - .02, m.x + .02, m.y + .02);
  return [clamp(a, 0, 1), clamp(b, 0, 1), clamp(c, 0, 1), clamp(d, 0, 1)];
}

/* ---------- ページの絵を調べる：余白と、上下に分ける所 ---------- */
/** px は RGBA。{ crop: [x0,y0,x1,y1] か null, cut } を割合で返す */
export function analyse(px, w, h) {
  const rows = new Uint32Array(h), cols = new Uint32Array(w);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) if (px[i] * .3 + px[i + 1] * .59 + px[i + 2] * .11 < 168) { rows[y]++; cols[x]++; }
  // 小さな汚れ（1〜2 画素）は数えない
  const first = (a, n) => { for (let i = 0; i < a.length - 1; i++) if (a[i] + a[i + 1] >= n) return i; return -1; }, last = (a, n) => { for (let i = a.length - 1; i > 0; i--) if (a[i] + a[i - 1] >= n) return i + 1; return -1; };
  const x0 = first(cols, 4), x1 = last(cols, 4), y0 = first(rows, 4), y1 = last(rows, 4); let crop = null;
  if (x0 >= 0 && y0 >= 0 && (x1 - x0) * (y1 - y0) > w * h * .12) {
    const m = Math.round(w * .014), c = [Math.max(0, x0 - m) / w, Math.max(0, y0 - m) / h, Math.min(w, x1 + m) / w, Math.min(h, y1 + m) / h].map(r5);
    if ((c[2] - c[0]) * (c[3] - c[1]) < .97) crop = c;
  }
  // 上下に分ける所：中ほどで、いちばん何も書かれていない横の帯。段の途中で切らないため
  const [t, b] = crop ? [crop[1] * h, crop[3] * h] : [0, h], H = b - t, half = Math.max(2, Math.round(h * .006)); let best = Infinity, cut = (t + b) / 2;
  for (let y = Math.round(t + H * .34); y <= t + H * .66; y++) { let s = 0; for (let k = -half; k <= half; k++) s += rows[clamp(y + k, 0, h - 1)]; const v = s / (half * 2 + 1) / w * 10 + Math.abs(y - (t + b) / 2) / H; if (v < best) { best = v; cut = y; } }
  return { crop, cut: r5(cut / h) };
}

/* ---------- 端末をまたぐ受け渡し ---------- */
export const sameFiles = (a, b) => a.files.length === b.files.length && a.files.length > 0 && a.files.every((f, i) => f.hash === b.files[i].hash);
/** 今ある曲の中から、同じ曲を探す（まず id、なければ同じ楽譜のファイル） */
export const findSame = (song, all) => all.find(s => s.id === song.id) || all.find(s => sameFiles(s, song)) || null;
/** 書き込みだけ足す。今ある書き込みは変えず、ない id のものだけを加える。ink は Map（ページ → items） */
export function mergeInk(mine, myInk, theirs, theirInk) {
  const layers = mine.layers.map(l => ({ ...l })), map = new Map(), ink = new Map(); let added = 0;
  for (const l of theirs.layers) { const same = layers.find(m => m.id === l.id) || layers.find(m => m.name === l.name); if (same) map.set(l.id, same.id); else { layers.push({ ...l }); map.set(l.id, l.id); } }
  for (const [p, items] of theirInk) {
    if (p >= mine.pages.length) continue; const now = myInk.get(p) || [], have = new Set(now.map(i => i.id)), add = items.filter(i => !have.has(i.id)).map(i => ({ ...i, l: map.get(i.l) || layers[0].id }));
    if (add.length) { ink.set(p, [...now, ...add]); added += add.length; }
  }
  const ids = new Set(mine.jumps.map(j => j.id)), jumps = [...mine.jumps, ...theirs.jumps.filter(j => !ids.has(j.id) && j.from.p < mine.pages.length && j.to.p < mine.pages.length)];
  return { song: { ...mine, layers, jumps }, ink, added: added + jumps.length - mine.jumps.length };
}

/* ---------- 読み込んだものを確かめる。決まった形のものだけを写し取る ---------- */
const str = (v, n = 200) => typeof v === "string" ? v.slice(0, n) : "", num = (v, a, b, d) => Number.isFinite(v) ? clamp(v, a, b) : d, int = (v, a, b, d) => Math.round(num(v, a, b, d)), id = v => typeof v === "string" && /^[\w-]{1,64}$/.test(v) ? v : null;
const HASH = /^[0-9a-f]{64}$/, TYPES = /^(application\/pdf|image\/(png|jpeg|webp|gif|avif|bmp))$/, list = v => Array.isArray(v) ? v : [];
export const isColor = c => typeof c === "string" && /^#[0-9a-f]{6}$/.test(c);
export function cleanItem(i) {
  if (!i || !id(i.id) || !id(i.l) || !isColor(i.c)) return null; const o = { id: i.id, l: i.l, t: i.t, c: i.c };
  if (i.t === "pen" || i.t === "mk") { const p = list(i.p); if (p.length < 2 || p.length % 2 || p.length > 40000 || !p.every(Number.isFinite)) return null; return { ...o, w: num(i.w, .0003, .2, .003), p: p.map(v => r5(clamp(v, 0, 1))) }; }
  const at = { x: num(i.x, 0, 1, 0), y: num(i.y, 0, 1, 0) };
  if (i.t === "tx") return str(i.s, 2000).trim() ? { ...o, ...at, s: str(i.s, 2000), z: num(i.z, .005, .2, .025) } : null;
  if (i.t === "sy" && typeof i.k === "string" && /^\w{1,20}$/.test(i.k)) return { ...o, ...at, k: i.k, z: num(i.z, .002, .1, .011), ...(Number.isFinite(i.n) && { n: num(i.n, .01, 1, .15) }) };
  return null;
}
export function cleanSong(s) {
  if (!s || !id(s.id)) return null;
  const files = list(s.files).filter(f => f && HASH.test(f.hash) && TYPES.test(f.type)).map(f => ({ hash: f.hash, type: f.type, name: str(f.name), ...(str(f.pw) && { pw: str(f.pw) }) })); if (!files.length || files.length !== list(s.files).length) return null;
  const pages = list(s.pages).map(p => p && files[p.f] && p.w > 0 && p.h > 0 && { f: p.f, n: int(p.n, 1, 1e5, 1), w: num(p.w, 1, 1e5, 595), h: num(p.h, 1, 1e5, 842), crop: Array.isArray(p.crop) && p.crop.length === 4 && p.crop.every(v => v >= 0 && v <= 1) && p.crop[2] - p.crop[0] > .05 && p.crop[3] - p.crop[1] > .05 ? p.crop.slice() : null, cut: num(p.cut, .1, .9, .5) }); if (!pages.length || pages.length > 5000 || !pages.every(Boolean)) return null;
  const layers = list(s.layers).filter(l => l && id(l.id)).map(l => ({ id: l.id, name: str(l.name, 40) || "層", on: l.on !== false })), spot = q => q && { p: int(q.p, 0, pages.length - 1, 0), x: num(q.x, 0, 1, 0), y: num(q.y, 0, 1, 0) };
  return {
    id: s.id, title: str(s.title) || "無題", composer: str(s.composer), part: str(s.part), tags: list(s.tags).filter(t => typeof t === "string").flatMap(parseTags).slice(0, 30), files, pages, layers: layers.length ? layers : newLayers(),
    jumps: list(s.jumps).filter(j => j && id(j.id) && Object.hasOwn(JUMPS, j.kind) && j.from && j.to).map(j => ({ id: j.id, kind: j.kind, from: spot(j.from), to: spot(j.to) })),
    made: num(s.made, 0, 1e14, Date.now()), at: num(s.at, 0, 1e14, Date.now()), last: { p: int(s.last?.p, 0, pages.length - 1, 0), b: int(s.last?.b, 0, 1, 0) },
  };
}
export const cleanSet = (s, has) => s && id(s.id) ? { id: s.id, name: str(s.name) || "無題の曲順", note: str(s.note, 1000), songs: list(s.songs).filter(k => has(k)), made: num(s.made, 0, 1e14, Date.now()), at: num(s.at, 0, 1e14, Date.now()), last: { i: int(s.last?.i, 0, 1e4, 0), p: int(s.last?.p, 0, 1e5, 0), b: int(s.last?.b, 0, 1, 0) } } : null;
/** 控えの目次を確かめる。{ kind, songs, ink: Map(曲 → Map(ページ → items)), sets, bad } */
export function cleanPack(j) {
  if (j?.format !== FORMAT) throw new Error("Standia の控えではありません"); if (j.version > VERSION) throw new Error("新しい版の Standia で作られた控えです。アプリを開き直して、新しい版にしてください");
  const songs = list(j.songs).map(cleanSong).filter(Boolean), by = new Map(songs.map(s => [s.id, s])), ink = new Map(); let bad = list(j.songs).length - songs.length;
  for (const r of list(j.ink)) { const s = by.get(r?.song); if (!s || !(r.page >= 0 && r.page < s.pages.length)) continue; const all = list(r.items), items = all.map(cleanItem).filter(Boolean), L = new Set(s.layers.map(l => l.id)); bad += all.length - items.length; for (const i of items) if (!L.has(i.l)) i.l = s.layers[0].id; if (!ink.has(s.id)) ink.set(s.id, new Map()); ink.get(s.id).set(r.page | 0, items); }
  return { kind: str(j.kind, 10), at: num(j.at, 0, 1e14, 0), songs, ink, sets: list(j.sets).map(s => cleanSet(s, k => by.has(k))).filter(Boolean), bad };
}
/** 控えに入れる目次を作る。inks は { song, page, items } の並び */
export const makePack = (kind, songs, inks, sets) => ({ format: FORMAT, version: VERSION, kind, at: Date.now(), songs, ink: inks.filter(r => r.items.length), sets });

/* ---------- 控えを促す ---------- */
const DAY = 864e5;
/** 最後に控えを書き出してから 14 日たち、その後に変えたものがあるとき。まだ一度もないときは、最初の曲から 3 日で促す */
export function needBackup({ last = 0, later = 0, items, now = Date.now() }) {
  if (!items.length || now < later) return false; if (!last) return now - Math.min(...items.map(i => i.made)) > 3 * DAY; return now - last > 14 * DAY && items.some(i => i.at > last);
}
