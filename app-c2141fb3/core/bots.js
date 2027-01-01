// ボットの頭。見る・聞く → 決める → 動く・狙う。人と同じ入力（intent）しか出さないので、ずるはできない。
import { Rng, clamp, damp, wrap, yawTo, pitchTo } from './math.js';
import { WEAPONS, AMMO, dps } from './weapons.js';
import { SHIELDS, RULES } from './items.js';
import { idle } from './match.js';
import { BULLET, SIGHT } from './world.js';
import { MOVE } from './mover.js';

const DEG = Math.PI / 180;
// 強さ: 反応・狙いのずれ・振り向きの速さ・跳ね上がりの抑え・頭を狙う割合・先読み
export const SKILL = [
  { react: 0.56, err: 3.5, turn: 6, rate: 255, comp: 0.45, head: 0.04, lead: 0.55, retreat: 0.3, wit: 0.35, hear: 0.7, burst: 0.7 },
  { react: 0.42, err: 2.8, turn: 8, rate: 340, comp: 0.7, head: 0.12, lead: 0.8, retreat: 0.42, wit: 0.7, hear: 1, burst: 1 },
  { react: 0.29, err: 1.95, turn: 11.5, rate: 520, comp: 0.88, head: 0.26, lead: 1, retreat: 0.5, wit: 1, hear: 1.2, burst: 1.25 },
];
const RANGE = { suzume: 13, tsubame: 10, ibuki: 24, shirasagi: 42, taiko: 5.5 };

export class Bots {
  constructor(match, nav, { seed = 1, difficulty = 1, auto = false } = {}) {
    this.m = match; this.nav = nav; this.rng = new Rng(seed * 7919 + 13); this.brains = []; this.squads = match.squads.map(() => ({ known: new Map(), goal: null, goalAt: -99, drop: null, pingAt: -9, claimed: new Map() })); this.focus = new Map();
    for (const a of match.actors) if (!a.isPlayer || auto) { const mate = match.squads[a.squad].members.some((x) => x.isPlayer); const brain = new Brain(this, a, mate ? { ...SKILL[1], err: 2.3, react: 0.36 } : SKILL[difficulty]); a.ai = brain; this.brains.push(brain); }
    const taken = []; for (const s of match.squads) this.squads[s.id].drop = this.#dropSpot(s, taken);
  }
  #dropSpot(s, taken) {
    const p = s.members[0].body; let best = null, bs = -1e9;
    for (const r of this.m.map.rooms) { const d = Math.hypot(r.x - p.x, r.z - p.z), near = Math.min(99, ...taken.map((t) => Math.hypot(t.x - r.x, t.z - r.z))), v = -d * 0.5 + Math.min(near, 46) * 3 + r.tier * 5 + this.rng.range(0, 14); if (v > bs) { bs = v; best = r; } } taken.push(best); return best;
  }
  // 物理の前に毎コマ呼ぶ
  update(dt) { this.focus.clear(); for (const b of this.brains) if (b.target && b.sees && b.a.state === 'alive') this.focus.set(b.target.id, (this.focus.get(b.target.id) ?? 0) + 1); for (const b of this.brains) b.update(dt); }
}

class Brain {
  constructor(all, a, skill) {
    this.all = all; this.a = a; this.s = skill; this.rng = new Rng(a.id * 104729 + all.rng.int(1e6)); this.sq = all.squads[a.squad]; this.i = idle();
    this.think = this.rng.range(0, 0.3); this.look = this.rng.range(0, 0.12); this.aware = new Float32Array(32); this.target = null; this.sees = false; this.seeSince = 0; this.lostAt = -99;
    this.mode = 'move'; this.path = null; this.at = 0; this.goalNode = -1; this.pathAge = 0; this.stuck = 0; this.stuckTotal = 0; this.lastX = 0; this.lastZ = 0; this.lastMove = 0; this.yaw = a.body.yaw; this.pitch = 0; this.vy = 0; this.vp = 0; this.ex = this.ey = 0; this.exT = this.eyT = 0; this.errT = 0;
    this.burst = 0; this.rest = 0; this.strafe = 1; this.strafeT = 0; this.hide = -1; this.peek = -1; this.duck = 0; this.posAt = -9; this.lootAt = 0; this.want = null; this.watch = 0; this.watchYaw = 0; this.aimHead = false; this.slideAt = 0; this.idleAt = 0;
  }
  get m() { return this.all.m; }
  get nav() { return this.all.nav; }

