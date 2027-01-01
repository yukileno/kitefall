// Sound effects and music computed from formulas: no samples, so no sample licences and no downloads.
// The render* functions are plain math (they run in Node and in workers); AudioKit plays the result.

export const RATE = 44100;
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const TAU = Math.PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x));

function normalize(out, peak = 0.9) {
  let m = 0; for (const v of out) m = Math.max(m, Math.abs(v));
  if (m > 0) for (let i = 0; i < out.length; i++) out[i] *= peak / m;
  const fade = Math.min(out.length >> 1, 220); for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade; // no click at the end
  return out;
}
// State-variable band-pass; stable while frequency sweeps.
function bandpass() { let a = 0, b = 0; return (x, f, q) => { const g = Math.tan(Math.PI * clamp(f, 20, RATE * 0.45) / RATE), k = 1 / q, a1 = 1 / (1 + g * (g + k)), v3 = x - b, v1 = a1 * a + g * a1 * v3, v2 = b + g * v1; a = 2 * v1 - a; b = 2 * v2 - b; return v1 * k; }; }

// Blade through air: noise whose pitch rises to the moment of the cut, then falls.
export function renderWhoosh({ seconds = 0.26, low = 500, high = 3600, peakAt = 0.35, seed = 1 } = {}) {
  const n = Math.floor(seconds * RATE), out = new Float32Array(n), r = rng(seed), f1 = bandpass(), f2 = bandpass();
  for (let i = 0; i < n; i++) { const u = i / n, s = u < peakAt ? u / peakAt : 1 - (u - peakAt) / (1 - peakAt), e = Math.max(0, s) ** 1.7, f = low + (high - low) * e, x = r() * 2 - 1; out[i] = (f1(x, f, 1.6) + 0.5 * f2(x, f * 2.3, 3)) * e; }
  return normalize(out, 0.7);
}
// Impact = three layers: a click (contact), a falling low tone (weight), a noise tail (material).
export function renderHit({ weight = 0.5, metal = 0.3, seed = 2 } = {}) {
  const n = Math.floor((0.16 + weight * 0.4) * RATE), out = new Float32Array(n), r = rng(seed), bp = bandpass(); let ph = 0;
  const base = 150 - weight * 85, partials = [1, 1.51, 2.27, 3.16].map((m) => (1900 + r() * 500) * m);
  for (let i = 0; i < n; i++) {
    const t = i / RATE; ph += (TAU * (base + base * 2.2 * Math.exp(-t * 38))) / RATE;
    const body = Math.sin(ph) * Math.exp(-t * (15 - weight * 8)), click = (r() * 2 - 1) * Math.exp(-t * 420), tail = bp(r() * 2 - 1, 1500 - weight * 900, 0.8) * Math.exp(-t * (26 - weight * 14));
    let ring = 0; if (metal > 0) partials.forEach((f, k) => { ring += Math.sin(TAU * f * t) * Math.exp(-t * (16 + k * 9)) / (k + 1); });
    out[i] = Math.tanh((body * (0.8 + weight) + click * 0.7 + tail * 0.9 + ring * metal * 0.35) * 1.4);
  }
  return normalize(out);
}
// Short bright tone for an enemy about to attack; must cut through everything else.
export function renderTell({ seconds = 0.35, note = 1760 } = {}) {
  const n = Math.floor(seconds * RATE), out = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / RATE; out[i] = (Math.sin(TAU * note * t) + 0.5 * Math.sin(TAU * note * 1.498 * t) + 0.25 * Math.sin(TAU * note * 2.997 * t)) * Math.min(1, t * 400) * Math.exp(-t * 11); }
  return normalize(out, 0.6);
}
// Seamless rain bed: drops are written with wrap-around, the hiss is cross-faded into its own start.
export function renderRain({ seconds = 6, density = 900, seed = 3 } = {}) {
  const n = Math.floor(seconds * RATE), x = Math.floor(0.4 * RATE), r = rng(seed), hiss = new Float32Array(n + x), bp = bandpass();
  for (let i = 0; i < n + x; i++) hiss[i] = bp(r() * 2 - 1, 5200, 0.5) * 0.25;
  const out = hiss.slice(0, n); for (let i = 0; i < x; i++) { const u = i / x; out[i] = hiss[i] * Math.sqrt(u) + hiss[n + i] * Math.sqrt(1 - u); }
  for (let d = 0; d < density * seconds; d++) { const at = Math.floor(r() * n), f = 900 + r() * 4200, a = 0.02 + 0.1 * r() ** 6, len = 90 + Math.floor(r() * 260); for (let i = 0; i < len; i++) out[(at + i) % n] += Math.sin(TAU * f * (i / RATE) * (1 + i / len * 0.4)) * a * (1 - i / len) ** 2; }
  let m = 0; for (const v of out) m = Math.max(m, Math.abs(v)); for (let i = 0; i < n; i++) out[i] *= 0.5 / m;
  return out;
}
// Music loop from a tiny score. Tails wrap into the beginning, so the loop has no gap.
// layers "calm" and "fight" share tempo and harmony: start both together and only cross-fade volumes.
export function renderMusic({ bpm = 104, bars = 4, root = 45, chords = [0, -4, 3, -2], layer = 'calm', seed = 4 } = {}) {
  const beat = 60 / bpm, n = Math.round(bars * 4 * beat * RATE), out = new Float32Array(n), r = rng(seed), hz = (m) => 440 * 2 ** ((m - 69) / 12);
  const add = (t, len, fn) => { const s = Math.round(t * RATE), c = Math.round(len * RATE); for (let i = 0; i < c; i++) out[(s + i) % n] += fn(i / RATE, i / c); };
  const saw = (f, t, k) => { let v = 0; for (let h = 1; h <= k; h++) v += Math.sin(TAU * f * h * t) / h; return v; };
  for (let b = 0; b < bars; b++) {
    const c = root + chords[b % chords.length], t0 = b * 4 * beat, third = [0, -5].includes(chords[b % chords.length]) ? 3 : 4;
    for (const m of [12, 12 + third, 19, 26]) add(t0, 4.4 * beat, (t, u) => (Math.sin(TAU * hz(c + m) * t) + 0.35 * Math.sin(TAU * hz(c + m) * 1.004 * 2 * t)) * 0.07 * Math.sin(Math.PI * u) ** 0.7);
    if (layer === 'fight') {
      for (let i = 0; i < 16; i++) { const t = t0 + (i * beat) / 4; add(t, 0.16, (x) => saw(hz(c + (i % 8 === 6 ? 7 : 0)), x, 7) * 0.13 * Math.exp(-x * 16)); if (i % 2) add(t, 0.05, (x) => (r() * 2 - 1) * 0.06 * Math.exp(-x * 90)); }
      for (let i = 0; i < 4; i++) { add(t0 + i * beat, 0.3, (x) => Math.sin(TAU * (48 * x + 5.5 * (1 - Math.exp(-x * 32)))) * 0.55 * Math.exp(-x * 11)); if (i % 2) add(t0 + i * beat, 0.2, (x) => (r() * 2 - 1) * 0.22 * Math.exp(-x * 24)); }
    }
  }
  for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * 1.2) * 0.8;
  return out;
}

