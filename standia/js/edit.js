// 書き込み：ペン、マーカー、消しゴム、文字、記号、移動の印、層。元の楽譜は変えず、ページごとに別に保存する
import { $, h, icon, ib, chip, toast, ask, confirm, menu, field, why } from "./ui.js";
import { uid, point, hit, JUMPS, bounds } from "./model.js";
import { saveInk, patch } from "./store.js";
import { drawItem, PENS, MARKS, visible } from "./ink.js";
import { SYMBOLS, symbolPath, HAIR } from "./symbols.js";
import { prefs, setPref, PEN_W, MK_W, TX_Z, SY_Z } from "./prefs.js";
import { S, reflow, repaint, paintInk, at, songAt, itemsAt, here, setChrome, closePanel, fillPanel, turner } from "./view.js";

const TOOLS = [["pen", "ペン", "pencil"], ["mk", "マーカー", "marker"], ["er", "消しゴム", "eraser"], ["sy", "記号", "sign"], ["tx", "文字", "text"], ["jp", "移動の印", "go"]];
export class Editor {
  constructor() { this.g = null; this.un = []; this.re = []; this.dirty = new Map(); this.wait = null; this.saving = false; }
  start() { closePanel(); S.edit = true; this.un = []; this.re = []; this.wait = null; document.querySelector("#score").classList.add("edit"); $("#ebar").hidden = false; setChrome(false); this.bar(); reflow(); this.state(); }
  stop() { this.abort(); this.wait = null; S.edit = false; document.querySelector("#score").classList.remove("edit"); $("#ebar").hidden = true; closePanel(); setChrome(true); reflow(); }
  busy() { return !!this.g; }

  /* ---------- 保存と取り消し ---------- */
  put(song, page, items, undo = true) {
    const m = S.ink.get(song); if (undo) { this.un.push({ song, page, a: m.get(page) || [], b: items }); if (this.un.length > 200) this.un.shift(); this.re = []; } m.set(page, items); repaint(song, page); this.dirty.set(song + ":" + page, { song, page }); this.flush(); this.state();
  }
  async flush() {
    if (this.saving) return; this.saving = true; this.state();
    try { while (this.dirty.size) { const [k, d] = this.dirty.entries().next().value, items = S.ink.get(d.song)?.get(d.page) || d.items || []; this.dirty.delete(k); d.items = items; try { const t = await saveInk(d.song, d.page, items); for (const s of S.songs) if (s.id === d.song) s.at = t; this.bad = false; } catch (e) { if (!this.dirty.has(k)) this.dirty.set(k, d); if (!this.bad) toast("書き込みを保存できません：" + why(e), true); this.bad = true; setTimeout(() => this.flush(), 3000); break; } } } finally { this.saving = false; this.state(); }
  }
  state() { if (!S.edit) return; const e = $("#eState"); e.textContent = this.bad ? "保存できていません" : this.dirty.size || this.saving ? "保存中" : "保存済み"; e.classList.toggle("err", !!this.bad); $("#eUndo").disabled = !this.un.length; $("#eRedo").disabled = !this.re.length; }
  step(from, to, key) { const u = from.pop(); if (!u) return; this.abort(); to.push(u); const i = S.flat.findIndex(f => S.songs[f.s].id === u.song && f.p === u.page); if (!S.slots.some(s => songAt(s.i).id === u.song && S.flat[s.i].p === u.page)) reflow({ i, b: 0 }); this.put(u.song, u.page, u[key], false); }
  undo() { this.step(this.un, this.re, "a"); } redo() { this.step(this.re, this.un, "b"); }

