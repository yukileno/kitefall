// Time and camera response of a hit. No dependencies; runs in Node.

// Turns real frame time into game time. Hit-stop and slow motion both live here, so that every
// system fed with the returned dt (motion, ribbons, sparks, enemies) freezes together.
export class HitClock {
  constructor({ frozen = 0.02, easeIn = 40, easeOut = 9 } = {}) {
    Object.assign(this, { frozen, easeIn, easeOut });
    this.stop = 0; this.quiet = 0; this.slowLeft = 0; this.slowScale = 1; this.scale = 1; this.time = 0; this.real = 0;
  }
  // Freeze for `seconds`. Returns false when ignored: a multi-hit must not turn into one long freeze.
  // `force` is for kills and finishers, which may extend a running stop.
  hit(seconds, { force = false } = {}) {
    if (this.quiet > 0 && !force) return false;
    this.stop = Math.max(this.stop, seconds);
    this.quiet = this.stop + 0.03;
    return true;
  }
  slow(scale, seconds) { this.slowScale = scale; this.slowLeft = seconds; }
  // realDt in seconds. A stop that ends inside this frame is split exactly, so its length does not
  // depend on the frame rate.
  step(realDt) {
    const dt = Math.min(0.1, Math.max(0, realDt)); // a background tab must not fast-forward the fight
    this.real += dt; this.quiet = Math.max(0, this.quiet - dt);
    const still = Math.min(dt, this.stop), moving = dt - still;
    this.stop -= still;
    if (this.stop < 1e-9) this.stop = 0;
    const slowing = this.slowLeft > 0;
    this.slowLeft = Math.max(0, this.slowLeft - dt);
    const goal = slowing ? this.slowScale : 1;
    this.scale += (goal - this.scale) * (1 - Math.exp(-dt * (goal < this.scale ? this.easeIn : this.easeOut)));
    const game = (still * this.frozen + moving) * this.scale;
    this.time += game;
    return game;
  }
  get isSlow() { return this.scale < 0.8; }
}

// Shake + directional kick + speed FOV, returned as offsets so the follow camera stays untouched.
export class CameraKick {
  constructor({ strength = 1 } = {}) { this.strength = strength; this.trauma = 0; this.push = [0, 0, 0]; this.fov = 0; this.t = 0; }
  // dir: world direction of the blow. amount: 0.045 light, 0.12 heavy (metres).
  hit(dir, amount, trauma = 0.3) {
    for (let i = 0; i < 3; i++) this.push[i] += dir[i] * amount;
    this.trauma = Math.min(1, this.trauma + trauma);
  }
  // Uses real time: the camera must keep moving during hit-stop, that contrast is what sells the freeze.
  step(realDt, speedRatio = 0) {
    this.t += realDt;
    this.trauma = Math.max(0, this.trauma - 2.6 * realDt);
    const fade = Math.exp(-14 * realDt), s = this.trauma ** 1.5 * this.strength;
    for (let i = 0; i < 3; i++) this.push[i] *= fade;
    this.fov += (speedRatio * 16 * Math.min(1, this.strength + 0.25) - this.fov) * (1 - Math.exp(-5 * realDt));
    const n = (seed) => Math.sin(this.t * 47 + seed) * 0.6 + Math.sin(this.t * 83 + seed * 2.7) * 0.4;
    return {
      position: this.push.map((v, i) => v * this.strength + n(i * 11.3) * 0.05 * s),
      rotation: [n(3.1) * 0.012 * s, n(7.7) * 0.012 * s, n(5.9) * 0.02 * s],
      fov: this.fov,
    };
  }
}

// One table for the whole feel. Light and heavy differ in every channel at once; changing only the
// particle count does not read as weight.
export const HITS = {
  light: { stop: 0.05, kick: 0.045, trauma: 0.25, sparks: 22, flash: 0.75, slashes: 1 },
  heavy: { stop: 0.14, kick: 0.12, trauma: 0.6, sparks: 44, flash: 1.7, slashes: 2 },
  flurry: { stop: 0.012, kick: 0.02, trauma: 0.1, sparks: 8, flash: 0.35, slashes: 1 },
  kill: { stop: 0.1, kick: 0.09, trauma: 0.5, sparks: 40, flash: 1.4, slashes: 2, force: true },
};