  update(dt) {
    const a = this.a, m = this.m, b = a.body, i = this.i; Object.assign(i, { mx: 0, mz: 0, jump: false, crouch: false, sprint: false, ads: false, fire: false, reload: false, slot: -1, use: false, melee: false, tactical: false, ultimate: false, heal: null });
    if (a.state === 'dead') return; if (a.state === 'glide') { this.#glide(dt); this.#commit(); return; }
    this.#hear(); this.look -= dt; if (this.look <= 0) { this.look = 0.11 + this.rng.next() * 0.03; this.#see(0.125); }
    if (a.state === 'down') { this.#crawl(dt); this.#commit(); return; }
    this.think -= dt; if (this.think <= 0) { this.think = 0.24 + this.rng.next() * 0.12; this.#decide(); }
    this.#act(dt); this.#aim(dt); this.#unstick(dt); this.#commit();
  }
  #commit() { const i = this.i; i.yaw = this.yaw; i.pitch = this.pitch; i.useHeld = this.a.act?.type === 'revive'; Object.assign(this.a.intent, i); }

  // ---------------------------------------------------------------- 見る・聞く
  #note(v, fuzzy = 0) {
    const k = this.sq.known.get(v.id) ?? {}; k.x = v.body.x + (fuzzy ? this.rng.range(-fuzzy, fuzzy) : 0); k.y = v.body.y; k.z = v.body.z + (fuzzy ? this.rng.range(-fuzzy, fuzzy) : 0); k.t = this.m.time; k.v = v; k.sure = !fuzzy; this.sq.known.set(v.id, k); return k;
  }
  #hear() {
    const b = this.a.body; for (const n of this.m.noises) { if (n.a.squad === this.a.squad) continue; const d = Math.hypot(n.x - b.x, n.y - b.y, n.z - b.z); if (d > n.loud * 0.58 * this.s.hear) continue; const k = this.sq.known.get(n.a.id); if (k && this.m.time - k.t < 0.8) continue; this.#note(n.a, 1 + d * 0.07); this.heard = this.m.time; if (!this.sees && d < 45) { this.watch = 1.6; this.watchYaw = yawTo(n.x - b.x, n.z - b.z); } }
  }
  #see(dt) {
    const a = this.a, b = a.body, m = this.m, ex = b.x, ey = b.y + b.eye, ez = b.z, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw); let best = null, bs = -1e9; this.nearFoe = 99; this.visible = 0;
    for (const v of m.actors) {
      if (v.squad === a.squad || v.state === 'dead') { this.aware[v.id] = 0; continue; }
      const dx = v.body.x - b.x, dz = v.body.z - b.z, d = Math.hypot(dx, dz), hot = v.reveal[a.squad] > m.time; if (hot) this.#note(v); if (d > 95) { this.aware[v.id] = 0; continue; }
      const c = (dx * fx + dz * fz) / Math.max(0.01, d), fov = d < 5 ? -0.3 : 0.38; let see = false;
      if (c > fov || (this.target === v && c > -0.2)) { const h = v.body.height; see = m.world.clear(ex, ey, ez, v.body.x, v.body.y + h * 0.86, v.body.z, SIGHT) || m.world.clear(ex, ey, ez, v.body.x, v.body.y + h * 0.5, v.body.z, SIGHT); }
      if (!see) { this.aware[v.id] = Math.max(0, this.aware[v.id] - dt * 0.7); continue; }
      const moving = Math.hypot(v.body.vx, v.body.vz) > 3 ? 1.5 : 1, gain = (hot || this.aware[v.id] >= 1 ? 9 : clamp(34 / (d + 4), 0.45, 6) * moving * (c > 0.8 ? 1.4 : 0.8)) * (v.state === 'glide' ? 0.15 : 1); this.aware[v.id] = Math.min(1.2, this.aware[v.id] + gain * dt); if (this.aware[v.id] < 1) continue;
      this.#note(v); if (v.state === 'glide') continue; this.visible++; if (v.state === 'alive') this.nearFoe = Math.min(this.nearFoe, d);
      const crowd = (this.all.focus.get(v.id) ?? 0) - (this.target === v ? 1 : 0); let score = -d * 0.9 - crowd * 6 + (v.hp + v.shield < 70 ? 8 : 0) + (this.target === v ? 12 : 0) + (v.id === a.lastHurtBy && m.time - a.lastHurt < 2 ? 14 : 0) - (v.state === 'down' ? 60 : 0); if (score > bs) { bs = score; best = v; }
    }
    if (best) { if (best !== this.target || !this.sees) { if (best !== this.target) this.errT = 0; this.seeSince = m.time; this.aimHead = this.rng.chance(this.s.head); } this.target = best; this.sees = true; this.#callout(best); }
    else { if (this.sees) this.lostAt = m.time; this.sees = false; if (this.target && (this.target.state === 'dead' || m.time - this.lostAt > 4)) this.target = null; }
  }
  #callout(v) { if (v.state !== 'alive' || this.m.time - this.sq.pingAt < 9) return; this.sq.pingAt = this.m.time; if (this.a.squad === 0) this.m.ping(this.a, { kind: 'enemy', x: v.body.x, y: v.body.y + 1, z: v.body.z, v }); }

  // ---------------------------------------------------------------- 決める
  #threat() { let best = null, bt = 7; const b = this.a.body; for (const [id, k] of this.sq.known) { const v = this.m.actors[id], age = this.m.time - k.t; if (v.state === 'dead' || age > 14) { this.sq.known.delete(id); continue; } if (v.state !== 'alive') continue; const s = age + Math.hypot(k.x - b.x, k.z - b.z) * 0.05; if (age < 7 && s < bt + 5 && (!best || s < best.s)) best = { k, v, age, s, d: Math.hypot(k.x - b.x, k.z - b.z) }; } return best; }
  #leader() { const list = this.m.squads[this.a.squad].members; return list.find((x) => x.isPlayer && x.state === 'alive') ?? list.find((x) => x.state === 'alive') ?? this.a; }
  need() {
    const a = this.a, out = {}; const g = a.guns; out.gun = !g[1] || !g[0] || g.every((x) => x.id === 'suzume'); out.ammo = g.filter(Boolean).map((x) => WEAPONS[x.id].ammo).filter((k) => a.ammo[k] < WEAPONS[g.find((x) => x && WEAPONS[x.id].ammo === k).id].mag * 3); out.shield = a.tier; out.cell = a.meds.cell < 4; out.battery = a.meds.battery < 2; out.spray = a.meds.spray < 3; out.kit = a.meds.kit < 1; return out;
  }
  // 拳銃しかないうちは、まず銃を探す
  armed() { return this.a.guns.some((g) => g && g.id !== 'suzume'); }
  #value(it, n) {
    const a = this.a;
    if (it.kind === 'shield') return it.tier > a.tier ? 14 + (it.tier - a.tier) * 6 : it.tier === a.tier && it.charge > a.shield + 40 ? 12 : 0;
    if (it.kind === 'med') return n[it.key] ? 5 : 0; if (it.kind === 'ammo') return n.ammo.includes(it.key) ? 7 : 0;
    if (it.kind === 'gun') { if (a.guns.some((g) => g?.id === it.key)) return 0; const rank = { suzume: 0, tsubame: 3, taiko: 2.4, ibuki: 3.6, shirasagi: 3 }, worst = Math.min(...a.guns.map((g) => (g ? rank[g.id] : -1))); return rank[it.key] > worst + 0.4 ? 9 + rank[it.key] * 2 + (this.armed() ? 0 : 22) : 0; } return 0;
  }
  #loot(range) {
    const b = this.a.body, n = this.need(), m = this.m; let best = null, bs = 0; const lead = this.#leader();
    for (const it of m.items) {
      const d = Math.hypot(it.x - b.x, it.z - b.z) + Math.abs(it.y - b.y) * 2.2; if (d > range) continue; const who = this.sq.claimed.get(it.id); if (who !== undefined && who !== this.a.id && m.actors[who].state === 'alive') continue; if (this.badItem?.has(it.id)) continue;
      if (lead.isPlayer && Math.hypot(it.x - lead.body.x, it.z - lead.body.z) < 3.5) continue; const v = this.#value(it, n); if (v <= 0 || m.outside(it.x, it.z, 3)) continue; const s = v / (4 + d); if (s > bs) { bs = s; best = it; }
    }
    return best;
  }

  #decide() {
    const a = this.a, b = a.body, m = this.m, now = m.time, t = this.#threat(), max = SHIELDS[a.tier].max, eff = a.hp + a.shield, full = 100 + max, r = m.ring; this.threat = t; this.dropRevive = false;
    if (a.act?.type === 'finish') return;
    // 遠すぎる相手には仕掛けない。序盤は持ち物を優先する
    const g = m.wdef(a), reach = (g ? { suzume: 23, tsubame: 28, ibuki: 44, shirasagi: 70, taiko: 18 }[g.id] : 10) * (m.time < 60 ? 0.7 : 1);
    const hurtNow = now - a.lastHurt < 1.6, weak = eff / full < this.s.retreat, inFight = (this.sees && (this.nearFoe < reach || now - a.lastHurt < 3)) || (t && t.age < 2.2 && t.d < reach * 0.7), out = m.outside(b.x, b.z, 0.5), nextOut = Math.hypot(b.x - r.nx, b.z - r.nz) > r.nr - 2, ringRush = out || (nextOut && (r.state === 'shrink' ? r.left < 14 || Math.hypot(b.x - r.x, b.z - r.z) > r.r - 9 : r.left < 13));
    this.ringRush = ringRush;
    if (a.act?.type === 'revive') { if (this.sees && this.nearFoe < 14 && a.act.t < a.act.time * 0.6) this.dropRevive = true; else return; }
    if (a.act?.type === 'heal') { if (this.sees && this.nearFoe < 9 && eff > 60) m.cancel(a); else { if (this.mode === 'heal' || this.mode === 'retreat') return; } }
    // 技
    this.#abilities(t, inFight, weak);
    // 倒れた仲間
    const mate = m.squads[a.squad].members.filter((x) => x.state === 'down' && (x.heldBy == null || x.heldBy === a.id)).sort((p, q) => this.#dist(p) - this.#dist(q))[0];
    if (mate && !out && !(this.sees && this.nearFoe < 16) && this.#dist(mate) < 45 && (!inFight || (t && t.age > 0.8) || this.#dist(mate) < 6) && !this.#mateCloser(mate)) { this.mode = 'revive'; this.want = mate; if (this.#dist(mate) < 1.7) { this.path = null; m.startOn(a, 'revive', mate); } else this.#go(this.nav.nearest(mate.body.x, mate.body.y, mate.body.z)); return; }
    // とどめ
    const prey = m.actors.find((x) => x.squad !== a.squad && x.state === 'down' && this.#dist(x) < 7 && m.world.clear(b.x, b.y + 1, b.z, x.body.x, x.body.y + 0.6, x.body.z, SIGHT));
    if (prey && !(this.sees && this.target.state === 'alive') && (!t || t.age > 1.5) && !out) { this.mode = 'finish'; this.want = prey; if (this.#dist(prey) < 1.6) { if (m.startOn(a, 'finish', prey)) return; } this.#go(this.nav.nearest(prey.body.x, prey.body.y, prey.body.z)); return; }
    if (out || (ringRush && !(this.sees && this.nearFoe < 22))) { this.#rotate(); if (!inFight && !out && eff / full < 0.55 && m.bestMed(a) && r.left > 8) { this.mode = 'heal'; } return; }
    if (inFight && weak && !(this.target && this.sees && this.target.hp + this.target.shield < 45)) { if (this.mode !== 'retreat' || this.#arrived()) { this.mode = 'retreat'; this.#cover(t ?? { k: this.target.body, d: this.nearFoe }, true); } return; }
    if (inFight) { this.mode = 'fight'; this.#position(t); return; }
    if ((eff / full < 0.78 || a.shield < max * 0.6) && m.bestMed(a) && !hurtNow) { if (this.mode !== 'heal') { this.mode = 'heal'; if (t) this.#cover(t, true); else this.path = null; } return; }
    // 持ち物
    const lead = this.#leader(), far = this.#dist(lead), order = a.squad === 0 && this.#order();
    if (order) { this.mode = 'order'; const n = this.nav.nearest(order.x, order.y, order.z); if (this.#nodeDist(n) > 3) this.#go(this.#spread(n, 2.5)); else this.path = null; return; }
    if (now > this.lootAt && far < (this.armed() ? 26 : 34)) { const it = this.#loot((lead.isPlayer ? 16 : 30) * (this.armed() ? 1 : 1.5)); if (it) { this.mode = 'loot'; this.want = it; this.sq.claimed.set(it.id, a.id); const n = this.nav.nearest(it.x, it.y, it.z, 2); if (n < 0 || !this.#go(n)) { (this.badItem ??= new Set()).add(it.id); this.lootAt = now + 0.5; } return; } this.lootAt = now + 1.5; }
    // 気になる敵を追う（リーダーだけ）
    const ready = m.time > 80 || a.guns.some((x) => x && x.id !== 'suzume'); if (lead === a) { if (t && ready && t.age < 6 && t.d < 32 && eff / full > 0.7 && this.rng.chance(0.25 + this.s.wit * 0.4)) { this.mode = 'hunt'; this.#go(this.#spread(this.nav.nearest(t.k.x, t.k.y, t.k.z), 6)); return; } this.mode = 'roam'; this.#roam(ready); return; }
    // 仲間についていく
    this.mode = 'follow'; if (far > (lead.isPlayer ? 8 : 9) || this.#arrived() && far > 6 || this.goalNode < 0) this.#follow(lead); else if (this.#arrived()) this.path = null;
  }
  #dist(v) { const b = this.a.body; return Math.hypot(v.body.x - b.x, v.body.z - b.z) + Math.abs(v.body.y - b.y) * 1.3; }
  #nodeDist(p) { const b = this.a.body; return p < 0 ? 0 : Math.hypot(this.nav.x[p] - b.x, this.nav.z[p] - b.z) + Math.abs(this.nav.y[p] - b.y); }
  #mateCloser(v) { return this.m.squads[this.a.squad].members.some((x) => x !== this.a && x.ai && x.state === 'alive' && x.ai.mode === 'revive' && x.ai.want === v && this.m.world && Math.hypot(x.body.x - v.body.x, x.body.z - v.body.z) < this.#dist(v)); }
  #order() { let o = null; for (const p of this.m.pings) if (p.squad === 0 && p.a.isPlayer && p.kind === 'go' && this.m.time - p.at < 12) o = p; return o; }
  #arrived() { return !this.path || this.at >= this.path.length; }
  #spread(p, r) { if (p < 0) return p; const c = this.nav.around(this.nav.x[p], this.nav.z[p], r, this.tmp ??= []); for (let k = 0; k < 8; k++) { const q = c[this.rng.int(c.length)]; if (q !== undefined && Math.abs(this.nav.y[q] - this.nav.y[p]) < 1) return q; } return p; }
  #go(p, opt) {
    if (p < 0) return false; const age = this.m.time - this.pathAge; if (this.goalNode === p && this.path && this.at < this.path.length && age < 6) return true; if (this.goalNode !== p && age < 0.35 && this.path) return true;
    const b = this.a.body, from = this.nav.nearest(b.x, b.y, b.z, 3, true); if (from < 0) return false; const path = this.nav.path(from, p, { limit: 14000, danger: this.m.ring.r < 95 ? (q) => (this.m.outside(this.nav.x[q], this.nav.z[q], 1) ? 3 : 0) : null, ...opt }); this.pathAge = this.m.time; if (!path) { this.path = null; this.goalNode = -1; return false; }
    this.path = path; this.at = path.length > 1 && Math.hypot(this.nav.x[from] - b.x, this.nav.z[from] - b.z) < 0.5 ? 1 : 0; this.goalNode = p; this.climbT = 0; return true;
  }
  #rotate() {
    this.mode = 'rotate'; const r = this.m.ring, b = this.a.body; if (this.goalNode >= 0 && !this.#arrived() && Math.hypot(this.nav.x[this.goalNode] - r.nx, this.nav.z[this.goalNode] - r.nz) < Math.max(4, r.nr * 0.85)) return;
    const lead = this.#leader(), base = lead !== this.a && lead.ai?.mode === 'rotate' && lead.ai.goalNode >= 0 ? lead.ai.goalNode : -1; if (base >= 0) { this.#go(this.#spread(base, 4)); return; }
    let best = -1, bs = -1e9; const R = Math.max(2.5, r.nr * 0.75); for (let k = 0; k < 14; k++) { const an = this.rng.range(0, 6.283), d = Math.sqrt(this.rng.next()) * R, p = this.nav.nearest(r.nx + Math.cos(an) * d, this.rng.pick([0, 4, 9, b.y]), r.nz + Math.sin(an) * d, 2); if (p < 0) continue; const s = -Math.hypot(this.nav.x[p] - b.x, this.nav.z[p] - b.z) * 0.6 + (this.nav.cover[p] ? 6 : 0) + this.nav.indoor[p] * 4 + this.nav.y[p] * 0.5; if (s > bs) { bs = s; best = p; } } this.#go(best);
  }
  #roam(ready) {
    if (!this.#arrived() && this.goalNode >= 0) return; if (this.m.time < this.idleAt) return; const m = this.m, b = this.a.body, r = m.ring; if (this.rng.chance(0.35)) { this.idleAt = m.time + this.rng.range(0.8, 2.6); this.path = null; return; }
    let best = null, bs = -1e9; for (const s of m.map.rooms) { const d = Math.hypot(s.x - b.x, s.z - b.z); if (Math.hypot(s.x - r.nx, s.z - r.nz) > r.nr - 2 || d < 6) continue; const v = -Math.abs(d - 24) * 0.5 + this.rng.range(0, 16) + s.tier * 2 - (this.sq.been?.has(s) ? 14 : 0); if (v > bs) { bs = v; best = s; } }
    // 終盤は音のしたほう・輪の中心へ
    const k = [...this.sq.known.values()].find((x) => x.v.state !== 'dead'); if (k && ready && this.rng.chance(m.ring.r < 40 ? 0.6 : 0.2)) { this.#go(this.#spread(this.nav.nearest(k.x, k.y, k.z), 7)); return; }
    if (best) { (this.sq.been ??= new Set()).add(best); this.#go(this.#spread(this.nav.nearest(best.x, best.y, best.z), 3)); } else { const an = this.rng.range(0, 6.283), d = this.rng.range(0, r.nr * 0.7); this.#go(this.nav.nearest(r.nx + Math.cos(an) * d, this.rng.pick([b.y, 0, 4, 9]), r.nz + Math.sin(an) * d, 2)); }
  }
  #follow(lead) {
    const l = lead.body, v = Math.hypot(l.vx, l.vz), hy = v > 1 ? Math.atan2(l.vx, l.vz) : l.yaw + Math.PI, side = this.a.id % 2 ? 1 : -1, an = hy + Math.PI + side * (0.7 + this.rng.next() * 0.5), d = 3.2 + this.rng.next() * 3, p = this.nav.nearest(l.x + Math.sin(an) * d + l.vx * 0.5, l.y, l.z + Math.cos(an) * d + l.vz * 0.5, 2); if (p >= 0) this.#go(p);
  }
  // 遮蔽を探す。hide=true は敵から見えない所
  #cover(t, hide) {
    const b = this.a.body, nav = this.nav, list = nav.around(b.x, b.z, hide ? 16 : 13, this.tmp ??= []), tx = t.k.x, ty = t.k.y, tz = t.k.z; let best = -1, bs = -1e9;
    for (let n = 0; n < 46; n++) { const p = list[this.rng.int(list.length)]; if (p === undefined) break; const x = nav.x[p], y = nav.y[p], z = nav.z[p], d = Math.hypot(x - b.x, z - b.z) + Math.abs(y - b.y) * 2; if (this.m.outside(x, z, 2)) continue; const e = Math.hypot(x - tx, z - tz); let s = -d * 0.8 + (hide ? Math.min(e, 30) * 0.5 : 0) + nav.hides(p, tx, tz) * 4 + nav.indoor[p] * 2; if (s < bs) continue; if (hide && !this.m.world.clear(x, y + 1.3, z, tx, ty + 1.5, tz, SIGHT)) s += 13; if (s > bs) { bs = s; best = p; } }
    if (best >= 0) this.#go(best);
  }
  // 戦う場所: 撃てる立ち位置と、すぐ隠れられる場所の組。仲間と違う角度を選ぶ（回り込み）
  #position(t) {
    const now = this.m.time, foe = this.target ?? t?.v; if (!foe) return; const k = this.sq.known.get(foe.id); if (!k) return; const blind = !this.sees && now - k.t > 1.4;
    if (now - this.posAt < (blind ? 1.4 : 2.1) && !(this.#arrived() && blind)) return; this.posAt = now + this.rng.range(0, 0.7);
    const a = this.a, b = a.body, nav = this.nav, g = this.m.wdef(a), want = g ? RANGE[g.id] : 8, d0 = Math.hypot(k.x - b.x, k.z - b.z), push = foe.hp + foe.shield < 60 || foe.state === 'down' || this.rng.chance(0.18 + 0.12 * this.s.wit), ideal = push ? Math.min(want, d0 * 0.55) : clamp(want, d0 * 0.6, d0 + 6);
    const list = nav.around(b.x, b.z, 14, this.tmp ??= []); let best = -1, bs = -1e9; const mates = this.m.squads[a.squad].members.filter((x) => x !== a && x.state === 'alive'), low = a.shield + a.hp < 110;
    for (let n = 0; n < 40; n++) {
      const p = list[this.rng.int(list.length)]; if (p === undefined) break; const x = nav.x[p], y = nav.y[p], z = nav.z[p]; if (this.m.outside(x, z, 1.5)) continue; const e = Math.hypot(x - k.x, z - k.z), d = Math.hypot(x - b.x, z - b.z) + Math.abs(y - b.y) * 1.5, an = Math.atan2(x - k.x, z - k.z); let s = -Math.abs(e - ideal) * 0.55 - d * 0.42 + nav.hides(p, k.x, k.z) * (low ? 5 : 3) + clamp(y - k.y, -2, 5) * 0.9;
      for (const q of mates) { const l = Math.abs(wrap(Math.atan2(q.body.x - k.x, q.body.z - k.z) - an)); s += Math.min(l, 1.2) * 2.2 - (Math.hypot(q.body.x - x, q.body.z - z) < 2 ? 5 : 0); } if (s < bs) continue;
      if (this.m.world.clear(x, y + 1.55, z, k.x, k.y + 1.2, k.z, SIGHT)) s += 7; else if (!blind) s -= 4; if (s > bs) { bs = s; best = p; }
    }
    if (best >= 0) { this.peek = best; this.#go(best); this.hide = -1; let hb = 1e9; for (const q of nav.around(nav.x[best], nav.z[best], 2.6, this.tmp)) { const h = nav.hides(q, k.x, k.z); if (!h || Math.abs(nav.y[q] - nav.y[best]) > 0.6 || (q !== best && !nav.straight(best, q))) continue; const c = Math.hypot(nav.x[q] - nav.x[best], nav.z[q] - nav.z[best]) + (h === 1 ? 0.8 : 0); if (c < hb) { hb = c; this.hide = q; } } }
  }

  #abilities(t, inFight, weak) {
    const a = this.a, b = a.body, m = this.m, now = m.time, w = this.s.wit; if (now < (this.abilityAt ?? 0)) return; const go = (kind) => { this.abilityAt = now + 1.6; if (this.rng.chance(w)) this.i[kind] = this.fireAbility = kind; };
    const team = m.squads[a.squad].members.filter((x) => x.state === 'alive');
    if (a.hero === 'nagi') { if (a.tacCharge && t && t.age > 0.6 && t.d < 28 && !this.sees) go('tactical'); else if (a.ult >= 1 && inFight && team.length > 1) go('ultimate'); }
    else if (a.hero === 'gantetsu') { if (a.tacCharge && now - a.lastHurt < 0.7 && !b.sliding && b.grounded && a.hurtFrom && this.nav.hides(Math.max(0, this.nav.nearest(b.x, b.y, b.z)), a.hurtFrom.x, a.hurtFrom.z) === 0 && this.sees) go('tactical'); else if (a.ult >= 1 && inFight && (this.nearFoe < 11 || team.filter((x) => x.shield < 20).length > 1)) go('ultimate'); }
    else { if (a.tacCharge && ((weak && this.nearFoe < 18 && !this.#arrived()) || (inFight && t && t.d > 10 && t.v.hp + t.v.shield < 70 && t.d < 24))) go('tactical'); else if (a.ult >= 1 && inFight && t && t.k.y - b.y > 3) go('ultimate'); }
  }

  // ---------------------------------------------------------------- 動く
  #act(dt) {
    const a = this.a, m = this.m, i = this.i, b = a.body, now = m.time, g = m.gun(a), w = m.wdef(a); if (this.fireAbility) { i[this.fireAbility] = true; this.fireAbility = null; }
    if (a.act?.type === 'revive' || a.act?.type === 'finish') return;
    if (this.mode === 'loot' && this.want) { const it = this.want; if (!m.items.includes(it)) { this.want = null; this.think = 0; } else if (Math.hypot(it.x - b.x, it.z - b.z) < 1.3 && Math.abs(it.y - b.y) < 1.4) { if (it.kind === 'gun' && a.guns[0] && a.guns[1]) { const rank = { suzume: 0, tsubame: 3, taiko: 2.4, ibuki: 3.6, shirasagi: 3 }, o = rank[a.guns[0].id] <= rank[a.guns[1].id] ? 0 : 1; if (o !== a.cur) { m.cancel(a); a.cur = o; } } if (!m.pickup(a, it)) (this.badItem ??= new Set()).add(it.id); this.want = null; this.think = Math.min(this.think, 0.12); } else if (this.#arrived()) { (this.badItem ??= new Set()).add(it.id); this.want = null; } }
    // 回復
    if ((this.mode === 'heal' || this.mode === 'retreat' && this.#arrived()) && !a.act) { const k = m.bestMed(a); if (k && !(this.sees && this.nearFoe < 7)) m.heal(a, k); else if (this.mode === 'heal') this.mode = 'move'; }
    // 武器
    if (!a.act && now > (this.swapAt ?? 0)) { this.swapAt = now + 0.7; const d = this.target ? this.#dist(this.target) : 18, score = (x) => { if (!x) return -9; const v = WEAPONS[x.id], left = x.mag + a.ammo[v.ammo]; if (left <= 0) return -8; return -Math.abs(Math.log((d + 2) / (RANGE[x.id] + 2))) * 1.6 + dps(v) / 260 + (x.mag === 0 ? -2.2 : 0) - (x.id === 'suzume' ? 1.1 : 0); }, o = 1 - a.cur; if (score(a.guns[o]) > score(g) + (this.sees ? 0.5 : 0.25)) i.slot = o; }
    if (w && a.ammo[w.ammo] <= 0) a.ammo[w.ammo] = w.mag * 2;      // ボットは弾切れで棒立ちにならないよう、予備を補う
    if (g && !a.act) { const calm = !this.sees && (!this.threat || this.threat.age > 1.2); if (g.mag === 0 || (calm && g.mag < w.mag * 0.55)) i.reload = true; }

    const fight = this.mode === 'fight' && this.sees, reloading = a.act?.type === 'reload' || a.act?.type === 'heal', hot = now - a.lastHurt < 0.5 && a.shield <= 0; let to = -1;
    // 隠れる・のぞく
    if (this.mode === 'fight' && this.#arrived() && this.hide >= 0) { if ((reloading || hot) && this.duck <= 0) this.duck = this.rng.range(0.9, 1.8); }
    this.duck = Math.max(0, this.duck - dt); if (this.duck > 0 && this.hide >= 0 && this.mode === 'fight') { to = this.hide; const h = this.nav.hides(this.hide, this.threat?.k.x ?? b.x, this.threat?.k.z ?? b.z); if (h === 1 && this.#nodeDist(this.hide) < 0.8) i.crouch = true; }
    if (to >= 0) this.#steer(this.nav.x[to], this.nav.z[to], 0.35, false);
    else if (!this.#arrived()) this.#walk(dt, fight);
    else if (fight) {
      // 撃ち合い中の横移動
      this.strafeT -= dt; if (this.strafeT <= 0) { this.strafeT = this.rng.range(0.35, 1.0); this.strafe = this.rng.chance(0.24) ? 0 : -Math.sign(this.strafe || 1) || 1; if (this.rng.chance(0.1 * this.s.wit) && b.grounded) i.jump = true; if (this.rng.chance(0.14)) this.crouchT = this.rng.range(0.3, 0.8); }
      const s = this.strafe, c = Math.cos(this.yaw), sn = Math.sin(this.yaw), px = b.x + c * s * 0.9, pz = b.z - sn * s * 0.9, gy = m.world.ground(px, pz, 0.2, b.y + 0.5); if (Math.abs(gy - b.y) < 0.6 && m.world.fits(px, pz, 0.4, b.y + 0.5, 1)) i.mx = s; else this.strafe = -s; const d = this.#dist(this.target), want = RANGE[g?.id] ?? 8; if (d < want * 0.35 && d < 5 && g?.id !== 'taiko') i.mz = -0.7; this.crouchT = Math.max(0, (this.crouchT ?? 0) - dt); if (this.crouchT > 0) i.crouch = true;
    }
    this.#fire(dt);
    // 近すぎる相手には殴る
    if (this.sees && this.target.state === 'alive' && this.#dist(this.target) < 1.9 && a.meleeCool <= 0 && (reloading || !g || g.mag === 0 || this.rng.chance(dt * 1.5))) i.melee = true;
  }
  #steer(x, z, stop = 0.3, sprint = true) {
    const b = this.a.body, dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz); if (d < stop) return d; const c = Math.cos(this.yaw), s = Math.sin(this.yaw), k = Math.min(1, d / 0.4); this.i.mx = ((dx * c - dz * s) / d) * k; this.i.mz = ((-dx * s - dz * c) / d) * k; if (sprint && this.i.mz > 0.6) this.i.sprint = true; return d;
  }
  #walk(dt, fight) {
    const b = this.a.body, i = this.i, nav = this.nav, w = this.path[this.at], x = nav.x[w.p], y = nav.y[w.p], z = nav.z[w.p], prev = this.path[this.at - 1], d = Math.hypot(x - b.x, z - b.z); this.moveYaw = yawTo(x - b.x, z - b.z);
    if (b.zip) { this.face = yawTo(x - b.x, z - b.z); return; }
    if (w.type && w.type < 3 && prev && b.grounded && Math.hypot(nav.x[prev.p] - b.x, nav.z[prev.p] - b.z) > 4.5) { this.path = null; this.goalNode = -1; return; }
    if (d < (w.type === 0 ? 0.55 : 0.8) && Math.abs(b.y - y) < 0.9 && (b.grounded || w.type)) { this.at++; this.climbT = 0; return; }
    // 次の点のほうが近い（通り過ぎた）
    const nx = this.path[this.at + 1]; if (nx && nx.type === 0 && w.type === 0 && Math.hypot(nav.x[nx.p] - b.x, nav.z[nx.p] - b.z) < 1 && Math.abs(b.y - nav.y[nx.p]) < 0.6) { this.at += 2; return; }
    if (w.type === 4 && !b.zip) { const s = prev ? prev.p : w.p; this.#steer(nav.x[s], nav.z[s], 0.2); if (Math.hypot(nav.x[s] - b.x, nav.z[s] - b.z) < 1.3) { this.face = yawTo(x - b.x, z - b.z); if (Math.abs(wrap(this.yaw - this.face)) < 0.6) { const p = this.m.prompt(this.a); if (p?.type === 'zip') i.use = true; else this.m.zipFor?.(this.a); } } return; }
    if (w.type === 3 && b.grounded && prev) { const pad = this.m.map.pads.reduce((p, q) => (Math.hypot(q.x - b.x, q.z - b.z) < Math.hypot(p.x - b.x, p.z - b.z) ? q : p)); this.#steer(pad.x, pad.z, 0.1); return; }
    this.#steer(x, z, 0.12, !fight || d > 6);
    if (w.type === 2 && prev) { // よじ登り: 正面を向いて走り、壁ぎわで跳ぶ
      this.face = yawTo(x - nav.x[prev.p], z - nav.z[prev.p]); this.climbT = (this.climbT ?? 0) + dt; if (Math.abs(wrap(this.yaw - this.face)) < 0.45) { i.mx *= 0.4; i.mz = 1; i.sprint = true; const bx = Math.hypot(b.x - nav.x[prev.p], b.z - nav.z[prev.p]); if (b.grounded && (bx > 0.25 || this.climbT > 0.5) && this.climbT > 0.08) i.jump = true; } else { i.mx = i.mz = 0; }
      if (this.climbT > 3) { this.climbT = 0; this.path = null; this.goalNode = -1; }
      return;
    }
    // 長い直線では滑る
    if (!fight && b.grounded && b.sprinting && d > 7 && this.m.time > this.slideAt && this.rng.chance(dt * 0.35 * this.s.wit)) { this.slideAt = this.m.time + this.rng.range(3, 7); this.slideFor = 0.7; } this.slideFor = Math.max(0, (this.slideFor ?? 0) - dt); if (this.slideFor > 0) i.crouch = true;
  }

  // ---------------------------------------------------------------- 狙う・撃つ
  #aim(dt) {
    const a = this.a, b = a.body, m = this.m; let yaw = this.yaw, pitch = 0, turn = this.s.turn * 0.75, forced = this.face; this.face = undefined;
    if (a.act?.type === 'revive' || a.act?.type === 'finish') { const v = a.act.target.body; yaw = yawTo(v.x - b.x, v.z - b.z); pitch = -0.6; }
    else if (forced !== undefined) { yaw = forced; turn = 12; }
    else if (this.target && (this.sees || m.time - this.lostAt < 1.3) && this.duck <= 0.4 && !(this.mode === 'retreat' && !this.#arrived() && this.nearFoe > 12)) {
      const v = this.target.body, k = this.sq.known.get(this.target.id), w = m.wdef(a), sees = this.sees, tx = sees ? v.x : k?.x ?? v.x, tz = sees ? v.z : k?.z ?? v.z, ty = (sees ? v.y : k?.y ?? v.y) + (this.aimHead ? v.height - 0.17 : v.height * 0.64), dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz, ty - b.y - b.eye), T = d / (w?.speed ?? 500), L = sees ? T * this.s.lead : 0;
      const ax = dx + v.vx * L, az = dz + v.vz * L, ay = ty + (v.grounded ? 0 : v.vy * L) + 4.9 * T * T - (b.y + b.eye); yaw = yawTo(ax, az); pitch = pitchTo(ax, ay, az); turn = this.s.turn;
      this.errT += dt; const lat = Math.abs(v.vx * dz - v.vz * dx) / Math.max(1, d), own = Math.hypot(b.vx, b.vz), crowd = this.target.squad === 0 ? Math.max(0, (this.all.focus.get(this.target.id) ?? 0) - 2) : 0, e = this.s.err * (0.5 + 1.7 * Math.exp(-this.errT / 0.75)) * (1 + lat * 0.13 + own * 0.05 + (b.grounded ? 0 : 0.5)) * (1 + crowd * 0.5) * (m.time - a.lastHurt < 0.4 ? 1.35 : 1);
      this.exT -= dt; if (this.exT <= 0) { this.exT = this.rng.range(0.12, 0.34); this.gx = this.rng.gauss(); this.gy = this.rng.gauss() * 0.6; } this.ex = damp(this.ex, this.gx * e * DEG, 9, dt); this.ey = damp(this.ey, this.gy * e * DEG, 9, dt); yaw += this.ex; pitch += this.ey - a.recP * DEG * this.s.comp; yaw += a.recY * DEG * this.s.comp;
    } else if (!this.#arrived() || this.i.mx || this.i.mz) { yaw = this.moveYaw ?? this.yaw; if (this.watch > 0 && !this.ringRush && this.mode !== 'rotate') { this.watch -= dt; yaw = this.watchYaw; } }
    else { // 止まっているとき: 音のした方向か、まわりを見る
      this.watch -= dt; if (this.watch <= 0) { this.watch = this.rng.range(1.0, 2.8); const t = this.threat; this.watchYaw = t && this.rng.chance(0.7) ? yawTo(t.k.x - b.x, t.k.z - b.z) : this.yaw + this.rng.range(-1.5, 1.5); } yaw = this.watchYaw; turn *= 0.5;
    }
    // ばねで追う（人の手首のように、少し遅れて、行きすぎない）
    const dy = wrap(yaw - this.yaw), dp = pitch - this.pitch, max = this.s.rate * DEG, k = turn * turn, c = 2 * turn; this.vy = clamp(this.vy + (dy * k - this.vy * c) * dt, -max, max); this.vp = clamp(this.vp + (dp * k - this.vp * c) * dt, -max, max); this.yaw = wrap(this.yaw + this.vy * dt); this.pitch = clamp(this.pitch + this.vp * dt, -1.4, 1.4); this.wantYaw = yaw; this.wantPitch = pitch;
  }
  #fire(dt) {
    const a = this.a, b = a.body, m = this.m, i = this.i, w = m.wdef(a), g = m.gun(a), v = this.target; this.rest = Math.max(0, this.rest - dt); if (!w || !this.sees || !v || this.duck > 0.2 || a.act?.type === 'heal') return;
    const d = this.#dist(v); if (v.state === 'down' && !(d < 14 && this.visible === 1)) return; i.ads = d > (w.id === 'taiko' ? 14 : 7) && !b.sprinting && !b.sliding; if (m.time - this.seeSince < this.s.react) return;
    if (this.mode === 'loot' || this.mode === 'follow' || this.mode === 'roam') { if (d > 45) return; } if (d < 40 && this.mode !== 'retreat') i.sprint = false; const size = 0.42 / Math.max(1.5, d) + (0.6 + d * 0.006) * DEG + (w.pellets > 1 ? 2.2 * DEG : 0), off = Math.hypot(wrap(this.wantYaw - this.yaw) * Math.cos(this.pitch), this.wantPitch - this.pitch); if (off > size * 1.25 || (w.pellets > 1 && d > 17) || (i.ads && a.ads < 0.7 && d > 16)) return;
    if (this.rest > 0) return; if (m.time > (this.lineAt ?? 0)) { this.lineAt = m.time + 0.12; const e = m.eye(a); this.line = m.world.clear(e.x, e.y, e.z, v.body.x, v.body.y + v.body.height * 0.7, v.body.z, BULLET) || (w.auto && this.rng.chance(0.25)); } if (!this.line) return;
    i.fire = true; this.burst += dt; const long = (d < 12 ? 1.6 : d < 25 ? 0.75 : 0.42) * this.s.burst; if (w.auto && this.burst > long) { this.burst = 0; this.rest = this.rng.range(0.14, 0.4) * (d > 20 ? 1.4 : 0.8); this.aimHead = this.rng.chance(this.s.head); } else if (!w.auto && g.cool <= 0) this.rest = w.id === 'shirasagi' ? this.rng.range(0.05, 0.3) : this.rng.range(0, 0.1);
  }

  // ---------------------------------------------------------------- 詰まり
  #unstick(dt) {
    // 道の上で前に進めていない時間を測る。まず跳ぶ、だめなら道を作り直す、それでもだめならその目的地をあきらめる
    const b = this.a.body, busy = this.#arrived() || this.a.act?.type === 'heal' || this.a.act?.type === 'revive' || this.a.act?.type === 'finish' || this.duck > 0 || b.zip || b.mantle; if (busy) { this.stuck = 0; this.near = 1e9; return; }
    const w = this.path[this.at], d = Math.hypot(this.nav.x[w.p] - b.x, this.nav.z[w.p] - b.z) + Math.abs(this.nav.y[w.p] - b.y) * 0.7; if (w !== this.nearFor) { this.nearFor = w; this.near = d; this.hops = 0; if (Math.hypot(b.x - this.lastX, b.z - this.lastZ) > 1) { this.stuck = 0; this.lastX = b.x; this.lastZ = b.z; } } else if (d < this.near - 0.25) { this.near = d; this.stuck = 0; }
    this.stuck += dt; this.stuckTotal = Math.max(this.stuckTotal, this.stuck); if (this.stuck > 0.9 && b.grounded && (this.hopT = (this.hopT ?? 0) - dt) <= 0) { this.hopT = 0.8; this.i.jump = true; }
    if (this.stuck > 2.2) { this.fails = (this.fails ?? 0) + 1; this.all.failLog?.push({ x: b.x, y: b.y, z: b.z, type: w.type, tx: this.nav.x[w.p], ty: this.nav.y[w.p], tz: this.nav.z[w.p], mode: this.mode, sees: this.sees }); this.stuck = 0.5; this.path = null; this.goalNode = -1; this.pathAge = -9; if (this.want && this.mode === 'loot') { (this.badItem ??= new Set()).add(this.want.id); this.want = null; this.lootAt = this.m.time + 1; } const p = this.#spread(this.nav.nearest(b.x, b.y, b.z), 5); if (p >= 0) this.#go(p); }
  }
  #glide(dt) {
    const b = this.a.body, r = this.sq.drop, me = this.m.squads[this.a.squad].members.indexOf(this.a), lead = this.#leaderGlide(), tx = lead ? lead.body.x + (me - 1) * 3 : r.x + (me - 1) * 2.5, tz = lead ? lead.body.z + (me - 1) * 2.4 : r.z, dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz); const yaw = d > 3 ? yawTo(dx, dz) : this.yaw; this.yaw = wrap(this.yaw + clamp(wrap(yaw - this.yaw), -2.2 * dt, 2.2 * dt)); const c = Math.cos(this.yaw), s = Math.sin(this.yaw), k = Math.min(1, d / 5); this.i.mx = d > 0.5 ? ((dx * c - dz * s) / d) * k : 0; this.i.mz = d > 0.5 ? ((-dx * s - dz * c) / d) * k : 0; this.pitch = d < b.y * 1.2 ? -0.55 : -0.1;
  }
  #leaderGlide() { return this.a.squad === 0 ? this.m.squads[0].members.find((x) => x.isPlayer && x !== this.a && x.state !== "dead") : null; }
  #crawl(dt) {
    const mate = this.m.squads[this.a.squad].members.filter((x) => x.state === 'alive').sort((p, q) => this.#dist(p) - this.#dist(q))[0], b = this.a.body; if (this.a.heldBy != null) return; this.think -= dt; if (this.think <= 0) { this.think = 1.2; if (this.threat && this.threat.age < 3) this.#cover(this.threat, true); else if (mate) this.#go(this.nav.nearest(mate.body.x, mate.body.y, mate.body.z)); this.threat = this.#threat(); }
    if (!this.#arrived()) { const w = this.path[this.at], x = this.nav.x[w.p], z = this.nav.z[w.p]; if (w.type > 1) { this.path = null; return; } if (Math.hypot(x - b.x, z - b.z) < 0.7) this.at++; else { this.yaw = wrap(this.yaw + clamp(wrap(yawTo(x - b.x, z - b.z) - this.yaw), -2 * dt, 2 * dt)); this.#steer(x, z, 0.2, false); } } this.pitch = damp(this.pitch, 0, 4, dt);
  }
}
export { AMMO, RULES, MOVE };
