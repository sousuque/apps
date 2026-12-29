// 作品ファイル（.vertexia）。中身は ZIP で、work.json と、形ごとの geo/(名前).bin、画像ごとの img/(名前)
import { zipStart, zipRead } from './zip.js';
import { cleanDoc, meshesOf, Refuse } from './core/doc.js';
import { imagesOf } from './core/look.js';
import { raw, fill } from './assets.js';
export async function writeFile(doc) { const out = [], z = zipStart({ write: d => { out.push(d); } }); await z.add('work.json', new TextEncoder().encode(JSON.stringify({ app: 'vertexia', ...doc }))); for (const id of meshesOf(doc)) await z.add(`geo/${id}.bin`, new Uint8Array(raw(id))); for (const id of imagesOf(doc)) await z.add('img/' + id, new Uint8Array(raw(id))); await z.end(); return new Blob(out, { type: 'application/octet-stream' }); }
export async function readFile(blob) {
  let z, j; try { z = await zipRead(blob); j = JSON.parse(await (await z.get('work.json')()).text()); } catch { throw new Refuse('Vertexia の作品ファイルとして読めません。ファイルが途中で切れている可能性があります'); }
  const d = cleanDoc(j), miss = await fill(d, async (id, k) => { const f = z.get(k === 'geo' ? `geo/${id}.bin` : 'img/' + id); if (!f) { if (k === 'geo') throw new Refuse('形のデータが足りません'); return null; } try { return await (await f()).arrayBuffer(); } catch { throw new Refuse('形のデータが壊れています'); } }, true); return { doc: d, miss };
}
