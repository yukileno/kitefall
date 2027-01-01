// 小物の形を箱と筒から作り、色と陰を頂点に焼き込んで1つにまとめる。落ちている物と技の道具で使う
import * as THREE from 'three'; import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), M = new THREE.Matrix4();
const paint = (g, color, glow = 0) => { const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b, glow], i * 4); g.setAttribute('tint', new THREE.BufferAttribute(a, 4)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
export const part = (g, color, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, sx = 1, sy = 1, sz = 1, glow = 0 } = {}) => paint(g.applyMatrix4(M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(s * sx, s * sy, s * sz))), color, glow);
export const box = (w, h, d, color, o) => part(chamfer(w, h, d), color, o);
export const cyl = (r, h, color, o = {}) => part(new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.n ?? 14), color, o);
export const merge = (list) => mergeGeometries(list);
// 角を少し落とした箱。光が角で光って見える
function chamfer(w, h, d) { const b = Math.min(w, h, d) * 0.16, s = new THREE.Shape(), a = w / 2 - b, c = h / 2 - b; s.moveTo(-a, -c); s.lineTo(a, -c); s.lineTo(a, c); s.lineTo(-a, c); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 1, steps: 1, curveSegments: 1 }); g.translate(0, 0, -(d - 2 * b) / 2); return g; }
// 光: 場所ごとの明るさ（uLight または iLight）× 向きの陰。ライトを足さないので安い
export function propMaterial({ instanced = false, side = THREE.FrontSide } = {}) {
  return new THREE.ShaderMaterial({ side, uniforms: { uLight: { value: new THREE.Color(1, 1, 1) }, uGlow: { value: 1 } }, vertexShader: `attribute vec4 tint; ${instanced ? 'attribute vec3 iLight; attribute vec3 iTint;' : 'uniform vec3 uLight;'} varying vec3 vN, vC, vL, vV; varying float vG;
    void main() { mat4 m = modelMatrix; ${instanced ? 'm = m * instanceMatrix; vL = iLight; vC = tint.rgb * iTint;' : 'vL = uLight; vC = tint.rgb;'} vN = normalize(mat3(m) * normal); vG = tint.a; vec4 w = m * vec4(position, 1.); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uGlow; varying vec3 vN, vC, vL, vV; varying float vG; void main() { vec3 n = normalize(vN), v = normalize(vV), s = normalize(vec3(-.62, .52, .58)); float up = n.y * .5 + .5; vec3 amb = mix(vec3(.62, .56, .5), vec3(.82, .92, 1.08), up); float d = max(0., dot(n, s)), sp = pow(max(0., dot(n, normalize(s + v))), 28.) * .5, rim = pow(1. - max(0., dot(n, v)), 3.) * .16;
      gl_FragColor = vec4(vC * vL * (amb * .75 + vec3(1.5, 1.18, .8) * d) + (sp + rim) * vL + vC * vG * uGlow * 2.2, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
}
// 一枚の描画で同じ形をたくさん出す
export class Crowd {
  constructor(geometry, max, parent) { const g = geometry.clone(); this.max = max; this.light = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3); this.tint = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3); g.setAttribute('iLight', this.light); g.setAttribute('iTint', this.tint); this.mesh = new THREE.InstancedMesh(g, CROWD ??= propMaterial({ instanced: true }), max); this.mesh.frustumCulled = false; this.mesh.count = 0; parent.add(this.mesh); this.n = 0; }
  begin() { this.n = 0; }
  add(m, light, tint) { if (this.n >= this.max) return; this.mesh.setMatrixAt(this.n, m); this.light.setXYZ(this.n, light.r, light.g, light.b); if (tint) this.tint.setXYZ(this.n, tint.r, tint.g, tint.b); this.n++; }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = this.light.needsUpdate = this.tint.needsUpdate = true; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}
let CROWD = null;

// ---------------------------------------------------------------- 形
const D = '#2b333f', G = '#59636f', L = '#c9ced2', W = '#e9e4d8';
export const SHAPES = {
  light: () => merge([box(0.3, 0.17, 0.2, '#b77a2c', { y: 0.09 }), box(0.31, 0.035, 0.21, D, { y: 0.17 }), box(0.06, 0.1, 0.215, W, { y: 0.09 }), cyl(0.016, 0.08, '#e6c26a', { x: -0.08, y: 0.2, n: 8 }), cyl(0.016, 0.08, '#e6c26a', { x: -0.03, y: 0.2, n: 8 }), cyl(0.016, 0.08, '#e6c26a', { x: 0.03, y: 0.2, n: 8 })]),
  heavy: () => merge([box(0.32, 0.2, 0.22, '#2f8074', { y: 0.1 }), box(0.33, 0.04, 0.23, D, { y: 0.2 }), box(0.07, 0.12, 0.235, W, { y: 0.1 }), cyl(0.022, 0.1, '#cfd6d4', { x: -0.07, y: 0.24, n: 8 }), cyl(0.022, 0.1, '#cfd6d4', { x: 0.02, y: 0.24, n: 8 })]),
  shell: () => merge([box(0.28, 0.17, 0.2, '#a83c2b', { y: 0.09 }), box(0.29, 0.03, 0.21, D, { y: 0.02 }), ...[-0.08, 0, 0.08].map((x) => cyl(0.026, 0.09, '#d65842', { x, y: 0.2, n: 10 })), ...[-0.08, 0, 0.08].map((x) => cyl(0.027, 0.03, '#d9b25a', { x, y: 0.18, n: 10 }))]),
  cell: () => merge([cyl(0.05, 0.2, '#74cdf5', { y: 0.06, rz: Math.PI / 2, glow: 0.45 }), cyl(0.056, 0.035, D, { x: -0.1, y: 0.06, rz: Math.PI / 2 }), cyl(0.056, 0.035, D, { x: 0.1, y: 0.06, rz: Math.PI / 2 }), cyl(0.05, 0.2, '#74cdf5', { y: 0.06, z: 0.13, rz: Math.PI / 2, glow: 0.45 }), cyl(0.056, 0.035, D, { x: -0.1, y: 0.06, z: 0.13, rz: Math.PI / 2 }), cyl(0.056, 0.035, D, { x: 0.1, y: 0.06, z: 0.13, rz: Math.PI / 2 })]),
  battery: () => merge([box(0.2, 0.3, 0.12, G, { y: 0.15 }), box(0.13, 0.2, 0.13, '#59b8ff', { y: 0.16, glow: 0.7 }), box(0.21, 0.04, 0.13, D, { y: 0.02 }), box(0.21, 0.04, 0.13, D, { y: 0.29 }), box(0.09, 0.05, 0.06, D, { y: 0.33 })]),
  spray: () => merge([cyl(0.045, 0.2, W, { y: 0.1 }), cyl(0.046, 0.05, '#5bb86a', { y: 0.11 }), cyl(0.028, 0.05, D, { y: 0.225 }), box(0.05, 0.03, 0.03, D, { x: 0.02, y: 0.25 })]),
  kit: () => merge([box(0.36, 0.24, 0.15, W, { y: 0.12 }), box(0.37, 0.05, 0.16, '#5bb86a', { y: 0.12 }), box(0.05, 0.14, 0.17, '#5bb86a', { y: 0.12 }), box(0.14, 0.03, 0.03, D, { y: 0.27 }), box(0.03, 0.05, 0.03, D, { x: -0.06, y: 0.25 }), box(0.03, 0.05, 0.03, D, { x: 0.06, y: 0.25 })]),
  shield: () => merge([part(new THREE.CylinderGeometry(0.21, 0.21, 0.07, 4, 1), G, { y: 0.24, rx: Math.PI / 2, ry: 0, sy: 1 }), part(new THREE.CylinderGeometry(0.15, 0.17, 0.09, 4, 1), '#ffffff', { y: 0.24, rx: Math.PI / 2, glow: 0.55 }), box(0.3, 0.03, 0.12, D, { y: 0.015 })]),
  kite: () => { const f = (c, sx) => part(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0.3, 0, sx * 0.24, 0.06, 0.05, 0, 0.06, -0.02, 0, -0.34, 0, 0, 0.06, -0.02, sx * 0.24, 0.06, 0.05].flatMap((v) => v), 3)).setAttribute('normal', new THREE.Float32BufferAttribute(new Array(6).fill([0, 0, 1]).flat(), 3)).setAttribute('uv', new THREE.Float32BufferAttribute(new Array(12).fill(0), 2)), c, { glow: 0.35 }); return merge([f('#46dccb', 1), f('#f3efe6', -1), box(0.05, 0.06, 0.05, D, { y: 0.04, z: 0.03 }), part(new THREE.SphereGeometry(0.03, 10, 8), '#7dfff0', { y: 0.04, z: 0.07, glow: 2 })]); },
  pad: () => merge([cyl(1.25, 0.1, '#4a525c', { y: 0.05, n: 28, r2: 1.18 }), cyl(1.0, 0.06, '#d8a33f', { y: 0.1, n: 28 }), cyl(0.9, 0.07, '#2f3742', { y: 0.105, n: 28 }), ...[0, 1, 2, 3].map((i) => box(0.12, 0.05, 0.62, '#57f0dd', { x: Math.sin(i * 1.571) * 0.5, z: Math.cos(i * 1.571) * 0.5, y: 0.145, ry: i * 1.571, glow: 1.4 }))]),
  drum: () => merge([cyl(1.15, 0.22, '#5a3f34', { y: 0.11, n: 24 }), cyl(1.02, 0.05, '#ff7d5e', { y: 0.23, n: 24, glow: 0.9 }), cyl(0.72, 0.06, '#2f2723', { y: 0.24, n: 24 }), ...[0, 1, 2, 3, 4, 5].map((i) => box(0.1, 0.03, 0.55, '#f3dcc8', { x: Math.sin(i * 1.047) * 0.42, z: Math.cos(i * 1.047) * 0.42, y: 0.28, ry: i * 1.047 + 0.5 }))]),
};
