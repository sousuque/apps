/* 比べる・数える処理を、画面とは別に動かす */
import { compare, count } from './core.js';
onmessage = ({ data: m }) => {
  try { postMessage({ id: m.id, out: m.a === undefined ? m.texts.map(count) : compare(m.a, m.b, m.opts) }); }
  catch (e) { postMessage({ id: m.id, error: String(e?.message ?? e) }); }
};
