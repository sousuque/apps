// index.html の <script id="core"> を取り出して、Node で使えるようにする
import fs from "node:fs";
export { makeSf2, makeFont } from "./sf2.mjs";
const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
export const part = id => html.split(`<script id="${id}">`)[1].split("</script>")[0];
export const Core = new Function(part("core") + ";return Core")();
export const note = (t, p = 60, d = 120, v = 100) => ({ id: Core.uid(), t, p, d, v });
export const clip = (o = {}) => ({ id: Core.uid(), kind: "notes", name: "", start: 0, len: 1920, off: 0, loop: 0, swing: 0, notes: [], ...o });
export const audio = (o = {}) => ({ id: Core.uid(), kind: "audio", name: "", start: 0, asset: "a", off: 0, dur: 4, gain: 0, fi: 0, fo: 0, ...o });