  /* ---------- 道具の欄 ---------- */
  bar() {
    if (!S.edit) return; const t = prefs.tool, pick = k => () => { this.wait = null; setPref({ tool: k }); this.bar(); }, sw = (list, cur, set) => list.map(c => h("button.pal", { "aria-pressed": String(c === cur), "aria-label": "色 " + c, style: { "--c": c }, onclick: () => { set(c); this.bar(); } })), size = (cur, set, names = ["細い", "ふつう", "太い"]) => names.map((n, i) => h("button.wd", { "aria-pressed": String(i === cur), "aria-label": n, title: n, onclick: () => { set(i); this.bar(); } }, h("i", { style: { width: 5 + i * 5 + "px", height: 5 + i * 5 + "px" } })));
    const ch = (k, o) => setPref({ [k]: { ...prefs[k], ...o } }), opt = $("#eOpt"), sm = ["小さい", "ふつう", "大きい"];
    $("#eTools").replaceChildren(...TOOLS.map(([k, n, i]) => h("button.tool", { "aria-pressed": String(t === k), "aria-label": n, title: n, onclick: pick(k) }, icon(i)))); for (const [k, n] of [["#eFinger", prefs.finger]]) $(k).setAttribute("aria-pressed", String(n));
    if (this.wait) opt.replaceChildren(h("span.say", null, `「${JUMPS[this.wait.kind].name}」の移動先を押してください。ページをめくっても選べます`), h("button.btn.sm", { onclick: () => { this.wait = null; this.bar(); } }, "やめる"));
    else if (t === "pen") opt.replaceChildren(...sw(PENS, prefs.pen.c, c => ch("pen", { c })), h("i.vsep"), ...size(prefs.pen.w, w => ch("pen", { w }))); else if (t === "mk") opt.replaceChildren(...sw(MARKS, prefs.mk.c, c => ch("mk", { c })), h("i.vsep"), ...size(prefs.mk.w, w => ch("mk", { w })));
    else if (t === "tx") opt.replaceChildren(...sw(PENS, prefs.tx.c, c => ch("tx", { c })), h("i.vsep"), ...size(prefs.tx.z, z => ch("tx", { z }), sm), h("span.say", null, "書く所を押す。書いた文字を押すと直せます"));
    else if (t === "sy") { const x = opt.scrollLeft; opt.replaceChildren(...Object.entries(SYMBOLS).map(([k, s]) => h("button.sym", { "aria-pressed": String(k === prefs.sym.k), "aria-label": s.name, title: s.name, onclick: e => { ch("sym", { k }); for (const b of e.currentTarget.parentNode.querySelectorAll(".sym")) b.setAttribute("aria-pressed", String(b === e.currentTarget)); } }, symIcon(k))), h("i.vsep"), ...sw(PENS, prefs.sym.c, c => ch("sym", { c })), h("i.vsep"), ...size(prefs.sym.z, z => ch("sym", { z }), sm)); opt.scrollLeft = x; }
    else if (t === "jp") opt.replaceChildren(h("span.say", null, "飛ぶ印を置く所を押してください。置いた印を押すと消せます")); else opt.replaceChildren(h("span.say", null, "なぞった書き込みを、線ごとに消します（今の層だけ）"));
    this.layerName();
  }
  /** 今書く層。曲ごとに持つので、なければその曲の最初の層 */
  layer(song) { return song.layers.find(l => l.id === prefs.layer) || song.layers[0]; }
  layerName() { const s = songAt(here().i); $("#eLayer").textContent = "層：" + this.layer(s).name; }
  async saveSong(song, change) { for (const s of S.songs) if (s.id === song.id) Object.assign(s, change); try { const r = await patch("songs", song.id, change); if (r) for (const s of S.songs) if (s.id === song.id) s.at = r.at; } catch (e) { toast("保存できません：" + why(e), true); } }
  layerRows() {
    const s = songAt(here().i), cur = this.layer(s), save = async L => { await this.saveSong(s, { layers: L }); S.edit ? repaint(s.id) : reflow(); this.bar(); fillPanel(); }, count = id => [...S.ink.get(s.id).values()].reduce((n, a) => n + a.filter(i => i.l === id).length, 0), name = async (t, v) => { const i = h("input.in", { value: v, maxLength: 40 }); return ask({ title: t, cls: "confirm", body: field("名前", i), actions: [{ label: "やめる", value: null }, { label: "決める", kind: "pri", value: () => i.value.trim() || null }], open: () => i.select() }); };
    return [...s.layers.map(l => h("div.lay", null, chip(l.on ? "表示" : "隠す", l.on, () => save(s.layers.map(x => x.id === l.id ? { ...x, on: !x.on } : x)), { "aria-label": `${l.name}の表示` }), h("span.nm", null, l.name, h("small", null, ` ${count(l.id)}`)), S.edit && chip("ここに書く", l.id === cur.id, () => { setPref({ layer: l.id }); if (!l.on) save(s.layers.map(x => x.id === l.id ? { ...x, on: true } : x)); this.bar(); fillPanel(); }),
      S.edit && ib("more", `${l.name}の操作`, e => menu(e.currentTarget, [{ label: "名前を変える", on: async () => { const v = await name("層の名前", l.name); if (v) save(s.layers.map(x => x.id === l.id ? { ...x, name: v } : x)); } }, { label: "この層を消す", off: s.layers.length < 2, on: async () => { const n = count(l.id); if (n && !await confirm("層を消す", `「${l.name}」の書き込み ${n} 個も消えます。取り消せません。`, "消す")) return; for (const [p, items] of S.ink.get(s.id)) if (items.some(i => i.l === l.id)) this.put(s.id, p, items.filter(i => i.l !== l.id), false); this.un = []; this.re = []; save(s.layers.filter(x => x.id !== l.id)); } }])))),
    S.edit ? h("button.btn.sm", { onclick: async () => { const v = await name("層を足す", ""); if (v) { const id = uid(); setPref({ layer: id }); save([...s.layers, { id, name: v, on: true }]); } } }, "層を足す") : h("p.hint", null, "書き込みを、層ごとに見せたり隠したりします。")];
  }

