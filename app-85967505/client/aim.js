// 照準の手助け（タッチパッドとスマホ）。画面も DOM も知らないので、テストから直接呼べる。
//   ねばり: 敵の近くでは視点がゆっくりになる ／ 追う: 敵や自分が動いた分を、少し代わりに向ける ／ 寄せる: 撃つ・のぞく間だけ、体の中心へ少しずつ寄せる
import { forward, wrap, clamp } from '../core/math.js'; import { hitBody } from '../core/hit.js'; import { BULLET } from '../core/world.js';
const R = Math.PI / 180;
export const HELP = [{ slow: 0, track: 0, pull: 0 }, { slow: 0.25, track: 0.3, pull: 1.4 }, { slow: 0.42, track: 0.55, pull: 3 }, { slow: 0.55, track: 0.8, pull: 5.5 }];
// 自動で撃つ距離（腰だめ、のぞいたとき）。遠くへは無駄弾になるので撃たない
const REACH = { suzume: [20, 38], tsubame: [20, 38], ibuki: [26, 70], shirasagi: [14, 110], taiko: [9, 13] };
const step = (u) => { const v = clamp(u, 0, 1); return v * v * (3 - 2 * v); };

export class AimHelp {
  constructor() { this.out = { slow: 1, yaw: 0, pitch: 0, on: false, fire: false }; this.target = null; this.onT = 0; this.seen = new Map(); }
  // m 試合, me 自分, look 視点, level 強さ0〜3, auto 自動で撃つ, busy プレイヤーが操作している最中か
  update(dt, m, me, look, { level = 2, auto = false, busy = true } = {}) {
    const o = this.out, w = m.wdef(me), L = HELP[level]; o.slow = 1; o.yaw = o.pitch = 0; o.on = o.fire = false; if (!w || me.state !== 'alive' || me.body.zip || /finish|revive/.test(me.act?.type ?? '') || (!level && !auto)) { this.target = null; this.onT = 0; return o; }
    const b = me.body, ex = b.x, ey = b.y + b.eye, ez = b.z, yaw = look.yaw - me.recY * R, pitch = clamp(look.pitch + me.recP * R, -1.5, 1.5), cone = (me.ads > 0.5 ? 6.5 : 10) * R; let best = null, bs = Infinity;
    for (const v of m.actors) {
      if (v.squad === me.squad || v.state !== 'alive') continue; const q = v.body, dx = q.x - ex, dz = q.z - ez, d = Math.hypot(dx, dz); if (d > 90 || d < 0.3) continue;
      const lead = d / w.speed, tx = dx + q.vx * lead, tz = dz + q.vz * lead, dy = q.y + q.height * 0.68 - ey, ay = wrap(Math.atan2(-tx, -tz) - yaw), ap = Math.atan2(dy, d) - pitch, err = Math.hypot(ay * Math.cos(pitch), ap), size = Math.atan2(0.34, d); if (err - size > cone) continue;
      const s = err + d * 0.0012 - (v === this.target ? 1.2 * R : 0); if (s >= bs) continue; if (!this.#sees(m, v, ex, ey, ez, dt)) continue; bs = s; best = { v, ay, ap, err, size, d, at: Math.atan2(-tx, -tz), up: Math.atan2(dy, d) };
    }
    if (!best) { this.target = null; this.onT = 0; return o; }
    const inner = best.size * 1.4 + 0.9 * R, k = 1 - step((best.err - inner) / (cone - inner + 1e-6)); o.slow = 1 - L.slow * k;
    if (best.v === this.target && busy) { const dy = wrap(best.at - this.at), dp = best.up - this.up; if (Math.abs(dy) < 0.2 && Math.abs(dp) < 0.2) { o.yaw += dy * L.track * k; o.pitch += dp * L.track * k * 0.7; } }
    if (busy && (me.trigger || me.ads > 0.3)) { const p = (1 - Math.exp(-L.pull * dt)) * k, over = (a, r) => Math.sign(a) * Math.max(0, Math.abs(a) - r); o.yaw += over(best.ay, best.size * 0.35) * p; o.pitch += over(best.ap, best.size * 0.5) * p; }
    this.target = best.v; this.at = best.at; this.up = best.up;
    // 照準が本当に体に乗っているか（弾と同じ判定）
    const f = forward(yaw, pitch), len = best.d + 2, hit = hitBody(best.v.body, ex, ey, ez, f.x * len, f.y * len, f.z * len, len), wall = hit && m.world.raycast(ex, ey, ez, f.x, f.y, f.z, hit.s * len, BULLET); o.on = !!hit && !wall || best.err < best.size * 0.5; this.onT = o.on ? this.onT + dt : 0;
    const gun = m.gun(me), far = REACH[w.id ?? gun.id]?.[me.ads > 0.6 ? 1 : 0] ?? 25; o.fire = auto && this.onT > 0.09 && best.d < far && gun.mag > 0 && (!me.act || (me.act.type === 'reload' && w.single)); return o;
  }
  // 見えている敵だけ。胸か頭のどちらかが見えればよい。調べるのは0.08秒ごと
  #sees(m, v, x, y, z, dt) {
    let s = this.seen.get(v.id); if (!s) this.seen.set(v.id, (s = { t: 0, ok: false })); s.t -= dt; if (s.t > 0) return s.ok; s.t = 0.08; const b = v.body; s.ok = m.world.clear(x, y, z, b.x, b.y + b.height * 0.66, b.z, BULLET) || m.world.clear(x, y, z, b.x, b.y + b.height - 0.15, b.z, BULLET); return s.ok;
  }
}
