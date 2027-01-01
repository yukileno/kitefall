// Slash ribbons, sparks, cut marks and a hit light for Three.js (r160+). Three draw calls in total.
import * as THREE from 'three';

const NOISE = /* glsl */`
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;

const additive = (vertexShader, fragmentShader, uniforms) => new THREE.ShaderMaterial({
  vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
});

export class SlashFX {
  constructor(scene, { arcs = 24, segments = 72, sparks = 1200, marks = 32, flash = 1 } = {}) {
    this.time = { value: 0 }; this.flashScale = flash;
    this.group = new THREE.Group(); this.group.name = 'slash-fx'; scene.add(this.group);
    this.#ribbons(arcs, segments); this.#sparks(sparks); this.#marks(marks);
    this.light = new THREE.PointLight(0xffffff, 0, 7, 1.6); this.group.add(this.light); this.lightLeft = 0; this.lightPeak = 0;
  }
  // gameDt from HitClock: effects then freeze together with the characters.
  update(gameDt) {
    this.time.value += gameDt;
    this.lightLeft = Math.max(0, this.lightLeft - gameDt / 0.12);
    this.light.intensity = this.lightPeak * this.lightLeft ** 2;
  }

  // --- ribbons -------------------------------------------------------------------------------
  #ribbons(arcs, segments) {
    const pairs = segments + 1, count = arcs * pairs * 2, g = new THREE.BufferGeometry();
    const attr = (name, n) => { const a = new THREE.BufferAttribute(new Float32Array(count * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.r = { arcs, segments, pairs, next: 0, pos: attr('position', 3), uvb: attr('aUvb', 3), look: attr('aLook', 4), col: attr('aColor', 3) };
    this.r.uvb.array.fill(-1e4);
    const index = new Uint32Array(arcs * segments * 6); let w = 0;
    for (let a = 0; a < arcs; a++) for (let s = 0; s < segments; s++) { const v = (a * pairs + s) * 2; index.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], w); w += 6; }
    g.setIndex(new THREE.BufferAttribute(index, 1));
    const m = additive(/* glsl */`
      attribute vec3 aUvb, aColor; attribute vec4 aLook; uniform float uTime;
      varying vec2 vUv; varying vec4 vLook; varying vec3 vColor; varying float vAge;
      void main() { vUv = aUvb.xy; vLook = aLook; vColor = aColor; vAge = (uTime - aUvb.z) / max(aLook.x, 1e-3);
        gl_Position = vAge < 0. || vAge > 1. ? vec4(2., 2., 2., 1.) : projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, /* glsl */`
      varying vec2 vUv; varying vec4 vLook; varying vec3 vColor; varying float vAge; ${NOISE}
      void main() {
        if (vAge < 0. || vAge > 1.) discard;
        float u = vUv.x, v = vUv.y, seed = vLook.y;                      // u along the cut, v from hilt to tip
        float streak = noise(vec2(u * 5. + seed, v * 26. + seed * 3.)) * .65 + noise(vec2(u * 13., v * 70. + seed)) * .35;
        float inner = mix(.12, .82, smoothstep(0., 1., vAge));           // the ribbon thins toward the tip as it ages
        float body = smoothstep(inner, inner + .3, v) * (1. - smoothstep(.985, 1., v));
        float bite = smoothstep(vAge * 1.15 - .25, vAge * 1.15 + .2, streak); // streaks burn away one by one
        float edge = smoothstep(.86, .96, v) * (1. - smoothstep(.985, 1., v));
        float start = smoothstep(0., .1, u);
        float a = start * (body * bite * .55 + edge * (1. - vAge)) * pow(1. - vAge, 1.3) * vLook.z;
        vec3 hue = vColor / max(1e-3, max(vColor.r, max(vColor.g, vColor.b)));  // no tone mapping: it would bleach the colour to white
        gl_FragColor = vec4(mix(hue, vec3(1.), edge * .75), min(1., a));
        #include <colorspace_fragment>
      }`, { uTime: this.time });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 10; this.group.add(mesh); this.r.mesh = mesh;
  }
  // Start one cut. Keep the handle and pass it to extendArc while the hit window is open.
  beginArc({ color = [0.74, 1, 1.5], life = 0.28, power = 1, delay = 0 } = {}) {
    const arc = { slot: this.r.next, used: 0, color, life, power, delay, seed: Math.random() * 90 };
    this.r.next = (this.r.next + 1) % this.r.arcs;
    this.#write(this.r.uvb, arc.slot * this.r.pairs * 2, new Float32Array(this.r.pairs * 6).fill(-1e4)); // clear the recycled arc
    return arc;
  }
  // base/tip: world-space Vector3. u: 0..1 through the whole cut. ago: how long before "now" the blade was there.
  extendArc(arc, base, tip, u, ago = 0) {
    const r = this.r;
    if (arc.used >= r.pairs) return false;
    const i = arc.used++, first = (arc.slot * r.pairs + i) * 2, born = this.time.value - ago + arc.delay;
    // Unwritten pairs copy the newest one, so the open end never draws a triangle to a stale position.
    const rest = r.pairs - i, pos = new Float32Array(rest * 6), uvb = new Float32Array(rest * 6), look = new Float32Array(rest * 8), col = new Float32Array(rest * 6);
    for (let k = 0; k < rest; k++) {
      pos.set([base.x, base.y, base.z, tip.x, tip.y, tip.z], k * 6);
      uvb.set([u, 0, born, u, 1, born], k * 6);
      look.set([arc.life, arc.seed, arc.power, 0, arc.life, arc.seed, arc.power, 0], k * 8);
      col.set([...arc.color, ...arc.color], k * 6);
    }
    this.#write(r.pos, first, pos); this.#write(r.uvb, first, uvb); this.#write(r.look, first, look); this.#write(r.col, first, col);
    return true;
  }
  // Convenience for a baked weapon path [{ t, base:[..], tip:[..] }] in the character's space.
  // Adds everything between t0 and t1, interpolating the character's own movement across the frame.
  sweepPath(arc, path, t0, t1, window, matrixBefore, matrixNow) {
    const span = Math.max(1e-6, window[1] - window[0]), step = span / (this.r.segments - 1), a = new THREE.Vector3(), b = new THREE.Vector3(), a2 = new THREE.Vector3(), b2 = new THREE.Vector3();
    let n = 0;
    for (let i = Math.ceil((t0 - window[0]) / step - 1e-6); ; i++) {
      const t = window[0] + i * step;
      if (t > t1 + 1e-6 || i >= this.r.segments) break;
      if (i < 0 || i !== arc.used) continue;                // each sample exactly once
      const p = samplePath(path, t), k = t1 > t0 ? (t - t0) / (t1 - t0) : 1;
      a.fromArray(p.base).applyMatrix4(matrixBefore); a2.fromArray(p.base).applyMatrix4(matrixNow); a.lerp(a2, k);
      b.fromArray(p.tip).applyMatrix4(matrixBefore); b2.fromArray(p.tip).applyMatrix4(matrixNow); b.lerp(b2, k);
      if (this.extendArc(arc, a, b, (t - window[0]) / span, t1 - t)) n++;
    }
    return n;
  }
  #write(attribute, vertex, data) {
    const start = vertex * attribute.itemSize;
    attribute.array.set(data, start);
    attribute.addUpdateRange(start, data.length); attribute.needsUpdate = true;
  }

  // --- sparks: position is computed in the shader, so the CPU only writes a spark once -----------
  #sparks(max) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const attr = (name, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.s = { max, next: 0, from: attr('aFrom', 4), vel: attr('aVel', 4), col: attr('aCol', 4) };
    this.s.from.array.fill(-1e4); g.instanceCount = max;
    const m = additive(/* glsl */`
      attribute vec4 aFrom, aVel, aCol; uniform float uTime; varying vec2 vP; varying vec3 vC; varying float vA;
      void main() {
        float t = uTime - aFrom.w, life = aVel.w; vA = t / life; vP = position.xy; vC = aCol.rgb;
        if (t < 0. || vA > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
        const float drag = 3.2; float e = exp(-drag * t);
        vec3 p = aFrom.xyz + aVel.xyz * (1. - e) / drag + vec3(0., -4.9 * t * t, 0.);
        vec3 v = aVel.xyz * e + vec3(0., -9.8 * t, 0.);
        vec4 c = viewMatrix * vec4(p, 1.); vec3 d = (viewMatrix * vec4(v, 0.)).xyz;
        vec2 along = length(d.xy) > 1e-4 ? normalize(d.xy) : vec2(0., 1.);
        float w = aCol.w * (1. - vA), l = w + length(d.xy) * .018;       // stretched along its motion
        c.xy += along * position.y * l + vec2(-along.y, along.x) * position.x * w;
        gl_Position = projectionMatrix * c;
      }`, /* glsl */`
      varying vec2 vP; varying vec3 vC; varying float vA;
      void main() { float a = (1. - smoothstep(.2, 1., abs(vP.x))) * (1. - smoothstep(.3, 1., abs(vP.y))) * (1. - vA);
        vec3 hue = vC / max(vC.r, max(vC.g, vC.b)); gl_FragColor = vec4(mix(hue, vec3(1.), .6 * (1. - vA)), a);
        #include <colorspace_fragment>
      }`, { uTime: this.time });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 11; this.group.add(mesh);
  }
  // Sparks leave along the blade's travel direction; a symmetric burst looks like an explosion, not a cut.
  spark(point, dir, count, { color = [1.7, 0.75, 0.25], speed = 7, spread = 0.55, size = 0.016, life = 0.42 } = {}) {
    const s = this.s, d = new THREE.Vector3().copy(dir).normalize(), v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const k = s.next; s.next = (k + 1) % s.max;
      v.set(Math.random() - 0.5, Math.random() - 0.35, Math.random() - 0.5).multiplyScalar(2 * spread).add(d).normalize().multiplyScalar(speed * (0.35 + Math.random() * 0.9));
      s.from.setXYZW(k, point.x, point.y, point.z, this.time.value);
      s.vel.setXYZW(k, v.x, v.y, v.z, life * (0.5 + Math.random() * 0.8));
      s.col.setXYZW(k, color[0], color[1], color[2], size * (0.6 + Math.random() * 0.8));
      for (const a of [s.from, s.vel, s.col]) { a.addUpdateRange(k * 4, 4); a.needsUpdate = true; }
    }
  }

  // --- cut marks: a thin line across the target, facing the camera, for the instant of the hit ----
  #marks(max) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const attr = (name, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.m = { max, next: 0, at: attr('aAt', 4), dir: attr('aDir', 4), col: attr('aCol', 4) };
    this.m.at.array.fill(-1e4); g.instanceCount = max;
    const m = additive(/* glsl */`
      attribute vec4 aAt, aDir, aCol; uniform float uTime; varying vec2 vP; varying vec3 vC; varying float vA;
      void main() { vA = (uTime - aAt.w) / aCol.w; vP = position.xy; vC = aCol.rgb;
        if (vA < 0. || vA > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec4 c = viewMatrix * vec4(aAt.xyz, 1.); vec2 d = (viewMatrix * vec4(aDir.xyz, 0.)).xy; d = length(d) > 1e-4 ? normalize(d) : vec2(1., 0.);
        float grow = 1. - pow(1. - min(1., vA * 5.), 3.);
        c.xy += d * position.x * aDir.w * grow + vec2(-d.y, d.x) * position.y * .035 * (1. - vA); c.z += .35;
        gl_Position = projectionMatrix * c; }`, /* glsl */`
      varying vec2 vP; varying vec3 vC; varying float vA;
      void main() { float taper = 1. - abs(vP.x); float a = smoothstep(0., .5, taper) * (1. - smoothstep(taper * .6, taper + .02, abs(vP.y))) * (1. - vA);
        gl_FragColor = vec4(mix(vC / max(vC.r, max(vC.g, vC.b)), vec3(1.), .8), a);
        #include <colorspace_fragment>
      }`, { uTime: this.time });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 12; this.group.add(mesh);
  }
  mark(point, dir, { color = [0.9, 1.1, 1.5], half = 0.55, life = 0.16 } = {}) {
    const k = this.m.next; this.m.next = (k + 1) % this.m.max;
    this.m.at.setXYZW(k, point.x, point.y, point.z, this.time.value);
    this.m.dir.setXYZW(k, dir.x, dir.y, dir.z, half); this.m.col.setXYZW(k, ...color, life);
    for (const a of [this.m.at, this.m.dir, this.m.col]) { a.addUpdateRange(k * 4, 4); a.needsUpdate = true; }
  }

  // Everything a hit shows, scaled by one row of HITS.
  impact(point, dir, row, { color = [0.74, 1, 1.5], sparkColor } = {}) {
    this.spark(point, dir, row.sparks, sparkColor ? { color: sparkColor } : {});
    this.mark(point, dir, { color, half: row.slashes > 1 ? 0.85 : 0.55 });
    if (row.slashes > 1) this.mark(point, new THREE.Vector3(-dir.x, dir.y || 0.7, -dir.z), { color, half: 0.6 });
    this.light.position.copy(point); this.light.color.setRGB(...color.map((c) => Math.min(1, c)));
    this.lightPeak = 4 * row.flash * this.flashScale; this.lightLeft = 1;
  }
  dispose() { this.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); this.group.removeFromParent(); }
}

export function samplePath(path, t) {
  let lo = 0, hi = path.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (path[m].t <= t) lo = m; else hi = m; }
  const a = path[lo], b = path[hi], k = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0;
  const mix = (p, q) => p.map((v, i) => v + (q[i] - v) * k);
  return { base: mix(a.base, b.base), tip: mix(a.tip, b.tip) };
}
