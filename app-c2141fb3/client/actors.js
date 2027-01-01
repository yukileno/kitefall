// 人物（自分以外の全員と、三人称のときの自分）の姿勢と描画。姿勢は「数字の並び」を状態ごとに用意し、重みで混ぜる
import * as THREE from 'three'; import { Rig, HandFit, qrot, qbasis, qmul, qeuler } from './rig.js'; import { Skins } from './skins.js'; import { HEROES } from '../core/heroes.js'; import { WEAPON_IDS } from '../core/weapons.js';
const { sin, cos, min, max, abs, hypot, exp, PI } = Math, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ease = (t) => t * t * (3 - 2 * t), lerp = (a, b, k) => a + (b - a) * k;
// 姿勢の並び。足は休みの足首からのずれ、手と銃は人物の座標（足もとが原点、+Z 前、+X 左、身長 1.76 m の人を基準）
const K = 'hx hy hz hp hw hr sp sw sr np nw nr lx ly lz lp lw rx ry rz rp rw gx gy gz dx dy dz ux uy uz fl Lx Ly Lz Lfx Lfy Lfz fr Rx Ry Rz Rfx Rfy Rfz kl kr'.split(' '), I = Object.fromEntries(K.map((k, i) => [k, i])), N = K.length;
const pose = (o) => { const p = new Float64Array(N).fill(NaN); for (const k in o) p[I[k]] = o[k]; return p; };
const mix = (out, p, w) => { if (w <= 0.001) return; for (let i = 0; i < N; i++) if (p[i] === p[i]) out[i] += (p[i] - out[i]) * w; };
const STAND = { hx: 0, hy: -0.035, hz: -0.02, hp: 0.03, hw: -0.22, hr: 0, sp: 0.1, sw: -0.22, sr: 0, np: -0.06, nw: 0.4, nr: -0.04, lx: 0.03, ly: 0, lz: 0.17, lp: 0, lw: 0.05, rx: -0.05, ry: 0, rz: -0.17, rp: 0.06, rw: -0.42, gx: -0.12, gy: 1.3, gz: 0.31, dx: 0.02, dy: -0.04, dz: 1, ux: 0.08, uy: 1, uz: 0, fl: 0, Lx: 0.2, Ly: 1.1, Lz: 0.3, Lfx: 0, Lfy: 0.2, Lfz: 1, fr: 0, Rx: -0.2, Ry: 1.1, Rz: 0.3, Rfx: 0, Rfy: 0.2, Rfz: 1, kl: 0.12, kr: -0.3 };
const P = {
  run: pose({ hp: 0.2, sp: 0.2, hw: 0, sw: -0.05, nw: 0.05, np: -0.3, gx: 0.02, gy: 1.16, gz: 0.3, dx: 0.72, dy: -0.42, dz: 0.5, ux: 0.3, uy: 0.8, uz: 0.35, hy: -0.06 }),
  crouch: pose({ hy: -0.4, hz: -0.08, hp: 0.16, sp: 0.22, np: -0.22, lz: 0.26, rz: -0.24, rp: 0.55, gy: 0.98, gz: 0.33, kl: 0.25, kr: -0.45 }),
  air: pose({ hy: 0, hp: 0.12, sp: 0.1, ly: 0.26, lz: 0.2, lp: 0.25, ry: 0.14, rz: -0.3, rp: 0.8, gy: 1.26 }),
  slide: pose({ hy: -0.62, hz: -0.12, hp: -0.62, hw: -0.35, sp: 0.5, sw: 0.05, np: 0.1, lx: 0.06, ly: 0.03, lz: 0.72, lp: -0.55, rx: -0.12, ry: 0.0, rz: 0.12, rp: 0.75, gy: 0.86, gz: 0.2, kl: 0.1, kr: -0.8 }),
  down: pose({ hx: 0, hy: -0.5, hz: -0.1, hp: 1.0, hw: 0, sp: 0.18, sw: 0, np: -0.62, nw: 0, lx: 0.05, ly: 0.02, lz: -0.55, lp: 1.35, rx: -0.05, ry: 0.02, rz: -0.55, rp: 1.35, fl: 1, Lx: 0.24, Ly: 0.07, Lz: 0.46, Lfx: 0.1, Lfy: -0.35, Lfz: 1, fr: 1, Rx: -0.24, Ry: 0.07, Rz: 0.46, Rfx: -0.1, Rfy: -0.35, Rfz: 1, kl: 0.2, kr: -0.2, gy: 0.5 }),
  kneel: pose({ hy: -0.47, hz: -0.05, hp: 0.34, hw: 0, sp: 0.42, sw: 0, np: 0.12, nw: 0, lz: 0.3, rz: -0.36, rp: 1.0, fl: 1, Lx: 0.13, Ly: 0.55, Lz: 0.58, Lfx: -0.2, Lfy: -0.5, Lfz: 0.85, fr: 1, Rx: -0.13, Ry: 0.55, Rz: 0.58, Rfx: 0.2, Rfy: -0.5, Rfz: 0.85, kl: 0.2, kr: -0.25 }),
  climb: pose({ hy: -0.06, hz: 0.02, hp: 0.05, hw: 0, sp: -0.02, sw: 0, np: -0.35, nw: 0, lz: 0.22, ly: 0.3, lp: 0.5, rz: 0.22, ry: 0.3, rp: 0.5, fl: 1, Lx: 0.2, Ly: 1.72, Lz: 0.3, Lfx: 0, Lfy: 1, Lfz: 0.2, fr: 1, Rx: -0.2, Ry: 1.72, Rz: 0.3, Rfx: 0, Rfy: 1, Rfz: 0.2, kl: 0.4, kr: -0.4 }),
  zip: pose({ hp: 0.1, hw: 0.1, sp: 0.05, np: -0.1, lz: -0.1, ly: 0.1, lp: 0.6, rz: 0.1, ry: 0.16, rp: 0.5, fl: 1, Lx: 0.1, Ly: 2.02, Lz: 0.06, Lfx: -0.4, Lfy: 0.9, Lfz: 0.1, gy: 1.2 }),
  glide: pose({ hy: 0.02, hp: 0.62, hw: 0, sp: 0.08, sw: 0, np: -0.62, nw: 0, lz: -0.55, ly: 0.32, lp: 1.2, rz: -0.62, ry: 0.4, rp: 1.25, rw: -0.1, fl: 1, Lx: 0.33, Ly: 1.78, Lz: 0.72, Lfx: -0.1, Lfy: 0.75, Lfz: 0.65, fr: 1, Rx: -0.33, Ry: 1.78, Rz: 0.72, Rfx: 0.1, Rfy: 0.75, Rfz: 0.65, kl: 0.05, kr: -0.05 }),
  heal: pose({ gx: -0.2, gy: 1.06, gz: 0.24, dx: 0.35, dy: -0.75, dz: 0.55, fl: 1, Lx: 0.06, Ly: 1.32, Lz: 0.26, Lfx: -0.8, Lfy: 0.45, Lfz: -0.3, np: 0.2, nw: 0.1 }),
  butt: pose({ sw: 0.55, hw: 0.2, sp: 0.2, nw: -0.4, gx: 0.02, gy: 1.36, gz: 0.52, dx: 0.88, dy: 0.42, dz: 0.2, ux: -0.4, uy: 0.9, uz: 0.1 }),
  cast: pose({ fl: 1, Lx: 0.16, Ly: 1.5, Lz: 0.56, Lfx: 0, Lfy: 0.5, Lfz: 0.85, sw: -0.4, np: -0.1, gy: 1.16 }),
  win: pose({ hw: 0, sw: 0, nw: 0, sp: -0.04, np: -0.12, fr: 1, Rx: -0.2, Ry: 2.0, Rz: 0.12, Rfx: 0.1, Rfy: 1, Rfz: 0.1, fl: 1, Lx: 0.3, Ly: 0.98, Lz: 0.08, Lfx: -0.7, Lfy: -0.2, Lfz: -0.3, lz: 0.02, rz: -0.02, lx: 0.08, rx: -0.08 }),
  // とどめ: 構える → 右から払う → 上から打ち下ろす → 残心
  f0: pose({ hy: -0.12, hp: 0.1, hw: -0.5, sp: 0.1, sw: -0.6, nw: 0.9, fl: 1, Lx: 0.3, Ly: 1.2, Lz: 0.42, Lfx: 0, Lfy: 0.2, Lfz: 1, fr: 1, Rx: -0.62, Ry: 1.36, Rz: -0.12, Rfx: -0.7, Rfy: 0.4, Rfz: 0.2, lz: 0.3, rz: -0.3, rp: 0.3 }),
  f1: pose({ hy: -0.2, hp: 0.24, hw: 0.5, sp: 0.2, sw: 0.7, nw: -0.9, fl: 1, Lx: 0.34, Ly: 1.05, Lz: -0.05, Lfx: 0.4, Lfy: -0.2, Lfz: 0.3, fr: 1, Rx: 0.42, Ry: 1.04, Rz: 0.5, Rfx: 0.85, Rfy: -0.1, Rfz: 0.5, lz: 0.4, rz: -0.36, rp: 0.7 }),
  f2: pose({ hy: 0.02, hp: -0.1, hw: 0.15, sp: -0.16, sw: 0.1, nw: -0.1, fl: 1, Lx: 0.12, Ly: 1.9, Lz: 0.05, Lfx: -0.1, Lfy: 0.9, Lfz: -0.3, fr: 1, Rx: -0.06, Ry: 1.98, Rz: 0.0, Rfx: 0.05, Rfy: 0.9, Rfz: -0.35, lz: 0.28, rz: -0.3, rp: 0.6 }),
  f3: pose({ hy: -0.34, hp: 0.42, hw: -0.1, sp: 0.5, sw: -0.1, nw: 0.1, np: -0.4, fl: 1, Lx: 0.1, Ly: 0.62, Lz: 0.66, Lfx: -0.1, Lfy: -0.6, Lfz: 0.8, fr: 1, Rx: -0.02, Ry: 0.6, Rz: 0.72, Rfx: 0.05, Rfy: -0.6, Rfz: 0.8, lz: 0.44, rz: -0.44, rp: 0.9 }),
  relax: pose({ gx: 0.0, gy: 1.04, gz: 0.27, dx: 0.8, dy: -0.34, dz: 0.4, ux: 0.25, uy: 0.9, uz: 0.35, hw: -0.12, sw: -0.02, nw: 0.12, np: -0.04, lx: 0.02, lz: 0.05, rz: -0.06, rx: -0.02, hx: 0.03, hr: 0.03 }),
  victim: pose({ hy: -0.45, hp: 0.05, hz: 0, sp: 0.1, np: -0.2, lz: -0.42, rz: -0.42, lp: 1.35, rp: 1.35, ly: 0.02, ry: 0.02, fl: 1, Lx: 0.24, Ly: 0.72, Lz: 0.3, Lfy: 0.3, Lfz: 0.9, fr: 1, Rx: -0.2, Ry: 1.02, Rz: 0.4, Rfy: 0.7, Rfz: 0.6 }),
};
// 打ち下ろしは 0.62（match.js が当たりを出す時刻）に合わせる
const FIN = [[0, 'f0'], [0.13, 'f0'], [0.22, 'f1'], [0.34, 'f1'], [0.5, 'f2'], [0.56, 'f2'], [0.62, 'f3'], [1, 'f3']];
const damp = (a, b, k, dt) => a + (b - a) * (1 - exp(-k * dt)), T = new Float64Array(24), GR = new Float64Array(4); qbasis(GR, 0, 0, 0, 1, 0, 1, 0); GR[0] *= -1; GR[1] *= -1; GR[2] *= -1;

