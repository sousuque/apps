// 読み込みと書き出し：PDF・画像・控え（.standia）
import { h, ask, confirm, progress, Stopped, toast, why, when, download, field, chip } from "./ui.js";
import { idb, getFile, inkOf, putAll, sweep, persist, ls } from "./store.js";
import { newSong, analyse, cleanPack, makePack, findSame, mergeInk, sameFiles, uid } from "./model.js";
import { openSource, NeedPassword, toThumb, THUMB_W } from "./pages.js";
import { visible } from "./ink.js";
import { zipStart, zipRead } from "./zip.js";
import { buildPdf } from "./pdfout.js";

export const sha = async b => [...new Uint8Array(await crypto.subtle.digest("SHA-256", await b.arrayBuffer()))].map(v => v.toString(16).padStart(2, "0")).join("");
const nameOf = f => f.name.replace(/\.[^.]+$/, "").normalize("NFC").trim() || "無題";
async function kindOf(f) {
  const b = new Uint8Array(await f.slice(0, 1024).arrayBuffer()), s = String.fromCharCode(...b); if (s.includes("%PDF-")) return ["pdf", "application/pdf"]; if (s.startsWith("PK\x03\x04") || s.startsWith("PK\x05\x06")) return ["pack"];
  const t = s.startsWith("\x89PNG") ? "image/png" : s.startsWith("\xff\xd8") ? "image/jpeg" : s.startsWith("RIFF") && s.slice(8, 12) === "WEBP" ? "image/webp" : s.startsWith("GIF8") ? "image/gif" : s.slice(4, 12) === "ftypavif" ? "image/avif" : s.startsWith("BM") ? "image/bmp" : null; return t ? ["image", t] : [null];
}
async function openAsking(blob, type, name) {
  for (let pw, wrong = false; ;) try { return { src: await openSource(blob, type, pw), pw }; } catch (e) {
    if (!(e instanceof NeedPassword)) throw e; wrong = e.wrong; const i = h("input.in", { type: "password", autocomplete: "off" }); pw = await ask({ title: "パスワードの付いた PDF", cls: "confirm", body: h("div", null, h("p", null, `「${name}」を開くパスワードを入れてください。次から尋ねないように、この端末と控えの中に残します。`), wrong && h("p", { style: { color: "var(--warn)" } }, "パスワードが違います"), field("パスワード", i)), actions: [{ label: "やめる", value: null }, { label: "開く", kind: "pri", value: () => i.value }] }); if (pw == null) throw new Stopped();
  }
}
/** ファイルから 1 曲を作る。ページごとに、小さな絵・余白・上下に分ける所を調べておく */
async function makeSong(title, items, prog) {
  const files = [], pages = [], blobs = new Map(), thumbs = new Map();
  for (const [k, { file, type }] of items.entries()) {
    const blob = new Blob([file], { type }), hash = await sha(blob), { src, pw } = await openAsking(blob, type, file.name).catch(e => { if (e instanceof Stopped) throw e; throw new Error(`「${file.name}」を読めません。壊れているか、対応していない形です`); }); files.push({ hash, type, name: file.name, ...(pw && { pw }) }); blobs.set(hash, blob);
    try { for (let n = 1; n <= src.count; n++) {
      if (prog.stop) throw new Stopped(); prog.step(`${title}　${src.count > 1 ? n : k + 1} / ${src.count > 1 ? src.count : items.length} ページ`, src.count > 1 ? n / src.count : (k + 1) / items.length); const { w, h: hh } = await src.size(n), c = await src.draw(n, THUMB_W), px = c.getContext("2d").getImageData(0, 0, c.width, c.height);
      pages.push({ f: k, n, w, h: hh, ...analyse(px.data, c.width, c.height) }); const b = await toThumb(c); if (b) thumbs.set(hash + ":" + n, b); c.width = 0;
    } } finally { src.close(); }
  }
  return { song: newSong({ title, files, pages }), files: blobs, thumbs };
}
/** 選ばれたファイルを読み込む。足した曲を返す */
export async function importFiles(list) {
  const pdf = [], img = [], pack = [], bad = []; for (const f of list) { const [k, type] = await kindOf(f).catch(() => [null]); (k === "pdf" ? pdf : k === "image" ? img : k === "pack" ? pack : bad).push({ file: f, type }); }
  if (bad.length) toast(`読めない形のファイルです：${bad.map(b => b.file.name).join("、").slice(0, 120)}`, true); for (const { file } of pack) await importPack(file); const jobs = pdf.map(p => [nameOf(p.file), [p]]);
  if (img.length === 1) jobs.push([nameOf(img[0].file), img]); else if (img.length) { img.sort((a, b) => a.file.name.localeCompare(b.file.name, "ja", { numeric: true })); const v = await ask({ title: `画像 ${img.length} 枚`, cls: "confirm", body: h("p", null, "名前の順に並べて、1 つの曲にまとめますか。"), actions: [{ label: "1 枚ずつ別の曲", value: "each" }, { label: "1 曲にまとめる", value: "one", kind: "pri" }] }); if (v === "one") jobs.push([nameOf(img[0].file), img]); else if (v) jobs.push(...img.map(i => [nameOf(i.file), [i]])); }
  if (!jobs.length) return []; const prog = progress("楽譜を読み込んでいます"), made = [], have = await idb.all("songs");
  try {
    for (const [title, items] of jobs) {
      let r; try { r = await makeSong(title, items, prog); } catch (e) { if (e instanceof Stopped) { if (prog.stop) throw e; continue; } toast(why(e), true); continue; }
      const same = have.find(s => sameFiles(s, r.song)); if (same && !await confirm("同じ楽譜があります", `「${same.title}」と同じファイルです。別の曲として足しますか。`, "別の曲として足す", "pri")) continue; await putAll({ songs: [r.song], files: r.files, thumbs: r.thumbs }); have.push(r.song); made.push(r.song);
    }
  } catch (e) { if (!(e instanceof Stopped)) toast(why(e), true); } finally { prog.close(); }
  if (made.length) persist(); return made;
}

