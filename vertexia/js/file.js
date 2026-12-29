// 作品ファイル（.vertexia）。中身は ZIP で、work.json と、形ごとの geo/(名前).bin
import { zipStart, zipRead } from './zip.js';
import { pack, unpack, nameOf } from './core/geo.js';
import { cleanDoc, meshesOf, G, Refuse } from './core/doc.js';
export async function writeFile(doc) { const out = [], z = zipStart({ write: d => { out.push(d); } }); await z.add('work.json', new TextEncoder().encode(JSON.stringify({ app: 'vertexia', ...doc }))); for (const id of meshesOf(doc)) await z.add(`geo/${id}.bin`, new Uint8Array(pack(G.get(id)))); await z.end(); return new Blob(out, { type: 'application/octet-stream' }); }
export async function readFile(blob) {
  let z, j; try { z = await zipRead(blob); j = JSON.parse(await (await z.get('work.json')()).text()); } catch { throw new Refuse('Vertexia の作品ファイルとして読めません。ファイルが途中で切れている可能性があります'); }
  const d = cleanDoc(j), geos = new Map(); for (const id of meshesOf(d)) { const f = z.get(`geo/${id}.bin`); if (!f) throw new Refuse('形のデータが足りません'); let g; try { g = unpack(await (await f()).arrayBuffer()); } catch { throw new Refuse('形のデータが壊れています'); } if (await nameOf(g) !== id) throw new Refuse('形のデータが壊れています'); geos.set(id, g); } return { doc: d, geos };
}
