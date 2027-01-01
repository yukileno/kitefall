// 弾すじ・火花・弾痕・銃口の光。火花と命中の光は kit/slash-fx.js（剣用）を弾に合わせて使う。
import * as THREE from 'three';
import { SlashFX } from '../kit/slash-fx.js';
import { makeCrisp } from './stage.js'; import { AMMO } from '../core/weapons.js';

const NEVER = -1e4, V = () => new THREE.Vector3();
// 材質ごとの火花と粉。金属は明るく速い火花、石や土は粉が主役
const SURF = {
  metal: { sparks: 10, color: [1.7, 0.95, 0.35], speed: 8, dust: 0.3, tint: [0.75, 0.75, 0.75], hole: 0.05 },
  stone: { sparks: 3, color: [1.5, 1.2, 0.8], speed: 5, dust: 1, tint: [0.86, 0.8, 0.7], hole: 0.075 },
  wood: { sparks: 3, color: [1.4, 0.9, 0.45], speed: 4, dust: 0.8, tint: [0.72, 0.55, 0.38], hole: 0.06 },
  dirt: { sparks: 0, color: [1, 0.8, 0.5], speed: 3, dust: 1.5, tint: [0.62, 0.52, 0.38], hole: 0.07 },
  shield: { sparks: 8, color: [0.5, 1.2, 1.6], speed: 6, dust: 0, tint: [1, 1, 1], hole: 0 },
};
export const surfaceOf = (mat = '') => (/shield/.test(mat) ? 'shield' : /metal|steel|grate|paint|solar/.test(mat) ? 'metal' : /wood|plank|bark|cloth|canvas/.test(mat) ? 'wood' : /ground/.test(mat) ? 'dirt' : 'stone');

