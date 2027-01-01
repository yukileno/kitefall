// スマホ・タブレットの指の処理。左側をなぞると移動、右側をなぞると視点、ボタンは data-b の名前を Input に渡す。
// 体力・武器・技などの表示（hud.js）も、data-b を付けてそのままボタンにする。
import { ICONS } from './icons.js'; import { MEDS } from '../core/items.js'; import { view, pointAt } from './view.js';
const svg = (d) => `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${d}</svg>`;
const ART = {
  fire: svg('<path d="M14 42V21c0-8 4-13 10-17 6 4 10 9 10 17v21ZM14 32h20"/>'), ads: svg('<circle cx="24" cy="24" r="15"/><path d="M24 3v13M24 32v13M3 24h13M32 24h13"/>'), jump: svg('<path d="M12 24 24 11l12 13M12 38l12-13 12 13"/>'), crouch: svg('<path d="M12 10l12 13 12-13M12 25l12 13 12-13"/>'),
  reload: svg('<path d="M39 24a15 15 0 1 1-5-11M35 5v9h-9"/>'), melee: svg('<path d="M11 21v-5a4 4 0 0 1 8 0v-2a4 4 0 0 1 8 0v2a4 4 0 0 1 8 0v4a3.500 3.500 0 0 1 3 4v5c0 8-5 12-13 12s-14-5-14-13Z"/>'), ping: ICONS.ping, auto: '<span>自動</span>', pause: svg('<path d="M17 11v26M31 11v26" stroke-width="5"/>'), heal: ICONS.kit,
};
const NAMES = { fire: '撃つ', ads: 'のぞく', jump: '跳ぶ', crouch: 'しゃがむ・滑る', reload: '再装填', melee: '殴る', ping: 'ピン', pause: '一時停止', auto: '自動で撃つ', heal: '回復' };
const DRAG = new Set(['fire', 'ads', 'jump', 'crouch']), APP = new Set(['pause', 'study', 'auto']); // 押したままなぞると視点も動くボタン ／ 押すと試合の外へ知らせるボタン

