// この端末だけの設定。控えには入れない（端末ごとに画面の大きさが違うため）
import { ls } from "./store.js";
const BASE = { portrait: "auto", landscape: "auto", half: false, trim: true, paper: "white", gap: 400, finger: true, penSeen: false, tool: "pen", pen: { c: "#d3271d", w: 1 }, mk: { c: "#ffd83a", w: 1 }, sym: { k: "breath", z: 1, c: "#d3271d" }, tx: { z: 1, c: "#d3271d" }, layer: "practice" };
export const prefs = { ...BASE, ...ls.get("prefs", {}) };
export const setPref = o => { Object.assign(prefs, o); ls.set("prefs", prefs); };
export const PEN_W = [.0018, .0032, .006], MK_W = [.013, .02, .032], TX_Z = [.018, .025, .038], SY_Z = [.0085, .0115, .017];
/* 配色。一覧ページに合わせて、はじめは暗い配色 */
export const THEMES = [["dark", "暗い"], ["light", "明るい"], ["auto", "端末に合わせる"]];
export const theme = () => ls.get("theme", "dark");
export function applyTheme(t = theme()) { ls.set("theme", t); if (t === "auto") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t; const dark = t === "dark" || t === "auto" && matchMedia("(prefers-color-scheme:dark)").matches; document.querySelector("meta[name=theme-color]").content = dark ? "#141619" : "#ecedef"; }
