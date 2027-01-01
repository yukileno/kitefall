// Pose-based motion core. No dependencies, no DOM: runs in Node and in the browser.
// A pose is one flat Float32Array; a layout says which numbers belong to which channel.

export function createLayout(sizes) {
  const channels = {};
  let size = 0;
  for (const [name, n] of Object.entries(sizes)) { channels[name] = { at: size, n }; size += n; }
  return { channels, size };
}

export const readChannel = (layout, pose, name) => {
  const c = layout.channels[name];
  return pose.subarray(c.at, c.at + c.n);
};

// Keys: [{ t, hips:[x,y,z], blade:[x,y,z], ... }]. A key may leave channels out; that channel is
// then interpolated between the keys that do have it. `rest` fills channels no key mentions.
export function compileClip(layout, { name, duration, loop = false, keys, rest = {}, marks = {} }) {
  if (!(duration > 0)) throw new Error(`${name}: duration must be > 0`);
  const base = new Float32Array(layout.size);
  for (const [ch, v] of Object.entries(rest)) base.set(v, channelOf(layout, ch, name).at);
  const tracks = [];
  const used = new Set(keys.flatMap((k) => Object.keys(k).filter((x) => x !== 't')));
  for (const ch of used) {
    const { at, n } = channelOf(layout, ch, name);
    const own = keys.filter((k) => k[ch]).sort((a, b) => a.t - b.t);
    for (const k of own) {
      if (k[ch].length !== n) throw new Error(`${name}.${ch} at ${k.t}: expected ${n} numbers`);
      if (k.t < 0 || k.t > duration) throw new Error(`${name}.${ch}: key time ${k.t} is outside the clip`);
    }
    // A looping channel needs the same value at both ends, or it jumps once per cycle.
    if (loop) {
      if (own[0].t > 0) throw new Error(`${name}.${ch}: a looping channel needs a key at t = 0`);
      if (own[own.length - 1].t < duration) own.push({ t: duration, [ch]: own[0][ch] });
    }
    for (let i = 0; i < n; i++) {
      const T = own.map((k) => k.t), V = own.map((k) => k[ch][i]);
      tracks.push({ at: at + i, T, V, M: monotoneTangents(T, V, loop) });
    }
  }
  return { name, duration, loop, marks, base, tracks, size: layout.size };
}

function channelOf(layout, ch, clip) {
  const c = layout.channels[ch];
  if (!c) throw new Error(`${clip}: unknown channel "${ch}"`);
  return c;
}

// Fritsch-Carlson tangents: smooth, but never outside the two neighbouring keys. Plain Catmull-Rom
// overshoots, which pushes feet through the floor and makes a held pose drift.
function monotoneTangents(T, V, loop) {
  const n = T.length, d = [], m = new Array(n).fill(0);
  if (n < 2) return m;
  for (let i = 0; i < n - 1; i++) d.push((V[i + 1] - V[i]) / Math.max(1e-6, T[i + 1] - T[i]));
  const mid = (a, b, ha, hb) => (a * b <= 0 ? 0 : (3 * (ha + hb)) / ((2 * hb + ha) / a + (hb + 2 * ha) / b));
  for (let i = 1; i < n - 1; i++) m[i] = mid(d[i - 1], d[i], T[i] - T[i - 1], T[i + 1] - T[i]);
  if (loop) m[0] = m[n - 1] = mid(d[n - 2], d[0], T[n - 1] - T[n - 2], T[1] - T[0]);
  return m;
}

export function sampleClip(clip, time, out) {
  out.set(clip.base);
  let t = time;
  if (clip.loop) t = ((t % clip.duration) + clip.duration) % clip.duration;
  else t = Math.min(clip.duration, Math.max(0, t));
  for (const { at, T, V, M } of clip.tracks) {
    const last = T.length - 1;
    if (t <= T[0]) { out[at] = V[0]; continue; }
    if (t >= T[last]) { out[at] = V[last]; continue; }
    let i = 0;
    while (t > T[i + 1]) i++;
    const h = T[i + 1] - T[i], u = (t - T[i]) / h, u2 = u * u, u3 = u2 * u;
    out[at] = V[i] * (2 * u3 - 3 * u2 + 1) + M[i] * h * (u3 - 2 * u2 + u)
      + V[i + 1] * (3 * u2 - 2 * u3) + M[i + 1] * h * (u3 - u2);
  }
  return out;
}

