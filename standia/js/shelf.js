// 本棚：楽譜と曲順の一覧
import { $, h, ib, chip, toast, ask, confirm, menu, field, when, why, pick, bytes } from "./ui.js";
import { idb, ls, patch, removeSong, tx, tell, listen } from "./store.js";
import { newSet, parseTags, needBackup, uid } from "./model.js";
import { importFiles, exportPack, exportPdf, cover } from "./io.js";

const st = { tab: ls.get("tab", "songs"), q: "", tag: "", sort: ls.get("sort", "title"), songs: [], sets: [] }, urls = new Map(), ja = new Intl.Collator("ja", { numeric: true });
export const shelf = { open() { } }; // app.js が入れる：({ kind, id }, { live, first })
const say = e => toast(why(e), true);

export async function refresh() {
  try { [st.songs, st.sets] = await Promise.all([idb.all("songs"), idb.all("sets")]); } catch (e) { return toast("保存した楽譜を読めません：" + why(e), true); } draw();
}
function draw() {
  for (const b of document.querySelectorAll("[data-tab]")) b.setAttribute("aria-selected", String(b.dataset.tab === st.tab)); const songs = st.tab === "songs", tags = [...new Set(st.songs.flatMap(s => s.tags))].sort(ja.compare); if (!tags.includes(st.tag)) st.tag = ""; $("#newSet").hidden = songs; $("#sort").hidden = !songs || !st.songs.length; $("#q").hidden = !(songs ? st.songs : st.sets).length;
  $("#tags").replaceChildren(...(songs && tags.length ? [chip("すべて", !st.tag, () => { st.tag = ""; draw(); }), ...tags.map(t => chip(t, st.tag === t, () => { st.tag = st.tag === t ? "" : t; draw(); }))] : []));
  const key = s => s.normalize("NFKC").toLowerCase(), q = key(st.q).split(/\s+/).filter(Boolean), match = s => { const t = key([s.title || s.name, s.composer, s.part, s.note, ...(s.tags || [])].filter(Boolean).join(" ")); return q.every(w => t.includes(w)); };
  const list = songs ? st.songs.filter(s => match(s) && (!st.tag || s.tags.includes(st.tag))).sort({ title: (a, b) => ja.compare(a.title, b.title), composer: (a, b) => ja.compare(a.composer || "\uffff", b.composer || "\uffff") || ja.compare(a.title, b.title), at: (a, b) => b.at - a.at }[st.sort]) : st.sets.filter(match).sort((a, b) => b.at - a.at);
  $("#list").replaceChildren(...(list.length ? list.map(songs ? songRow : setRow) : [h("p.empty", null, (songs ? st.songs : st.sets).length ? "見つかりません" : songs ? "まだ楽譜がありません。PDF や画像を読み込んでください。" : "まだ曲順がありません。演奏会ごとに曲を並べておくと、続けてめくれます。")])); remind();
}
function songRow(s) {
  const im = h("img", { alt: "", loading: "lazy" }), k = s.files[s.pages[0].f].hash + ":" + s.pages[0].n; if (urls.has(k)) im.src = urls.get(k); else cover(s).then(b => { if (b) { urls.set(k, URL.createObjectURL(b)); im.src = urls.get(k); } }, () => { });
  return h("div.rc", { dataset: { id: s.id } }, h("button.th", { tabIndex: -1, "aria-hidden": "true", onclick: () => shelf.open({ kind: "song", id: s.id }) }, im), h("div", null, h("button.nm", { onclick: () => shelf.open({ kind: "song", id: s.id }) }, s.title), h("small.sub2", null, [s.composer, s.part].filter(Boolean).join("・")), s.tags.length ? h("small.tg", null, s.tags.map(t => h("span.badge", null, t))) : null, h("small.sub2", null, `${s.pages.length} ページ・${when(s.at)} に変更`)),
    h("div.acts", null, ib("more", `${s.title}の操作`, e => menu(e.currentTarget, [{ label: "曲の情報を変える", on: () => editSong(s) }, { label: "曲順に加える", off: !st.sets.length, on: () => addTo(s) }, null, { label: "書き込みを入れた PDF にする", on: () => exportPdf(s.title, [s]) }, { label: "ほかの端末へ渡すファイルにする", on: () => exportPack({ kind: "song", song: s }) }, null, { label: "消す", on: () => dropSong(s) }]))));
}
const pagesOf = s => s.songs.reduce((n, id) => n + (st.songs.find(x => x.id === id)?.pages.length || 0), 0);
function setRow(s) {
  const songs = s.songs.map(id => st.songs.find(x => x.id === id)).filter(Boolean), open = o => songs.length ? shelf.open({ kind: "set", id: s.id }, o) : editSet(s);
  return h("div.rc.set", { dataset: { id: s.id } }, h("div", null, h("button.nm", { onclick: () => open() }, s.name), h("small.sub2", null, `${songs.length} 曲・${pagesOf(s)} ページ${s.note ? "・" + s.note : ""}`), h("small.sub2", null, songs.map(x => x.title).join(" → ")), h("small.sub2", null, `${when(s.at)} に変更`)),
    h("div.acts", null, h("button.btn.sm", { disabled: !songs.length, onclick: () => open({ first: true }) }, "最初から"), h("button.btn.sm", { onclick: () => editSet(s) }, "曲を並べる"), ib("more", `${s.name}の操作`, e => menu(e.currentTarget, [{ label: "1 つの PDF にする", off: !songs.length, on: () => exportPdf(s.name, songs) }, { label: "ほかの端末へ渡すファイルにする", off: !songs.length, on: () => exportPack({ kind: "set", set: s }) }, { label: "写しを作る", on: async () => { await idb.put("sets", { ...s, id: uid(), name: s.name + "（写し）", made: Date.now(), at: Date.now() }).catch(say); refresh(); } }, null, { label: "消す", on: async () => { if (await confirm("曲順を消す", `「${s.name}」を消します。中の楽譜は消えません。`, "消す")) { await idb.del("sets", s.id).catch(say); refresh(); } } }]))));
}
export async function editSong(s) {
  const f = (v, o) => h("input.in", { value: v, maxLength: 200, ...o }), title = f(s.title), composer = f(s.composer), part = f(s.part, { placeholder: "例：テナーサックス 1" }), tags = f(s.tags.join("、"), { placeholder: "例：定期演奏会、行進曲" }), have = [...new Set(st.songs.flatMap(x => x.tags))].slice(0, 12);
  const v = await ask({ title: "曲の情報", body: h("div", null, field("曲名", title), field("作曲者", composer), field("パート", part), field("札（「、」か空白で区切る）", tags), have.length ? h("div.chips", null, have.map(t => chip(t, false, () => { const L = parseTags(tags.value); tags.value = (L.includes(t) ? L.filter(x => x !== t) : [...L, t]).join("、"); }))) : null), actions: [{ label: "やめる", value: null }, { label: "決める", kind: "pri", value: () => ({ title: title.value.trim() || "無題", composer: composer.value.trim(), part: part.value.trim(), tags: parseTags(tags.value) }) }], open: () => title.select() });
  if (v && ["title", "composer", "part"].some(k => v[k] !== s[k]) || v && v.tags.join() !== s.tags.join()) await patch("songs", s.id, v).catch(say); refresh();
}
async function dropSong(s) { const used = st.sets.filter(x => x.songs.includes(s.id)); if (await confirm("楽譜を消す", `「${s.title}」と、その書き込みを消します。取り消せません。${used.length ? `曲順「${used.map(u => u.name).join("」「")}」からも外れます。` : ""}`, "消す")) { await removeSong(s.id).catch(say); refresh(); } }
async function addTo(s) { const id = await ask({ title: "曲順に加える", cls: "confirm", body: h("p", null, `「${s.title}」を加える曲順を選んでください。`), actions: [...st.sets.map(x => ({ label: x.name, value: x.id })), { label: "やめる", value: null }] }); const x = st.sets.find(q => q.id === id); if (x) { await patch("sets", id, { songs: [...x.songs, s.id] }).catch(say); toast(`「${x.name}」の最後に加えました`); refresh(); } }
export async function editSet(s) {
  const isNew = !s; s ||= newSet({}); let list = s.songs.filter(id => st.songs.some(x => x.id === id)); const name = h("input.in", { value: s.name, maxLength: 200 }), note = h("input.in", { value: s.note, maxLength: 200, placeholder: "例：3 月 20 日　市民会館" }), box = h("div.order"), pickBox = h("div.picks"), q = h("input.in", { type: "search", placeholder: "曲を探す", "aria-label": "曲を探す", oninput: () => picks() });
  const move = (i, d) => { const [x] = list.splice(i, 1); list.splice(i + d, 0, x); order(); box.children[i + d]?.querySelector(d < 0 ? ".up" : ".dn")?.focus(); };
  const order = () => box.replaceChildren(...(list.length ? list.map((id, i) => { const x = st.songs.find(y => y.id === id); return h("div.or", null, h("span.n.mono", null, i + 1), h("span.nm", null, x.title, h("small", null, ` ${x.pages.length} ページ`)), ib("up", `${x.title}を前へ`, () => move(i, -1), { className: "ib up", disabled: !i }), ib("down", `${x.title}を後へ`, () => move(i, 1), { className: "ib dn", disabled: i === list.length - 1 }), ib("x", `${x.title}を外す`, () => { list.splice(i, 1); order(); }, { className: "ib del" })); }) : [h("p.empty", null, "下の一覧から曲を選ぶと、ここに並びます")]));
  const picks = () => { const k = q.value.trim().toLowerCase(); pickBox.replaceChildren(...st.songs.filter(x => !k || [x.title, x.composer, x.part, ...x.tags].join(" ").toLowerCase().includes(k)).sort((a, b) => ja.compare(a.title, b.title)).map(x => h("button.mi", { onclick: () => { list.push(x.id); order(); } }, "＋ " + x.title, x.part && h("small", null, x.part)))); }; order(); picks();
  const v = await ask({ title: isNew ? "曲順を作る" : "曲を並べる", cls: "wide", body: h("div", null, field("名前", name), field("メモ", note), h("p.label2", null, "並び"), box, h("p.label2", null, "曲を足す"), q, pickBox), actions: [{ label: "やめる", value: null }, { label: "決める", kind: "pri", value: () => ({ name: name.value.trim() || "無題の曲順", note: note.value.trim(), songs: list }) }], open: () => isNew && name.select() }); if (!v) return;
  try { const same = v.songs.join() === s.songs.join(); if (isNew) await idb.put("sets", { ...s, ...v }); else await patch("sets", s.id, { ...v, ...(!same && { last: { i: 0, p: 0, b: 0 } }) }); } catch (e) { say(e); } refresh();
}
function remind() { const show = needBackup({ last: ls.get("backup", 0), later: ls.get("later", 0), items: st.songs }); $("#remind").hidden = !show; if (show) $("#remindText").textContent = ls.get("backup", 0) ? `前の控えは ${when(ls.get("backup", 0))} です。そのあとに変えた楽譜があります。` : "楽譜はこの端末の中だけにあります。端末の故障や、ブラウザのデータの削除に備えて、控えを書き出してください。"; }
export async function load(files) { const made = await importFiles(files); await refresh(); if (made.length === 1) editSong(made[0]); else if (made.length) toast(`${made.length} 曲を足しました`); if (made.length && st.tab !== "songs") setTab("songs"); }
const setTab = t => { st.tab = t; st.q = $("#q").value = ""; ls.set("tab", t); draw(); };
async function room() { let e = {}, keep = false; try { e = await navigator.storage.estimate(); keep = await navigator.storage.persisted(); } catch { } ask({ title: "この端末の保存", cls: "confirm", body: h("dl.kv", null, h("dt", null, "楽譜"), h("dd", null, `${st.songs.length} 曲・曲順 ${st.sets.length} 件`), h("dt", null, "使っている量"), h("dd", null, e.usage ? `およそ ${bytes(e.usage)}（ほかのアプリの分を含む）` : "分かりません"), h("dt", null, "保護"), h("dd", null, keep ? "ブラウザが自動で消さないようになっています" : "空きが足りないと、ブラウザが消すことがあります。ホーム画面に追加すると、消されにくくなります"), h("dt", null, "前の控え"), h("dd", null, ls.get("backup", 0) ? when(ls.get("backup", 0)) : "まだありません")) }); }

for (const b of document.querySelectorAll("[data-tab]")) b.addEventListener("click", () => setTab(b.dataset.tab));
$("#q").addEventListener("input", e => { st.q = e.target.value; draw(); }); $("#sort").value = st.sort; $("#sort").addEventListener("change", e => { ls.set("sort", st.sort = e.target.value); draw(); });
$("#load").onclick = async () => { const f = await pick(); if (f.length) load(f); }; $("#newSet").onclick = () => st.songs.length ? editSet() : toast("先に楽譜を読み込んでください"); $("#remindGo").onclick = async () => { await exportPack({ kind: "all" }); draw(); }; $("#remindLater").onclick = () => { ls.set("later", Date.now() + 3 * 864e5); draw(); };
$("#backup").onclick = e => menu(e.currentTarget, [{ label: "全体の控えを書き出す", off: !st.songs.length, on: async () => { await exportPack({ kind: "all" }); draw(); } }, { label: "控えを読み込む", on: async () => { const f = await pick(); if (f.length) load(f); } }, null, { label: "この端末の保存", on: room }]);
listen(m => { if (m.t !== "ink" && !$("#home").hidden && !$("dialog[open]")) refresh(); });