export class Body {
  constructor(def, guns) {
    const r = (this.rig = new Rig(def)); this.guns = guns; const x = r.ix; this.b = x; this.k = def.tall / 1.76; this.C = pose(STAND); this.base = pose(STAND);
    this.aL = r.limb('aL', x.left_arm, x.left_elbow, x.left_hand, [0, 0, -1]); this.aR = r.limb('aR', x.right_arm, x.right_elbow, x.right_hand, [0, 0, -1]); this.lL = r.limb('lL', x.left_leg, x.left_knee, x.left_foot, [0, 0, 1]); this.lR = r.limb('lR', x.right_leg, x.right_knee, x.right_foot, [0, 0, 1]); this.hL = new HandFit(def.hands.left); this.hR = new HandFit(def.hands.right);
    this.w = { crouch: 0, air: 0, slide: 0, run: 0, ads: 0, down: 0, kneel: 0, climb: 0, zip: 0, glide: 0, heal: 0, butt: 0, cast: 0, win: 0, fin: 0, victim: 0, reload: 0, relax: 0 }; this.ph = 0; this.vx = 0; this.vz = 0; this.sp = 0; this.flinch = 0; this.fy = 0; this.kick = 0; this.dip = 0; this.t = Math.random() * 9; this.meleeT = 9; this.castT = 9; this.eye = new Float64Array(3);
  }
  // s: { vx, vz 体から見た速さ（左・前）, pitch, grounded, sprint, ... 状態の目標 }
  pose(s, dt) {
    const C = this.C, w = this.w, k = this.k, r = this.rig, x = this.b, R = r.R; this.t += dt; this.meleeT += dt; this.castT += dt; this.flinch *= exp(-9 * dt); this.fy *= exp(-9 * dt); this.kick *= exp(-14 * dt); this.dip *= exp(-7 * dt); this.vx = damp(this.vx, s.vx, 12, dt); this.vz = damp(this.vz, s.vz, 12, dt); const sp = hypot(this.vx, this.vz); this.sp = sp;
    const go = (n, on, q = 12) => { w[n] = damp(w[n], on ? 1 : 0, q, dt); }; go('crouch', s.crouch && !s.slide, 11); go('air', !s.grounded && !s.climb && !s.zip && !s.glide, 10); go('slide', s.slide, 13); go('run', s.sprint && s.grounded, 9); go('ads', s.ads, 14); go('down', s.down, 7); go('kneel', s.kneel, 9); go('climb', s.climb, 13); go('zip', s.zip, 12); go('glide', s.glide, 7); go('heal', s.heal, 9); go('win', s.win, 6); go('reload', s.reload, 10); go('fin', s.fin >= 0, 16); go('victim', s.victim, 9); go('relax', s.relax, 6); w.butt = this.meleeT < 0.42 ? ease(clamp(this.meleeT < 0.13 ? this.meleeT / 0.13 : 1 - (this.meleeT - 0.13) / 0.29, 0, 1)) : 0; w.cast = this.castT < 0.7 ? ease(clamp(min(this.castT / 0.14, (0.7 - this.castT) / 0.25), 0, 1)) : 0;
    C.set(this.base); const t = this.t; C[I.gy] += sin(t * 1.7) * 0.006; C[I.sp] += sin(t * 1.7) * 0.012;
    // ---- 足: 進んだ距離で回す（すべらない）
    const run = clamp((sp - 3) / 4, 0, 1), mv = clamp(sp / 1.2, 0, 1) * (1 - w.air) * (1 - w.slide), stride = lerp(1.35, 3.0, clamp(sp / 8, 0, 1)) * (1 - w.crouch * 0.25), st = lerp(0.62, 0.4, run), dx = sp > 0.05 ? this.vx / sp : 0, dz = sp > 0.05 ? this.vz / sp : 1; if (s.grounded && !s.slide) this.ph = (this.ph + (sp * dt) / stride) % 1;
    mix(C, P.relax, w.relax); mix(C, P.run, w.run); mix(C, P.crouch, w.crouch);
    if (mv > 0.01) {
      const amp = (stride * st) / 2, back = dz < -0.3 ? -1 : 1, tw = clamp(Math.atan2(dx * back, dz * back), -0.85, 0.85); C[I.hw] = lerp(C[I.hw], tw * 0.75, mv); C[I.sw] = lerp(C[I.sw], C[I.sw] - tw * 0.75 + 0.1, mv);
      for (const [q, n, sx] of [['l', 0, 0.02], ['r', 0.5, -0.02]]) { const p = (this.ph + n) % 1; let f, up = 0, pit = 0; if (p < st) { const u = p / st; f = 1 - 2 * u; pit = u > 0.7 ? (u - 0.7) * 2 * (0.4 + run) : u < 0.15 ? -(0.15 - u) * 2 * back : 0; } else { const u = (p - st) / (1 - st); f = -1 + 2 * ease(u); up = sin(PI * u) * lerp(0.1, 0.3, run) + (u < 0.5 ? sin(PI * u * 2) * 0.12 * run : 0); pit = lerp(0.6 * (0.4 + run), -0.25, ease(u)) * (back > 0 ? 1 : 0.4); } const i = I[q + 'x']; C[i] = lerp(C[i], sx + dx * f * amp, mv); C[i + 1] = lerp(C[i + 1], up, mv); C[i + 2] = lerp(C[i + 2], dz * f * amp - 0.03, mv); C[i + 3] = lerp(C[i + 3], pit, mv); C[i + 4] = lerp(C[i + 4], tw * 0.8, mv); }
      const b2 = cos(this.ph * 4 * PI + 0.6), b1 = sin(this.ph * 2 * PI); C[I.hy] += mv * (-0.02 - 0.03 * run + b2 * lerp(0.012, 0.035, run)); C[I.hr] += b1 * 0.05 * mv * dz; C[I.sr] -= b1 * 0.07 * mv * dz; C[I.sw] += b1 * lerp(0.03, 0.16, w.run) * mv; C[I.hw] -= b1 * 0.1 * run * mv; C[I.hp] += (dz * 0.05 * (1 + run)) * mv; C[I.gx] += b1 * lerp(0.008, 0.05, w.run) * mv; C[I.gy] += b2 * lerp(0.006, 0.025, w.run) * mv; C[I.hr] -= dx * 0.06 * mv;
    }
    mix(C, P.air, w.air * (1 - w.slide)); mix(C, P.slide, w.slide); C[I.hy] -= this.dip * 0.2; C[I.gy] -= this.dip * 0.12;
    // ---- 銃の向き: 頭の高さから、見ている方向へ
    const pit = clamp(s.pitch, -1.35, 1.35), aim = (1 - w.run) * (1 - w.down) * (1 - w.relax), low = 1.58 + C[I.hy] * 0.96 - w.slide * 0.1, a = w.ads, cp = cos(pit), sp_ = sin(pit), G = s.gun, sh = G ? G.sight : 0.1, ed = G ? (G.kind === 'pistol' ? 0.5 : 0.36) : 0.4;
    { const ox = lerp(-0.13, -0.035, a), oy = lerp(-0.24, -sh, a), oz = lerp(0.3, ed, a) + (G?.kind === 'pistol' ? 0.1 : 0) - this.kick * 0.05, y = low + oy * cp + oz * sp_, z = 0.06 + C[I.hz] + oz * cp - oy * sp_ + max(0, C[I.sp] + C[I.hp] - 0.1) * 0.3; C[I.gx] = lerp(C[I.gx], ox, aim); C[I.gy] = lerp(C[I.gy], y, aim); C[I.gz] = lerp(C[I.gz], z, aim); C[I.dx] = lerp(C[I.dx], 0.02 * (1 - a), aim); C[I.dy] = lerp(C[I.dy], sp_ + this.kick * 0.05, aim); C[I.dz] = lerp(C[I.dz], cp, aim); C[I.uy] = lerp(C[I.uy], cp, aim); C[I.uz] = lerp(C[I.uz], -sp_, aim); C[I.sp] -= pit * 0.42 * aim; C[I.np] -= pit * 0.45; C[I.nr] -= 0.1 * a; C[I.np] += 0.06 * a; }
    if (w.reload > 0.01) { const u = s.reloadT ?? 0, W = w.reload, q = G?.mag ?? [0, -1, 0], one = G?.kind === 'pump'; C[I.gy] -= 0.05 * W; C[I.dy] += 0.32 * W; C[I.ux] += 0.45 * W; const hip = one ? (sin(u * 26) * 0.5 + 0.5) : u < 0.28 ? ease(u / 0.28) : u < 0.55 ? 1 : ease(clamp((0.78 - u) / 0.23, 0, 1)), mw = W * (u < 0.92 ? 1 : (1 - u) / 0.08); C[I.fl] = max(C[I.fl], clamp(mw, 0, 1)); const mx = C[I.gx] + 0.03, my = C[I.gy] - 0.07, mz = C[I.gz] + 0.09 - q[2] * 0; C[I.Lx] = lerp(mx, 0.2, hip); C[I.Ly] = lerp(my, 0.98 + C[I.hy], hip); C[I.Lz] = lerp(mz, 0.1, hip); C[I.Lfx] = -0.55; C[I.Lfy] = lerp(0.5, -0.6, hip); C[I.Lfz] = 0.5; C[I.np] += 0.2 * W; }
    mix(C, P.heal, w.heal); if (w.heal > 0.01) C[I.Ly] += sin(t * 9) * 0.012 * w.heal; mix(C, P.cast, w.cast); mix(C, P.butt, w.butt); mix(C, P.kneel, w.kneel); if (w.kneel > 0.01) { C[I.Ly] += sin(t * 7) * 0.05 * w.kneel; C[I.Ry] += sin(t * 7 + 2) * 0.05 * w.kneel; }
    mix(C, P.climb, w.climb); if (w.climb > 0.01) { const c = sin(t * 11) * w.climb; C[I.Ly] += c * 0.17; C[I.Ry] -= c * 0.17; C[I.ly] -= c * 0.15; C[I.ry] += c * 0.15; C[I.hr] += c * 0.05; } mix(C, P.zip, w.zip); if (w.zip > 0.01) { C[I.lz] += sin(t * 3) * 0.06 * w.zip; C[I.rz] += sin(t * 3 + 1) * 0.06 * w.zip; }
    mix(C, P.glide, w.glide); if (w.glide > 0.01) { C[I.lz] += sin(t * 5) * 0.03; C[I.rz] += sin(t * 5 + 1.4) * 0.03; C[I.hr] += clamp(s.vx * 0.02, -0.4, 0.4) * w.glide; }
    if (w.down > 0.01) { mix(C, P.down, w.down); const c = sin(this.ph * 2 * PI * 1.4) * clamp(sp, 0, 1) * w.down; C[I.Lz] += c * 0.13; C[I.Rz] -= c * 0.13; C[I.lz] -= c * 0.12; C[I.rz] += c * 0.12; C[I.hr] += c * 0.06; C[I.np] += sin(t * 2.4) * 0.04; }
    mix(C, P.victim, w.victim); if (w.fin > 0.01) { let i = 0; while (i < FIN.length - 2 && s.fin > FIN[i + 1][0]) i++; const [a0, n0] = FIN[i], [a1, n1] = FIN[i + 1]; mix(C, P[n0], w.fin); mix(C, P[n1], w.fin * ease(clamp((s.fin - a0) / (a1 - a0), 0, 1))); } mix(C, P.win, w.win);
    C[I.sp] -= this.flinch * 0.24; C[I.sw] += this.fy * 0.3; C[I.np] -= this.flinch * 0.2; C[I.hy] -= abs(this.flinch) * 0.02;
    this.#solve();
  }
  #solve() {
    const C = this.C, r = this.rig, x = this.b, R = r.R, k = this.k, Pp = r.P, Q = r.Q, h = x.hips; Pp[h * 3] = R[h * 3] + C[I.hx]; Pp[h * 3 + 1] = R[h * 3 + 1] + C[I.hy] * k; Pp[h * 3 + 2] = R[h * 3 + 2] + C[I.hz]; qeuler(Q, h * 4, C[I.hp], C[I.hw], C[I.hr]);
    for (const b of [x.spine_1, x.spine_2, x.spine_3]) r.bend(b, C[I.sp] / 3, C[I.sw] / 3, C[I.sr] / 3); for (const b of [x.neck, x.head]) r.bend(b, C[I.np] / 2, C[I.nw] / 2, C[I.nr] / 2);
    const up = C[I.fl] * clamp((C[I.Ly] - 1.45) * 0.7, 0, 0.4), up2 = C[I.fr] * clamp((C[I.Ry] - 1.45) * 0.7, 0, 0.4); r.bend(x.left_shoulder, 0, 0, up); r.bend(x.right_shoulder, 0, 0, -up2); r.at(x.left_arm); r.at(x.right_arm); r.at(x.left_leg); r.at(x.right_leg);
    // 銃
    const g = x.gun, gx = C[I.gx] * k, gy = C[I.gy] * k, gz = C[I.gz] * k; qbasis(T, 0, C[I.dx], C[I.dy], C[I.dz], C[I.ux], C[I.uy], C[I.uz]); qmul(Q, g * 4, T, 0, GR, 0); Pp[g * 3] = gx; Pp[g * 3 + 1] = gy; Pp[g * 3 + 2] = gz; for (const o of [x.mag, x.bolt]) { for (let i = 0; i < 3; i++) Pp[o * 3 + i] = Pp[g * 3 + i]; for (let i = 0; i < 4; i++) Q[o * 4 + i] = Q[g * 4 + i]; }
    this.#hand(this.hR, this.aR, x.right_hand, C[I.fr], I.Rx, this.gun?.rgrip, -0.75, -0.75, -0.35, k); this.#hand(this.hL, this.aL, x.left_hand, C[I.fl], I.Lx, this.gun?.lgrip, 0.62, -0.85, -0.12, k);
    for (const [L, o, foot, toe, kn] of [[this.lL, I.lx, x.left_foot, x.left_toe_base, C[I.kl]], [this.lR, I.rx, x.right_foot, x.right_toe_base, C[I.kr]]]) { const f = foot * 3, pi = C[o + 3], yw = C[o + 4], lift = max(0, sin(pi)) * 0.13; r.reach(L, R[f] + C[o], R[f + 1] + C[o + 1] * k + lift, R[f + 2] + C[o + 2] * k, kn + sin(yw) * 0.6, 0.12, 1); qeuler(Q, foot * 4, pi, yw, 0); r.bend(toe, -clamp(pi, 0, 0.9) * 0.8, 0, 0); }
    r.twist();
  }
  #hand(fit, limb, bone, free, o, grip, px, py, pz, k) {
    const C = this.C, r = this.rig, g = this.b.gun; let x = 0, y = 0, z = 0, fx = 0, fy = 0, fz = 0, sx = 0, sy = 0, sz = 0; const on = grip ? 1 - free : 0, off = 1 - on;
    if (on > 0) { qrot(T, 0, r.Q, g * 4, ...grip.at); qrot(T, 3, r.Q, g * 4, ...grip.f); qrot(T, 6, r.Q, g * 4, ...grip.s); x = (T[0] + r.P[g * 3]) * on; y = (T[1] + r.P[g * 3 + 1]) * on; z = (T[2] + r.P[g * 3 + 2]) * on; fx = T[3] * on; fy = T[4] * on; fz = T[5] * on; sx = T[6] * on; sy = T[7] * on; sz = T[8] * on; }
    if (off > 0) { const a = C[o + 3], b = C[o + 4], c = C[o + 5]; x += C[o] * k * off; y += C[o + 1] * k * off; z += C[o + 2] * k * off; fx += a * off; fy += b * off; fz += c * off; sx += (abs(b) > 0.7 ? (px < 0 ? 0.6 : -0.6) : (px < 0 ? 0.35 : -0.35)) * off; sy += (abs(b) > 0.7 ? 0.1 : 0.9) * off; sz += (abs(b) > 0.7 ? 0.6 : 0) * off; }
    fit.fit(x, y, z, fx, fy, fz, sx, sy, sz); r.reach(limb, fit.w[0], fit.w[1], fit.w[2], px, py, pz); for (let i = 0; i < 4; i++) r.Q[bone * 4 + i] = fit.q[i];
  }
}

