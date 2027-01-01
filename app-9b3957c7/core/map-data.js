// マップ「ヴォルタ・シティ」（夜のネオン街）。当たり判定・見た目・ボットの道・光のベイクは、すべてこの1枚から作る。
// 高さ: ドック07 0 m ／ ネオン街 4 m ／ リアクターの丘 9 m。北が -Z、東が +X。
import { World, SOLID, BULLET, SIGHT, ALL } from './world.js';

export const AREAS = {
  yard: { name: 'ドック07', x: -30, z: 25 },
  town: { name: 'ネオン街', x: 40, z: 28 },
  ridge: { name: 'リアクターの丘', x: 0, z: -46 },
};
export const HALF = 70;

class Builder {
  constructor() { this.col = []; this.vis = []; this.rooms = []; this.spots = []; this.stack = [{ x: 0, y: 0, z: 0, yaw: 0 }]; this.area = 'yard'; }
  get o() { return this.stack[this.stack.length - 1]; }
  at(x, y, z, yaw, fn) { const p = this.p(x, y, z); this.stack.push({ x: p[0], y: p[1], z: p[2], yaw: this.o.yaw + yaw }); fn(); this.stack.pop(); }
  p(x, y, z) { const { x: ox, y: oy, z: oz, yaw } = this.o, c = Math.cos(yaw), s = Math.sin(yaw); return [ox + x * c + z * s, oy + y, oz - x * s + z * c]; }
  // y は下端。w = x幅, h = 高さ, d = z奥行き
  box(x, y, z, w, h, d, mat, { yaw = 0, mask = ALL, vis = 'box', hide = false, ...extra } = {}) {
    const p = this.p(x, y, z), a = this.o.yaw + yaw;
    if (mask) this.col.push({ x: p[0], z: p[2], yaw: a, hx: w / 2, hz: d / 2, y0: p[1], y1: p[1] + h, mask, mat, area: this.area });
    if (!hide) this.vis.push({ k: vis, x: p[0], y: p[1], z: p[2], yaw: a, w, h, d, mat, area: this.area, ...extra });
  }
  // ローカル -z 端の上面が h1、+z 端の上面が h2。stairs は見た目だけ段にする
  ramp(x, y, z, w, d, h1, h2, mat, { yaw = 0, stairs = false, thin = 0 } = {}) {
    const p = this.p(x, y, z), a = this.o.yaw + yaw;
    this.col.push({ x: p[0], z: p[2], yaw: a, hx: w / 2, hz: d / 2, y0: p[1], y1: p[1] + h1, y2: p[1] + h2, mask: ALL, mat, area: this.area });
    this.vis.push({ k: stairs ? 'stairs' : 'ramp', x: p[0], y: p[1], z: p[2], yaw: a, w, d, h1, h2, mat, area: this.area, thin });
  }
  cyl(x, y, z, r, h, mat, { mask = ALL, vis = 'cyl', hide = false, ...extra } = {}) {
    const p = this.p(x, y, z);
    if (mask) this.col.push({ x: p[0], z: p[2], r, y0: p[1], y1: p[1] + h, mask, mat, area: this.area });
    if (!hide) this.vis.push({ k: vis, x: p[0], y: p[1], z: p[2], yaw: this.o.yaw, r, h, mat, area: this.area, ...extra });
  }
  // 当たり判定のない飾り
  prop(k, x, y, z, extra = {}) { const p = this.p(x, y, z); const { yaw = 0, ...rest } = extra; this.vis.push({ k, x: p[0], y: p[1], z: p[2], yaw: this.o.yaw + yaw, area: this.area, ...rest }); }
  room(x, y, z, w, d, tier = 1) { const p = this.p(x, y, z); this.rooms.push({ x: p[0], y: p[1], z: p[2], w, d, yaw: this.o.yaw, tier, area: this.area }); }
  spot(x, y, z, tier = 1) { const p = this.p(x, y, z); this.spots.push({ x: p[0], y: p[1], z: p[2], tier, area: this.area }); }

  // ---- よく使う部品
  container(x, y, z, yaw, color, long = true) { this.box(x, y, z, 2.44, 2.6, long ? 6.1 : 3.05, color, { yaw, vis: 'container' }); }
  crate(x, y, z, s = 1, yaw = 0) { this.box(x, y, z, s, s, s, 'wood', { yaw, vis: 'crate' }); }
  barrier(x, y, z, yaw) { this.box(x, y, z, 2.4, 1.0, 0.55, 'concrete', { yaw, vis: 'barrier' }); }
  sandbags(x, y, z, yaw, w = 2.6) { this.box(x, y, z, w, 0.95, 0.7, 'canvas', { yaw, vis: 'sandbags' }); }
  barrel(x, y, z) { this.cyl(x, y, z, 0.32, 0.95, 'metal_r', { vis: 'barrel' }); }
  rock(x, y, z, r, h, seed) { this.cyl(x, y - 0.3, z, r * 0.86, h + 0.2, 'rock', { vis: 'rock', seed, rr: r }); }
  low(x, y, z, w, yaw, h = 1.05, mat = 'stone') { this.box(x, y, z, w, h, 0.45, mat, { yaw, vis: 'wallcap' }); }

