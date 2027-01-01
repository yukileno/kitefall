// ごほうびの演出: 得点、コンボ、連続撃破の文字、画面の光・ゆがみ・スローモーション。規則（core）は変えない
// 全画面の光は 0.4 秒以上あけ、設定の「光の点滅」「画面の揺れ」で弱まる
import * as THREE from 'three'; import { Score, MULTI, BONUS, POINTS, TRACERS } from '../core/score.js'; import { HEROES } from '../core/heroes.js'; import { SHIELDS } from '../core/items.js'; import { WEAPONS, AMMO } from '../core/weapons.js'; import { damp, clamp } from '../core/math.js';
const COLOR = ['#19e6ff', '#19e6ff', '#9dff2e', '#ffe03a', '#ff8a1f', '#ff2e9a', '#c04bff'], JP = ['', '', '2連続', '3連続', '4連続', '5連続', '止まらない'], SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36], K = new THREE.Color(), V = new THREE.Vector3();
const el = (c, h = '') => { const e = document.createElement('div'); e.className = c; e.innerHTML = h; return e; }, again = (e, k) => { e.classList.remove(k); void e.offsetWidth; e.classList.add(k); };
export class Hype {
  constructor(hud, app) {
    this.app = app; this.hud = hud; const r = (this.root = el('hype', '<div class="combo"><svg viewBox="0 0 64 64"><path class="bg" d="M32 3 61 32 32 61 3 32Z"/><path class="fg" pathLength="100" d="M32 3 61 32 32 61 3 32Z"/></svg><b></b><span>COMBO</span></div><div class="pops"></div><div class="medal"><i></i><b></b><span></span></div>')); hud.root.append(r); const q = (s) => r.querySelector(s);
    this.combo = q('.combo'); this.comboB = q('.combo b'); this.comboS = q('.combo span'); this.ring = q('.combo .fg'); this.pops = q('.pops'); this.medal = q('.medal'); this.medalB = q('.medal b'); this.medalS = q('.medal span'); this.score = hud.root.querySelector('.top .score'); this.popEls = Array.from({ length: 5 }, () => { const e = el('pop', '<b></b><span></span>'); this.pops.append(e); return { e, t: 0 }; }); this.glow = new THREE.Color(); this.reset();
  }
  reset() { this.s = new Score(); this.shown = 0; this.queue = []; this.medT = 0; this.flashT = 9; this.punch = 0; this.rush = 0; this.hot = 0; this.wave = 1; this.waveAt = [0.5, 0.5]; this.glow.setRGB(0, 0, 0); this.heads = new Map(); this.foes = new Set(); this.first = true; this.mult = 1; this.fireT = 0; this.lastTxt = ''; this.orbT = 0; this.medal.className = 'medal'; this.combo.className = 'combo'; for (const p of this.popEls) { p.t = 0; p.e.className = 'pop'; } if (this.score) this.score.textContent = '0'; }
  begin(game) { this.reset(); this.g = game; game.fx.onOrb = () => this.#orb(); }
  end() { this.g = null; this.uniforms(0); this.app.audio?.hype?.(0); }

  // ---- 部品
  flash(color, power) { if (this.flashT < 0.4) return; this.flashT = 0; K.set(color); this.glow.setRGB(K.r * power, K.g * power, K.b * power); }
  shock(p, power = 1) { V.set(p.x, p.y + 0.9, p.z).project(this.g.camera); if (V.z > 1 || Math.abs(V.x) > 1.3 || Math.abs(V.y) > 1.3) return; this.waveAt = [V.x * 0.5 + 0.5, V.y * 0.5 + 0.5]; this.wave = 0; this.waveK = power; }
  pop(title, points, color = '#19e6ff', sub = '') { const p = this.popEls.reduce((a, b) => (b.t < a.t ? b : a)); p.t = 1.9; p.e.firstChild.textContent = points ? `+${points}` : ''; p.e.lastChild.textContent = title + (sub ? `　${sub}` : ''); p.e.style.setProperty('--c', color); this.pops.prepend(p.e); again(p.e, 'on'); }
  say(title, sub, color, big = 0, sound = null, now = false) { if (now) { this.queue = this.queue.filter((q) => q.keep).slice(-1); this.queue.unshift({ title, sub, color, big, sound }); this.#next(); return; } if (this.queue.length > 2) this.queue.shift(); this.queue.push({ title, sub, color, big, sound }); if (this.medT < 0.95) this.#next(); }
  #next() { const q = this.queue.shift(); if (!q) return; this.medT = 1.75 + q.big * 0.12; this.medal.style.setProperty('--c', q.color); this.medal.style.setProperty('--k', (1 + q.big * 0.1).toFixed(2)); this.medalB.textContent = this.medalB.dataset.t = q.title; this.medalS.textContent = q.sub; this.medal.className = 'medal'; void this.medal.offsetWidth; this.medal.classList.add('on'); q.sound?.(); }
  #orb() { if (this.orbT > 0) return; this.orbT = 0.045; this.orbN = (this.orbN ?? 0) + 1; this.app.audio?.play('orb', { gain: 0.16, pitch: 2 ** (SCALE[this.orbN % 8] / 12), vary: 0, guard: 0.02 }); if (this.score) again(this.score, 'bump'); }

  // ---- 試合の出来事
  on(e, g) {
    const me = g.me, mine = e.a === me, S = this.s, now = g.m.time, A = this.app.audio, fx = g.fx;
    switch (e.t) {
      case 'hit': {
        if (e.v.squad === me.squad || e.ring || !mine) break; this.heads.set(e.v.id, !!e.head); const r = S.hit(e.dmg, e); A?.play('combo', { gain: 0.2 + Math.min(0.14, r.run * 0.012), pitch: 2 ** (SCALE[Math.min(r.run, SCALE.length - 1)] / 12), vary: 0, guard: 0.03 }); if (this.score) again(this.score, 'bump');
        if (e.broke) { this.pop('SHIELD BREAK', 50 * S.mult, '#3fd0ff'); this.punch = Math.max(this.punch, 0.45); fx.shards(e, SHIELDS[Math.max(1, e.v.tier)].color); } break;
      }
      case 'down': case 'kill': {
        if (e.v === me) { S.fall(); this.app.audio?.hype?.(0); break; } if (e.v.squad === me.squad) { if (e.a) this.foes.add(e.a.id); break; }
        if (e.t === 'kill') fx.burst(e.v.body, HEROES[e.v.hero].color, mine ? 1 : 0.45, false); if (!mine) { if (e.a) this.first = false; break; }
        const b = me.body, v = e.v.body, d = Math.hypot(b.x - v.x, b.y - v.y, b.z - v.z), f = []; if (this.first) f.push('first'); if (this.heads.get(e.v.id)) f.push('head'); if (d > 42) f.push('far'); if (b.sliding) f.push('slide'); else if (!b.grounded && !b.zip) f.push('air'); if (me.hp < 30) f.push('clutch'); if (this.foes.has(e.v.id)) f.push('avenge'); this.first = false;
        const r = S.take(e.v.id, now, f.slice(0, 3)); if (r.again) { this.pop('FINISH', r.points, '#c04bff', `${e.v.name} を脱落させた`); this.punch = Math.max(this.punch, 0.5); A?.play('kill', { gain: 0.6 }); break; }
        const n = r.multi, c = COLOR[n], what = `${e.v.name} を${e.t === 'down' ? '気絶' : '脱落'}させた`; this.pop(n > 1 ? `${MULTI[n]} 撃破` : '撃破', r.points, c); for (const x of r.extra) this.pop(BONUS[x.k][0], 0, '#ffe03a', BONUS[x.k][1]);
        this.say(n > 1 ? MULTI[n] : f.includes('head') ? 'HEADSHOT' : MULTI[1], n > 1 ? `${JP[n]}撃破！　${what}` : what, c, n, () => A?.play(n > 1 ? 'multi' : 'take', { gain: 0.6 + n * 0.05, pitch: n > 1 ? 2 ** ([0, 0, 0, 2, 4, 7, 9][n] / 12) : 1, vary: 0 }), true); if (r.streak) this.say(r.streak, `${S.streak}人つづけて撃破`, '#ff2e9a', 3, () => A?.play('streak', { gain: 0.7, vary: 0 }));
        fx.burst(v, c, Math.min(2, 0.9 + n * 0.25), true); this.shock(v, 0.7 + n * 0.15); this.flash(c, 0.5 + n * 0.1); this.punch = Math.max(this.punch, Math.min(1.5, 0.7 + n * 0.2)); g.kick.hit([0, 0, 0], 0, 0.16 + n * 0.05); if (n > 1) g.clock.slow(0.3, 0.2 + n * 0.07); else g.clock.hit(0.07, { force: true }); break;
      }
      case 'squadout': if (e.by?.squad === me.squad && e.squad.id !== me.squad) { S.squads++; const p = S.add(POINTS.squad, 0.8), left = g.m.squads.filter((q) => !q.out).length; this.pop('部隊せん滅', p, '#ffe03a'); this.say('SQUAD WIPE', `1部隊をせん滅　残り ${left} 部隊`, '#ffe03a', 4, () => { A?.play('wipe', { gain: 0.8, vary: 0 }); this.flash('#ffe03a', 0.9); this.punch = 1.2; }); const m = e.squad.members?.at(-1)?.body; if (m) { fx.nova(m, '#ffe03a'); this.shock(m, 1.6); } } else if (e.squad.id !== me.squad && me.state !== 'dead') S.add(POINTS.place); break;
      case 'revived': if (mine && e.v !== me) this.pop('RESCUE', S.add(POINTS.revive, 0.5), '#6dff5a', '仲間を助けた'); break;
      case 'evolve': if (mine) { this.pop('SHIELD UP', S.add(POINTS.evolve, 0.3), SHIELDS[me.tier].color); this.flash(SHIELDS[me.tier].color, 0.6); this.punch = Math.max(this.punch, 0.5); } break;
      case 'boost': if (mine) { const p = S.add(POINTS.boost * e.lv, 0.6); this.pop('BOOST', p, '#ffe03a', '正解のごほうび'); this.say(`BOOST Lv${e.lv}`, 'こうげきと足が強くなった', '#ffe03a', e.lv, () => A?.play('streak', { gain: 0.6, vary: 0 })); this.rush = 1.4; this.flash('#ffe03a', 0.9); fx.burst(me.body, '#ffe03a', 0.8, false); } break;
      case 'pickup': if (mine && (e.it.kind === 'gun' || (e.it.kind === 'shield' && e.it.tier >= 2))) { const gun = e.it.kind === 'gun', c = gun ? AMMO[WEAPONS[e.it.key].ammo].color : SHIELDS[e.it.tier].color; this.pop(gun ? WEAPONS[e.it.key].name : SHIELDS[e.it.tier].name, 0, c, '手に入れた'); A?.play('rare', { gain: 0.4, pitch: gun ? 1 : 1 + e.it.tier * 0.06, vary: 0 }); fx.ring(me.body.x, me.body.y + 0.1, me.body.z, { from: 0.2, to: 1.5, life: 0.4, color: K.set(c).toArray() }); } break;
      case 'finishhit': if (mine) { this.punch = 1; this.flash(HEROES[me.hero].color, 0.8); } break;
      case 'comeback': if (mine) { this.rush = 1.6; this.flash('#19e6ff', 0.9); this.say('RESPAWN', '3問正解で復活', '#19e6ff', 2, () => A?.play('streak', { gain: 0.6, vary: 0 })); } break;
      case 'ability': if (mine) { if (e.kind === 'ultimate') { this.flash(HEROES[me.hero].color, 0.8); this.punch = Math.max(this.punch, 0.9); this.say(HEROES[me.hero].ultimate.name, '', HEROES[me.hero].color, 2, () => A?.play('ult', { gain: 0.6, vary: 0 })); } if (me.hero === 'hibari') this.rush = Math.max(this.rush, 1.2); } break;
      case 'end': { const win = g.m.winner === me.squad; if (win) { S.add(POINTS.win); this.flash('#ffe03a', 1); this.punch = 1.5; } this.won = win; break; }
    }
  }
  // ---- 毎コマ（real = 本当の時間）
  update(real, g) {
    const S = this.s, me = g.me, s = this.app.settings; S.tick(real); this.flashT += real; this.orbT -= real; this.shown += (S.total - this.shown) * (1 - Math.exp(-10 * real)); const v = Math.round(this.shown); if (v !== this.was && this.score) { this.was = v; this.score.textContent = v.toLocaleString('en-US'); }
    const m = S.mult, on = S.heat > 0.25 && me.state === 'alive'; if (m !== this.mult) { if (m > this.mult) { again(this.combo, 'up'); this.app.audio?.play('tier', { gain: 0.42, pitch: 2 ** (SCALE[m] / 12), vary: 0 }); if (m === 5) { this.say('OVERDRIVE', 'コンボ最大　得点5倍', '#ff2e9a', 4, () => this.app.audio?.play('streak', { gain: 0.8, pitch: 1.12, vary: 0 })); this.flash('#ff2e9a', 0.9); this.punch = 1; } } this.mult = m; this.comboB.textContent = `×${m}`; this.comboS.textContent = m === 5 ? 'OVERDRIVE' : 'COMBO'; this.combo.style.setProperty('--c', COLOR[m === 5 ? 5 : m]); this.app.audio?.hype?.(m === 5 ? 1 : m >= 3 ? 0.5 : 0); } this.combo.classList.toggle('on', on); this.combo.classList.toggle('max', m === 5);
    const f = m === 5 ? 1 : S.heat % 1, off = (100 - f * 100).toFixed(0); if (off !== this.off) { this.off = off; this.ring.setAttribute('stroke-dashoffset', off); }
    for (const p of this.popEls) if (p.t > 0 && (p.t -= real) <= 0) p.e.classList.remove('on'); if (this.medT > 0) { this.medT -= real; if (this.medT < 0.95 && this.queue.length) this.#next(); else if (this.medT <= 0) this.medal.classList.remove('on'); }
    const b = me.body, sp = Math.hypot(b.vx, b.vy, b.vz), fast = me.state === 'glide' ? clamp((sp - 14) / 26, 0, 0.55) : clamp((sp - 8.6) / 9, 0, 0.7); this.rush = Math.max(damp(this.rush, 0, 2.6, real), me.state === 'dead' ? 0 : fast, me.boost ? 0.22 : 0); this.punch = damp(this.punch, 0, 6.5, real); this.glow.multiplyScalar(Math.exp(-4.2 * real)); this.hot = damp(this.hot, m === 5 && me.state === 'alive' ? 1 : 0, 3, real); this.wave = Math.min(1, this.wave + real * 1.9); this.uniforms(1, s);
    if (this.won && g.endT < 9) { this.fireT -= real; if (this.fireT <= 0) { this.fireT = 0.32; const a = Math.random() * 6.28, r = 7 + Math.random() * 16; g.fx.firework(b.x + Math.cos(a) * r, b.y + 7 + Math.random() * 9, b.z + Math.sin(a) * r, COLOR[1 + ((Math.random() * 6) | 0)]); this.app.audio?.play('firework', { gain: 0.35, vary: 0.25 }); } }
  }
  uniforms(k, s = this.app.settings) { const u = this.app.stage.quad.material.uniforms, sh = Math.min(1, s.shake) * k, fl = s.flashes * k; u.uPunch.value = this.punch * sh; u.uRush.value = this.rush * sh; u.uHot.value = this.hot * (0.35 + 0.65 * s.flashes) * k; u.uGlow.value.setRGB(this.glow.r * fl, this.glow.g * fl, this.glow.b * fl); u.uWave.value.set(...this.waveAt, this.wave, (this.waveK ?? 1) * sh); }
  // 自分の弾の光の色（fx.bullets が読む）
  tracer(key) { if (this.s.hot) return 5; const t = this.app.settings.tracer, i = TRACERS.findIndex((q) => q.k === t); return i > 0 && TRACERS[i].lv <= (this.app.lv ?? 1) ? (t === 'rainbow' ? 5 : 5 + i) : key === 'light' ? 0 : key === 'heavy' ? 3 : 4; }
}
