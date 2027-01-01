// 音を鳴らす側。距離で小さくこもらせ、左右を振り分ける。曲は同じ速さの層を重ね、戦いのときだけ足す
import { AudioKit } from '../kit/synth-audio.js';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export class GameAudio extends AudioKit {
  constructor(settings) { super(); this.bank = new Map(); this.vol = settings.volume; this.mus = settings.music; this.now = 'title'; this.far = new Map(); this.ready = new Promise((ok) => { const w = new Worker(new URL('./audio-bank.js', import.meta.url), { type: 'module' }); w.onmessage = (e) => { if (!e.data) { w.terminate(); this.full = true; ok(); return; } this.bank.set(...e.data); if (this.ctx) this.#take(e.data[0]); }; w.onerror = (e) => { console.warn('音を作れませんでした', e.message); w.terminate(); ok(); }; w.postMessage(1); }); }
  #take(n) { this.add(n, this.bank.get(n)); this.bank.delete(n); if (['title', 'calm', 'fight', 'hot', 'wind'].includes(n)) { this.loop(n, 0, n === 'wind' ? this.sfx : this.music).start(...this.#sync(n)); this.loops.get(n).g.gain.value = 0; this.#mix(); } }
  // 試合中の曲の層は、作り終わる時刻がちがっても、拍がずれないように途中から鳴らし始める
  #sync(n) { const now = this.ctx.currentTime + 0.05; if (!/calm|fight|hot/.test(n)) return [now]; this.t0 ??= now; return [now, (now - this.t0) % this.sounds.get(n).duration]; }
  async start() { const first = !this.ctx; await super.start(); if (first) { this.muffle = this.ctx.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 20000; this.sfx.disconnect(); this.sfx.connect(this.muffle).connect(this.master); this.volume(this.vol, this.mus); for (const n of [...this.bank.keys()]) this.#take(n); } }
  volume(v, m) { this.vol = v; this.mus = m; if (!this.ctx) return; this.master.gain.setTargetAtTime(v * 1.1, this.ctx.currentTime, 0.03); this.music.gain.setTargetAtTime(m * 0.62, this.ctx.currentTime, 0.05); }
  #mix() { const f = this.fightK ?? 0, t = this.tenseK ?? 0, on = this.now === 'match'; this.fade('title', on ? 0 : this.now === 'result' ? 0.35 : 0.75, on ? 1 : 2); this.fade('calm', on ? 0.42 - f * 0.1 + t * 0.12 : 0, 2.5); this.fade('fight', on ? Math.max(f, this.hotK ?? 0) * 0.5 + t * 0.14 : 0, f ? 0.5 : 4); this.fade('hot', on ? (this.hotK ?? 0) * 0.42 : 0, this.hotK ? 0.4 : 2.5); }
  // コンボが高いあいだ、明るい層を足す
  hype(k) { if (k === (this.hotK ?? 0)) return; this.hotK = k; if (this.ctx) this.#mix(); }
  scene(n) { this.now = n; this.fightK = 0; this.tenseK = 0; this.hotK = 0; if (this.ctx) { this.#mix(); if (n !== 'match') this.wind(0, false); } }
  battle(k, t) { if (k === this.fightK && t === this.tenseK) return; this.fightK = k; this.tenseK = t; this.#mix(); }
  wind(k, glide) { const l = this.loops.get('wind'); if (!l) return; const g = clamp(0.035 + k * 0.42 + (glide ? 0.2 : 0), 0, 0.6) * (this.now === 'match' ? 1 : 0), q = Math.round(g * 40) / 40; if (q === this.windQ) return; this.windQ = q; l.g.gain.setTargetAtTime(g, this.ctx.currentTime, 0.15); l.s.playbackRate.setTargetAtTime(0.75 + k * 0.7, this.ctx.currentTime, 0.2); }
  slowmo(on) { super.slowmo(on); this.muffle?.frequency.setTargetAtTime(on ? 700 : 20000, this.ctx.currentTime, on ? 0.03 : 0.25); }
  pause(on) { if (!this.ctx) return; this.master.gain.setTargetAtTime(on ? this.vol * 0.25 : this.vol * 1.1, this.ctx.currentTime, 0.06); }
  // 場所のある音。遠いほど小さく、高い音から消える
  at(name, p, cam, yaw, { gain = 1, reach = 10, far = null } = {}) {
    const c = this.ctx; if (!c) return; const dx = p.x - cam.position.x, dy = (p.y ?? 0) - cam.position.y, dz = p.z - cam.position.z, d = Math.hypot(dx, dy, dz), g = gain / (1 + (d / reach) ** 2); if (g < 0.012) return; if (far && d > reach * 1.1) name = far; const b = this.sounds.get(name), key = name + ((d / 8) | 0); if (!b || c.currentTime - (this.last.get(key) ?? -1) < 0.03) return; this.last.set(key, c.currentTime); if (this.live > 40) return; this.live = (this.live ?? 0) + 1;
    const s = c.createBufferSource(), v = c.createGain(), pan = c.createStereoPanner(), lp = c.createBiquadFilter(); s.buffer = b; s.playbackRate.value = 1 + (Math.random() - 0.5) * 0.1; v.gain.value = g; const side = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / (d + 0.5), front = (-dx * Math.sin(yaw) - dz * Math.cos(yaw)) / (d + 0.5); pan.pan.value = clamp(side * 0.85, -0.85, 0.85); lp.type = 'lowpass'; lp.frequency.value = clamp(19000 * Math.exp(-d / 55) * (front < -0.2 ? 0.55 : 1), 700, 19000); s.connect(lp).connect(v).connect(pan).connect(this.sfx); s.onended = () => { this.live--; s.disconnect(); lp.disconnect(); v.disconnect(); pan.disconnect(); }; s.start(c.currentTime + Math.min(0.25, d / 340));
  }
  // リロードの音を、手の動きの時刻に合わせて予約する
  reload(w, time, gain) { if (!this.ctx || w.single) return; const e = time > w.reload + 0.01, k = e ? 0.76 : 1, at = (n, t, g = gain) => { const b = this.sounds.get(n); if (!b) return; const s = this.ctx.createBufferSource(), v = this.ctx.createGain(); s.buffer = b; v.gain.value = g; s.connect(v).connect(this.sfx); s.start(this.ctx.currentTime + t * time); (this.pending ??= []).push(s); }; this.stopReload(); at('mag_out', 0.18 * k); at('mag', 0.64 * k); if (e) at('bolt', 0.85); }
  later(n, t, gain) { const b = this.sounds.get(n); if (!this.ctx || !b) return; const s = this.ctx.createBufferSource(), v = this.ctx.createGain(); s.buffer = b; v.gain.value = gain; s.connect(v).connect(this.sfx); s.start(this.ctx.currentTime + t); }
  stinger(n, gain) { const b = this.sounds.get(n); if (!this.ctx || !b) return; const s = this.ctx.createBufferSource(), v = this.ctx.createGain(); s.buffer = b; v.gain.value = gain; s.connect(v).connect(this.master); s.start(); }
  stopReload() { for (const s of this.pending ?? []) { try { s.stop(); } catch { /* もう鳴り終わっている */ } } this.pending = []; }
}