  // 壁。openings: [{ at: 中心, w, y0, y1 }]（壁の中央が 0）。h は壁の高さ
  wall(x, y, z, len, h, yaw, mat, openings = [], t = 0.3, out = 1) {
    this.at(x, y, z, yaw, () => {
      const ops = openings.slice().sort((a, b) => a.at - b.at); let from = -len / 2;
      const seg = (a, b, y0, y1) => { if (b - a > 0.02 && y1 - y0 > 0.02) this.box((a + b) / 2, y0, 0, b - a, y1 - y0, t, mat, { vis: 'wall' }); };
      for (const o of ops) {
        const a = o.at - o.w / 2, b = o.at + o.w / 2; seg(from, a, 0, h); seg(a, b, 0, o.y0); seg(a, b, o.y1, h); from = b;
        this.prop(o.y0 > 0.2 ? 'window' : 'door', o.at, o.y0, 0, { w: o.w, h: o.y1 - o.y0, t, out, mat });
      }
      seg(from, len / 2, 0, h);
    });
  }

  // 家。sides: { n, s, e, w } に階ごとの開口。stairs は階段のある側（'w' か 'e'）
  house({ x, z, y = 4, w, d, floors = 2, fh = 3.3, mat, open, stairs = 'w', roof = 'flat', yaw = 0, tier = 1, balcony = null }) {
    this.at(x, y, z, yaw, () => {
      this.prop('trim', 0, 0, 0, { w, d, h: floors * fh, floors, fh, roof, mat });
      const t = 0.3, sw = 1.4, sl = 4.6;                                      // 階段の幅と長さ。w は偶数、x は整数にする（ボットの道の格子が階段の中心を通る）
      for (let f = 0; f < floors; f++) {
        const fy = f * fh, o = open[f] ?? {};
        this.wall(0, fy, -d / 2 + t / 2, w, fh, 0, mat, o.n, t, -1); this.wall(0, fy, d / 2 - t / 2, w, fh, 0, mat, o.s, t);
        this.wall(-w / 2 + t / 2, fy, 0, d - 2 * t, fh, Math.PI / 2, mat, o.w, t, -1); this.wall(w / 2 - t / 2, fy, 0, d - 2 * t, fh, Math.PI / 2, mat, o.e, t);
        // 部屋の床（1階は薄い敷板）
        if (f === 0) this.box(0, 0, 0, w - 2 * t, 0.06, d - 2 * t, 'planks', { vis: 'floor' });
        this.room(stairs === 'w' ? 0.8 : -0.8, fy + 0.06, 0, w - 3.6, d - 1.8, tier + (f > 0 ? 0.5 : 0)); this.prop('roomlamp', stairs === 'w' ? 0.8 : -0.8, fy + fh - 0.22, 0, {});
        // 上の床（階段の穴を空ける）。最上階の上は屋根
        const top = f === floors - 1, sy = fy + fh - 0.22, m = top ? 'roofing' : 'planks', dir = stairs === 'w' ? -1 : 1;
        if (!top) {
          const hx = dir * (w / 2 - t - sw / 2), hz0 = -d / 2 + t + 1.0, hz1 = hz0 + sl, iw = w - 2 * t, id = d - 2 * t;
          const flip = f % 2 === 1;                                           // 階ごとに向きを変える
          const z0 = flip ? -hz1 : hz0, z1 = flip ? -hz0 : hz1;
          this.box(-dir * sw / 2, sy, 0, iw - sw, 0.22, id, m, { vis: 'floor' });
          if (z0 - (-id / 2) > 0.05) this.box(hx, sy, (z0 - id / 2) / 2, sw, 0.22, z0 + id / 2, m, { vis: 'floor' });
          if (id / 2 - z1 > 0.05) this.box(hx, sy, (z1 + id / 2) / 2, sw, 0.22, id / 2 - z1, m, { vis: 'floor' });
          this.ramp(hx, fy + 0.06, (z0 + z1) / 2, sw, sl, flip ? fh - 0.06 : 0.04, flip ? 0.04 : fh - 0.06, 'planks', { stairs: true });
          this.box(hx - dir * (sw / 2 + 0.04), fy + fh, (z0 + z1) / 2, 0.08, 0.95, sl - 0.9, 'wood', { vis: 'rail', mask: SOLID });
        } else if (roof === 'flat') {
          this.box(0, sy, 0, w - 2 * t, 0.22, d - 2 * t, m, { vis: 'floor' });
          const ph = 0.75; for (const [px, pz, pw, a] of [[0, -d / 2 + 0.15, w, 0], [0, d / 2 - 0.15, w, 0], [-w / 2 + 0.15, 0, d - 0.6, Math.PI / 2], [w / 2 - 0.15, 0, d - 0.6, Math.PI / 2]]) this.box(px, fy + fh, pz, pw, ph, 0.3, mat, { yaw: a, vis: 'wallcap' });
          this.spot(w / 4, fy + fh + 0.02, -d / 5, tier + 0.7);
        } else {                                                             // 切妻屋根
          this.box(0, sy, 0, w - 2 * t, 0.22, d - 2 * t, 'planks', { vis: 'floor' });
          const rh = Math.min(2.4, d * 0.24); this.ramp(0, fy + fh, -d / 4 - 0.15, w + 0.7, d / 2 + 0.3, 0.12, rh, 'tile'); this.ramp(0, fy + fh, d / 4 + 0.15, w + 0.7, d / 2 + 0.3, rh, 0.12, 'tile');
        }
      }
      if (balcony) {                                                         // 2階の外に出られる台。屋根へよじ登る足場にもなる
        const { side, at: at0, w: bw = 4.6, d: bd = 1.7 } = balcony, at = side === 'n' || side === 'w' ? -at0 : at0, by = fh - 0.22, a = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 }[side], out = (side === 's' || side === 'n' ? d : w) / 2;
        this.at(0, 0, 0, a, () => { this.box(at, by, out + bd / 2, bw, 0.22, bd, 'planks', { vis: 'floor' }); this.box(at, by + 0.22, out + bd - 0.05, bw, 0.95, 0.09, 'wood', { vis: 'rail' }); for (const s of [-1, 1]) this.box(at + s * (bw / 2 - 0.05), by + 0.22, out + bd / 2, 0.09, 0.95, bd, 'wood', { vis: 'rail' }); for (const s of [-1, 1]) this.box(at + s * (bw / 2 - 0.12), 0, out + bd - 0.15, 0.16, by, 0.16, 'wood', { vis: 'post' }); });
      }
    });
  }
}

