// 起動と画面の行き来。?dev=touch|pad|mouse で操作の種類を決められる。?auto で自動プレイ、?seed= ?hero= ?level= ?quality= も使える。算数は ?grade=3&unit=9,16 で学年と単元を決める、?study=0 で問題なし
import * as THREE from 'three';
import { createMap } from '../core/map-data.js'; import { Nav } from '../core/nav.js';
import { Stage } from './stage.js'; import { Input } from './input.js'; import { loadSettings, saveSettings, loadBest, saveBest } from './settings.js'; import { Hud, drawMap } from './hud.js'; import { Screens } from './screens.js'; import { Game } from './game.js'; import { rank, level } from '../core/score.js';
import { pixelRatioFor, AdaptiveResolution } from '../kit/adaptive-resolution.js'; import { Assets } from './assets.js'; import { GameAudio } from './audio.js'; import { Quiz } from '../study/quiz.js'; import { Touch } from './touch.js';
import { unitName } from '../study/questions.js'; import { view, measure } from './view.js';
const q = new URLSearchParams(location.search), $ = (s) => document.querySelector(s), canvas = $('#view');
const COARSE = matchMedia('(pointer: coarse)').matches, FINE = matchMedia('(any-pointer: fine)').matches, CROS = /CrOS/.test(navigator.userAgent), KEYBOARD = CROS ? 'pad' : 'mouse', TALL = matchMedia('(orientation: portrait)'); // 指がおもな機器か、クロームブックか
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

