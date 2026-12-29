// 行列・角度・枠の道具。計算はすべて倍精度（three.js の数の部分だけを使い、画面には触れない）
import { Matrix4, Vector3, Quaternion, Euler } from '../../vendor/three/three.core.js';
export { Matrix4, Vector3, Quaternion, Euler };
export const RAD = Math.PI / 180;
const tidy = v => { const r = Math.round(v * 1e9) / 1e9; return r === 0 ? 0 : r; };
/** 角度（度）。X・Y・Z の順に回す */
export const quatOf = r => new Quaternion().setFromEuler(new Euler(r[0] * RAD, r[1] * RAD, r[2] * RAD, 'ZYX'));
/** 回転を角度に直す。同じ向きを表す角度のうち、near にいちばん近いものを返す（数値の欄や動きの記録で、急に飛ばないように） */
export function anglesOf(q, near = [0, 0, 0]) {
  const e = new Euler().setFromQuaternion(q, 'ZYX'), a = [e.x / RAD, e.y / RAD, e.z / RAD], b = [a[0] + 180, 180 - a[1], a[2] + 180];
  if (Math.abs(Math.abs(a[1]) - 90) < 1e-6) { const s = Math.sign(a[1]), k = a[0] * s - a[2]; a[2] = near[2]; a[0] = (k + near[2]) * s; b.splice(0, 3, ...a); } // 真上・真下を向くと X と Z が区別できない。Z を変えずに X で表す
  const fit = l => l.map((v, i) => v + Math.round((near[i] - v) / 360) * 360), far = l => l.reduce((s, v, i) => s + Math.abs(v - near[i]), 0), A = fit(a), B = fit(b);
  return (far(A) <= far(B) + 1e-9 ? A : B).map(tidy);
}
export const compose = (p, r, s) => new Matrix4().compose(new Vector3(...p), r.isQuaternion ? r : quatOf(r), new Vector3(...s));
/** 位置・回転・大きさに分ける。ゆがみ（分けきれない分）の割合を skew に入れる */
export function decompose(m) {
  const p = new Vector3(), q = new Quaternion(), s = new Vector3(); m.decompose(p, q, s);
  const b = new Matrix4().compose(p, q, s).elements, a = m.elements; let d = 0, k = 1e-300; for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) { d = Math.max(d, Math.abs(a[i] - b[i])); k = Math.max(k, Math.abs(a[i])); }
  return { pos: p.toArray(), quat: q, scale: s.toArray(), skew: d / k };
}
export const emptyBox = () => ({ min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
export const isEmpty = b => !(b.min[0] <= b.max[0]);
export function grow(b, pos, m) {
  const { min, max } = b, e = m?.elements;
  for (let i = 0; i < pos.length; i += 3) {
    let x = pos[i], y = pos[i + 1], z = pos[i + 2]; if (e) { const X = x, Y = y, Z = z; x = e[0] * X + e[4] * Y + e[8] * Z + e[12]; y = e[1] * X + e[5] * Y + e[9] * Z + e[13]; z = e[2] * X + e[6] * Y + e[10] * Z + e[14]; }
    if (x < min[0]) min[0] = x; if (y < min[1]) min[1] = y; if (z < min[2]) min[2] = z; if (x > max[0]) max[0] = x; if (y > max[1]) max[1] = y; if (z > max[2]) max[2] = z;
  }
  return b;
}
export const join = (a, b) => ({ min: a.min.map((v, i) => Math.min(v, b.min[i])), max: a.max.map((v, i) => Math.max(v, b.max[i])) });
export const sizeOf = b => isEmpty(b) ? [0, 0, 0] : b.max.map((v, i) => v - b.min[i]);
export const midOf = b => isEmpty(b) ? [0, 0, 0] : b.max.map((v, i) => (v + b.min[i]) / 2);
