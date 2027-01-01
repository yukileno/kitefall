// 体の当たり判定。頭の球と、胴・脚のカプセル。姿勢（立つ・しゃがむ・滑る・倒れる）で形が変わる。
const V = { hx: 0, hy: 0, hz: 0, hr: 0.165, tx0: 0, ty0: 0, tz0: 0, tx1: 0, ty1: 0, tz1: 0, tr: 0.27, lx0: 0, ly0: 0, lz0: 0, lx1: 0, ly1: 0, lz1: 0, lr: 0.2 };
export function volumes(b) {
  const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw), h = b.height; let head = 0.03, legs = 0;
  if (b.down) { head = 0.3; legs = -0.45; } else if (b.sliding) { head = -0.22; legs = 0.55; } else if (h < 1.4) head = 0.12;
  V.hx = b.x + fx * head; V.hy = b.y + h - 0.165; V.hz = b.z + fz * head;
  V.tx1 = b.x + fx * head * 0.8; V.ty1 = b.y + h - 0.42; V.tz1 = b.z + fz * head * 0.8; V.tx0 = b.x; V.ty0 = b.y + Math.max(0.3, h * 0.48); V.tz0 = b.z;
  V.lx1 = b.x; V.ly1 = V.ty0; V.lz1 = b.z; V.lx0 = b.x + fx * legs; V.ly0 = b.y + 0.18; V.lz0 = b.z + fz * legs;
  return V;
}
// 線分 p→p+d と 線分 a→b の最短距離。S.s に p 側の位置(0..1)、S.d に距離
const S = { s: 0, d: 0 };
function segSeg(px, py, pz, dx, dy, dz, ax, ay, az, bx, by, bz) {
  const ex = bx - ax, ey = by - ay, ez = bz - az, rx = px - ax, ry = py - ay, rz = pz - az;
  const A = dx * dx + dy * dy + dz * dz, E = ex * ex + ey * ey + ez * ez, F = ex * rx + ey * ry + ez * rz, C = dx * rx + dy * ry + dz * rz, B = dx * ex + dy * ey + dz * ez, den = A * E - B * B;
  let s = den > 1e-9 ? Math.min(1, Math.max(0, (B * F - C * E) / den)) : 0, t = E > 1e-9 ? (B * s + F) / E : 0;
  if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -C / A)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (B - C) / A)); }
  const qx = rx + dx * s - ex * t, qy = ry + dy * s - ey * t, qz = rz + dz * s - ez * t; S.s = s; S.d = Math.sqrt(qx * qx + qy * qy + qz * qz);
}
// 弾の1コマぶんの線分。当たれば { s, part }
const R = { s: 0, part: '' };
export function hitBody(b, px, py, pz, dx, dy, dz, len) {
  const cx = b.x - px, cy = b.y + b.height * 0.5 - py, cz = b.z - pz, along = Math.max(0, Math.min(1, (cx * dx + cy * dy + cz * dz) / (len * len)));
  if ((cx - dx * along) ** 2 + (cy - dy * along) ** 2 + (cz - dz * along) ** 2 > 1.7) return null;
  const v = volumes(b); let best = Infinity, part = '';
  const take = (r, name) => { if (S.d < r) { const s = Math.max(0, S.s - Math.sqrt(r * r - S.d * S.d) / len); if (s < best) { best = s; part = name; } } };
  segSeg(px, py, pz, dx, dy, dz, v.hx, v.hy, v.hz, v.hx, v.hy + 1e-4, v.hz); take(v.hr, 'head');
  segSeg(px, py, pz, dx, dy, dz, v.tx0, v.ty0, v.tz0, v.tx1, v.ty1, v.tz1); take(v.tr, 'body');
  segSeg(px, py, pz, dx, dy, dz, v.lx0, v.ly0, v.lz0, v.lx1, v.ly1, v.lz1); take(v.lr, 'leg');
  if (best === Infinity) return null; R.s = best; R.part = part; return R;
}
