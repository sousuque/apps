// 「加工」の欄：並びを見せ、足す・値を変える・順番を変える・止める・確定する。重い計算は Worker に頼む
import * as U from './ui.js';
import { h, icon } from './util.js';
import * as D from './core/doc.js';
import { G } from './core/doc.js';
import * as A from './core/mods.js';
import { builds } from './core/motion.js';
import { finish } from './core/print.js';
import { nameOf } from './core/geo.js';
/** X は app.js のつなぎ：{ S, act, job, busy, num, toast, commit, redraw（形だけ描き直す） } */
export function makeMods(X) {
  const { S, act } = X; let running = null, next = new Map(), bell = [];
  const ring = () => { const l = bell; bell = []; for (const f of l) f(); };
  /* 1 つずつ計算する。同じ物への新しい頼みが来たら、古いものは捨てる */
  const pump = async () => { if (running || !next.size) return; const [id, q] = next.entries().next().value; next.delete(id); running = q; try { A.fulfil(q.key, await X.job('mod', { type: q.type, g: q.g, a: q.a })); } catch (e) { console.warn(e); A.fulfil(q.key, { g: q.g, err: 'できませんでした：' + e.message }); } running = null; ring(); X.redraw(); pump(); };
  Object.assign(A.host, { defer: true, ask: (key, type, g, a, id) => { const old = next.get(id); if (old) A.forget(old.key); next.set(id, { key, type, g, a }); queueMicrotask(pump); }, need: () => { A.host.loading ??= A.load().then(() => { ring(); X.redraw(); }).catch(e => { A.host.loading = null; console.warn(e); X.toast('立体の計算の部品を読み込めません。通信を確かめてください', true); }); } });
  /** すべての加工ができあがるまで待つ。書き出し・検査・描画の前に呼ぶ */
  async function settle(d) { const L = Object.values(d.objs).filter(o => o.mods?.some(m => m.on)); if (!L.length) return; for (let i = 0; i < 400; i++) { for (const o of L) D.geoOf(o, d); if (!A.pending()) return; await new Promise(r => { bell.push(r); setTimeout(r, 1000); }); } throw new D.Refuse('加工の計算が終わりません。細かさを下げてください'); }
  const list = id => S.doc.objs[id]?.mods ?? [], errs = id => { const o = S.doc.objs[id], b = o && D.baseOf(o); return b && o.mods ? A.run(o, b, S.doc) : { errs: new Map() }; };
  function add(id, type) { act(A.MODS[type].name + 'を足す', () => { const o = S.doc.objs[id]; if (list(id).length >= A.MAXMODS) throw new D.Refuse('加工は ' + A.MAXMODS + ' 個までです'); const m = A.newMod(type, o, S.doc); let d = S.doc; if ('ref' in A.MODS[type].p) { const c = partners(id, A.MODS[type].p.ref.want); const pick = c.find(x => S.sel.includes(x.id)) ?? (c.length === 1 ? c[0] : null); if (pick) { m.ref = pick.id; if (type === 'bool') d = D.setField(d, [pick.id], 'ghost', true); } } return [A.setMods(d, id, l => [...l, m]), [id]]; }); }
  const partners = (id, want) => Object.values(S.doc.objs).filter(o => o.id !== id && (want === 'line' ? o.line : D.baseOf(o) && !builds(S.doc, o.id, id))), move = (id, i, n) => act('加工の順番を変える', () => A.setMods(S.doc, id, l => { const [m] = l.splice(i, 1); l.splice(i + n, 0, m); return l; }));
  const fix = (id, upto) => X.busy('加工を形に反映しています…', async () => { const doc = S.doc; await settle(doc); const f = finish(doc, id, upto), k = await nameOf(f.geo); if (S.doc !== doc) return; G.set(k, f.geo); X.commit('加工を確定', f.apply(k), S.sel); });
  /** 並びの形が変わったか（欄を作り直すかどうか）を見るための文字列 */
  const sign = o => o?.mods ? JSON.stringify([o.mods.map(m => [m.id, m.type, m.on, ...Object.entries(A.MODS[m.type].p).filter(([, p]) => !A.isTimed(p)).map(([k]) => m[k])]), [...errs(o.id).errs], errs(o.id).late]) : '';
  function section(use, id) {
    const o = S.doc.objs[id], E = errs(id), ib = (t, ic, f, off) => h('button', { type: 'button', class: 'ib sm', title: t, 'aria-label': t, disabled: off || null, onclick: f, html: ic.length < 3 ? null : icon(ic) }, ic.length < 3 ? ic : null), L = list(id), out = L.map((m, i) => {
      const def = A.MODS[m.type], get = k => () => { const q = list(id).find(x => x.id === m.id); return q ? A.pv(q, k) : null; }, set = (k, l) => v => act(`${def.name}：${l}を変える`, () => A.setMod(S.doc, id, m.id, k, v), 'mod' + m.id + k), f = Object.entries(def.p).filter(([k]) => m.type !== 'array' || (m.way === 'ring' ? !['x', 'y', 'z'].includes(k) : !['r', 'a'].includes(k))).filter(([k]) => k !== 'gap' || (m.op ?? 'cut') === 'cut'), nums = f.filter(([, p]) => A.isTimed(p)), rest = f.filter(([, p]) => !A.isTimed(p));
      return h('div', { class: 'md' + (m.on ? '' : ' off'), 'data-mod': m.type }, h('div', { class: 'mdh' }, ib(m.on ? '止める' : '効かせる', m.on ? 'eye' : 'noeye', () => act(m.on ? '加工を止める' : '加工を効かせる', () => A.setMod(S.doc, id, m.id, 'on', !m.on))), h('b', { title: def.note }, def.name), ib('上へ', '↑', () => move(id, i, -1), !i), ib('下へ', '↓', () => move(id, i, 1), i === L.length - 1), ib('ここまで確定する（元の形に反映する）', '✓', () => fix(id, i + 1)), ib('消す', '×', () => act('加工を消す', () => A.setMods(S.doc, id, l => l.filter(x => x.id !== m.id))))),
        E.errs.get(m.id) ? h('p', { class: 'warn', role: 'status' }, E.errs.get(m.id)) : null, ...rest.map(([k, p]) => p.kind === 'bool' ? use(U.check({ label: p.label, get: get(k), set: set(k, p.label) })) : p.kind === 'pick' ? use(U.select({ label: p.label, opts: p.opts, get: get(k), set: set(k, p.label) })) : use(U.select({ label: p.label, opts: [['', '（選んでください）'], ...partners(id, p.want).map(x => [x.id, x.name])], get: () => list(id).find(x => x.id === m.id)?.[k] ?? '', set: v => act('相手を変える', () => { let d = A.setMods(S.doc, id, l => l.map(x => { if (x.id !== m.id) return x; const { [k]: _, ...q } = x; return v ? { ...q, [k]: v } : q; })); if (v && p.want === 'geo') d = D.setField(d, [v], 'ghost', true); return d; }) }))), nums.length ? h('div', { class: 'g2' }, use(nums.map(([k, p]) => X.num({ label: p.label, ...(p.kind === 'len' ? { k: X.unit, unit: () => S.doc.unit, dec: 3 } : p.kind === 'deg' ? { unit: '°', dec: 2, step: 5 } : p.kind === 'num' ? { dec: 3, step: .1 } : { dec: 0 }), get: get(k), set: set(k, p.label) })))) : null);
    });
    const pick = h('select', { class: 'sel', 'aria-label': '加工を足す' }, h('option', { value: '' }, '加工を足す…'), Object.entries(A.MODS).map(([k, m]) => h('option', { value: k, title: m.note }, m.name))); pick.addEventListener('change', () => { if (pick.value) add(id, pick.value); pick.value = ''; });
    return U.section('mods', '加工', 'Modifiers', [E.late ? h('p', { class: 'hint', role: 'status', style: 'margin-top:0' }, '計算しています…') : null, ...out, pick, h('p', { class: 'hint' }, L.length ? '上から順に効きます。元の形は残っているので、いつでも値を変えたり消したりできます。' : '元の形を残したまま、丸みを付ける・並べる・くり抜くなどができます。値は後から変えられます。')].filter(Boolean), L.length > 0);
  }
  return { section, sign, settle, add, fix, partners };
}