class App {
  constructor() {
    this.settings = loadSettings(); if (q.has('quality')) this.settings.quality = q.get('quality'); this.settings.save = () => saveSettings(this.settings); this.seen = COARSE ? 'touch' : KEYBOARD; this.state = 'load'; this.paused = false; this.game = null; this.lost = 0;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1; this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(60, 1, 0.05, 900); this.stage = new Stage(r); this.adaptive = new AdaptiveResolution({ min: 0.5, onChange: (s) => (this.stage.scale = s) });
    this.study = q.get('study') !== '0'; const grade = Number(q.get('grade') ?? (q.has('unit') ? 5 : 0)), SOUND = { open: ['tick', 1], right: ['evolve', 2.2], wrong: ['dry', 1.6] };
    this.input = new Input(canvas, this.settings); this.hud = new Hud($('#ui')); this.quiz = new Quiz($('#ui'), { url: grade >= 1 && grade <= 6 ? { grade, units: (q.get('unit') ?? '').split(',').map(Number).filter((u) => unitName(grade, u)) } : {}, sound: (n) => this.audio?.play(SOUND[n][0], { gain: SOUND[n][1] * (this.state === 'match' ? 1 : 0.35) }) }); this.screens = new Screens($('#ui'), this); $('#ui').append(this.quiz.el); this.touch = new Touch(this.hud, this.input, (k) => (k === 'pause' ? this.pause() : k === 'auto' ? this.toggleAuto() : this.ask())); this.#device(); this.fps = []; addEventListener('resize', () => this.fit()); for (const t of ['pointerup', 'touchend', 'click']) addEventListener(t, () => this.#wide(), true); this.audio = new GameAudio(this.settings); const wake = () => this.audio.start(); for (const t of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(t, wake); document.addEventListener('visibilitychange', () => { if (this.audio.ctx) document.hidden ? this.audio.ctx.suspend() : this.audio.ctx.resume(); if (document.hidden) this.#away(); });
    this.input.onLock = (on) => { if (!on && !this.grabbing && this.state === 'match' && !this.game?.done && !this.game?.auto) this.pause(); if (on && this.paused) this.resume(true); };
    this.input.onKey = (code, down) => { if (!down) return false; if (code === 'Escape' && this.screens.over && this.screens.over !== 'pause') { this.screens.open(''); return true; } if (code === 'KeyP' && this.state === 'match' && !this.paused) { this.input.unlock(); this.pause(); return true; } if (code === 'KeyB' && this.state === 'match' && !this.paused) { this.ask(); return true; } if (code === 'KeyT' && this.state === 'match' && !this.paused) { this.toggleAuto(); return true; } return this.state !== 'match'; };
    // 自動のとき: 画面のボタンを指で押したらスマホの操作、マウスで押したらキーボードの操作にする。試合中は、キーが押されたときだけ戻す
    addEventListener('pointerdown', (e) => (this.ptr = e.pointerType), true); addEventListener('click', () => setTimeout(() => { if (this.state === 'match' || this.settings.dev !== 'auto') return; if (this.ptr === 'touch') this.see('touch'); else if (this.ptr === 'mouse' && FINE && this.seen === 'touch') this.see(KEYBOARD); }));
    this.input.onKeyboard = () => { if (this.settings.dev === 'auto') { this.see(KEYBOARD); this.hud.say('画面をクリックすると、視点も動かせます'); } }; this.input.onWheelKind = (k) => { if (CROS && this.settings.dev === 'auto' && this.seen !== 'touch') this.see(k); }; // クロームブックにマウスをつないだとき
    TALL.addEventListener('change', () => { this.fit(); setTimeout(() => this.fit(), 400); }); /* iPhone は、向きが変わった直後だと前の大きさを答えることがある */ document.addEventListener('fullscreenchange', () => { const on = !!document.fullscreenElement; if (!on && this.full && this.input.dev === 'touch') this.#away(); this.full = on; this.#tips(); });
    this.input.onCtrl = () => { if (this.state !== 'match' || this.paused || this.time0 > performance.now()) return; this.time0 = performance.now() + 5000; this.hud.say('しゃがむのは C。Ctrl は全画面のときだけ使えます'); };
    addEventListener('beforeunload', (e) => { if (this.state === 'match' && this.game && !this.game.auto && !this.game.range && !this.game.done) e.preventDefault(); }); canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.screens.failed('描画が止まりました。ページを開き直してください。'); }); this.applySettings();
  }
  async boot() {
    try { this.lv = level(loadBest().xp ?? 0); this.screens.loading(0); this.map = createMap(); await wait(); this.mapImage = drawMap(this.map); this.assets = new Assets(this); await this.assets.load((p, t) => this.screens.loading(p, t)); this.nav = new Nav(this.map); this.arms = this.assets.makeArms(); this.fit(); await this.assets.warm(); this.screens.loading(0.98); await wait(); this.#prime(); }
    catch (e) { console.error(e); this.screens.failed(`読み込めませんでした。${e.message ?? ''}`); return; }
    this.adaptive.pause(); if (q.has('auto') || q.has('range')) this.start({ range: q.has('range') }); else this.go('title'); this.assets.ready = true; this.assets.background();
  }
  // 試合で使う描き方（シェーダー）を読み込みのうちに全部作り、手放さずに持っておく。はじめての技や攻撃で画面が止まらない
  #prime() {
    const g = (this.keep = new Game(this, { hero: 'hibari', difficulty: 1, auto: true, range: false, seed: 1 })), r = this.renderer, c = this.camera, on = this.stage.handsOn; g.frame(1 / 60); c.updateMatrixWorld();
    const f = new THREE.Vector3(0, 0, -6).applyQuaternion(c.quaternion).add(c.position), at = { x: f.x, y: f.y - 0.8, z: f.z }; ['kite', 'wall', 'updraft'].forEach((type, i) => g.m.gear.push({ id: -1 - i, type, a: g.me, squad: 0, x: at.x + i * 1.4 - 1.4, y: at.y, z: at.z, yaw: 0, t: 1, life: 9, hp: 100, max: 350, r: 1.3 }));
    g.m.actors.slice(3, 7).forEach((a, i) => { Object.assign(a.body, { x: at.x + i - 1.5, y: at.y, z: at.z }); a.reveal[0] = 99; if (i) a.state = 'alive'; }); g.primeBlobs = true; g.gear.update(1 / 60, g); g.actors.update(1 / 60, g); g.loot.update(1 / 60, g);
    g.fx.finisher(at, '#ffffff', 0); g.fx.vanish(at); g.fx.burst(at, '#ffffff', 1, true); g.fx.nova(at, '#ffffff'); g.fx.puff(at.x, at.y, at.z); g.fx.update(1 / 60); this.stage.handsOn = true; r.setRenderTarget(this.stage.target); r.compile(this.scene, c); r.setRenderTarget(null); r.compile(this.scene, c); r.compile(this.stage.hands, this.stage.handsCamera);
    this.assets.update(0); this.stage.render(this.scene, c); this.stage.handsOn = on; g.arms.end(); g.hype.end(); g.root.removeFromParent(); g.fx.group.removeFromParent(); g.fx.slash.group.removeFromParent(); this.hud.show(false); const u = this.stage.quad.material.uniforms; for (const k of ['uHurt', 'uLow', 'uFade', 'uShieldFlash', 'uZone', 'uAds']) u[k].value = 0;
  }
  retry() { location.reload(); }
  fit() { if (measure(this.input.dev === 'touch')) this.input.clear(); const r = this.renderer, { w, h } = view, k = this.quality; r.setPixelRatio(pixelRatioFor(w, h, k === 'low' ? 1.1e6 : k === 'medium' ? (COARSE ? 1.5e6 : 2.1e6) : 3.8e6)); r.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.stage.resize(w, h); this.adaptive.pause(800); }
  get quality() { const v = this.settings.quality; return v === 'auto' ? (this.tier ??= COARSE || CROS ? (navigator.hardwareConcurrency <= 4 && !/iPhone|iPad|Mac/.test(navigator.userAgent) || navigator.deviceMemory <= 4 ? 'low' : 'medium') : navigator.hardwareConcurrency <= 4 || navigator.deviceMemory < 4 ? 'medium' : 'high') : v; }
  applySettings() { const s = this.settings; if (this.touch) this.#device(); if (!s.fullscreen && document.fullscreenElement) document.exitFullscreen().catch(() => {}); this.stage.bloom = this.quality !== 'low'; this.stage.scale = this.quality === 'low' ? 0.75 : 1; this.adaptive.max = this.quality === 'low' ? 0.75 : 1; this.adaptive.scale = Math.min(this.adaptive.scale, this.adaptive.max); this.audio?.volume(s.volume, s.music); this.assets?.setQuality?.(this.quality); if (this.game) { this.game.kick.strength = s.shake; this.game.fx.slash.flashScale = s.flashes; } this.fit(); }
  makeActors(g) { return this.assets.makeActors(g); } makeLoot(g) { return this.assets.makeLoot(g); } makeGear(g) { return this.assets.makeGear(g); } gunShape(id) { return this.assets.gunShape(id); } lightAt(x, y, z) { return this.assets.lightAt(x, y, z); }

  // ---------------------------------------------------------------- 操作の種類
  get dev() { const d = q.get('dev') ?? this.settings.dev; return /^(touch|pad|mouse)$/.test(d) ? d : this.seen; }
  see(d) { if (this.seen !== d) { this.seen = d; this.#device(); } }
  #device() { const d = this.dev, c = document.documentElement, was = this.input.dev; this.input.setDev(d); c.classList.toggle('touch', d === 'touch'); c.classList.toggle('pad', d === 'pad'); c.style.setProperty('--bs', this.settings.btn); this.hud.device(d); this.#tips(); if (d !== was) { this.fit(); if (this.state === 'title') this.screens.title(loadBest()); if (this.state === 'select') this.screens.select(); } }
  // スマホ・タブレットは、さわったときに全画面の横向きにする（ブラウザは、さわる前の全画面を許さない）。全画面を抜けても、次にさわるともどる
  async #wide() {
    if (this.going || this.input.dev !== 'touch' || navigator.userActivation?.isActive === false || (document.fullscreenElement && !view.turned)) return; this.going = true;
    try { if (this.settings.fullscreen) await this.input.fullscreen(); } catch { /* iPhone では使えない。ページのほうを回して見せる（view.js） */ } try { await screen.orientation.lock('landscape'); } catch { /* 向きを固定できない */ } this.going = false;
  }
  #tips() { const c = document.documentElement.classList, t = this.input.dev === 'touch', can = document.fullscreenEnabled; c.toggle('canfull', t && !!can && this.settings.fullscreen && !document.fullscreenElement); c.toggle('nofull', t && !can && matchMedia('(display-mode: browser)').matches); }
  // 試合中に、自動で撃つのを入れたり切ったりする（スマホは「自動」のボタン、キーボードは T）
  toggleAuto() { const s = this.settings, k = this.input.autoKey; s[k] = !s[k]; saveSettings(s); this.hud.say(s[k] ? '自動で撃つ: 入。照準が敵に合うと撃つ' : '自動で撃つ: 切'); this.audio?.play('tick', { gain: 0.5 }); }
  // 電話が来た、ほかのアプリに切りかえた、全画面を抜けた
  #away() { if (this.state === 'match' && !this.paused && !this.game?.done && !this.game?.auto) this.pause(); }

  // ---------------------------------------------------------------- 画面の行き来
  go(name) { this.#endGame(); this.paused = false; this.input.enabled = false; this.input.unlock(); this.state = name; this.stage.handsOn = false; this.t = 0; this.screens.open(''); this.assets.stage?.(name, this.settings.hero); if (name === 'title') this.screens.title(loadBest()); if (name === 'select') this.screens.select(); this.audio?.scene(name); }
  onHero(k) { this.assets.stage?.('select', k); }
  // 算数の問題。降下の前に5問（ここをとばして試合は始められない）、試合中は B でいつでも1問、倒れたら3問正解で復活
  start({ range = false } = {}) {
    if (!this.study || range || q.has('auto')) return this.#begin({ range }); if (!this.quiz.on) this.quiz.open('drop', { done: (r) => { if (r.full) this.#begin({ gifts: r.ok }); } });
  }
  ask() {
    const g = this.game, kind = g?.quizKind(); if (!kind || this.quiz.on || this.paused || this.state !== 'match') return false; this.paused = true; this.input.enabled = false; this.input.clear(); this.input.unlock(); this.audio?.pause(true);
    this.quiz.open(kind, { ...g.quizOpts(kind), done: (r) => { this.paused = false; this.input.enabled = true; this.audio?.pause(false); if (g.answered(kind, r)) this.#grab(); } }); return true;
  }
  #begin({ range = false, gifts = 0 } = {}) {
    this.#endGame(); this.screens.hide(); this.assets.stage?.('match'); this.state = 'match'; this.paused = false; this.stage.handsOn = true; this.input.enabled = true; this.input.clear(); const auto = q.has('auto'); if (!auto) this.#grab();
    this.game = new Game(this, { hero: q.get('hero') ?? this.settings.hero, difficulty: Number(q.get('level') ?? this.settings.difficulty), auto, range, study: this.study, gifts, seed: q.has('seed') ? Number(q.get('seed')) : undefined }); this.audio?.scene('match'); this.adaptive.pause(2500);
  }
  pause() { if (this.paused || this.state !== 'match') return; this.paused = true; this.input.clear(); this.screens.open('pause'); this.audio?.pause(true); }
  resume(locked) { this.paused = false; this.screens.over = ''; this.screens.open(''); this.audio?.pause(false); if (!locked) this.#grab(); }
  finish(game) {
    this.state = 'result'; this.input.enabled = false; this.input.unlock(); this.hud.show(false); const m = game.m, me = game.me, best = loadBest(), sq = m.squads[me.squad], place = m.winner === me.squad ? 1 : sq.place, fresh = [], old = { ...best }, s = game.hype.s, sum = { total: s.total, rank: rank(s.total, place, m.squads.length), best: s.best, multi: s.multi, heads: s.heads, from: old.xp ?? 0, auto: game.auto };
    if (!game.auto) { best.played = (best.played ?? 0) + 1; if (place === 1) best.wins = (best.wins ?? 0) + 1; if (place < (old.place ?? 99)) { best.place = place; fresh.push('順位'); } if (me.stats.kills > (old.kills ?? 0)) { best.kills = me.stats.kills; fresh.push('撃破'); } if (me.stats.dmg > (old.dmg ?? 0)) { best.dmg = Math.round(me.stats.dmg); fresh.push('ダメージ'); } if (s.total > (old.score ?? 0)) { best.score = s.total; fresh.push('得点'); } best.xp = (old.xp ?? 0) + s.total; saveBest(best); this.lv = level(best.xp); } this.screens.result(m, me, { ...best, fresh }, this.study && !game.auto ? this.quiz.study.m : null, sum); this.audio?.scene('result');
  }
  // マウスをつかみ、設定が「する」なら全画面にする。全画面にする途中でマウスが外れても、一時停止にしない
  async #grab() {
    if (this.input.dev === 'touch') return this.#wide();
    this.grabbing = true; const mouse = this.input.lock();
    try { if (this.settings.fullscreen) await this.input.fullscreen(); } catch { /* 使えないブラウザでは、ふつうの画面のまま */ }
    await mouse; if (!this.input.locked && this.state === 'match' && !this.paused) await this.input.lock(); this.grabbing = false;
  }
  #endGame() { if (this.game) { this.game.dispose(); this.game = null; } }

  frame(dt) {
    this.t = (this.t ?? 0) + dt; if (this.game && (this.state === 'match' || this.state === 'result') && !this.paused) this.game.frame(dt); else if (!this.game) this.assets.idle?.(dt, this.t, this.state); this.assets.update?.(dt, this); this.stage.render(this.scene, this.camera);
  }
  loop(t) {
    requestAnimationFrame((x) => this.loop(x)); if (window.__hold) { this.last = t; return; } const dt = this.last ? Math.min(0.1, (t - this.last) / 1000) : 1 / 60; if (this.settings.quality !== 'high') this.adaptive.frame(t); this.last = t; const a = performance.now(); this.frame(dt); this.cpu = (this.cpu ?? 0) * 0.95 + (performance.now() - a) * 0.05;
    if (this.settings.showFps) { this.fps.push(dt); if (this.fps.length > 40) { const s = this.fps.reduce((p, c) => p + c, 0); this.hud.fps.textContent = `${Math.round(this.fps.length / s)} fps　解像度 ${Math.round(this.stage.scale * 100)}%`; this.fps.length = 0; } } else if (this.hud.fps.textContent) this.hud.fps.textContent = '';
  }
}
const app = new App(); window.__app = app; app.boot().then(() => requestAnimationFrame((t) => app.loop(t)));
