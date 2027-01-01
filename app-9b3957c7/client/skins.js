// 骨のある形（人物・手・銃）をまとめて描く。骨の行列と明かりは1枚の絵に入れ、同じ形は1回の命令で全員ぶん描く
import * as THREE from 'three'; import { GLSL } from './light.js'; import { unsqueeze } from '../kit/squeeze.js';
const TYPES = { pos: [Int16Array, 4, false, 'position'], nor: [Int8Array, 4, true, 'normal'], uv: [Int16Array, 2, false, 'uv'], col: [Uint8Array, 4, true, 'aCol'], mat: [Uint8Array, 4, false, 'aMat'], bi: [Uint8Array, 4, false, 'aBi'], bw: [Uint8Array, 4, true, 'aBw'] };
export function readMeshes(meta, bin) {
  const out = {}; for (const [name, m] of Object.entries(meta.meshes)) { const g = {}; for (const [k, [T, size, norm, attr]] of Object.entries(TYPES)) g[attr] = new THREE.BufferAttribute(unsqueeze(new Uint8Array(bin, m.at[k][0], m.at[k][1] * T.BYTES_PER_ELEMENT), T, size), size, norm); out[name] = { attrs: g, index: new THREE.BufferAttribute(unsqueeze(new Uint8Array(bin, m.at.idx[0], m.at.idx[1] * 2), Uint16Array, 1), 1), scale: m.scale, tris: m.tris }; } return out;
}
const HEAD = `uniform highp sampler2D uBones; uniform float uScale, uAdd; uniform mat3 uRoot; uniform float uHandsV; uniform int uExtra; in vec4 aCol, aMat, aBi, aBw; in float aRow; out vec3 vP, vN, vO; out vec2 vU; out vec4 vC, vPar; flat out vec4 vM, vTeam; flat out int vRow;
mat3x4 bone(float i) { int x = int(i + uAdd + .5) * 3, y = int(aRow); return mat3x4(texelFetch(uBones, ivec2(x, y), 0), texelFetch(uBones, ivec2(x + 1, y), 0), texelFetch(uBones, ivec2(x + 2, y), 0)); }
void main() { mat3x4 m = bone(aBi.x) * aBw.x; if (aBw.y > 0.) m += bone(aBi.y) * aBw.y; if (aBw.z > 0.) m += bone(aBi.z) * aBw.z; if (aBw.w > 0.) m += bone(aBi.w) * aBw.w;
  vec4 p = vec4(position / uScale, 1.); vO = p.xyz; vP = uRoot * (p * m); vN = uRoot * (vec4(normal, 0.) * m); vU = uv / 1024.; vC = aCol; vM = aMat; vRow = int(aRow); vTeam = texelFetch(uBones, ivec2(uExtra + 6, vRow), 0); vPar = texelFetch(uBones, ivec2(uExtra + 7, vRow), 0);`;
