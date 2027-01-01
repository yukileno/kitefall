// 骨組み。webgame-motion の PoseRig と TwistBones を、18人ぶん毎コマ動かせるように書き直した版（毎コマのメモリ確保なし）
// 考え方: 骨ごとに「休みの姿勢からの回転 Q（人物の座標）」と「いまの位置 P」だけを持つ。皮膚の行列は [Q | P - Q・休みの位置]
import * as THREE from 'three';
const { sqrt, sin, cos, atan2, abs, min, max, hypot } = Math;
export const qmul = (o, i, a, j, b, k) => { const ax = a[j], ay = a[j + 1], az = a[j + 2], aw = a[j + 3], bx = b[k], by = b[k + 1], bz = b[k + 2], bw = b[k + 3]; o[i] = aw * bx + ax * bw + ay * bz - az * by; o[i + 1] = aw * by - ax * bz + ay * bw + az * bx; o[i + 2] = aw * bz + ax * by - ay * bx + az * bw; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz; };
export const qrot = (o, i, q, j, x, y, z) => { const a = q[j], b = q[j + 1], c = q[j + 2], w = q[j + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); o[i] = x + w * tx + b * tz - c * ty; o[i + 1] = y + w * ty + c * tx - a * tz; o[i + 2] = z + w * tz + a * ty - b * tx; };
export const qaxis = (o, i, x, y, z, a) => { const s = sin(a / 2); o[i] = x * s; o[i + 1] = y * s; o[i + 2] = z * s; o[i + 3] = cos(a / 2); };
// 左右(Y)→前後(X)→傾き(Z) の順の角度
export const qeuler = (o, i, x, y, z) => { const cx = cos(x / 2), sx = sin(x / 2), cy = cos(y / 2), sy = sin(y / 2), cz = cos(z / 2), sz = sin(z / 2); o[i] = sx * cy * cz + cx * sy * sz; o[i + 1] = cx * sy * cz - sx * cy * sz; o[i + 2] = cx * cy * sz - sx * sy * cz; o[i + 3] = cx * cy * cz + sx * sy * sz; };
// 向き d と、それに直角に近い s から回転を作る（列 = d, z×d, z）
export function qbasis(o, i, dx, dy, dz, sx, sy, sz) {
  let l = hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; let zx = dy * sz - dz * sy, zy = dz * sx - dx * sz, zz = dx * sy - dy * sx; l = hypot(zx, zy, zz); if (l < 1e-6) { if (abs(dy) < 0.9) { zx = -dz; zy = 0; zz = dx; } else { zx = 0; zy = dz; zz = -dy; } l = hypot(zx, zy, zz); } zx /= l; zy /= l; zz /= l;
  const yx = zy * dz - zz * dy, yy = zz * dx - zx * dz, yz = zx * dy - zy * dx, m00 = dx, m10 = dy, m20 = dz, m01 = yx, m11 = yy, m21 = yz, m02 = zx, m12 = zy, m22 = zz, t = m00 + m11 + m22; let s;
  if (t > 0) { s = 0.5 / sqrt(t + 1); o[i + 3] = 0.25 / s; o[i] = (m21 - m12) * s; o[i + 1] = (m02 - m20) * s; o[i + 2] = (m10 - m01) * s; }
  else if (m00 > m11 && m00 > m22) { s = 2 * sqrt(1 + m00 - m11 - m22); o[i + 3] = (m21 - m12) / s; o[i] = 0.25 * s; o[i + 1] = (m01 + m10) / s; o[i + 2] = (m02 + m20) / s; }
  else if (m11 > m22) { s = 2 * sqrt(1 + m11 - m00 - m22); o[i + 3] = (m02 - m20) / s; o[i] = (m01 + m10) / s; o[i + 1] = 0.25 * s; o[i + 2] = (m12 + m21) / s; }
  else { s = 2 * sqrt(1 + m22 - m00 - m11); o[i + 3] = (m10 - m01) / s; o[i] = (m02 + m20) / s; o[i + 1] = (m12 + m21) / s; o[i + 2] = 0.25 * s; }
}
const T = new Float64Array(64);