const D = (at, w = 1.5) => ({ at, w, y0: 0, y1: 2.35 });               // 出入口
const W = (at, w = 1.5) => ({ at, w, y0: 0.95, y1: 2.25 });            // 窓

function build() {
  const b = new Builder(), Q = Math.PI / 2;
  // ===== 地面 =====
  b.area = 'yard'; b.box(-30, -6, 23, 80, 6, 94, 'ground_yard', { vis: 'ground' });
  b.area = 'town'; b.box(40, -6, 23, 60, 10, 94, 'ground_town', { vis: 'ground' });
  b.area = 'ridge'; b.box(0, -6, -47, 140, 15, 46, 'ground_ridge', { vis: 'ground' });
  // 島のふち（見えない壁。弾は通る）
  for (const [x, z, w, d] of [[0, -HALF - 1, 144, 2], [0, HALF + 1, 144, 2], [-HALF - 1, 0, 2, 144], [HALF + 1, 0, 2, 144]]) b.box(x, -6, z, w, 60, d, 'none', { mask: SOLID, hide: true });

  // ===== 段をつなぐ坂 =====
  b.area = 'yard';
  b.ramp(3, 0, 42, 8, 14, 0, 4, 'asphalt', { yaw: Q });                   // ドック07 → 町（大通り）
  b.ramp(4.5, 0, 3, 5, 11, 0, 4, 'concrete', { yaw: Q, stairs: true });   // ドック07 → 町（階段）
  b.ramp(-50, 0, -14, 8, 20, 9, 0, 'asphalt');                            // ドック07 → 尾根
  b.area = 'town';
  b.ramp(53, 4, -16.5, 8, 15, 5, 0, 'asphalt');                           // 町 → 尾根（車道）
  b.ramp(23, 4, -17.5, 4, 13, 5, 0, 'stone', { stairs: true });           // 町 → 尾根（石段）
  // 坂の途中の遮蔽
  b.area = 'yard'; b.barrier(3, 2.0, 39.3, Q * 0.98); b.barrier(-52.5, 4.5, -14, 0.1);

  // ===== ドック07 =====
  // 倉庫 26 x 16、天窓つき。中二階あり
  b.at(-38, 0, 34, 0, () => {
    const w = 26, d = 16, h = 7, m = 'metal_g', big = (at, bw = 5) => ({ at, w: bw, y0: 0, y1: 4.4 });
    b.wall(0, 0, -d / 2, w, h, 0, m, [D(-8, 1.8), { at: 4, w: 6, y0: 3.4, y1: 5.2 }]); b.wall(0, 0, d / 2, w, h, 0, m, [D(7, 1.8), { at: -4, w: 7, y0: 3.4, y1: 5.2 }]);
    b.wall(-w / 2, 0, 0, d, h, Q, m, [big(0)]); b.wall(w / 2, 0, 0, d, h, Q, m, [big(1.5)]);
    // 屋根。天窓2本ぶんを空ける
    for (const [x, rw] of [[-10.75, 4.5], [0, 13], [10.75, 4.5]]) b.box(x, h, 0, rw, 0.25, d + 0.6, 'metal_g', { vis: 'roofsheet' });
    for (const x of [-7.5, 7.5]) for (const s of [-1, 1]) b.box(x, h, s * 6, 2, 0.25, 4.6, 'metal_g', { vis: 'roofsheet' });
    for (const x of [-8.6, 0, 8.6]) b.box(x, 6.55, 0, 0.3, 0.45, d, 'steel', { vis: 'beam' });
    // 中二階
    b.box(0, 3.1, -5.9, 18, 0.22, 4, 'grate', { vis: 'floor' }); b.ramp(-11, 0, -5.9, 1.8, 5.2, 0, 3.32, 'steel', { yaw: Q, stairs: true });
    b.box(0.5, 3.32, -3.95, 17, 0.95, 0.08, 'steel', { vis: 'rail', mask: SOLID }); for (const x of [-7, 0, 7]) b.box(x, 0, -4.1, 0.25, 3.1, 0.25, 'steel', { vis: 'post' });
    b.room(2, 3.34, -5.9, 12, 2.4, 2.2); b.room(0, 0, 2, 20, 9, 1.4);
    b.crate(-4, 0, 2, 1.3); b.crate(-2.7, 0, 2.1, 1.1, 0.2); b.crate(-3.5, 1.3, 2, 1, 0.3); b.container(5, 0, 2.5, Q, 'metal_b'); b.crate(9.6, 0, 5.6, 1.2); b.crate(-9.5, 0, 5.5, 1.4, 0.1); b.barrel(10.6, 0, -2); b.barrel(10, 0, -1.4); b.crate(4.5, 3.32, -6.6, 0.9);
  });
  // コンテナ置き場
  const box = (x, z, yaw, c, y = 0, long = true) => b.container(x, y, z, yaw, c, long);
  box(-16, 8, 0, 'metal_r'); box(-16, 14.4, 0, 'metal_b'); box(-16, 8, 0, 'metal_y', 2.6); box(-12.6, 11, 0, 'metal_g'); box(-22, 4, Q, 'metal_b'); box(-28.5, 4, Q, 'metal_o'); box(-25, 4, Q, 'metal_r', 2.6);
  box(-24, 13, 0.18, 'metal_y'); box(-8, 22, Q, 'metal_o'); box(-8, 25, Q, 'metal_r'); box(-7.6, 23.6, Q, 'metal_b', 2.6); box(-18, 24, 0.05, 'metal_g'); box(-1.5, 14, 0, 'metal_b', 0, false);
  box(-58, 12, 0, 'metal_b'); box(-58, 18.4, 0, 'metal_r'); box(-58, 15, 0, 'metal_o', 2.6); box(-62, 22, Q, 'metal_g'); box(-44, 8, Q, 'metal_y'); box(-46, 14, 0.4, 'metal_r', 0, false);
  box(-60, 40, 0, 'metal_y'); box(-57.2, 40, 0, 'metal_b'); box(-57.2, 40, 0, 'metal_o', 2.6); box(-57.2, 46.4, 0, 'metal_g'); b.crate(-55.2, 0, 42, 1.2);
  b.spot(-57.2, 5.22, 40, 2.4); b.spot(-25, 5.22, 4, 2.4); b.spot(-16, 5.22, 8, 2); b.spot(-58, 5.22, 15, 2.2); b.spot(-7.6, 5.22, 23.6, 2.2);
  // 燃料タンクと点検通路
  b.cyl(-14, 0, 56, 4.6, 5.4, 'paint_w', { vis: 'tank' }); b.cyl(-28, 0, 60, 4.6, 5.4, 'paint_w', { vis: 'tank' }); b.box(-21, 5.4, 58, 10, 0.2, 1.6, 'grate', { yaw: 0.28, vis: 'floor' });
  b.box(-21, 0, 58, 0.3, 5.4, 0.3, 'steel', { vis: 'post' }); b.ramp(-14, 0, 47, 1.8, 9.2, 0, 5.4, 'steel', { stairs: true, thin: 0.25 }); b.spot(-14, 5.42, 56, 2.4); b.spot(-28, 5.42, 60, 2.2);
  // 門形クレーン（目印。上には乗れない高さ）
  for (const x of [-66, -44]) for (const z of [54, 62]) b.box(x, 0, z, 0.8, 11, 0.8, 'metal_y', { vis: 'girder' });
  b.box(-55, 11, 54, 24, 1.1, 0.8, 'metal_y', { vis: 'girder' }); b.box(-55, 11, 62, 24, 1.1, 0.8, 'metal_y', { vis: 'girder' }); b.box(-52, 12.1, 58, 3, 1.4, 9, 'metal_y', { vis: 'girder' }); b.box(-52, 7.5, 58, 2.44, 2.6, 6.1, 'metal_b', { vis: 'container' }); b.prop('cable', -52, 10.1, 58, { h: 2 });
  // 小屋と小物
  b.house({ x: -60, z: -2, y: 0, w: 8, d: 7, floors: 1, mat: 'concrete', open: [{ e: [D(0, 1.7)], n: [W(1)], s: [W(-1, 2), D(2.3, 1.3)], w: [W(0)] }], tier: 1.2 });
  b.house({ x: -30, z: -12, y: 0, w: 11, d: 8, floors: 1, mat: 'concrete', open: [{ s: [D(-3, 1.8), W(1.5, 2.4)], n: [D(3, 1.6)], e: [W(0, 2)], w: [W(1), W(-1.6)] }], tier: 1.4 });
  for (const [x, z, a] of [[-36, 16, 0], [-32, 18.5, Q], [-42, 20, 0.3], [-4, 32, 0], [-9, 34, 0.9], [-26, 48, 0], [-40, 50, Q], [-46, 27, Q], [-20, 34, 0.2], [-6, 6, Q], [-10, -4, 0.4], [-20, -8, 0], [-42, -4, 0.7], [-34, 60, 0.2], [2, 60, Q], [-4, 50, 0.3]]) b.barrier(x, 0, z, a);
  for (const [x, z, s, a] of [[-21, 17, 1.2, 0.2], [-22.3, 17.4, 0.9, 0.7], [-34, 22.5, 1.3, 0], [-5, 40, 1.2, 0.3], [-48, 34, 1.3, 0.1], [-52, 28, 1.1, 0.5], [-52.9, 29.2, 1.4, 0], [-63, 32, 1.3, 0.2], [-24, 40, 1.3, 0], [-23, 41.4, 1.0, 0.4], [6, 24, 1.3, 0.1], [7.2, 25.2, 1.1, 0.6], [-1, -9, 1.3, 0.2], [-35, 46.5, 1.2, 0.1], [6.8, 10, 1.4, 0]]) b.crate(x, 0, z, s, a);
  for (const [x, z] of [[-33.6, 12], [-33, 12.6], [-10, 40], [-9.4, 40.5], [-47, 40], [-64, 8], [-5, 18], [-27, -6], [3, 34]]) b.barrel(x, 0, z);
  b.box(8.6, 0, 18, 2.4, 2.1, 5, 'metal_o', { vis: 'truck' }); b.box(-28, 0, 26 - 4, 2.2, 1.9, 4.4, 'metal_y', { yaw: 1.2, vis: 'truck' });
  b.prop('lamp', -31, 0, 9, { h: 7 }); b.prop('lamp', -6, 0, 45, { h: 7 }); b.prop('lamp', -50, 0, 22, { h: 7 }); b.prop('lamp', -20, 0, 50, { h: 7 });

  // ===== ネオン街（y = 4） =====
  b.area = 'town';
  b.house({ x: 22, z: 6, w: 12, d: 10, floors: 2, mat: 'plaster_w', stairs: 'w', balcony: { side: 's', at: 2.6 }, open: [{ s: [D(-2), W(2.6)], n: [D(3), W(-1.5)], e: [W(0, 1.8), D(3)], w: [W(2.6)] }, { s: [D(2.6), W(-2)], n: [W(-1), W(3)], e: [W(1.6), W(-2)], w: [W(3)] }] });
  b.house({ x: 39, z: 3, w: 12, d: 9, floors: 1, mat: 'plaster_o', open: [{ s: [D(-3.4), W(0, 2.2), D(3.6)], n: [D(0), W(-3.6), W(3.6)], e: [D(0)], w: [W(0, 2)] }], tier: 1.2 });
  b.house({ x: 57, z: 8, w: 12, d: 11, floors: 2, mat: 'plaster_r', stairs: 'e', balcony: { side: 'w', at: 1.5 }, open: [{ w: [D(-3), W(1.5)], s: [D(2), W(-2)], n: [W(1.4), D(-3)], e: [W(-3)] }, { w: [D(1.5), W(-2.4)], s: [W(2), W(-2)], n: [W(0, 2.2)], e: [W(3.5)] }], tier: 1.4 });
  b.house({ x: 21, z: 29, w: 10, d: 12, floors: 2, mat: 'plaster_o', stairs: 'w', roof: 'gable', open: [{ e: [D(-2), W(2)], s: [D(1), W(-2.6)], n: [D(1.6)], w: [W(4)] }, { e: [W(-3), W(0), W(3)], s: [W(1, 2)], n: [W(1, 2)], w: [W(4)] }], tier: 1.2 });
  b.house({ x: 60, z: 30, w: 10, d: 11, floors: 2, mat: 'plaster_w', stairs: 'e', balcony: { side: 'w', at: -1 }, open: [{ w: [D(2.5), W(-1.5)], s: [D(-2)], n: [D(-1), W(2)], e: [W(3.6)] }, { w: [D(-1), W(3)], s: [W(-2)], n: [W(0, 2)], e: [W(3.6)] }], tier: 1.3 });
  b.house({ x: 23, z: 54, w: 13, d: 10, floors: 1, mat: 'plaster_r', roof: 'gable', open: [{ n: [D(2), W(-3)], e: [D(0, 1.8)], s: [W(-3), D(3)], w: [D(-2)] }], tier: 1.2 });
  // 時計塔: 3階建て。屋上がジップラインの終点
  b.house({ x: 42, z: 54, w: 10, d: 9, floors: 3, mat: 'plaster_w', stairs: 'w', balcony: { side: 'n', at: -1.2 }, open: [{ n: [D(0, 1.8)], s: [D(1)], e: [D(-1.5)], w: [W(3)] }, { n: [D(-1.2), W(2)], s: [W(0, 2)], e: [W(0, 2)], w: [W(-3)] }, { n: [W(0, 2.4)], s: [W(0, 2.4)], e: [W(0, 2.4)], w: [W(3)] }], tier: 1.7 });
  b.at(42, 4 + 9.9, 54, 0, () => { for (const [x, z] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) b.box(x, 0, z, 0.35, 3, 0.35, 'plaster_w', { vis: 'post' }); b.box(0, 3, 0, 4.6, 0.3, 4.6, 'tile', { vis: 'box' }); b.prop('spire', 0, 3.3, 0, { h: 3.4, w: 4.4, mat: 'tile' }); b.prop('bell', 0, 2.1, 0); });
  b.house({ x: 60, z: 54, w: 12, d: 11, floors: 2, mat: 'plaster_o', stairs: 'e', balcony: { side: 'w', at: 0 }, open: [{ w: [D(0), W(3.4)], n: [D(-2), W(2)], s: [D(0)], e: [W(3.6)] }, { w: [D(0), W(-3)], n: [W(-2), W(2)], s: [W(0, 2)], e: [W(3.6)] }], tier: 1.3 });
  // 広場と噴水
  b.cyl(40, 4, 28, 3.4, 0.7, 'stone', { vis: 'fountain' }); b.cyl(40, 4.7, 28, 0.7, 1.9, 'stone', { vis: 'pillar' });
  for (const [x, z, a] of [[33, 20, 0], [47, 21, 0.2], [32, 36, 0.4], [48, 37, -0.2], [50, 28, Q], [30, 27, Q]]) b.low(x, 4, z, 3.2, a);
  for (const [x, z, a, c] of [[35, 14, 0, 'cloth_r'], [44, 14, 0, 'cloth_b'], [46, 42, Q, 'cloth_y'], [33, 43, Q, 'cloth_r']]) b.at(x, 4, z, a, () => { b.box(0, 0, 0, 2.6, 0.95, 0.9, 'wood', { vis: 'stall' }); for (const s of [-1, 1]) b.box(s * 1.3, 0, 0.9, 0.08, 2.3, 0.08, 'wood', { vis: 'post' }); b.prop('awning', 0, 2.3, 0.1, { w: 3, d: 2.2, mat: c }); });
  for (const [x, z, s, a] of [[29, 12, 1.1, 0.2], [48.5, 8, 1.2, 0], [49.4, 9.2, 0.9, 0.5], [30, 48, 1.2, 0.1], [51, 46, 1.2, 0.3], [52, 60, 1.1, 0], [14, 44, 1.3, 0.1], [33, 62, 1.2, 0.2], [66, 42, 1.2, 0], [15, 20, 1.2, 0.3], [66, 18, 1.3, 0.1]]) b.crate(x, 4, z, s, a);
  for (const [x, z, a] of [[13, 12, Q], [12.2, 30, Q], [12.2, 52, Q], [36, 63, 0], [54, 41, 0], [30, -4, 0.2], [45, -7, 0], [62, -6, 0.4], [16, -8, 0], [54, 20, 0.1], [38, -14, 0], [64, 64, Q]]) b.low(x, 4, z, 3, a);
  b.box(33, 4, -6, 2.3, 2, 4.6, 'metal_b', { yaw: 0.3, vis: 'truck' }); b.crate(35.4, 4, -8.4, 1.2, 0.3);
  // 家と家をつなぐ板の橋（2階の高さ）
  b.box(21.5, 7.08, 17.1, 1.5, 0.2, 12.4, 'planks', { vis: 'floor' });
  for (const [x, z] of [[30.5, 9.5], [50, 16], [29, 40], [53, 36], [35, 47], [50, 62]]) b.cyl(x, 4, z, 0.55, 0.7, 'plaster_r', { vis: 'planter' });
  b.prop('lamp', 34, 4, 24, { h: 4.4, small: 1 }); b.prop('lamp', 46, 4, 33, { h: 4.4, small: 1 }); b.prop('lamp', 28, 4, 45, { h: 4.4, small: 1 }); b.prop('lamp', 50, 4, 1, { h: 4.4, small: 1 }); b.prop('lamp', 15, 4, 37, { h: 4.4, small: 1 });
  b.prop('bunting', 30.5, 8.4, 24, { to: [54, 8.6, 26] }); b.prop('bunting', 27, 8.2, 34, { to: [54, 8.4, 33] }); b.prop('bunting', 27.6, 8.4, 9, { to: [51, 8.2, 11] });

  // ===== リアクターの丘（y = 9） =====
  b.area = 'ridge';
  for (const [i, [x, z]] of [[-42, -50], [2, -56], [45, -52]].entries()) { b.cyl(x, 9, z, 4.2, 1.1, 'concrete', { vis: 'plinth' }); b.cyl(x, 10.1, z, 1.55, 24, 'paint_w', { vis: 'turbine', phase: i * 1.7 }); b.spot(x + 3, 10.12, z + 1.2, 1.8); b.ramp(x, 9, z + 6, 2.4, 4, 1.1, 0, 'concrete'); }
  // 観測所
  b.at(20, 9, -44, 0, () => {
    b.house({ x: 0, z: 0, y: 0, w: 16, d: 11, floors: 1, fh: 3.6, mat: 'concrete', open: [{ s: [D(-5, 1.8), W(0, 3), W(5, 2.4)], n: [W(-4, 2.4), D(4, 1.8)], e: [D(1.5, 1.8)], w: [W(0, 2.4)] }], tier: 2 });
    b.box(1.5, 0, 0.5, 0.25, 3.38, 6, 'concrete', { vis: 'wall' }); b.ramp(-9, 0, -1, 1.8, 7.2, 0, 3.62, 'steel', { stairs: true, thin: 0.25 }); b.box(-8.6, 3.38, 3.4, 1.4, 0.24, 1.8, 'grate', { vis: 'floor' });
    b.crate(-4, 3.6, 2, 1.1); b.crate(4, 3.6, -2, 1.2, 0.3); b.prop('dish', 5, 3.6, 3); b.spot(-2, 3.62, -2, 2.4); b.crate(5, 0.06, -3, 1.1); b.crate(-3, 0.06, 2.5, 1);
  });
  // 見張り台。ジップラインの始点
  b.at(-18, 9, -38, 0, () => {
    for (const x of [-2.2, 2.2]) for (const z of [-2.2, 2.2]) b.box(x, 0, z, 0.28, 4.6, 0.28, 'wood', { vis: 'post' });
    b.box(0, 4.6, 0, 5, 0.22, 5, 'planks', { vis: 'floor' }); b.ramp(-6.2, 0, 0, 1.7, 7.4, 0, 4.82, 'planks', { yaw: Q, stairs: true, thin: 0.25 });
    for (const [x, z, w, a] of [[0, -2.45, 5, 0], [2.45, 0, 5, Q], [-2.45, -1.72, 1.5, Q], [-2.45, 1.72, 1.5, Q]]) b.box(x, 4.82, z, w, 0.95, 0.1, 'wood', { yaw: a, vis: 'rail' });
    for (const x of [-2.2, 2.2]) for (const z of [-2.2, 2.2]) b.box(x, 4.82, z, 0.16, 2.4, 0.16, 'wood', { vis: 'post' }); b.box(0, 7.2, 0, 5.6, 0.16, 5.6, 'metal_r', { vis: 'roofsheet' }); b.spot(1, 4.84, -1, 2.6);
  });
  // 太陽電池の列（低い遮蔽）
  for (const [x, z] of [[-58, -36], [-58, -41], [-58, -46], [30, -62], [36, -62]]) b.ramp(x, 9, z, 6, 1.6, 1.35, 0.5, 'solar', { thin: 0.1 });
  // 岩
  for (const [x, z, r, h, s] of [[-30, -32, 2.3, 2.4, 1], [-27, -58, 2.8, 3, 2], [-52, -60, 2.4, 2.2, 3], [-12, -48, 1.9, 1.8, 4], [-6, -34, 2.2, 2.2, 5], [8, -33, 1.6, 1.5, 6], [12, -62, 2.6, 2.6, 7], [34, -33, 2.3, 2.2, 8], [56, -40, 2.5, 2.8, 9], [60, -60, 2.8, 2.6, 10], [35, -50, 1.5, 1.4, 11], [-64, -30, 2, 2, 12], [-34, -42, 1.5, 1.3, 13], [-2, -66, 2, 1.8, 14], [52, -30, 1.6, 1.3, 15], [-20, -64, 1.7, 1.5, 16]]) b.rock(x, 9, z, r, h, s);
  for (const [x, z, a, w] of [[-26, -46, 0.3, 2.6], [-8, -42, 0, 3], [4, -44, Q, 2.6], [28, -36, 0.2, 2.6], [40, -42, Q, 2.6], [50, -48, 0.2, 2.6], [-46, -38, Q, 2.6], [-36, -62, 0.1, 2.6], [-50, -52, 0.6, 2.6], [10, -52, 0.4, 2.6], [62, -48, Q, 2.6], [-6, -28, 0, 2.8], [30, -27.5, 0, 2.8]]) b.sandbags(x, 9, z, a, w);
  for (const [x, z, s, a] of [[-15, -30, 1.2, 0.2], [44, -32, 1.3, 0.3], [-44, -30, 1.2, 0], [32, -44, 1.1, 0.4], [-62, -54, 1.3, 0.1], [50, -64, 1.2, 0.2]]) b.crate(x, 9, z, s, a);
  b.box(-34, 9, -28, 2.3, 2, 4.6, 'metal_g', { yaw: 1.3, vis: 'truck' });
  // 崖ぎわの手すり
  for (const [x0, x1] of [[-44, -22], [-8, 6], [28, 46]]) b.box((x0 + x1) / 2, 9, -24.35, x1 - x0, 1.0, 0.12, 'steel', { vis: 'rail', mask: SOLID });
  b.area = 'town'; for (const [z0, z1] of [[-20, -6], [10, 34], [52, 68]]) b.box(10.35, 4, (z0 + z1) / 2, z1 - z0, 1.0, 0.12, 'steel', { yaw: Q, vis: 'rail', mask: SOLID });
  // ふちの低い壁
  for (const [area, y, list] of [['yard', 0, [[-30, 69.4, 80, 0], [-69.4, 23, 93, Q]]], ['town', 4, [[40, 69.4, 60, 0], [69.4, 23, 93, Q]]], ['ridge', 9, [[0, -69.4, 140, 0], [-69.4, -47, 45, Q], [69.4, -47, 45, Q]]]]) { b.area = area; for (const [x, z, w, a] of list) b.box(x, y, z, w, 0.95, 0.5, 'stone', { yaw: a, vis: 'wallcap' }); }
  // 木（風で曲がった松）。幹だけ当たる
  const tree = (x, y, z, h, s) => b.cyl(x, y, z, 0.28, h * 0.6, 'bark', { vis: 'tree', hh: h, seed: s });
  b.area = 'ridge'; [[-62, -64, 7, 1], [-24, -52, 6, 2], [28, -56, 6.5, 3], [64, -34, 7, 4], [-8, -61, 6, 5], [54, -57, 6, 6], [-54, -28, 5.5, 7], [12, -30, 5.5, 8], [-66, -44, 6, 9]].forEach(([x, z, h, s]) => tree(x, 9, z, h, s));
  b.area = 'town'; [[15, 63, 6, 11], [48, 27 + 18, 5, 12], [31, 3, 5, 13], [67, 25, 6, 14], [16, -2, 5.5, 15], [66, -14, 6, 16], [42, -18, 5.5, 17]].forEach(([x, z, h, s]) => tree(x, 4, z, h, s));
  b.area = 'yard'; [[-67, 2, 5, 21], [-3, -18, 5.5, 22], [6, 66, 6, 23], [-66, 66, 6, 24], [-26, -20, 5, 25]].forEach(([x, z, h, s]) => tree(x, 0, z, h, s));
  // 島のふもと・遠景・浮き草は見た目だけなので Blender 側で足す
  b.spot(-13, 0.02, 18, 1); b.spot(-40, 0.02, 12, 1); b.spot(-6, 0.02, 28, 1.2); b.spot(-63, 0.02, 48, 1.2); b.spot(40, 4.02, 22, 1.2); b.spot(38, 4.02, 40, 1.2); b.spot(-10, 9.02, -58, 1.4); b.spot(-48, 9.02, -58, 1.4); b.spot(38, 9.02, -36, 1.3); b.spot(60, 9.02, -52, 1.5); b.spot(-30, 9.02, -46, 1.3); b.spot(28, 4.02, -10, 1.1); b.spot(60, 4.02, -14, 1.1);
  return b;
}

