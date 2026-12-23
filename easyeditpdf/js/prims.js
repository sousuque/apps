// ものを図形の並び（path / text / img）に直す。画面（SVG）と書き出し（PDF）は、どちらもこれを読む
//   path: { k:"path", d:[["M",x,y],["L",x,y],["C",x1,y1,x2,y2,x,y],["Z"]], fill, stroke, sw, dash, op, mul }
//   text: { k:"text", s, x, y（ベースライン）, size, font, bold, color, op }
//   img : { k:"img", asset, x, y, w, h, op }
import { s } from "./util.js";
import { rotAt, viewMat, viewSize, inv, mapRect, ap } from "./geom.js";

/* ---------- 書体 ---------- */
export const FONTS = {
  gothic: { name: "ゴシック", css: "EE Gothic", files: ["BIZUDPGothic_400Regular.ttf", "BIZUDPGothic_700Bold.ttf"] },
  mincho: { name: "明朝", css: "EE Mincho", files: ["BIZUDPMincho_400Regular.ttf", "BIZUDPMincho_700Bold.ttf"] },
};
const loaded = new Set();
/** 使う書体を先に読む。読む前に測ると、折り返しがずれる */
export async function loadFonts(list) {
  await Promise.all([...new Set(list)].filter(k => !loaded.has(k)).map(async k => {
    const [f, b] = k.split("|"); await document.fonts.load(`${b === "1" ? 700 : 400} 20px "${FONTS[f].css}"`, "あA"); loaded.add(k); widths.clear();
  }));
}
export const fontKey = (f, b) => f + "|" + (b ? 1 : 0);
export const fontsOf = objs => objs.flatMap(o => o.type === "text" ? [fontKey(o.font, o.bold)] : o.type === "stamp" ? [fontKey("gothic", true)] : []);

const mctx = document.createElement("canvas").getContext("2d"), widths = new Map();
function charW(c, font, bold) {
  const k = font + bold + c; let w = widths.get(k);
  if (w == null) { mctx.font = `${bold ? 700 : 400} 1000px "${FONTS[font].css}"`; mctx.fontKerning = "none"; w = mctx.measureText(c).width / 1000; widths.set(k, w); }
  return w;
}
export const textW = (str, size, font, bold) => { let w = 0; for (const c of str) w += charW(c, font, !!bold); return w * size; };

