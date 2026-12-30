// 重い計算を、画面とは別の所で行う：ファイルの読み込み、文字の形、立体の組み合わせ、印刷前の検査、修復
import { KINDS } from './core/io.js';
import { nameOf } from './core/geo.js';
import { Refuse } from './core/doc.js';
import { openFont, fontName, textGeo } from './core/text.js';
import { inspect } from './core/check.js';
import { explode } from './core/print.js';
import { repair } from './core/repair.js';
const solid = async () => { const s = await import('./core/solid.js'); await s.ready(); return s; };
const fonts = new Map(), FILE = { gothic: 'BIZUDPGothic_400Regular', gothicb: 'BIZUDPGothic_700Bold', mincho: 'BIZUDPMincho_400Regular' };
async function font(id, data) { if (!fonts.has(id)) { if (!data) { if (!FILE[id]) throw new Refuse('この文字のフォントが、この端末にありません。フォントのファイルを読み込んでください'); let r; try { r = await fetch(new URL(`../vendor/fonts/${FILE[id]}.ttf`, import.meta.url)); } catch { } if (!r?.ok) throw new Refuse('書体を読み込めません。通信を確かめてください'); data = await r.arrayBuffer(); } fonts.set(id, openFont(data)); } return fonts.get(id); }
const JOB = {
  async import({ kind, name, data, opt, files }) { const r = KINDS[kind].read(data, name, kind === 'glb' || kind === 'gltf' ? new Map(files ?? []) : opt), names = new Map(), go = async l => { for (const n of l) { if (n.geo) { const k = await nameOf(n.geo); names.set(k, n.geo); n.geo = k; } await go(n.kids ?? []); } }; await go(r.nodes); return { ...r, geos: [...names] }; },
  async text({ font: id, data, p }) { const f = await font(id, data), r = await textGeo(f, p); return { name: await nameOf(r.geo), geo: r.geo, miss: r.miss }; },
  /* 立体の計算（WASM）は、使うときに読む */
  async bool({ op, list, gap, inv }) { const s = await solid(), r = s.bool(op, op === 'add' ? explode(list) : list, { gap, inv }); return { name: await nameOf(r.g), geo: r.g }; },
  /* 加工 1 つ分。{ g, err } を返す */
  async mod({ type, g, a }) { const M = await import('./core/mods.js'); if (!M.host.solid) await M.load(); return M.step(type, g, a); },
  async unwrap({ g }) { return (await import('./core/unwrap.js')).unwrap(g); },
  async svg({ text }) { return (await import('./core/svg.js')).outlineOf(text); },
  async gap({ a, b }) { const s = await solid(), far = 10; return s.minGap(a, b, far); },
  async check({ parts, opt }) { const r = inspect(parts, opt); if (r.closed && parts.length > 1 && r.issues.some(x => x.kind === 'overlap')) { const v = (await solid()).unionVolume(parts); if (v != null) r.volume = v * 1e9; } return r; },
  async repair({ list, opt }) { const out = []; for (const x of list) { const r = repair(x.g, x.m, opt, x.flip); out.push({ id: x.id, same: r.same, log: r.log, ...(r.same ? {} : { geo: r.g, name: await nameOf(r.g) }) }); } return out; },
  async font({ data }) { return { name: fontName(openFont(data)) }; },
};
onmessage = async ({ data: m }) => { try { postMessage({ id: m.id, ok: await JOB[m.job](m) }); } catch (e) { postMessage({ id: m.id, err: e.message, plain: e instanceof Refuse }); } };