export class FX {
  constructor(scene, settings) {
    this.scene = scene; this.settings = settings; this.slash = new SlashFX(scene, { arcs: 10, segments: 48, sparks: 1400, marks: 40, flash: settings.flashes }); makeCrisp(this.slash.group); this.time = this.slash.time;
    this.slash.light.distance = 9; this.group = new THREE.Group(); scene.add(this.group); this.#tracers(260); this.#puffs(220); this.#holes(260); this.#rings(30); this.#pillars(14); this.#orbs(96); this.a = V(); this.b = V(); this.c = V(); this.q = new THREE.Quaternion(); this.m = new THREE.Matrix4();
  }
  #inst(max, attrs, vs, fs, { blending = THREE.AdditiveBlending, crisp = true, order = 9, extra = {} } = {}) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = max; const o = { max, next: 0 };
    for (const [n, k] of Object.entries(attrs)) { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); o[n] = a; }
    const mat = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending, uniforms: { uTime: this.time ?? this.slash.time, ...extra } }); const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = order; if (crisp) makeCrisp(mesh); this.group.add(mesh); o.mesh = mesh; return o;
  }
  // 弾すじ: 試合の弾の位置を毎コマ写すだけ
  #tracers(max) {
    this.tr = this.#inst(max, { aA: 4, aB: 4 }, `attribute vec4 aA, aB; varying vec2 vP; varying float vK; void main() { vP = position.xy; vK = aB.w; if (aA.w <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
      vec4 a = modelViewMatrix * vec4(aA.xyz, 1.), b = modelViewMatrix * vec4(aB.xyz, 1.); vec4 p = mix(a, b, position.y * .5 + .5); vec3 d = b.xyz - a.xyz; vec2 n = length(cross(d, a.xyz)) > 1e-5 ? normalize(cross(d, a.xyz)).xy : vec2(1., 0.); float w = aA.w * (1. + max(0., -p.z) * .018); p.xy += n * position.x * w; gl_Position = projectionMatrix * p; }`,
      `uniform float uTime; varying vec2 vP; varying float vK; void main() { float x = 1. - abs(vP.x), t = vP.y * .5 + .5; float a = pow(x, 1.6) * smoothstep(0., .9, t) * (1. - smoothstep(.96, 1., t)); vec3 c = vK < .5 ? vec3(1., .82, .12) : vK < 1.5 ? vec3(1., .2, .26) : vK < 2.5 ? vec3(.35, .8, 1.) : vK < 3.5 ? vec3(.1, 1., .75) : vK < 4.5 ? vec3(1., .2, .6) : vK < 5.5 ? .55 + .45 * cos(6.283 * (uTime * 1.4 + t * .8 + vec3(0., .33, .67))) : vK < 6.5 ? vec3(.06, .85, 1.) : vK < 7.5 ? vec3(1., .1, .55) : vK < 8.5 ? vec3(.5, 1., .1) : vec3(1., .66, .08); gl_FragColor = vec4(mix(c, vec3(1.), pow(x, 5.) * .8), a * .95);
      #include <colorspace_fragment>
      }`, { order: 8 }); this.tr.aA.array.fill(0);
  }
  // 粉・煙: 光に反応しない淡い板。世界側（低解像度側）に置く
  #puffs(max) {
    this.pu = this.#inst(max, { aA: 4, aV: 4, aC: 4 }, `attribute vec4 aA, aV, aC; uniform float uTime; varying vec2 vP; varying vec4 vC; varying float vS; void main() { float t = uTime - aA.w, u = t / aV.w; vP = position.xy; vS = aA.x * 7.1 + aA.z; if (t < 0. || u > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
      vec3 p = aA.xyz + aV.xyz * (1. - exp(-3. * t)) / 3. + vec3(0., .12 * t, 0.); vC = vec4(aC.rgb, pow(1. - u, 1.5) * min(1., t * 40.)); vec4 q = viewMatrix * vec4(p, 1.); q.xy += position.xy * aC.w * (.35 + 1.1 * sqrt(u)); gl_Position = projectionMatrix * q; }`,
      `varying vec2 vP; varying vec4 vC; varying float vS; float h(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() { float r = length(vP), a = (1. - smoothstep(.2, 1., r)) * (.45 + .75 * n(vP * 2.4 + vS)); gl_FragColor = vec4(vC.rgb, a * vC.a * .55); }`, { blending: THREE.NormalBlending, crisp: false, order: 6 }); this.pu.aA.array.fill(NEVER);
  }
  #holes(max) {
    this.ho = this.#inst(max, { aA: 4, aQ: 4, aS: 2 }, `attribute vec4 aA, aQ; attribute vec2 aS; uniform float uTime; varying vec2 vP; varying float vA; varying float vH; vec3 rot(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
      void main() { float t = uTime - aA.w; vP = position.xy; vH = aS.y; vA = 1. - smoothstep(14., 18., t); if (t < 0. || t > 18.) { gl_Position = vec4(2., 2., 2., 1.); return; } vec4 p = viewMatrix * vec4(aA.xyz + rot(aQ, vec3(position.xy * aS.x, 0.)), 1.); p.z += .012; gl_Position = projectionMatrix * p; }`,
      `varying vec2 vP; varying float vA, vH; float h(float x) { return fract(sin(x * 91.7) * 43758.5); } void main() { float r = length(vP), an = atan(vP.y, vP.x); float j = .55 + .35 * h(floor(an * 2.2) + vH); float core = 1. - smoothstep(.16, .3, r), chip = (1. - smoothstep(j * .5, j, r)) * .42; gl_FragColor = vec4(mix(vec3(.62, .57, .5), vec3(.03), core), max(core * .92, chip) * vA); }`, { blending: THREE.NormalBlending, crisp: false, order: 5 }); this.ho.aA.array.fill(NEVER);
  }
  // 地面や空中に広がる輪（着地・技・索敵）
  #rings(max) {
    this.ri = this.#inst(max, { aA: 4, aB: 4, aC: 4 }, `attribute vec4 aA, aB, aC; uniform float uTime; varying vec2 vP; varying vec4 vC; varying float vU; void main() { float t = uTime - aA.w; vU = t / aB.x; vP = position.xy; vC = aC; if (t < 0. || vU > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; } float r = mix(aB.y, aB.z, 1. - pow(1. - vU, 2.2)); vec3 p = aA.xyz + (aB.w > .5 ? vec3(position.x, 0., position.y) * r : vec3(0.)); vec4 q = viewMatrix * vec4(p, 1.); if (aB.w < .5) q.xy += position.xy * r; gl_Position = projectionMatrix * q; }`,
      `varying vec2 vP; varying vec4 vC; varying float vU; void main() { float r = length(vP); float a = smoothstep(.72 + vU * .16, .93, r) * (1. - smoothstep(.95, 1., r)) + (1. - smoothstep(0., 1., r)) * .1; gl_FragColor = vec4(vC.rgb, a * pow(1. - vU, 1.4) * vC.a);
      #include <colorspace_fragment>
      }`, { order: 7 }); this.ri.aA.array.fill(NEVER);
  }
  // 撃破した所に立つ光の柱
  #pillars(max) {
    this.pi = this.#inst(max, { aA: 4, aB: 4, aC: 4 }, `attribute vec4 aA, aB, aC; uniform float uTime; varying vec2 vP; varying vec4 vC; varying float vU; void main() { float t = uTime - aA.w; vU = t / aB.x; vP = vec2(position.x, position.y * .5 + .5); vC = aC; if (t < 0. || vU > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; } float w = aB.z * (1. - pow(vU, 1.6)) * (1. + .9 * exp(-t * 16.)); vec4 q = viewMatrix * vec4(aA.xyz + vec3(0., vP.y * aB.y * (1. - exp(-t * 14.)), 0.), 1.); q.x += position.x * w; gl_Position = projectionMatrix * q; }`,
      `varying vec2 vP; varying vec4 vC; varying float vU; void main() { float x = 1. - abs(vP.x), a = (pow(x, 3.) * .7 + smoothstep(.72, 1., x) * .9) * pow(1. - vP.y, 1.3) * pow(1. - vU, 1.2); gl_FragColor = vec4(mix(vC.rgb, vec3(1.), smoothstep(.7, 1., x) * .7), a * vC.a);
      #include <colorspace_fragment>
      }`, { order: 8 }); this.pi.aA.array.fill(NEVER);
  }
  // 倒した相手から自分へ吸いこまれる光のかけら。位置はこちらで計算する
  #orbs(max) {
    this.ob = this.#inst(max, { aA: 4, aB: 4, aC: 4 }, `attribute vec4 aA, aB, aC; varying vec2 vP; varying vec4 vC; void main() { vP = position.xy; vC = aC; if (aA.w <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; } vec4 a = modelViewMatrix * vec4(aA.xyz, 1.), b = modelViewMatrix * vec4(aB.xyz, 1.); vec2 d = a.xy - b.xy; float l = length(d); d = l > 1e-4 ? d / l : vec2(0., 1.); vec4 p = mix(b, a, position.y * .5 + .5); p.xy += (vec2(-d.y, d.x) * position.x + d * position.y) * aA.w; gl_Position = projectionMatrix * p; }`,
      `varying vec2 vP; varying vec4 vC; void main() { float r = length(vP), a = pow(max(0., 1. - r), 1.5); gl_FragColor = vec4(mix(vC.rgb, vec3(1.), smoothstep(.55, .1, r) * .8), a * vC.a);
      #include <colorspace_fragment>
      }`, { order: 9 }); this.orbs = [];
  }
  #stepOrbs(dt) {
    const { aA, aB, aC, max } = this.ob, t = this.target; let n = 0; if (!this.orbs.length && !this.orbWas) return; this.orbs = this.orbs.filter((o) => { o.t += dt; if (o.t < 0) return true; const k = Math.min(1, Math.max(0, (o.t - 0.28) / 0.55)), px = o.x, py = o.y, pz = o.z; if (k > 0 && t) { const s = 1 - Math.exp(-(3 + 22 * k * k) * dt); o.x += (t.x - o.x) * s; o.y += (t.y - 0.25 - o.y) * s; o.z += (t.z - o.z) * s; if (Math.hypot(o.x - t.x, o.y - t.y + 0.25, o.z - t.z) < 0.9 || o.t > 1.6) { this.onOrb?.(); return false; } } const f = Math.exp(-3.2 * dt); o.vx *= f; o.vy = o.vy * f - 1.2 * dt; o.vz *= f; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.bx = px; o.by = py; o.bz = pz; return true; });
    for (const o of this.orbs) { if (n >= max) break; if (o.t < 0) continue; aA.setXYZW(n, o.x, o.y, o.z, o.s); aB.setXYZW(n, o.bx ?? o.x, o.by ?? o.y, o.bz ?? o.z, 0); aC.setXYZW(n, o.c[0], o.c[1], o.c[2], 1); n++; } for (let k = n; k < this.orbWas; k++) aA.setW(k, 0); const c = Math.max(n, this.orbWas ?? 0); this.orbWas = n; if (c) for (const a of [aA, aB, aC]) { a.addUpdateRange(0, c * 4); a.needsUpdate = true; }
  }
  pillar(x, y, z, { life = 0.8, height = 9, width = 0.5, color = [0.3, 0.9, 1], power = 1 } = {}) { this.#put(this.pi, { aA: [x, y, z, this.time.value], aB: [life, height, width, 0], aC: [...color, power] }); }
  // 撃破の光。orbs = 自分へ集まるかけらを出すか
  burst(b, color, k = 1, orbs = true) {
    const q = COL.set(color), c = [q.r, q.g, q.b], hi = c.map((v) => v * 1.7 + 0.15), f = this.settings.flashes, y = b.y + 0.9; this.pillar(b.x, b.y, b.z, { height: 7 + 5 * k, width: 0.28 + 0.2 * k, color: c, power: 0.5 + 0.5 * f }); this.ring(b.x, b.y + 0.08, b.z, { from: 0.2, to: 2.4 + 2.4 * k, life: 0.55, color: c, power: 1.5 }); this.ring(b.x, y, b.z, { flat: false, from: 0.2, to: 1 + 1.1 * k, life: 0.32, color: c, power: 1.2 }); if (k > 1) this.ring(b.x, b.y + 0.1, b.z, { from: 0.1, to: 7 * k, life: 0.85, color: hi, power: 0.8 });
    this.slash.spark(this.c.set(b.x, y, b.z), this.b.set(0, 1, 0), Math.round(34 * k), { color: hi, speed: 7.5, spread: 1.3, size: 0.02, life: 0.75 }); this.slash.spark(this.c, this.b, Math.round(14 * k), { color: [1.8, 1.8, 1.9], speed: 11, spread: 1.4, size: 0.012, life: 0.4 }); this.flash(this.c, c, 5 * k);
    if (orbs) for (let i = 0; i < 9 + 5 * k && this.orbs.length < 90; i++) { const a = Math.random() * 6.283, v = 2 + Math.random() * 3; this.orbs.push({ x: b.x, y, z: b.z, vx: Math.cos(a) * v, vy: 2 + Math.random() * 3.5, vz: Math.sin(a) * v, t: -i * 0.018, s: 0.05 + Math.random() * 0.05, c }); }
  }
  // 部隊をたおした: 大きな輪と柱
  nova(b, color) { const q = COL.set(color), c = [q.r, q.g, q.b]; for (let i = 0; i < 3; i++) this.ring(b.x, b.y + 0.1 + i * 0.5, b.z, { from: 0.3, to: 9 + i * 5, life: 0.8 + i * 0.2, color: c, power: 1.6 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; this.pillar(b.x + Math.cos(a) * 2.2, b.y, b.z + Math.sin(a) * 2.2, { life: 0.9 + i * 0.06, height: 12, width: 0.22, color: c }); } this.slash.spark(this.c.set(b.x, b.y + 1, b.z), this.b.set(0, 1, 0), 70, { color: c.map((v) => v * 1.8 + 0.1), speed: 10, spread: 1.4, size: 0.024, life: 1 }); }
  // シールドが割れた: 飛び散る板のかけら
  shards(e, color) { const q = COL.set(color), c = [q.r * 1.8 + 0.1, q.g * 1.8 + 0.1, q.b * 1.8 + 0.1]; this.slash.spark(this.c.set(e.x, e.y, e.z), this.b.set(-e.dx, 0.6, -e.dz), 30, { color: c, speed: 8, spread: 1.3, size: 0.03, life: 0.7 }); this.ring(e.x, e.y, e.z, { flat: false, life: 0.45, from: 0.3, to: 2.4, color: [q.r, q.g, q.b], power: 1.4 }); }
  firework(x, y, z, color) { const q = COL.set(color), c = [q.r * 1.9 + 0.2, q.g * 1.9 + 0.2, q.b * 1.9 + 0.2]; this.slash.spark(this.c.set(x, y, z), this.b.set(0, 0.3, 0), 80, { color: c, speed: 9, spread: 3, size: 0.06, life: 1.3 }); this.ring(x, y, z, { flat: false, life: 0.5, from: 0.3, to: 3.4, color: [q.r, q.g, q.b], power: 1.2 }); }
  #put(o, rows) { const k = o.next; o.next = (k + 1) % o.max; for (const [n, v] of Object.entries(rows)) { const a = o[n]; a.array.set(v, k * a.itemSize); a.addUpdateRange(k * a.itemSize, a.itemSize); a.needsUpdate = true; } }
  puff(x, y, z, { size = 0.5, life = 0.7, vx = 0, vy = 0.3, vz = 0, color = [0.8, 0.76, 0.68] } = {}) { this.#put(this.pu, { aA: [x, y, z, this.time.value], aV: [vx, vy, vz, life], aC: [...color, size] }); }
  ring(x, y, z, { life = 0.6, from = 0.3, to = 3, flat = true, color = [0.5, 0.95, 1], power = 1 } = {}) { this.#put(this.ri, { aA: [x, y, z, this.time.value], aB: [life, from, to, flat ? 1 : 0], aC: [...color, power] }); }

  impact(e, near = true) {
    const s = SURF[surfaceOf(e.mat)], n = this.a.set(e.nx, e.ny, e.nz), k = 2 * (e.dx * e.nx + e.dy * e.ny + e.dz * e.nz), out = this.b.set(e.dx - k * e.nx, e.dy - k * e.ny, e.dz - k * e.nz).multiplyScalar(0.55).add(n).normalize(), p = this.c.set(e.x + e.nx * 0.02, e.y + e.ny * 0.02, e.z + e.nz * 0.02);
    if (near && s.sparks) this.slash.spark(p, out, s.sparks, { color: s.color, speed: s.speed, spread: 0.5, size: 0.009, life: 0.24 });
    if (s.dust) for (let i = 0; i < (near ? 2 : 1); i++) this.puff(p.x, p.y, p.z, { size: 0.24 + s.dust * 0.28 * (0.6 + Math.random() * 0.6), life: 0.45 + s.dust * 0.4, vx: e.nx * (1.2 + i * 1.6) + (Math.random() - 0.5) * 0.7, vy: e.ny * (1.2 + i * 1.6) + 0.4, vz: e.nz * (1.2 + i * 1.6) + (Math.random() - 0.5) * 0.7, color: s.tint });
    if (s.hole) { this.q.setFromUnitVectors(Z, n); this.#put(this.ho, { aA: [p.x, p.y, p.z, this.time.value], aQ: [this.q.x, this.q.y, this.q.z, this.q.w], aS: [s.hole * (0.8 + Math.random() * 0.5), Math.random() * 50] }); }
  }
  // 体に当たった: シールドは青白い破片、体は白い火花（血は出さない）
  hit(e) {
    const p = this.c.set(e.x, e.y, e.z), d = this.b.set(-e.dx, -e.dy + 0.25, -e.dz).normalize(), color = e.shield ? [0.45, 1.1, 1.7] : e.head ? [1.8, 1.3, 0.4] : [1.6, 1.3, 1.1];
    this.slash.spark(p, d, e.broke ? 46 : e.head ? 14 : 8, { color, speed: e.broke ? 7 : 4.5, spread: e.broke ? 1.2 : 0.8, size: e.broke ? 0.02 : 0.011, life: e.broke ? 0.6 : 0.26 });
    if (e.broke) { this.ring(e.x, e.y, e.z, { flat: false, life: 0.32, from: 0.25, to: 1.5, color: [0.5, 0.9, 1] }); this.flash(p, [0.4, 0.9, 1.4], 5); }
  }
  flash(p, color, power) { const s = this.slash; s.light.position.copy(p); s.light.color.setRGB(...color.map((c) => Math.min(1, c))); s.lightPeak = power * this.settings.flashes; s.lightLeft = 1; }

  // ---- 銃口
  muzzle(p, f, w, mine) {
    const am = AMMO[w.ammo].glow, lo = am.map((v) => Math.min(1, v * 0.6 + 0.1));
    const s = this.slash, big = w.pellets > 1 ? 1.5 : w.id === 'shirasagi' ? 1.4 : 1; s.spark(p, this.b.set(f.x, f.y, f.z), mine ? 3 : 4, { color: am, speed: 7 * big, spread: 0.45, size: 0.013, life: 0.11 });
    if (!mine) this.#put(this.ri, { aA: [p.x, p.y, p.z, this.time.value], aB: [0.05, 0.1 * big, 0.26 * big, 0], aC: [...lo, 2.4] }); this.flash(this.a.set(p.x + f.x * 0.4, p.y + f.y * 0.4, p.z + f.z * 0.4), lo, (mine ? 3.2 : 2.4) * big);
    if (big > 1) this.puff(p.x + f.x * 0.3, p.y + f.y * 0.3, p.z + f.z * 0.3, { size: 0.3, life: 0.5, vx: f.x * 3, vy: f.y * 3 + 0.3, vz: f.z * 3, color: [0.85, 0.82, 0.78] });
  }
  // ---- 剣のしなりをそのまま使う: 殴る・とどめ
  slashHit(e) { const d = this.b.set(e.dz, 0.35, -e.dx).normalize(), p = this.c.set(e.x, e.y, e.z); this.slash.impact(p, d, { sparks: 20, slashes: 1, flash: 0.7 }, { color: [1, 0.9, 0.7], sparkColor: [1.7, 1.1, 0.5] }); this.arc(e.x, e.y, e.z, Math.atan2(e.dx, e.dz), 0.75, [1, 0.88, 0.66], 0.6, -0.3); }
  arc(x, y, z, yaw, radius, color, tilt = 0, delay = 0, span = 2.6) { const n = 36, a = this.slash.beginArc({ color, life: 0.32, power: 1, delay: Math.max(0, delay) }), B = this.a, T = this.b; for (let i = 0; i < n; i++) { const u = i / (n - 1), an = yaw - span / 2 + u * span, c = Math.cos(tilt), s = Math.sin(tilt), dx = Math.sin(an), dz = Math.cos(an), h = Math.cos(an - yaw + 1.57); B.set(x + dx * radius * 0.55, y + h * s * radius * 0.55, z + dz * radius * 0.55); T.set(x + dx * radius * (c * 0.2 + 0.8), y + h * s * radius, z + dz * radius * (c * 0.2 + 0.8)); this.slash.extendArc(a, B, T, u, (1 - u) * 0.07); } }
  finisher(b, color, yaw) {
    const k = new THREE.Color(color), c = [k.r * 1.5 + 0.2, k.g * 1.5 + 0.2, k.b * 1.5 + 0.2], y = b.y + 0.75; this.arc(b.x, y, b.z, yaw + Math.PI, 1.5, c, 0.9, 0, 3.4); this.arc(b.x, y + 0.1, b.z, yaw + Math.PI, 1.25, c, -0.7, 0.05, 3); this.arc(b.x, y, b.z, yaw, 1.7, [1, 0.95, 0.85], 0.2, 0.09, 4);
    this.slash.impact(this.c.set(b.x, y, b.z), this.b.set(0.4, 1, 0.2), { sparks: 48, slashes: 2, flash: 1.7 }, { color: c, sparkColor: [1.6, 1.2, 0.6] }); this.ring(b.x, b.y + 0.08, b.z, { from: 0.2, to: 3.2, life: 0.5, color: c, power: 1.3 });
  }
  // 脱落: 体が光のかけらになって、データのように昇る（血は出さない）
  vanish(b) { const p = this.c.set(b.x, b.y + 0.7, b.z); this.slash.spark(p, this.b.set(0, 1, 0), 40, { color: [0.6, 1.1, 1.5], speed: 3.4, spread: 1.1, size: 0.022, life: 0.9 }); this.ring(b.x, b.y + 0.06, b.z, { from: 0.2, to: 1.8, life: 0.7, color: [0.6, 0.95, 1] }); this.#put(this.ri, { aA: [b.x, b.y + 0.8, b.z, this.time.value], aB: [0.4, 0.3, 1.5, 0], aC: [0.6, 0.95, 1, 1.2] }); }
  heal(b, shield) { const c = shield ? [0.5, 0.95, 1.6] : [0.6, 1.5, 0.7]; this.ring(b.x, b.y + 0.08, b.z, { from: 0.9, to: 0.35, life: 0.5, color: c }); this.slash.spark(this.c.set(b.x, b.y + 0.3, b.z), this.b.set(0, 1, 0), 14, { color: c, speed: 3, spread: 0.5, size: 0.012, life: 0.6 }); }
  evolve(b, color) { const k = new THREE.Color(color), c = [k.r, k.g, k.b]; for (const [y, d] of [[0.2, 0.5], [0.9, 0.6], [1.6, 0.7]]) this.ring(b.x, b.y + y, b.z, { from: 0.2, to: 1.3, life: d, color: c }); this.slash.spark(this.c.set(b.x, b.y + 1, b.z), this.b.set(0, 1, 0), 26, { color: c.map((v) => v * 1.6), speed: 4, spread: 1, size: 0.016, life: 0.6 }); }
  gust(b, color) { for (let i = 0; i < 5; i++) this.arc(b.x, b.y + 0.3 + i * 0.35, b.z, i * 1.3 + Math.random(), 1.1 + i * 0.16, color, 0.15, i * 0.045, 4.2); this.ring(b.x, b.y + 0.1, b.z, { from: 0.4, to: 5, life: 0.6, color }); }
  dash(b, d) { if (!d) return; for (let i = 0; i < 6; i++) { const u = i / 5; this.puff(b.x + d.x * u * 1.2, b.y + 0.2 + Math.random() * 0.9, b.z + d.z * u * 1.2, { size: 0.5, life: 0.5, vx: -d.x * 3, vy: 0.2, vz: -d.z * 3, color: [1, 0.45, 0.8] }); } this.slash.spark(this.c.set(b.x, b.y + 0.9, b.z), this.b.set(-d.x, 0.05, -d.z), 20, { color: [1.9, 0.35, 1.1], speed: 9, spread: 0.35, size: 0.012, life: 0.3 }); this.ring(b.x, b.y + 0.06, b.z, { from: 0.3, to: 1.7, life: 0.3, color: [1, 0.6, 0.45] }); }
  shatter(g) { const c = Math.cos(g.yaw), s = Math.sin(g.yaw); for (let i = 0; i < 7; i++) { const x = (i / 6 - 0.5) * 3.2; this.slash.spark(this.c.set(g.x + x * c, g.y + 0.5 + Math.random() * 1.2, g.z - x * s), this.b.set(0, 0.6, 0), 9, { color: [1.7, 1.1, 0.4], speed: 4, spread: 1.2, size: 0.024, life: 0.6 }); } }

  // bullets: match.bullets。自分の弾は銃口から出たように見せる
  bullets(list, me, muzzle, alpha) {
    const { aA, aB, max } = this.tr; let n = 0;
    for (const p of list) {
      if (n >= max) break; if (p.w.pellets > 1 && p.id % 2) continue; const v = Math.hypot(p.vx, p.vy, p.vz), len = Math.min(p.dist, 5.5 + v * 0.006); if (p.dist < 1.2) continue;
      const x = p.px + (p.x - p.px) * alpha, y = p.py + (p.y - p.py) * alpha, z = p.pz + (p.z - p.pz) * alpha; let ox = 0, oy = 0, oz = 0;
      if (p.muzzle) { const k = Math.max(0, 1 - p.dist / 38); ox = p.muzzle.x * k; oy = p.muzzle.y * k; oz = p.muzzle.z * k; }
      aA.setXYZW(n, x - (p.vx / v) * len + ox, y - (p.vy / v) * len + oy, z - (p.vz / v) * len + oz, (p.w.pellets > 1 ? 0.01 : 0.016) * (p.a === me && this.tint?.hot ? 1.6 : 1)); aB.setXYZW(n, x + ox, y + oy, z + oz, p.a === me ? (this.tint ? this.tint.key(p.w.ammo) : 0) : p.a.squad === me?.squad ? 2 : 1); n++;
    }
    const was = this.tr.used ?? 0; for (let k = n; k < was; k++) aA.setW(k, 0); this.tr.used = n; const c = Math.max(n, was); if (c) { aA.addUpdateRange(0, c * 4); aA.needsUpdate = true; aB.addUpdateRange(0, c * 4); aB.needsUpdate = true; }
  }
  update(dt) { this.slash.update(dt); this.#stepOrbs(dt); }
  dispose() { this.slash.dispose(); this.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); this.group.removeFromParent(); }
}
const Z = new THREE.Vector3(0, 0, 1), COL = new THREE.Color();
