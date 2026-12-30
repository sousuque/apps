// 「印刷」の画面：検査とその結果、修復の見比べ、造形台、目安。立体の組み合わせの操作もここで行う
import * as U from './ui.js';
import { h, clamp } from './util.js';
import { ls } from './store.js';
import * as D from './core/doc.js';
import { G } from './core/doc.js';
import { KINDS, DEF } from './core/check.js';
import { FIX } from './core/repair.js';
import * as P from './core/print.js';
import * as M from './core/motion.js';
import { nameOf } from './core/geo.js';
import { RAD, isEmpty, sizeOf } from './core/math.js';
export const COLORS = { open: '#e5484d', edge: '#d6409f', flip: '#9a5cd0', cross: '#f76b15', size: '#e5484d', out: '#e5484d', float: '#7c8aa5', overlap: '#12a594', thin: '#e0a100', over: '#3e8ee8', small: '#46a758' };
const ROWS = 12, n3 = (v, d = 2) => String(+v.toFixed(d));
/** X は app.js のつなぎ：{ S, view, tools, commit, act, attempt, busy, job, num, refresh, show, preview, mode, toast, mobile } */
export function makePrint(X) {
  const { S, view, tools } = X, toast = X.toast, set = { wall: DEF.wall, angle: DEF.angle, bed: P.BEDS[0].size, beds: [], gap: 5, mat: 'PLA', fill: 20, fit: 0, keep: false, ...ls.get('print', {}) }, save = o => { Object.assign(set, o); ls.set('print', set); };
  let res = null, at = -1, running = false, seq = 0, timer = 0, last = 0, bad = '', key = null; // res は { doc, issues, volume, … }。at は選んでいる結果の番号
  const F = () => D.UNITS[S.doc.unit], len = v => `${n3(v / 1000 * F(), 3)} ${S.doc.unit}`, fresh = () => !!res && res.doc.objs === S.doc.objs && res.doc.root === S.doc.root && res.t === D.clock.t, shown = () => S.fix ? S.fix[S.fix.show === 'a' ? 'resA' : 'resB'] : fresh() ? res : null, name = i => S.doc.objs[i]?.name ?? '';

  /* ---------- 画面の切り替え ---------- */
  const marks = () => { const r = S.print ? shown() : null; view.setMarks(r ? r.issues.map(x => ({ ...x, color: COLORS[x.kind] })) : null, S.fix ? -1 : at); };
  function enter() { if (S.print) return; S.print = true; view.setBed(set.bed); X.mode(); if (!fresh()) run(); marks(); }
  function leave() { if (!S.print) return; if (S.fix) drop(); S.print = false; clearTimeout(timer); seq++; running = false; view.setBed(null); view.setMarks(null); X.mode(); }
  /* 作品が変わったとき。軽い作品なら、続けて検査し直す */
  function changed() { if (!S.print || S.fix) return; if (res && !fresh()) at = -1; marks(); clearTimeout(timer); if (!fresh() && !running && last < 1500) timer = setTimeout(() => { if (S.print && !S.fix && !fresh()) tools.op ? changed() : run(); }, 450); }
  const check = async doc => { await X.settle(doc); const t = D.clock.t, r = await X.job('check', { parts: P.partsOf(doc), opt: { wall: set.wall, angle: set.angle, bed: set.bed } }); return { ...r, doc, t }; };
  async function run() {
    if (!S.doc) return; clearTimeout(timer); const n = ++seq, doc = S.doc, t = performance.now(); at = -1; if (!P.partsOf(doc).length) { res = { doc, t: D.clock.t, issues: [], parts: [], volume: 0, area: 0, none: true }; running = false; marks(); X.refresh(); return; } running = true; bad = ''; X.refresh();
    try { const r = await check(doc); last = performance.now() - t; if (n !== seq) return; res = r; } catch (e) { console.error(e); if (n !== seq) return; res = null; bad = e.message; } running = false; marks(); X.refresh(); if (S.print && !S.fix && res && !fresh()) changed();
  }
  /** 結果を選び、その場所へ視点を移す */
  function go(i) {
    const r = shown(), x = r?.issues[i]; if (!x) return; at = i; X.select(x.ids.filter(k => S.doc.objs[k])); marks(); const s = Math.max(.004, Math.hypot(...sizeOf(x.box)) / 2), to = { target: view.cam.target.clone().set(...x.at), dist: s * 4.2 }; if (Math.hypot(...sizeOf(x.box)) > .03) to.target.set(...[0, 1, 2].map(k => (x.box.min[k] + x.box.max[k]) / 2)); const n = x.dir, l = n && Math.hypot(...n); if (l > 1e-6) { const p = clamp(Math.asin(clamp(n[2] / l, -1, 1)) / RAD, -70, 70) * RAD, flat = Math.hypot(n[0], n[1]) / l; to.pitch = Math.abs(p) < 12 * RAD ? 12 * RAD : p; if (flat > .2) to.yaw = Math.atan2(n[1], n[0]) + .35; } view.go(to); X.mobile(); X.refresh();
  }

  /* ---------- 立体の組み合わせ ---------- */
  const OPN = { add: '足す', cut: '引く', and: '重なりだけ残す' };
  async function bool(op) {
    if (tools.op || S.fix) return; X.leaveEdit(); const doc = S.doc; if (await X.busy('', async () => { await X.settle(doc); return true; }) !== true) return; const j = X.attempt(() => P.boolJob(doc, S.sel, op)); if (!j) return; const gap = op === 'cut' ? set.fit / 1000 : 0;
    await X.busy('立体を計算しています…', async () => { const r = await X.job('bool', { op, list: j.list, gap, inv: j.inv }); if (S.doc !== doc) { toast('計算の間に作品が変わったので、取りやめました', true); return; } G.set(r.name, r.geo); const [d, sel] = P.boolApply(doc, j, r.name, op === 'cut' && set.keep); X.commit(OPN[op], d, sel); });
  }
  const measure = () => X.busy('測っています…', async () => { const l = P.partsOf(S.doc, S.sel); if (l.length !== 2) throw new D.Refuse('形のある物を 2 つ選んでください'); const g = await X.job('gap', { a: l[0], b: l[1] }); toast(g > 0 ? `いちばん近い所の隙間は ${len(g * 1000)} です` : '触れているか、重なっています'); });
  async function split() { X.leaveEdit(); const doc = S.doc, id = S.sel.at(-1), g = D.baseOf(doc.objs[id] ?? {}) && D.geoOf(doc.objs[id], doc); if (!g) { toast('形のある物を選んでください', true); return; } if (D.locked(doc, id)) { toast('固定されています', true); return; } await X.busy('分けています…', async () => { await X.settle(doc); const L = P.shells(D.geoOf(doc.objs[id], doc)); if (L.length < 2) throw new D.Refuse('離れた部品はありません'); if (L.length > 500) throw new D.Refuse('部品が多すぎます'); const k = []; for (const x of L) { const n = await nameOf(x); G.set(n, x); k.push(n); } if (S.doc !== doc) return; let d = D.edit(doc, (_, own) => { const o = own(id); delete o.shape; delete o.mods; delete o.outline; o.mesh = k[0]; }); const more = []; for (const m of k.slice(1)) { const o = { ...d.objs[id], id: D.uid(), name: D.freeName(d, doc.objs[id].name), kids: [], mesh: m }; d = D.addTo(d, [o], [o.id], o.parent); more.push(o.id); } X.commit('離れた部品を分ける', d, [id, ...more]); }); }
  const btn = (t, f, o = {}) => h('button', { class: 'btn sm' + (o.pri ? ' pri' : ''), type: 'button', disabled: o.off || null, title: o.title, onclick: f }, t);
  /** 組み合わせの欄。use は、欄を覚えて要素の並びを返す関数 */
  function boolSection(use) {
    const n = S.sel.length, b = S.sel.at(-1), one = n === 2 ? `「${name(S.sel[0])}」` : `ほかの ${n - 1} 個`;
    return U.section('bool', '立体の組み合わせ', 'Boolean', n < 2 ? [h('p', { class: 'hint', style: 'margin-top:0' }, '2 つ以上の物を選ぶと、足す・引く・重なりだけ残すができます。'), n ? h('div', { class: 'row', style: 'margin-top:10px' }, btn('中で重なった部品を 1 つにする', () => bool('add'))) : null].filter(Boolean) : [h('div', { class: 'row' }, btn('足す', () => bool('add')), btn('引く', () => bool('cut')), btn('重なりだけ残す', () => bool('and'))), h('p', { class: 'hint' }, `「引く」では、最後に選んだ「${name(b)}」を残し、${one}の形をくり抜きます。`), n === 2 ? h('div', { class: 'row', style: 'margin-top:8px' }, btn('残すほうを入れ替える', () => X.select([...S.sel].reverse())), btn('隙間を測る', measure)) : null,
      h('div', { class: 'g2', style: 'margin-top:12px' }, use(X.num({ label: 'はめ合いの隙間', unit: 'mm', dec: 3, step: .05, get: () => set.fit, set: v => save({ fit: clamp(v, 0, 50) }) }))), ...use(U.check({ label: '引いた物も残す', get: () => set.keep, set: v => save({ keep: v }) })), h('p', { class: 'hint' }, '隙間は「引く」のとき、くり抜く形のまわりに空ける片側の幅です。差し込む部品では、0.1〜0.3 mm がよく使われます。')].filter(Boolean), true);
  }

  /* ---------- 修復。結果を見比べてから決める ---------- */
  async function repair() {
    if (tools.op || S.fix) return; const o = { ...FIX, ...ls.get('fix', {}) }, sel = P.leaves(S.doc, S.sel); let only = sel.length ? 'sel' : 'all'; const f = { near: X.num({ label: 'まとめる距離', unit: 'mm', dec: 4, step: .01, get: () => o.near, set: v => { o.near = clamp(v, 0, 5); } }), hole: X.num({ label: 'ふさぐ穴の大きさ', unit: 'mm', dec: 2, get: () => o.hole, set: v => { o.hole = clamp(v, 0, 1e5); } }) }, ck = (k, t) => U.check({ label: t, get: () => o[k], set: v => { o[k] = v; } }).el;
    const ok = await U.dialog({ title: '修復', cls: 'confirm', body: [U.chips({ label: '範囲', opts: [['all', 'すべての物'], ['sel', '選んだ物だけ']], get: () => only, set: v => { only = v; }, off: v => v === 'sel' && !sel.length ? '物を選んでいません' : '' }).el, ck('merge', '重なった頂点をまとめる'), h('div', { class: 'g2 in1' }, f.near.el), ck('turn', '面の向きをそろえる'), ck('fill', '小さな穴をふさぐ'), h('div', { class: 'g2 in1' }, f.hole.el), h('p', { class: 'hint' }, 'これより大きな穴は、わざと開けた所かもしれないので残します。直したあとの形を見比べてから、決められます。')], acts: [{ ...U.cancelAct }, { label: '直してみる', cls: 'pri', value: true }] }); if (!ok) return; ls.set('fix', o);
    const before = S.doc, ids = (only === 'sel' ? sel : P.leaves(before, before.root)).filter(i => !D.locked(before, i)); if (!ids.length) { toast('直せる物がありません', true); return; }
    await X.busy('直しています…', async () => { await X.settle(before);
      const L = await X.job('repair', { list: ids.map(i => P.partOf(before, i)), opt: o }), hit = L.filter(x => !x.same), left = L.reduce((s, x) => s + x.log.left, 0); if (S.doc !== before) return; if (!hit.length) { toast(left ? '直せる所はありませんでした。大きな穴が残っています。「ふさぐ穴の大きさ」を大きくすると、ふさげることがあります' : '直す所はありませんでした'); return; }
      for (const x of hit) G.set(x.name, x.geo); const after = D.edit(before, (_, own) => { for (const x of hit) { const q = own(x.id); delete q.shape; delete q.mods; delete q.outline; q.mesh = x.name; } }), resA = fresh() ? res : await check(before), resB = await check(after); if (S.doc !== before) return; const log = { merged: 0, removed: 0, turned: 0, filled: 0, joined: 0, left: 0 }; for (const x of L) for (const k in log) log[k] += x.log[k];
      seq++; running = false; clearTimeout(timer); S.fix = { before, after, resA, resB, log, show: 'b' }; if (!S.print) { S.print = true; view.setBed(set.bed); X.mode(); } flipTo('b');
    });
  }
  const flipTo = k => { S.fix.show = k; X.preview(k === 'a' ? S.fix.before : S.fix.after); marks(); X.refresh(); };
  function drop() { const f = S.fix; if (!f) return; S.fix = null; res = f.resA; at = -1; X.preview(f.before); marks(); X.refresh(); }
  function keep() { const f = S.fix; if (!f) return; S.fix = null; X.preview(f.before); res = f.resB; at = -1; X.commit('修復', f.after); marks(); X.refresh(); }

  /* ---------- 造形台 ---------- */
  const bedSet = size => { save({ bed: size.map(v => clamp(v, 10, 5000)) }); if (S.print) view.setBed(set.bed); if (S.doc) run(); };
  const floor = () => X.act('造形台に付ける', () => D.toFloor(S.doc, S.sel.length ? S.sel : S.doc.root)), arrange = () => X.act('造形台に並べる', () => { const [d, out] = P.arrange(S.doc, S.doc.root.filter(i => !D.hidden(S.doc, i)), set.bed, set.gap / 1000); if (out.length) toast(`${out.length} 個は載りきらないので、台の右に置きました`, true); return d; });
  /** 画面で押した面を下にして置く */
  function lay(p) { const t = view.pick(p.x, p.y); if (!t) return; let id = t.id; for (let q = S.doc.objs[id].parent; q; q = S.doc.objs[q].parent) id = q; X.act('面を下にして置く', () => [P.lay(S.doc, id, t.normal.toArray()), [id]]); }
  async function nameBed() { const v = await U.ask('造形台を登録', '名前（印刷機の名前など）', '', '登録する'); if (!v) return; save({ beds: [...set.beds.filter(b => b.name !== v), { name: v.slice(0, 60), size: set.bed }] }); toast(`「${v}」を登録しました`); key = null; X.refresh(); }

  /* ---------- 欄 ---------- */
  const text = x => { const n = x.ids.map(name).join('・'); return { open: () => x.count > 1 ? `辺 ${x.count}` : '', edge: () => x.point ? '1 点だけでつながる' : `辺 ${x.count}`, flip: () => x.all ? '全体が裏返し' : `面 ${x.count}`, thin: () => `最小 ${n3(x.value)} mm`, over: () => `${n3(x.value, 0)}°　${n3(x.area, 0)} mm²`, small: () => `${n3(x.value)} mm`, size: () => x.size?.map(v => n3(v, 1)).join(' × '), out: () => x.below ? '台より下' : '', float: () => `${n3(x.value)} mm 上`, overlap: () => '', cross: () => '' }[x.kind]() + '　' + n; }, line = x => text(x).trim();
  function list(r) {
    const by = new Map(); r.issues.forEach((x, i) => (by.get(x.kind) ?? by.set(x.kind, []).get(x.kind)).push([x, i])); const out = []; for (const [k, l] of by) { out.push(h('div', { class: 'ck' }, h('i', { style: 'background:' + COLORS[k] }), h('b', {}, KINDS[k][0]), h('small', {}, l.length)), h('p', { class: 'hint ckd' }, KINDS[k][2])); for (const [x, i] of l.slice(0, ROWS)) out.push(h('button', { type: 'button', class: 'cki', 'aria-pressed': String(i === at), onclick: () => go(i) }, line(x))); if (l.length > ROWS) out.push(h('p', { class: 'hint ckd' }, `ほか ${l.length - ROWS} 件`)); } return out;
  }
  function state() { if (running) return '検査しています…'; if (bad) return '検査できませんでした：' + bad; if (!res) return ''; if (!fresh()) return '形が変わりました。もう一度検査してください。'; if (res.none) return '印刷する物がありません。'; const hard = res.issues.filter(x => KINDS[x.kind][1] === 2).length, soft = res.issues.length - hard; return !res.issues.length ? '問題は見つかりませんでした。' : [hard && `直す所が ${hard} 件`, soft && `注意が ${soft} 件`].filter(Boolean).join('、') + 'あります。押すと、その場所へ移ります。'; }
  /** 欄を作る。put(要素, 欄の並び) */
  function panel(put) {
    const k = [D.clock.t, S.doc.objs, S.doc.root, S.doc.unit, S.sel.join(), res, at, running, bad, S.fix, S.fix?.show, set.bed.join(), set.beds.length, set.mat, set.fill]; if (key && k.every((v, i) => v === key[i])) return; key = k; const fields = [], use = l => { fields.push(...[l].flat()); return [l].flat().map(f => f.el); }, out = [];
    if (S.fix) { const f = S.fix, c = r => { const m = {}; for (const x of r.issues) m[x.kind] = (m[x.kind] ?? 0) + 1; return m; }, a = c(f.resA), b = c(f.resB), L = f.log, did = [L.merged && `頂点を ${L.merged} 個まとめた`, L.joined && `辺の途中を ${L.joined} か所つないだ`, L.turned && `面を ${L.turned} 枚裏返した`, L.filled && `穴を ${L.filled} か所ふさいだ`, L.removed && `余分な面を ${L.removed} 枚除いた`, L.left && `開いた辺が ${L.left} 本残っている`].filter(Boolean);
      put([h('div', { style: 'padding-top:14px' }, ...use(U.chips({ label: '見比べる', opts: [['a', '直す前'], ['b', '直した後']], get: () => S.fix?.show, set: flipTo })), h('p', { class: 'sub' }, '行ったこと'), h('ul', { class: 'did' }, did.map(t => h('li', {}, t))), h('table', { class: 'cmp' }, h('tbody', {}, h('tr', {}, h('th', {}, '見つかった問題'), h('th', {}, '前'), h('th', {}, '後')), Object.keys(KINDS).filter(k => a[k] || b[k]).map(k => h('tr', { class: (b[k] ?? 0) < (a[k] ?? 0) ? 'less' : (b[k] ?? 0) > (a[k] ?? 0) ? 'more' : '' }, h('td', {}, KINDS[k][0]), h('td', {}, a[k] ?? 0), h('td', {}, b[k] ?? 0))))), h('div', { class: 'row', style: 'margin-top:16px' }, btn('この形にする', keep, { pri: true }), btn('やめる', drop)))], fields); return; }
    if (M.moving(S.doc)) { const a = M.animOf(S.doc); out.push(U.section('ptime', '時刻', 'Time', [h('p', { class: 'hint', style: 'margin-top:0' }, '動きのある作品です。ここで選んだ時刻の形を、検査して書き出します。'), ...use(U.slider({ label: '時刻', min: 0, max: +(a.len / 1000).toFixed(2), step: .01, def: 0, unit: '秒', get: () => +(D.clock.t / 1000).toFixed(2), set: (v, ok) => { X.seek(v * 1000); if (ok) X.refresh(); } }))], true)); } const r = fresh() ? res : null, box = D.worldBox(S.doc, S.doc.root); out.push(U.section('pchk', '検査', 'Check', [h('p', { class: 'note cks', role: 'status' }, state()), h('div', { class: 'row', style: 'margin:10px 0' }, btn('検査する', run, { off: running }), btn('修復…', repair, { off: !S.doc.root.length })), ...(r ? list(r) : []), h('div', { class: 'g2', style: 'margin-top:14px' }, use([X.num({ label: '薄い壁', unit: 'mm未満', dec: 3, step: .1, get: () => set.wall, set: v => { save({ wall: clamp(v, 0, 50) }); run(); } }), X.num({ label: '張り出し', unit: '°超', dec: 1, step: 5, get: () => set.angle, set: v => { save({ angle: clamp(v, 0, 89) }); run(); } })])), h('p', { class: 'hint' }, '張り出しは、まっすぐな壁を 0°、水平な天井を 90° として測ります。')], true));
    const den = P.MATERIALS.find(m => m[0] === set.mat)?.[1] ?? 1.24, g = v => n3(v / 1000 * den, v / 1000 * den < 10 ? 2 : 1) + ' g'; out.push(U.section('pest', '目安', 'Estimate', [h('p', { class: 'kvp', id: 'pest' }, r && !r.none ? [`大きさ　${sizeOf(box).map(v => n3(v * F(), 2)).join(' × ')} ${S.doc.unit}`, `体積　${n3(r.volume / 1000, 3)} cm³${r.closed ? '' : '（閉じていない物があるため、正しくないことがあります）'}`, `重さ　${g(P.used(r.volume, r.area, set.fill / 100))}（中まで詰めると ${g(r.volume)}）`].join('\n') : '検査すると出ます。'), ...use([U.select({ label: '材料', opts: P.MATERIALS.map(([m, d]) => [m, `${m}（${d} g/cm³）`]), get: () => set.mat, set: v => { save({ mat: v }); X.refresh(); } }), U.slider({ label: '中の密度', min: 0, max: 100, def: 20, unit: '%', get: () => set.fill, set: (v, done) => { save({ fill: v }); if (done) X.refresh(); } })]), h('p', { class: 'hint' }, 'まわりの 1.2 mm は詰まっているとみなした、おおよその重さです。支えの分は入りません。')], true));
    const beds = [...P.BEDS, ...set.beds], cur = beds.findIndex(b => b.size.join() === set.bed.join()), mine = cur >= P.BEDS.length ? beds[cur] : null; out.push(U.section('pbed', '造形台', 'Bed', [...use(U.select({ label: '大きさ', opts: [...beds.map((b, i) => [String(i), `${b.name}（${b.size.join('×')}）`]), ...(cur < 0 ? [['-1', '登録していない大きさ']] : [])], get: () => String(cur), set: v => { if (+v >= 0) bedSet(beds[+v].size); } })), h('div', { class: 'g3 lbl' }, use(['幅', '奥行き', '高さ'].map((n, i) => X.num({ label: n, cls: 'ax' + i, unit: 'mm', dec: 1, get: () => set.bed[i], set: v => bedSet(set.bed.map((x, j) => j === i ? v : x)) })))), h('div', { class: 'row', style: 'margin-top:10px' }, cur < 0 ? btn('この大きさを登録…', nameBed) : mine ? btn('登録を消す', () => { save({ beds: set.beds.filter(b => b !== mine) }); X.refresh(); }) : null), h('div', { class: 'row', style: 'margin-top:14px' }, btn(S.sel.length ? '選んだ物を台に付ける' : 'すべて台に付ける', floor), btn('並べる', arrange), btn('面を下にする', () => X.setTool('lay'), { title: '押した面を下にして、台に置く' })), h('div', { class: 'g2', style: 'margin-top:10px' }, use(X.num({ label: '並べる間隔', unit: 'mm', dec: 1, get: () => set.gap, set: v => save({ gap: clamp(v, 0, 500) }) })))], true));
    out.push(boolSection(use)); put(out, fields);
  }
  const over = view.onOverlay; view.onOverlay = c => { over?.(c); const x = S.print && !S.fix && fresh() ? res.issues[at] : null; if (!x) return; const p = view.project(x.at); if (!p.front) return; c.save(); c.strokeStyle = view.col.bg; c.lineWidth = 5; c.beginPath(); c.arc(p.x, p.y, 15, 0, 7); c.stroke(); c.strokeStyle = COLORS[x.kind]; c.lineWidth = 2.5; c.stroke(); c.restore(); };
  return { set, enter, leave, changed, run, go, bool, split, boolSection, repair, keep, drop, floor, arrange, lay, panel, measure, forget: () => { key = null; }, reset: () => { res = null; at = -1; last = 0; key = null; }, get res() { return res; }, get running() { return running; }, get hard() { return fresh() ? res.issues.filter(x => KINDS[x.kind][1] === 2).length : 0; } };
}