export class Rig {
  constructor(def) {
    this.def = def; const n = (this.n = def.bones.length); this.ix = Object.fromEntries(def.bones.map((b, i) => [b.name, i])); this.R = new Float64Array(n * 3); this.par = new Int16Array(n); def.bones.forEach((b, i) => { this.R.set(b.pos, i * 3); this.par[i] = b.parent; });
    this.Q = new Float64Array(n * 4); this.P = new Float64Array(n * 3); for (let i = 0; i < n; i++) this.Q[i * 4 + 3] = 1; this.P.set(this.R); this.limbs = {};
    this.tw = def.bones.map((b, i) => (b.twist ? { i, b: b.parent, d: b.twist.driver, dp: def.bones[b.twist.driver].parent, a: b.twist.axis, f: b.twist.factor, z: b.z } : null)).filter(Boolean);
  }
  p(n, o = new THREE.Vector3()) { const i = this.ix[n] * 3; return o.set(this.P[i], this.P[i + 1], this.P[i + 2]); }
  // 親からの位置
  at(i) { const p = this.par[i], R = this.R; qrot(this.P, i * 3, this.Q, p * 4, R[i * 3] - R[p * 3], R[i * 3 + 1] - R[p * 3 + 1], R[i * 3 + 2] - R[p * 3 + 2]); for (let k = 0; k < 3; k++) this.P[i * 3 + k] += this.P[p * 3 + k]; }
  // 親の回転に、小さな回転（前後, 左右, 傾き）を足す
  bend(i, x, y, z) { this.at(i); qeuler(T, 0, x, y, z); qmul(this.Q, i * 4, this.Q, this.par[i] * 4, T, 0); }
  follow(i) { this.at(i); const p = this.par[i] * 4, q = i * 4; for (let k = 0; k < 4; k++) this.Q[q + k] = this.Q[p + k]; }
  limb(name, u, l, e, side) {
    const R = this.R, d = (a, b) => [R[b * 3] - R[a * 3], R[b * 3 + 1] - R[a * 3 + 1], R[b * 3 + 2] - R[a * 3 + 2]], a = d(u, l), b = d(l, e), all = d(u, e), L = hypot(...all), k = (a[0] * all[0] + a[1] * all[1] + a[2] * all[2]) / (L * L), s = a.map((v, i) => v - all[i] * k), S = hypot(...s) > 0.006 ? s : side, inv = (v) => { const q = new Float64Array(4); qbasis(q, 0, ...v, ...S); q[0] *= -1; q[1] *= -1; q[2] *= -1; return q; };
    return (this.limbs[name] = { u, l, e, l1: hypot(...a), l2: hypot(...b), qa: inv(a), qb: inv(b) });
  }
  // 2本の骨で手足を目標へ届かせる。u の位置は先に決めておく。pole = ひじ・ひざを向ける側
  reach(L, tx, ty, tz, px, py, pz) {
    const P = this.P, u = L.u * 3, m = L.l * 3, e = L.e * 3, ax = P[u], ay = P[u + 1], az = P[u + 2]; let dx = tx - ax, dy = ty - ay, dz = tz - az, d = hypot(dx, dy, dz) || 1e-6; dx /= d; dy /= d; dz /= d; d = min(max(d, abs(L.l1 - L.l2) + 0.02), (L.l1 + L.l2) * 0.9985);
    const k = px * dx + py * dy + pz * dz; let sx = px - dx * k, sy = py - dy * k, sz = pz - dz * k, sl = hypot(sx, sy, sz); if (sl < 1e-5) { sx = 0; sy = 0; sz = 1; sl = 1; } sx /= sl; sy /= sl; sz /= sl; const a = (L.l1 * L.l1 - L.l2 * L.l2 + d * d) / (2 * d), h = sqrt(max(0, L.l1 * L.l1 - a * a));
    P[m] = ax + dx * a + sx * h; P[m + 1] = ay + dy * a + sy * h; P[m + 2] = az + dz * a + sz * h; P[e] = ax + dx * d; P[e + 1] = ay + dy * d; P[e + 2] = az + dz * d;
    qbasis(T, 0, P[m] - ax, P[m + 1] - ay, P[m + 2] - az, sx, sy, sz); qmul(this.Q, L.u * 4, T, 0, L.qa, 0); qbasis(T, 0, P[e] - P[m], P[e + 1] - P[m + 1], P[e + 2] - P[m + 2], sx, sy, sz); qmul(this.Q, L.l * 4, T, 0, L.qb, 0);
  }
  // ねじれの補助の骨（TwistBones と同じ計算。骨の軸を人物の座標に直してある）
  twist() {
    const Q = this.Q; for (const t of this.tw) {
      const d = t.d * 4, p = t.dp * 4; T[0] = -Q[p]; T[1] = -Q[p + 1]; T[2] = -Q[p + 2]; T[3] = Q[p + 3]; if (t.dp < 0) { T[0] = T[1] = T[2] = 0; T[3] = 1; } qmul(T, 4, T, 0, Q, d); const g = T[7] < 0 ? -1 : 1, an = 2 * atan2(g * (T[4] * t.a[0] + T[5] * t.a[1] + T[6] * t.a[2]), g * T[7]);
      this.at(t.i); qaxis(T, 0, t.z[0], t.z[1], t.z[2], an * t.f); qmul(Q, t.i * 4, Q, t.b * 4, T, 0);
    }
  }
  // 行列を絵（3目で1本）へ書く。根元の移動と向き（yaw）もここで掛ける
  write(out, o, x, y, z, yaw) {
    const c = cos(yaw), s = sin(yaw), Q = this.Q, P = this.P, R = this.R;
    for (let i = 0, q = 0, p = 0; i < this.n; i++, q += 4, p += 3, o += 12) {
      const a = Q[q], b = Q[q + 1], d = Q[q + 2], w = Q[q + 3], m00 = 1 - 2 * (b * b + d * d), m01 = 2 * (a * b - d * w), m02 = 2 * (a * d + b * w), m10 = 2 * (a * b + d * w), m11 = 1 - 2 * (a * a + d * d), m12 = 2 * (b * d - a * w), m20 = 2 * (a * d - b * w), m21 = 2 * (b * d + a * w), m22 = 1 - 2 * (a * a + b * b), rx = R[p], ry = R[p + 1], rz = R[p + 2];
      const tx = P[p] - (m00 * rx + m01 * ry + m02 * rz), ty = P[p + 1] - (m10 * rx + m11 * ry + m12 * rz), tz = P[p + 2] - (m20 * rx + m21 * ry + m22 * rz);
      out[o] = c * m00 + s * m20; out[o + 1] = c * m01 + s * m21; out[o + 2] = c * m02 + s * m22; out[o + 3] = c * tx + s * tz + x; out[o + 4] = m10; out[o + 5] = m11; out[o + 6] = m12; out[o + 7] = ty + y; out[o + 8] = -s * m00 + c * m20; out[o + 9] = -s * m01 + c * m21; out[o + 10] = -s * m02 + c * m22; out[o + 11] = -s * tx + c * tz + z;
    }
  }
}
// 手の向き: 休みの手の3つの向き（指の先 f・親指の側 s・手のひら p）を、銃の握りの向きに合わせる回転を作る
export class HandFit {
  constructor(def, reach = 0.78, sink = 0.03) { const q = new Float64Array(4); qbasis(q, 0, ...def.fwd, ...def.side); q[0] *= -1; q[1] *= -1; q[2] *= -1; this.inv = q; this.o = [0, 1, 2].map((i) => def.fwd[i] * def.knuckle * reach + def.palm[i] * sink); this.q = new Float64Array(4); this.w = new Float64Array(3); }
  // 握りの中心 (x,y,z) と向き f, s（どちらも体の座標）→ 手首の回転 q と位置 w
  fit(x, y, z, fx, fy, fz, sx, sy, sz) { qbasis(T, 8, fx, fy, fz, sx, sy, sz); qmul(this.q, 0, T, 8, this.inv, 0); qrot(this.w, 0, this.q, 0, ...this.o); this.w[0] = x - this.w[0]; this.w[1] = y - this.w[1]; this.w[2] = z - this.w[2]; }
}
