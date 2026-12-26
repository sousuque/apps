// 判型・ページの数え方・ひな形・写真の表示位置。単位は mm、原点は仕上がりの左上。
// 画面・書き出しの Worker・テストで同じものを使うので、DOM に触れない

export const BLEED = 3, PT = 25.4 / 72;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const r2 = v => Math.round(v * 100) / 100;

export const SIZES = { A4: [210, 297], A5: [148, 210], B5: [182, 257], SQ: [210, 210] };
export const SIZE_NAME = { A4: "A4", A5: "A5", B5: "B5", SQ: "正方形" };
export function sizeOf(preset, dir) {
  let [w, h] = SIZES[preset] || SIZES.A4;
  if (preset === "SQ") dir = "port"; else if (dir === "land") [w, h] = [h, w];
  return { preset, dir: dir === "land" ? "land" : "port", w, h };
}
export const sizeLabel = s => SIZE_NAME[s.preset] + (s.preset === "SQ" ? "" : s.dir === "land" ? " 横" : " 縦");
/** 余白の初期値：外側は短辺の 7%、ノドは無線とじなら 5 mm 足す */
export function defMargin(size, stitch) {
  const out = Math.round(Math.min(size.w, size.h) * .07);
  return { out, in: out + (stitch === "flat" ? 5 : 0) };
}

/* ---------- ページの数え方 ---------- */
export const sideOf = (no, bind) => (no % 2 === 1) === (bind === "left") ? "R" : "L";
/**
 * ページを番号順に並べる。見開きページが奇数から始まるときは「調整の白ページ」を手前に入れる。
 * 白ページは保存せず、並びから毎回求める
 */
export function slotsOf(pages) {
  const out = []; let no = 1;
  for (const page of pages) {
    if (page.span === 2 && no % 2) { out.push({ page: { id: "auto:" + page.id, span: 1, tpl: 10, bg: null, margin: null, items: [], auto: true }, no: no++, auto: true }); }
    out.push({ page, no }); no += page.span;
  }
  return out;
}
export const countPages = slots => slots.length ? slots.at(-1).no + slots.at(-1).page.span - 1 : 0;
/** 見開きごとに分ける。[{ i, nos, L, R, wide }]。0 番は 1 ページ目だけ */
export function spreadsOf(slots, bind) {
  const out = [];
  for (const s of slots) {
    const i = s.no >> 1, sp = out[i] ||= { i, nos: [], L: null, R: null, wide: null };
    if (s.page.span === 2) { sp.wide = s; sp.nos.push(s.no, s.no + 1); } else { sp[sideOf(s.no, bind)] = s; sp.nos.push(s.no); }
  }
  return out;
}
export const nosLabel = nos => nos.join("–");

/** 版面。見開きページは左右の小口の余白だけを引く */
export function bodyOf(book, page, no) {
  const { w: W, h: H } = book.size, m = page.margin || book.margin;
  if (page.span === 2) return { x: m.out, y: m.out, w: W * 2 - m.out * 2, h: H - m.out * 2 };
  const l = sideOf(no, book.bind) === "L" ? m.out : m.in;
  return { x: l, y: m.out, w: W - m.out - m.in, h: H - m.out * 2 };
}
/** 見開きページで、文字を置く側（後のページ）の版面。ノドをまたがないようにする */
export function textBody(book, page, no) {
  if (page.span === 1) return bodyOf(book, page, no);
  const b = bodyOf(book, { ...page, span: 1 }, no + 1);
  return sideOf(no + 1, book.bind) === "R" ? { ...b, x: b.x + book.size.w } : b;
}

/* ---------- ひな形 ---------- */
export const TPL = [null,
  { id: 1, name: "全面", n: 1, span: 1, fit: "cover" },
  { id: 2, name: "余白あり", n: 1, span: 1, fit: "contain" },
  { id: 3, name: "余白を広く", n: 1, span: 1, fit: "contain" },
  { id: 4, name: "上下", n: 2, span: 1, fit: "auto" },
  { id: 5, name: "左右", n: 2, span: 1, fit: "auto" },
  { id: 6, name: "大 1・小 2", n: 3, span: 1, fit: "auto" },
  { id: 7, name: "格子", n: 4, span: 1, fit: "auto" },
  { id: 8, name: "見開き全面", n: 1, span: 2, fit: "cover" },
  { id: 9, name: "見開き・余白あり", n: 1, span: 2, fit: "contain" },
  { id: 10, name: "文字", n: 0, span: 1, fit: "auto" },
];
/** ひな形の枠。並びは読む順（左開きは左から、右開きは右から） */
export function framesOf(tpl, B, g, PW, H, bind) {
  const R = (x, y, w, h) => ({ x: bind === "right" ? 2 * B.x + B.w - x - w : x, y, w, h }); // 右開きは左右を入れ替える
  const cw = (B.w - g) / 2, ch = (B.h - g) / 2;
  switch (tpl) {
    case 1: case 8: return [{ x: 0, y: 0, w: PW, h: H }];
    case 2: case 9: return [{ ...B }];
    case 3: { const w = B.w * .62, h = B.h * .62; return [{ x: B.x + (B.w - w) / 2, y: H * .45 - h / 2, w, h }]; }
    case 4: return [R(B.x, B.y, B.w, ch), R(B.x, B.y + ch + g, B.w, ch)];
    case 5: return [R(B.x, B.y, cw, B.h), R(B.x + cw + g, B.y, cw, B.h)];
    case 6: {
      if (H >= PW) { const h1 = (B.h - g) * 2 / 3, h2 = (B.h - g) / 3, y = B.y + h1 + g; return [R(B.x, B.y, B.w, h1), R(B.x, y, cw, h2), R(B.x + cw + g, y, cw, h2)]; }
      const w1 = (B.w - g) * 2 / 3, w2 = (B.w - g) / 3, x = B.x + w1 + g; return [R(B.x, B.y, w1, B.h), R(x, B.y, w2, ch), R(x, B.y + ch + g, w2, ch)];
    }
    case 7: return [R(B.x, B.y, cw, ch), R(B.x + cw + g, B.y, cw, ch), R(B.x, B.y + ch + g, cw, ch), R(B.x + cw + g, B.y + ch + g, cw, ch)];
    default: return [];
  }
}

