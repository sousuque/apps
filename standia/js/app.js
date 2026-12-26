// 始まりと、画面どうしのつなぎ（戻る操作・オフライン・落としたファイル）
import { $, toast, menu, ask } from "./ui.js";
import { S, openScore, closeScore, askLeave, hooks, editor, turner } from "./view.js";
import { shelf, refresh, load } from "./shelf.js";
import { applyTheme, theme, THEMES, prefs, setPref } from "./prefs.js";
import { tell, listen } from "./store.js";

applyTheme(); matchMedia("(prefers-color-scheme:dark)").addEventListener("change", () => applyTheme());
$("#theme").onclick = e => menu(e.currentTarget, THEMES.map(([k, n]) => ({ label: n, checked: theme() === k, on: () => applyTheme(k) })));
$("#guide").onclick = () => ask({ title: "使い方", cls: "wide", body: $("#help").content.cloneNode(true) });

/* ---------- 戻る操作。譜面と本番モードを 1 段ずつ履歴に積み、Android の「戻る」で順に戻る ---------- */
const v = () => history.state?.v, go = k => history.pushState({ v: k }, "");
shelf.open = async (what, o) => { if (S.open) return; if (await openScore(what, o) && v() !== "score") go("score"); };
hooks.back = () => v() === "score" ? history.back() : leave(); hooks.enterLive = () => go("live"); hooks.leaveLive = () => { if (v() === "live") history.back(); };
function leave() { closeScore(); refresh(); }
addEventListener("popstate", () => {
  if (!S.open) return; if (S.live) { if (v() !== "live") { go("live"); askLeave(); } return; } if (v() === "live") return void history.back(); if (v() === "score") return;
  if (S.edit) { go("score"); editor.stop(); return; } for (const d of document.querySelectorAll("dialog[open]")) d.close(); leave();
});
$("#ePrev").onclick = () => turner.request("prev", "button"); $("#eNext").onclick = () => turner.request("next", "button"); $("#eDone").onclick = () => editor.stop(); $("#eUndo").onclick = () => editor.undo(); $("#eRedo").onclick = () => editor.redo(); $("#eFinger").onclick = () => { setPref({ finger: !prefs.finger }); editor.bar(); toast(prefs.finger ? "指でも書けます" : "指では書きません。ペンとマウスで書きます"); };

/* ---------- 落としたファイル ---------- */
const over = $("#dropov"); let deep = 0; const has = e => e.dataTransfer?.types.includes("Files") && !S.open;
addEventListener("dragenter", e => { if (has(e)) { e.preventDefault(); deep++; over.hidden = false; } }); addEventListener("dragleave", () => { if (deep && !--deep) over.hidden = true; }); addEventListener("dragover", e => e.preventDefault()); addEventListener("drop", e => { e.preventDefault(); deep = 0; over.hidden = true; if (has(e) && e.dataTransfer.files.length && !$("dialog[open]")) load([...e.dataTransfer.files]); });

/* ---------- ホーム画面に追加 ---------- */
let inst = null; addEventListener("beforeinstallprompt", e => { e.preventDefault(); inst = e; $("#install").hidden = false; }); addEventListener("appinstalled", () => { inst = null; $("#install").hidden = true; }); $("#install").onclick = async () => { const p = inst; inst = null; $("#install").hidden = true; await p?.prompt(); };

/* ---------- 通信のない所でも開く。新しい版には、本棚を開いた直後で、ほかに開いている画面がないときだけ替える ---------- */
async function offline() {
  const sw = navigator.serviceWorker; let going = false, others = 0, used = false; if (!sw || location.protocol !== "https:" && !/[?&]sw\b/.test(location.search)) return; // 手元で直すときは、古いファイルが残らないように使わない
  listen(m => { if (m.t === "who") tell({ t: "me" }); else if (m.t === "me") others++; }); addEventListener("pointerdown", () => { used = true; }, { once: true, capture: true }); addEventListener("keydown", () => { used = true; }, { once: true, capture: true }); sw.addEventListener("controllerchange", () => { if (going && !S.open) location.reload(); });
  try { const first = !sw.controller, reg = await sw.register("sw.js", { updateViaCache: "none" }); sw.ready.then(() => { if (first) toast("通信がなくても使えるようになりました"); }); if (!reg.waiting || !sw.controller || S.open) return; tell({ t: "who" }); await new Promise(r => setTimeout(r, 400)); if (reg.waiting && !others && !used && !S.open) { going = true; reg.waiting.postMessage("go"); } } catch (e) { console.warn(e); }
}

/* ---------- 始まり。閉じずに読み込み直されたとき（端末が裏で止めたときなど）は、開いていた譜面に戻る ---------- */
await refresh(); { let what = null, live = false; try { what = JSON.parse(sessionStorage.getItem("standia.open")); live = !!sessionStorage.getItem("standia.live"); } catch { } if (what && await openScore(what, { live })) { if (!v()) go("score"); if (live && v() !== "live") go("live"); } else if (v()) history.replaceState(null, ""); }
offline(); globalThis.__standia = { S, prefs, editor };
