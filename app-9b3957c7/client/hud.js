// 試合中の画面表示。値が変わったときだけ書き換える（毎コマ全部は書かない）
import { view } from './view.js'; import * as THREE from 'three';
import { ICONS } from './icons.js'; import { SHIELDS, MEDS, RULES, RING } from '../core/items.js'; import { WEAPONS, AMMO } from '../core/weapons.js'; import { HEROES } from '../core/heroes.js'; import { BOOST } from '../core/study.js'; import { SQUAD_COLORS } from '../core/match.js'; import { AREAS, HALF } from '../core/map-data.js'; import { clamp, wrap } from '../core/math.js';
const el = (cls, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
const set = (e, v) => { if (e._v !== v) { e._v = v; e.textContent = v; } }, html = (e, v) => { if (e._h !== v) { e._h = v; e.innerHTML = v; } }, css = (e, k, v) => { const p = (e._s ??= {}); if (p[k] !== v) { p[k] = v; e.style.setProperty(k, v); } }, cls = (e, k, on) => { const p = (e._c ??= {}); if (p[k] !== !!on) { p[k] = !!on; e.classList.toggle(k, !!on); } };
// 画面に出すキーの名前。スマホではキーを出さず、表示そのものがボタンになる
const HOLD = { mouse: '押し続ける', pad: '押し続ける', touch: 'さわる（動くまで続ける）' };
const KIND = { revive: '起こす', finish: 'とどめ', zip: 'ジップラインにつかまる' };
export const itemName = (it) => (it.kind === 'gun' ? WEAPONS[it.key].name : it.kind === 'ammo' ? AMMO[it.key].name : it.kind === 'med' ? MEDS[it.key].name : SHIELDS[it.tier].name);
export const itemColor = (it) => (it.kind === 'ammo' ? AMMO[it.key].color : it.kind === 'shield' ? SHIELDS[it.tier].color : it.kind === 'gun' ? AMMO[WEAPONS[it.key].ammo].color : it.key === 'cell' || it.key === 'battery' ? '#3fd0ff' : '#6dff5a');

export class Hud {
  constructor(root) {
    this.root = el('hud'); root.append(this.root); this.icons = {}; const R = this.root;
    R.innerHTML = `
      <div class="scope"><i></i></div>
      <div class="cross"><i></i><i></i><i></i><i></i><b></b></div><div class="hitmark"><i></i><i></i><i></i><i></i></div><div class="hurts"></div><div class="nums"></div><div class="marks"></div>
      <div class="map"><canvas width="264" height="264"></canvas><div class="ringinfo"><span class="ph"></span><b></b><em></em></div></div>
      <div class="compass"><div class="strip"></div><i></i></div>
      <div class="top"><span class="pts"><small>SCORE</small><b class="score">0</b></span><span class="left"></span><span class="kills"></span></div><div class="feed"></div>
      <div class="note"></div><div class="big"><b></b><span></span></div>
      <div class="prompt"><kbd>E</kbd><div><b></b><span></span></div></div>
      <div class="act"><div class="bar"><i></i></div><span></span></div>
      <div class="vitals"><div class="mates"></div><div class="me"><div class="chip"></div><div class="bars"><div class="name"><b></b><span></span></div><div class="shield"></div><div class="hp"><i></i><u></u></div></div></div></div>
      <div class="skills"><div class="skill t"><svg viewBox="0 0 64 64"><path class="bg" d="M32 3 61 32 32 61 3 32Z"/><path class="fg" pathLength="100" d="M32 3 61 32 32 61 3 32Z"/></svg><em></em><kbd>Q</kbd><s></s></div><div class="skill u"><svg viewBox="0 0 64 64"><path class="bg" d="M32 3 61 32 32 61 3 32Z"/><path class="fg" pathLength="100" d="M32 3 61 32 32 61 3 32Z"/></svg><em></em><kbd>Z</kbd><s></s></div></div>
      <div class="boost"><kbd>B</kbd><div><b></b><span></span><i></i></div></div><div class="again"><kbd>B</kbd><div><b>3問といて復活</b><span></span></div></div>
      <div class="meds"></div>
      <div class="gun"><div class="slots"><div class="slot"></div><div class="slot"></div></div><div class="ammo"><b></b><span></span></div></div>
      <div class="fps"></div><div class="spec"></div>`;
    const q = (s) => R.querySelector(s); Object.assign(this, { cross: q('.cross'), arms: [...R.querySelectorAll('.cross i')], hitmark: q('.hitmark'), hurts: q('.hurts'), nums: q('.nums'), marks: q('.marks'), scope: q('.scope'), mapC: q('.map canvas').getContext('2d'), ringPh: q('.ringinfo .ph'), ringT: q('.ringinfo b'), ringS: q('.ringinfo em'), strip: q('.strip'), left: q('.top .left'), kills: q('.top .kills'), feed: q('.feed'), note: q('.note'), big: q('.big'), prompt: q('.prompt'), promptB: q('.prompt b'), promptS: q('.prompt span'), act: q('.act'), actI: q('.act i'), actS: q('.act span'), mates: q('.mates'), chip: q('.chip'), meName: q('.me .name b'), meSub: q('.me .name span'), shield: q('.shield'), hp: q('.hp i'), hpGhost: q('.hp u'), hpBox: q('.hp'), t: q('.skill.t'), u: q('.skill.u'), meds: q('.meds'), slots: [...R.querySelectorAll('.slot')], mag: q('.ammo b'), res: q('.ammo span'), ammoBox: q('.ammo'), fps: q('.fps'), spec: q('.spec'), study: q('.boost'), studyB: q('.boost b'), studyS: q('.boost span'), studyI: q('.boost i'), again: q('.again'), againS: q('.again span') });
    this.hurtEls = Array.from({ length: 4 }, () => { const e = el('hurt'); this.hurts.append(e); return { e, t: 0, x: 0, z: 0 }; }); this.numEls = Array.from({ length: 14 }, () => { const e = el('num'); this.nums.append(e); return { e, t: 0 }; }); this.markEls = Array.from({ length: 14 }, () => { const e = el('mark', '<i></i><span></span>'); this.marks.append(e); return e; });
    html(this.meds, ['cell', 'battery', 'spray', 'kit'].map((k, i) => `<div class="med ${k}" title="${MEDS[k].name}">${ICONS[k]}<b>0</b><kbd>${i + 5}</kbd></div>`).join('')); this.medEls = ['cell', 'battery', 'spray', 'kit'].map((k) => [this.meds.querySelector('.' + k), this.meds.querySelector('.' + k + ' b')]);
    this.v = new THREE.Vector3(); this.mapT = 0; this.noteT = 0; this.bigT = 0; this.feedList = []; this.ghost = 1; let s = ''; for (let d = -360; d <= 720; d += 15) { const n = ((d % 360) + 360) % 360, name = { 0: '北', 45: '北東', 90: '東', 135: '南東', 180: '南', 225: '南西', 270: '西', 315: '北西' }[n]; s += `<span class="${name ? 'n' : ''}" style="left:${((d + 360) * 0.2).toFixed(1)}rem">${name ?? n}</span>`; } this.strip.innerHTML = s;
  }
  show(on) { cls(this.root, 'on', on); }
  device(d) { this.dev = d; }
  begin(match, me, mapImage) {
    this.m = match; this.me = me; this.mapImage = mapImage; const h = HEROES[me.hero]; html(this.chip, ICONS[me.hero]); css(this.root, '--hero', h.color); set(this.meName, h.name); html(this.t.querySelector('em'), ICONS[me.hero + '_t']); html(this.u.querySelector('em'), ICONS[me.hero + '_u']);
    this.mateEls = match.squads[me.squad].members.filter((x) => x !== me).map((a) => { const e = el('mate', `<div class="chip" style="--hero:${HEROES[a.hero].color}">${ICONS[a.hero]}</div><div class="bars"><div class="name"><b>${a.name}</b><span></span></div><div class="shield"></div><div class="hp"><i></i></div></div>`); return { a, e, sub: e.querySelector('.name span'), shield: e.querySelector('.shield'), hp: e.querySelector('.hp i') }; }); this.mates.replaceChildren(...this.mateEls.map((m) => m.e));
    this.feed.replaceChildren(); this.feedList.length = 0; for (const n of this.numEls) { n.t = 0; css(n.e, 'opacity', 0); } for (const n of this.hurtEls) { n.t = 0; css(n.e, 'opacity', 0); } this.noteT = this.bigT = 0; cls(this.note, 'on', false); cls(this.big, 'on', false); this.ghost = 1;
  }
  // ---- 出来事
  hit(e) { // 自分が当てた
    const c = this.hitmark; c.classList.remove('go', 'head', 'broke'); void c.offsetWidth; c.classList.add('go'); if (e.head) c.classList.add('head'); if (e.broke) c.classList.add('broke');
    let n = this.numEls.find((x) => x.t > 0 && x.v === e.v && x.age < 0.45 && !e.broke !== !!x.broke); if (!n) { n = this.numEls.reduce((p, q) => (q.t < p.t ? q : p)); n.sum = 0; n.v = e.v; n.ox = (Math.random() - 0.5) * 3; n.age = 0; n.broke = false; } n.sum += e.dmg; n.t = 0.95; n.age = 0; n.x = e.x; n.y = e.v.body.y + e.v.body.height + 0.15; n.z = e.z; set(n.e, String(n.sum)); css(n.e, 'font-size', `${(1.6 + Math.min(1.9, n.sum / 75) + (e.head ? 0.35 : 0)).toFixed(2)}em`); css(n.e, 'color', e.shield ? SHIELDS[Math.max(1, e.v.tier)].color : e.v.state === 'down' ? '#c9b8ff' : e.head ? '#ffe03a' : '#ffffff'); cls(n.e, 'head', e.head);
  }
  kill(kind, name) { this.say(kind === 'down' ? `${name} を気絶させた` : `${name} を脱落させた`, kind === 'down' ? 'down' : 'kill'); }
  hurt(x, z, amount) { const h = this.hurtEls.find((q) => q.t > 0 && Math.hypot(q.x - x, q.z - z) < 4) ?? this.hurtEls.reduce((p, q) => (q.t < p.t ? q : p)); h.t = 1.5; h.x = x; h.z = z; css(h.e, '--w', `${clamp(0.6 + amount / 60, 0.7, 1.6)}`); }
  say(text, kind = '', time = 2.4) { this.note.className = 'note ' + kind; this.note._c = {}; html(this.note, text); this.noteT = time; cls(this.note, 'on', true); }
  banner(title, sub = '') { set(this.big.firstChild, title); set(this.big.lastChild, sub); this.bigT = 3.4; cls(this.big, 'on', true); }
  feedKill(a, v, how, me) { const c = (x) => `<b style="color:${SQUAD_COLORS[x.squad % 6]}">${x.name}</b>`; const e = el('row' + (a === me || v === me ? ' mine' : ''), `${a ? c(a) : '<b>リングの外</b>'}<span>${how}</span>${c(v)}`); this.feed.prepend(e); this.feedList.unshift({ e, t: 6 }); while (this.feedList.length > 5) this.feedList.pop().e.remove(); }

  // ---- 毎コマ
  update(dt, g) {
    const { m, me } = this, cam = g.camera, now = m.time, W = view.w, H = view.h, see = g.viewed ?? me, w = m.wdef(me), gun = m.gun(me), alive = me.state === 'alive';
    cls(this.root, 'over', m.over);
    // 照準: 今の散らばりがそのまま開き具合になる
    const show = me.state === 'alive' && !g.third && me.ads < 0.55 && !(me.act && /revive|finish/.test(me.act.type)); cls(this.cross, 'on', show); cls(this.cross, 'foe', g.aim.out.on); if (show && w) { const sp = Math.hypot(me.body.vx, me.body.vz), deg = (w.hip * (me.body.crouching || me.body.sliding ? 0.75 : 1) + w.move * Math.min(1, sp / 6) + (me.body.grounded ? 0 : w.move * 1.1 + 0.4) + (gun?.bloom ?? 0)) * (1 - me.ads) + 0.2, px = (Math.tan(deg * Math.PI / 180) / Math.tan(cam.fov * Math.PI / 360)) * H * 0.5; this.gap = (this.gap ?? px) + (px - (this.gap ?? px)) * (1 - Math.exp(-22 * dt)); css(this.cross, '--gap', `${this.gap.toFixed(1)}px`); cls(this.cross, 'round', w.pellets > 1); }
    const scoped = !!(w?.scope && me.ads > 0.86 && alive && !g.third); cls(this.scope, 'on', scoped); g.scoped = scoped;
    for (const h of this.hurtEls) if (h.t > 0) { h.t -= dt; const a = wrap(Math.atan2(-(h.x - cam.position.x), -(h.z - cam.position.z)) - g.yaw); css(h.e, 'transform', `rotate(${(-a * 57.296).toFixed(1)}deg)`); css(h.e, 'opacity', clamp(h.t, 0, 1).toFixed(2)); }
    for (const n of this.numEls) if (n.t > 0) { n.t -= dt; n.age += dt; const p = this.#project(n.x, n.y + (0.95 - n.t) * 0.25, n.z, cam, W, H); css(n.e, 'opacity', p.behind ? 0 : clamp(n.t * 3, 0, 1).toFixed(2)); css(n.e, 'transform', `translate(${(p.x + 26 + n.ox * 6).toFixed(0)}px,${(p.y - 8).toFixed(0)}px) scale(${(1 + Math.max(0, 0.14 - n.age) * 5).toFixed(2)})`); }
    this.#pings(cam, W, H, now);
    // 自分
    this.#bars(this.shield, me); css(this.hp, 'transform', `scaleX(${clamp((me.state === 'down' ? me.down : me.hp) / 100, 0, 1).toFixed(3)})`); this.ghost = Math.max(me.hp / 100, this.ghost - dt * 0.5); css(this.hpGhost, 'transform', `scaleX(${this.ghost.toFixed(3)})`); cls(this.hpBox, 'low', me.hp < 35 && alive); cls(this.hpBox, 'down', me.state === 'down'); set(this.meSub, me.state === 'dead' ? '脱落' : me.state === 'down' ? '気絶中' : `${Math.ceil(me.hp)}${me.tier ? ' + ' + Math.round(me.shield) : ''}`);
    for (const q of this.mateEls) { const a = q.a; this.#bars(q.shield, a); css(q.hp, 'transform', `scaleX(${clamp((a.state === 'down' ? a.down : a.hp) / 100, 0, 1).toFixed(3)})`); cls(q.e, 'down', a.state === 'down'); cls(q.e, 'dead', a.state === 'dead'); set(q.sub, a.state === 'dead' ? '脱落' : a.state === 'down' ? '気絶' : a.act?.type === 'heal' ? '回復中' : a.act?.type === 'revive' ? '救助中' : ''); }
    // 武器と弾
    me.guns.forEach((x, i) => { const e = this.slots[i], on = i === me.cur && !!x; cls(e, 'cur', on); html(e, x ? `<kbd>${i + 1}</kbd>${this.icons[x.id] ? `<img src="${this.icons[x.id]}" alt="">` : ''}<span>${WEAPONS[x.id].name}</span>` : `<kbd>${i + 1}</kbd><span class="none">なし</span>`); css(e, '--ammo', x ? AMMO[WEAPONS[x.id].ammo].color : '#6d7480'); });
    set(this.mag, gun ? String(gun.mag) : '–'); set(this.res, w ? String(me.ammo[w.ammo]) : ''); cls(this.ammoBox, 'low', !!gun && gun.mag <= w.mag * 0.25); if (w) css(this.ammoBox, '--ammo', AMMO[w.ammo].color);
    for (let i = 0; i < 4; i++) { const k = ['cell', 'battery', 'spray', 'kit'][i], [e, b] = this.medEls[i]; set(b, String(me.meds[k])); cls(e, 'none', !me.meds[k]); cls(e, 'use', me.act?.type === 'heal' && me.act.key === k); }
    const h = HEROES[me.hero], max = h.tactical.charges ?? 1, tp = me.tacCharge >= max ? 1 : me.tacT / h.tactical.cool; css(this.t.querySelector('.fg'), 'stroke-dashoffset', (100 - tp * 100).toFixed(0)); cls(this.t, 'ready', me.tacCharge > 0); set(this.t.lastChild, max > 1 ? String(me.tacCharge) : me.tacCharge ? '' : String(Math.ceil(h.tactical.cool - me.tacT))); css(this.u.querySelector('.fg'), 'stroke-dashoffset', (100 - me.ult * 100).toFixed(0)); cls(this.u, 'ready', me.ult >= 1); set(this.u.lastChild, me.ult >= 1 ? '' : `${Math.floor(me.ult * 100)}`);
    // 算数: ブーストの残り時間と、倒れたときの案内
    const kind = g.quizKind(); cls(this.study, 'on', kind === 'boost'); cls(this.study, 'hot', me.boost > 0); if (kind === 'boost') { set(this.studyB, me.boost ? `ブースト Lv${me.boost}` : '算数ブースト'); set(this.studyS, me.boost ? `${Math.ceil(me.boostT)}秒` : '1問でパワーアップ'); css(this.studyI, 'transform', `scaleX(${(me.boostT / BOOST.time).toFixed(3)})`); } cls(this.again, 'on', kind === 'revive'); if (kind === 'revive') set(this.againS, me.state === 'down' ? '仲間を待ってもよい' : '');
    // 案内と行動
    const p = alive && !g.third ? g.promptNow : null; cls(this.prompt, 'on', !!p); if (p) { set(this.promptB, p.type === 'item' ? itemName(p.target) + (p.target.n > 1 ? ` ×${p.target.n}` : '') : p.type === 'zip' ? KIND.zip : `${p.target.name} ${p.type === 'revive' ? 'を起こす' : 'にとどめ'}`); set(this.promptS, this.#detail(p)); css(this.prompt, '--c', p.type === 'item' ? itemColor(p.target) : p.type === 'finish' ? '#ff2e5e' : '#eef4ff'); }
    const s = me.act ?? (me.heldBy != null && m.actors[me.heldBy]?.act?.type === 'revive' ? { ...m.actors[me.heldBy].act, type: 'held' } : null), bar = s && s.type !== 'finish' && !(s.type === 'reload' && w?.single && false); cls(this.act, 'on', !!bar); if (bar) { css(this.actI, 'transform', `scaleX(${clamp(s.t / s.time, 0, 1).toFixed(3)})`); set(this.actS, s.type === 'reload' ? '再装填' : s.type === 'heal' ? MEDS[s.key].name : s.type === 'held' ? '起こしてもらっている' : `${s.target.name} を起こしている`); }
    // 上
    const teams = m.squads.filter((q) => !q.out).length; html(this.left, `${ICONS.squad}<b>${teams}</b>部隊`); html(this.kills, `${ICONS.kill}<b>${me.stats.kills}</b>`);
    css(this.strip, 'transform', `translateX(${(-(((-g.yaw * 57.296 + 720) % 360) + 360) * 0.2).toFixed(2)}rem)`);
    for (let i = this.feedList.length - 1; i >= 0; i--) { const f = this.feedList[i]; f.t -= dt; if (f.t < 0) { f.e.remove(); this.feedList.splice(i, 1); } else if (f.t < 0.6) f.e.style.opacity = f.t / 0.6; }
    if (this.noteT > 0 && (this.noteT -= dt) <= 0) cls(this.note, 'on', false); if (this.bigT > 0 && (this.bigT -= dt) <= 0) cls(this.big, 'on', false);
    const r = m.ring, out = m.outside(see.body.x, see.body.z); set(this.ringPh, r.state === 'done' ? '最終' : `${r.phase + 1} / ${RING.length}`); set(this.ringT, r.state === 'done' ? '0:00' : `${Math.floor(Math.max(0, r.left) / 60)}:${String(Math.floor(Math.max(0, r.left) % 60)).padStart(2, '0')}`); set(this.ringS, out ? 'リングの外 ― 傷を受けている' : r.state === 'shrink' ? 'リングが縮んでいる' : 'リング縮小まで'); cls(this.ringS, 'warn', out || r.state === 'shrink');
    this.mapT -= dt; if (this.mapT <= 0) { this.mapT = 0.04; this.#map(g, now, see); }
    html(this.spec, me.state === 'dead' && see !== me ? `<b>${see.name}</b> の視点` : '');
  }
  #detail(p) { const t = p.target; if (p.type !== 'item') return p.type === 'revive' ? HOLD[this.dev] : p.type === 'finish' ? 'シールドが満タンになる' : this.dev === 'touch' ? 'さわる' : 'E'; if (t.kind === 'gun') return `${WEAPONS[t.key].kind} ／ ${AMMO[WEAPONS[t.key].ammo].name}`; if (t.kind === 'shield') return `${t.charge} / ${SHIELDS[t.tier].max}${this.me.tier >= t.tier ? '（今と同じか下）' : ''}`; if (t.kind === 'med') { const q = MEDS[t.key]; return `${q.shield ? `シールド ${q.shield > 200 ? '全' : q.shield}回復` : `体力 ${q.hp > 200 ? '全' : q.hp}回復`} ／ ${q.time}秒`; } return `持っている数 ${this.me.ammo[t.key]}`; }
  #bars(box, a) { const n = Math.round(SHIELDS[a.tier].max / 25), key = n; if (box._n !== key) { box._n = key; box.replaceChildren(...Array.from({ length: n }, () => el('seg', '<i></i>'))); box._i = [...box.querySelectorAll('i')]; } css(box, '--sh', SHIELDS[a.tier].color); for (let i = 0; i < n; i++) css(box._i[i], 'transform', `scaleX(${clamp((a.shield - i * 25) / 25, 0, 1).toFixed(2)})`); }
  #project(x, y, z, cam, W, H) { const v = this.v.set(x, y, z).project(cam); return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, behind: v.z > 1, nx: v.x, ny: v.y }; }
  #pings(cam, W, H, now) {
    let n = 0; const { m, me } = this, put = (x, y, z, icon, text, color, k = '') => { if (n >= this.markEls.length) return; const e = this.markEls[n++], p = this.#project(x, y, z, cam, W, H); let { x: sx, y: sy } = p; if (p.behind) { sx = W - sx; sy = H * 0.86; } sx = clamp(sx, 60, W - 60); sy = clamp(sy, 70, H - (sx > W * 0.8 ? H * 0.24 : sx < W * 0.34 ? H * 0.27 : 90)); html(e.firstChild, ICONS[icon]); set(e.lastChild, text); css(e, 'transform', `translate(${sx.toFixed(0)}px,${sy.toFixed(0)}px)`); css(e, 'color', color); if (e._k !== k) { e._k = k; e.className = 'mark on ' + k; e._c = { on: true }; } cls(e, 'on', true); };
    for (const p of m.pings) if (p.squad === me.squad) { const d = Math.hypot(p.x - cam.position.x, p.y - cam.position.y, p.z - cam.position.z); put(p.x, p.y + 0.5, p.z, p.kind === 'enemy' ? 'enemy' : p.kind === 'item' ? 'hand' : 'ping', p.kind === 'item' && p.it ? itemName(p.it) : `${d.toFixed(0)} m`, p.kind === 'enemy' ? '#ff2e5e' : p.kind === 'item' ? itemColor(p.it) : HEROES[p.a.hero].color, p.kind); }
    for (const a of m.squads[me.squad].members) if (a !== me && a.state !== 'dead') { const d = Math.hypot(a.body.x - cam.position.x, a.body.z - cam.position.z); if (a.state === 'down') put(a.body.x, a.body.y + 1.1, a.body.z, 'down', `${a.name} ${d.toFixed(0)} m`, '#ffe03a', 'downed'); else put(a.body.x, a.body.y + a.body.height + 0.35, a.body.z, a.hero, d > 14 ? `${d.toFixed(0)} m` : a.name, HEROES[a.hero].color, 'mate'); }
    for (; n < this.markEls.length; n++) cls(this.markEls[n], 'on', false);
  }
  // 小さな地図。向いている方向が上
  #map(g, now, see) {
    const c = this.mapC, S = 264, m = this.m, me = this.me, z = 2.15, b = see.body; c.save(); c.clearRect(0, 0, S, S); c.beginPath(); c.moveTo(S / 2, 2); c.lineTo(S - 2, S / 2); c.lineTo(S / 2, S - 2); c.lineTo(2, S / 2); c.closePath(); c.clip(); c.fillStyle = '#0b0a26'; c.fillRect(0, 0, S, S); c.translate(S / 2, S / 2); c.rotate(g.yaw); c.scale(z, z); c.translate(-b.x, -b.z); if (this.mapImage) c.drawImage(this.mapImage, -76, -76, 152, 152);
    const r = m.ring; c.fillStyle = 'rgba(255,30,110,.3)'; c.beginPath(); c.rect(-400, -400, 800, 800); c.arc(r.x, r.z, Math.max(0.01, r.r), 0, 6.2832, true); c.fill(); c.lineWidth = 1.1; c.strokeStyle = '#ff2e88'; c.beginPath(); c.arc(r.x, r.z, Math.max(0.01, r.r), 0, 6.2832); c.stroke(); if (r.state !== 'done') { c.setLineDash([2.4, 1.8]); c.strokeStyle = '#fff'; c.beginPath(); c.arc(r.nx, r.nz, Math.max(0.5, r.nr), 0, 6.2832); c.stroke(); c.setLineDash([]); }
    for (const a of m.actors) { const mate = a.squad === me.squad; if (a.state === 'dead') continue; const known = a.reveal[me.squad] > now || a.trace[me.squad] > now; if (!mate && !known) continue; c.save(); c.translate(a.body.x, a.body.z); c.rotate(-a.body.yaw); c.scale(1 / z, 1 / z); c.fillStyle = mate ? HEROES[a.hero].color : '#ff2e5e'; c.strokeStyle = '#05030f'; c.lineWidth = 2; c.beginPath(); if (a.state === 'down') { c.arc(0, 0, 5, 0, 6.3); } else { c.moveTo(0, -11); c.lineTo(7, 6); c.lineTo(0, 2.5); c.lineTo(-7, 6); } c.closePath(); c.fill(); c.stroke(); c.restore(); }
    for (const p of m.pings) if (p.squad === me.squad) { c.fillStyle = p.kind === 'enemy' ? '#ff2e5e' : '#fff'; c.beginPath(); c.arc(p.x, p.z, 1.8, 0, 6.3); c.fill(); }
    c.restore(); c.strokeStyle = 'rgba(25,230,255,.9)'; c.lineWidth = 2; c.beginPath(); c.moveTo(S / 2, 2); c.lineTo(S - 2, S / 2); c.lineTo(S / 2, S - 2); c.lineTo(2, S / 2); c.closePath(); c.stroke();
  }
}

// 上から見た地図の絵を、当たり判定の箱から一度だけ描く
export function drawMap(map, size = 912) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const c = cv.getContext('2d'), k = size / 152; c.translate(size / 2, size / 2); c.scale(k, k); const G = { yard: '#15264a', town: '#2c1a4e', ridge: '#143a42' };
  const list = map.world.list.filter((q) => q && q.mat !== 'none').sort((p, q) => Math.max(p.y1, p.y2 ?? 0) - Math.max(q.y1, q.y2 ?? 0)), roof = (q) => ({ roofing: '#8a5cff', tile: '#ff4fa0', metal_g: '#3aa7c9', grate: '#5b86b8', planks: '#6a5cb0', stone: '#5a6bb0', concrete: '#4f78b8', plaster_w: '#c08bff', plaster_o: '#ff7ac0', plaster_r: '#59d0e8', metal_r: '#e0305f', metal_b: '#2f8fe0', metal_y: '#ffc53a', metal_o: '#b04bff', rock: '#4a4a78', wood: '#6d5ccf', paint_w: '#dfe8ff', solar: '#2b57b0', asphalt: '#34406e', bark: '#ff3d9a' })[q.mat] ?? '#6a78b8';
  c.fillStyle = '#07061a'; c.fillRect(-76, -76, 152, 152);
  for (const q of list) { const ground = /^ground/.test(q.mat); if (!ground && Math.max(q.y1, q.y2 ?? 0) < 0.3) continue; c.save(); c.translate(q.x, q.z); if (q.round) { c.beginPath(); c.arc(0, 0, q.mat === 'bark' ? 1.4 : q.r, 0, 6.3); c.fillStyle = roof(q); c.fill(); } else { c.rotate(-Math.atan2(q.sin, q.cos)); c.fillStyle = ground ? G[q.area] : roof(q); c.fillRect(-q.hx, -q.hz, q.hx * 2, q.hz * 2); if (!ground) { c.strokeStyle = 'rgba(190,240,255,.5)'; c.lineWidth = 0.22; c.strokeRect(-q.hx, -q.hz, q.hx * 2, q.hz * 2); } } c.restore(); }
  c.fillStyle = 'rgba(255,255,255,.92)'; c.font = '700 5px "Yu Gothic UI",sans-serif'; c.textAlign = 'center'; cv.plain = true; void AREAS; void HALF; return cv;
}
