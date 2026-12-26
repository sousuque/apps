// ページを「塗り・写真・字」の並びに直す。画面（Canvas）と PDF は、同じ並びを読む。
// 位置を計算する所をここ 1 つにして、画面と印刷のずれを防ぐ
import { PT, BLEED, bodyOf, textBody, framesOf, viewOf, dimsOf, sect } from "./geom.js";
import { layoutText, faceKey } from "./type.js";

const GAP = 2; // 写真と説明の間
/** 文字の枠の位置（手で動かしていないとき）。種類ごとの置き場所と、中身に合わせた大きさ */
function textBox(t, TB, H, face) {
  const free = t.role === "free", v = t.vert, L = v ? (free || t.role === "colophon" ? TB.h * .6 : TB.h) : (free ? TB.w * .6 : TB.w);
  const lay = layoutText(t, v ? 1e4 : L, v ? L : 1e4, face), ext = Math.min(lay.n * lay.lh, v ? TB.w : TB.h) + .01, mx = TB.x + TB.w / 2;
  if (v) {
    const x = t.role === "chapter" ? TB.x + TB.w - ext : t.role === "colophon" ? TB.x : mx - ext / 2;
    return { x, y: t.role === "colophon" ? TB.y + TB.h - L : free ? TB.y + (TB.h - L) / 2 : TB.y, w: ext, h: L };
  }
  const y = t.role === "title" ? Math.max(TB.y, H * .38 - ext / 2) : t.role === "chapter" ? TB.y : t.role === "colophon" ? TB.y + TB.h - ext : TB.y + (TB.h - ext) / 2;
  return { x: free ? mx - L / 2 : TB.x, y, w: L, h: ext };
}
const box = i => ({ x: i.x, y: i.y, w: i.w, h: i.h });

/**
 * ページの中身の位置を決める。env = { face(キー) → Face か null, photo(id) → 写真 }
 * 戻り値 { W, H, body, items: [{ it, rect, view?, photo?, lay? }], ops, wait: まだ読んでいない書体 }
 */
export function layoutPage(book, slot, env) {
  const { page, no } = slot, W = book.size.w * page.span, H = book.size.h, B = bodyOf(book, page, no), TB = textBody(book, page, no), g = book.gap;
  const frames = framesOf(page.tpl, B, g, W, H, book.bind), out = [], wait = new Set(), ops = [], texts = [];
  const faceOf = t => { const k = faceKey(t.font, t.weight), f = env.face(k); if (!f) wait.add(k); return f; };
  const caps = new Map(); for (const t of page.items) if (t.type === "text" && t.role === "caption" && t.for && !t.moved) caps.set(t.for, t);
  ops.push({ t: "fill", x: -BLEED, y: -BLEED, w: W + BLEED * 2, h: H + BLEED * 2, color: page.bg || book.bg });
  for (const it of page.items) {
    if (it.type !== "photo") continue;
    const base = it.moved ? box(it) : frames[it.slot] || { ...B }, ph = it.photo && env.photo(it.photo), cap = caps.get(it.id), cf = cap && faceOf(cap);
    const look = F => { if (!ph) return null; const d = dimsOf(ph); return viewOf(d.w, d.h, F, W, H, it); };
    let rect = base, view = look(base), crect = null, lay = null;
    if (cap && cf) {
      const over = !it.moved && (page.tpl === 1 || page.tpl === 8), v = cap.vert;
      if (over) { // 全面の写真では、版面の下の端に重ねる
        const L = v ? TB.h * .6 : TB.w; lay = layoutText(cap, v ? 1e4 : L, v ? L : 1e4, cf); const e = lay.n * lay.lh + .01;
        crect = v ? { x: TB.x, y: TB.y + TB.h - L, w: e, h: L } : { x: TB.x, y: TB.y + TB.h - e, w: L, h: e };
      } else for (let n = 1, i = 0; i < 6; i++) { // 説明の行数だけ枠を縮める。行数は写真の幅で変わるので、決まるまでくり返す
        const lh = cap.size * PT * cap.lead / 100, cut = Math.min(n * lh + GAP, (v ? base.w : base.h) * .6);
        rect = it.moved ? base : v ? { ...base, x: base.x + cut, w: base.w - cut } : { ...base, h: base.h - cut };
        view = look(rect); const vis = view ? sect(view.clip, rect) : rect;
        if (v) { const h = Math.min(rect.h, Math.max(vis.h, 30)); crect = { x: vis.x - GAP - n * lh - .01, y: Math.min(vis.y, rect.y + rect.h - h), w: n * lh + .01, h }; }
        else {
          let w = Math.min(rect.w, Math.max(vis.w, 40)); const x = Math.min(vis.x, rect.x + rect.w - w);
          if (page.span === 2 && x < W / 2) w = Math.min(w, W / 2 - book.margin.in - x); // ノドをまたがない
          crect = { x, y: vis.y + vis.h + GAP, w, h: n * lh + .01 };
        }
        lay = layoutText(cap, v ? 1e4 : crect.w, v ? crect.h : 1e4, cf); if (lay.n <= n) break; n = lay.n;
      }
      texts.push({ it: cap, rect: crect, face: cf });
    }
    out.push({ it, rect, view, photo: ph || null, missing: !!it.photo && !ph });
    if (view) ops.push({ t: "photo", photo: ph, clip: view.clip, draw: view.draw, item: it.id });
  }
  for (const t of page.items) {
    if (t.type !== "text" || caps.get(t.for) === t && texts.some(q => q.it === t)) continue;
    const f = faceOf(t); if (!f) { out.push({ it: t, rect: t.moved ? box(t) : { ...TB, h: 10 }, lay: null }); continue; }
    texts.push({ it: t, rect: t.moved ? box(t) : textBox(t, TB, H, f), face: f });
  }
  for (const { it, rect, face } of texts) {
    const lay = layoutText(it, rect.w, rect.h, face);
    out.push({ it, rect, lay, face });
    ops.push({ t: "text", face: face.key, color: it.color, sz: lay.sz, item: it.id, glyphs: lay.glyphs.map(q => ({ ...q, x: q.x + rect.x, y: q.y + rect.y })) });
  }
  return { W, H, no, body: B, items: out, ops, wait: [...wait] };
}

