// 重い計算を、画面とは別の所で行う：ファイルの読み込みと、文字の形
import { KINDS } from './core/io.js';
import { nameOf } from './core/geo.js';
import { Refuse } from './core/doc.js';
import { openFont, fontName, textGeo } from './core/text.js';
const fonts = new Map(), FILE = { gothic: 'BIZUDPGothic_400Regular', gothicb: 'BIZUDPGothic_700Bold', mincho: 'BIZUDPMincho_400Regular' };
async function font(id, data) { if (!fonts.has(id)) { if (!data) { if (!FILE[id]) throw new Refuse('この文字のフォントが、この端末にありません。フォントのファイルを読み込んでください'); let r; try { r = await fetch(new URL(`../vendor/fonts/${FILE[id]}.ttf`, import.meta.url)); } catch { } if (!r?.ok) throw new Refuse('書体を読み込めません。通信を確かめてください'); data = await r.arrayBuffer(); } fonts.set(id, openFont(data)); } return fonts.get(id); }
const JOB = {
  async import({ kind, name, data, opt, files }) { const r = KINDS[kind].read(data, name, kind === 'glb' || kind === 'gltf' ? new Map(files ?? []) : opt), names = new Map(), go = async l => { for (const n of l) { if (n.geo) { const k = await nameOf(n.geo); names.set(k, n.geo); n.geo = k; } await go(n.kids ?? []); } }; await go(r.nodes); return { ...r, geos: [...names] }; },
  async text({ font: id, data, p }) { const f = await font(id, data), r = await textGeo(f, p); return { name: await nameOf(r.geo), geo: r.geo, miss: r.miss }; },
  async font({ data }) { return { name: fontName(openFont(data)) }; },
};
onmessage = async ({ data: m }) => { try { postMessage({ id: m.id, ok: await JOB[m.job](m) }); } catch (e) { postMessage({ id: m.id, err: e.message, plain: e instanceof Refuse }); } };
