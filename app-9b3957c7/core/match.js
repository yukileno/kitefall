// 試合1回ぶんの規則。描画も音も知らない。起きたことは this.events に積み、画面側が読む。
import { Rng, clamp, forward, wrap } from './math.js';
import { MOVE, createBody, stepBody, grabZip, nearestZip } from './mover.js';
import { WEAPONS, AMMO, newGun, falloff } from './weapons.js';
import { SHIELDS, MEDS, RULES, RING } from './items.js';
import { HEROES, HERO_IDS } from './heroes.js';
import { BOOST, giveBack, giveBoost, giveDrop } from './study.js';
import { hitBody } from './hit.js';
import { BULLET, SOLID } from './world.js';

const DEG = Math.PI / 180, NAMES = ['ゼノ', 'ヴィク', 'ロム', 'ベガ', 'ジャック', 'ノイズ', 'グリフ', 'クォーツ', 'ボルト', 'オービット', 'テスラ', 'コード', 'ピクセル', 'シグマ', 'ラムダ', 'デルタ', 'ヘックス', 'クロム'];
export const SQUAD_COLORS = ['#19e6ff', '#ff8a1f', '#ff3d9a', '#b6ff2e', '#a06bff', '#ffe03a'];
export const idle = () => ({ mx: 0, mz: 0, yaw: 0, pitch: 0, jump: false, crouch: false, sprint: false, ads: false, fire: false, reload: false, slot: -1, use: false, useHeld: false, melee: false, tactical: false, ultimate: false, heal: null, ping: false });

export class Match {
  constructor({ map, seed = 1, squads = 6, hero = 'hibari', player = true, difficulty = 1, range = false, study = false, gifts = 0 }) {
    this.map = { ...map, pads: map.pads.slice() }; this.world = map.world; this.rng = new Rng(seed); this.time = 0; this.over = false; this.winner = -1; this.range = range; this.difficulty = difficulty; this.mySquad = player ? 0 : -1; this.study = study && player; // study: 自分の部隊が全滅しても、問題をといて復活するか、あきらめるまで待つ
    this.actors = []; this.bullets = []; this.items = []; this.gear = []; this.pings = []; this.events = []; this.noises = []; this.ids = 1; this.squads = []; this.elimOrder = [];
    this.ring = { x: 0, z: 0, r: 104, x0: 0, z0: 0, r0: 104, nx: 0, nz: 0, nr: 104, phase: -1, state: 'wait', t: 0, dps: 2, left: 0 };
    const names = this.rng.shuffle(NAMES.slice()), starts = this.#starts(squads);
    for (let s = 0; s < squads; s++) {
      const roster = this.rng.shuffle(HERO_IDS.slice()); if (s === 0 && player) { roster.splice(roster.indexOf(hero), 1); roster.unshift(hero); }
      const sq = { id: s, members: [], out: false, place: 0, color: SQUAD_COLORS[s % SQUAD_COLORS.length], kills: 0 }; this.squads.push(sq);
      for (let i = 0; i < 3; i++) { const p = starts[s], a = this.addActor({ squad: s, hero: roster[i], name: s === 0 && i === 0 && player ? 'あなた' : names[s * 3 + i], isPlayer: s === 0 && i === 0 && player, x: p.x + (i - 1) * 3.2, y: 60 + i, z: p.z + (i === 1 ? 2 : 0) }); a.state = 'glide'; a.body.yaw = Math.atan2(p.x, p.z); }
    }
    if (this.study && gifts) giveDrop(this.actors[0], gifts); if (!range) this.#nextRing();
  }