// Retiming: author a swing once at a comfortable speed, then set how long each part really takes.
//   marks  (authored seconds): { hitStart, hitEnd }          timing (real seconds): { windup, hit, recover }
export function createTiming(clip, timing, { windupEase = (u) => u, recoverEase = (u) => 1 - (1 - u) ** 2 } = {}) {
  const { hitStart, hitEnd } = clip.marks;
  if (!(hitStart >= 0 && hitEnd > hitStart && hitEnd <= clip.duration)) throw new Error(`${clip.name}: bad hit marks`);
  const { windup, hit, recover } = timing;
  const open = windup, close = windup + hit, duration = close + recover;
  return {
    duration, hitStart: open, hitEnd: close,
    toSource(t) {
      if (t <= 0) return 0;
      if (t < open) return hitStart * windupEase(t / open);
      if (t <= close) return hitStart + (hitEnd - hitStart) * ((t - open) / hit);
      if (t >= duration) return clip.duration;
      return hitEnd + (clip.duration - hitEnd) * recoverEase((t - close) / recover);
    },
    // Part of the frame [t0, t1] in which the hit is live. A swing lasts only 3-5 frames, so testing
    // "is t inside the window" misses hits when a frame is long.
    liveSpan(t0, t1) {
      const a = Math.max(t0, open), b = Math.min(t1, close);
      return b > a ? [a, b] : null;
    },
  };
}
// Enemy wind-up: reach the raised pose early and hold it, so the player can read the attack.
export const tellEase = (u) => { const v = Math.min(1, u / 0.55); return 1 - (1 - v) ** 3; };

// Transitions without a second clip running: remember how far the new motion is from what is on
// screen, then let that difference fade. Interrupting a transition halfway stays smooth.
export class PoseBlender {
  constructor(size) {
    this.shown = new Float32Array(size); this.offset = new Float32Array(size);
    this.left = 0; this.total = 1; this.started = false;
  }
  // Call when the motion changes, with the new motion's first pose.
  switchTo(firstPose, seconds = 0.09) {
    if (!this.started) return;
    for (let i = 0; i < firstPose.length; i++) this.offset[i] = this.shown[i] - firstPose[i];
    this.left = this.total = Math.max(1e-4, seconds);
  }
  // Call every frame with the pose the current motion wants. Returns the pose to draw.
  apply(pose, dt) {
    this.left = Math.max(0, this.left - dt);
    const u = this.left / this.total, w = this.left > 0 ? u * u * (3 - 2 * u) : 0;
    for (let i = 0; i < pose.length; i++) this.shown[i] = pose[i] + this.offset[i] * w;
    this.started = true;
    return this.shown;
  }
}

// Combo logic only; it knows nothing about poses. moves: { id: { timing, next, cancelAt? } }
export class AttackChain {
  constructor(moves, first, { buffer = 0.26, memory = 0.32 } = {}) {
    Object.assign(this, { moves, first, buffer, memory });
    this.move = null; this.t = 0; this.wait = 0; this.idle = Infinity; this.last = null; this.swing = 0;
  }
  press() { this.wait = this.buffer; }
  // dt is game time, so hit-stop also pauses the combo. Returns what happened in this step.
  update(dt) {
    const ev = { started: null, ended: null, live: null, from: this.t, to: this.t };
    this.wait = Math.max(0, this.wait - dt);
    if (this.move) {
      const m = this.moves[this.move], t0 = this.t;
      this.t += dt;
      ev.from = t0; ev.to = this.t;
      ev.live = m.timing.liveSpan(t0, this.t);
      const canChain = this.t >= (m.cancelAt ?? m.timing.hitEnd + 0.03);
      if (this.wait > 0 && m.next && canChain) { ev.ended = this.move; this.#start(m.next, ev); }
      else if (this.t >= m.timing.duration) { ev.ended = this.last = this.move; this.move = null; this.idle = 0; }
    } else {
      this.idle += dt;
      if (this.wait > 0) {
        const next = this.last && this.idle <= this.memory ? this.moves[this.last].next : null;
        this.#start(next || this.first, ev);
        ev.from = ev.to = 0;
      }
    }
    return ev;
  }
  #start(id, ev) { this.move = id; this.t = 0; this.wait = 0; this.swing++; ev.started = id; }
}

// Two-bone IK. a: shoulder/hip, target: wanted wrist/ankle, pole: direction the elbow/knee points to.
// `soft` starts easing before full extension; without it the joint snaps as the limb straightens.
export function twoBoneIK(a, target, pole, l1, l2, { soft = 0.04 } = {}) {
  const full = l1 + l2, min = Math.abs(l1 - l2) + 1e-4;
  let dir = sub(target, a), want = len(dir);
  dir = want > 1e-6 ? scale(dir, 1 / want) : [0, -1, 0];
  const knee = full * (1 - soft);
  let reach = want;
  if (soft > 0 && want > knee) reach = knee + (full - knee) * (1 - Math.exp(-(want - knee) / (full - knee)));
  reach = Math.min(full - 1e-5, Math.max(min, reach));
  let side = sub(pole, scale(dir, dot(pole, dir)));
  if (len(side) < 1e-4) { const alt = Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]; side = sub(alt, scale(dir, dot(alt, dir))); }
  side = scale(side, 1 / len(side));
  const x = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  return { mid: add(a, add(scale(dir, x), scale(side, y))), end: add(a, scale(dir, reach)), side };
}

// Drive the walk cycle by distance travelled, not by time: feet then never slide when speed changes.
export const advanceStride = (phase, metres, strideMetres) => (((phase + metres / strideMetres) % 1) + 1) % 1;

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
