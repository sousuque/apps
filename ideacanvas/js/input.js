"use strict";
/* 道具・マウス・指・キー・クリップボード */
const input = (() => {
  const C = $("#over"), work = $("#work"), ov = render.ov;
  const DEF = { note: { fill: NOTE_COLORS[0] }, text: { fs: 24, color: null }, shape: { kind: "rect", fill: "none", stroke: null, sw: 2 }, arrow: { route: "straight", stroke: null, sw: 2, ha: false, hb: true }, pen: { stroke: null, sw: 4 } };
  const opts = {}; { const s = pref.get("tools", {}); for (const k in DEF) opts[k] = { ...DEF[k], ...(s[k] || {}) }; }
  const setOpt = (t, p) => { Object.assign(opts[t], p); pref.set("tools", opts); toolbar(); };
  const TOOLS = [["select", "選択", "V"], ["hand", "手のひら", "H"], ["note", "付箋", "N"], ["text", "テキスト", "T"], ["shape", "図形", "R"], ["arrow", "矢印", "A"], ["pen", "ペン", "P"], ["frame", "フレーム", "F"], ["eyedrop", "スポイト", "I"]];
  const TIP = { note: "クリックか、ドラッグで置く", text: "クリックで 1 行、ドラッグで幅を決める", shape: "ドラッグで描く。Shift で縦横を同じに", arrow: "要素の上から上へ引くとつながる", pen: "ドラッグで描く。Shift で直線", eraser: "触れた線を消す", frame: "ドラッグで範囲を囲む", eyedrop: "クリックで色を取り、HEX をコピー" };
  let drag = null, space = false, last = { x: 0, y: 0, in: false }, prevTool = "select", pick = null;

  const pos = e => { const r = C.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const world = s => render.toCanvas(s.x, s.y);
  const tol = () => (COARSE.matches ? 12 : 6) / view.z;

  /* ---------- 道具 ---------- */
  function setTool(t) {
    if (app.tool === t) return toolbar(); endEdit(); if (drag) cancel(); if (t === "eyedrop") prevTool = app.tool === "eyedrop" ? prevTool : app.tool; else if (pick) { pick = null; app.picking = false; }
    app.tool = t; if (t !== "eyedrop") { $("#loupe").hidden = true; ov.exact = null; } if (!["select", "hand", "eyedrop"].includes(t)) select([]); toolbar(); cursor();
  }
  function toolbar() {
    const t = app.tool; $$("#tools .tool[data-tool]").forEach(b => b.setAttribute("aria-pressed", b.dataset.tool === t || b.dataset.tool === "pen" && t === "eraser"));
    $("#toolShape use").setAttribute("href", "#i-" + opts.shape.kind);
    const box = $("#topt"), k = [], ink = () => autoInk(), b = s => h(`<b>${s}</b>`), one = (label, on, run) => ({ label, on: () => on, run }); box.hidden = t === "select" || t === "hand"; if (box.hidden) return;
    const col = (tool, key, label, none) => colorField({ label, none, get: () => opts[tool][key] ?? ink(), set: v => setOptQuiet(tool, { [key]: v }) }), sw = tool => numField({ label: "太さ", unit: "px", min: .5, max: 200, get: () => opts[tool].sw, set: v => setOptQuiet(tool, { sw: v }) });
    if (t === "note") { const s = h('<div class="nsw"></div>'); for (const c of NOTE_COLORS) { const q = h(`<button type="button" aria-label="付箋の色 ${c.toUpperCase()}" aria-pressed="${opts.note.fill === c}"></button>`); q.style.background = c; q.addEventListener("click", () => setOpt("note", { fill: c })); s.append(q); } k.push(b("付箋"), s); }
    else if (t === "text") k.push(b("テキスト"), numField({ label: "大きさ", unit: "px", min: 1, max: 2000, get: () => opts.text.fs, set: v => setOptQuiet("text", { fs: v }) }), col("text", "color", "色"));
    else if (t === "shape") k.push(b("図形"), chips(Object.entries(KIND_NAME).map(([v, l]) => one(l, opts.shape.kind === v, () => setOpt("shape", { kind: v })))), col("shape", "fill", "塗り", true), col("shape", "stroke", "線"), sw("shape"));
    else if (t === "arrow") k.push(b("矢印"), chips([["straight", "直線"], ["elbow", "折れ線"], ["curve", "曲線"]].map(([v, l]) => one(l, opts.arrow.route === v, () => setOpt("arrow", { route: v })))), col("arrow", "stroke", "色"), sw("arrow"));
    else if (t === "pen" || t === "eraser") k.push(chips([one("ペン", t === "pen", () => setTool("pen")), one("消しゴム", t === "eraser", () => setTool("eraser"))]), ...(t === "pen" ? [col("pen", "stroke", "色"), sw("pen")] : []));
    else k.push(b(t === "frame" ? "フレーム" : "スポイト"));
    k.push(h(`<span class="tip">${TIP[t]}</span>`)); box.replaceChildren(...k);
  }
  const setOptQuiet = (t, p) => { Object.assign(opts[t], p); pref.set("tools", opts); };
  const CUR = { ns: "ns-resize", ew: "ew-resize", nwse: "nwse-resize", nesw: "nesw-resize" };
  function cursor(s) {
    let c = "default"; const t = app.tool;
    if (drag && drag.cursor) c = drag.cursor; else if (space || t === "hand") c = "grab"; else if (t === "eyedrop" || t === "note" || t === "shape" || t === "arrow" || t === "pen" || t === "frame" || t === "eraser") c = "crosshair"; else if (t === "text") c = "text";
    else if (s && !drag) { const k = handleAt(s); if (k) { if (k.round) c = k.k === "rot" ? "grab" : "crosshair"; else { const b = render.selBox(), a = ((Math.atan2(k.v - .5, k.u - .5) * 180 / Math.PI + (b.rot || 0)) % 180 + 180) % 180; c = CUR[a < 22.5 || a >= 157.5 ? "ew" : a < 67.5 ? "nwse" : a < 112.5 ? "ns" : "nesw"]; } } else { const e = pickAt(s); if (e) c = "move"; } }
    C.style.cursor = c;
  }
  function handleAt(s) { const r = COARSE.matches ? 20 : 8; let b = null, d = r; for (const k of render.handles()) { const q = Math.hypot(k.x - s.x, k.y - s.y); if (q < d) { d = q; b = k; } } return b; }
  function pickAt(s, all) { if (!app.focus) for (const l of render.frameLabels()) if ((all || !l.e.lock) && s.x >= l.x && s.x <= l.x + l.w && s.y >= l.y && s.y <= l.y + l.h) return l.e; return hitTest(world(s), tol(), all); }

  /* ---------- スナップ ---------- */
  function snapper(skip) {
    const vr = render.viewRect(), X = [], Y = [], s = new Set(skip), grid = pref.get("grid", false) && !app.focus;
    for (const e of els()) { if (s.has(e.id) || e.hide || e.type === "arrow" || e.type === "pen") continue; const b = bounds(e); if (!overlap(b, vr)) continue; for (const q of [0, .5, 1]) { X.push({ v: b.x + b.w * q, a: b.y, b: b.y + b.h }); Y.push({ v: b.y + b.h * q, a: b.x, b: b.x + b.w }); } }
    const near = (L, vals) => { const T = 6 / view.z; let d = T, best = null; for (const v of vals) for (const c of L) { const q = Math.abs(c.v - v); if (q < d) { d = q; best = c.v - v; } } if (best === null && grid) for (const v of vals.slice(0, 1)) { const g = Math.round(v / 20) * 20 - v; if (Math.abs(g) < T) best = g; } return best; };
    const lines = (L, vals, lo, hi) => { const out = []; for (const v of vals) { const m = L.filter(c => Math.abs(c.v - v) < .01); if (m.length) out.push({ v, a: Math.min(lo, ...m.map(c => c.a)), b: Math.max(hi, ...m.map(c => c.b)) }); } return out; };
    return {
      on: e => pref.get("snap", true) && !(e.ctrlKey || e.metaKey), nearX: v => near(X, v), nearY: v => near(Y, v),
      show(b, xs = [0, .5, 1], ys = xs) { ov.guides = [...lines(X, xs.map(q => b.x + b.w * q), b.y, b.y + b.h).map(l => ({ x: l.v, a: l.a, b: l.b })), ...lines(Y, ys.map(q => b.y + b.h * q), b.x, b.x + b.w).map(l => ({ y: l.v, a: l.a, b: l.b }))]; },
      pt(p, e) { if (!this.on(e)) return p; return { x: p.x + (near(X, [p.x]) || 0), y: p.y + (near(Y, [p.y]) || 0) }; }
    };
  }
  const dims = (b, s) => { ov.tag = { s: `${Math.round(b.w)} × ${Math.round(b.h)}`, x: s.x, y: s.y + 22 }; };

  /* ---------- ドラッグ ---------- どれも { move(e, s), up(e, s), cancel() } */
  function panDrag(s0) { const v0 = { ...view }; render.stopFly(); return { cursor: "grabbing", quiet: true, move: (e, s) => render.moveView({ x: v0.x - (s.x - s0.x) / v0.z, y: v0.y - (s.y - s0.y) / v0.z, z: v0.z }) }; }
  function moveDrag(s0, e0, picked, wasSel) {
    let L = withChildren(selected()).filter(e => !e.lock), started = false, box, sn, from; const p0 = world(s0);
    const begin = e => {
      started = true; ov.busy = true; if (e.altKey) { const c = cloneEls(L, 0, 0); addEls(c); select(c.filter((_, i) => sel.has(L[i].id)).map(x => x.id)); L = c; }
      from = new Map(L.map(x => [x.id, x])); const solid = L.filter(x => x.type !== "arrow"); box = boundsOf(solid.length ? solid : L); sn = snapper(L.map(x => x.id));
    };
    return {
      move(e, s) {
        if (!started) { if (Math.hypot(s.x - s0.x, s.y - s0.y) < 4) return; begin(e); } const p = world(s); let dx = p.x - p0.x, dy = p.y - p0.y, lx = false, ly = false; if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) { dy = 0; ly = true; } else { dx = 0; lx = true; } }
        ov.guides = []; if (sn.on(e)) { const q = [0, .5, 1], sx = lx ? null : sn.nearX(q.map(k => box.x + dx + box.w * k)), sy = ly ? null : sn.nearY(q.map(k => box.y + dy + box.h * k)); dx += sx || 0; dy += sy || 0; sn.show({ ...box, x: box.x + dx, y: box.y + dy }); }
        patch(from.keys(), x => moved(from.get(x.id), dx, dy));
      },
      up(e) { if (started) commit(e0.altKey ? "複製" : "移動"); else if (picked && !e.shiftKey && wasSel && sel.size > 1) select([picked.id]); }, cancel: revert
    };
  }
  function boxDrag(s0, add) {
    const p0 = world(s0), keep = add ? new Set(sel) : new Set(); return {
      quiet: true, move(e, s) { const r = rectOf(p0, world(s)); ov.box = r; const ids = els().filter(x => !x.hide && !x.lock && (x.type === "frame" ? r.x <= x.x && r.y <= x.y && r.x + r.w >= x.x + x.w && r.y + r.h >= x.y + x.h : overlap(bounds(x), r) && (x.type !== "arrow" && x.type !== "pen" || touches(x, r)))).map(x => x.id); select([...keep, ...ids]); }, up() { }, cancel() { select(keep); }
    };
  }
  const touches = (e, r) => { const P = e.type === "arrow" ? arrowGeo(e).pts : penPts(e).map(p => toWorld(e, p.x / e.w, p.y / e.h)), c = { x: r.x + r.w / 2, y: r.y + r.h / 2 }; return P.some((p, i) => { if (inRect(p, r)) return true; if (!i) return false; const a = P[i - 1], n = Math.min(200, Math.ceil(Math.hypot(p.x - a.x, p.y - a.y) / Math.max(1, Math.min(r.w, r.h) / 2))); for (let k = 1; k < n; k++) if (inRect({ x: a.x + (p.x - a.x) * k / n, y: a.y + (p.y - a.y) * k / n }, r)) return true; return false; }) || lineDist(c, P) < .01; };
  function rotateDrag(s0) {
    const L = selected(), from = new Map(L.map(e => [e.id, e])), b = render.selBox(), c = center(b), ang = p => Math.atan2(p.y - c.y, p.x - c.x) * 180 / Math.PI, a0 = ang(world(s0)), r0 = L.length === 1 ? L[0].rot : 0;
    return {
      cursor: "grabbing", move(e, s) {
        ov.busy = true; let d = ang(world(s)) - a0; if (e.shiftKey) d = Math.round((r0 + d) / 15) * 15 - r0; const norm = v => ((v % 360) + 540) % 360 - 180;
        patch(from.keys(), x => { const o = from.get(x.id); if (o.type === "arrow") return { a: o.a.id ? o.a : rotPt(o.a, c, d), b: o.b.id ? o.b : rotPt(o.b, c, d) }; const q = rotPt(center(o), c, d); return { x: q.x - o.w / 2, y: q.y - o.h / 2, rot: round2(norm(o.rot + d)) }; });
        ov.tag = { s: Math.round(norm(r0 + d)) + "°", x: s.x, y: s.y + 22 };
      }, up: () => commit("回転"), cancel: revert
    };
  }
  /* 拡大・縮小した要素。k は倍率、A は動かない点 */
  function scaled(o, k, A) {
    if (o.type === "arrow") { const f = p => p.id ? p : { x: A.x + (p.x - A.x) * k, y: A.y + (p.y - A.y) * k }; return { a: f(o.a), b: f(o.b), ...(o.text ? { fs: o.fs * k } : {}) }; }
    const c = center(o), w = o.w * k, h2 = o.h * k; return { w, h: h2, x: A.x + (c.x - A.x) * k - w / 2, y: A.y + (c.y - A.y) * k - h2 / 2, ...(o.fs ? { fs: o.fs * k } : {}), ...(o.type === "pen" ? { sw: o.sw * k } : {}) };
  }
  function resizeDrag(s0, H) {
    const L = selected(), from = new Map(L.map(e => [e.id, e])), multi = L.length > 1, b = render.selBox(), rot = b.rot || 0, hp = toWorld(b, H.u, H.v), p0 = world(s0), off = { x: hp.x - p0.x, y: hp.y - p0.y }, sn = snapper(L.map(e => e.id)), t = L[0].type, corner = H.k.length === 2;
    return {
      cursor: C.style.cursor, move(e, s) {
        ov.busy = true; ov.guides = []; const alt = e.altKey, u = alt ? .5 : 1 - H.u, v = alt ? .5 : 1 - H.v, A = toWorld(b, u, v), sx = H.u === .5 ? 0 : H.u ? 1 : -1, sy = H.v === .5 ? 0 : H.v ? 1 : -1, m = alt ? 2 : 1;
        let p = world(s); p = { x: p.x + off.x, y: p.y + off.y }; const ratio = multi || t === "text" && corner || (t === "image" ? !e.shiftKey : e.shiftKey), can = !rot && sn.on(e);
        if (can && !ratio) { if (sx) p.x += sn.nearX([p.x]) || 0; if (sy) p.y += sn.nearY([p.y]) || 0; }
        const q = rotPt(p, A, -rot); let w = sx ? Math.max(1, (q.x - A.x) * sx * m) : b.w, h2 = sy ? Math.max(1, (q.y - A.y) * sy * m) : b.h;
        if (ratio) {
          let k = !sy ? w / b.w : !sx ? h2 / b.h : Math.max(w / b.w, h2 / b.h);
          if (can) { const ex = sx && sn.nearX([A.x + b.w * k * sx / m]), ey = sy && sn.nearY([A.y + b.h * k * sy / m]); if (ex) k += ex * sx * m / b.w; else if (ey) k += ey * sy * m / b.h; } k = Math.max(k, 1 / Math.max(b.w, b.h));
          if (multi) { patch(from.keys(), x => { const o = from.get(x.id), n = scaled(o, k, A); return x.type === "text" ? fitText({ ...o, ...n }) : n; }); dims({ w: b.w * k, h: b.h * k }, s); if (can) sn.show(boundsOf(selected()), [0, 1]); return; }
          w = b.w * k; h2 = b.h * k; if (t === "text") { patch([b.id], () => fitText({ ...b, ...resizeAt(b, w, h2, u, v), fs: b.fs * k })); dims({ w, h: h2 }, s); return; }
        }
        patch([b.id], () => { const n = { ...b, ...resizeAt(b, w, h2, u, v), ...(t === "text" ? { auto: false } : {}) }; return t === "text" || t === "note" ? fitText(n) : n; }); const n = byId(b.id); dims(n, s); if (can) sn.show(n, [H.u === .5 ? .5 : H.u], [H.v === .5 ? .5 : H.v]);
      }, up: () => commit("大きさ"), cancel: revert
    };
  }
  /* 矢印の端を置く相手を探す */
  function attach(p, skip) {
    const T = 12 / view.z, L = els(); for (let i = L.length - 1; i >= 0; i--) {
      const e = L[i]; if (e.id === skip || e.hide || e.type === "arrow" || e.type === "pen" || !inRect(p, grow(bounds(e), T))) continue; for (const k of "nesw") { const q = sidePt(e, k); if (Math.hypot(q.x - p.x, q.y - p.y) < T) return { id: e.id, side: k }; } if (hit(e, p, tol())) return { id: e.id };
    } return null;
  }
  function endDrag(id, key, fresh, s0) {
    return {
      cursor: "crosshair", move(e, s) {
        ov.busy = true; let p = world(s); const a = e.ctrlKey || e.metaKey ? null : attach(p, id), me = byId(id), other = me[key === "a" ? "b" : "a"]; const ok = a && !(a.id === other.id);
        if (!ok && e.shiftKey) { const g = arrowGeo(me), o = key === "b" ? g.p0 : g.p1, d = Math.hypot(p.x - o.x, p.y - o.y), r = Math.round(Math.atan2(p.y - o.y, p.x - o.x) / (Math.PI / 12)) * Math.PI / 12; p = { x: o.x + Math.cos(r) * d, y: o.y + Math.sin(r) * d }; }
        ov.target = ok ? a : null; patch([id], { [key]: ok ? a : { x: p.x, y: p.y } });
      }, up(e, s) { if (fresh && Math.hypot(s.x - s0.x, s.y - s0.y) < 6) return revert(); commit(fresh ? "矢印" : "矢印の端"); if (fresh) { setTool("select"); select([id]); } }, cancel: revert
    };
  }
  function createDrag(s0, make, label, o = {}) {
    const sn = snapper([]), p0 = o.noSnap ? world(s0) : sn.pt(world(s0), {}); let id = null; return {
      cursor: "crosshair", move(e, s) {
        if (!id && Math.hypot(s.x - s0.x, s.y - s0.y) < 4) return; let p = sn.pt(world(s), e); if (e.shiftKey && !o.free) { const d = Math.max(Math.abs(p.x - p0.x), Math.abs(p.y - p0.y)); p = { x: p0.x + d * (Math.sign(p.x - p0.x) || 1), y: p0.y + d * (Math.sign(p.y - p0.y) || 1) }; }
        const r = rectOf(p0, p); r.w = Math.max(r.w, 1); r.h = Math.max(r.h, 1); ov.busy = true; if (!id) { const el = make(r); id = el.id; addEls([el]); } else patch([id], x => x.type === "text" ? { x: r.x, y: r.y, w: r.w, h: r.h } : r); sn.show(r, [0, 1]); dims(r, s);
      }, up(e, s) {
        if (!id) { const el = make(o.click(world(s0))); id = el.id; addEls([el]); } if (o.done) o.done(byId(id)); else commit(label); setTool("select"); select([id]); if (o.edit) startEdit(id, true); }, cancel: revert
    };
  }
  function penDrag(s0) {
    const p0 = world(s0), pts = [p0.x, p0.y], st = opts.pen.stroke ?? autoInk(), sw = opts.pen.sw; let el = penFrom(pts, st, sw); addEls([el]); const id = el.id;
    return {
      cursor: "crosshair", move(e) {
        ov.busy = true; if (e.shiftKey) { const p = world(pos(e)); pts.length = 2; pts.push(p.x, p.y); } else for (const c of e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]) { const p = world(pos(c)); pts.push(p.x, p.y); } el = { ...penFrom(pts, st, sw), id }; setEls(els().map(x => x.id === id ? el : x));
      }, up() { el = { ...penFrom(simplify(pts, .6 / view.z), st, sw), id }; setEls(els().map(x => x.id === id ? el : x)); commit("ペン"); }, cancel: revert
    };
  }
  function eraseDrag(s0) {
    const kill = ov.erase = new Set(); let a = world(s0); const go = b => { const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / tol())); for (let i = 0; i <= n; i++) { const p = { x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n }; for (const e of els()) if (e.type === "pen" && !e.lock && !e.hide && !kill.has(e.id) && hit(e, p, tol())) kill.add(e.id); } a = b; render.scene(); }; go(a);
    return { cursor: "crosshair", move: (e, s) => go(world(s)), up() { ov.erase = null; if (kill.size) { removeEls(kill); commit("消しゴム"); } }, cancel() { ov.erase = null; render.scene(); } };
  }
  const textBase = o => ({ text: "", color: autoInk(), fs: 18, bold: false, align: "left", font: "sans", ...o });

  function begin(e, s) {
    const t = app.tool, p = world(s);
    if (space || t === "hand" || e.button === 1) return panDrag(s);
    if (t === "eyedrop") return { quiet: true, move: (_, q) => loupe(q), up: (_, q) => takeColor(q), cancel() { } };
    if (t === "note") return createDrag(s, r => ({ ...base("note", r.x, r.y, r.w, r.h), ...textBase({ color: luma(opts.note.fill) > .45 ? INK : PAPER }), fill: opts.note.fill }), "付箋", { click: q => ({ x: q.x - 100, y: q.y - 100, w: 200, h: 200 }), edit: true });
    if (t === "text") return createDrag(s, r => ({ ...base("text", r.x, r.y, r.w, r.h), ...textBase({ fs: opts.text.fs, color: opts.text.color ?? autoInk() }), auto: !!r.auto }), "テキスト", { free: true, noSnap: true, click: q => ({ x: q.x, y: q.y - opts.text.fs * LH / 2, w: opts.text.fs, h: opts.text.fs * LH, auto: true }), done() { }, edit: true });
    if (t === "shape") { const o = opts.shape; return createDrag(s, r => ({ ...base("shape", r.x, r.y, r.w, r.h), ...textBase({ align: "center", color: o.fill === "none" ? autoInk() : luma(o.fill) > .45 ? INK : PAPER }), kind: o.kind, fill: o.fill, stroke: o.stroke ?? autoInk(), sw: o.sw, dash: false }), KIND_NAME[o.kind], { click: q => ({ x: q.x - 80, y: q.y - 60, w: 160, h: 120 }) }); }
    if (t === "frame") return createDrag(s, newFrame, "フレーム", { click: q => ({ x: q.x - 480, y: q.y - 270, w: 960, h: 540 }) });
    if (t === "arrow") { const o = opts.arrow, a = attach(p) || { x: p.x, y: p.y }, el = { ...base("arrow", 0, 0, 1, 1), ...textBase({ fs: 14 }), a, b: { x: p.x, y: p.y }, stroke: o.stroke ?? autoInk(), sw: o.sw, dash: false, route: o.route, ha: o.ha, hb: o.hb }; addEls([el]); return endDrag(el.id, "b", true, s); }
    if (t === "pen") return penDrag(s); if (t === "eraser") return eraseDrag(s);
    const H = handleAt(s); if (H) return H.k === "rot" ? rotateDrag(s) : H.round ? endDrag(selected()[0].id, H.k) : resizeDrag(s, H);
    const el = pickAt(s);
    if (!el) { if (!e.shiftKey && sel.size) select([]); return boxDrag(s, e.shiftKey); }
    const was = sel.has(el.id); if (e.shiftKey) { const n = new Set(sel); if (was) n.delete(el.id); else n.add(el.id); select(n); if (was) return null; } else if (!was) select([el.id]); return moveDrag(s, e, el, was);
  }
  function finish(kind, e, s) { const d = drag; drag = null; if (!d) return; ov.guides = []; ov.box = ov.tag = ov.target = null; const busy = ov.busy; ov.busy = false; if (kind === "up") d.up && d.up(e, s); else d.cancel && d.cancel(); render.scene(); if (busy) emit("sel"); cursor(s); }
  const cancel = () => finish("cancel");

  /* ---------- マウス・指 ---------- */
  const touch = new Map(); let pinch = null, lastTap = null;
  C.addEventListener("pointerdown", e => {
    if (e.button === 2) return; e.preventDefault(); const s = pos(e); last = { ...s, in: true }; if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); if (app.editing) endEdit(); if (POP && !app.picking) closePop();
    if (e.pointerType === "touch") { touch.set(e.pointerId, s); if (touch.size === 2) { if (drag) cancel(); const [a, b] = [...touch.values()]; render.stopFly(); pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, w: world({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), z: view.z }; } if (touch.size > 1) { C.setPointerCapture(e.pointerId); return; } }
    if (drag) return; C.setPointerCapture(e.pointerId); render.stopFly(); drag = begin(e, s); if (drag) drag.pid = e.pointerId; cursor(s);
  });
  C.addEventListener("pointermove", e => {
    const s = pos(e); last = { ...s, in: true }; if (touch.has(e.pointerId)) touch.set(e.pointerId, s);
    if (pinch) { if (touch.size < 2) return; const [a, b] = [...touch.values()], z = clamp(pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, .02, 64), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; render.moveView({ z, x: pinch.w.x - m.x / z, y: pinch.w.y - m.y / z }); return; }
    if (drag) { if (drag.pid === e.pointerId) { drag.move(e, s); drag.lastE = e; render.over(); } return; } if (app.tool === "eyedrop") loupe(s); else cursor(s);
  });
  const end = e => { const s = pos(e); touch.delete(e.pointerId); if (pinch) { if (!touch.size) pinch = null; return; } if (drag && drag.pid === e.pointerId) finish(e.type === "pointerup" ? "up" : "cancel", e, s); };
  C.addEventListener("pointerup", end); C.addEventListener("pointercancel", end); C.addEventListener("lostpointercapture", e => { touch.delete(e.pointerId); if (drag && drag.pid === e.pointerId) finish("cancel"); });
  C.addEventListener("pointerleave", () => { last.in = false; if (!drag) $("#loupe").hidden = true; });
  C.addEventListener("dblclick", e => {
    if (app.tool !== "select") return; const s = pos(e), el = pickAt(s); if (!el) return; if (el.type === "image") return cmd.focusImage(el); if (el.type === "pen" || app.focus) return; startEdit(el.id);
  });
  C.addEventListener("contextmenu", e => { e.preventDefault(); if (drag) cancel(); const s = pos(e), el = pickAt(s, true); last = { ...s, in: true }; if (el && !sel.has(el.id)) select([el.id]); else if (!el) select([]); openMenu(cmd.contextMenu(), e.clientX, e.clientY); });
  work.addEventListener("wheel", e => {
    if (e.target.closest("#topt,.dock,.strip")) return; e.preventDefault(); const s = pos(e), u = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1, dx = e.deltaX * u, dy = e.deltaY * u; render.stopFly();
    if (e.ctrlKey || e.metaKey) return render.zoomAt(s.x, s.y, Math.exp(-clamp(dy, -300, 300) * (Math.abs(dy) < 50 ? .01 : .0018)), Math.abs(dy) >= 50);
    if (e.shiftKey) return render.moveView({ x: view.x + (dx || dy) / view.z }); if (!pref.get("wheel", true)) return render.moveView({ x: view.x + dx / view.z, y: view.y + dy / view.z });
    render.zoomAt(s.x, s.y, Math.exp(-clamp(dy, -300, 300) * .0018), Math.abs(dy) >= 50);
  }, { passive: false });
  /* ミニマップ：押した所を画面の中央にする */
  $("#mini").addEventListener("pointerdown", e => { const m = $("#mini"); m.setPointerCapture(e.pointerId); const go = ev => { const r = m.getBoundingClientRect(), p = render.miniPoint(ev.clientX - r.left, ev.clientY - r.top), { W, H } = render.size(); if (p) render.moveView({ x: p.x - W / view.z / 2, y: p.y - H / view.z / 2 }); }; go(e); m.addEventListener("pointermove", go); m.addEventListener("lostpointercapture", () => m.removeEventListener("pointermove", go), { once: true }); });

  /* ---------- スポイト ---------- */
  const probe = document.createElement("canvas"), N = 11; probe.width = probe.height = N; const px = probe.getContext("2d", { willReadFrequently: true });
  function sample(s) { const { D } = render.size(), x = Math.floor(s.x * D) - (N >> 1), y = Math.floor(s.y * D) - (N >> 1); px.fillStyle = doc.bg; px.fillRect(0, 0, N, N); px.imageSmoothingEnabled = false; px.drawImage(render.sceneCanvas, x, y, N, N, 0, 0, N, N); const d = px.getImageData(N >> 1, N >> 1, 1, 1).data; return rgbHex(d[0], d[1], d[2]); }
  function loupe(s) {
    const e = hitTest(world(s), 0, true), id = e && e.type === "image" ? e.id : null; if (ov.exact !== id) { ov.exact = id; render.scene(); }
    const c = sample(s), L = $("#loupe"), k = $("canvas", L), x = k.getContext("2d"), { W, H } = render.size(); L.hidden = false; x.imageSmoothingEnabled = false; x.drawImage(probe, 0, 0, k.width, k.height); const u = k.width / N, m = (N >> 1) * u; x.lineWidth = 3; x.strokeStyle = render.color("bg"); x.strokeRect(m, m, u, u); x.lineWidth = 1; x.strokeStyle = render.color("ink"); x.strokeRect(m, m, u, u);
    $("i", L).style.background = c; $(".hx", L).textContent = c.toUpperCase(); $(".rg", L).textContent = rgbText(c); const w = L.offsetWidth, h2 = L.offsetHeight; L.style.left = (s.x + 20 + w > W ? s.x - w - 20 : s.x + 20) + "px"; L.style.top = clamp(s.y + 20 + h2 > H ? s.y - h2 - 20 : s.y + 20, 4, H - h2 - 4) + "px";
  }
  async function takeColor(s) {
    const c = sample(s); if (pick) { const f = pick; pick = null; f(c); setTool(prevTool); setTimeout(() => { app.picking = false; }, 0); return; }
    doc.colors = [c, ...doc.colors.filter(x => x !== c)].slice(0, 40); emit("colors"); (await copyText(c.toUpperCase())) ? toast(`${c.toUpperCase()} をコピーしました`) : toast("コピーできませんでした（ブラウザの許可を確認してください）", true);
  }
  function pickColor(f) { app.picking = true; if (app.tool !== "eyedrop") setTool("eyedrop"); pick = f; }

  /* ---------- 文字の入力 ---------- */
  const ta = $("#edit");
  function startEdit(id, fresh) {
    const e = byId(id); if (!e || e.lock || !["note", "text", "shape", "arrow", "frame"].includes(e.type)) return; select([id]); app.editing = { id, fresh, type: e.type }; ov.hideId = id; ta.hidden = false; ta.value = e.type === "frame" ? e.name : e.text; placeEdit(); render.scene(); ta.focus(); ta.select();
  }
  function placeEdit() {
    if (!app.editing) return; const e = byId(app.editing.id), st = ta.style; if (!e) return; const z = view.z; let x = 0, y = 0, w, H, p, fs = e.fs, al = e.align, rot = e.rot, k = z, color = e.color, font = FONTS[e.font], wt = e.bold ? 700 : 400, pre = false;
    if (e.type === "frame") { p = render.toScreen(e); p.y -= 23; w = Math.max(120, e.w * z); H = 22; k = 1; fs = 12; al = "left"; color = luma(doc.bg) > .45 ? INK : PAPER; font = FONTS.sans; rot = 0; pre = true; }
    else {
      const l = layout(e); H = l.h; if (e.type === "arrow") { const m = arrowGeo(e).mid; w = Math.max(l.w + 12, 60); p = render.toScreen({ x: m.x - w / 2, y: m.y - H / 2 }); al = "center"; rot = 0; pre = true; }
      else { if (e.type === "note") { x = y = NOTE_PAD; w = e.w - NOTE_PAD * 2; } else if (e.type === "text") { w = e.auto ? l.w + fs : e.w; if (e.auto) { pre = true; x = al === "center" ? -fs / 2 : al === "right" ? -fs : 0; } } else { w = textWidth(e); x = (e.w - w) / 2; y = shapeTextY(e, H); } p = render.toScreen(toWorld(e, x / e.w, y / e.h)); }
    }
    Object.assign(st, { width: w + "px", height: H + "px", font: `${wt} ${fs}px/${e.type === "frame" ? 1.8 : LH} ${font}`, textAlign: al, color, whiteSpace: pre ? "pre" : "pre-wrap", transform: `translate(${p.x}px,${p.y}px) rotate(${rot}deg) scale(${k})`, background: e.type === "arrow" ? doc.bg : "none" });
  }
  ta.addEventListener("input", () => { const id = app.editing.id, v = ta.value; if (app.editing.type === "frame") return; patch([id], e => fitText({ ...e, text: v })); placeEdit(); });
  ta.addEventListener("keydown", e => { if (e.isComposing) return; e.stopPropagation(); if (e.key === "Escape" || e.key === "Enter" && (e.ctrlKey || e.metaKey || app.editing.type === "frame")) { e.preventDefault(); endEdit(); } });
  ta.addEventListener("blur", () => endEdit());
  function endEdit() {
    const d = app.editing; if (!d) return; app.editing = null; ov.hideId = null; ta.hidden = true; const e = byId(d.id), v = ta.value.replace(/\s+$/, "");
    if (e) { if (d.type === "frame") { patch([d.id], { name: v.trim() || e.name }); commit("名前を変更"); } else if (d.type === "text" && !v) { removeEls([d.id]); d.fresh ? revert() : commit("削除"); } else { if (v !== e.text) patch([d.id], x => fitText({ ...x, text: v })); commit(d.fresh ? TYPE_NAME[d.type] : "文字の編集"); } } render.scene();
  }

  /* ---------- 複製・クリップボード ---------- */
  let clip = null, pasteN = 0;
  function cloneEls(L, dx, dy) {
    const m = new Map(L.map(e => [e.id, uid()])); return L.map(e => { const n = { ...e, id: m.get(e.id) }; if (e.type === "arrow") { const g = arrowGeo(e); for (const [k, p] of [["a", g.p0], ["b", g.p1]]) n[k] = e[k].id ? m.has(e[k].id) ? { ...e[k], id: m.get(e[k].id) } : { x: p.x, y: p.y } : e[k]; } return { ...n, ...moved(n, dx, dy) }; });
  }
  function duplicate() { const L = withChildren(selected()); if (!L.length) return; const c = cloneEls(L, 20, 20); addEls(c, "複製"); select(c.filter((_, i) => sel.has(L[i].id)).map(e => e.id)); }
  /* 端をつないだ相手が一緒に写されない矢印は、その場の座標に直してから入れる */
  function copyData() { const L = withChildren(selected()); if (!L.length) return null; return { app: "ideacanvas", els: cloneEls(L, 0, 0) }; }
  const typing = () => { const a = document.activeElement; return a && (a.matches("input:not([type=checkbox]):not([type=range]),textarea,select") || a.isContentEditable); };
  const free = () => doc && !app.home && !typing() && !$("dialog[open]");
  function onCopy(e, cut) { if (!free()) return; const d = copyData(); if (!d) return; const s = JSON.stringify(d), text = d.els.map(x => x.text).filter(Boolean).join("\n"); clip = { d, text }; pasteN = 0; e.preventDefault(); e.clipboardData.setData("application/x-ideacanvas", s); e.clipboardData.setData("text/plain", text || " "); if (cut) cmd.remove("切り取り"); }
  document.addEventListener("copy", e => onCopy(e)); document.addEventListener("cut", e => onCopy(e, true));
  const at = () => last.in ? world(last) : world({ x: render.size().W / 2, y: render.size().H / 2 });
  async function pasteEls(d) {
    let L = cleanEls(d && d.els); if (!L.length) return; const miss = await assets.need(L.filter(e => e.asset).map(e => e.asset)); L = L.filter(e => !e.asset || !miss.includes(e.asset)); if (!L.length) return toast("貼り付けできませんでした（元の画像が見つかりません）", true);
    const c = cloneInto(L), b = boundsOf2(c), p = at(), off = 20 * pasteN++, inside = overlap(b, render.viewRect()), dx = inside ? 20 + off : p.x - b.x - b.w / 2, dy = inside ? 20 + off : p.y - b.y - b.h / 2; const n = c.map(e => ({ ...e, ...moved(e, dx, dy) })); addEls(n, "貼り付け"); select(n.map(e => e.id));
  }
  function cloneInto(L) { const m = new Map(L.map(e => [e.id, uid()])); return L.map(e => { const n = { ...e, id: m.get(e.id) }; if (e.type === "arrow") for (const k of ["a", "b"]) if (e[k].id) n[k] = { ...e[k], id: m.get(e[k].id) }; return n; }); }
  /* まだ作品に入っていない要素の範囲。矢印は自由な端だけを数える */
  function boundsOf2(L) { return union(L.flatMap(e => e.type === "arrow" ? [e.a, e.b].filter(p => !p.id).map(p => ({ x: p.x, y: p.y, w: 0, h: 0 })) : [bounds(e)])) || { x: 0, y: 0, w: 0, h: 0 }; }
  function pasteText(t) { t = t.replace(/\r\n?/g, "\n").trim(); if (!t) return; if (/^\s*(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(t)) return addImages([new File([t], "貼り付け.svg", { type: "image/svg+xml" })], at()); const p = at(), long = t.length > 40 || t.includes("\n"); const e = fitText({ ...base("text", p.x, p.y, long ? 480 : 10, 10), ...textBase({ fs: opts.text.fs, color: opts.text.color ?? autoInk(), text: t.slice(0, 20000) }), auto: !long }); addEls([e], "貼り付け"); select([e.id]); }
  document.addEventListener("paste", e => {
    if (!free()) return; const c = e.clipboardData; e.preventDefault(); const own = c.getData("application/x-ideacanvas"); if (own) { try { return pasteEls(JSON.parse(own)); } catch (x) { return; } }
    const f = [...c.files]; if (f.length) return addImages(f, at()); pasteText(c.getData("text/plain"));
  });
  /* メニューからの貼り付け。このアプリで写したものか、ほかのアプリの画像・文字 */
  async function pasteMenu() {
    try { for (const i of await navigator.clipboard.read()) { const t = i.types.find(x => x.startsWith("image/")); if (t) return addImages([new File([await i.getType(t)], "貼り付け", { type: t })], at()); if (i.types.includes("text/plain")) { const s = await (await i.getType("text/plain")).text(); if (clip && (s === clip.text || s === " ")) return pasteEls(clip.d); if (s.trim()) return pasteText(s); } } if (clip) return pasteEls(clip.d); }
    catch (e) { if (clip) return pasteEls(clip.d); toast("貼り付けできませんでした（Ctrl+V を使ってください）".replace("Ctrl+V", keyLabel("Ctrl+V")), true); }
  }

  /* ---------- 画像の取り込み ---------- */
  async function addImages(files, p) {
    const img = files.filter(f => assets.typeOf(f)), bad0 = files.length - img.length, D = doc; if (!img.length) return toast("読み込めませんでした（対応する画像ではありません）", true); const busy = setTimeout(() => { $("#busy").hidden = false; }, 500), ok = []; let bad = bad0;
    /* 4 枚ずつ並行して読む。並ぶ順は選んだ順のまま */
    const got = Array(img.length); let next = 0; await Promise.all([0, 1, 2, 3].map(async () => { while (next < img.length && doc === D) { const i = next++; try { got[i] = await assets.add(img[i]); } catch (e) { bad++; } } }));
    clearTimeout(busy); $("#busy").hidden = true; if (doc !== D) return; ok.push(...got.filter(Boolean));
    try { await store.putAssets(ok); } catch (e) { cmd.saveFailed(); }
    if (ok.length) {
      const { W, H } = render.size(), n = ok.length; let S, G; if (n === 1) { const k = Math.min(1, W * .7 / view.z / ok[0].w, H * .7 / view.z / ok[0].h); S = [{ w: ok[0].w * k, h: ok[0].h * k }]; G = { at: [{ x: 0, y: 0 }], ...S[0] }; } else { const hh = Math.min(400, Math.max(...ok.map(r => r.h))); S = ok.map(r => ({ w: r.w * hh / r.h, h: hh })); G = flowPlaces(S); }
      const L = ok.map((r, i) => ({ ...base("image", p.x - G.w / 2 + G.at[i].x, p.y - G.h / 2 + G.at[i].y, S[i].w, S[i].h), name: "", asset: r.id, fx: false, fy: false, gray: false, bri: 0, con: 0 })).map((e, i) => ({ ...e, name: ok[i].name.replace(/\.[^.]+$/, "") }));
      addEls(L, "画像を読み込む"); setTool("select"); select(L.map(e => e.id)); const b = boundsOf(L); if (!inside(b, render.viewRect())) render.flyTo(render.fitView(b, view.z));
    }
    if (bad) toast(`${bad} 件を読み込めませんでした（対応する形式は PNG・JPEG・WebP・GIF・SVG です）`, true);
  }
  const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;

  /* ファイルは画面のどこに落としても受け取る */
  let depth = 0; const drop = $("#dropov"), has = e => e.dataTransfer && [...e.dataTransfer.types].some(t => t === "Files" || t === "text/uri-list");
  addEventListener("dragenter", e => { if (!has(e)) return; e.preventDefault(); depth++; if (app.home) $("#hdrop").classList.add("over"); else drop.hidden = false; });
  addEventListener("dragover", e => { if (has(e)) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } }); const leave = () => { depth = 0; drop.hidden = true; $("#hdrop").classList.remove("over"); }; addEventListener("dragleave", e => { if (has(e) && --depth <= 0) leave(); });
  addEventListener("drop", async e => {
    if (!has(e)) return; e.preventDefault(); leave(); if ($("dialog[open]")) return; const f = [...e.dataTransfer.files], html = e.dataTransfer.getData("text/html"), uri = e.dataTransfer.getData("text/uri-list"); const p = pos(e);
    const b = f.find(x => /\.ideacanvas$/i.test(x.name)); if (b) return cmd.openFile(b); if (app.home) { if (!f.length) return; await cmd.create(); return addImages(f, world({ x: render.size().W / 2, y: render.size().H / 2 })); } if (f.length) return addImages(f, world(p));
    const m = /<img[^>]+src="([^"]+)"/i.exec(html || ""), t = document.createElement("textarea"); t.innerHTML = m ? m[1] : uri || ""; const url = t.value.split("\n")[0]; if (!/^(https?|data):/.test(url)) return;
    try { const r = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer" }); const bl = await r.blob(); if (!r.ok || !bl.type.startsWith("image/")) throw 0; await addImages([new File([bl], decodeURIComponent(url.startsWith("data:") ? "画像" : url.split(/[?#]/)[0].split("/").pop() || "画像"), { type: bl.type })], world(p)); } catch (x) { toast("ページの画像を読み込めませんでした（画像をコピーして貼り付けてください）", true); }
  });

  /* ---------- キー ---------- */
  let nudged = false;
  addEventListener("keydown", e => {
    if (e.isComposing || app.home) { if (OPEN && !e.isComposing) menuKey(e); return; } if ($("dialog[open]")) return; if (menuKey(e)) return;
    if (e.key === "Escape") { if (app.tour) return app.tour(); if (drag) return cancel(); if (POP) { if (app.picking) return setTool(prevTool); return closePop(); } if (typing()) return document.activeElement.blur(); if (app.tool !== "select") return setTool("select"); if (sel.size) return select([]); if (app.focus) cmd.focus(false); return; }
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && !e.altKey) { const f = { s: () => cmd.save(), o: () => cmd.openDialog(), e: () => cmd.export() }[k]; if (f) { e.preventDefault(); return f(); } }
    if (typing() || !doc) return;
    if (mod) {
      const f = { z: e.shiftKey ? redo : undo, y: redo, a: () => select(els().filter(x => !x.lock && !x.hide).map(x => x.id)), d: duplicate, l: () => cmd.lock(), "]": () => order("up"), "[": () => order("down"), c: e.shiftKey ? exporter.copyPng : null }[k]; if (f) { e.preventDefault(); if (drag) cancel(); f(); } return;
    }
    if (e.altKey) return; if (e.code === "Space") { if (document.activeElement && document.activeElement.matches("button,[role=option]")) document.activeElement.blur(); e.preventDefault(); if (!space) { space = true; cursor(); } return; }
    if (e.shiftKey && /^Digit[012]$/.test(e.code)) { e.preventDefault(); return cmd[{ Digit0: "zoom100", Digit1: "zoomAll", Digit2: "zoomSel" }[e.code]](); }
    if (/^arrow/.test(k)) { const L = withChildren(selected()).filter(x => !x.lock); if (!L.length || document.activeElement.matches("[role=tab]")) return; e.preventDefault(); const d = e.shiftKey ? 10 : 1, dx = k === "arrowleft" ? -d : k === "arrowright" ? d : 0, dy = k === "arrowup" ? -d : k === "arrowdown" ? d : 0; patch(L.map(x => x.id), x => moved(x, dx, dy)); nudged = true; return; }
    if (k === "delete" || k === "backspace") { e.preventDefault(); return cmd.remove(); } if (e.key === "?") return cmd.keys(); if (e.repeat && !"[]".includes(k)) return; if (e.key === "Enter" && sel.size === 1 && document.activeElement === document.body) { e.preventDefault(); return startEdit([...sel][0]); }
    if (k === "[" || k === "]") { const t = app.tool; if (t === "pen") return setOpt("pen", { sw: clamp(opts.pen.sw + (k === "]" ? 1 : -1) * (opts.pen.sw >= 10 ? 2 : 1), 1, 200) }); return order(k === "]" ? "front" : "back"); }
    if (k === "m") return cmd.focus(!app.focus); if (k === "r" || k === "o") { opts.shape.kind = k === "r" ? "rect" : "ellipse"; pref.set("tools", opts); return setTool("shape"); } if (k === "e") return setTool("eraser");
    if (k === "i" && app.tool === "eyedrop") return setTool(prevTool); const t = TOOLS.find(x => x[2].toLowerCase() === k); if (t) setTool(t[0]);
  });
  addEventListener("keyup", e => { if (e.code === "Space") { space = false; cursor(last); } if (nudged && /^Arrow/.test(e.key)) { nudged = false; commit("移動"); } });
  addEventListener("blur", () => { space = false; if (nudged) { nudged = false; commit("移動"); } });

  onChange(k => { if (k === "view" || k === "els") placeEdit(); if (k === "doc") toolbar(); });
  /* ドックを作る */
  const T = $("#tools"); for (const [id, name, key] of TOOLS) { const b = h(`<button class="tool" type="button" data-tool="${id}" aria-pressed="false" aria-label="${name}" title="${name}（${key}）">${icon({ shape: "rect", pen: "brush", eyedrop: "eyedrop" }[id] || id)}</button>`); if (id === "shape") b.id = "toolShape"; b.addEventListener("click", () => { if (id === "eyedrop" && app.tool === "eyedrop") setTool(prevTool); else setTool(id); b.blur(); }); T.append(b); if (id === "hand" || id === "frame") T.append(h('<i class="tsep" aria-hidden="true"></i>')); }
  { const b = h(`<button class="tool" type="button" aria-label="画像を読み込む" title="画像を読み込む">${icon("image")}</button>`); b.addEventListener("click", () => cmd.pickImages()); T.append(b); }
  return { setTool, toolbar, startEdit, endEdit, cancel, duplicate, pasteMenu, addImages, pickColor, at, busy: () => !!drag || !!app.editing };
})();