  #starts(n) {
    const all = this.rng.shuffle(this.map.starts.slice()), out = [all.pop()];
    while (out.length < n && all.length) { all.sort((a, b) => Math.min(...out.map((o) => Math.hypot(o.x - a.x, o.z - a.z))) - Math.min(...out.map((o) => Math.hypot(o.x - b.x, o.z - b.z)))); out.push(all.pop()); }
    return this.rng.shuffle(out);
  }

  addActor({ squad, hero, name, isPlayer = false, x, y, z }) {
    const a = {
      id: this.actors.length, squad, hero, name, isPlayer, body: createBody(x, y, z), state: 'alive', hp: RULES.hp, tier: 1, shield: SHIELDS[1].max, xp: 0,
      guns: [newGun('suzume'), null], cur: 0, ammo: { light: 56, heavy: 0, shell: 0 }, meds: { cell: 2, battery: 0, spray: 2, kit: 0 },
      act: null, raise: 0, ads: 0, sprintLock: 0, recP: 0, recY: 0, trigger: false, meleeCool: 0, lungeT: 0,
      tacCharge: HEROES[hero].tactical.charges ?? 1, tacT: 0, ult: 0, wind: 0, dash: null, reveal: [], trace: [],
      lastHurt: -99, lastHurtBy: -1, downedBy: -1, down: 0, hurtFrom: null, stats: { dmg: 0, kills: 0, downs: 0, assists: 0, revives: 0, shots: 0, hits: 0 }, helpers: new Set(), ai: null, intent: idle(), push: null, stillness: 0, boost: 0, boostT: 0,
    };
    a.body.doubleJump = hero === 'hibari'; this.actors.push(a); this.squads[squad]?.members.push(a); return a;
  }

  ev(t, data) { this.events.push({ t, ...data }); }
  up(a) { return a.state === 'alive'; }
  living(squad) { return this.squads[squad].members.filter((a) => a.state === 'alive' || a.state === 'glide'); }
  gun(a) { return a.guns[a.cur]; }
  wdef(a) { const g = a.guns[a.cur]; return g ? WEAPONS[g.id] : null; }
  has(squad, hero) { return this.squads[squad].members.some((m) => m.hero === hero && m.state === 'alive'); }

  // ---------------------------------------------------------------- 1コマ
  step(dt) {
    if (this.over) { // 勝負がついたあとも、体だけは地面まで動かす
      this.time += dt; this.noises.length = 0; for (const a of this.actors) if (a.state === 'alive') { a.act = null; a.dash = null; a.ads = Math.max(0, a.ads - dt / 0.16); stepBody(a.body, { yaw: a.body.yaw, pitch: 0, mx: 0, mz: 0, jump: false, crouch: false, sprint: false, ads: false }, dt, this.map); a.body.pitch *= Math.exp(-4 * dt); }
      this.#bullets(dt); return;
    }
    this.time += dt; this.noises.length = 0;
    for (const a of this.actors) if (a.state !== 'dead') this.#actor(a, dt);
    this.#apart(dt);
    this.#bullets(dt); this.#gear(dt); if (!this.range) { this.#ring(dt); this.#ends(); }
    for (let i = this.pings.length - 1; i >= 0; i--) if (this.pings[i].until < this.time) this.pings.splice(i, 1);
  }

  // 立っている人どうしが重ならないように、そっと押し離す
  #apart(dt) {
    const L = this.actors; for (let i = 0; i < L.length; i++) { const p = L[i]; if (p.state !== 'alive' || p.act?.type === 'finish' || p.body.zip) continue; for (let j = i + 1; j < L.length; j++) { const q = L[j]; if (q.state !== 'alive' || q.act?.type === 'finish' || q.body.zip) continue; const dx = q.body.x - p.body.x, dz = q.body.z - p.body.z, d = Math.hypot(dx, dz); if (d > 0.72 || Math.abs(q.body.y - p.body.y) > 1.6) continue; const f = (1 - d / 0.72) * 70 * dt, x = d > 1e-3 ? dx / d : 1, z = d > 1e-3 ? dz / d : 0; if (!p.god) { p.body.vx -= x * f; p.body.vz -= z * f; } if (!q.god) { q.body.vx += x * f; q.body.vz += z * f; } } }
  }

  #actor(a, dt) {
    const b = a.body, i = a.intent; b.yaw = i.yaw; b.pitch = clamp(i.pitch, -1.5, 1.5);
    a.meleeCool = Math.max(0, a.meleeCool - dt); a.wind = Math.max(0, a.wind - dt); a.raise = Math.max(0, a.raise - dt * (a.wind > 0 ? 1.3 : 1));
    const h = HEROES[a.hero], max = h.tactical.charges ?? 1;
    if (a.tacCharge < max) { a.tacT += dt; if (a.tacT >= h.tactical.cool) { a.tacT = 0; a.tacCharge++; } }
    if (a.boostT > 0 && (a.boostT -= dt) <= 0) { a.boost = 0; a.boostT = 0; this.ev('boostoff', { a }); }
    if (a.state !== 'glide' && a.state !== 'down') a.ult = Math.min(1, a.ult + dt / h.ultimate.charge);
    if (a.state === 'glide') { this.#glide(a, dt); return; }

    if (a.state === 'down') {
      b.down = true; a.down -= dt * (RULES.downHp / RULES.downTime) * (a.heldBy !== undefined && a.heldBy !== null ? 0 : 1);
      stepBody(b, { ...i, jump: false, crouch: false, sprint: false, ads: false }, dt, this.map); if (a.down <= 0) this.#die(a, a.downedBy); return;
    }
    b.down = false;
    // ---- 行動（再装填・回復・救助・とどめ）
    this.#action(a, dt);
    const busy = a.act && (a.act.type === 'finish' || a.act.type === 'revive');
    let inp = i; if (busy) inp = { ...i, mx: 0, mz: 0, jump: false, crouch: a.act.type === 'revive', sprint: false, ads: false, fire: false };
    else if (a.act?.type === 'heal') inp = { ...i, sprint: false, ads: false };
    b.speedScale = (a.wind > 0 ? 1.24 : 1) * BOOST.speed[a.boost] * (a.act?.type === 'heal' ? 0.72 : 1);
    if (a.dash) this.#dash(a, dt); else { stepBody(b, inp, dt, this.map, (n, v) => { this.ev('move', { a, n, v }); if (n === 'land' && v > 9) this.noise(a, 16); }); if (Math.abs(b.x) > 74 || Math.abs(b.z) > 74 || b.y < -5) { b.x = clamp(b.x, -68, 68); b.z = clamp(b.z, -68, 68); b.y = 12; b.vy = 0; } }
    if (a.push) { const k = Math.exp(-3 * dt); b.vx += a.push.x * dt * 6; b.vz += a.push.z * dt * 6; a.push.x *= k; a.push.z *= k; if (Math.hypot(a.push.x, a.push.z) < 0.5) a.push = null; }
    // ---- 構え
    const w = this.wdef(a), canAds = w && i.ads && !a.act?.type?.match(/heal|revive|finish/) && !b.mantle && !b.climbing && a.raise <= 0;
    a.ads = clamp(a.ads + (canAds ? dt / (w.adsTime * (a.act?.type === 'reload' ? 1.4 : 1)) : -dt / 0.16), 0, 1);
    a.sprintLock = b.sprinting || b.climbing || b.mantle ? (w?.sprintOut ?? 0.15) : Math.max(0, a.sprintLock - dt);
    // ---- 入力
    if (!busy) {
      if (i.slot >= 0) this.swap(a, i.slot);
      if (i.use) this.use(a);
      if (i.melee) this.#melee(a);
      if (i.tactical) this.useAbility(a, 'tactical');
      if (i.ultimate) this.useAbility(a, 'ultimate');
      if (i.heal) this.heal(a, i.heal === 'auto' ? this.bestMed(a) : i.heal);
      if (i.reload) this.reload(a);
      if (i.ping) this.ping(a);
    }
    this.#shooting(a, dt); a.trigger = i.fire;
    a.stillness = Math.hypot(b.vx, b.vz) < 0.3 ? a.stillness + dt : 0;
  }

  #glide(a, dt) {
    const b = a.body, i = a.intent, s = Math.sin(b.yaw), c = Math.cos(b.yaw), dive = clamp(-b.pitch, 0, 1), v = 15 + dive * 4;
    const wx = (i.mx * c - i.mz * s) * v, wz = (-i.mx * s - i.mz * c) * v, k = 1 - Math.exp(-2.6 * dt);
    b.vx += (wx - b.vx) * k; b.vz += (wz - b.vz) * k; b.vy += (-(7.4 + dive * 9) - b.vy) * k; b.x = clamp(b.x + b.vx * dt, -67, 67); b.z = clamp(b.z + b.vz * dt, -67, 67);
    const g = this.world.ground(b.x, b.z, 0.5, b.y + 0.6), p = { x: b.x, z: b.z }; b.y += b.vy * dt; b.grounded = false;
    if (b.y < 40) { this.world.pushOut(p, MOVE.radius, b.y + 0.3, b.y + 1.8); b.x = p.x; b.z = p.z; }
    if (b.y <= g + 0.02 && g > -5) { b.y = g; b.grounded = true; b.vy = 0; a.state = 'alive'; a.raise = 0.35; this.ev('move', { a, n: 'land', v: 8 }); }
  }

  // ---------------------------------------------------------------- 撃つ
  #shooting(a, dt) {
    const g = this.gun(a), w = this.wdef(a), i = a.intent, b = a.body;
    a.recT = (a.recT ?? 9) + dt;
    if (g) { g.cool = Math.max(0, g.cool - dt); g.sinceShot += dt; g.bloom = Math.max(0, g.bloom - dt * 5); if (g.sinceShot > 0.28) g.shots = 0; }
    if (a.recT > (w?.auto ? w.gap * 1.35 : 0.09)) { const k = Math.exp(-(w?.settle ?? 9) * dt); a.recP *= k; a.recY *= k; }
    if (!g || !i.fire || g.cool > 0 || a.raise > 0 || b.mantle || b.climbing || a.sprintLock > 0) { if (i.fire && a.sprintLock > 0) i.sprint = false; return; }
    if (!w.auto && a.trigger && !(a.ai && g.cool <= 0)) return;
    if (a.act) { if (a.act.type === 'reload' && w.single && g.mag > 0) a.act = null; else return; }
    if (g.mag <= 0) { if (!a.trigger) this.ev('dry', { a }); this.reload(a); return; }
    g.mag--; g.cool = w.gap; a.stats.shots += w.pellets; g.sinceShot = 0;
    const eye = this.eye(a), speed = Math.hypot(b.vx, b.vz), hip = 1 - a.ads;
    const spread = (w.ads * a.ads + w.hip * hip * (b.crouching || b.sliding ? 0.75 : 1) + (w.move * Math.min(1, speed / 6) + (b.grounded ? 0 : w.move * 1.1 + 0.4)) * (0.25 + 0.75 * hip) + g.bloom * (0.3 + 0.7 * hip)) * DEG;
    const yaw = b.yaw - a.recY * DEG, pitch = b.pitch + a.recP * DEG;
    for (let k = 0; k < w.pellets; k++) {
      const r = w.pellets > 1 ? Math.sqrt((k + this.rng.next()) / w.pellets) : Math.sqrt(this.rng.next()), an = w.pellets > 1 ? k * 2.4 + this.rng.next() * 0.5 : this.rng.next() * 6.283;
      const d = forward(yaw + Math.cos(an) * r * spread, clamp(pitch + Math.sin(an) * r * spread, -1.55, 1.55));
      this.bullets.push({ id: this.ids++, a, w, x: eye.x, y: eye.y, z: eye.z, px: eye.x, py: eye.y, pz: eye.z, vx: d.x * w.speed, vy: d.y * w.speed, vz: d.z * w.speed, dist: 0, first: k === 0, born: this.time });
    }
    const [rp, ry] = w.recoil(g.shots), wob = w.kick * 0.09; g.shots++; g.bloom = Math.min(2.4, g.bloom + w.bloom); a.recT = 0;
    const m = a.ads > 0.5 ? 1 : 0.7; a.recP += (rp + this.rng.range(-wob, wob)) * m; a.recY += (ry + this.rng.range(-wob, wob)) * m;
    this.ev('shot', { a, w, last: g.mag === 0 }); this.noise(a, w.loud, 'shot');
    const nagi = this.squads; for (const s of nagi) if (s.id !== a.squad && !s.out && this.has(s.id, 'nagi')) a.trace[s.id] = this.time + 1.6;
  }
  eye(a, out = {}) { out.x = a.body.x; out.y = a.body.y + a.body.eye; out.z = a.body.z; return out; }

  #bullets(dt) {
    const list = this.bullets; let n = 0;
    for (let k = 0; k < list.length; k++) {
      const p = list[k]; p.px = p.x; p.py = p.y; p.pz = p.z; p.vy -= 9.8 * dt;
      const dx = p.vx * dt, dy = p.vy * dt, dz = p.vz * dt, len = Math.hypot(dx, dy, dz); let best = 1, victim = null, part = '';
      const h = this.world.raycast(p.x, p.y, p.z, dx / len, dy / len, dz / len, len, BULLET); let wall = null, nx = 0, ny = 1, nz = 0; if (h) { best = h.t / len; wall = h.c; nx = h.nx; ny = h.ny; nz = h.nz; }
      for (const v of this.actors) {
        if (v.squad === p.a.squad || v.state === 'dead') continue;
        const r = hitBody(v.body, p.x, p.y, p.z, dx, dy, dz, len); if (r && r.s < best) { best = r.s; victim = v; part = r.part; }
      }
      p.x += dx * best; p.y += dy * best; p.z += dz * best; p.dist += len * best;
      if (victim) {
        const w = p.w, dmg = w.dmg * falloff(w, p.dist) * (part === 'head' ? w.head : part === 'leg' ? w.leg : 1); p.a.stats.hits++;
        this.damage(victim, dmg, { from: p.a, head: part === 'head', x: p.x, y: p.y, z: p.z, dx: dx / len, dy: dy / len, dz: dz / len, w }); continue;
      }
      if (wall) { if (wall.gear) this.#gearHit(wall.gear, p.w.dmg, p.a); this.ev('impact', { x: p.x, y: p.y, z: p.z, nx, ny, nz, mat: wall.mat, dx: dx / len, dy: dy / len, dz: dz / len, w: p.w, a: p.a }); continue; }
      if (p.dist < 260 && p.y > -30) list[n++] = p;
    }
    list.length = n;
  }

  // ---------------------------------------------------------------- 傷・気絶・脱落
  damage(v, amount, { from = null, head = false, x, y, z, dx = 0, dy = 0, dz = 0, w = null, ring = false, melee = false } = {}) {
    if (v.state === 'dead' || v.state === 'glide' || this.over || (v.god && this.range)) return 0;
    // 敵部隊どうしの撃ち合いは傷を小さくする（プレイヤーが着く前に試合が終わらないように）。自分の部隊が受ける傷は強さの設定で変える
    if (from?.ai && !from.isPlayer && !ring) { const mine = (x) => x.squad === this.mySquad; amount *= !mine(from) && !mine(v) ? 0.34 : mine(v) ? [0.78, 0.92, 0.94][this.difficulty] : 1; }
    if (from?.boost && !ring) amount *= BOOST.dmg[from.boost];
    amount = Math.max(1, Math.round(amount)); let broke = false, onShield = false, dealt = amount;
    if (v.state === 'down') { v.down -= amount; if (from) from.stats.dmg += amount; this.ev('hit', { a: from, v, dmg: amount, head, shield: false, x, y, z, dx, dy, dz, w, ring, melee }); if (v.down <= 0) this.#die(v, from ? from.id : v.downedBy); return amount; }
    let left = amount;
    if (!ring && v.shield > 0) { onShield = true; const s = Math.min(v.shield, left); v.shield -= s; left -= s; if (v.shield <= 0) broke = true; }
    v.hp -= left; if (v.hp < 0) dealt += v.hp;
    if (!ring) { v.lastHurt = this.time; if (v.act?.type === 'revive') { /* 撃たれても救助は続く */ } }
    if (from && from !== v) {
      from.stats.dmg += dealt; from.ult = Math.min(1, from.ult + dealt / 900); from.xp += dealt; v.lastHurtBy = from.id; v.helpers.add(from.id); v.hurtFrom = { x: from.body.x, z: from.body.z, t: this.time };
      const s = SHIELDS[from.tier]; if (from.tier > 0 && from.tier < 4 && from.xp >= s.xp) { from.tier++; from.shield = Math.min(SHIELDS[from.tier].max, from.shield + 25); this.ev('evolve', { a: from }); }
    }
    this.ev('hit', { a: from, v, dmg: dealt, head, shield: onShield, broke, x: x ?? v.body.x, y: y ?? v.body.y + 1.2, z: z ?? v.body.z, dx, dy, dz, w, ring, melee });
    if (v.hp <= 0) this.#knock(v, from);
    return dealt;
  }
  #knock(v, from) {
    v.hp = 0; v.act = null; v.ads = 0; v.dash = null; v.recP = v.recY = 0; if (v.body.zip) v.body.zip = null; v.body.sliding = false;
    v.state = 'down'; v.down = RULES.downHp; v.downedBy = from ? from.id : -1; v.heldBy = null; if (from) from.stats.downs++;
    this.ev('down', { v, a: from });
    if (this.range) { return; }
    if (!this.living(v.squad).length) for (const m of this.squads[v.squad].members) if (m.state === 'down') this.#die(m, m.downedBy);
  }
  #die(v, byId) {
    if (v.state === 'dead') return; const by = byId >= 0 ? this.actors[byId] : null; v.state = 'dead'; v.act = null; v.deadAt = this.time;
    if (by && by.squad !== v.squad) { by.stats.kills++; this.squads[by.squad].kills++; for (const id of v.helpers) if (id !== by.id && this.actors[id].squad === by.squad) this.actors[id].stats.assists++; }
    for (const m of this.actors) if (m.act?.target === v) m.act = null;
    this.#dropAll(v); this.ev('kill', { v, a: by });
    const sq = this.squads[v.squad]; if (this.range || sq.out || !sq.members.every((m) => m.state === 'dead')) return;
    if (this.study && sq.id === this.mySquad) { if (!sq.pending) { sq.pending = true; this.ev('wiped', { squad: sq, by }); } } else this.#out(sq, by);
  }
  #out(sq, by) { sq.out = true; this.elimOrder.push(sq.id); sq.place = this.squads.filter((s) => !s.out).length + 1; this.ev('squadout', { squad: sq, by }); }

  // ---------------------------------------------------------------- 算数のごほうび（出題は画面側）
  boost(a) { if (this.over || a.state === 'dead' || a.state === 'down') return 0; const lv = giveBoost(a); this.ev('boost', { a, lv }); return lv; }
  // 倒れた人が、グライダーでもう一度空から降りる。降りる所は次の円の中で、敵からいちばん遠い所
  comeback(a) {
    if (this.over || (a.state !== 'dead' && a.state !== 'down')) return false; const g = this.ring, r = this.rng, foes = this.actors.filter((v) => v.squad !== a.squad && v.state === 'alive'), R = Math.max(5, g.nr * 0.8), P = { x: g.nx, z: g.nz, s: -1 };
    for (let k = 0; k < 24; k++) { const an = r.next() * 6.283, d = Math.sqrt(r.next()) * R, x = clamp(g.nx + Math.cos(an) * d, -62, 62), z = clamp(g.nz + Math.sin(an) * d, -62, 62), s = Math.min(99, ...foes.map((v) => Math.hypot(v.body.x - x, v.body.z - z))); if (s > P.s) Object.assign(P, { x, z, s }); }
    for (const m of this.actors) if (m.act?.target === a) m.act = null; const yaw = Math.atan2(P.x - g.nx, P.z - g.nz); Object.assign(a.body, createBody(P.x, 52, P.z, yaw), { doubleJump: a.hero === 'hibari' }); a.intent.yaw = yaw;
    Object.assign(a, { state: 'glide', act: null, heldBy: null, down: 0, downedBy: -1, lastHurtBy: -1, lastHurt: -99, hurtFrom: null, dash: null, push: null, ads: 0, raise: 0, wind: 0, recP: 0, recY: 0, boost: 0, boostT: 0, reveal: [], trace: [] }); a.helpers.clear(); giveBack(a); a.stats.comebacks = (a.stats.comebacks ?? 0) + 1; this.squads[a.squad].pending = false; this.ev('comeback', { a }); return true;
  }
  giveUp() { const sq = this.squads[this.mySquad]; if (!sq?.pending) return false; sq.pending = false; this.#out(sq, null); return true; }
  #dropAll(v) {
    const b = v.body, put = []; if (v.tier > 0) put.push({ kind: 'shield', tier: v.tier, charge: SHIELDS[v.tier].max });
    for (const g of v.guns) if (g) put.push({ kind: 'gun', key: g.id, gun: { ...g, cool: 0, bloom: 0, shots: 0 } });
    for (const k of Object.keys(AMMO)) if (v.ammo[k] > 0) put.push({ kind: 'ammo', key: k, n: v.ammo[k] }); for (const k of Object.keys(MEDS)) if (v.meds[k] > 0) put.push({ kind: 'med', key: k, n: v.meds[k] });
    const n = put.length; put.forEach((it, i) => this.drop(it, b.x + Math.cos((i / n) * 6.283) * 0.85, b.y + 0.6, b.z + Math.sin((i / n) * 6.283) * 0.85)); v.guns = [null, null]; v.ammo = { light: 0, heavy: 0, shell: 0 }; v.meds = { cell: 0, battery: 0, spray: 0, kit: 0 }; v.tier = v.shield = 0;
  }
  drop(it, x, y, z) {
    const p = { x, z }; this.world.pushOut(p, 0.2, y - 0.2, y + 0.4); let g = this.world.ground(p.x, p.z, 0.05, y + 0.1); if (g < -5) g = y; const o = { id: this.ids++, tier: 1, n: 1, ...it, x: p.x, y: g, z: p.z, born: this.time }; this.items.push(o); return o;
  }

  #ends() {
    const alive = this.squads.filter((s) => !s.out); if (alive.length > 1 || this.squads[this.mySquad]?.pending) return;
    const w = alive[0] ?? this.squads[this.elimOrder[this.elimOrder.length - 1]]; w.place = 1; this.winner = w.id; this.over = true; this.endAt = this.time; this.ev('end', { winner: w.id });
  }

  // ---------------------------------------------------------------- 行動
  #action(a, dt) {
    const s = a.act; if (!s) return; s.t += dt * (s.type === 'reload' && a.wind > 0 ? 1.3 : 1); const b = a.body;
    if (s.type === 'reload') {
      const g = this.gun(a), w = this.wdef(a); if (!g || g !== s.gun) { a.act = null; return; }
      if (w.single) {
        if (s.t >= s.next) { const n = Math.min(1, a.ammo[w.ammo]); if (n && g.mag < w.mag) { g.mag++; a.ammo[w.ammo]--; s.next += w.reload; this.ev('shell', { a }); } if (g.mag >= w.mag || a.ammo[w.ammo] <= 0) a.act = null; }
      } else if (s.t >= s.time) { const n = Math.min(w.mag - g.mag, a.ammo[w.ammo]); g.mag += n; a.ammo[w.ammo] -= n; a.act = null; }
    } else if (s.type === 'heal') {
      if (b.sprinting) b.sprinting = false;
      if (s.t >= s.time) { const m = MEDS[s.key]; if (m.shield) a.shield = Math.min(SHIELDS[a.tier].max, a.shield + m.shield); if (m.hp) a.hp = Math.min(RULES.hp, a.hp + m.hp); a.meds[s.key]--; a.act = null; this.ev('healed', { a, key: s.key }); }
    } else if (s.type === 'revive') {
      const v = s.target, d = Math.hypot(v.body.x - b.x, v.body.y - b.y, v.body.z - b.z);
      if (v.state !== 'down' || d > RULES.useRange + 0.6 || (a.isPlayer && !a.intent.useHeld) || (a.ai && a.ai.dropRevive)) { if (v.heldBy === a.id) v.heldBy = null; a.act = null; return; }
      v.heldBy = a.id; if (s.t >= s.time) { v.state = 'alive'; v.heldBy = null; v.body.down = false; v.hp = RULES.reviveHp + (a.hero === 'gantetsu' ? 25 : 0); v.shield = 0; v.raise = 0.6; a.act = null; a.stats.revives++; this.ev('revived', { a, v }); }
    } else if (s.type === 'finish') {
      const v = s.target; if (v.state !== 'down') { a.act = null; return; }
      const fx = v.body.x - b.x, fz = v.body.z - b.z, d = Math.hypot(fx, fz) || 1; b.vx = b.vz = 0; if (d > 1.15) { b.x += (fx / d) * Math.min(4 * dt, d - 1.1); b.z += (fz / d) * Math.min(4 * dt, d - 1.1); }
      v.body.vx = v.body.vz = 0; v.down = Math.max(1, v.down);
      if (!s.struck && s.t >= s.time * 0.62) { s.struck = true; this.ev('finishhit', { a, v }); }
      if (s.t >= s.time) { a.act = null; v.down = 0; this.#die(v, a.id); a.shield = SHIELDS[a.tier].max; this.ev('finished', { a, v }); }
    }
  }
  cancel(a) { if (a.act && a.act.type !== 'finish') { if (a.act.type === 'revive' && a.act.target.heldBy === a.id) a.act.target.heldBy = null; a.act = null; } }
  reload(a) {
    const g = this.gun(a), w = this.wdef(a); if (!g || a.act || g.mag >= w.mag || a.ammo[w.ammo] <= 0 || a.raise > 0) return false;
    const time = g.mag === 0 ? w.reloadEmpty ?? w.reload : w.reload; a.act = { type: 'reload', t: 0, time: w.single ? w.reloadStart + w.reload * Math.min(w.mag - g.mag, a.ammo[w.ammo]) : time, gun: g, next: (w.reloadStart ?? 0) + w.reload, empty: g.mag === 0 }; this.ev('reload', { a, w, empty: g.mag === 0 }); return true;
  }
  swap(a, slot) { if (slot === a.cur || !a.guns[slot] || a.act?.type === 'finish') return false; this.cancel(a); a.cur = slot; a.raise = this.wdef(a).raise; a.ads = 0; a.recP = a.recY = 0; this.ev('swap', { a }); return true; }
  bestMed(a) {
    const s = SHIELDS[a.tier].max - a.shield, h = RULES.hp - a.hp, m = a.meds;
    if (s >= 60 && m.battery) return 'battery'; if (h >= 60 && m.kit && s < 60) return 'kit'; if (s >= 15 && m.cell) return 'cell'; if (s >= 20 && m.battery) return 'battery'; if (h >= 15 && m.spray) return 'spray'; if (h >= 30 && m.kit) return 'kit'; return null;
  }
  canHeal(a, k) { const m = MEDS[k]; return !!m && a.meds[k] > 0 && ((m.shield && a.shield < SHIELDS[a.tier].max) || (m.hp && a.hp < RULES.hp)); }
  heal(a, k) { if (!k || !this.canHeal(a, k) || a.act?.type === 'heal') return false; this.cancel(a); a.act = { type: 'heal', key: k, t: 0, time: MEDS[k].time }; a.ads = 0; this.ev('heal', { a, key: k }); return true; }

  #melee(a) {
    if (a.meleeCool > 0 || a.act?.type === 'finish') return; this.cancel(a); a.meleeCool = RULES.meleeCool; a.raise = Math.max(a.raise, 0.42); const b = a.body, f = forward(b.yaw, 0); let best = null, bd = RULES.meleeRange + 0.9;
    for (const v of this.actors) { if (v.squad === a.squad || v.state === 'dead') continue; const dx = v.body.x - b.x, dz = v.body.z - b.z, d = Math.hypot(dx, dz); if (d < bd && Math.abs(v.body.y - b.y) < 1.6 && (dx * f.x + dz * f.z) / Math.max(0.01, d) > 0.72 && this.world.clear(b.x, b.y + 1.2, b.z, v.body.x, v.body.y + 0.8, v.body.z, BULLET)) { bd = d; best = v; } }
    this.ev('melee', { a, v: best }); if (!best) return;
    if (bd > 1.3) { b.vx += f.x * 3.2; b.vz += f.z * 3.2; }
    best.body.vx += f.x * 5; best.body.vz += f.z * 5; this.damage(best, RULES.melee, { from: a, melee: true, x: best.body.x - f.x * 0.25, y: best.body.y + best.body.height * 0.72, z: best.body.z - f.z * 0.25, dx: f.x, dy: 0.1, dz: f.z });
  }

  // E で何が起きるか。画面の案内にも使う
  prompt(a) {
    if (a.state !== 'alive' || a.act?.type === 'revive' || a.act?.type === 'finish') return null; const b = a.body, f = forward(b.yaw, b.pitch); let best = null, bs = -Infinity;
    const look = (x, y, z, range) => { const dx = x - b.x, dy = y - b.y - b.eye, dz = z - b.z, d = Math.hypot(dx, dy, dz) || 0.01; if (Math.hypot(dx, dz) > range || Math.abs(y - b.y) > 2.2) return -9; return (dx * f.x + dy * f.y + dz * f.z) / d - d * 0.12; };
    for (const v of this.actors) { if (v === a || v.state !== 'down') continue; const s = look(v.body.x, v.body.y + 0.4, v.body.z, v.squad === a.squad ? RULES.useRange : RULES.finishRange); if (s > 0.2 && s + 1 > bs) { bs = s + 1; best = { type: v.squad === a.squad ? 'revive' : 'finish', target: v }; } }
    if (best) return best;
    for (const it of this.items) { const s = look(it.x, it.y + 0.1, it.z, RULES.useRange); if (s > 0.25 && s > bs) { bs = s; best = { type: 'item', target: it }; } }
    if (best && bs > 0.62) return best; const z = b.zip || b.zipCool > 0 ? null : nearestZip(this.map, b.x, b.y, b.z); if (z) return { type: 'zip', target: z.line }; return best;
  }
  use(a) {
    if (a.body.zip) return; const p = this.prompt(a); if (!p) return false;
    if (p.type === 'zip') { if (a.act?.type === 'heal') this.cancel(a); return grabZip(a.body, this.map, (n) => this.ev('move', { a, n })); }
    if (p.type === 'item') return this.pickup(a, p.target);
    return this.startOn(a, p.type, p.target);
  }
  startOn(a, type, v) {
    if (v.state !== 'down' || v.heldBy != null && v.heldBy !== a.id && type === 'revive') return false; this.cancel(a); a.ads = 0;
    a.act = { type, target: v, t: 0, time: type === 'revive' ? RULES.reviveTime * (a.hero === 'gantetsu' ? 0.68 : 1) : RULES.finishTime }; if (type === 'revive') v.heldBy = a.id; this.ev(type, { a, v }); return true;
  }
  pickup(a, it) {
    const at = this.items.indexOf(it); if (at < 0) return false; const b = a.body;
    if (it.kind === 'gun') {
      let slot = a.guns.indexOf(null); const old = slot < 0 ? a.guns[a.cur] : null; if (slot < 0) slot = a.cur; const g = it.gun ?? newGun(it.key); if (a.act?.type === 'reload') a.act = null; a.guns[slot] = g; this.items.splice(at, 1);
      if (old) this.drop({ kind: 'gun', key: old.id, gun: old }, it.x, it.y + 0.3, it.z); if (it.gun === undefined) a.ammo[WEAPONS[it.key].ammo] = Math.min(AMMO[WEAPONS[it.key].ammo].max, a.ammo[WEAPONS[it.key].ammo] + WEAPONS[it.key].mag);
      a.cur = slot; a.raise = WEAPONS[g.id].raise; a.ads = 0;
    } else if (it.kind === 'ammo') { const m = AMMO[it.key].max, n = Math.min(it.n, m - a.ammo[it.key]); if (n <= 0) { this.ev('full', { a }); return false; } a.ammo[it.key] += n; it.n -= n; if (it.n <= 0) this.items.splice(at, 1); }
    else if (it.kind === 'med') { const n = Math.min(it.n, MEDS[it.key].max - a.meds[it.key]); if (n <= 0) { this.ev('full', { a }); return false; } a.meds[it.key] += n; it.n -= n; if (it.n <= 0) this.items.splice(at, 1); }
    else if (it.kind === 'shield') { this.items.splice(at, 1); if (a.tier > 0) this.drop({ kind: 'shield', tier: a.tier, charge: Math.round(a.shield) }, it.x, it.y + 0.3, it.z); a.tier = it.tier; a.shield = Math.min(SHIELDS[it.tier].max, it.charge); a.xp = SHIELDS[it.tier - 1]?.xp ?? 0; }
    this.ev('pickup', { a, it }); return true;
  }

  // ---------------------------------------------------------------- ヒーローの技
  useAbility(a, kind) {
    const b = a.body; if (kind === 'tactical') { if (a.tacCharge < 1) { this.ev('notready', { a, kind }); return false; } } else if (a.ult < 1) { this.ev('notready', { a, kind }); return false; }
    if (a.hero === 'nagi') {
      if (kind === 'tactical') { const f = forward(b.yaw, clamp(b.pitch + 0.12, -0.3, 1.2)); this.gear.push({ id: this.ids++, type: 'kite', a, squad: a.squad, x: b.x + f.x * 0.6, y: b.y + b.eye, z: b.z + f.z * 0.6, vx: f.x * 26, vy: f.y * 26, vz: f.z * 26, t: 0, life: 7, pulse: 0.55, hp: 40 }); }
      else for (const m of this.squads[a.squad].members) if (m.state === 'alive') m.wind = 8;
    } else if (a.hero === 'gantetsu') {
      if (kind === 'tactical') {
        const f = forward(b.yaw, 0), x = b.x + f.x * 1.75, z = b.z + f.z * 1.75, y = this.world.ground(x, z, 0.3, b.y + 0.7); if (y < b.y - 1.2 || !b.grounded && b.air > 0.6) return false;
        const g = { id: this.ids++, type: 'wall', a, squad: a.squad, x, y, z, yaw: b.yaw, t: 0, life: 20, hp: 350, max: 350 }; g.col = this.world.add({ x, z, yaw: b.yaw, hx: 1.75, hz: 0.09, y0: y - 0.2, y1: y + 1.95, mask: BULLET | SOLID, mat: 'shield' }); g.col.gear = g; this.gear.push(g);
      } else {
        for (const v of this.actors) { if (v.state === 'dead') continue; const dx = v.body.x - b.x, dz = v.body.z - b.z, d = Math.hypot(dx, dz) || 0.1; if (v.squad === a.squad) { if (v.state === 'alive' && d < 16) { v.shield = Math.min(SHIELDS[v.tier].max, v.shield + 50); } } else if (d < 13 && Math.abs(v.body.y - b.y) < 6) { v.body.vx = (dx / d) * 13; v.body.vz = (dz / d) * 13; v.body.vy = 5.5; v.body.grounded = false; if (v.act?.type !== 'finish') this.cancel(v); this.damage(v, 25, { from: a, x: v.body.x, y: v.body.y + 1, z: v.body.z, dx: dx / d, dz: dz / d }); } }
      }
    } else if (kind === 'tactical') {
      const i = a.intent, s = Math.sin(b.yaw), c = Math.cos(b.yaw); let x = i.mx * c - i.mz * s, z = -i.mx * s - i.mz * c; const l = Math.hypot(x, z); if (l < 0.2) { x = -s; z = -c; } else { x /= l; z /= l; } a.dash = { t: 0, x, z, v0: Math.hypot(b.vx, b.vz) }; b.sliding = false; b.zip = null; this.cancel(a);
    } else {
      const f = forward(b.yaw, 0), x = b.x + f.x * 1.6, z = b.z + f.z * 1.6, y = this.world.ground(x, z, 0.3, b.y + 0.7); if (y < b.y - 2) return false;
      const pad = { x, y, z, r: 1.3, vx: 0, vz: 0, vy: 18.5, hero: true }; this.map.pads.push(pad); this.gear.push({ id: this.ids++, type: 'updraft', a, squad: a.squad, x, y, z, t: 0, life: 25, pad, hp: 1e9 });
    }
    if (kind === 'tactical') a.tacCharge--; else a.ult = 0; this.ev('ability', { a, kind }); this.noise(a, 30); return true;
  }
  #dash(a, dt) {
    const b = a.body, d = a.dash; d.t += dt; const v = 24; b.vx = d.x * v; b.vz = d.z * v; b.vy = Math.max(0, b.vy); if (b.grounded) b.vy = 0; const sprint = b.speedScale; b.speedScale = 0;
    // 重力も摩擦も止めて真っすぐ進む
    const g = b.grounded; b.grounded = false; const keep = b.vy; b.vy = MOVE.gravity * dt; stepBody(b, { ...a.intent, mx: 0, mz: 0, jump: false, crouch: false, sprint: false }, dt, this.map); b.vy = Math.min(b.vy, keep); if (g && !b.mantle) { const y = this.world.ground(b.x, b.z, 0.3, b.y + 0.5); if (b.y - y < 0.55) { b.y = y; b.grounded = true; } } b.speedScale = sprint;
    if (d.t >= 0.2) { a.dash = null; const n = Math.max(8.2, d.v0); b.vx = d.x * n; b.vz = d.z * n; }
  }

  #gear(dt) {
    for (let k = this.gear.length - 1; k >= 0; k--) {
      const g = this.gear[k]; g.t += dt;
      if (g.type === 'kite') {
        if (!g.set) { const dx = g.vx * dt, dy = g.vy * dt, dz = g.vz * dt, l = Math.hypot(dx, dy, dz), h = this.world.raycast(g.x, g.y, g.z, dx / l, dy / l, dz / l, l + 0.3, BULLET); if (h || g.t > 0.85) g.set = true; else { g.x += dx; g.y += dy; g.z += dz; g.vy -= 6 * dt; } }
        g.pulse -= dt; if (g.pulse <= 0) { g.pulse = 1.15; let n = 0; for (const v of this.actors) if (v.squad !== g.squad && v.state !== 'dead' && Math.hypot(v.body.x - g.x, v.body.y - g.y, v.body.z - g.z) < 22) { v.reveal[g.squad] = this.time + 1.3; n++; } this.ev('pulse', { g, n }); }
      }
      if (g.t > g.life || g.hp <= 0) this.#removeGear(k);
    }
  }
  #gearHit(g, dmg) { g.hp -= dmg; this.ev('gearhit', { g }); }
  #removeGear(k) { const g = this.gear[k]; if (g.col) this.world.remove(g.col); if (g.pad) this.map.pads.splice(this.map.pads.indexOf(g.pad), 1); this.gear.splice(k, 1); this.ev('gearoff', { g }); }
  dispose() { while (this.gear.length) this.#removeGear(this.gear.length - 1); }

  // ---------------------------------------------------------------- 音・ピン・リング
  noise(a, loud, kind = 'move') { this.noises.push({ a, x: a.body.x, y: a.body.y, z: a.body.z, loud, kind }); }
  ping(a, target = null) {
    const b = a.body, e = this.eye(a), f = forward(b.yaw, b.pitch); let p;
    if (target) p = target; else {
      const h = this.world.raycast(e.x, e.y, e.z, f.x, f.y, f.z, 220, BULLET), far = h ? h.t : 220; let best = null, bs = 0.9985, item = null, is = 0.985;
      for (const v of this.actors) { if (v.squad === a.squad || v.state === 'dead') continue; const dx = v.body.x - e.x, dy = v.body.y + 1 - e.y, dz = v.body.z - e.z, d = Math.hypot(dx, dy, dz), c = (dx * f.x + dy * f.y + dz * f.z) / d; if (c > bs - 0.02 / Math.max(1, d / 4) && d < far + 2) { bs = c; best = v; } }
      if (!best) for (const it of this.items) { const dx = it.x - e.x, dy = it.y - e.y, dz = it.z - e.z, d = Math.hypot(dx, dy, dz); if (d > 40 || d > far + 1) continue; const c = (dx * f.x + dy * f.y + dz * f.z) / d; if (c > is) { is = c; item = it; } }
      if (best) p = { kind: 'enemy', x: best.body.x, y: best.body.y + 1, z: best.body.z, v: best }; else if (item) p = { kind: 'item', x: item.x, y: item.y + 0.3, z: item.z, it: item }; else if (h) p = { kind: 'go', x: h.x, y: h.y, z: h.z }; else return null;
    }
    const ping = { ...p, a, squad: a.squad, at: this.time, until: this.time + (p.kind === 'enemy' ? 6 : 14) }; for (let i = this.pings.length - 1; i >= 0; i--) if (this.pings[i].a === a && this.pings[i].kind === ping.kind) this.pings.splice(i, 1);
    this.pings.push(ping); this.ev('ping', { ping }); return ping;
  }

  #nextRing() {
    const g = this.ring; g.phase++; if (g.phase >= RING.length) { g.state = 'done'; g.left = 0; return; } const p = RING[g.phase]; g.state = 'wait'; g.t = 0; g.left = p.wait; g.x0 = g.x; g.z0 = g.z; g.r0 = g.r; g.nr = p.r;
    const room = Math.max(0, g.r - p.r) * 0.72, lim = Math.max(0, 62 - p.r * 0.55); let best = null;
    for (let k = 0; k < 14; k++) { const a = this.rng.next() * 6.283, d = Math.sqrt(this.rng.next()) * Math.min(room, 46), x = clamp(g.x + Math.cos(a) * d, -lim, lim), z = clamp(g.z + Math.sin(a) * d, -lim, lim), off = Math.hypot(x - g.x, z - g.z); const s = Math.abs(off - room * 0.55); if (off <= room + 1e-6 && (!best || s < best.s)) best = { x, z, s }; }
    g.nx = best?.x ?? g.x; g.nz = best?.z ?? g.z; this.ev('ring', { state: 'wait', phase: g.phase });
  }
  #ring(dt) {
    const g = this.ring; if (g.state === 'done') { g.dps = 30; } else {
      const p = RING[g.phase]; g.t += dt; g.dps = g.state === 'shrink' || g.phase === 0 ? p.dps : RING[g.phase - 1].dps;
      if (g.state === 'wait') { g.left = p.wait - g.t; if (g.t >= p.wait) { g.state = 'shrink'; g.t = 0; this.ev('ring', { state: 'shrink', phase: g.phase }); } }
      else { const u = Math.min(1, g.t / p.shrink); g.left = p.shrink - g.t; g.x = g.x0 + (g.nx - g.x0) * u; g.z = g.z0 + (g.nz - g.z0) * u; g.r = g.r0 + (g.nr - g.r0) * u; if (u >= 1) this.#nextRing(); }
    }
    this.ringTick = (this.ringTick ?? 0) + dt; if (this.ringTick >= 0.5) { this.ringTick -= 0.5; for (const a of this.actors) if ((a.state === 'alive' || a.state === 'down') && this.outside(a.body.x, a.body.z)) this.damage(a, g.dps * 0.5, { ring: true }); }
  }
  outside(x, z, pad = 0) { return Math.hypot(x - this.ring.x, z - this.ring.z) > this.ring.r - pad; }

  // 部屋と決まった置き場に、拾える物を置く
  stock() { const r = this.rng; this.scatter(this.map.spots); for (const m of this.map.rooms) { const n = m.tier > 1.9 ? 5 : 4, c = Math.cos(m.yaw), s = Math.sin(m.yaw), list = []; for (let k = 0; k < n; k++) { const x = r.range(-0.48, 0.48) * m.w, z = r.range(-0.48, 0.48) * m.d; list.push({ x: m.x + x * c + z * s, y: m.y, z: m.z - x * s + z * c, tier: m.tier, gun: k === 0 }); } this.scatter(list); } }
  scatter(spots) {
    const r = this.rng;
    for (const s of spots) {
      const t = s.tier + r.range(-0.5, 0.6), roll = s.gun ? 0 : r.next(), put = (it, dx = 0, dz = 0) => this.drop({ ...it, tier: it.tier ?? 1 }, s.x + dx, s.y + 0.3, s.z + dz);
      if (roll < 0.36) { const g = t > 1.8 ? r.pick(['shirasagi', 'ibuki', 'taiko', 'tsubame', 'ibuki']) : t > 1 ? r.pick(['ibuki', 'tsubame', 'taiko', 'tsubame']) : r.pick(['tsubame', 'taiko', 'suzume', 'ibuki']); put({ kind: 'gun', key: g }); const am = WEAPONS[g].ammo; put({ kind: 'ammo', key: am, n: AMMO[am].box }, 0.6, 0.25); if (r.chance(0.5)) put({ kind: 'ammo', key: am, n: AMMO[am].box }, 0.5, -0.4); }
      else if (roll < 0.55) put({ kind: 'shield', tier: t > 2.2 ? 3 : 2, charge: SHIELDS[t > 2.2 ? 3 : 2].max });
      else if (roll < 0.86) { const k = r.pick(t > 1.6 ? ['battery', 'kit', 'cell', 'battery'] : ['cell', 'spray', 'cell', 'battery', 'spray']); put({ kind: 'med', key: k, n: k === 'cell' || k === 'spray' ? 2 : 1 }); }
      else { const k = r.pick(['light', 'heavy', 'heavy', 'shell']); put({ kind: 'ammo', key: k, n: AMMO[k].box }); }
    }
  }
}

// 画面側が使う: マウスで反動を抑えた分は、反動の戻りから差し引く（撃ち終わりに照準が下がりすぎない）
export function applyLook(a, dyaw, dpitch, look) {
  let p = dpitch / DEG, y = -dyaw / DEG;
  if (a.recP > 0 && p < 0) { const k = Math.min(a.recP, -p); a.recP -= k; p += k; }
  if (a.recY * y < 0) { const k = Math.min(Math.abs(a.recY), Math.abs(y)) * Math.sign(y); a.recY += k; y -= k; }
  look.yaw = wrap(look.yaw - y * DEG); look.pitch = clamp(look.pitch + p * DEG, -1.5, 1.5);
}