export class Touch {
  constructor(hud, input, act) {
    this.hud = hud; this.input = input; this.act = act; this.points = new Map(); const root = (this.root = hud.root), el = (this.el = document.createElement('div')); el.className = 'touch'; el.innerHTML = `<div class="stick"><i></i></div>${Object.keys(NAMES).map((k) => `<div class="tb b-${k}" data-b="${k}" role="button" aria-label="${NAMES[k]}">${ART[k]}${k === 'heal' ? '<b></b>' : ''}</div>`).join('')}`; root.append(el);
    this.stick = el.querySelector('.stick'); this.knob = el.querySelector('.stick i'); this.b = Object.fromEntries(Object.keys(NAMES).map((k) => [k, el.querySelector('.b-' + k)])); this.healIcon = ''; this.healN = -1;
    hud.slots.forEach((e, i) => (e.dataset.b = 'slot' + i)); hud.t.dataset.b = 'tactical'; hud.u.dataset.b = 'ultimate'; hud.prompt.dataset.b = 'use'; hud.study.dataset.b = hud.again.dataset.b = 'study'; input.onClear = () => this.#reset();
    const on = (t, f) => root.addEventListener(t, (e) => { if (input.dev !== 'touch' || !input.enabled) return; e.preventDefault(); f?.(e); }, { passive: false });
    on('pointerdown', (e) => this.#down(e)); on('pointermove', (e) => this.#move(e)); on('pointerup', (e) => this.#up(e)); on('pointercancel', (e) => this.#up(e)); on('touchstart'); on('touchmove'); on('touchend'); // touchstart を止めないと、指を離したあとに「クリック」が届き、開いた問題の答えを押してしまう
    for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, (e) => { if (input.dev === 'touch') e.preventDefault(); }, { passive: false }); // iPhone の拡大を止める
  }
  #down(e) {
    const hit = e.target.closest?.('[data-b]'), k = hit?.dataset.b, p = { ...pointAt(e), k: '', look: false, hit }; if (APP.has(k)) { this.act(k); return; }
    if (k) { p.k = k; p.look = DRAG.has(k); hit.classList.add('hit'); this.input.press(k); } else if (p.x < view.w * 0.42 && !this.holder) { this.holder = e.pointerId; p.stick = true; this.#place(p); } else p.look = true; this.points.set(e.pointerId, p); this.root.setPointerCapture?.(e.pointerId);
  }
  // 棒の中心は、さわった所に出す。端に近いときは画面の中へ寄せる
  #place(p) { const r = (this.r = this.stick.offsetWidth * 0.5), m = r * 0.9; this.cx = Math.max(m, Math.min(view.w * 0.42, p.x)); this.cy = Math.max(m, Math.min(view.h - m, p.y)); this.stick.classList.add('on'); this.#show(p); }
  #show(p) {
    let dx = p.x - this.cx, dy = p.y - this.cy; const d = Math.hypot(dx, dy), far = this.r * 1.35; if (d > far) { this.cx += dx * (1 - far / d); this.cy += dy * (1 - far / d); dx = p.x - this.cx; dy = p.y - this.cy; } // 指が離れたら、棒のほうがついて行く
    const l = Math.hypot(dx, dy), v = l < this.r * 0.14 ? 0 : Math.min(1, l / (this.r * 0.8)), k = l > 1e-3 ? v / l : 0; this.input.joy.x = dx * k; this.input.joy.y = -dy * k; const s = Math.min(1, this.r / Math.max(l, 1)); this.stick.style.left = `${this.cx}px`; this.stick.style.top = `${this.cy}px`; this.knob.style.transform = `translate(${(dx * s).toFixed(0)}px,${(dy * s).toFixed(0)}px)`; this.stick.classList.toggle('run', v > 0.8);
  }
  #move(e) { const p = this.points.get(e.pointerId); if (!p) return; const { x, y } = pointAt(e), dx = x - p.x, dy = y - p.y; p.x = x; p.y = y; if (p.stick) this.#show(p); else if (p.look) { this.input.dx += dx; this.input.dy += dy; } }
  #up(e) { const p = this.points.get(e.pointerId); if (!p) return; this.points.delete(e.pointerId); if (p.k) { p.hit.classList.remove('hit'); if (![...this.points.values()].some((q) => q.k === p.k)) this.input.release(p.k); } if (p.stick) this.#home(); }
  #home() { this.holder = null; this.input.joy.x = this.input.joy.y = 0; this.stick.classList.remove('on', 'run'); this.stick.style.left = this.stick.style.top = ''; this.knob.style.transform = ''; }
  #reset() { for (const p of this.points.values()) p.hit?.classList.remove('hit'); this.points.clear(); this.#home(); }

  // 押せる・効いているを見た目に出す
  update(m, me) {
    const up = me.state === 'alive', cls = (e, k, on) => { if (e['_' + k] !== on) { e['_' + k] = on; e.classList.toggle(k, on); } }, can = { fire: up, ads: up, jump: up, crouch: up, reload: up, melee: up, ping: up, heal: up }; for (const k in can) cls(this.b[k], 'off', !can[k]); cls(this.b.ads, 'lit', !!this.input.adsOn || this.input.autoAds); cls(this.b.auto, 'lit', this.input.autoOn); cls(this.b.crouch, 'lit', !!this.input.crouchOn);
    const g = m.gun(me), w = m.wdef(me); cls(this.b.reload, 'want', !!g && g.mag <= w.mag * 0.3 && me.ammo[w.ammo] > 0); const key = up ? m.bestMed(me) : null, icon = key ?? 'kit', n = key ? me.meds[key] : Object.keys(MEDS).reduce((s, k) => s + me.meds[k], 0); cls(this.b.heal, 'want', !!key); if (icon !== this.healIcon) { this.healIcon = icon; this.b.heal.firstElementChild.outerHTML = ICONS[icon]; } if (n !== this.healN) { this.healN = n; this.b.heal.lastElementChild.textContent = n; }
  }
}