/* ---------- 控え ---------- */
/** scope は { kind: "song", song } / { kind: "set", set } / { kind: "all" } */
export async function buildPack(scope, prog) {
  const all = await idb.all("songs"), by = new Map(all.map(s => [s.id, s])), sets = scope.kind === "all" ? await idb.all("sets") : scope.kind === "set" ? [scope.set] : [], songs = scope.kind === "all" ? all : scope.kind === "set" ? [...new Set(scope.set.songs)].map(i => by.get(i)).filter(Boolean) : [by.get(scope.song.id)], inks = [];
  for (const s of songs) for (const [page, items] of await inkOf(s.id)) inks.push({ song: s.id, page, items }); const parts = [], z = zipStart({ write: d => { parts.push(d); } }), need = new Map(songs.flatMap(s => s.files.map(f => [f.hash, s.title]))); await z.add("standia.json", JSON.stringify(makePack(scope.kind, songs, inks, sets))); let n = 0;
  for (const [hash, title] of need) { if (prog?.stop) throw new Stopped(); prog?.step(title, n++ / need.size); const b = await getFile(hash); if (!b) throw new Error(`「${title}」の楽譜のファイルが見つかりません`); await z.add("files/" + hash, b); } await z.end(); return new Blob(parts, { type: "application/octet-stream" });
}
const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export async function exportPack(scope) {
  const prog = progress("書き出しています"); try { const at = Date.now(), b = await buildPack(scope, prog); download(b, (scope.kind === "all" ? `Standia の控え ${day()}` : scope.kind === "set" ? scope.set.name : scope.song.title) + ".standia"); if (scope.kind === "all") { ls.set("backup", at); ls.del("later"); } toast(scope.kind === "all" ? "全体の控えを書き出しました。別の場所にも写しておくと安心です" : "書き出しました"); return true; } catch (e) { if (!(e instanceof Stopped)) toast(why(e), true); return false; } finally { prog.close(); }
}
export async function exportPdf(title, songs) {
  const v = await ask({ title: "PDF に書き出す", cls: "confirm", body: h("p", null, `「${title}」に入れる書き込みを選んでください。元の楽譜は変わりません。`), actions: [{ label: "書き込みなし", value: "none" }, { label: "すべての層", value: "all" }, { label: "表示中の層", value: "on", kind: "pri" }] }); if (!v) return; const prog = progress("PDF を作っています");
  try { const list = []; for (const s of songs) list.push({ song: s, ink: await inkOf(s.id) }); const b = await buildPdf(list, (items, s) => v === "none" ? [] : v === "all" ? items : visible(items, s.layers), prog); download(b, title + ".pdf"); toast("PDF を書き出しました"); } catch (e) { if (!(e instanceof Stopped)) toast(why(e), true); } finally { prog.close(); }
}

