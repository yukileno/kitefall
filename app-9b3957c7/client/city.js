// 動く街の景色: 空を走る車、立体映像、探照灯、雨。どれも描画1回ずつで、動きは頂点の計算だけ
import * as THREE from 'three'; import { GLSL, SUN } from './light.js'; import { box, merge } from './props.js'; import { makeCrisp } from './stage.js';
const { sin, cos, PI, random } = Math, hex = (c) => new THREE.Color(c), NEON = ['#ff2e9a', '#19f0ff', '#a04bff', '#ffb020', '#3b78ff'];
const inst = (g, o) => { for (const [k, [n, a]] of Object.entries(o)) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(a), n)); return g; };
// 空の道: [始まり, 終わり, 速さ, 台数]
const LANES = [[[-88, 30, -130], [-88, 34, 130], 19, 12], [[-94, 36, 130], [-94, 32, -130], 23, 12], [[90, 38, 130], [90, 34, -130], 21, 12], [[130, 44, -92], [-130, 40, -92], 24, 12], [[-130, 34, 92], [130, 38, 92], 18, 12], [[-180, 62, -40], [180, 58, 60], 30, 14], [[180, 70, 10], [-180, 74, -70], 34, 14], [[30, 52, -190], [-50, 56, 190], 27, 14]];