const WARM = ['#ff7a30', '#ff4d4d', '#ff4f8f', '#ffb020', '#e8513a', '#ff6a6a'], v = new THREE.Vector3(), fr = new THREE.Frustum(), M = new THREE.Matrix4(), sph = new THREE.Sphere(new THREE.Vector3(), 1.6);
export class Actors {
  constructor(game, assets) {
    this.blob = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'varying vec2 v; void main() { v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; void main() { gl_FragColor = vec4(.02, .025, .04, .5 * smoothstep(1., .15, length(v))); }' }), 24); this.blob.frustumCulled = false; this.blob.count = 0; this.blob.renderOrder = 3; game.root.add(this.blob);
    this.game = game; this.assets = assets; const P_ = assets.people, list = game.m.actors, nb = P_.heroes.nagi.bones.length; this.S = new Skins(assets.meshes, { rows: list.length, bones: nb, shared: assets.island.uniforms }); game.root.add(this.S.group); this.b = {}; const S = this.S;
    for (const h of Object.keys(HEROES)) this.b[h] = { hi: S.batch(h), lo: S.batch(h + '_lo'), sh: S.batch(h + '_lo', 'shadow'), x: S.batch(h + '_lo', 'xray') };
    for (const g of WEAPON_IDS) this.b[g] = { hi: S.batch(g, 'main', undefined, nb - 3), lo: S.batch(g + '_lo', 'main', undefined, nb - 3), sh: S.batch(g + '_lo', 'shadow', undefined, nb - 3) }; this.b.glider = { hi: S.batch('glider', 'main', undefined, nb - 3), sh: S.batch('glider', 'shadow', undefined, nb - 3) };
    this.list = list.map((a, i) => { const o = { a, i, body: new Body(P_.heroes[a.hero], P_.guns), x: a.body.x, y: a.body.y, z: a.body.z, yaw: a.body.yaw, fade: 0, shield: 0, hurt: 0, light: null, lt: 0, color: new THREE.Color(a.squad === game.me.squad ? HEROES[a.hero].color : WARM[a.squad % 6]), rim: a.squad === game.me.squad ? 0.22 : 0.75, was: '' }; S.team(i, o.color, o.rim); return o; });
  }
  get(a) { return this.list[a.id]; }
  update(dt, game) {
    const S = this.S, cam = game.camera, me = game.me, island = this.assets.island; S.begin(); fr.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const o of this.list) {
      const { a, body } = o, b = a.body, dead = a.state === 'dead'; if (dead) { o.fade += dt * 0.85; if (o.fade >= 1) continue; } else o.fade = 0;
      const snap = hypot(b.x - o.x, b.z - o.z) > 3; o.x = b.x; o.z = b.z; o.y = snap || !b.grounded ? b.y : damp(o.y, b.y, 22, dt); if (abs(o.y - b.y) > 0.6) o.y = b.y; o.yaw = b.yaw; const c = cos(b.yaw), s = sin(b.yaw), act = a.act, d = hypot(b.x - cam.position.x, b.y - cam.position.y, b.z - cam.position.z), self = a === me; o.hurt *= exp(-10 * dt); o.shield *= exp(-9 * dt);
      const hide = self && !game.third, g = a.guns[a.cur]; body.gun = g ? this.assets.people.guns[g.id] : null; let fin = -1, victim = false; if (act?.type === 'finish') { fin = act.t / act.time; const vb = act.target.body; o.yaw = Math.atan2(-(vb.x - b.x), -(vb.z - b.z)); } const by = this.game.m.actors.find((q) => q.act?.type === 'finish' && q.act.target === a); if (by) { victim = true; o.fade = clamp((by.act.t / by.act.time - 0.66) * 1.2, 0, 0.4); if (by.act.struck) o.body.flinch = max(o.body.flinch, 0.9); o.yaw = Math.atan2(-(by.body.x - b.x), -(by.body.z - b.z)); } if (act?.type === 'revive') { const vb = act.target.body; o.yaw = Math.atan2(-(vb.x - b.x), -(vb.z - b.z)); } const win = game.m.over && game.m.winner === a.squad && a.state === 'alive' && game.endT > 0.9;
      if (!dead) body.pose({ vx: -(b.vx * c - b.vz * s), vz: -(b.vx * s + b.vz * c), pitch: a.state === 'glide' ? 0 : b.pitch, grounded: b.grounded || victim, sprint: b.sprinting, crouch: b.crouching, slide: b.sliding, climb: b.climbing || !!b.mantle, zip: !!b.zip, glide: a.state === 'glide', down: a.state === 'down' && !victim, kneel: act?.type === 'revive', heal: act?.type === 'heal', reload: act?.type === 'reload', reloadT: act?.type === 'reload' ? act.t / act.time : 0, ads: a.ads > 0.5 || (a.ai && g && g.sinceShot < 0.7), gun: body.gun, fin, victim, win }, dt);
      const y = o.y - (dead ? ease(o.fade) * 0.15 : 0); body.rig.write(S.data, S.offset(o.i), o.x, y, o.z, o.yaw + PI);
      if (a.state === 'glide') { const G = S.offset(o.i) + body.b.gun * 12, C = cos(o.yaw + PI), s2 = sin(o.yaw + PI), ti = 0.12, D = S.data; D.set([C, s2 * sin(ti), s2 * cos(ti), o.x + s2 * 0.56, 0, cos(ti), -sin(ti), y + 1.82, -s2, C * sin(ti), C * cos(ti), o.z + C * 0.56], G); }
      o.lt -= dt; if (o.lt <= 0 || !o.light) { o.lt = 0.1 + d * 0.004; const n = island.probes.sample(v.set(b.x, b.y + 1.1, b.z), (o.next ??= new Float32Array(18))); if (!o.light) o.light = n.slice(); } for (let i = 0; i < 18; i++) o.light[i] += (o.next[i] - o.light[i]) * min(1, dt * 7); S.light(o.i, o.light); S.par(o.i, o.fade, o.shield, o.hurt, 1);
      sph.center.set(b.x, b.y + 0.95, b.z); const inside = !game.third && Math.hypot(b.x - cam.position.x, b.z - cam.position.z) < 0.42 && cam.position.y < b.y + 2; /* 目の中に入った体は描かない */ const seen = !inside && fr.intersectsSphere(sph), B = this.b[a.hero], gun = !dead && a.state === 'alive' && g && fin < 0 && !victim && act?.type !== 'revive' && !b.climbing && !b.mantle && !win ? this.b[g.id] : null; if (d < 45) { S.put(B.sh, o.i); if (gun) S.put(gun.sh, o.i); if (a.state === 'glide') S.put(this.b.glider.sh, o.i); } if (hide) continue;
      if (seen) { S.put(d < 17 ? B.hi : B.lo, o.i); if (gun) S.put(d < 9 ? gun.hi : gun.lo, o.i); if (a.state === 'glide') S.put(this.b.glider.hi, o.i); if (!dead && a.reveal[me.squad] > game.m.time) S.put(B.x, o.i); }
    }
    S.flush(); this.#blobs(game, cam, me);
  }
  // 画質「低い」では動く影を描かないので、代わりに足元へ丸い影を置く
  #blobs(game, cam, me) {
    const on = !this.assets.island.sun.dynamic || game.primeBlobs, B = this.blob; B.visible = on; if (!on) return; let n = 0; const w = game.m.map.world;
    for (const a of game.m.actors) { const b = a.body; if (a.state === 'dead' || (a === me && !game.third) || Math.hypot(b.x - cam.position.x, b.z - cam.position.z) > 45) continue; const y = w.ground(b.x, b.z, 0.25, b.y + 0.4), h = b.y - y; if (!(h < 4)) continue; const k = (1 - h / 4) * (a.state === 'down' ? 1.5 : 1.05); B.instanceMatrix.array.set([k, 0, 0, 0, 0, 1, 0, 0, 0, 0, k, 0, b.x, y + 0.03, b.z, 1], n++ * 16); }
    B.count = n; B.instanceMatrix.needsUpdate = true;
  }
  muzzle(a, out) { const o = this.get(a), g = o.body.gun; if (!g) return out.set(a.body.x, a.body.y + 1.3, a.body.z); const D = this.S.data, i = this.S.offset(o.i) + o.body.b.gun * 12, [x, y, z] = g.muzzle; return out.set(D[i] * x + D[i + 1] * y + D[i + 2] * z + D[i + 3], D[i + 4] * x + D[i + 5] * y + D[i + 6] * z + D[i + 7], D[i + 8] * x + D[i + 9] * y + D[i + 10] * z + D[i + 11]); }
  shot(a) { this.get(a).body.kick = 1; }
  hit(a, e) { const o = this.get(a); if (!o) return; if (e.shield) o.shield = 1; else o.hurt = 1; const s = sin(a.body.yaw), c = cos(a.body.yaw), f = -(e.dx * s + e.dz * c), l = -(e.dx * c - e.dz * s); o.body.flinch = clamp(o.body.flinch - f * 0.7, -1.2, 1.2); o.body.fy = clamp(o.body.fy + l * 0.7, -1.2, 1.2); }
  down(a) { this.get(a).body.dip = 0.8; } kill() {} finish() {}
  melee(a) { this.get(a).body.meleeT = 0; } ability(a) { this.get(a).body.castT = 0; } land(a, v) { this.get(a).body.dip = clamp(v / 14, 0.2, 1); }
  dispose() { this.S.dispose(); this.blob.geometry.dispose(); this.blob.material.dispose(); this.blob.dispose(); this.blob.removeFromParent(); }
}
