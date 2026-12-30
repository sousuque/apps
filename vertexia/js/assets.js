// 作品が使う大きなデータ：形（G）と、画像（I）。どちらも中身のハッシュを名前にして、端末の同じ置き場（geos）と作品ファイルに入れる
import { G, Refuse, meshesOf } from './core/doc.js';
import { imagesOf, readHDR, bumpToNormal, lin } from './core/look.js';
import { pack, unpack } from './core/geo.js';
/** 名前 → { bytes, type }。元のファイルのまま持つ */
export const I = new Map();
export const TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/vnd.radiance': 'hdr' };
const kindOf = b => { const u = new Uint8Array(b, 0, Math.min(12, b.byteLength)), s = String.fromCharCode(...u); return s.startsWith('\x89PNG') ? 'image/png' : u[0] === 0xff && u[1] === 0xd8 ? 'image/jpeg' : s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP' ? 'image/webp' : s.startsWith('#?') ? 'image/vnd.radiance' : null; };
const hash = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b), 0, 16)].map(x => x.toString(16).padStart(2, '0')).join('');
export const assetsOf = d => [...meshesOf(d), ...imagesOf(d)], raw = id => I.has(id) ? I.get(id).bytes : pack(G.get(id)), has = id => G.has(id) || I.has(id);
/** 画像を覚えて、名前を返す。読めないものは断る */
export async function addImage(bytes) { const type = kindOf(bytes); if (!type) throw new Refuse('使える画像は PNG・JPEG・WebP・HDR です'); if (type.endsWith('radiance')) { try { readHDR(bytes); } catch (e) { throw new Refuse(e.message); } } else { let b; try { b = await createImageBitmap(new Blob([bytes], { type })); } catch { throw new Refuse('画像として読めません。ファイルが壊れている可能性があります'); } b.close(); } const id = await hash(bytes); I.set(id, { bytes, type }); return id; }
/** 作品に要るもので、まだ手元にないものを get(名前) で読む。形がなければ断る。画像がなければ、使わない形に直す（戻り値の miss） */
export async function fill(d, get, check = false) { const miss = []; for (const k of meshesOf(d)) if (!G.has(k)) { const b = await get(k, 'geo'); if (!b) throw new Refuse('形のデータが見つかりません'); let g; try { g = unpack(b); } catch { throw new Refuse('形のデータが壊れています'); } if (check && await hash(pack(g)) !== k) throw new Refuse('形のデータが壊れています'); G.set(k, g); } for (const k of imagesOf(d)) if (!I.has(k)) { const b = await get(k, 'img'), type = b && kindOf(b); if (!type || check && await hash(b) !== k) miss.push(k); else I.set(k, { bytes: b, type }); } return miss; }
const memo = f => { const m = new Map(); return k => { let v = m.get(k); if (!v) { v = f(k).catch(e => { m.delete(k); throw e; }); if (m.size > 24) m.delete(m.keys().next().value); m.set(k, v); } return v; }; };
const flat = k => { const x = I.get(k); return new Blob([x.bytes], { type: x.type }); }, SIZE = 2048, HALF = 1024, art = x => { const c = new OffscreenCanvas(x.N, x.N); c.getContext('2d').putImageData(new ImageData(x.buf, x.N, x.N), 0, 0); return c; };
/** 塗っている途中の絵（live）を、PNG のファイルにする */
export const bakeLive = async x => { const v = x.ver; if (x.png?.v !== v) x.png = { v, b: await (await art(x).convertToBlob({ type: 'image/png' })).arrayBuffer() }; return x.png.b; };
/** 貼る絵。どれも同じ大きさの正方形にする */
const tile1 = memo(k => createImageBitmap(flat(k), { resizeWidth: SIZE, resizeHeight: SIZE, resizeQuality: 'high', colorSpaceConversion: 'none' }));
export const tile = k => I.get(k)?.live ? createImageBitmap(art(I.get(k)), { resizeWidth: SIZE, resizeHeight: SIZE }) : tile1(k);
/** 画面に貼る絵。元の細かさのまま（4096 まで） */
export const full = memo(async k => { const b = await createImageBitmap(flat(k), { colorSpaceConversion: 'none' }), m = Math.max(b.width, b.height); return m > 4096 ? createImageBitmap(b, { resizeWidth: Math.round(b.width * 4096 / m), resizeHeight: Math.round(b.height * 4096 / m) }) : b; });
/** 凹凸の向きの絵 */
export const normal = memo(async k => { const b = await tile(k), c = new OffscreenCanvas(HALF, HALF), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0, HALF, HALF); const p = x.getImageData(0, 0, HALF, HALF); return createImageBitmap(new ImageData(bumpToNormal(p.data, HALF, HALF), HALF, HALF), { resizeWidth: SIZE, resizeHeight: SIZE, premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); });
/** 背景の光の絵。ふつうの画像も、360°の写真として使える */
export const envImage = memo(async k => { if (I.get(k).type.endsWith('radiance')) return readHDR(I.get(k).bytes); const b = await createImageBitmap(flat(k)), s = Math.min(1, 2048 / b.width), w = Math.max(2, Math.round(b.width * s)), h = Math.max(1, Math.round(b.height * s)), c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0, w, h); const p = x.getImageData(0, 0, w, h).data, data = new Float32Array(p.length), L = Float32Array.from({ length: 256 }, (_, i) => lin(i / 255)); for (let i = 0; i < p.length; i++) data[i] = i % 4 === 3 ? 1 : L[p[i]]; return { w, h, data }; });
/** 絵を PNG にする（GLB に入れるため） */
export const pngOf = async b => { const c = new OffscreenCanvas(b.width, b.height); c.getContext('2d').drawImage(b, 0, 0); return new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer()); };
