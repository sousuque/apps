// キーとパネルのでたらめな操作を続けても壊れず、最初まで取り消せる。保存・複製・版の履歴でも内容が失われない
import { ready, score, menu, press, wait } from '../lib.mjs';
// ページの中で動く：キーを送り、パネルのボタンを押す
const storm = async (seed, set, steps) => {
  let s = seed; const R = n => (s = (s * 48271) % 2147483647) % n, pick = L => L[R(L.length)], bad = [];
  setKeys(set); LS.set('sections', Object.fromEntries(['p-gt', 'p-cross', 'p-art', 'p-line', 'p-dyn', 'p-bar', 'p-key', 'p-ts', 'i-lay', 'i-bar', 'i-text', 'i-note', 'i-mark'].map(k => [k, true]))); Object.assign(secOpen, LS.get('sections'));
  const cmds = [...new Set([...Object.keys(KEYMAPS[set]), ...Object.values(set === 'flat' ? KEYMODES : PADMODES).flatMap(x => Array.isArray(x) ? x : Object.values(x))])].filter(c => !/^(open|save|print|export|help|full|undo|redo|goBar|transpose|addPart|addBars|ts|record|recordSet|play|playFrom|resume|replay|playStart|loop|zoom|fit|scrollView|partView|panels|esc|mixer|tempo)/.test(c)).concat(['note:C', 'note:E', 'note:G', 'note:B', 'chord:E', 'chord:A', 'note:D', 'note:F', 'fret:3', 'fret:1', 'fret:0', 'fret:7', 'strDown', 'strUp', 'moveStrDown', 'voice2', 'voice3', 'tu3', 'tu5']);
  const check = what => { const A = attrs(E.S), ids = new Set(); E.S.measures.forEach((m, mi) => E.S.parts.forEach(p => m.st[p.id].forEach((c, si) => c.v.forEach((L, vi) => { if (!L) return; const t = L.reduce((a, e) => a + evTicks(e, A[mi].cap), 0); if (Math.abs(t - A[mi].cap) > .01) throw new Error(`${what}：${mi + 1} 小節 声部 ${vi + 1} の長さ ${t} ≠ ${A[mi].cap}`); for (const e of L) { if (ids.has(e.id)) throw new Error(what + '：番号の重複'); ids.add(e.id); } })))); };
  const first = JSON.stringify([E.S.measures, E.S.parts, E.S.spans]); let n = 0;
  for (let i = 0; i < steps; i++) {
    let what; const w = R(12); if (w < 8) { what = pick(cmds); runCmd(what); if (IN) { IN.box.value = pick(['ra', 'V7', '6 4', '']); closeInline(true); } } else if (w === 8) { const L = [...E.ix.map.values()], o = pick(L), z = E.ix.seq[o.k].slice(o.i, o.i + 1 + R(5)); if (E.input) setInput(false); setSel(z.map(o => ({ id: o.e.id }))); what = '選ぶ'; } else if (w === 9) { if (E.input) setInput(false); else { E.cur = { mi: R(E.S.measures.length), pi: 0, si: 0, vi: R(4), t: 0 }; setInput(true); } what = '入力'; }
    else { E.tab = 'marks'; if (w === 11) refreshRight(); else refreshLeft(true); const B = [...document.querySelectorAll(w === 11 ? '#rBody .chip,#rBody .mini .tool' : '#lBody .chip,#lBody .tool')].filter(b => !/その他|曲|流し込む/.test(b.textContent + (b.getAttribute('aria-label') || ''))), b = pick(B); what = 'ボタン ' + (b?.getAttribute('aria-label') || b?.textContent); b?.click(); if (IN) closeInline(true); }
    document.querySelectorAll('dialog[open]').forEach(d => d.close()); if (E.S.measures.length > 24) edit('減らす', S => deleteMeasures(S, 12, S.measures.length - 1)); check(`${i} 回目 ${what}`); n++; if (i % 25 === 24) await new Promise(r => setTimeout(r, 0));
  }
  const last = JSON.stringify([E.S.measures, E.S.parts, E.S.spans]), hp = E.hp; if (E.input) setInput(false); const deep = E.hist.length >= 200; for (let i = 0; i < hp; i++) undo(); const back = JSON.stringify([E.S.measures, E.S.parts, E.S.spans]); for (let i = 0; i < hp; i++) redo(); const again = JSON.stringify([E.S.measures, E.S.parts, E.S.spans]);
  return { n, hp, back: deep || back === first, again: again === last };
};
const make = p => score(p, () => { const S = newScore({ insts: ['piano', 'guitar', 'violin'], bars: 6 }); S.parts[1].tab = 2; writeNotes(S, 0, 0, 0, 0, 'c5/4 d5/4 e5/4 f5/4 | g5/1'); return S; });
export default {
  async でたらめな操作Flat式(R, open) { const p = await ready(open); for (const s of [11, 222, 3333]) { await make(p); const r = await p.ev(storm, s, 'flat', 150); R.is(`${s}：最初まで取り消せて、やり直すと戻る`, r.back && r.again, r); } await p.shot('fuzz-flat'); },
  async でたらめな操作Sibelius式(R, open) { const p = await ready(open); for (const s of [77, 888]) { await make(p); const r = await p.ev(storm, s, 'sibelius', 150); R.is(`${s}：最初まで取り消せて、やり直すと戻る`, r.back && r.again, r); } await p.shot('fuzz-sib'); },
  async 保存と複製と作品ファイル(R, open) {
    const p = await ready(open); await make(p); await p.ev(storm, 5151, 'flat', 120); const now = () => p.ev(() => JSON.stringify([E.S.measures, E.S.parts, E.S.spans, E.S.layout])), a = await now(), id = await p.ev(async () => { await storeNow(); await saving; return E.id; });
    await p.goto('/scorenoter/'); await p.ev(async id => { const d = await DB.get(id); openScore(checkScore(d.S), id); }, id); R.eq('自動保存から開き直しても同じ', await now(), a);
    await menu(p, 'ファイル', '保存'); await p.until(() => __made.length === 1); await p.ev(async () => { await loadFile(__made[0]); }); await wait(200); R.eq('作品ファイルから開いても同じ', await now(), a);
    await p.ev(async () => { await goHome(); }); const n = await p.ev(() => document.querySelectorAll('.rc').length); await press(p, '複製', '#hRecent'); await p.until(n => document.querySelectorAll('.rc').length === n + 1, n); await p.ev(async () => { const L = (await DB.list()).sort((a, b) => b.at - a.at); openScore(checkScore((await DB.get(L[0].id)).S), L[0].id); }); R.eq('複製しても同じ', await now(), a);
  },
};