const VERT = `${HEAD} gl_Position = projectionMatrix * viewMatrix * vec4(uHandsV > .5 ? vP * uRoot : vP, 1.); }`;
const NOISE = `float h3(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); } float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
const FRAG = `${GLSL}
uniform highp sampler2D uBones; uniform int uExtra; uniform highp sampler2DArray uAlb, uSrf; uniform sampler2D uSky; uniform float uTime, uHands, uAvg[24]; in vec3 vP, vN, vO; in vec2 vU; in vec4 vC, vPar; flat in vec4 vM, vTeam; flat in int vRow; out vec4 o; ${NOISE}
vec3 pr(int i) { return texelFetch(uBones, ivec2(uExtra + i, vRow), 0).rgb; }
void main() {
  float edge = 0.; if (vPar.x > 0.) { float k = n3(vO * 26.) * .7 + n3(vO * 9.) * .3, c = vPar.x * 1.15; if (k < c) discard; edge = smoothstep(c + .12, c, k); }
  vec3 n0 = normalize(vN), e = normalize(cameraPosition - vP); if (!gl_FrontFacing) n0 = -n0; vec3 at = vec3(vU.x, -vU.y, vM.x), a = texture(uAlb, at).rgb, s = texture(uSrf, at).rgb, n = n0;
  { vec3 dp1 = dFdx(vP), dp2 = dFdy(vP); vec2 d1 = dFdx(vU), d2 = dFdy(vU); vec3 p2 = cross(dp2, n0), p1 = cross(n0, dp1), T = p2 * d1.x + p1 * d2.x, B = p2 * d1.y + p1 * d2.y; float im = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-14)); vec2 q = (s.xy - .5) * 1.05; n = normalize(T * im * q.x + B * im * q.y + n0 * sqrt(max(.05, 1. - dot(q, q)))); }
  float team = floor(mod(vM.z, 128.) + .5) / 100., metal = step(127.5, vM.z), rough = clamp(mix(vM.y / 255., s.z, .3), .06, 1.), ao = vC.a, glow = vM.w / 40.;
  float tx = dot(a, vec3(.3333)) / uAvg[int(vM.x)]; vec3 own = mix(pow(vC.rgb, vec3(2.2)), vTeam.rgb, team), alb = own * clamp(mix(1., tx, .5), .4, 1.4);
  vec3 q = n * n, amb = q.x * pr(n.x > 0. ? 0 : 1) + q.y * pr(n.y > 0. ? 2 : 3) + q.z * pr(n.z > 0. ? 4 : 5); if (uHands > .5) { float g_ = dot(amb, vec3(.3, .5, .2)); amb = mix(amb, vec3(g_), .4) * 1.5 + .06; float g2 = max(0., dot(n, normalize(e + vec3(0., .9, 0.)))); amb += (g_ * .9 + .08) * g2 * g2; ao = mix(ao, 1., .3); } amb *= mix(ao, 1., .12);
  float nl = dot(n, uSunD), g = dot(n0, uSunD), sun = 0.; if (g > -.1) sun = max(nl, 0.) * smoothstep(-.1, .15, g) * (uHands > .5 ? vPar.w : sunVis(vP, n0, 1.4) * dynVis(vP, n0)) * mix(ao, 1., .5);
  vec3 F0 = mix(vec3(.04), alb, metal), c = alb * (1. - metal * .85) * (amb + uSunC * sun), h = normalize(uSunD + e); float nh = max(dot(n, h), 0.), a2 = rough * rough; a2 *= a2; float D = a2 / (3.1416 * pow(nh * nh * (a2 - 1.) + 1., 2.)); vec3 F = F0 + (1. - F0) * pow(1. - max(dot(e, h), 0.), 5.);
  c += uSunC * 3.1416 * sun * min(D, 24.) * F * .25; vec3 r = reflect(-e, n); float fr = pow(1. - max(dot(n, e), 0.), 5.); vec3 env = textureLod(uSky, vec2(atan(r.x, -r.z) / 6.2832 + .5, asin(clamp(r.y, -1., 1.)) / 3.1416 + .5), 1. + rough * 7.).rgb * clamp(dot(amb, vec3(1.6)), .0, 1.); c += env * (F0 + (1. - F0) * fr * (1. - rough)) * mix(1. - rough * .6, 1., metal) * ao;
  c += vTeam.rgb * vTeam.a * pow(1. - max(dot(n0, e), 0.), 2.6) * (.5 + dot(amb, vec3(.6))) * 1.5; c += own * glow * (uHands > .5 ? 1.7 : 2.2); c += vec3(.5, .8, 1.) * vPar.y * (.25 + fr * 2.5) + vec3(1., .5, .3) * vPar.z * .5 + mix(vTeam.rgb, vec3(1.), .5) * edge * 5.;
  o = vec4(uHands > .5 ? c : haze(c, vP, cameraPosition), 1.);
}`;
const XRAY = `in vec3 vP, vN, vO; in vec4 vC, vPar; flat in vec4 vTeam; out vec4 o; uniform float uTime; void main() { float f = pow(1. - abs(dot(normalize(vN), normalize(cameraPosition - vP))), 1.6); o = vec4(vTeam.rgb * (.25 + f * 1.6) * (.8 + .2 * sin(gl_FragCoord.y * .9 + uTime * 9.)), .3 + f * .6); }`;

export class Skins {
  // rows = 最大人数、bones = 骨の数。uniforms は島と共通の光
  constructor(meshes, { rows, bones, shared, hands = false }) {
    this.meshes = meshes; this.rows = rows; this.bones = bones; this.w = bones * 3 + 8; this.data = new Float32Array(this.w * rows * 4); const t = (this.tex = new THREE.DataTexture(this.data, this.w, rows, THREE.RGBAFormat, THREE.FloatType)); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
    this.uniforms = { ...shared, uBones: { value: t }, uExtra: { value: bones * 3 }, uHands: { value: hands ? 1 : 0 }, uHandsV: { value: hands ? 1 : 0 }, uRoot: { value: new THREE.Matrix3() } }; this.batches = []; this.group = new THREE.Group();
  }
  #material(kind, scale, add) {
    const u = { ...this.uniforms, uScale: { value: scale }, uAdd: { value: add } };
    if (kind === 'shadow') return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, vertexShader: VERT, fragmentShader: 'in vec4 vPar; out vec4 o; void main() { if (vPar.x > .5) discard; o = vec4(1.); }', colorWrite: false, side: THREE.DoubleSide });
    if (kind === 'xray') return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, vertexShader: VERT, fragmentShader: XRAY, transparent: true, depthFunc: THREE.GreaterDepth, depthWrite: false });
    return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
  }
  // 1つの形の描画の束。add(row) で並べ、毎コマ flush する
  batch(name, kind = 'main', max = this.rows, add = 0) {
    const m = this.meshes[name]; if (!m) throw new Error(`形がない: ${name}`); const g = new THREE.InstancedBufferGeometry(); for (const [k, a] of Object.entries(m.attrs)) g.setAttribute(k, a); g.setIndex(m.index); const row = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); row.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aRow', row); g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, this.#material(kind, m.scale, add)); mesh.frustumCulled = false; mesh.visible = false; if (kind === 'shadow') mesh.layers.set(3); if (kind === 'xray') mesh.renderOrder = 20; this.group.add(mesh); const b = { mesh, row, n: 0, max }; this.batches.push(b); return b;
  }
  begin() { for (const b of this.batches) b.n = 0; }
  put(b, row) { if (b.n < b.max) b.row.array[b.n++] = row; }
  flush() { for (const b of this.batches) { b.mesh.visible = b.n > 0; b.mesh.geometry.instanceCount = b.n; if (b.n) b.row.needsUpdate = true; } this.tex.needsUpdate = true; }
  offset(row) { return row * this.w * 4; }
  // 明かり（6方向）と、部隊の色、効果の強さ
  light(row, probes) { let o = (row * this.w + this.bones * 3) * 4; for (let i = 0; i < 6; i++, o += 4) { this.data[o] = probes[i * 3]; this.data[o + 1] = probes[i * 3 + 1]; this.data[o + 2] = probes[i * 3 + 2]; } }
  team(row, c, rim = 0.3) { const o = (row * this.w + this.bones * 3 + 6) * 4; this.data[o] = c.r; this.data[o + 1] = c.g; this.data[o + 2] = c.b; this.data[o + 3] = rim; }
  par(row, fade, shield, hurt, sun) { const o = (row * this.w + this.bones * 3 + 7) * 4; this.data[o] = fade; this.data[o + 1] = shield; this.data[o + 2] = hurt; this.data[o + 3] = sun; }
  dispose() { this.tex.dispose(); for (const b of this.batches) { b.mesh.geometry.dispose(); b.mesh.material.dispose(); } this.group.removeFromParent(); }
}
