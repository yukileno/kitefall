// Lowers only the background's resolution when frames arrive late, and brings it back carefully.
// No dependencies. Call frame(now) once per requestAnimationFrame; read .scale (0..1, per axis).

export class AdaptiveResolution {
  constructor({ min = 0.5, max = 1, start = max, windowMs = 1100, lateShare = 0.16, calmShare = 0.03, onChange } = {}) {
    Object.assign(this, { min, max, scale: start, windowMs, lateShare, calmShare, onChange });
    this.refresh = 1000 / 60; this.last = null; this.frames = []; this.sum = 0; this.calm = 0; this.ceiling = max; this.retryAt = 0; this.backoff = 45000; this.raised = false; this.good = start; this.hold = 0;
  }
  // Call after loading, a scene change or a shader compile: those frames say nothing about resolution.
  pause(ms = 1500) { this.hold = ms; this.frames.length = 0; this.sum = 0; }

  frame(now) {
    const dt = this.last === null ? 0 : now - this.last; this.last = now;
    if (dt <= 0) return this.scale;
    if (dt > 250) { this.pause(500); return this.scale; }        // hidden tab, debugger, garbage collection
    if (this.hold > 0) { this.hold -= dt; return this.scale; }
    this.frames.push(dt); this.sum += dt;
    if (this.sum >= this.windowMs) this.#judge(now);
    return this.scale;
  }

  #judge(now) {
    const s = this.frames.slice().sort((a, b) => a - b), n = s.length;
    // The display may run at 60, 90, 120 or 144 Hz; the fastest steady frames tell which.
    const quick = s[Math.floor(n * 0.1)];
    if (quick < this.refresh * 0.9) this.refresh = Math.max(1000 / 165, quick);
    const target = Math.max(this.refresh, 1000 / 60);             // 60 fps is the goal, more is a bonus
    const late = s.filter((x) => x > target * 1.4).length / n, mean = this.sum / n;
    this.frames.length = 0; this.sum = 0;
    if (late > this.lateShare) {
      this.calm = 0; this.retryAt = now + this.backoff;
      if (this.raised) {
        // The step up was too much: return to the level that was steady and wait longer before the next attempt.
        this.raised = false; this.ceiling = this.good; this.backoff = Math.min(180000, this.backoff * 1.6);
        this.#set(this.good);
      } else {
        // Cost follows pixel count, so the axis scale moves with the square root of the time ratio.
        this.ceiling = Math.max(this.min, this.scale * 0.97);
        this.#set(this.scale * Math.min(0.87, Math.max(0.6, Math.sqrt(target / mean))));
      }
    } else if (late < this.calmShare) {
      if (now >= this.retryAt) this.ceiling = this.max;
      if (++this.calm >= 3) {
        this.calm = 0;
        if (this.scale >= this.max) this.backoff = 45000;
        else if (this.scale < this.ceiling) { this.good = this.scale; this.#set(Math.min(this.ceiling, this.scale * 1.06)); this.raised = true; }
      }
    } else this.calm = 0;
  }
  #set(v) {
    const next = Math.round(Math.min(this.max, Math.max(this.min, v)) * 100) / 100;
    if (next !== this.scale) { this.scale = next; this.onChange?.(next); }
  }
}

// Pixel budget instead of devicePixelRatio: a 4K phone and a 4K desktop then cost the same.
export function pixelRatioFor(width, height, budget = 3.8e6, dpr = globalThis.devicePixelRatio ?? 1) {
  return Math.min(dpr, Math.sqrt(budget / Math.max(1, width * height)));
}
