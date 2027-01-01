// ボットの道。マップから自動で作る。1 m の格子に「立てる高さ」を複数持たせ、歩く・飛び降りる・よじ登るでつなぐ。
import { clamp } from './math.js';
import { SOLID, SIGHT } from './world.js';

const STEP = 1, R = 0.42, H = 1.75;
export class Nav {
  constructor(map, { half = 69 } = {}) {
    const w = map.world, n = (this.n = Math.floor((half * 2) / STEP) + 1); this.map = map; this.world = w; this.half = half;
    this.cell = Array.from({ length: n * n }, () => null); const X = [], Y = [], Z = [];
    // ---- 立てる場所
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
      const x = -half + i * STEP, z = -half + k * STEP, near = w.gather(x, z, 0.3).slice(), tops = new Set();
      for (const c of near) if (c.mask & SOLID && c.mat !== 'none') { const y = w.ground(x, z, 0.02, c.top + 0.01); if (y > -5) tops.add(Math.round(y * 100) / 100); }
      const ys = [...tops].sort((a, b) => a - b).filter((y) => y > -0.5 && w.fits(x, z, R, y + 0.47, H - 0.47)); const out = []; let last = -99;
      for (const y of ys) { if (y - last < 0.3) continue; let feet = 0; for (const [ox, oz] of [[0.26, 0.26], [-0.26, 0.26], [0.26, -0.26], [-0.26, -0.26]]) if (Math.abs(w.ground(x + ox, z + oz, 0.02, y + 0.4) - y) < 0.36) feet++; if (feet < 3) continue; last = y; out.push(X.length); X.push(x); Y.push(y); Z.push(z); }
      if (out.length) this.cell[k * n + i] = out;
    }
    this.x = Float32Array.from(X); this.y = Float32Array.from(Y); this.z = Float32Array.from(Z); this.count = X.length;
    // ---- つなぐ。type 0 歩く / 1 飛び降りる / 2 よじ登る / 3 打ち上げ台 / 4 ジップライン
    const edges = Array.from({ length: this.count }, () => []);
    const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
      const from = this.cell[k * n + i]; if (!from) continue;
      for (const [di, dk] of D8) {
        const a = i + di, b = k + dk; if (a < 0 || b < 0 || a >= n || b >= n) continue; const to = this.cell[b * n + a], diag = di && dk, len = diag ? 1.414 : 1;
        for (const p of from) if (to) for (const q of to) {
          const dy = Y[q] - Y[p];
          if (Math.abs(dy) <= (diag ? 0.95 : 0.8)) { if (this.#walkable(p, q, X, Y, Z)) edges[p].push([q, len + Math.abs(dy) * 0.6, 0]); }
          else if (!diag && dy < 0 && dy > -9.5) { if (w.ground(X[q], Z[q], 0.3, Y[p] + 0.4) <= Y[q] + 0.12 && w.fits(X[q], Z[q], R - 0.06, Y[p] + 0.3, 1.2) && w.fits((X[p] + X[q]) / 2, (Z[p] + Z[q]) / 2, R - 0.06, Y[p] + 0.47, 1.1)) edges[p].push([q, len + 1.2 - dy * 0.25, 1]); }
        }
      }
      // よじ登り: 壁の厚みがあるので 1〜2 マス先を見る
      for (const [di, dk] of D8.slice(0, 4)) for (const s of [1, 2]) {
        const a = i + di * s, b = k + dk * s; if (a < 0 || b < 0 || a >= n || b >= n) continue; const to = this.cell[b * n + a]; if (!to) continue;
        for (const p of from) for (const q of to) { const dy = Y[q] - Y[p]; if (dy < 0.62 || dy > 4.05) continue; if (s === 2 && this.cell[(k + dk) * n + i + di]?.some((m) => Math.abs(Y[m] - Y[q]) < 0.7 || Math.abs(Y[m] - Y[p]) < 0.5)) continue;
          if (!w.fits(X[p], Z[p], R - 0.08, Y[p] + 0.5, dy + 1.2) || !w.fits(X[q], Z[q], R - 0.04, Y[q] + 0.05, 1.2)) continue;
          // 登る壁の面がマス目に正対しているか（斜めの壁は登りにくい）
          const h = w.raycast(X[p], Y[p] + Math.min(0.9, dy * 0.7), Z[p], di, 0, dk, s + 0.4, SOLID); if (!h || h.nx * di + h.nz * dk > -0.8 || h.c.round || h.c.top < Y[q] - 0.1) continue; const over = w.ground(h.x + di * 0.1, h.z + dk * 0.1, 0.05, Y[p] + 4.3); if (over > Y[q] + (s === 2 ? 0.95 : 0.15) || over < Y[q] - 0.1) continue; edges[p].push([q, s + 1.6 + dy * 1.7, 2]); }
        // ふちが格子の間にあるとき（コンテナの上など）は、2マス先へ飛び降りる
        if (s === 2) for (const p of from) for (const q of to) { const dy = Y[q] - Y[p]; if (dy > -0.8 || dy < -9.5 || this.cell[(k + dk) * n + i + di]?.some((m) => Math.abs(Y[m] - Y[p]) < 0.6)) continue; if (w.ground(X[q], Z[q], 0.3, Y[p] + 0.4) > Y[q] + 0.12) continue; let free = true; for (const t of [0.35, 0.7, 1, 1.4, 1.7, 2]) if (!w.fits(X[p] + di * t, Z[p] + dk * t, R - 0.06, Y[p] + 0.35, 1.2)) { free = false; break; } if (free) edges[p].push([q, 3.4 - dy * 0.25, 1]); }
        // 乗り越え: 腰までの壁や手すりの向こうへ
        if (s === 2) for (const p of from) for (const q of to) { if (Y[q] > Y[p] + 0.6 || Y[q] < Y[p] - 9.5 || this.cell[(k + dk) * n + i + di]?.some((m) => Math.abs(Y[m] - Y[p]) < 0.5)) continue; const h = w.raycast(X[p], Y[p] + 0.55, Z[p], di, 0, dk, 2, SOLID); if (!h || h.c.round || h.nx * di + h.nz * dk > -0.8 || h.c.top > Y[p] + 1.2) continue; if (w.ground(X[q], Z[q], 0.3, Y[p] + 0.6) > Y[q] + 0.12 || !w.fits(X[p] + di, Z[p] + dk, R - 0.08, h.c.top + 0.05, 1.2) || !w.fits(X[q], Z[q], R - 0.05, Math.max(Y[q] + 0.47, Y[p]), 1.2)) continue; edges[p].push([q, 4.2 + Math.max(0, Y[p] - Y[q]) * 0.25, 2]); }
      }
    }
    const link = (p, q, cost, type, ref) => { const a = this.nearest(...p, 3), b = this.nearest(...q, 4); if (a >= 0 && b >= 0) edges[a].push([b, cost, type, ref]); };
    for (const pad of map.pads) { const t = (pad.vy + Math.sqrt(Math.max(0, pad.vy ** 2 - 2 * 18.5 * (pad.vx || pad.vz ? (pad.y === 0 && pad.vz < -1 ? 9 : pad.y === 0 ? 4 : 5) : 0)))) / 18.5; link([pad.x, pad.y, pad.z], [pad.x + pad.vx * t, pad.y + (pad.y === 0 && pad.vz < -1 ? 9 : pad.y === 0 ? 4 : 5), pad.z + pad.vz * t], 9, 3, pad); }
    for (const l of map.zips) { link([l.a[0], l.a[1] - 2, l.a[2]], [l.b[0], l.b[1] - 2.4, l.b[2]], 6 + l.len * 0.62, 4, l); link([l.b[0], l.b[1] - 2.4, l.b[2]], [l.a[0], l.a[1] - 2, l.a[2]], 6 + l.len * 0.62, 4, l); }
    this.edges = edges; this.#component();
    // ---- 遮蔽: 8方向それぞれ、しゃがむと隠れる(1)・立っても隠れる(2)
    this.cover = new Uint16Array(this.count);
    for (let p = 0; p < this.count; p++) { let bits = 0; for (let d = 0; d < 8; d++) { const a = d * Math.PI / 4, dx = Math.sin(a), dz = Math.cos(a); const low = w.raycast(X[p], Y[p] + 0.75, Z[p], dx, 0, dz, 1.5, SIGHT); if (low) { const high = w.raycast(X[p], Y[p] + 1.6, Z[p], dx, 0, dz, 1.6, SIGHT); bits |= (high ? 2 : 1) << (d * 2); } } this.cover[p] = bits; }
    this.indoor = new Uint8Array(this.count); for (let p = 0; p < this.count; p++) if (w.raycast(X[p], Y[p] + 1.5, Z[p], 0, 1, 0, 9, SIGHT)) this.indoor[p] = 1;
    this.g = new Float32Array(this.count); this.f = new Float32Array(this.count); this.from = new Int32Array(this.count); this.fromType = new Uint8Array(this.count); this.mark = new Int32Array(this.count); this.shut = new Int32Array(this.count); this.run = 0; this.heap = new Int32Array(this.count * 6 + 16);
  }
  #walkable(p, q, X, Y, Z) {
    const w = this.world, dx = X[q] - X[p], dz = Z[q] - Z[p]; let last = Y[p];
    for (const t of [0.2, 0.4, 0.6, 0.8, 1]) { const x = X[p] + dx * t, z = Z[p] + dz * t, hi = Math.max(Y[p], Y[q]), y = w.ground(x, z, 0.1, hi + 0.35); if (Math.abs(y - last) > 0.42) return false; last = y; if (!w.fits(x, z, 0.37, y + 0.47, H - 0.5)) return false; }
    return true;
  }
  // 行き来できない孤立した場所を除く
  #component() {
    const back = Array.from({ length: this.count }, () => []); this.edges.forEach((l, p) => l.forEach((e) => back[e[0]].push(p)));
    const flood = (next) => { const s = new Uint8Array(this.count), st = [this.nearest(-13, 0, 30, 3)]; s[st[0]] = 1; while (st.length) { const p = st.pop(); for (const q of next(p)) if (!s[q]) { s[q] = 1; st.push(q); } } return s; };
    const a = flood((p) => this.edges[p].map((e) => e[0])), b = flood((p) => back[p]); this.leave = b; this.ok = new Uint8Array(this.count); let n = 0; for (let p = 0; p < this.count; p++) if (a[p] && b[p]) { this.ok[p] = 1; n++; } this.usable = n;
  }
  // from=true なら、着地した屋根のように「出ていけるが戻れない場所」も出発点として認める
  nearest(x, y, z, reach = 3, from = false) {
    const n = this.n, okay = from ? this.leave : this.ok, i0 = Math.round((x + this.half) / STEP), k0 = Math.round((z + this.half) / STEP); let best = -1, bd = Infinity, any = -1, ad = Infinity;
    for (let r = 0; r <= reach; r++) {
      for (let k = k0 - r; k <= k0 + r; k++) for (let i = i0 - r; i <= i0 + r; i++) {
        if (Math.max(Math.abs(i - i0), Math.abs(k - k0)) !== r || i < 0 || k < 0 || i >= n || k >= n) continue; const c = this.cell[k * n + i]; if (!c) continue;
        for (const p of c) {
          if (okay && !okay[p]) continue; const d = Math.hypot(this.x[p] - x, this.z[p] - z) + Math.abs(this.y[p] - y) * 1.6; if (d < ad) { ad = d; any = p; }
          // 出発点は、壁を挟まずに歩いて行ける点を選ぶ
          if (d < bd && (!from || this.#reach(x, y, z, p))) { bd = d; best = p; }
        }
      }
      if (best >= 0 && bd < r) break;
    }
    return best >= 0 ? best : any;
  }
  #reach(x, y, z, p) {
    const w = this.world, dx = this.x[p] - x, dz = this.z[p] - z, d = Math.hypot(dx, dz), up = Math.max(y, this.y[p]); if (d < 0.05) return true;
    if (this.y[p] > y + 0.7) return false;
    return !w.raycast(x, up + 0.6, z, dx / d, 0, dz / d, d, SOLID) && !w.raycast(x, up + 1.3, z, dx / d, 0, dz / d, d, SOLID);
  }
  // A*。danger(p) は危ない場所の追加費用
  path(a, b, { danger = null, limit = 9000 } = {}) {
    if (a < 0 || b < 0) return null; if (a === b) return [{ p: b, type: 0 }];
    const { x, y, z, g, f, from, fromType, mark, shut, heap } = this, run = ++this.run; let n = 0;
    const h = (p) => { const dx = Math.abs(x[p] - x[b]), dz = Math.abs(z[p] - z[b]); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz) + Math.abs(y[p] - y[b]) * 0.4; };
    const push = (p) => { let i = n++; while (i > 0) { const u = (i - 1) >> 1; if (f[heap[u]] <= f[p]) break; heap[i] = heap[u]; i = u; } heap[i] = p; };
    const pop = () => { const top = heap[0], last = heap[--n]; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && f[heap[c + 1]] < f[heap[c]]) c++; if (f[heap[c]] >= f[last]) break; heap[i] = heap[c]; i = c; } if (n > 0) heap[i] = last; return top; };
    g[a] = 0; f[a] = h(a); from[a] = -1; mark[a] = run; push(a); let seen = 0;
    while (n > 0) {
      const p = pop(); if (shut[p] === run) continue; shut[p] = run; if (p === b) break; if (++seen > limit) return null;
      for (const e of this.edges[p]) { const q = e[0]; if (shut[q] === run) continue; const c = g[p] + e[1] + (danger ? danger(q) : 0); if (mark[q] === run && c >= g[q]) continue; if (n >= heap.length - 2) return null; g[q] = c; f[q] = c + h(q) * 1.02; from[q] = p; fromType[q] = e[2]; mark[q] = run; push(q); }
    }
    if (shut[b] !== run) return null; const out = []; for (let p = b; p >= 0; p = from[p]) out.push({ p, type: from[p] < 0 ? 0 : fromType[p] }); out.reverse(); return this.smooth(out);
  }
  // 歩ける区間の折れ曲がりを省く
  smooth(path) {
    const out = [path[0]]; let i = 0;
    while (i < path.length - 1) { let j = i + 1; if (path[j].type === 0) { while (j + 1 < path.length && path[j + 1].type === 0 && j - i < 14 && this.straight(path[i].p, path[j + 1].p)) j++; } out.push(path[j]); i = j; }
    return out;
  }
  straight(a, b) {
    const dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], d = Math.hypot(dx, dz), n = Math.ceil(d / 0.5), w = this.world; let y = this.y[a];
    for (let i = 1; i <= n; i++) { const t = i / n, x = this.x[a] + dx * t, z = this.z[a] + dz * t, g = w.ground(x, z, 0.12, y + 0.46); if (Math.abs(g - y) > 0.44) return false; if (!w.fits(x, z, 0.4, g + 0.47, H - 0.5)) return false; y = g; }
    return Math.abs(y - this.y[b]) < 0.4;
  }
  // (tx,tz) から隠れられるか。0 なし / 1 しゃがめば / 2 立っても
  hides(p, tx, tz) { const d = Math.round(Math.atan2(tx - this.x[p], tz - this.z[p]) / (Math.PI / 4)); return (this.cover[p] >> ((((d % 8) + 8) % 8) * 2)) & 3; }
  // 近くの点を集める
  around(x, z, r, out = []) { out.length = 0; const n = this.n, i0 = clamp(Math.floor((x - r + this.half) / STEP), 0, n - 1), i1 = clamp(Math.ceil((x + r + this.half) / STEP), 0, n - 1), k0 = clamp(Math.floor((z - r + this.half) / STEP), 0, n - 1), k1 = clamp(Math.ceil((z + r + this.half) / STEP), 0, n - 1); for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) { const c = this.cell[k * n + i]; if (c) for (const p of c) if (this.ok[p]) out.push(p); } return out; }
}