  /* ---------- 書く ---------- */
  overlay(o) { const c = o.ink.cloneNode(); c.width = o.ink.width; c.height = o.ink.height; c.className = "ink"; o.el.insertBefore(c, o.ink.nextSibling); return c; }
  paint(g) { const { o, c } = g, x = c.getContext("2d"), k = o.k; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.setTransform(k, 0, 0, k, -o.s.src[0] * o.full * k, -o.s.src[1] * o.fh * k); drawItem(x, g.it, o.full, o.fh, prefs.paper === "dark"); }
  soon(g) { g.raf ||= requestAnimationFrame(() => { g.raf = 0; if (this.g === g) this.paint(g); }); }
  down(x, y, e) {
    const a = at(x, y); if (!a) return; const { o, u, v } = a, i = o.s.i, song = songAt(i), l = this.layer(song), base = { id: uid(), l: l.id }, asp = o.fh / o.full, tool = e.buttons & 32 ? "er" : prefs.tool;
    if (!l.on && tool !== "jp") { this.saveSong(song, { layers: song.layers.map(q => q.id === l.id ? { ...q, on: true } : q) }).then(() => repaint(song.id)); toast(`「${l.name}」の層を表示しました`); } const g = this.g = { tool, o, i, song, page: S.flat[i].p, asp, sx: x, sy: y };
    if (tool === "pen" || tool === "mk") { g.it = { ...base, t: tool, c: prefs[tool].c, w: (tool === "pen" ? PEN_W : MK_W)[prefs[tool].w], p: point(u, v) }; g.c = this.overlay(o); this.paint(g); }
    else if (tool === "er") { g.items = itemsAt(i); g.from = g.items; this.erase(g, u, v); }
    else if (tool === "tx" || tool === "sy") { // すでにあるものを押したら、動かす
      const old = [...itemsAt(i)].reverse().find(q => q.t === tool && q.l === l.id && hit(q, u, v, 12 / o.full / S.z, asp)); if (old) { g.old = old; g.it = { ...old }; g.du = u - old.x; g.dv = v - old.y; } else if (tool === "sy") { g.it = { ...base, t: "sy", k: prefs.sym.k, c: prefs.sym.c, z: SY_Z[prefs.sym.z], x: point(u, v)[0], y: point(u, v)[1] }; if (SYMBOLS[g.it.k].hair) { g.it.n = .02; g.hair = u; } g.c = this.overlay(o); this.paint(g); }
    }
  }
  move(pts, e) {
    const g = this.g; if (!g) return; const [x, y] = pts.at(-1); if (Math.hypot(x - g.sx, y - g.sy) > 6) g.moved = true;
    if (g.tool === "pen" || g.tool === "mk") { const p = g.it.p, min = 1.1 / g.o.full / S.z; for (const [px, py] of pts) { const a = at(px, py, g.o), q = point(a.u, a.v), n = p.length; if (Math.hypot(q[0] - p[n - 2], (q[1] - p[n - 1]) * g.asp) >= min && n < 40000) p.push(...q); } this.soon(g); }
    else if (g.tool === "er") { let last = g.last || [g.sx, g.sy]; for (const q of pts) { const n = Math.ceil(Math.hypot(q[0] - last[0], q[1] - last[1]) / 6); for (let i = 1; i <= n; i++) { const a = at(last[0] + (q[0] - last[0]) * i / n, last[1] + (q[1] - last[1]) * i / n, g.o); this.erase(g, a.u, a.v); } last = q; } g.last = last; }
    else if (g.it && (g.moved || g.hair != null)) { const a = at(x, y, g.o); if (g.hair != null) { g.it.n = Math.min(1, Math.max(.02, Math.abs(a.u - g.hair))); g.it.x = point((a.u + g.hair) / 2, 0)[0]; } else { [g.it.x, g.it.y] = point(a.u - (g.du || 0), a.v - (g.dv || 0)); if (!g.c) { S.ink.get(g.song.id).set(g.page, itemsAt(g.i).filter(q => q.id !== g.old.id)); repaint(g.song.id, g.page); g.c = this.overlay(g.o); } } this.soon(g); }
  }
  erase(g, u, v) {
    const r = 9 / g.o.full / S.z, l = this.layer(g.song).id, on = visible(g.items, g.song.layers), gone = on.filter(q => hit(q, u, v, r, g.asp)); const mine = gone.filter(q => q.l === l); if (!mine.length) { if (gone.length) g.other = gone[0].l; return; }
    g.items = g.items.filter(q => !mine.includes(q)); S.ink.get(g.song.id).set(g.page, g.items); repaint(g.song.id, g.page);
  }
  async up(x, y) {
    const g = this.g; if (!g) return; this.g = null; cancelAnimationFrame(g.raf); g.c?.remove(); const all = itemsAt(g.i), id = g.song.id, a = at(x, y, g.o);
    if (g.tool === "pen" || g.tool === "mk") return this.put(id, g.page, [...all, g.it]);
    if (g.tool === "er") { if (g.items !== g.from) { S.ink.get(id).set(g.page, g.from); this.put(id, g.page, g.items); } else if (g.other) toast(`「${g.song.layers.find(l => l.id === g.other)?.name}」の層の書き込みです。層を切り替えると消せます`); return; }
    if (g.tool === "jp") return this.placeJump(g, a); if (g.c && g.old) { const rest = all; S.ink.get(id).set(g.page, [...rest, g.old]); return this.put(id, g.page, [...rest, g.it]); }
    if (g.tool === "sy" && !g.old) { if (g.hair != null && g.it.n < .04) { g.it.n = HAIR; g.it.x = point(g.hair, 0)[0]; } return this.put(id, g.page, [...all, g.it]); } if (g.tool === "sy") return toast("動かすときは、押したままなぞります。消すときは消しゴムで");
    if (g.tool === "tx" && !g.moved) this.text(g, a);
  }
  /** 書きかけをやめる（ペンが来た、2 本目の指が触れた、画面の向きが変わった） */
  abort() { const g = this.g; if (!g) return; this.g = null; cancelAnimationFrame(g.raf); g.c?.remove(); if (g.tool === "er" && g.items !== g.from) { S.ink.get(g.song.id).set(g.page, g.from); repaint(g.song.id, g.page); } else if (g.old && g.c) { S.ink.get(g.song.id).set(g.page, [...itemsAt(g.i), g.old]); repaint(g.song.id, g.page); } }
  async text(g, a) {
    const old = g.old, ta = h("textarea.in", { value: old?.s || "", rows: 3, maxLength: 2000 }), v = await ask({ title: old ? "文字を直す" : "文字を書く", cls: "confirm", body: field("文字", ta), actions: [old && { label: "消す", value: "\0", kind: "del" }, { label: "やめる", value: null }, { label: "決める", kind: "pri", value: () => ta.value.trimEnd() || (old ? "\0" : null) }].filter(Boolean), open: () => ta.focus() });
    if (v == null) return; const all = S.ink.get(g.song.id)?.get(g.page) || []; if (v === "\0") return this.put(g.song.id, g.page, all.filter(q => q.id !== old.id)); if (old) return this.put(g.song.id, g.page, all.map(q => q.id === old.id ? { ...q, s: v, c: prefs.tx.c, z: TX_Z[prefs.tx.z] } : q));
    const z = TX_Z[prefs.tx.z], it = { id: uid(), l: this.layer(g.song).id, t: "tx", s: v, c: prefs.tx.c, z, x: 0, y: 0 }; [it.x, it.y] = point(a.u, a.v - z * .7 / g.asp); const [x0, y0, x1, y1] = bounds(it, g.asp); [it.x, it.y] = point(it.x - Math.max(0, Math.min(x0, x1 - 1)), it.y - Math.max(0, Math.min(y0, y1 - 1))); this.put(g.song.id, g.page, [...all, it]); // 紙からはみ出さないようにする
  }