/* ---------- 折り返し ---------- */
const NOSTART = /[、。，．,.・:;：；?!？！)\]}）］｝〕〉》」』】〙〗ゝゞ々ーァィゥェォッャュョヮヵヶぁぃぅぇぉっゃゅょゎ゛゜%％]/, NOEND = /[(\[{（［｛〔〈《「『【〘〖]/;
export function layoutText(o) {
  const W = t => textW(t, o.size, o.font, o.bold), lines = [];
  for (const para of o.text.split("\n")) {
    if (o.auto) { lines.push(para); continue; }
    const toks = para.match(/[A-Za-z0-9À-ɏ'’\-_@./:]+|\s+|[\s\S]/gu) || [""]; let cur = "", cw = 0;
    for (let i = 0; i < toks.length; i++) {
      let t = toks[i], tw = W(t);
      if (cur && cw + tw > o.w + .01 && !/^\s+$/.test(t)) {
        let carry = "";
        // 行頭に置けない字が来たら 1 字前から送る。行末に置けない字も次の行へ
        const cs = [...cur];
        while (cs.length > 1 && carry.length < 3 && (NOEND.test(cs.at(-1)) || NOSTART.test((carry || t)[0]))) carry = cs.pop() + carry;
        lines.push(cs.join("").replace(/\s+$/, "")); cur = carry; cw = W(carry);
      }
      if (tw > o.w) { for (const c of t) { const w = W(c); if (cur && cw + w > o.w) { lines.push(cur); cur = ""; cw = 0; } cur += c; cw += w; } }
      else { cur += t; cw += tw; }
    }
    lines.push(cur);
  }
  const ws = lines.map(W);
  return { lines, ws, w: Math.max(1, ...ws), h: lines.length * o.size * o.lh };
}
/** 文字に合わせて大きさを決め直す。向きを保つため、見た目の左上を動かさない */
export function fitText(o) {
  const L = layoutText(o), w = o.auto ? L.w : o.w, hh = L.h;
  if (Math.abs(w - o.w) < .01 && Math.abs(hh - o.h) < .01) return o;
  const m = rotAt(o.rot || 0, o.x + o.w / 2, o.y + o.h / 2);
  const ax = o.auto && o.align === "center" ? .5 : o.auto && o.align === "right" ? 1 : 0;
  const [px, py] = ap(m, o.x + o.w * ax, o.y), a = (o.rot || 0) * Math.PI / 180, dx = w * (.5 - ax), dy = hh / 2;
  const cx = px + Math.cos(a) * dx - Math.sin(a) * dy, cy = py + Math.sin(a) * dx + Math.cos(a) * dy;
  return { ...o, x: cx - w / 2, y: cy - hh / 2, w, h: hh };
}

/* ---------- 図形 ---------- */
const K = .5522847498;
const rectD = (x, y, w, h) => [["M", x, y], ["L", x + w, y], ["L", x + w, y + h], ["L", x, y + h], ["Z"]];
const ellD = (x, y, w, h) => { const rx = w / 2, ry = h / 2, cx = x + rx, cy = y + ry, a = rx * K, b = ry * K; return [["M", cx + rx, cy], ["C", cx + rx, cy + b, cx + a, cy + ry, cx, cy + ry], ["C", cx - a, cy + ry, cx - rx, cy + b, cx - rx, cy], ["C", cx - rx, cy - b, cx - a, cy - ry, cx, cy - ry], ["C", cx + a, cy - ry, cx + rx, cy - b, cx + rx, cy], ["Z"]]; };
/** 点の列を滑らかな線にする（中点を通る 2 次曲線を 3 次に直す） */
export function strokeD(p, f = (x, y) => [x, y]) {
  const n = p.length / 2, P = i => f(p[i * 2], p[i * 2 + 1]), d = [["M", ...P(0)]];
  if (n === 1) { const [x, y] = P(0); return [["M", x, y], ["L", x + .01, y]]; }
  if (n === 2) return [...d, ["L", ...P(1)]];
  let [px, py] = P(0);
  for (let i = 1; i < n - 1; i++) {
    const [cx, cy] = P(i), [nx, ny] = P(i + 1), ex = i === n - 2 ? nx : (cx + nx) / 2, ey = i === n - 2 ? ny : (cy + ny) / 2;
    d.push(["C", px + (cx - px) * 2 / 3, py + (cy - py) * 2 / 3, ex + (cx - ex) * 2 / 3, ey + (cy - ey) * 2 / 3, ex, ey]); px = ex; py = ey;
  }
  return d;
}
const dashOf = (o) => o.dash ? [o.width * 3 + 1, o.width * 2 + 1] : null;
/** 枠の中央に、入る大きさで 1 行 */
function fitLine(t, x, y, w, h, color, max = 1) {
  const u = textW(t, 1, "gothic", true) || 1, size = Math.min(h * max, w / u);
  return { k: "text", s: t, x: x + (w - u * size) / 2, y: y + h / 2 + size * .38, size, font: "gothic", bold: true, color };
}
/** 下線・取り消し線の位置。付けたときの見た目の向き（dir）で決める */
export function markLine(r, dir, kind) {
  const m = dir === 90 ? [0, 1, -1, 0, 0, 0] : dir === 180 ? [-1, 0, 0, -1, 0, 0] : dir === 270 ? [0, -1, 1, 0, 0, 0] : [1, 0, 0, 1, 0, 0];
  const v = mapRect(m, r), i = inv(m), vert = v.h > v.w * 3, mid = kind === "strike";
  const a = vert ? [mid ? v.x + v.w / 2 : v.x + v.w, v.y] : [v.x, mid ? v.y + v.h * .54 : v.y + v.h * .97];
  const b = vert ? [a[0], v.y + v.h] : [v.x + v.w, a[1]];
  return { a: ap(i, ...a), b: ap(i, ...b), t: Math.max(.7, Math.min(2.2, (vert ? v.w : v.h) * .07)) };
}
export const NOTE = 20;

/** もの 1 つを { m, items } にする。座標はページの座標 */
export function objGroup(o) {
  const m = o.rot ? rotAt(o.rot, o.x + o.w / 2, o.y + o.h / 2) : null, op = o.op ?? 1, items = [];
  switch (o.type) {
    case "mark":
      for (const r of o.rects) {
        if (o.kind === "highlight") items.push({ k: "path", d: rectD(r.x, r.y, r.w, r.h), fill: o.color, op, mul: true });
        else { const l = markLine(r, o.dir, o.kind); items.push({ k: "path", d: [["M", ...l.a], ["L", ...l.b]], stroke: o.color, sw: l.t, op }); }
      }
      break;
    case "ink": {
      const sx = o.w / o.bw, sy = o.h / o.bh, sw = o.sig ? o.width * Math.min(sx, sy) : o.width;
      for (const p of o.strokes) items.push({ k: "path", d: strokeD(p, (x, y) => [o.x + x * sx, o.y + y * sy]), stroke: o.color, sw, round: true, op });
      break;
    }
    case "note": {
      const { x, y } = o, n = NOTE;
      items.push({ k: "path", d: [["M", x + 1, y + 1], ["L", x + n - 1, y + 1], ["L", x + n - 1, y + n - 6], ["L", x + 9, y + n - 6], ["L", x + 5, y + n - 1], ["L", x + 5, y + n - 6], ["L", x + 1, y + n - 6], ["Z"]], fill: o.color, stroke: "#16181d", sw: 1 },
        { k: "path", d: [["M", x + 5, y + 5.5], ["L", x + 15, y + 5.5], ["M", x + 5, y + 9.5], ["L", x + 12, y + 9.5]], stroke: "#16181d", sw: 1 });
      break;
    }
    case "shape": {
      const i = o.stroke ? o.width / 2 : 0, a = [o.x + i, o.y + i, Math.max(.1, o.w - i * 2), Math.max(.1, o.h - i * 2)];
      items.push({ k: "path", d: o.kind === "ellipse" ? ellD(...a) : rectD(...a), fill: o.fill, stroke: o.stroke, sw: o.width, dash: dashOf(o), op });
      break;
    }
    case "line": {
      let { x1, y1, x2, y2 } = o; const L = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / L, uy = (y2 - y1) / L;
      if (o.arrow) {
        const a = Math.min(L, 5 + o.width * 3), b = a * .42;
        items.push({ k: "path", d: [["M", x2, y2], ["L", x2 - ux * a - uy * b, y2 - uy * a + ux * b], ["L", x2 - ux * a + uy * b, y2 - uy * a - ux * b], ["Z"]], fill: o.stroke, op });
        x2 -= ux * a * .8; y2 -= uy * a * .8;
      }
      items.unshift({ k: "path", d: [["M", x1, y1], ["L", x2, y2]], stroke: o.stroke, sw: o.width, dash: dashOf(o), op });
      break;
    }
    case "stamp": {
      const { x, y, w, h: H, color } = o, u = Math.min(w, H), sw = Math.max(1, u * .045);
      if (o.kind === "check") items.push({ k: "path", d: [["M", x + w * .12, y + H * .55], ["L", x + w * .4, y + H * .82], ["L", x + w * .9, y + H * .18]], stroke: color, sw: u * .1, round: true });
      else if (o.kind === "cross") items.push({ k: "path", d: [["M", x + w * .15, y + H * .15], ["L", x + w * .85, y + H * .85], ["M", x + w * .85, y + H * .15], ["L", x + w * .15, y + H * .85]], stroke: color, sw: u * .1, round: true });
      else if (o.kind === "circle") items.push({ k: "path", d: ellD(x + w * .08, y + H * .08, w * .84, H * .84), stroke: color, sw: u * .08 });
      else if (o.kind === "round") {
        items.push({ k: "path", d: ellD(x + sw / 2, y + sw / 2, w - sw, H - sw), stroke: color, sw });
        if (o.sub || o.sub2) {
          const a = y + H * .36, b = y + H * .64, dx = w * .035;
          items.push({ k: "path", d: [["M", x + dx, a], ["L", x + w - dx, a], ["M", x + dx, b], ["L", x + w - dx, b]], stroke: color, sw: sw * .7 });
          if (o.label) items.push(fitLine(o.label, x + w * .22, y + H * .11, w * .56, H * .22, color));
          if (o.sub) items.push(fitLine(o.sub, x + w * .1, a, w * .8, b - a, color, .72));
          if (o.sub2) items.push(fitLine(o.sub2, x + w * .22, y + H * .67, w * .56, H * .22, color));
        } else if (o.label) items.push(fitLine(o.label, x + w * .16, y + H * .2, w * .68, H * .6, color));
      } else {
        items.push({ k: "path", d: rectD(x + sw / 2, y + sw / 2, w - sw, H - sw), stroke: color, sw });
        const t = o.sub ? H * .62 : H;
        items.push(fitLine(o.label || " ", x + H * .28, y + (o.sub ? H * .06 : 0), w - H * .56, t, color, o.sub ? .74 : .56));
        if (o.sub) items.push(fitLine(o.sub, x + H * .28, y + H * .62, w - H * .56, H * .28, color, .9));
      }
      items.forEach(i => { i.op = op; });
      break;
    }
    case "text": {
      if (o.bg) items.push({ k: "path", d: rectD(o.x - 2, o.y - 1, o.w + 4, o.h + 2), fill: o.bg, op });
      const L = layoutText(o), lh = o.size * o.lh;
      L.lines.forEach((t, i) => { if (t) items.push({ k: "text", s: t, x: o.x + (o.align === "center" ? (o.w - L.ws[i]) / 2 : o.align === "right" ? o.w - L.ws[i] : 0), y: o.y + i * lh + (lh - o.size) / 2 + o.size * .88, size: o.size, font: o.font, bold: o.bold, color: o.color, op }); });
      break;
    }
    case "image": items.push({ k: "img", asset: o.asset, x: o.x, y: o.y, w: o.w, h: o.h, op }); break;
  }
  return { m, items };
}

/* ---------- 文書全体の飾り（見た目の座標） ---------- */
export const NUM_FMT = { n: (i, t) => `${i}`, nt: (i, t) => `${i} / ${t}`, dash: i => `- ${i} -`, ja: i => `${i} ページ` };
export function decoGroups(st, i) {
  const { num, hf, wm } = st.deco, back = [], front = [], { w, h: H } = viewSize(st.pages[i]);
  const line = (t, side, y, size, color, mx) => { const tw = textW(t, size, "gothic", false); return { k: "text", s: t, x: side === "l" ? mx : side === "r" ? w - mx - tw : (w - tw) / 2, y, size, font: "gothic", bold: false, color }; };
  if (wm.on && wm.text.trim()) {
    const tw = textW(wm.text, wm.size, "gothic", true), items = [], put = (cx, cy) => items.push({ m: rotAt(-wm.angle, cx, cy), items: [{ k: "text", s: wm.text, x: cx - tw / 2, y: cy + wm.size * .38, size: wm.size, font: "gothic", bold: true, color: wm.color, op: wm.op }] });
    if (wm.tile) { const gx = tw + wm.size * 2, gy = Math.max(wm.size * 3.2, tw * .7); let r = 0; for (let y = gy / 2; y < H + gy / 2; y += gy, r++) for (let x = r % 2 ? 0 : gx / 2; x < w + gx / 2; x += gx) put(x, y); } else put(w / 2, H / 2);
    (wm.back ? back : front).push(...items);
  }
  if (hf.on && !(hf.skipFirst && i === 0)) {
    const v = { page: i + 1, pages: st.pages.length, date: new Date().toLocaleDateString("ja-JP"), name: st.name }, items = [];
    for (const k of ["hl", "hc", "hr", "fl", "fc", "fr"]) {
      const t = (hf[k] || "").replace(/[{｛](page|pages|date|name)[}｝]/g, (_, n) => v[n]);
      if (t.trim()) items.push(line(t, k[1], k[0] === "h" ? hf.margin + hf.size * .3 : H - hf.margin + hf.size * .3, hf.size, hf.color, hf.margin));
    }
    if (items.length) front.push({ m: null, items });
  }
  if (num.on && i + 1 >= num.from) {
    const n = i + 1 - num.from + num.start, t = NUM_FMT[num.fmt](n, st.pages.length - num.from + num.start);
    front.push({ m: null, items: [line(t, num.pos[1], num.pos[0] === "t" ? num.margin + num.size * .3 : H - num.margin + num.size * .3, num.size, num.color, num.margin)] });
  }
  return { back, front };
}
export const decoFonts = st => { const { num, hf, wm } = st.deco; return [...(num.on || hf.on ? [fontKey("gothic", false)] : []), ...(wm.on ? [fontKey("gothic", true)] : [])]; };

/* ---------- SVG に描く ---------- */
const f3 = v => Math.round(v * 1000) / 1000;
export const pathStr = d => d.map(c => c[0] + c.slice(1).map(f3).join(" ")).join("");
const mstr = m => `matrix(${m.map(v => Math.round(v * 1e5) / 1e5).join(" ")})`;
export function svgGroup(g, assetUrl) {
  const e = s("g", g.m ? { transform: mstr(g.m) } : {});
  for (const i of g.items) {
    if (i.k === "path") e.append(s("path", { d: pathStr(i.d), fill: i.fill || "none", stroke: i.stroke || null, "stroke-width": i.stroke ? i.sw : null, "stroke-dasharray": i.dash?.join(" "), "stroke-linecap": i.round ? "round" : null, "stroke-linejoin": i.round ? "round" : null, opacity: i.op ?? 1 }));
    else if (i.k === "text") { const t = s("text", { x: f3(i.x), y: f3(i.y), "font-size": f3(i.size), "font-family": `"${FONTS[i.font].css}"`, "font-weight": i.bold ? 700 : 400, fill: i.color, opacity: i.op ?? 1, class: "pt" }); t.textContent = i.s; e.append(t); }
    else e.append(s("image", { href: assetUrl(i.asset), x: i.x, y: i.y, width: i.w, height: i.h, preserveAspectRatio: "none", opacity: i.op ?? 1 }));
  }
  return e;
}
/** ページ 1 枚ぶんの重ね書き。hl は紙に掛け合わせる層、ov はその上の層 */
export function overlay(st, i, hl, ov, assetUrl, skip) {
  const p = st.pages[i], v = viewSize(p), vb = `0 0 ${f3(v.w)} ${f3(v.h)}`, m = mstr(viewMat(p)), d = decoGroups(st, i);
  hl.setAttribute("viewBox", vb); ov.setAttribute("viewBox", vb);
  const gh = s("g", { transform: m }), go = s("g", { transform: m, class: "objs" });
  const bk = d.back.map(g => svgGroup(g, assetUrl)), fr = s("g", { class: "deco" }, ...d.front.map(g => svgGroup(g, assetUrl)));
  for (const o of p.objs) {
    if (o.id === skip) continue;
    const g = svgGroup(objGroup(o), assetUrl);
    if (o.type === "mark" && o.kind === "highlight") {
      gh.append(g); // 掛け合わせる層は押せないので、押すための透明な面を上に置く
      const hit = s("g", { "data-id": o.id, class: "ob" }, ...o.rects.map(r => s("rect", { x: r.x, y: r.y, width: r.w, height: r.h, fill: "transparent" }))); go.prepend(hit);
    } else {
      const w = s("g", { "data-id": o.id, class: "ob" }, g);
      if (o.type === "mark") o.rects.forEach(r => w.append(s("rect", { x: r.x, y: r.y, width: r.w, height: r.h, fill: "transparent" })));
      if (o.type === "line") w.append(s("path", { d: `M${o.x1} ${o.y1}L${o.x2} ${o.y2}`, stroke: "transparent", "stroke-width": Math.max(10, o.width), fill: "none" }));
      if (o.type === "ink") g.querySelectorAll("path").forEach(q => { const c = q.cloneNode(); c.setAttribute("stroke", "transparent"); c.setAttribute("stroke-width", Math.max(10, o.width)); g.append(c); });
      if (["text", "stamp", "image"].includes(o.type)) w.prepend(s("rect", { x: o.x, y: o.y, width: o.w, height: o.h, fill: "transparent", transform: o.rot ? mstr(rotAt(o.rot, o.x + o.w / 2, o.y + o.h / 2)) : null }));
      go.append(w);
    }
  }
  hl.replaceChildren(gh, ...bk); ov.replaceChildren(go, fr);
}
