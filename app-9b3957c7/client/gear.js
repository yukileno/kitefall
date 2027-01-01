// 技の道具（索敵ドローン・光の盾・ジャンプ台の柱）と、リングの壁
import * as THREE from 'three'; import { SHAPES, propMaterial } from './props.js'; import { makeCrisp } from './stage.js';
const NOISE = 'float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }';
const add = (vs, fs, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, ...o });
export class Gear {
  constructor(game) {
    this.game = game; this.group = new THREE.Group(); game.root.add(this.group); this.map = new Map(); this.time = { value: 0 }; this.solid = propMaterial({ side: THREE.DoubleSide });
    this.kiteG = SHAPES.kite(); this.drumG = SHAPES.drum(); this.wallG = new THREE.PlaneGeometry(3.5, 1.95, 1, 1).translate(0, 0.975, 0); this.colG = new THREE.CylinderGeometry(1.25, 0.95, 9, 24, 1, true).translate(0, 4.5, 0); this.frameG = SHAPES.light();
    // リングの壁: 立ちのぼる電気の縞
    const R = (this.ringG = new THREE.CylinderGeometry(1, 1, 1, 160, 1, true).translate(0, 0.5, 0)); this.ringM = add('varying vec2 vU; varying vec3 vW; void main() { vU = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', `uniform float uTime, uR; uniform vec2 uC; varying vec2 vU; varying vec3 vW; ${NOISE} void main() { float a = vU.x * uR * 6.283, y = vW.y; float s = n2(vec2(a * .7, y * .25 - uTime * .9)) * .6 + n2(vec2(a * 2.6, y * .7 - uTime * 2.1)) * .4; float lines = smoothstep(.62, .9, n2(vec2(a * 4., y * .35 - uTime * 1.4))); float near = 1. - smoothstep(4., 60., distance(cameraPosition, vW)); float up = exp(-max(0., y) * .055) * mix(1., .3, smoothstep(0., 2., distance(cameraPosition.xz, uC) - uR)); vec3 c = mix(vec3(.55, .05, 1.), vec3(1., .12, .6), s); gl_FragColor = vec4(c * (.32 + lines * .9) * (.75 + near * .5), (.16 + s * .3 + lines * .35) * up * mix(.12, 1., near) * (1. - smoothstep(.8, 1., vU.y)));\n#include <colorspace_fragment>\n}`, { uTime: this.time, uR: { value: 1 }, uC: { value: new THREE.Vector2() } }); this.ring = new THREE.Mesh(R, this.ringM); this.ring.frustumCulled = false; this.ring.renderOrder = 4; this.ring.visible = !game.range; this.group.add(this.ring);
  }
  #make(g) {
    const o = new THREE.Group(); this.group.add(o); const light = this.game.app.lightAt(g.x, g.y + 0.6, g.z);
    if (g.type === 'kite') { const m = new THREE.Mesh(this.kiteG, this.solid.clone()); m.material.uniforms.uLight.value = light; m.scale.setScalar(1.5); o.add(m); o.userData.kite = m; }
    else if (g.type === 'wall') {
      const u = { uTime: this.time, uHit: { value: 0 }, uLife: { value: 1 }, uGrow: { value: 0 } }, m = new THREE.Mesh(this.wallG, add('varying vec2 vU; uniform float uGrow; void main() { vU = uv; vec3 p = position; p.y *= uGrow; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }', `uniform float uTime, uHit, uLife; varying vec2 vU; ${NOISE} void main() { vec2 p = vU * vec2(7., 4.); vec2 q = vec2(p.x + p.y, p.x - p.y) * .5, f = abs(fract(q) - .5); float line = smoothstep(.44, .5, max(f.x, f.y)); vec2 e = min(vU, 1. - vU) * vec2(3.5, 1.95); float edge = 1. - smoothstep(0., .1, min(e.x, e.y)); float crack = smoothstep(.5 + uLife * .45, 1., n2(vU * 22.)) * (1. - uLife); vec3 c = mix(vec3(1., .15, .45), vec3(1., .72, .1), uLife); float a = .15 + line * .28 + edge * .8 + uHit * .4 + crack * .8; gl_FragColor = vec4(c * (1. + edge + uHit), a * (.9 + .1 * sin(uTime * 5. + vU.y * 9.)));\n#include <colorspace_fragment>\n}`, u, { blending: THREE.NormalBlending })); m.renderOrder = 5; o.add(m); o.userData.u = u; const post = new THREE.Mesh(this.frameG, this.solid.clone()); post.material.uniforms.uLight.value = light; post.scale.set(1.2, 0.8, 1); post.position.x = -1.7; const p2 = post.clone(); p2.position.x = 1.7; o.add(post, p2);
    } else {
      const m = new THREE.Mesh(this.drumG, this.solid.clone()); m.material.uniforms.uLight.value = light; const u = { uTime: this.time, uFade: { value: 1 } }, w = new THREE.Mesh(this.colG, add('varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', `uniform float uTime, uFade; varying vec2 vU; ${NOISE} void main() { float s = n2(vec2(vU.x * 14. + vU.y * 5., vU.y * 5. - uTime * 3.2)), l = smoothstep(.6, .85, n2(vec2(vU.x * 26. + vU.y * 9., vU.y * 3. - uTime * 4.4))); gl_FragColor = vec4(mix(vec3(1., .1, .5), vec3(.5, .85, 1.), l), (s * .16 + l * .3) * (1. - vU.y) * smoothstep(0., .05, vU.y) * uFade);\n#include <colorspace_fragment>\n}`, u)); w.renderOrder = 5; o.add(m, w); o.userData.u = u; o.userData.drum = m;
    }
    return o;
  }
  hit(g) { const o = this.map.get(g); if (o?.userData.u?.uHit) o.userData.u.uHit.value = 1; }
  update(dt, game) {
    this.time.value += dt; const m = game.m; for (const g of m.gear) if (!this.map.has(g)) this.map.set(g, this.#make(g));
    for (const [g, o] of this.map) {
      if (!m.gear.includes(g)) { o.traverse((x) => x.material?.dispose()); o.removeFromParent(); this.map.delete(g); continue; } o.position.set(g.x, g.y, g.z); const d = o.userData;
      if (g.type === 'kite') { d.kite.rotation.set(Math.sin(this.time.value * 2.2) * 0.12, this.time.value * (g.set ? 1.2 : 7), Math.sin(this.time.value * 1.7) * 0.14); o.position.y += g.set ? Math.sin(this.time.value * 2) * 0.08 : 0; }
      else if (g.type === 'wall') { o.rotation.y = g.yaw; d.u.uGrow.value = Math.min(1, g.t * 5); d.u.uHit.value *= Math.exp(-9 * dt); d.u.uLife.value = g.hp / g.max; }
      else { d.drum.rotation.y += dt * 4; d.u.uFade.value = Math.min(1, g.t * 4, (g.life - g.t) * 1.5); }
    }
    const r = m.ring; this.ring.position.set(r.x, -8, r.z); const rr = Math.max(0.01, r.r); this.ring.scale.set(rr, 62, rr); this.ringM.uniforms.uR.value = rr; this.ringM.uniforms.uC.value.set(r.x, r.z);
  }
  dispose() { for (const [, o] of this.map) o.traverse((x) => x.material?.dispose()); for (const g of [this.kiteG, this.drumG, this.wallG, this.colG, this.frameG, this.ringG]) g.dispose(); this.ringM.dispose(); this.solid.dispose(); this.group.removeFromParent(); void makeCrisp; }
}
