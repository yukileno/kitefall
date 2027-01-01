// 当たり判定の世界。DOM も Three.js も使わない（テストは Node だけで動く）。
// 形は「上から見た足跡（回転した長方形か円）＋下端 y0 ＋上面（傾いてもよい）」の柱だけ。
// これで床・壁・坂・屋根・橋・箱がすべて表せて、15人ぶんの移動と視線判定が軽い。

export const SOLID = 1;      // 体が止まる
export const BULLET = 2;     // 弾が止まる
export const SIGHT = 4;      // 視線が止まる
export const ALL = SOLID | BULLET | SIGHT;

const CELL = 4;

export class World {
  constructor({ minX = -80, minZ = -80, maxX = 80, maxZ = 80 } = {}) {
    this.minX = minX; this.minZ = minZ; this.maxX = maxX; this.maxZ = maxZ;
    this.nx = Math.ceil((maxX - minX) / CELL); this.nz = Math.ceil((maxZ - minZ) / CELL);
    this.cells = Array.from({ length: this.nx * this.nz }, () => []);
    this.list = []; this.free = []; this.stamp = 0;
    this.hit = { t: 0, nx: 0, ny: 0, nz: 0, c: null, x: 0, y: 0, z: 0 };
    this.near = [];
  }

  // box: { x, z, yaw, hx, hz, y0, y1, y2? }   y1 = 上面（ローカル -z 端）、y2 = 上面（ローカル +z 端）
  // cyl: { x, z, r, y0, y1 }
  add(def) {
    const c = { yaw: 0, mask: ALL, tag: '', ...def, id: this.free.length ? this.free.pop() : this.list.length, seen: 0 };
    c.round = c.r !== undefined;
    if (c.round) { c.hx = c.hz = c.r; c.yaw = 0; }
    c.y2 = c.y2 ?? c.y1; c.top = Math.max(c.y1, c.y2);
    c.cos = Math.cos(c.yaw); c.sin = Math.sin(c.yaw);
    c.slope = (c.y2 - c.y1) / (2 * c.hz);
    c.ex = Math.abs(c.cos) * c.hx + Math.abs(c.sin) * c.hz; c.ez = Math.abs(c.sin) * c.hx + Math.abs(c.cos) * c.hz;
    const n = Math.hypot(1, c.slope);               // 傾いた上面の法線
    c.nTopY = 1 / n; c.nTopL = -c.slope / n;        // ローカル z 成分
    this.list[c.id] = c;
    this.#place(c, true);
    return c;
  }
  remove(c) { this.#place(c, false); this.list[c.id] = null; this.free.push(c.id); }

  #place(c, on) {
    const [i0, i1, k0, k1] = this.#range(c.x - c.ex, c.x + c.ex, c.z - c.ez, c.z + c.ez);
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const cell = this.cells[k * this.nx + i];
      if (on) cell.push(c); else { const at = cell.indexOf(c); if (at >= 0) cell.splice(at, 1); }
    }
  }
  #range(x0, x1, z0, z1) {
    const f = (v, m, n) => Math.min(n - 1, Math.max(0, Math.floor((v - m) / CELL)));
    return [f(x0, this.minX, this.nx), f(x1, this.minX, this.nx), f(z0, this.minZ, this.nz), f(z1, this.minZ, this.nz)];
  }

  // 円の近くにある形を this.near に集める
  gather(x, z, r) {
    const out = this.near; out.length = 0;
    const stamp = ++this.stamp, nx = this.nx;
    const i0 = clampi((x - r - this.minX) / CELL, nx), i1 = clampi((x + r - this.minX) / CELL, nx);
    const k0 = clampi((z - r - this.minZ) / CELL, this.nz), k1 = clampi((z + r - this.minZ) / CELL, this.nz);
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const cell = this.cells[k * nx + i];
      for (let j = 0; j < cell.length; j++) {
        const c = cell[j];
        if (c.seen === stamp) continue; c.seen = stamp;
        if (Math.abs(x - c.x) > c.ex + r || Math.abs(z - c.z) > c.ez + r) continue;
        out.push(c);
      }
    }
    return out;
  }

  // 足元にある一番高い床（yMax 以下）。なければ -Infinity。ground.* に傾きが入る。
  ground(x, z, r, yMax, mask = SOLID) {
    const near = this.gather(x, z, r); let best = -Infinity; this.gSlopeX = 0; this.gSlopeZ = 0; this.gCol = null;
    for (let j = 0; j < near.length; j++) {
      const c = near[j]; if (!(c.mask & mask)) continue;
      const dx = x - c.x, dz = z - c.z; let y;
      if (c.round) { if (dx * dx + dz * dz > (c.r + r) * (c.r + r)) continue; y = c.y1; }
      else {
        const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
        const qx = lx < -c.hx ? -c.hx : lx > c.hx ? c.hx : lx, qz = lz < -c.hz ? -c.hz : lz > c.hz ? c.hz : lz;
        if ((lx - qx) ** 2 + (lz - qz) ** 2 > r * r) continue;
        y = c.y1 + (qz + c.hz) * c.slope;
      }
      if (y <= yMax && y > best) {
        best = y; this.gCol = c;
        this.gSlopeX = c.slope * c.sin; this.gSlopeZ = c.slope * c.cos;       // 上りの向き（勾配）
      }
    }
    return best;
  }

  // 頭の上にある一番低い天井（yMin 以上）
  ceiling(x, z, r, yMin) {
    const near = this.gather(x, z, r); let best = Infinity;
    for (let j = 0; j < near.length; j++) {
      const c = near[j]; if (!(c.mask & SOLID) || c.y0 < yMin || c.y0 >= best) continue;
      if (this.#overlap(c, x, z, r)) best = c.y0;
    }
    return best;
  }
  #overlap(c, x, z, r) {
    const dx = x - c.x, dz = z - c.z;
    if (c.round) return dx * dx + dz * dz < (c.r + r) * (c.r + r);
    const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
    const ox = Math.max(0, Math.abs(lx) - c.hx), oz = Math.max(0, Math.abs(lz) - c.hz);
    return ox * ox + oz * oz < r * r;
  }

  // その場所に高さ y..y+h の体が入れるか
  fits(x, z, r, y, h) {
    const near = this.gather(x, z, r);
    for (let j = 0; j < near.length; j++) {
      const c = near[j]; if (!(c.mask & SOLID) || c.y0 >= y + h || c.top <= y + 0.02) continue;
      if (!this.#overlap(c, x, z, r)) continue;
      if (c.slope && this.#topAt(c, x, z) <= y + 0.05) continue;
      return false;
    }
    return true;
  }
  #topAt(c, x, z) {
    if (c.round || !c.slope) return c.y1;
    const lz = (x - c.x) * c.sin + (z - c.z) * c.cos, q = lz < -c.hz ? -c.hz : lz > c.hz ? c.hz : lz;
    return c.y1 + (q + c.hz) * c.slope;
  }

  // 体の円を壁から押し出す。p = { x, z }。step 以下の段差は壁とみなさない。触れた壁の法線を cb に渡す。
  pushOut(p, r, yLo, yHi, contact) {
    let any = false;
    for (let pass = 0; pass < 4; pass++) {
      const near = this.gather(p.x, p.z, r); let moved = false;
      for (let j = 0; j < near.length; j++) {
        const c = near[j]; if (!(c.mask & SOLID) || c.y0 >= yHi || c.top <= yLo) continue;
        const dx = p.x - c.x, dz = p.z - c.z; let nx, nz, depth;
        if (c.round) {
          const d = Math.hypot(dx, dz), want = c.r + r; if (d >= want) continue;
          if (d < 1e-5) { nx = 1; nz = 0; } else { nx = dx / d; nz = dz / d; } depth = want - d;
        } else {
          const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
          const qx = lx < -c.hx ? -c.hx : lx > c.hx ? c.hx : lx, qz = lz < -c.hz ? -c.hz : lz > c.hz ? c.hz : lz;
          const ox = lx - qx, oz = lz - qz, d2 = ox * ox + oz * oz; if (d2 >= r * r) continue;
          if (c.slope && c.y1 + (qz + c.hz) * c.slope <= yLo) continue;
          let ax, az;
          if (d2 > 1e-10) { const d = Math.sqrt(d2); ax = ox / d; az = oz / d; depth = r - d; }
          else {                                                     // 中心が中に入っている: 近い面から出す
            const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz);
            if (px < pz) { ax = lx < 0 ? -1 : 1; az = 0; depth = px + r; } else { ax = 0; az = lz < 0 ? -1 : 1; depth = pz + r; }
          }
          nx = ax * c.cos + az * c.sin; nz = -ax * c.sin + az * c.cos;
        }
        p.x += nx * (depth + 1e-4); p.z += nz * (depth + 1e-4); moved = any = true;
        if (contact) contact(nx, nz, c);
      }
      if (!moved) break;
    }
    return any;
  }

  // 光線。長さ maxT まで。当たれば this.hit を返す（使い回すので、必要なら写す）。d は単位ベクトル。
  raycast(ox, oy, oz, dx, dy, dz, maxT, mask = BULLET) {
    const h = this.hit; let best = maxT, found = null, fnx = 0, fny = 0, fnz = 0;
    const stamp = ++this.stamp, nx = this.nx, nz = this.nz;
    const test = (c) => {
      if (c.seen === stamp || !(c.mask & mask)) return; c.seen = stamp;
      let lx, lz, ldx, ldz, t0 = 0, t1 = best, ax = 0, ay = 0, az = 0;
      // 下面
      if (Math.abs(dy) > 1e-9) {
        const t = (c.y0 - oy) / dy;
        if (dy > 0) { if (t > t0) { t0 = t; ax = 0; ay = -1; az = 0; } } else if (t < t1) t1 = t;
      } else if (oy < c.y0) return;
      if (c.round) {
        const px = ox - c.x, pz = oz - c.z;
        if (Math.abs(dy) > 1e-9) { const t = (c.y1 - oy) / dy; if (dy < 0) { if (t > t0) { t0 = t; ax = 0; ay = 1; az = 0; } } else if (t < t1) t1 = t; } else if (oy > c.y1) return;
        const a = dx * dx + dz * dz, b = px * dx + pz * dz, q = px * px + pz * pz - c.r * c.r;
        if (a < 1e-12) { if (q > 0) return; }
        else {
          const disc = b * b - a * q; if (disc < 0) return; const s = Math.sqrt(disc), ta = (-b - s) / a, tb = (-b + s) / a;
          if (ta > t0) { t0 = ta; ax = (px + dx * ta) / c.r; ay = 0; az = (pz + dz * ta) / c.r; }
          if (tb < t1) t1 = tb;
        }
        if (t0 > t1 || t0 <= 0 || t0 >= best) return;
        best = t0; found = c; fnx = ax; fny = ay; fnz = az; return;
      }
      const px = ox - c.x, pz = oz - c.z;
      lx = px * c.cos - pz * c.sin; lz = px * c.sin + pz * c.cos; ldx = dx * c.cos - dz * c.sin; ldz = dx * c.sin + dz * c.cos;
      if (Math.abs(ldx) > 1e-9) {
        const s = ldx > 0 ? -1 : 1, ta = (s * c.hx - lx) / ldx, tb = (-s * c.hx - lx) / ldx;
        if (ta > t0) { t0 = ta; ax = s; ay = 0; az = 0; } if (tb < t1) t1 = tb;
      } else if (Math.abs(lx) > c.hx) return;
      if (t0 > t1) return;
      if (Math.abs(ldz) > 1e-9) {
        const s = ldz > 0 ? -1 : 1, ta = (s * c.hz - lz) / ldz, tb = (-s * c.hz - lz) / ldz;
        if (ta > t0) { t0 = ta; ax = 0; ay = 0; az = s; } if (tb < t1) t1 = tb;
      } else if (Math.abs(lz) > c.hz) return;
      if (t0 > t1) return;
      // 上面: y - slope * (z + hz) - y1 <= 0
      const g0 = oy - c.slope * (lz + c.hz) - c.y1, gd = dy - c.slope * ldz;
      if (Math.abs(gd) > 1e-9) { const t = -g0 / gd; if (gd < 0) { if (t > t0) { t0 = t; ax = 0; ay = c.nTopY; az = c.nTopL; } } else if (t < t1) t1 = t; }
      else if (g0 > 0) return;
      if (t0 > t1 || t0 <= 0 || t0 >= best) return;
      best = t0; found = c; fnx = ax * c.cos + az * c.sin; fny = ay; fnz = -ax * c.sin + az * c.cos;
    };
    // 格子を線に沿ってたどる
    let i = Math.floor((ox - this.minX) / CELL), k = Math.floor((oz - this.minZ) / CELL);
    const si = dx > 0 ? 1 : -1, sk = dz > 0 ? 1 : -1;
    const ddx = Math.abs(dx) > 1e-9 ? CELL / Math.abs(dx) : Infinity, ddz = Math.abs(dz) > 1e-9 ? CELL / Math.abs(dz) : Infinity;
    let tx = ddx === Infinity ? Infinity : (this.minX + (i + (dx > 0 ? 1 : 0)) * CELL - ox) / dx, tz = ddz === Infinity ? Infinity : (this.minZ + (k + (dz > 0 ? 1 : 0)) * CELL - oz) / dz;
    let t = 0;
    for (let guard = 0; guard < 200; guard++) {
      if (i >= 0 && k >= 0 && i < nx && k < nz) { const cell = this.cells[k * nx + i]; for (let j = 0; j < cell.length; j++) test(cell[j]); }
      else if ((i < 0 && si < 0) || (i >= nx && si > 0) || (k < 0 && sk < 0) || (k >= nz && sk > 0)) break;
      t = Math.min(tx, tz); if (t > best) break;
      if (tx < tz) { i += si; tx += ddx; } else { k += sk; tz += ddz; }
    }
    if (!found) return null;
    h.t = best; h.nx = fnx; h.ny = fny; h.nz = fnz; h.c = found; h.x = ox + dx * best; h.y = oy + dy * best; h.z = oz + dz * best;
    return h;
  }

  // a から b が見えるか
  clear(ax, ay, az, bx, by, bz, mask = SIGHT) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz);
    if (d < 1e-6) return true;
    return !this.raycast(ax, ay, az, dx / d, dy / d, dz / d, d - 1e-3, mask);
  }
}

const clampi = (v, n) => (v < 0 ? 0 : v >= n ? n - 1 : v | 0);
