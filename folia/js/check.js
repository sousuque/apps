// 書き出す前の検査。知らせるだけで、書き出しは止めない
import { countPages, nosLabel, sideOf } from "./geom.js";
import { isEmpty } from "./draw.js";

export const KINDS = {
  dpi: "解像度が低い写真", trim: "裁断位置に近い文字", gutter: "ノドに近い文字", blank: "空のページ", frame: "空の枠", count: "ページ数",
  over: "入りきらない文字", glyph: "書体にない字", font: "見つからない書体", photo: "見つからない写真",
};
/**
 * mode: print（すべて調べる）・screen。minDpi は、これを下回ると知らせる解像度
 * layout(slot) → layoutPage の結果。lost(写真) は元の写真がないか、lostFont(キー) は書体がないか
 */
export function checkBook(book, slots, layout, { mode = "print", minDpi = 200, lost = () => false, lostFont = () => false } = {}) {
  const out = [], total = countPages(slots), W = book.size.w, gut = book.stitch === "flat" ? 10 : 5;
  const add = (k, s, it, text) => out.push({ k, no: s ? s.no : 0, label: s ? nosLabel(s.page.span === 2 ? [s.no, s.no + 1] : [s.no]) : "", page: s?.page.id, item: it?.id, text });
  for (const s of slots) {
    const p = s.page;
    if (isEmpty(p)) { if (mode === "print") add("blank", s, null, s.auto ? "見開きの位置を合わせるために入った白ページです" : "写真も文字もありません"); continue; }
    const L = layout(s), over = [];
    for (const q of L.items) {
      const it = q.it;
      if (it.type === "photo") {
        if (!it.photo) { add("frame", s, it, "写真の入っていない枠があります"); continue; }
        if (q.missing || q.photo && lost(q.photo)) add("photo", s, it, `元の写真が端末に見つかりません${q.photo ? `（${q.photo.name}）` : ""}`);
        if (q.view && q.view.dpi < minDpi) add("dpi", s, it, `${Math.floor(q.view.dpi)} dpi（${q.photo.name}）`);
      } else if (q.lay && it.text.trim()) {
        const t = it.text.replace(/\s+/g, " ").trim().slice(0, 14) + (it.text.trim().length > 14 ? "…" : "");
        if (q.lay.over) add("over", s, it, `「${t}」が枠に入りきりません`);
        if (q.lay.miss.length) add("glyph", s, it, `「${q.lay.miss.slice(0, 8).join("")}」が書体にありません`);
        if (lostFont(it)) add("font", s, it, `「${t}」の書体（${book.fonts?.[it.font] || "名前不明"}）が端末にありません`);
        if (mode !== "print") continue;
        const R = q.lay.lines.map(l => ({ x0: q.rect.x + l.x, x1: q.rect.x + l.x + l.w, y0: q.rect.y + l.y, y1: q.rect.y + l.y + l.h })); if (!R.length) continue;
        const x0 = Math.min(...R.map(r => r.x0)), x1 = Math.max(...R.map(r => r.x1)), y0 = Math.min(...R.map(r => r.y0)), y1 = Math.max(...R.map(r => r.y1));
        const wide = p.span === 2, left = wide || sideOf(s.no, book.bind) === "L", right = wide || !left;
        const d = Math.min(y0, L.H - y1, left ? x0 : Infinity, right ? L.W - x1 : Infinity); if (d < 5 - 1e-6) add("trim", s, it, d < 0 ? `「${t}」が仕上がりの外に出ています` : `「${t}」が仕上がりの線から ${d.toFixed(1)} mm です`);
        const g = wide ? Math.min(...R.map(r => r.x0 < W && r.x1 > W ? -1 : r.x1 <= W ? W - r.x1 : r.x0 - W)) : left ? W - x1 : x0; if (g < gut - 1e-6) add("gutter", s, it, g < 0 ? `「${t}」がノドをまたいでいます` : `「${t}」がノドから ${g.toFixed(1)} mm です`);
      }
    }
    out.push(...over);
  }
  if (mode === "print" && total) {
    if (book.stitch === "saddle" && total % 4) out.unshift({ k: "count", no: 0, label: "", fix: 4 - total % 4, text: `中とじは 4 の倍数にします。今は ${total} ページです` });
    else if (book.stitch === "flat" && total % 2) out.unshift({ k: "count", no: 0, label: "", fix: 1, text: `無線とじは偶数にします。今は ${total} ページです` });
  }
  return out;
}