/* ---------- 写真の表示位置 ---------- */
/** 仕上がりの端に接する辺を、塗り足しまで広げた枠 */
export function bleedFrame(F, PW, H) {
  const e = .05, x0 = F.x <= e ? Math.min(F.x, -BLEED) : F.x, y0 = F.y <= e ? Math.min(F.y, -BLEED) : F.y;
  const x1 = F.x + F.w >= PW - e ? Math.max(F.x + F.w, PW + BLEED) : F.x + F.w, y1 = F.y + F.h >= H - e ? Math.max(F.y + F.h, H + BLEED) : F.y + F.h;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
/** いっぱいに入れたとき、隠れる割合 */
export const hidden = (pw, ph, F) => { const a = pw / ph, f = F.w / F.h; return 1 - Math.min(a / f, f / a); };
/**
 * 写真の置き方。pw・ph は回したあとの画素。
 * 戻り値 { fit, clip: 見せる範囲, draw: 写真全体の位置, cx, cy, dpi }
 */
export function viewOf(pw, ph, F, PW, H, { fit = "auto", z = 1, cx = .5, cy = .5 } = {}) {
  const C = bleedFrame(F, PW, H);
  if (fit === "auto") fit = hidden(pw, ph, C) <= .2 ? "cover" : "contain";
  if (fit === "contain") {
    const s = Math.min(F.w / pw, F.h / ph), w = pw * s, h = ph * s, d = { x: F.x + (F.w - w) / 2, y: F.y + (F.h - h) / 2, w, h };
    return { fit, clip: d, draw: d, cx: .5, cy: .5, dpi: 25.4 / s };
  }
  const s = Math.max(C.w / pw, C.h / ph) * Math.max(1, z), w = pw * s, h = ph * s, hx = C.w / w / 2, hy = C.h / h / 2;
  cx = clamp(cx, Math.min(hx, .5), Math.max(1 - hx, .5)); cy = clamp(cy, Math.min(hy, .5), Math.max(1 - hy, .5));
  return { fit, clip: C, draw: { x: C.x + C.w / 2 - cx * w, y: C.y + C.h / 2 - cy * h, w, h }, cx, cy, dpi: 25.4 / s };
}
/** 写真の大きさ。直したものがあればそれを使い、手で回した分も入れる */
export function dimsOf(p) { const s = p.edit || p; return p.turn % 180 ? { w: s.h, h: s.w } : { w: s.w, h: s.h }; }
export const hashOf = p => p.edit ? p.edit.hash : p.hash;
export const sect = (a, b) => { const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y); return { x, y, w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x), h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y) }; };

/* ---------- 書き出す紙 ----------
   sheet = { nos, w, h: 仕上がり, faces: [{ slot, dx: 紙の中での位置, x0, x1: 見せる範囲 }] }。x0・x1 の ±∞ は塗り足しの端まで */
export function sheetsOf(book, unit, want = null) {
  const slots = slotsOf(book.pages), W = book.size.w, H = book.size.h, ok = n => !want || want.has(n), out = [], INF = Infinity;
  if (unit === "single") {
    for (const s of slots) for (let k = 0; k < s.page.span; k++) {
      /* 見開きページの左半分は、左開きなら若いほう、右開きなら後のほう */
      const no = s.no + k, right = sideOf(no, book.bind) === "R";
      if (ok(no)) out.push({ nos: [no], w: W, h: H, faces: [{ slot: s, dx: s.page.span === 2 && right ? -W : 0, x0: -INF, x1: INF }] });
    }
    return out;
  }
  for (const sp of spreadsOf(slots, book.bind)) {
    if (!sp || !sp.nos.some(ok)) continue;
    if (sp.wide) out.push({ nos: sp.nos, w: W * 2, h: H, faces: [{ slot: sp.wide, dx: 0, x0: -INF, x1: INF }] });
    else if (sp.L && sp.R) out.push({ nos: sp.nos, w: W * 2, h: H, faces: [{ slot: sp.L, dx: 0, x0: -INF, x1: W }, { slot: sp.R, dx: W, x0: W, x1: INF }] });
    else out.push({ nos: sp.nos, w: W, h: H, faces: [{ slot: sp.L || sp.R, dx: 0, x0: -INF, x1: INF }] });
  }
  return out;
}
/** ページの指定「1-8, 12」→ Set。空なら null（すべて）、読めなければ undefined */
export function parseRange(str, max) {
  const t = str.normalize("NFKC").replace(/[〜～–—ー−~]/g, "-").replace(/[、，;\s]+/g, ",").replace(/^,+|,+$/g, "");
  if (!t) return null;
  const set = new Set();
  for (const p of t.split(",")) {
    const m = /^(\d+)?(-)?(\d+)?$/.exec(p); if (!m || !m[1] && !m[3]) return undefined;
    const a = m[1] ? +m[1] : 1, b = m[2] ? (m[3] ? +m[3] : max) : a;
    if (a < 1 || b > max || a > b) return undefined;
    for (let i = a; i <= b; i++) set.add(i);
  }
  return set;
}