export class City {
  constructor(map, island) {
    this.group = new THREE.Group(); this.group.name = 'city'; this.u = island.uniforms; this.time = this.u.uTime; this.#cars(); this.#holos(map); this.#beams(); this.#rain(); for (const o of this.group.children) { o.frustumCulled = false; o.matrixAutoUpdate = false; }
  }
  #cars() {
    const c = merge([box(1.5, 0.5, 3.6, '#14162a', { y: 0 }), box(1.2, 0.42, 1.7, '#0b0c18', { y: 0.42, z: -0.2 }), box(1.35, 0.1, 0.1, '#eaf6ff', { z: 1.84, glow: 3 }), box(1.35, 0.12, 0.1, '#ff2030', { z: -1.84, glow: 3 }), box(0.34, 0.08, 3.3, '#ffffff', { x: 0.62, y: -0.26, glow: -1 }), box(0.34, 0.08, 3.3, '#ffffff', { x: -0.62, y: -0.26, glow: -1 })]), g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'tint']) g.setAttribute(k, c.attributes[k]);
    const a = [], b = [], col = []; for (const [p, q, v, n] of LANES) { const L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); for (let i = 0; i < n; i++) { const e = (random() - 0.5) * 5, h = (random() - 0.5) * 3, dx = (q[2] - p[2]) / L, dz = -(q[0] - p[0]) / L, k = hex(NEON[(random() * 5) | 0]); a.push(p[0] + dx * e, p[1] + h, p[2] + dz * e, (i + random() * 0.7) / n); b.push(q[0] + dx * e, q[1] + h, q[2] + dz * e, v / L); col.push(k.r, k.g, k.b); } }
    inst(g, { aA: [4, a], aB: [4, b], aC: [3, col] }); this.carN = g.instanceCount = a.length / 4;
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, vertexShader: `in vec4 tint, aA, aB; in vec3 aC; uniform float uTime; out vec3 vC, vP; void main() { float k = fract(aA.w + uTime * aB.w); vec3 d = normalize(aB.xyz - aA.xyz), r = normalize(cross(vec3(0., 1., 0.), d)), u = cross(d, r), q = position * 1.25; vec3 w = mix(aA.xyz, aB.xyz, k) + r * q.x + u * q.y + d * q.z; vP = w; vC = tint.a < 0. ? aC * 3.4 : tint.rgb * (tint.a > 0. ? tint.a * 2.4 : .35 + .5 * max(0., dot(normal, vec3(0., 1., 0.)))); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`, fragmentShader: `${GLSL} in vec3 vC, vP; out vec4 o; void main() { o = vec4(haze(vC, vP, cameraPosition), 1.); }` });
    this.cars = new THREE.Mesh(g, m); this.group.add(this.cars);
  }
  // 立体映像: ひし形（この作品の印）と輪と、回る文字の帯
  #holos(map) {
    const P = [], K = [], U = [], at = map.visuals.find((v) => v.k === 'pillar') ?? { x: 40, y: 4.7, z: 28 }, put = (cx, cy, cz, s, col, spin) => {
      const k = hex(col), add = (v, uv, kind) => { for (const [i, p] of v.entries()) { P.push(cx, cy, cz, s); K.push(...p, kind); U.push(...uv[i], spin, k.getHex()); } };
      const V = [[0, 1.5, 0], [0, -1.5, 0]], R = [[0.95, 0, 0], [0, 0, 0.95], [-0.95, 0, 0], [0, 0, -0.95]]; for (let i = 0; i < 4; i++) for (const t of [0, 1]) { const a = R[i], b = R[(i + 1) % 4]; add(t ? [V[1], b, a] : [V[0], a, b], [[0.5, 1], [0, 0], [1, 0]], 0); }
      const n = 40, rim = (r, y, h, kind, rep) => { for (let i = 0; i < n; i++) { const a = (i / n) * 2 * PI, b = ((i + 1) / n) * 2 * PI, p = (t, q) => [sin(t) * r, y + q, cos(t) * r], u0 = (i / n) * rep, u1 = ((i + 1) / n) * rep; add([p(a, 0), p(b, 0), p(b, h), p(a, 0), p(b, h), p(a, h)], [[u0, 0], [u1, 0], [u1, 1], [u0, 0], [u1, 1], [u0, 1]], kind); } }; rim(1.75, -0.32, 0.62, 1, 3); rim(1.45, 1.1, 0.04, 2, 1); rim(1.45, -1.14, 0.04, 2, 1); rim(2.2, 0.55, 0.03, 3, 1); rim(2.2, -0.6, 0.03, 3, 1);
    };
    put(at.x, at.y + 5.4, at.z, 1.45, '#19f0ff', 0.5); put(0, 47, 4, 8.5, '#ff2e9a', 0.16); put(-42, 46, -50, 3.2, '#8dff3a', 0.3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((P.length / 4) * 3), 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(P, 4)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 4)); g.setAttribute('aU', new THREE.Float32BufferAttribute(U, 4));
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: `in vec4 aP, aK, aU; uniform float uTime; out vec3 vU, vC, vP; void main() { float k = aK.w, t = uTime * aU.z * (k == 1. ? -1. : k == 3. ? 1.7 : 1.), c = cos(t), s = sin(t); vec3 p = aK.xyz; p.xz = mat2(c, s, -s, c) * p.xz; if (k == 3.) { float a = .35; p.yz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.yz; } p = p * aP.w + aP.xyz + vec3(0., sin(uTime * .7 + aP.x) * .12 * aP.w, 0.); vU = vec3(aU.xy, k); int h = int(aU.w); vC = pow(vec3(float(h >> 16), float((h >> 8) & 255), float(h & 255)) / 255., vec3(1.6)); vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: `uniform highp sampler2DArray uAlb; uniform float uTime; in vec3 vU, vC, vP; out vec4 o; void main() { float scan = .72 + .28 * sin(vP.y * 9. - uTime * 5.), a; vec3 c = vC; if (vU.z < .5) { vec2 e = vU.xy; float d = min(min(e.y, 1. - e.y), 1. - abs(e.x - .5) * 2. / max(.02, 1. - e.y)); a = .1 + .9 * smoothstep(.07, .0, d) + .25 * step(.5, fract(e.y * 9. - uTime * .6)) * .5; } else if (vU.z < 1.5) { vec2 q = vec2(.512 + .476 * fract(vU.x), 1. - .117 - vU.y * 0. + 0.); q.y = 1. - (.008 + .109 * vU.y); float v = textureLod(uAlb, vec3(q, 22.), 0.).r; a = .07 + v * 1.9; c = mix(vec3(1., .25, .75), c, .4) * 1.1; } else a = .9; o = vec4(c * a * scan * 1.25, 1.); }` });
    this.holo = new THREE.Mesh(g, m); this.holo.renderOrder = 12; this.group.add(this.holo);
  }
  // 探照灯: 遠くのビルから空へ伸び、ゆっくり振れる
  #beams() {
    const v = [], a = [], n = 10; [[-118, 30, -60, 0], [112, 34, -96, 1.6], [104, 28, 110, 3.1], [-104, 32, 104, 4.4], [20, 40, -210, 2.2]].forEach(([x, y, z, ph], k) => { for (let i = 0; i < n; i++) { const p = (i / n) * 2 * PI, q = ((i + 1) / n) * 2 * PI; for (const [an, h] of [[p, 0], [q, 0], [q, 1], [p, 0], [q, 1], [p, 1]]) { v.push(sin(an), h, cos(an)); a.push(x, y, z, ph + k * 0.01); } } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(a, 4));
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'in vec4 aA; uniform float uTime; out float vH; out vec3 vN, vE; void main() { float h = position.y, r = 1.2 + h * 13., a = .34 * sin(uTime * .21 + aA.w), b = .34 * cos(uTime * .17 + aA.w * 1.7); vec3 d = normalize(vec3(a, 1., b)), x = normalize(cross(d, vec3(0., 0., 1.))), z = cross(x, d); vec3 w = aA.xyz + d * h * 210. + (x * position.x + z * position.z) * r; vH = h; vN = x * position.x + z * position.z; vE = cameraPosition - w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }',
      fragmentShader: 'in float vH; in vec3 vN, vE; out vec4 o; void main() { float f = abs(dot(normalize(vN), normalize(vE))); o = vec4(vec3(.35, .55, 1.) * pow(f, 2.5) * pow(1. - vH, 1.6) * .12, 1.); }' });
    this.beams = new THREE.Mesh(g, m); this.beams.renderOrder = 11; this.group.add(this.beams);
  }
  // 雨: カメラのまわりの箱の中をくり返し落ちる。月の影の図で屋根の下を調べるので、落ちる向きは月の光と同じにしてある
  #rain() {
    const n = (this.rainMax = 1500), a = []; for (let i = 0; i < n; i++) a.push(random(), random(), random(), 0.7 + random() * 0.6); const g = inst(new THREE.InstancedBufferGeometry(), { aR: [4, a] }); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
    const d = SUN.clone().negate(), m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: `in vec4 aR; uniform float uTime; uniform mat4 uSunM; uniform highp sampler2DShadow uSunT; out float vA; const vec3 B = vec3(26., 17., 26.), D = vec3(${d.x.toFixed(4)}, ${d.y.toFixed(4)}, ${d.z.toFixed(4)});
      void main() { vec3 c = cameraPosition + vec3(0., 2., 0.), p = c + mod(aR.xyz * B + D * uTime * 21. * aR.w - c, B) - B * .5; vec3 s = (uSunM * vec4(p, 1.)).xyz; float v = all(lessThan(abs(s - .5), vec3(.5))) ? texture(uSunT, vec3(s.xy, s.z - .001)) : 1.; vec3 e = p - cameraPosition; float l = length(e); if (v < .5 || l < .7) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec3 x = normalize(cross(D, e)) * (.0035 + l * .0006), w = p + D * position.y * (.5 * aR.w) + x * position.x; vA = (.3 + .7 * position.y) * smoothstep(13., 5., l) * smoothstep(.7, 1.6, l); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`, fragmentShader: 'in float vA; out vec4 o; void main() { o = vec4(vec3(.42, .55, .95) * vA * .34, 1.); }' });
    this.rain = new THREE.Mesh(g, m); this.rain.renderOrder = 13; this.group.add(this.rain);
  }
  setQuality(q) { const k = q === 'low' ? 0.3 : q === 'medium' ? 0.6 : 1; this.rain.geometry.instanceCount = (this.rainMax * k) | 0; this.beams.visible = q !== 'low'; void makeCrisp; }
}