export function createMap() {
  const b = build(), world = new World({ minX: -76, minZ: -76, maxX: 76, maxZ: 76 });
  for (const c of b.col) world.add(c);
  const zip = (a, c) => { const d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], len = Math.hypot(...d); return { a, b: c, len, dx: d[0] / len, dy: d[1] / len, dz: d[2] / len }; };
  return {
    world, visuals: b.vis, rooms: b.rooms, spots: b.spots,
    zips: [zip([-18, 9 + 7.0, -35.2], [42, 4 + 9.9 + 2.9, 49.3]), zip([-57.2, 5.2 + 2.6, 38], [-47, 9 + 2.8, -27]), zip([12.6, 4 + 2.6, 24], [-24, 9 + 2.7, -26.5])],
    pads: [{ x: -14, y: 0, z: -15.5, r: 1.25, vx: 0, vy: 20.5, vz: -9.5 }, { x: 63, y: 4, z: -11, r: 1.25, vx: 0, vy: 15.5, vz: -13.5 }, { x: 4.5, y: 0, z: 29, r: 1.25, vx: 8.5, vy: 13.2, vz: 0 }],
    starts: [[-60, 58], [-62, 4], [-34, -4], [18, 66], [62, 44], [44, -4], [-56, -62], [58, -62], [-6, -46]].map(([x, z]) => ({ x, z })),
    areas: AREAS,
  };
}
export { SOLID, BULLET, SIGHT, ALL };
