// 操作は3種類（dev）。mouse: キーボードとマウス ／ pad: キーボードとタッチパッド（クロームブック） ／ touch: スマホ・タブレット（指の処理は touch.js）
// 押した瞬間（edge）と押し続け（held）を分けて、1コマ分の入力にまとめる。
import { idle } from '../core/match.js'; import { WEAPONS } from '../core/weapons.js';
const COMMON = { KeyW: 'fwd', KeyS: 'back', KeyA: 'left', KeyD: 'right', KeyC: 'crouch', ControlLeft: 'crouch', Space: 'jump', KeyR: 'reload', KeyE: 'use', KeyV: 'melee', KeyQ: 'tactical', KeyZ: 'ultimate', KeyX: 'ultimate', Digit1: 'slot0', Digit2: 'slot1', Digit4: 'heal', Digit5: 'cell', Digit6: 'battery', Digit7: 'spray', Digit8: 'kit', KeyG: 'ping', KeyB: 'study' };
const MOUSE = { ...COMMON, ArrowUp: 'fwd', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right', ShiftLeft: 'sprint', KeyF: 'use' };
// タッチパッドは「なぞりながら押す」がむずかしいので、撃つ・のぞくを左手のキーに、視点を矢印キーにも置く（つみきロワイヤルと同じ）
const PAD = { ...COMMON, ArrowUp: 'lookUp', ArrowDown: 'lookDown', ArrowLeft: 'lookLeft', ArrowRight: 'lookRight', ShiftLeft: 'ads', ShiftRight: 'ads', KeyF: 'fire', Enter: 'fire', Slash: 'fire' };
export const KEYS = { mouse: MOUSE, pad: PAD, touch: MOUSE };
const HEAL = { heal: 'auto', cell: 'cell', battery: 'battery', spray: 'spray', kit: 'kit' }, DEG = Math.PI / 180;
// 視点の速さ: 1px でまわる角度（感度1のとき）
const TURN = { mouse: 0.022, pad: 0.03, touch: 0.07 };

export class Input {
  constructor(canvas, settings) {
    this.canvas = canvas; this.settings = settings; this.dev = 'mouse'; this.held = new Set(); this.edge = new Set(); this.dx = 0; this.dy = 0; this.joy = { x: 0, y: 0 }; this.locked = false; this.enabled = false; this.onLock = null; this.onKey = null; this.onCtrl = null; this.onKeyboard = null; this.onWheelKind = null; this.keysLocked = false; this.auto = this.autoAds = false; this.busyT = 9; this.keyV = 0; this.wheelSum = 0; this.wheelAt = -1e9; this.swapAt = -1e9; this.kinds = 0; this.t = 0; this.fireT = -1; this.calmT = -1;
    addEventListener('keydown', (e) => {
      if (this.enabled && this.dev === 'touch' && COMMON[e.code] && !e.repeat) this.onKeyboard?.(); // タブレットにキーボードをつないだとき
      const k = KEYS[this.dev][e.code]; if (e.code === 'Tab' || (this.enabled && (k || e.ctrlKey))) e.preventDefault();
      if (e.repeat) return; if (this.onKey?.(e.code, true)) return; if (!k || !this.enabled) return; if (e.code === 'ControlLeft' && !this.ctrlOk) { this.onCtrl?.(); return; } this.held.add(k); this.edge.add(k);
    });
    addEventListener('keyup', (e) => { this.onKey?.(e.code, false); const k = KEYS[this.dev][e.code]; if (k) this.held.delete(k); });
    addEventListener('blur', () => this.clear());
    canvas.addEventListener('mousedown', (e) => { if (!this.enabled || this.dev === 'touch') return; if (!this.locked) { this.lock(); return; } e.preventDefault(); if (e.button > 2 || e.button === 1) this.#kind('mouse', 2); const k = ['fire', 'ping', 'ads'][e.button]; if (k) { this.held.add(k); this.edge.add(k); } });
    addEventListener('mouseup', (e) => { const k = ['fire', 'ping', 'ads'][e.button]; if (k && this.dev !== 'touch') this.held.delete(k); });
    addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
    addEventListener('wheel', (e) => this.#wheel(e), { passive: true });
    addEventListener('mousemove', (e) => { if (!this.locked || !this.enabled || this.dev === 'touch') return; if (Math.abs(e.movementX) > 600 || Math.abs(e.movementY) > 600) return; this.dx += e.movementX; this.dy += e.movementY; }); // 大きすぎる値はブラウザの誤報
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; if (!this.locked) this.clear(); this.onLock?.(this.locked); });
  }
  // ふつうの画面では Ctrl+W をブラウザが先に取り、タブを閉じようとする。止める方法がないので、Ctrl は全画面でキーを預かれたときだけ使う
  get ctrlOk() { return this.keysLocked && !!document.fullscreenElement; }
  async fullscreen() {
    if (!document.fullscreenElement) { this.keysLocked = false; await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); }
    if (this.dev !== 'touch' && !this.keysLocked && navigator.keyboard?.lock) { await navigator.keyboard.lock([...new Set([...Object.keys(MOUSE), ...Object.keys(PAD)]), 'KeyT', 'KeyN', 'Digit3', 'Digit9', 'Tab']); this.keysLocked = true; } // Esc は預からない。1回押せば抜けられる
  }
  // タッチパッドでは、OS の加速を残したほうが少しなぞるだけで大きく向ける
  async lock() { try { await this.canvas.requestPointerLock(this.dev === 'pad' ? undefined : { unadjustedMovement: true }); } catch { try { await this.canvas.requestPointerLock(); } catch { /* 内蔵ブラウザでは使えないことがある */ } } }
  unlock() { document.exitPointerLock?.(); }
  clear() { this.held.clear(); this.edge.clear(); this.dx = this.dy = 0; this.joy.x = this.joy.y = 0; this.auto = this.autoAds = false; this.onClear?.(); }
  press(k) { this.held.add(k); this.edge.add(k); } release(k) { this.held.delete(k); }
  setDev(d) { if (this.dev === d) return; this.dev = d; this.adsOn = this.crouchOn = false; this.clear(); }

  // 自動で撃つかどうかは、操作の種類ごとに覚える（初めはスマホだけ「する」）
  get autoKey() { return { touch: 'autoFire', pad: 'autoPad', mouse: 'autoMouse' }[this.dev]; } get autoOn() { return !!this.settings[this.autoKey]; }

  // ホイールの1目盛りは120の倍数で届き、タッチパッドは細かい値が続けて届く。細かい値は、まとまった量になったら1回と数える
  #wheel(e) {
    if (!e.deltaY) return; const t = performance.now(), w = Math.abs(e.wheelDeltaY || 0), notch = e.deltaMode === 1 || (w > 0 && w % 120 === 0 && Math.abs(w - 3 * Math.abs(e.deltaY)) > 1); this.#kind(notch ? 'mouse' : 'pad', notch ? 1 : 0.34);
    if (!this.enabled || !this.locked) return; let go = false; if (notch) go = t - this.swapAt > 60; else { if (t - this.wheelAt > 250) this.wheelSum = 0; this.wheelSum += e.deltaY; if (Math.abs(this.wheelSum) > 70 && t - this.swapAt > 300) go = true; } this.wheelAt = t; if (go) { this.edge.add('wheel'); this.swapAt = t; this.wheelSum = 0; }
  }
  // マウスかタッチパッドか、確かになったら知らせる（切り替えるかどうかは main.js が決める）
  #kind(k, n) { this.kinds = k === 'mouse' ? Math.max(0, this.kinds) + n : Math.min(0, this.kinds) - n; if (Math.abs(this.kinds) >= 2) { this.onWheelKind?.(this.kinds > 0 ? 'mouse' : 'pad'); this.kinds = 0; } }

  // 視点の移動量（ラジアン）。描画のたびに読む
  look(zoom, dt = 1 / 60) {
    this.t += dt;
    const s = this.settings, d = this.dev, z = zoom > 1.05 ? s.adsSens / zoom : 1, sens = d === 'touch' ? s.touchSens : d === 'pad' ? s.padSens : s.sens, up = s.invertY ? -1 : 1; let k = TURN[d] * sens * z * DEG;
    if (d === 'touch') k *= 1 + Math.min(1, Math.hypot(this.dx, this.dy) / Math.max(dt, 1e-3) / 1600); // 速くなぞると大きく向く
    const o = { yaw: -this.dx * k, pitch: -this.dy * k * up * (d === 'touch' ? 0.8 : 1) }; if (this.dx || this.dy || this.joy.x || this.joy.y || this.held.size) this.busyT = 0; else this.busyT += dt; this.dx = this.dy = 0;
    if (d === 'pad') { // 矢印キー: 押し始めはゆっくり（細かく合わせる）、押し続けると速い
      const h = this.held, kx = (h.has('lookRight') ? 1 : 0) - (h.has('lookLeft') ? 1 : 0), ky = (h.has('lookUp') ? 1 : 0) - (h.has('lookDown') ? 1 : 0); this.keyV = kx || ky ? Math.min(1, this.keyV + dt * 2.8) : 0; const v = (38 + 130 * this.keyV ** 2) * s.keySens * z * DEG * dt; o.yaw -= kx * v; o.pitch += ky * v * 0.6 * up;
    } return o;
  }
  // 規則側の1コマに渡す入力。edge は最初の1コマだけ
  intent(look, me) {
    const h = this.held, e = this.edge, i = idle(), s = this.settings, easy = this.dev !== 'mouse', j = this.joy, b = me.body, gun = me.guns[me.cur]; i.mx = (h.has('right') ? 1 : 0) - (h.has('left') ? 1 : 0) + j.x; i.mz = (h.has('fwd') ? 1 : 0) - (h.has('back') ? 1 : 0) + j.y;
    i.yaw = look.yaw; i.pitch = look.pitch; i.jump = e.has('jump'); i.fire = h.has('fire') || e.has('fire') || this.auto;
    i.slot = e.has('slot0') ? 0 : e.has('slot1') ? 1 : e.has('wheel') ? 1 - me.cur : -1; for (const k in HEAL) if (e.has(k)) i.heal = HEAL[k];
    const up = me.state === 'alive'; if (easy && (!up || i.slot >= 0 || i.heal || /heal|revive|finish/.test(me.act?.type ?? ''))) this.adsOn = false; if (easy && !up) this.crouchOn = false;
    if (easy || s.adsToggle) { if (e.has('ads') && (up || !easy)) this.adsOn = !this.adsOn; i.ads = !!this.adsOn; } else i.ads = h.has('ads');
    if (this.autoAds) i.ads = true;
    if (easy || s.crouchToggle) { if (e.has('crouch')) this.crouchOn = !this.crouchOn; if (i.jump) this.crouchOn = false; if (easy && this.slid && !b.sliding && i.mz > 0.3 && !e.has('crouch')) this.crouchOn = false; i.crouch = !!this.crouchOn; } else i.crouch = h.has('crouch'); this.slid = b.sliding; // 滑り終わっても前へ進んでいるなら立つ
    i.sprint = this.dev === 'touch' ? Math.hypot(j.x, j.y) > 0.8 || h.has('fwd') : this.dev === 'pad' || s.autoSprint ? !h.has('sprint') : h.has('sprint');
    // 走っている間は撃てない決まり。撃つ操作をしたら走るのをやめ、構え終わるまで（長くて0.3秒）押したことを覚えておく
    if (e.has('fire') && me.sprintLock > 0) this.fireT = this.t + 0.3; const late = this.t < this.fireT; if (i.fire || late) { this.calmT = this.t + 0.25; i.fire = !(me.sprintLock > 0); if (i.fire) this.fireT = -1; } if (this.t < this.calmT) i.sprint = false;
    i.reload = e.has('reload'); i.use = e.has('use'); i.useHeld = h.has('use') || (this.dev === 'touch' && me.act?.type === 'revive' && Math.hypot(j.x, j.y) < 0.4); i.melee = e.has('melee'); i.tactical = e.has('tactical'); i.ultimate = e.has('ultimate'); i.ping = e.has('ping'); // スマホは1回さわれば、動くまで起こし続ける
    if ((easy || this.autoOn) && gun) { if (i.fire && !WEAPONS[gun.id].auto && me.trigger && gun.mag > 0) i.fire = false; if (gun.mag <= 0 && !me.act && me.ammo[WEAPONS[gun.id].ammo] > 0) i.reload = true; } // 1発ずつの銃も押したままで撃てる。弾が切れたら自動で再装填
    e.clear(); return i;
  }
}