/** 重なったものを、どうするか尋ねる。{ id → "replace" | "copy" | "ink" | "skip" } か、やめたら null */
async function askSame(songs, sets) {
  const rows = [...songs.map(r => ({ ...r, set: false })), ...sets.map(r => ({ ...r, set: true }))], sel = new Map(), auto = r => r.inc.at > r.old.at ? "replace" : "skip";
  const make = r => { const s = h("select.sel", { "aria-label": `${r.inc.title || r.inc.name}の読み込み方` }, [["replace", "置き換える"], ["copy", r.set ? "別の曲順として残す" : "別の曲として残す"], ...(r.set ? [] : [["ink", "書き込みだけ足す"]]), ["skip", "読み込まない"]].map(([v, n]) => h("option", { value: v }, n))); s.value = auto(r); sel.set(r.inc.id, s); return s; }, all = v => { for (const r of rows) sel.get(r.inc.id).value = v === "ink" && r.set ? "skip" : v; };
  const mark = (a, b) => a > b ? h("b.new", null, "新しい") : null, list = h("div.same", null, rows.map(r => h("div.sr", null, h("div", null, h("b", null, (r.set ? "曲順：" : "") + (r.inc.title || r.inc.name)), h("small", null, "この端末　", when(r.old.at), " ", mark(r.old.at, r.inc.at)), h("small", null, "読み込む方　", when(r.inc.at), " ", mark(r.inc.at, r.old.at), r.old.at === r.inc.at && "同じ")), make(r))));
  const v = await ask({ title: "同じものがあります", cls: "wide", body: h("div", null, h("p", null, "日時は、最後に変えたときのものです。置き換えると、この端末の書き込みは、読み込む方のものに替わります。"), rows.length > 1 && h("div.chips", { style: { margin: "14px 0" } }, [["replace", "すべて置き換える"], ["copy", "すべて別に残す"], ["ink", "すべて書き込みだけ足す"], ["skip", "すべて読み込まない"]].map(([k, n]) => chip(n, false, () => all(k)))), list), actions: [{ label: "やめる", value: null }, { label: "読み込む", kind: "pri", value: () => new Map([...sel].map(([k, s]) => [k, s.value])) }] }); return v;
}
/** 控えを読み込む。choose は、重なったときの選び方（テストで差し替える） */
export async function importPack(file, choose = askSame) {
  let prog = progress("控えを読み込んでいます"); try {
    const zip = await zipRead(file), head = zip.get("standia.json"); if (!head) throw new Error("Standia の控えではありません"); const pack = cleanPack(JSON.parse(await (await head()).text())); if (!pack.songs.length && !pack.sets.length) throw new Error("控えの中に曲がありません");
    const mine = await idb.all("songs"), mySets = await idb.all("sets"), clash = pack.songs.map(inc => ({ inc, old: findSame(inc, mine) })).filter(r => r.old), clashSets = pack.sets.map(inc => ({ inc, old: mySets.find(s => s.id === inc.id) })).filter(r => r.old && (r.old.at !== r.inc.at || JSON.stringify(r.old.songs) !== JSON.stringify(r.inc.songs))); let how = new Map();
    if (clash.length || clashSets.length) { prog.close(); how = await choose(clash, clashSets); if (!how) return null; prog = progress("控えを読み込んでいます"); }
    const files = new Map(), songs = [], inks = [], sets = [], to = new Map(), res = { add: 0, replace: 0, ink: 0, skip: 0, bad: [] }, old = new Map(clash.map(r => [r.inc.id, r.old])); let n = 0;
    for (const inc of pack.songs) {
      if (prog.stop) throw new Stopped(); prog.step(inc.title, n++ / pack.songs.length); const o = old.get(inc.id), v = o ? how.get(inc.id) || "skip" : "add", ink = pack.ink.get(inc.id) || new Map(); if (v === "skip") { to.set(inc.id, o.id); res.skip++; continue; }
      if (v === "ink") { const m = mergeInk(o, await inkOf(o.id), inc, ink), now = await inkOf(o.id); for (const [p, items] of m.ink) now.set(p, items); songs.push({ ...m.song, at: m.added ? Date.now() : o.at }); inks.push([o.id, now]); to.set(inc.id, o.id); res.ink++; continue; }
      let ok = true; for (const f of inc.files) { if (files.has(f.hash)) continue; const get = zip.get("files/" + f.hash), b = get ? await get(f.type).catch(() => null) : null; if (!b || await sha(b) !== f.hash) { if (await getFile(f.hash)) continue; ok = false; break; } files.set(f.hash, b); } if (!ok) { res.bad.push(inc.title); continue; }
      const id = v === "copy" ? uid() : v === "replace" ? o.id : inc.id; to.set(inc.id, id); songs.push({ ...inc, id, title: v === "copy" ? inc.title + "（写し）" : inc.title }); inks.push([id, ink]); res[v === "replace" ? "replace" : "add"]++;
    }
    for (const s of pack.sets) { const o = mySets.find(x => x.id === s.id), v = o ? how.get(s.id) || "skip" : "add"; if (v === "skip") continue; sets.push({ ...s, id: v === "copy" ? uid() : s.id, name: v === "copy" ? s.name + "（写し）" : s.name, songs: s.songs.map(k => to.get(k)).filter(Boolean) }); }
    prog.step("保存しています", 1); await putAll({ songs, files, inks, sets }); await sweep(); persist(); prog.step("表紙を用意しています", 1); for (const s of songs) await cover(s).catch(() => { });
    const say = [res.add && `${res.add} 曲を足しました`, res.replace && `${res.replace} 曲を置き換えました`, res.ink && `${res.ink} 曲に書き込みを足しました`, res.skip && `${res.skip} 曲は読み込みませんでした`, sets.length && `曲順 ${sets.length} 件`].filter(Boolean).join("、"); toast(say || "読み込むものはありませんでした"); if (res.bad.length) toast(`ファイルが壊れていて読めない曲があります：${res.bad.join("、").slice(0, 200)}`, true, 12000); if (pack.bad) toast(`読めない項目が ${pack.bad} 個ありました`, true); return { ...res, sets: sets.length };
  } catch (e) { if (!(e instanceof Stopped)) toast(`控えを読み込めません：${e instanceof SyntaxError ? "目次が壊れています" : why(e)}`, true); return null; } finally { prog.close(); }
}
/** 本棚に出す 1 ページ目の小さな絵。なければ作る */
export async function cover(s) {
  const p = s.pages[0], f = s.files[p.f], k = f.hash + ":" + p.n, b = await idb.get("thumbs", k); if (b) return b; const src = await openSource(await getFile(f.hash), f.type, f.pw); try { const c = await src.draw(p.n, THUMB_W), t = await toThumb(c); c.width = 0; if (t) await idb.put("thumbs", t, k); return t; } finally { src.close(); }
}