  /* ---------- 移動の印 ---------- */
  async placeJump(g, a) {
    const [x, y] = point(a.u, a.v), spot = { p: g.page, x, y }, w = this.wait;
    if (w) { if (w.song !== g.song.id) return toast("同じ曲の中から選んでください", true); this.wait = null; await this.addJump(g.song, w.kind, w.from, spot); return this.bar(); }
    const k = await ask({ title: "移動の印", cls: "confirm", body: h("div.jk", null, h("p", null, "ここに置く印を選んでください。演奏中に押すと、移動先へ飛びます。")), actions: [...Object.entries(JUMPS).map(([k, j]) => ({ label: j.name, value: k })), { label: "やめる", value: null }] }); if (!k) return;
    if (k === "dc") return this.addJump(g.song, k, spot, { p: 0, x: .06, y: .04 }); this.wait = { kind: k, song: g.song.id, from: spot }; this.bar();
  }
  async addJump(song, kind, from, to) { await this.saveSong(song, { jumps: [...song.jumps, { id: uid(), kind, from, to }] }); reflow(); toast(`「${JUMPS[kind].name}」の印を付けました`); }
  async jumpMenu(song, j) { const k = await ask({ title: `「${JUMPS[j.kind].name}」の印`, cls: "confirm", body: h("p", null, `${j.to.p + 1} ページの「${JUMPS[j.kind].to}」へ飛びます。`), actions: [{ label: "印を消す", value: "del", kind: "del" }, { label: "移動先を選び直す", value: "to" }, { label: "閉じる", value: null, kind: "pri" }] }); if (k === "del") { await this.saveSong(song, { jumps: song.jumps.filter(q => q.id !== j.id) }); reflow(); } else if (k === "to") { await this.saveSong(song, { jumps: song.jumps.filter(q => q.id !== j.id) }); setPref({ tool: "jp" }); this.wait = { kind: j.kind, song: song.id, from: j.from }; reflow(); this.bar(); } }
}
function symIcon(k) {
  const NS = "http://www.w3.org/2000/svg", s = SYMBOLS[k], w = s.hair ? 4 : Math.max(s.w, 2.4), hh = Math.max(s.h, 2.4), r = Math.max(w, hh) / 2 + .2, g = symbolPath({ k, z: 1, n: 4 }, 1), v = document.createElementNS(NS, "svg"), d = c => c.map(([a, ...n]) => a + n.map(q => q.toFixed(2)).join(" ")).join(""); v.setAttribute("viewBox", `${-r} ${-r} ${r * 2} ${r * 2}`); v.setAttribute("aria-hidden", "true");
  for (const [q, fill] of [[g.fill, 1], [g.line, 0]]) if (q) { const p = document.createElementNS(NS, "path"); p.setAttribute("d", d(q)); p.setAttribute("fill", fill ? "currentColor" : "none"); if (!fill) { p.setAttribute("stroke", "currentColor"); p.setAttribute("stroke-width", g.lw); p.setAttribute("stroke-linecap", "round"); } v.append(p); } return v;
}
