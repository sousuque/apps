"use strict";
/* 描画。下の canvas（scene）に作品、上（over）に選択の枠や線 */
const render = (() => {
  const S = $("#scene"), O = $("#over"), sc = S.getContext("2d"), oc = O.getContext("2d");
  let W = 1, H = 1, D = 1, ds = true, dov = true, raf = 0, css = {}, target = null, mini = null, miniDirty = true, miniT = 0, settle = 0, movedAt = 0;
  /* 操作の途中で上に重ねるもの。input.js が書き込む */
  const ov = { guides: [], box: null, tag: null, target: null, busy: false, hideId: null, erase: null, cap: 0 };

  const ask = () => { if (!raf) raf = requestAnimationFrame(tickFrame); };
  const scene = () => { ds = dov = true; ask(); }, over = () => { dov = true; ask(); };
  function resize() {
    const r = $("#work").getBoundingClientRect(); if (!r.width) return; D = Math.min(3, devicePixelRatio || 1); W = r.width; H = r.height;
    for (const c of [S, O]) { c.width = Math.round(W * D); c.height = Math.round(H * D); } scene();
  }
  function theme() { const g = getComputedStyle(document.documentElement); for (const k of ["bg", "ink", "mute", "line", "acc", "ph", "warn"]) css[k] = g.getPropertyValue("--" + k).trim(); css.font = g.getPropertyValue("--font"); miniDirty = true; over(); }
  const color = k => css[k];

  /* ---------- 要素を描く。画面・書き出し・ミニマップで共通 ----------
     o.k: キャンバス 1px が何画素になるか、o.img(e, 画素): 描く画像、o.edge: フレームの枠を描く */
  function path(c, pts) { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); }
  function penPath(c, e) {
    const p = penPts(e); c.beginPath(); c.moveTo(p[0].x, p[0].y);
    if (p.length < 3) { const q = p[1] || p[0]; c.lineTo(q.x + (p[1] ? 0 : .01), q.y); return; }
    for (let i = 1; i < p.length - 1; i++) { const e2 = i === p.length - 2; c.quadraticCurveTo(p[i].x, p[i].y, e2 ? p[i + 1].x : (p[i].x + p[i + 1].x) / 2, e2 ? p[i + 1].y : (p[i].y + p[i + 1].y) / 2); }
  }
  function textAt(c, e, x, y, w, k) {
    const l = layout(e); c.fillStyle = e.color;
    if (e.fs * k < 3) { c.globalAlpha *= .4; l.lines.forEach((s, i) => { const lw = Math.min(w, s.length * e.fs * .8); if (s) c.fillRect(x + (e.align === "center" ? (w - lw) / 2 : e.align === "right" ? w - lw : 0), y + l.lh * (i + .3), lw, l.lh * .4); }); return; }
    c.font = fontOf(e); if ("letterSpacing" in c) c.letterSpacing = "0px"; c.textBaseline = "alphabetic"; c.textAlign = e.align; const tx = x + (e.align === "center" ? w / 2 : e.align === "right" ? w : 0);
    l.lines.forEach((s, i) => s && c.fillText(s, tx, y + l.lh * i + l.base));
  }
  function drawEl(c, e, o) {
    c.save(); c.globalAlpha = e.op;
    if (e.type === "arrow") {
      const { pts, heads } = arrowDraw(e); c.strokeStyle = c.fillStyle = e.stroke; c.lineWidth = e.sw; c.lineJoin = "round"; c.lineCap = e.dash ? "butt" : "round"; c.setLineDash(dashOf(e)); path(c, pts); c.stroke(); c.setLineDash([]);
      for (const h of heads) { path(c, h); c.closePath(); c.fill(); }
      if (e.text && ov.hideId !== e.id) { const m = arrowGeo(e).mid, l = layout(e); c.save(); c.globalAlpha = 1; c.fillStyle = o.bg || doc.bg; c.fillRect(m.x - l.w / 2 - 6, m.y - l.h / 2, l.w + 12, l.h); c.restore(); textAt(c, { ...e, align: "center" }, m.x - l.w / 2, m.y - l.h / 2, l.w, o.k); }
      c.restore(); return;
    }
    c.translate(e.x + e.w / 2, e.y + e.h / 2); if (e.rot) c.rotate(rad(e.rot));
    if (e.type === "image") {
      c.scale(e.fx ? -1 : 1, e.fy ? -1 : 1); const b = o.img(e, Math.max(e.w, e.h) * o.k);
      if (b) { c.imageSmoothingEnabled = e.w * o.k / b.width < 4; c.imageSmoothingQuality = o.busy || b.width <= e.w * o.k * 1.6 ? "low" : "high"; c.drawImage(b, -e.w / 2, -e.h / 2, e.w, e.h); }
      else { c.fillStyle = "rgba(128,134,142,.35)"; c.fillRect(-e.w / 2, -e.h / 2, e.w, e.h); if (assets.bad(e.asset)) { c.strokeStyle = "rgba(128,134,142,.9)"; c.lineWidth = 1 / o.k; path(c, [{ x: -e.w / 2, y: -e.h / 2 }, { x: e.w / 2, y: e.h / 2 }]); c.stroke(); } }
      c.restore(); return;
    }
    c.translate(-e.w / 2, -e.h / 2);
    if (e.type === "pen") { c.strokeStyle = e.stroke; c.lineWidth = e.sw; c.lineCap = c.lineJoin = "round"; if (ov.erase && ov.erase.has(e.id)) c.globalAlpha = .2; penPath(c, e); c.stroke(); }
    else if (e.type === "frame") {
      if (e.fill !== "none") { c.fillStyle = e.fill; c.fillRect(0, 0, e.w, e.h); }
      if (o.edge) { c.strokeStyle = luma(doc.bg) > .45 ? "rgba(22,24,29,.28)" : "rgba(228,230,233,.32)"; c.lineWidth = 1 / o.k; c.strokeRect(0, 0, e.w, e.h); }
    } else if (e.type === "note") { if (e.fill !== "none") { c.fillStyle = e.fill; c.fillRect(0, 0, e.w, e.h); } if (e.text && ov.hideId !== e.id) textAt(c, e, NOTE_PAD, NOTE_PAD, e.w - NOTE_PAD * 2, o.k); }
    else if (e.type === "text") { if (ov.hideId !== e.id) textAt(c, e, 0, 0, e.w, o.k); }
    else if (e.type === "shape") {
      if (e.kind === "ellipse") { c.beginPath(); c.ellipse(e.w / 2, e.h / 2, e.w / 2, e.h / 2, 0, 0, Math.PI * 2); } else { path(c, outline(e).map(([x, y]) => ({ x, y }))); c.closePath(); }
      if (e.fill !== "none") { c.fillStyle = e.fill; c.fill(); }
      if (e.stroke !== "none" && e.sw) { c.strokeStyle = e.stroke; c.lineWidth = e.sw; c.lineJoin = "miter"; c.setLineDash(dashOf(e)); c.stroke(); c.setLineDash([]); }
      if (e.text && ov.hideId !== e.id) { const l = layout(e), w = textWidth(e); textAt(c, e, (e.w - w) / 2, shapeTextY(e, l.h), w, o.k); }
    }
    c.restore();
  }

  /* ---------- 1 コマ ---------- */
  const viewRect = () => ({ x: view.x, y: view.y, w: W / view.z, h: H / view.z });
  function tickFrame() {
    raf = 0; if (!doc) return;
    if (target) stepZoom();
    if (ds) {
      ds = false; assets.frame(); sc.setTransform(1, 0, 0, 1, 0, 0); sc.clearRect(0, 0, S.width, S.height); const z = view.z * D; sc.setTransform(z, 0, 0, z, -view.x * z, -view.y * z);
      const vr = viewRect(), o = { k: z, img: (e, px) => assets.pick(e, e.id === ov.exact ? 1e9 : px, ov.cap), edge: !app.focus, busy: fast() };
      /* 動かしている間は軽い縮小で描き、止まったらきれいに描き直す（内蔵の GPU では 5 倍以上の差が出る） */
      clearTimeout(settle); if (o.busy) settle = setTimeout(scene, 180);
      for (const e of els()) if (!e.hide && overlap(drawBounds(e), vr)) drawEl(sc, e, o);
      background();
    }
    if (dov) { dov = false; drawOver(); drawMini(); }
  }
  function background() {
    const st = $("#stage").style, on = pref.get("grid", false) && !app.focus; st.backgroundColor = doc.bg; let g = 20 * view.z; while (g < 10) g *= 5; while (g > 100) g /= 5;
    st.backgroundImage = on ? `radial-gradient(circle at 1px 1px,${luma(doc.bg) > .45 ? "rgba(22,24,29,.3)" : "rgba(228,230,233,.3)"} 1px,transparent 1.2px)` : "none";
    st.backgroundSize = g + "px " + g + "px"; st.backgroundPosition = `${-(view.x * view.z) % g - 1}px ${-(view.y * view.z) % g - 1}px`;
    st.filter = app.grayView ? "grayscale(1)" : "";
  }

  /* ---------- 選択の枠 ---------- */
  const toScreen = p => ({ x: (p.x - view.x) * view.z, y: (p.y - view.y) * view.z });
  const toCanvas = (x, y) => ({ x: x / view.z + view.x, y: y / view.z + view.y });
  const corners = e => [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => toScreen(toWorld(e, u, v)));
  const boxEl = b => ({ ...b, rot: 0 });
  /* 変形の対象になる箱。1 つならその要素、複数なら全体を囲む箱 */
  function selBox() { const s = selected(); if (!s.length || s.length === 1 && s[0].type === "arrow") return null; return s.length === 1 ? s[0] : boxEl(boundsOf(s)); }
  const HANDLES = [[0, 0, "nw"], [.5, 0, "n"], [1, 0, "ne"], [1, .5, "e"], [1, 1, "se"], [.5, 1, "s"], [0, 1, "sw"], [0, .5, "w"]];
  function handles() {
    const s = selected(), out = []; if (!s.length || app.focus || s.some(e => e.lock)) return out;
    if (s.length === 1 && s[0].type === "arrow") { const g = arrowGeo(s[0]); return [{ ...toScreen(g.p0), k: "a", round: true }, { ...toScreen(g.p1), k: "b", round: true }]; }
    const b = selBox(), multi = s.length > 1, t = s[0].type, sw = b.w * view.z, sh = b.h * view.z;
    for (const [u, v, k] of HANDLES) {
      const mid = k.length === 1; if (mid && (multi || t === "text" && (k === "n" || k === "s") || (k === "n" || k === "s" ? sw : sh) < 36)) continue;
      out.push({ ...toScreen(toWorld(b, u, v)), k, u, v });
    }
    if (!s.some(e => e.type === "frame")) { const p = toScreen(toWorld(b, .5, 0)), d = rotPt({ x: 0, y: -22 }, { x: 0, y: 0 }, b.rot || 0); out.push({ x: p.x + d.x, y: p.y + d.y, k: "rot", round: true }); }
    return out;
  }
  /* 集中モードでは線だけにする。背景と見分けにくいときは下敷きを残す */
  function stroke2(f) { if (!app.focus || Math.abs(luma(css.acc) - luma(doc.bg)) < .3) { oc.strokeStyle = css.bg; oc.lineWidth = 3; f(); oc.stroke(); } oc.strokeStyle = css.acc; oc.lineWidth = 1; f(); oc.stroke(); }
  const poly = p => () => { path(oc, p); oc.closePath(); };
  const label = (e) => ({ ...toScreen(e), w: 0 });
  function frameLabels() {
    const vr = viewRect(), out = []; oc.font = `12px ${css.font}`;
    for (const e of els()) if (e.type === "frame" && !e.hide && overlap(e, grow(vr, 30 / view.z))) {
      const p = label(e), max = Math.max(24, e.w * view.z); let s = e.name || "フレーム"; if (oc.measureText(s).width > max) { while (s.length > 1 && oc.measureText(s + "…").width > max) s = s.slice(0, -1); s += "…"; }
      out.push({ e, s, x: p.x, y: p.y - 22, w: Math.min(max, oc.measureText(s).width), h: 20 });
    } return out;
  }
  function tag(t) { oc.font = `11px ${css.font}`; const w = oc.measureText(t.s).width + 18, x = clamp(t.x - w / 2, 4, W - w - 4), y = clamp(t.y, 4, H - 26); oc.fillStyle = css.bg; oc.strokeStyle = css.line; oc.lineWidth = 1; oc.beginPath(); oc.roundRect(x + .5, y + .5, w, 20, 10); oc.fill(); oc.stroke(); oc.fillStyle = css.ink; oc.textBaseline = "middle"; oc.textAlign = "left"; oc.fillText(t.s, x + 9, y + 11); }
  function drawOver() {
    oc.setTransform(1, 0, 0, 1, 0, 0); oc.clearRect(0, 0, O.width, O.height); oc.setTransform(D, 0, 0, D, 0, 0);
    if (!app.focus) { const ink = luma(doc.bg) > .45 ? INK : PAPER; for (const l of frameLabels()) { if (ov.hideId === l.e.id) continue; oc.fillStyle = sel.has(l.e.id) ? css.acc : ink; if (sel.has(l.e.id)) { oc.strokeStyle = css.bg; oc.lineWidth = 3; oc.lineJoin = "round"; oc.textBaseline = "middle"; oc.textAlign = "left"; oc.strokeText(l.s, l.x, l.y + 10); } oc.textBaseline = "middle"; oc.textAlign = "left"; oc.fillText(l.s, l.x, l.y + 10); } }
    const s = selected();
    if (ov.target) { const t = byId(ov.target.id); if (t) { stroke2(poly(corners(t))); for (const k of "nesw") { const p = toScreen(sidePt(t, k)); oc.beginPath(); oc.arc(p.x, p.y, ov.target.side === k ? 5.5 : 3.5, 0, 7); oc.fillStyle = ov.target.side === k ? css.acc : css.bg; oc.strokeStyle = css.acc; oc.lineWidth = 1; oc.fill(); oc.stroke(); } } }
    if (s.length > 300) stroke2(poly(corners(boxEl(boundsOf(s)))));
    else for (const e of s) e.type === "arrow" ? stroke2(() => path(oc, arrowGeo(e).pts.map(toScreen))) : stroke2(poly(corners(e)));
    if (s.length > 1 && !app.focus) stroke2(poly(corners(selBox())));
    if (!ov.busy && !app.editing) for (const h of handles()) {
      const r = COARSE.matches ? 5 : h.round ? 4.5 : 4; oc.fillStyle = css.bg; oc.strokeStyle = css.acc; oc.lineWidth = 1; oc.beginPath();
      if (h.round) oc.arc(h.x, h.y, r, 0, 7); else { const b = selBox(); oc.save(); oc.translate(h.x, h.y); oc.rotate(rad(b.rot || 0)); oc.rect(-r, -r, r * 2, r * 2); oc.restore(); } oc.fill(); oc.stroke();
    }
    oc.strokeStyle = css.acc; oc.lineWidth = 1;
    for (const g of ov.guides) { const a = toScreen(g.x !== undefined ? { x: g.x, y: g.a } : { x: g.a, y: g.y }), b = toScreen(g.x !== undefined ? { x: g.x, y: g.b } : { x: g.b, y: g.y }); oc.beginPath(); oc.moveTo(Math.round(a.x) + .5, Math.round(a.y) + .5); oc.lineTo(Math.round(b.x) + .5, Math.round(b.y) + .5); oc.stroke(); }
    if (ov.box) { const p = toScreen(ov.box); oc.fillStyle = css.acc; oc.globalAlpha = .1; oc.fillRect(p.x, p.y, ov.box.w * view.z, ov.box.h * view.z); oc.globalAlpha = 1; oc.strokeRect(Math.round(p.x) + .5, Math.round(p.y) + .5, ov.box.w * view.z, ov.box.h * view.z); }
    if (ov.tag) tag(ov.tag);
  }

  /* ---------- ミニマップ ---------- */
  function drawMini() {
    const c = $("#mini"); if (c.hidden || !doc) return; const w = c.clientWidth, h = c.clientHeight, x = c.getContext("2d"); if (!w) return;
    if (c.width !== Math.round(w * D)) { c.width = Math.round(w * D); c.height = Math.round(h * D); miniDirty = true; }
    const vis = els().filter(e => !e.hide), vr = viewRect(), all = grow(union([...vis.map(bounds), vr]), 1), k = Math.min(w / all.w, h / all.h) * .92, ox = (w - all.w * k) / 2 - all.x * k, oy = (h - all.h * k) / 2 - all.y * k;
    const key = [k, ox, oy].map(v => v.toFixed(4)).join();
    /* 動かしている間は作り直さない。続けて変わるときも 0.1 秒に 1 回まで */
    const stale = miniDirty || !mini || mini.key !== key, now = performance.now();
    if (stale && mini && (ov.busy || now - mini.at < 100)) { clearTimeout(miniT); miniT = setTimeout(over, 120); }
    else if (stale) {
      miniDirty = false; const m = document.createElement("canvas"); m.width = c.width; m.height = c.height; const q = m.getContext("2d"); q.fillStyle = doc.bg; q.fillRect(0, 0, m.width, m.height); q.setTransform(k * D, 0, 0, k * D, ox * D, oy * D);
      for (const e of vis) drawEl(q, e, { k: k * D, img: (e, px) => assets.pick(e, Math.min(px, 256)), edge: true, busy: true }); mini = { c: m, key, k, ox, oy, at: now };
    }
    x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(mini.c, 0, 0); x.setTransform(D, 0, 0, D, 0, 0);
    const r = [vr.x * k + ox, vr.y * k + oy, vr.w * k, vr.h * k]; x.strokeStyle = css.bg; x.lineWidth = 3; x.strokeRect(...r); x.strokeStyle = css.acc; x.lineWidth = 1; x.strokeRect(...r);
  }
  const miniPoint = (x, y) => mini ? { x: (x - mini.ox) / mini.k, y: (y - mini.oy) / mini.k } : null;

  /* ---------- 表示の移動と拡大 ---------- */
  const Z0 = .02, Z1 = 64;
  const fast = () => ov.busy || !!target || !!ov.cap || performance.now() - movedAt < 150;
  function moveView(v) { target = null; movedAt = performance.now(); Object.assign(view, v); view.z = clamp(view.z, Z0, Z1); emit("view"); scene(); }
  function zoomAt(x, y, f, smooth) {
    const z = clamp((target ? target.z : view.z) * f, Z0, Z1);
    if (smooth && !REDUCED.matches) { target = { z, x, y }; scene(); return; }
    const p = toCanvas(x, y); moveView({ z, x: p.x - x / z, y: p.y - y / z });
  }
  /* 目標の倍率に少しずつ近づける。カーソルの下の点は動かさない */
  function stepZoom() {
    const t = target, p = toCanvas(t.x, t.y); let z = view.z * Math.pow(t.z / view.z, .38); if (Math.abs(z / t.z - 1) < .002) { z = t.z; target = null; }
    movedAt = performance.now(); view.z = z; view.x = p.x - t.x / z; view.y = p.y - t.y / z; emit("view"); ds = dov = true; if (target) ask();
  }
  let flying = 0;
  function flyTo(v) {
    cancelAnimationFrame(flying); target = null; if (REDUCED.matches || document.hidden) return moveView(v);
    const a = { cx: view.x + W / view.z / 2, cy: view.y + H / view.z / 2, z: view.z }, b = { cx: v.x + W / v.z / 2, cy: v.y + H / v.z / 2, z: v.z }, t0 = performance.now();
    const f = now => { const t = clamp((now - t0) / 260, 0, 1), k = 1 - Math.pow(1 - t, 3), z = a.z * Math.pow(b.z / a.z, k); moveView({ z, x: a.cx + (b.cx - a.cx) * k - W / z / 2, y: a.cy + (b.cy - a.cy) * k - H / z / 2 }); if (t < 1) flying = requestAnimationFrame(f); else moveView(v); };
    flying = requestAnimationFrame(f);
  }
  const stopFly = () => cancelAnimationFrame(flying);
  function fitView(r, max = 1) {
    const m = app.focus ? 24 : 64, bottom = app.focus ? 0 : 56, z = clamp(Math.min((W - m * 2) / Math.max(r.w, 1), (H - m * 2 - bottom) / Math.max(r.h, 1), max), Z0, Z1);
    return { z, x: r.x + r.w / 2 - W / z / 2, y: r.y + r.h / 2 - (H - bottom) / z / 2 };
  }

  onChange(k => { if (k === "els" || k === "doc") { miniDirty = true; scene(); } else if (k === "sel") over(); });
  return { scene, over, resize, theme, color, drawEl, ov, handles, selBox, toScreen, toCanvas, viewRect, frameLabels, moveView, zoomAt, flyTo, stopFly, fitView, miniPoint, redrawMini: () => { miniDirty = true; over(); }, size: () => ({ W, H, D }), sceneCanvas: S, HANDLES };
})();
/* 図形の中の文字の上端。三角は下に寄せる */
function shapeTextY(e, h) { return e.kind === "triangle" ? Math.max(e.h * .45, e.h - h - e.h * .1) : (e.h - h) / 2; }