/** 書いたものがページのどこかにあるか */
export const isEmpty = page => !page.items.some(i => i.type === "photo" ? i.photo : i.text.trim());

/* ---------- Canvas に描く ---------- */
const PATHS = new WeakMap();
const glyphPath = (face, g) => { let m = PATHS.get(face); if (!m) PATHS.set(face, m = new Map()); let p = m.get(g); if (!p) m.set(g, p = new Path2D(face.path(g))); return p; };
/**
 * 並びを描く。c はページの左上を原点に、1 mm = s 画素になるように置いておく。
 * bitmap(写真) → { src, w, h }（向きを直したあとの絵。手で回した分はここで回す）か null
 */
export function paint(c, ops, face, bitmap) {
  for (const o of ops) {
    if (o.t === "fill") { c.fillStyle = o.color; c.fillRect(o.x, o.y, o.w, o.h); }
    else if (o.t === "photo") {
      const b = bitmap(o.photo, o); c.save(); c.beginPath(); c.rect(o.clip.x, o.clip.y, o.clip.w, o.clip.h); c.clip();
      if (!b) { c.fillStyle = "#d8dbe0"; c.fillRect(o.clip.x, o.clip.y, o.clip.w, o.clip.h); }
      else drawTurned(c, b.src, o.photo.turn, o.draw);
      c.restore();
    } else {
      const f = face(o.face); if (!f) continue; const k = o.sz / f.upem; c.fillStyle = o.color;
      for (const q of o.glyphs) {
        c.save(); c.translate(q.x, q.y); if (q.r) c.rotate(Math.PI / 2); c.scale(k * q.sx, -k); c.fill(glyphPath(f, q.g)); c.restore();
      }
    }
  }
}
/** 右に turn 度回して、d の範囲に描く */
export function drawTurned(c, src, turn, d) {
  if (!turn) { c.drawImage(src, d.x, d.y, d.w, d.h); return; }
  const sw = turn % 180 ? d.h : d.w, sh = turn % 180 ? d.w : d.h;
  c.save(); c.translate(d.x + d.w / 2, d.y + d.h / 2); c.rotate(turn * Math.PI / 180); c.drawImage(src, -sw / 2, -sh / 2, sw, sh); c.restore();
}
