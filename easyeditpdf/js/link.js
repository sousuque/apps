// PrintFit PDF との受け渡し（../applink.js）。決まりは、リポジトリ直下の CLAUDE.md の「アプリどうしの受け渡し」にある
// applink.js を読めないときは、メニューにも出さず、これまでどおり単独で動く
import { h, $, safeName } from "./util.js";
import { idb } from "./store.js";
import { D, flush, pageIdx } from "./doc.js";
import { V, targetPages } from "./viewer.js";
import { toast } from "./ui.js";
import { buildPdf, isAnnot } from "./export.js";

export const Link = window.AppLink?.ok && window.AppLink.NAMES.easyeditpdf ? window.AppLink : null;
const isObj = v => !!v && typeof v === "object", strs = v => Array.isArray(v) ? v.filter(x => typeof x === "string") : null;

/** 送る・戻すときに渡すページ。戻すときは、前に送ったのと同じページにする */
function pagesFor(sub, opts) {
  const all = D.state.pages; if (isObj(sub)) { const ids = strs(sub.ids); if (sub.all || !ids) return { all: true, L: all }; const s = new Set(ids), L = all.filter(p => s.has(p.id)); if (!L.length) throw Link.fail("渡したページが、この作品にもうありません"); return { all: false, L }; }
  return opts?.range === "sel" ? { all: false, L: targetPages() } : { all: true, L: all };
}
/** PDF にする。印刷用なので、注釈はページに焼き付ける（面付けすると、注釈として付けたものは消えるため） */
async function render({ sub, opts }, { signal, tick }) {
  const st = D.state, { all, L } = pagesFor(sub, opts), warn = new Set(), bytes = await buildPdf(st, L.map(p => pageIdx(p.id)), { annots: "burn", sig: signal, prog: tick, warn });
  if (warn.size) toast(`この書体にない文字は □ になりました：${[...warn].slice(0, 10).join(" ")}`, true);
  // ids は渡したページ、was は PrintFit PDF から受け取ったときのページ。向こうで、ページごとの回転や選択を引き継ぐのに使う
  return { blob: new Blob([bytes], { type: "application/pdf" }), name: safeName(st.name) + ".pdf", sub: { all, ids: L.map(p => p.id), ...(D.link ? { was: D.link.was } : {}) } };
}
const some = f => D.state.pages.some(p => p.objs.some(f));
const locked = () => [...new Set(D.state.pages.map(p => p.src))].some(k => k && D.srcs.get(k)?.enc);

/** app.js の動きを受け取って使い始める。busy は読み込み中の表示 */
export function initLink({ busy, home, before, enter, readPdf, openParts, openFiles, loadDoc }) {
  if (!Link) return;
  const got = async () => {
    const box = $("#got"), L = (await Link.inbox().catch(() => [])).filter(it => it.kind === "media"); box.hidden = !L.length;
    box.replaceChildren(...L.slice(-3).reverse().map(it => h("button", { class: "link", type: "button", onclick: () => Link.take(it.id) }, `届いた PDF を開く：${it.file?.name || "名前なし"}`)));
  };
  Link.init({
    app: "easyeditpdf", slot: "#exp", toast,
    current: () => D.state ? { doc: D.id, name: D.state.name, key: D.link?.key, solo: true } : null,
    check: () => D.state ? "" : "先に PDF を開いてください", save: flush, render,
    options: () => { const n = D.state.pages.length, s = targetPages().length; return n < 2 ? [] : [{ k: "range", label: "ページ", v: "all", list: [["all", `すべて（${n} ページ）`], ["sel", V.sel.size ? `選んだ ${s} ページ` : "今のページ"]] }]; },
    note: () => ["直したくなったら、PrintFit PDF の「EasyEdit PDF で直す」でここに戻れます。印刷用の設定はそのまま残ります。", some(isAnnot) && "注釈はページに焼き付けます。" + (some(o => o.type === "note" || o.note) ? "付箋とコメントの本文は入りません。" : ""), locked() && "パスワードを外した PDF を渡します。"].filter(Boolean),
    /** PrintFit PDF からの「直す」。元の作品があれば続きを、なければ付いてきた PDF から新しい作品を開く */
    async open(it) {
      if (D.state && (D.id === it.doc || it.key && D.link?.key === it.key)) return { doc: D.id };
      busy(true);
      try {
        const L = await idb.all("docs").catch(() => []), d = L.find(x => it.doc && x.id === it.doc) || L.find(x => it.key && x.link?.key === it.key); await before();
        if (d) { if (!await loadDoc(d.id)) return "wait"; await enter(); return { doc: d.id }; }
        if (!(it.file instanceof Blob)) return false; const p = await readPdf(it.file); if (!p) return "wait";
        openParts(it.file.name.replace(/\.pdf$/i, "") || "無題", [{ ...p, title: "" }], it.key && { key: String(it.key), was: p.pages.map(g => g.id) }); await flush(); return { doc: D.id };
      } finally { busy(false); }
    },
    /** 仕上がった PDF が届いた。新しい作品にする。保存できるまでは、届いたものを残す */
    canTake: () => false, changed: got,
    async receive(it) { if (it.kind !== "media" || !(it.file instanceof Blob)) return; const id = D.id; await openFiles([it.file]); return D.id !== id && await flush(); },
  });
  home(got); got();
}
