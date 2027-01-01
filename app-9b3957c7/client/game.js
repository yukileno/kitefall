// 試合1回ぶんの進行。規則（core）を進め、起きたことを画面・音・効果へ渡し、カメラを置く。
import * as THREE from 'three';
import { Match, applyLook, idle } from '../core/match.js'; import { Bots } from '../core/bots.js'; import { WEAPONS, WEAPON_IDS, newGun } from '../core/weapons.js'; import { SHIELDS } from '../core/items.js'; import { HEROES } from '../core/heroes.js'; import { clamp, damp, wrap, forward } from '../core/math.js';
import { HitClock, CameraKick, HITS } from '../kit/hit-feel.js'; import { FX, surfaceOf } from './fx.js'; import { AimHelp } from './aim.js'; import { Hype } from './hype.js';
const R = Math.PI / 180, STEP = 1 / 60, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class Game {
  constructor(app, { seed = (Math.random() * 1e9) | 0, hero, difficulty = 1, auto = false, range = false, study = false, gifts = 0 } = {}) {
    const s = app.settings; this.app = app; this.camera = app.camera; this.hud = app.hud; this.audio = app.audio; this.auto = auto; this.range = range; this.seed = seed;
    this.m = new Match({ map: app.map, seed, hero: hero ?? s.hero, difficulty, squads: range ? 1 : 6, range, study: study && !range && !auto, gifts }); this.study = study && !auto; this.aim = new AimHelp(); this.askT = 0; this.reviveGood = 0; this.me = this.m.actors[0]; this.look = { yaw: this.me.body.yaw, pitch: -0.35 }; this.bots = null;
    if (range) this.#rangeSetup(); else { this.m.stock(); this.bots = new Bots(this.m, app.nav, { seed, difficulty, auto }); }
    this.clock = new HitClock(); this.kick = new CameraKick({ strength: s.shake }); this.fx = new FX(app.scene, s); this.root = new THREE.Group(); app.scene.add(this.root);
    this.actors = app.makeActors(this); this.loot = app.makeLoot(this); this.gear = app.makeGear(this); this.arms = app.arms; this.arms.begin(this);
    this.yaw = this.look.yaw; this.third = true; this.viewed = this.me; this.dip = 0; this.dipV = 0; this.roll = 0; this.bob = 0; this.hurtFx = 0; this.shieldFx = 0; this.endT = 0; this.stepT = 0; this.zoom = 1; this.promptT = 0; this.promptNow = null; this.scoped = false; this.camPos = V(); this.camInit = false; this.v = V(); this.v2 = V(); this.muzzle = V(); this.done = false; this.combat = 0; this.fade = 1; this.lastRingWarn = -9; this.time = 0;
    this.hud.begin(this.m, this.me, app.mapImage); this.hud.show(true); this.hype = app.hype ??= new Hype(this.hud, app); this.hype.begin(this); const hy = this.hype; this.fx.tint = { key: (k) => hy.tracer(k), get hot() { return hy.s.hot; } }; if (range) this.hud.banner('練習場', '的は倒れても起き上がる'); else this.hud.banner('ヴォルタ・シティへ降下', '視点の方向へ滑空する'); const tip = { touch: `左をなぞって移動、右をなぞって視点${s.autoFire ? '。照準が敵に合うと自動で撃つ' : ''}`, mouse: s.autoMouse ? '照準が敵に合うと自動で撃つ。T でやめる' : '', pad: '撃つのは F、のぞくのは Shift。視点は矢印キーでも動く。' + (s.autoPad ? '自動で撃つのをやめるのは T' : 'T で、自動で撃つ') }[app.input.dev]; if (tip && !auto) this.hud.say(tip, '', 6);
  }
  #rangeSetup() {
    const m = this.m, me = this.me; for (const a of m.squads[0].members.slice(1)) { a.state = 'dead'; a.body.y = -50; } m.squads[0].members.length = 1; m.actors.length = 1; me.id = 0; me.state = 'alive'; Object.assign(me.body, { x: -13, y: 0, z: 36, yaw: 0 }); this.look.yaw = 0; this.look.pitch = 0; me.guns = [newGun('ibuki'), newGun('tsubame')]; me.ammo = { light: 180, heavy: 150, shell: 32 }; me.ult = 1; m.squads.push({ id: 1, members: [], out: false, kills: 0, color: '#ff8a3c' }); this.dolls = [];
    [[-13, 0, 24], [-20, 0, 26], [-5, 0, 14], [-13, 0, 2], [2, 0, 20], [15, 4, 40], [-16, 5.2, 8], [-30, 9, -28]].forEach(([x, y, z], i) => { const a = m.addActor({ squad: 1, hero: ['nagi', 'gantetsu', 'hibari'][i % 3], name: '的', x, y, z }); a.home = [x, y, z]; a.tier = i % 4 + 1; a.shield = SHIELDS[a.tier].max; a.body.yaw = Math.atan2(x + 13, z - 36) ; a.intent.yaw = a.body.yaw; this.dolls.push(a); });
    WEAPON_IDS.forEach((id, i) => m.drop({ kind: 'gun', key: id }, -16.5 + i * 1.7, 0.3, 34)); for (const [i, it] of [{ kind: 'shield', tier: 4, charge: 125 }, { kind: 'med', key: 'battery', n: 2 }, { kind: 'med', key: 'kit', n: 2 }, { kind: 'med', key: 'cell', n: 4 }, { kind: 'ammo', key: 'shell', n: 16 }].entries()) m.drop(it, -16.5 + i * 1.7, 0.3, 38.4);
  }
  // 内蔵ブラウザで確かめるとき用: 描かずに時間だけ進める
  skip(seconds) { for (let t = 0; t < seconds && !this.m.over; t += STEP) this.#sim(STEP, false); }

  // ---------------------------------------------------------------- 算数（出題は App.ask）。いま押したら何の問題になるか
  quizKind() { const { m, me } = this; if (!this.study || m.over || this.done || m.squads[me.squad].out) return ''; return me.state === 'dead' || me.state === 'down' ? (this.range ? '' : 'revive') : 'boost'; }
  quizOpts(kind) { const { m, me } = this; return kind === 'boost' ? { each: (ok) => (ok ? this.app.quiz.s.up(m.boost(me)) : '') } : { good: this.reviveGood, last: !!m.squads[me.squad].pending }; }
  // 試合にもどるなら true
  answered(kind, r) {
    const { m, me } = this; this.askT = 0; if (kind === 'boost') return true; this.reviveGood = r.full ? 0 : r.ok;
    if (r.full) { m.comeback(me); this.look.yaw = me.body.yaw; this.look.pitch = -0.35; this.camInit = false; this.fade = 1; return true; } return !m.giveUp();
  }

  #sim(h, first) {
    const { m, me, app } = this; if (!this.auto) { me.intent = first ? app.input.intent(this.look, me) : { ...me.intent, jump: false, use: false, melee: false, tactical: false, ultimate: false, ping: false, reload: false, slot: -1, heal: null }; if (this.done || m.over) me.intent = { ...idle(), yaw: this.look.yaw, pitch: this.look.pitch }; }
    this.bots?.update(h); m.step(h); if (this.auto) { this.look.yaw = me.body.yaw; this.look.pitch = me.body.pitch; }
    this.#events();
    if (this.dolls) for (const a of this.dolls) if (a.state === 'dead' || (a.state === 'down' && !(me.act?.type === 'finish') && a.down < 88)) { a.state = 'alive'; a.hp = 100; a.tier = (a.id % 4) + 1; a.shield = SHIELDS[a.tier].max; a.body.down = false; a.guns = [newGun('suzume'), null]; a.body.x = a.home[0]; a.body.y = a.home[1]; a.body.z = a.home[2]; }
    if (this.dolls) { for (const k in me.ammo) me.ammo[k] = Math.max(me.ammo[k], 60); me.ult = Math.min(1, me.ult + h * 0.12); }
  }

  frame(real) {
    const { m, me, app } = this, s = app.settings; this.time += real; const dt = this.clock.step(real);
    if (!this.auto) { const inp = app.input, l = inp.look(this.zoom, real), easy = inp.dev !== 'mouse', k = me.state === 'alive' || me.state === 'glide' || me.state === 'down' ? (me.act?.type === 'finish' ? 0 : 1) : 1; const sl = easy ? k * this.aim.out.slow : k; applyLook(me, l.yaw * sl, l.pitch * sl, this.look); if (easy || inp.autoOn) { const h = this.aim.update(dt, m, me, this.look, { level: easy ? s.assist : 0, auto: inp.autoOn, scope: easy, busy: inp.busyT < 0.35 || inp.auto }); inp.auto = h.fire; inp.autoAds = h.ads; applyLook(me, h.yaw, h.pitch, this.look); } else this.aim.out.on = inp.auto = inp.autoAds = false; }
    const n = Math.max(1, Math.ceil(dt / STEP - 1e-6)); for (let i = 0; i < n; i++) this.#sim(dt / n, i === 0);
    if (this.askT > 0 && (this.askT -= real) <= 0) app.ask(); this.promptT -= real; if (this.promptT <= 0) { this.promptT = 0.08; this.promptNow = me.body.zip ? null : m.prompt(me); }
    this.#camera(dt, real); this.fx.target = this.camera.position; this.fx.update(dt); this.hype.update(real, this); this.actors.update(dt, this); this.loot.update(dt, this); this.gear.update(dt, this); this.arms.update(dt, real, this);
    this.#tracerOffsets(); this.fx.bullets(m.bullets, me, null, 1); this.#sound(dt); this.hud.update(real, this); if (app.input.dev === 'touch') app.touch.update(m, me);
    const u = app.stage.quad.material.uniforms; this.hurtFx = damp(this.hurtFx, 0, 4.2, real); this.shieldFx = damp(this.shieldFx, 0, 9, real); this.fade = Math.max(0, this.fade - real * 1.6); u.uTime.value = this.time; u.uHurt.value = Math.min(1, this.hurtFx + (me.state === 'alive' && me.hp < 35 ? 0.22 + 0.1 * Math.sin(this.time * 5) : 0)) * (0.35 + 0.65 * s.flashes); u.uLow.value = damp(u.uLow.value, me.state === 'down' ? 0.85 : me.state === 'dead' ? 0.35 : 0, 5, real); u.uShieldFlash.value = this.shieldFx * s.flashes; u.uZone.value = damp(u.uZone.value, m.outside(this.camera.position.x, this.camera.position.z) && !this.range ? 1 : 0, 4, real); u.uFade.value = this.fade; u.uAds.value = me.ads;
    if (m.over && !this.done) { this.endT += real; if (this.endT > 3.6) { this.done = true; app.finish(this); } } else if (!this.done && !this.range && m.squads[me.squad].out) { this.endT += real; if (this.endT > 3.2) { this.done = true; app.finish(this); } }
  }
  // 自分の弾すじは銃口から出たように見せる
  #tracerOffsets() { for (const p of this.m.bullets) if (p.a === this.me && !p.seen) { p.seen = true; if (this.third) continue; this.arms.muzzleWorld(this.muzzle, this.camera, this); p.muzzle = { x: this.muzzle.x - this.camera.position.x, y: this.muzzle.y - this.camera.position.y, z: this.muzzle.z - this.camera.position.z }; } else if (!p.seen) { p.seen = true; } }

  // ---------------------------------------------------------------- カメラ
  #camera(dt, real) {
    const { m, me, camera: c, app } = this, s = app.settings, b = me.body; let view = me; if (me.state === 'dead') { if (!this.specAt || this.viewed.state === 'dead') this.specAt = this.specAt ?? this.time; if (this.time - this.specAt > 1.8) view = m.squads[me.squad].members.find((a) => a.state === 'alive') ?? m.squads[me.squad].members.find((a) => a.state !== 'dead') ?? me; } else this.specAt = null;
    if (m.over && m.winner !== me.squad && view === me && me.state === 'dead') view = m.actors.find((a) => a.squad === m.winner && a.state === 'alive') ?? me; this.viewed = view; const vb = view.body, fin = me.act?.type === 'finish', win = m.over && m.winner === me.squad && this.endT > 0.9;
    const was = this.third; this.third = me.state === 'glide' || me.state === 'dead' || fin || win; if (was !== this.third && me.state === 'alive' && !fin && !win) this.thirdBlend = 1; this.thirdBlend = Math.max(0, (this.thirdBlend ?? 0) - real * 4.5);
    const sp = Math.hypot(b.vx, b.vz), w = m.wdef(me); let hx, hy, hz, yaw, pitch;
    if (this.third) {
      let dist, up, side; yaw = this.look.yaw; pitch = this.look.pitch;
      if (fin) { const v = me.act.target.body; yaw = Math.atan2(-(v.x - b.x), -(v.z - b.z)) + 0.95; pitch = -0.16; dist = 2.9; up = 1.05; side = 0; this.fyaw = yaw; hx = (b.x + v.x) / 2; hy = b.y + up; hz = (b.z + v.z) / 2; }
      else if (win) { yaw = this.look.yaw + Math.PI + (this.endT - 0.9) * 0.22; pitch = -0.12; dist = 3.1; up = 1.35; side = 0; hx = b.x; hy = b.y + up; hz = b.z; }
      else { if (view !== me) yaw = (this.syaw = this.syaw === undefined ? vb.yaw : this.syaw + wrap(vb.yaw - this.syaw) * (1 - Math.exp(-5 * real))); if (view !== me) pitch = -0.2; dist = me.state === 'glide' ? 6.4 : 3.8; up = me.state === 'glide' ? 1.9 : view.state === 'down' || view.state === 'dead' ? 1 : 1.75; side = me.state === 'glide' ? 0 : 0.5; hx = vb.x + Math.cos(yaw) * side; hy = vb.y + up; hz = vb.z - Math.sin(yaw) * side; }
      const f = forward(yaw, pitch), h = app.map.world.raycast(hx, hy, hz, -f.x, -f.y, -f.z, dist + 0.3, 1), d = h ? Math.max(0.35, h.t - 0.3) : dist; this.cd = Math.min(d, damp(this.cd ?? d, d, 6, real)); this.v.set(hx - f.x * this.cd, hy - f.y * this.cd, hz - f.z * this.cd);
      if (!this.camInit || was !== this.third) { this.camPos.copy(this.v); this.camInit = true; } else this.camPos.lerp(this.v, 1 - Math.exp(-(fin ? 9 : 26) * real)); c.position.copy(this.camPos);
    } else {
      // 着地の沈みこみ・歩きの揺れ・滑りの傾き
      this.dipV += (-this.dip * 170 - this.dipV * 19) * real; this.dip += this.dipV * real; if (b.grounded && !b.sliding) this.bob += sp * dt; const bobA = (b.grounded && !b.sliding ? 1 : 0) * Math.min(1, sp / 7) * (1 - me.ads * 0.8) * s.shake, wantRoll = (b.sliding ? 0.045 : 0) + (b.climbing ? Math.sin(this.time * 9) * 0.012 : 0) + (me.state === 'down' ? 0.12 : 0) - me.intent.mx * 0.008; this.roll = damp(this.roll, wantRoll, 9, real);
      yaw = this.look.yaw; pitch = this.look.pitch; c.position.set(b.x, b.y + b.eye + this.dip * s.shake + Math.abs(Math.sin(this.bob * 1.15)) * 0.028 * bobA, b.z); c.position.x += Math.cos(yaw) * Math.cos(this.bob * 1.15) * 0.014 * bobA; c.position.z -= Math.sin(yaw) * Math.cos(this.bob * 1.15) * 0.014 * bobA;
      if (this.thirdBlend > 0) c.position.lerp(this.camPos, this.thirdBlend ** 2); else this.camPos.copy(c.position);
    }
    const k = this.kick; k.strength = s.shake; const q = k.step(real, clamp((sp - 6.5) / 6, 0, 1)); this.yaw = yaw; this.pitch = pitch;
    const rp = this.third ? 0 : me.recP * R, ry = this.third ? 0 : me.recY * R; c.rotation.set(pitch + rp + q.rotation[0], yaw - ry + q.rotation[1], (this.third ? 0 : this.roll) + q.rotation[2], 'YXZ'); c.position.x += q.position[0]; c.position.y += q.position[1]; c.position.z += q.position[2];
    const base = 2 * Math.atan(Math.tan((s.fov * R) / 2) * 9 / 16) / R, z = this.third ? 1 : 1 + ((w?.zoom ?? 1) - 1) * smooth(me.ads); this.zoom = z; const fov = 2 * Math.atan(Math.tan(((this.third ? Math.min(base, 56) : base) * R) / 2) / z) / R + (q.fov * 0.42 + (me.wind > 0 ? 2.5 : 0)) * (1 - me.ads); this.fov = this.fov === undefined ? fov : this.third !== was ? fov : damp(this.fov, fov, 30, real); if (Math.abs(c.fov - this.fov) > 0.01) { c.fov = this.fov; } c.updateProjectionMatrix(); c.updateMatrixWorld();
  }

  // ---------------------------------------------------------------- 起きたこと
  #events() {
    const { m, me, fx, hud, audio, kick, clock, camera: c, app } = this;
    for (const e of m.events) {
      const a = e.a, mine = a === me, near = (o) => Math.hypot(o.x - c.position.x, (o.y ?? 0) - c.position.y, o.z - c.position.z), snd = (n, o, opt) => audio?.at(n, o, c, this.yaw, opt);
      this.hype.on(e, this);
      switch (e.t) {
        case 'shot': {
          this.actors.shot(a, e); if (mine) { this.arms.shot(e.w); kick.hit(forward(this.look.yaw, 0) && [0, 0, 0], 0, 0.02 * e.w.kick); audio?.play('shot_' + e.w.id, { gain: 0.8, vary: 0.03, guard: 0 }); if (e.last) audio?.play('empty', { gain: 0.5 }); if (e.w.pump) audio?.later('pump', 0.21, 0.55); if (!this.third) { this.arms.muzzleWorld(this.muzzle, c, this); fx.muzzle(this.muzzle, forward(this.look.yaw, this.look.pitch), e.w, true); } }
          else { const p = this.actors.muzzle(a, this.v2); fx.muzzle(p, forward(a.body.yaw, a.body.pitch), e.w, false); snd('shot_' + e.w.id, p, { gain: 0.9, reach: e.w.loud * 0.5, far: 'far' }); }
          if (!mine && a.squad !== me.squad) this.combat = Math.max(this.combat, near(a.body) < 40 ? 4 : 0); if (mine) this.combat = 5; break;
        }
        case 'impact': { const d = near(e); fx.impact(e, d < 45); if (d < 26) snd('imp_' + surfaceOf(e.mat), e, { gain: 0.35, reach: 7 }); if (a !== me && a.squad !== me.squad && d < 4) snd('whiz', e, { gain: 0.5, reach: 5 }); break; }
        case 'hit': {
          if (e.ring) { if (e.v === me) { this.hurtFx = Math.max(this.hurtFx, 0.35); audio?.play('ringhurt', { gain: 0.4 }); } break; }
          if (e.v !== me || this.third) fx.hit(e); this.actors.hit(e.v, e);
          if (mine) { hud.hit(e); audio?.play(e.head ? 'hit_head' : e.shield ? 'hit_shield' : 'hit_body', { gain: 0.55, vary: 0.04, guard: 0.02 }); if (e.broke) audio?.play('shield_break', { gain: 0.7 }); if (e.melee) { const r = HITS.light; clock.hit(r.stop); kick.hit([e.dx, e.dy, e.dz], r.kick, r.trauma); fx.slashHit(e); audio?.play('punch', { gain: 0.8 }); } }
          if (e.v === me) { const k2 = clamp(e.dmg / 40, 0.25, 1); if (e.shield) this.shieldFx = Math.max(this.shieldFx, 0.4 * k2); else this.hurtFx = Math.max(this.hurtFx, 0.75 * k2); if (e.broke) { this.shieldFx = 0.9; audio?.play('my_break', { gain: 0.8 }); } kick.hit([e.dx, e.dy, e.dz], 0.03 * k2, 0.2 * k2); if (a) hud.hurt(a.body.x, a.body.z, e.dmg); audio?.play(e.shield ? 'hurt_shield' : 'hurt', { gain: 0.6 }); this.combat = 6; } break;
        }
        case 'down': { this.actors.down(e.v); snd('down', e.v.body, { gain: 0.7, reach: 14 }); if (mine) audio?.play('knock', { gain: 0.55 }); if (e.v === me) { hud.banner('気絶した', this.study && !this.range ? '仲間を待つか、問題をといて復活' : '仲間の近くまで這って待つ'); audio?.play('my_down', { gain: 0.8 }); } else if (e.v.squad === me.squad) hud.say(`${e.v.name} が気絶した`, 'warn'); hud.feedKill(a, e.v, `${this.#how(e, a)} 気絶`, me); break; }
        case 'kill': { this.actors.kill(e.v); fx.vanish(e.v.body); snd('vanish', e.v.body, { gain: 0.6, reach: 16 });  if (e.v === me && this.study && !this.range) this.askT = 1.5; if (e.v.squad === me.squad && e.v !== me) hud.say(`${e.v.name} が脱落した`, 'warn'); hud.feedKill(a, e.v, '脱落', me); break; }
        case 'squadout': if (e.squad.id !== me.squad) { const n = m.squads.filter((q) => !q.out).length; if (e.by?.squad !== me.squad) hud.say(`残り ${n} 部隊`); } break;
        case 'end': { const win = m.winner === me.squad; clock.slow(0.16, 1.7); audio?.slowmo?.(true); setTimeout(() => audio?.slowmo?.(false), 2100); kick.hit([0, 0, 0], 0, 0.4); hud.banner(win ? '優勝' : '試合終了', win ? 'ヴォルタ・シティの頂点に立った' : ''); audio?.stinger(win ? 'win' : 'lose', 0.9); break; }
        case 'reload': if (mine) { this.arms.reload(a.act, e.w); audio?.reload(e.w, a.act.time, 0.6); } else snd('mag', a.body, { gain: 0.4, reach: 7 }); break;
        case 'shell': if (mine) { this.arms.shell(); audio?.play('shell_in', { gain: 0.5 }); } break;
        case 'dry': if (mine) audio?.play('dry', { gain: 0.5 }); break;
        case 'swap': if (mine) audio?.play('swap', { gain: 0.45 }); break;
        case 'pickup': if (mine) { audio?.play(e.it.kind === 'gun' ? 'swap' : 'pickup', { gain: 0.5 }); } break;
        case 'full': if (mine) hud.say('これ以上は持てない'); break;
        case 'notready': if (mine) { audio?.play('dry', { gain: 0.3 }); } break;
        case 'heal': if (mine) audio?.play('heal_start', { gain: 0.4 }); else snd('heal_start', a.body, { gain: 0.3, reach: 6 }); break;
        case 'healed': { const sh = /cell|battery/.test(e.key); fx.heal(a.body, sh); if (mine) { audio?.play(sh ? 'shield_up' : 'heal_up', { gain: 0.6 }); if (sh) this.shieldFx = 0.3; } else snd('shield_up', a.body, { gain: 0.4, reach: 8 }); break; }
        case 'revived': fx.heal(e.v.body, false); if (e.v === me) hud.banner('起き上がった', `${a.name} に助けられた`); else if (e.v.squad === me.squad) hud.say(`${e.v.name} が起き上がった`, 'good'); snd('heal_up', e.v.body, { gain: 0.6, reach: 12 }); break;
        case 'wiped': this.askT = 1.5; break; // 自分があとで倒れた仲間を待っていたときも、ここで問題を出す
        case 'boost': { fx.evolve(a.body, '#ffd23c'); fx.ring(a.body.x, a.body.y + 0.1, a.body.z, { from: 0.3, to: 3, life: 0.5, color: [1, 0.8, 0.3] }); if (mine) this.shieldFx = 0.5; break; }
        case 'boostoff': if (mine) hud.say('ブーストが切れた'); break;
        case 'comeback': fx.gust?.(a.body, [1, 0.85, 0.5]); if (mine) { hud.banner('復活！', '視点の方向へ滑空する'); audio?.play('gust', { gain: 0.7 }); } break;
        case 'evolve': fx.evolve(a.body, SHIELDS[a.tier].color); if (mine) { audio?.play('evolve', { gain: 0.7 }); this.shieldFx = 0.6; } break;
        case 'finish': this.actors.finish(a, e.v); snd('finish_start', a.body, { gain: 0.7, reach: 12 }); break;
        case 'finishhit': { const r = HITS.heavy, d = Math.atan2(-(e.v.body.x - a.body.x), -(e.v.body.z - a.body.z)); if (mine || e.v === me || near(a.body) < 7) { clock.hit(r.stop); kick.hit([0, -1, 0], r.kick, r.trauma); } fx.finisher(e.v.body, HEROES[a.hero].color, d); snd('finish_hit', e.v.body, { gain: 0.9, reach: 14 }); break; }
        case 'finished': fx.heal(a.body, true); break;
        case 'melee': this.actors.melee(a); if (mine) { this.arms.melee(); audio?.play('whoosh', { gain: 0.5 }); } else snd('whoosh', a.body, { gain: 0.5, reach: 6 }); break;
        case 'ability': this.#ability(e, snd, near); break;
        case 'pulse': fx.ring(e.g.x, e.g.y, e.g.z, { flat: false, from: 0.4, to: 5, life: 0.8, color: [0.3, 0.95, 0.85] }); fx.ring(e.g.x, e.g.y - 0.4, e.g.z, { flat: true, from: 1, to: 22, life: 1, color: [0.3, 0.95, 0.85], power: 0.55 }); snd('pulse', e.g, { gain: 0.6, reach: 18 }); if (e.g.squad !== me.squad && me.reveal[e.g.squad] > m.time) hud.say('敵に位置を見られている', 'warn'); break;
        case 'gearhit': this.gear.hit(e.g); break;
        case 'gearoff': if (e.g.type === 'wall' && e.g.hp <= 0) { fx.shatter(e.g); snd('shield_break', e.g, { gain: 0.8, reach: 18 }); } break;
        case 'ping': if (e.ping.squad === me.squad) { audio?.play(e.ping.kind === 'enemy' ? 'ping_enemy' : 'ping', { gain: 0.45 }); if (e.ping.a !== me && e.ping.kind === 'enemy') hud.say(`${e.ping.a.name}「敵が見えた」`, 'warn'); fx.ring(e.ping.x, e.ping.y, e.ping.z, { flat: true, from: 0.2, to: 1.6, life: 0.5, color: [1, 0.85, 0.5] }); } break;
        case 'ring': if (!this.range) { if (e.state === 'shrink') { hud.say('リングが縮み始めた', 'warn'); audio?.play('ring_move', { gain: 0.6 }); } else if (e.phase > 0) hud.say('次のリングが決まった'); } break;
        case 'move': this.#move(e, mine, snd); break;
      }
    } m.events.length = 0;
  }
  #how(e, a) { const w = a ? (this.lastBy ??= {}, WEAPONS[a.guns[a.cur]?.id]?.name) : ''; return w ? `［${w}］` : ''; }
  #ability({ a, kind }, snd) {
    const b = a.body, fx = this.fx; this.actors.ability(a, kind); if (a === this.me) this.arms.ability(kind, a.hero); const say = kind === 'ultimate' && a.squad !== this.me.squad && Math.hypot(b.x - this.me.body.x, b.z - this.me.body.z) < 40; if (say) this.hud.say(`敵の${HEROES[a.hero].ultimate.name}`, 'warn');
    if (a.hero === 'nagi') { if (kind === 'ultimate') { fx.gust(b, [0.4, 1, 0.9]); snd('gust', b, { gain: 0.8, reach: 25 }); } else snd('throw', b, { gain: 0.6, reach: 10 }); }
    else if (a.hero === 'gantetsu') { if (kind === 'ultimate') { fx.ring(b.x, b.y + 0.15, b.z, { from: 0.5, to: 13, life: 0.55, color: [1, 0.72, 0.1], power: 1.8 }); fx.ring(b.x, b.y + 0.9, b.z, { flat: false, from: 0.5, to: 7, life: 0.4, color: [1, 0.8, 0.2], power: 1.2 }); fx.pillar(b.x, b.y, b.z, { life: 0.7, height: 11, width: 0.9, color: [1, 0.72, 0.1] }); fx.gust(b, [1, 0.72, 0.15]); if (Math.hypot(b.x - this.me.body.x, b.z - this.me.body.z) < 16) this.kick.hit([0, 0, 0], 0, 0.55); snd('blast', b, { gain: 1, reach: 30 }); } else snd('wall', b, { gain: 0.7, reach: 14 }); }
    else if (kind === 'ultimate') { fx.ring(b.x, b.y + 0.1, b.z, { from: 0.3, to: 3.5, life: 0.6, color: [1, 0.15, 0.55] }); fx.pillar(b.x, b.y, b.z, { life: 0.8, height: 12, width: 1.1, color: [1, 0.15, 0.55] }); snd('updraft', b, { gain: 0.8, reach: 20 }); } else { fx.dash(b, a.dash); snd('dash', b, { gain: 0.8, reach: 14 }); if (a === this.me) this.kick.hit([a.dash?.x ?? 0, 0, a.dash?.z ?? 0], -0.08, 0.05); }
  }
  #move({ a, n, v }, mine, snd) {
    const b = a.body, fx = this.fx, dust = (k, size = 0.4) => { for (let i = 0; i < k; i++) { const an = (i / k) * 6.28 + Math.random(); fx.puff(b.x + Math.cos(an) * 0.25, b.y + 0.08, b.z + Math.sin(an) * 0.25, { size, life: 0.6, vx: Math.cos(an) * 1.3, vy: 0.35, vz: Math.sin(an) * 1.3 }); } };
    if (n === 'land') { if (mine && !this.third) { this.dipV -= clamp((v ?? 6) * 0.13, 0.4, 2.2); if (v > 11) this.kick.hit([0, -1, 0], 0.03, 0.2); } if (v > 6) { dust(5, 0.45); snd('land', b, { gain: clamp((v ?? 6) / 16, 0.2, 0.9), reach: 9 }); } }
    else if (n === 'jump' || n === 'slidejump') { snd('jump', b, { gain: 0.3, reach: 6 }); if (mine) this.dipV -= 0.35; } else if (n === 'airjump') { fx.ring(b.x, b.y + 0.05, b.z, { from: 0.15, to: 1.1, life: 0.35, color: [1, 0.2, 0.6], power: 1.3 }); snd('double', b, { gain: 0.5, reach: 9 }); }
    else if (n === 'slide') { dust(4, 0.5); snd('slide', b, { gain: 0.55, reach: 10 }); if (mine) this.dipV -= 0.5; } else if (n === 'mantle' || n === 'climb') snd('climb', b, { gain: 0.4, reach: 6 }); else if (n === 'pad') { fx.ring(b.x, b.y + 0.1, b.z, { from: 0.4, to: 2.6, life: 0.45, color: [0.4, 1, 0.9] }); snd('pad', b, { gain: 0.8, reach: 18 }); if (mine) this.dipV -= 1.2; } else if (n === 'zip') snd('zip', b, { gain: 0.5, reach: 10 });
  }
  // 足音: 進んだ距離で鳴らす。敵の足音は味方より大きい
  #sound(dt) {
    const { m, me, audio, camera: c } = this; this.combat = Math.max(0, this.combat - dt); if (!audio?.ctx) return; const rel = me.act?.type === 'reload' ? me.act : null; if (this.rel && !rel && this.rel.t < this.rel.time - 0.05) audio.stopReload(); this.rel = rel;
    for (const a of m.actors) { const b = a.body; if (a.state !== 'alive' || !b.grounded || b.sliding) { a.stepD = 0; continue; } const v = Math.hypot(b.vx, b.vz); a.stepD = (a.stepD ?? 0) + v * dt; if (a.stepD > (v > 6 ? 2.15 : 1.55)) { a.stepD = 0; if (b.crouching) continue; const s = b.surf || 'stone', k = 'step_' + surfaceOf(s); if (a === me) audio.play(k, { gain: 0.16 * Math.min(1, v / 6), vary: 0.14 }); else audio.at(k, b, c, this.yaw, { gain: a.squad === me.squad ? 0.18 : 0.62, reach: v > 6 ? 9 : 5 }); } }
    audio.wind(clamp((Math.hypot(me.body.vx, me.body.vy, me.body.vz) - 7) / 16, 0, 1), me.state === 'glide'); audio.battle(m.over ? 0 : this.combat > 0 ? 1 : 0, m.ring.r < 40 ? 0.5 : 0);
  }
  dispose() { this.hype.end(); this.hud.show(false); this.actors.dispose(); this.loot.dispose(); this.gear.dispose(); this.fx.dispose(); this.arms.end(); this.m.dispose(); this.root.removeFromParent(); const u = this.app.stage.quad.material.uniforms; for (const k of ['uHurt', 'uLow', 'uFade', 'uShieldFlash', 'uZone', 'uAds']) u[k].value = 0; }
}
const smooth = (u) => u * u * (3 - 2 * u);