export class AudioKit {
  constructor() { this.last = new Map(); this.sounds = new Map(); this.loops = new Map(); }
  // Browsers only allow sound after a user gesture: call from the start button's handler.
  async start() {
    if (this.ctx) return this.ctx.resume();
    const c = (this.ctx = new AudioContext()), node = (v) => { const g = c.createGain(); g.gain.value = v; return g; };
    this.master = node(0.9); this.sfx = node(1); this.music = node(0.55); this.tone = c.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 19000;
    const glue = c.createDynamicsCompressor(); glue.threshold.value = -9; glue.ratio.value = 6; glue.attack.value = 0.003; glue.release.value = 0.16; // many hits at once stay below clipping
    this.music.connect(this.tone).connect(this.master); this.sfx.connect(this.master); this.master.connect(glue).connect(c.destination);
    return c.resume();
  }
  add(name, samples) { const b = this.ctx.createBuffer(1, samples.length, RATE); b.copyToChannel(samples, 0); this.sounds.set(name, b); }
  // The same sound within 35 ms adds loudness, not information. Pitch variation keeps repeats natural.
  play(name, { gain = 1, pan = 0, distance = 0, vary = 0.08, guard = 0.035, pitch = 1 } = {}) {
    const c = this.ctx, b = this.sounds.get(name); if (!c || !b || c.currentTime - (this.last.get(name) ?? -1) < guard) return false;
    this.last.set(name, c.currentTime);
    const s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = b; s.playbackRate.value = pitch * (1 + (Math.random() * 2 - 1) * vary); g.gain.value = gain / (1 + (distance / 6) ** 2); p.pan.value = clamp(pan, -0.8, 0.8);
    s.connect(g).connect(p).connect(this.sfx); s.start(); return true;
  }
  loop(name, gain = 0, bus = this.music) { const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.sounds.get(name); s.loop = true; g.gain.value = gain; s.connect(g).connect(bus); this.loops.set(name, { s, g }); return { start: (at, offset = 0) => s.start(at, offset) }; }
  fade(name, gain, seconds = 1.2) { const l = this.loops.get(name); if (l) l.g.gain.setTargetAtTime(gain, this.ctx.currentTime, seconds / 3); }
  // Muffles the music during slow motion and lowers it under voices.
  slowmo(on) { this.tone?.frequency.setTargetAtTime(on ? 620 : 19000, this.ctx.currentTime, on ? 0.03 : 0.18); }
  duck(on) { this.music?.gain.setTargetAtTime(on ? 0.22 : 0.55, this.ctx.currentTime, on ? 0.06 : 0.35); }
}
