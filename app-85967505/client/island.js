// 島: Blender で組み立てて光を焼いた形（world.bin）を読み、1つの材質で描く
import * as THREE from 'three'; import { GLSL, SunLight, makeSky, SUN, SUN_COLOR } from './light.js'; import { ProbeGrid } from '../kit/baked-light.js'; import { unsqueeze } from '../kit/squeeze.js';
const TYPES = { pos: [Int16Array, 4, false], nor: [Int8Array, 4, true], uv: [Int16Array, 2, false], uv1: [Uint16Array, 2, true], tint: [Uint8Array, 4, true], info: [Uint8Array, 4, false] };
const ATTR = { pos: 'position', nor: 'normal', uv: 'uv', uv1: 'uv1', tint: 'tint', info: 'info' };

const VERT = `in vec2 uv1; in vec4 tint, info; uniform float uTime; out vec3 vP, vN; out vec2 vU, vL; out vec4 vT; flat out vec3 vI;
void main() { vec3 p = position; vI = info.xyz; vT = vec4(tint.rgb * 2., tint.a); vU = uv / 1024.; vL = uv1; vN = normal; vec4 w = modelMatrix * vec4(p, 1.);
  if (info.z == 3.) w.xz += sin(uTime * 3.1 + w.xz * 1.7) * .07; if (info.z == 4.) w.xyz += vec3(sin(uTime * 1.3 + w.x * .6 + w.z * .4), sin(uTime * 2.1 + w.x * 1.7) * .4, cos(uTime * 1.1 + w.z * .7)) * .035;
  vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG = `${GLSL}
uniform highp sampler2DArray uAlb, uSrf; uniform sampler2D uLm, uSky; uniform float uLmW, uTime, uDetail, uLay[24]; in vec3 vP, vN; in vec2 vU, vL; in vec4 vT; flat in vec3 vI; out vec4 o;
void main() {
  vec3 n0 = normalize(vN), eye = normalize(cameraPosition - vP); if (vI.z == 4. && dot(n0, eye) < 0.) n0 = -n0;
  vec3 at = vec3(vU.x, -vU.y, vI.x), a = texture(uAlb, at).rgb, s = texture(uSrf, at).rgb; float mixK = vT.a;
  if (mixK > .004) { vec3 a2p = vec3(vP.x, vP.z, vI.y); a2p.xy /= uLay[int(vI.y)]; vec3 b = texture(uAlb, a2p).rgb, t = texture(uSrf, a2p).rgb; float k = smoothstep(.34, .66, mixK + (dot(a, vec3(.5)) - dot(b, vec3(.5))) * -.55); a = mix(a, b, k); s = mix(s, t, k); }
  vec3 n = n0; float dist = length(cameraPosition - vP);
  if (uDetail > .5 && dist < 60.) {
    vec3 dp1 = dFdx(vP), dp2 = dFdy(vP); vec2 d1 = dFdx(vU), d2 = dFdy(vU); vec3 p2 = cross(dp2, n0), p1 = cross(n0, dp1), T = p2 * d1.x + p1 * d2.x, B = p2 * d1.y + p1 * d2.y; float im = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12)); vec2 q = (s.xy - .5) * 2. * (1. - smoothstep(30., 60., dist));
    n = normalize(T * im * q.x + B * im * q.y + n0 * sqrt(max(.05, 1. - dot(q, q))));
  }
  vec3 alb = a * pow(vT.rgb, vec3(2.2)); float rough = s.z; vec3 lm = texture(uLm, vec2(vL.x, 1. - vL.y)).rgb * uLmW; lm *= .84 + .16 * dot(n, n0) + .5 * (dot(n, n0) - 1.);
  if (vI.z == 3.) lm = max(lm, vec3(.2, .22, .27)); if (vI.z == 2.) { vec2 w = vP.xz * 5.; n = normalize(vec3(sin(w.x + uTime * 2.) + sin(w.y * 1.7 - uTime * 2.6), 14., cos(w.y + uTime * 1.7) + sin(w.x * 1.3 + uTime * 3.1))); rough = .05; alb = vec3(.05, .16, .17); }
  float nl = dot(n, uSunD), g = dot(n0, uSunD), sun = 0.; if (g > -.05) sun = max(nl, 0.) * smoothstep(-.02, .1, g) * sunVis(vP, n0, 1.6) * dynVis(vP, n0); if (vI.z == 4.) sun = max(sun, .35 * smoothstep(.5, -.6, g) * sunVis(vP - n0 * .3, -n0, 2.));
  vec3 c = alb * (lm + uSunC * sun);
  vec3 h = normalize(uSunD + eye); float nh = max(dot(n, h), 0.), a2 = rough * rough; a2 *= a2; float D = a2 / (3.1416 * pow(nh * nh * (a2 - 1.) + 1., 2.)), F = .04 + .96 * pow(1. - max(dot(eye, h), 0.), 5.); c += uSunC * 3.1416 * sun * min(D, 40.) * F * .25 * (1. - rough * .5);
  float gl = 1. - rough; if (gl > .28) { vec3 r = reflect(-eye, n); r.y = abs(r.y); float fr = .04 + .96 * pow(1. - max(dot(n, eye), 0.), 5.); float occ = clamp(dot(lm, vec3(1.2)), 0., 1.); c += textureLod(uSky, vec2(atan(r.x, -r.z) / 6.2832 + .5, asin(clamp(r.y, -1., 1.)) / 3.1416 + .5), rough * 7.).rgb * fr * gl * gl * occ; }
  if (vI.z == 1.) c = pow(vT.rgb, vec3(2.2)) * 2.6;
  o = vec4(haze(c, vP, cameraPosition), 1.);
}`;

const image = async (buf) => createImageBitmap(new Blob([buf], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
async function arrayTexture(buf, srgb, n, pause) { // 細かい方は2列に並んでいる
  const im = await image(buf), cols = im.height >= n * im.width ? 1 : 2, s = im.width / cols, c = document.createElement('canvas'), x = (c.width = s, c.height = s, c.getContext('2d', { willReadFrequently: true })), data = new Uint8Array(s * s * 4 * n);
  for (let i = 0; i < n; i++) { x.drawImage(im, -(i % cols) * s, -Math.floor(i / cols) * s); data.set(x.getImageData(0, 0, s, s).data, i * s * s * 4); await pause?.(); } im.close();
  const lin = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4), avg = Array.from({ length: 24 }, (_, i) => { if (i >= n) return 1; let k = 0, c = 0; for (let j = i * s * s * 4, e = j + s * s * 4; j < e; j += 4 * 37) { k += lin(data[j]) + lin(data[j + 1]) + lin(data[j + 2]); c += 3; } return k / c; });
  const t = new THREE.DataArrayTexture(data, s, s, n); t.userData.avg = avg; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export class Island {
  constructor(renderer) { this.renderer = renderer; this.sun = new SunLight(renderer); this.group = new THREE.Group(); this.group.name = 'island'; this.w = new THREE.Color(); this.s = new Float32Array(18); this.p = new THREE.Vector3(); }
  // get(名前) → ArrayBuffer。world.json world.bin albedo.webp surface.webp lightmap.webp probes.bin
  async load(get, step = () => {}) {
    const [mj, bin, alb, srf, lm, pb] = await Promise.all(['world.json', 'world.bin', 'albedo.webp', 'surface.webp', 'lightmap.webp', 'probes.bin'].map(get)), meta = JSON.parse(new TextDecoder().decode(mj)); this.meta = meta; step(0.1);
    const n = meta.layers.length, [ta, ts, li] = await Promise.all([arrayTexture(alb, true, n), arrayTexture(srf, false, n), image(lm)]); step(0.5);
    const tl = new THREE.Texture(li); tl.colorSpace = THREE.SRGBColorSpace; tl.flipY = false; tl.generateMipmaps = false; tl.minFilter = THREE.LinearFilter; tl.needsUpdate = true;
    this.sky = makeSky(this.renderer, this.sun); this.probes = new ProbeGrid(meta, new Uint8Array(pb));
    this.uniforms = { ...this.sun.uniforms, uAlb: { value: ta }, uSrf: { value: ts }, uLm: { value: tl }, uLmW: { value: meta.lightmap.white }, uSky: { value: this.sky.texture }, uDetail: { value: 1 }, uAvg: { value: ta.userData.avg }, uLay: { value: Array.from({ length: 24 }, (_, i) => meta.layers[i]?.m ?? 1) } };
    this.material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG });
    const near = new THREE.Group();
    for (const c of meta.chunks) {
      const g = new THREE.BufferGeometry(); for (const [k, [T, size, norm]] of Object.entries(TYPES)) { const [at, count] = c.at[k]; g.setAttribute(ATTR[k], new THREE.BufferAttribute(unsqueeze(new Uint8Array(bin, at, count * T.BYTES_PER_ELEMENT), T, size), size, norm)); }
      g.setIndex(new THREE.BufferAttribute(unsqueeze(new Uint8Array(bin, c.at.idx[0], c.at.idx[1] * (c.wide ? 4 : 2)), c.wide ? Uint32Array : Uint16Array, 1), 1)); const lo = new THREE.Vector3(...c.min).multiplyScalar(c.scale), hi = new THREE.Vector3(...c.max).multiplyScalar(c.scale); g.boundingBox = new THREE.Box3(lo, hi); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(g, this.material); m.scale.setScalar(1 / c.scale); m.updateMatrix(); m.matrixAutoUpdate = false; (c.far ? this.group : near).add(m); if (c.far) m.renderOrder = 5;
    }
    this.group.add(near); this.near = near; this.group.add(this.#sea(), this.sky.dome); this.sun.bakeStatic(near); step(1); return this;
  }
  #sea() {
    const g = new THREE.CircleGeometry(690, 96).rotateX(-Math.PI / 2), m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...this.sun.uniforms, uSky: { value: this.sky.texture } }, vertexShader: 'out vec3 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `${GLSL} uniform sampler2D uSky; uniform float uTime; in vec3 vP; out vec4 o;
      vec2 wv(vec2 p, vec2 d, float k, float s) { float f = dot(p, d) * k + uTime * s; return d * cos(f + sin(dot(p, d.yx) * k * .7)) ; }
      void main() { vec3 e = cameraPosition - vP; float dist = length(e); e /= dist; vec2 p = vP.xz, s = wv(p, vec2(.8, .6), .21, .9) * .5 + wv(p, vec2(-.5, .86), .37, 1.2) * .45 + wv(p, vec2(.95, -.3), .71, 1.7) * .4 + wv(p, vec2(.2, .98), 1.3, 2.3) * .3 + wv(p, vec2(-.9, -.43), 2.3, 3.1) * .22; float k = .13 * exp(-dist * .0045) + .012; vec3 n = normalize(vec3(-s.x * k, 1., -s.y * k)), r = reflect(-e, n); r.y = abs(r.y);
        float f = .02 + .98 * pow(1. - max(dot(n, e), 0.), 5.); vec3 c = mix(vec3(.018, .09, .105) * 1.5, textureLod(uSky, vec2(atan(r.x, -r.z) / 6.2832 + .5, asin(r.y) / 3.1416 + .5), 2.).rgb, f); float gl = pow(max(dot(normalize(uSunD + e), n), 0.), 420.); c += uSunC * gl * 9.;
        vec2 q = abs(p) - 70.; float sd = length(max(q, 0.)) + min(max(q.x, q.y), 0.), fo = smoothstep(9., 2.5, sd + s.x * 1.4 + s.y * 1.1) * (.5 + .5 * sin(sd * 1.6 - uTime * 1.3 + s.x * 2.)); c = mix(c, vec3(.75, .72, .68), clamp(fo, 0., 1.) * .5);
        o = vec4(haze(c, vP, cameraPosition), 1.); }` }), sea = new THREE.Mesh(g, m); sea.position.y = -8.6; sea.renderOrder = 6; sea.updateMatrix(); sea.matrixAutoUpdate = false; return sea;
  }
  // 小物と粒の明るさ（6方向の平均＋日なたなら太陽）
  lightAt(x, y, z, world) { const s = this.probes.sample(this.p.set(x, y, z), this.s); let r = 0, g = 0, b = 0; for (let i = 0; i < 6; i++) { const k = i === 2 ? 0.4 : 0.12; r += s[i * 3] * k; g += s[i * 3 + 1] * k; b += s[i * 3 + 2] * k; } if (world && !world.raycast(x, y, z, SUN.x, SUN.y, SUN.z, 90)) { r += SUN_COLOR.r * 0.4; g += SUN_COLOR.g * 0.4; b += SUN_COLOR.b * 0.4; } return this.w.setRGB(r, g, b); }
  // 2倍の細かさの素材。題名のあとに裏で用意し、試合中でないときに1枚ずつ差し替える
  async prepareFine(get, pause) { const n = this.meta.layers.length, out = []; for (const [f, srgb, u] of [['albedo_fine.webp', true, 'uAlb'], ['surface_fine.webp', false, 'uSrf']]) { const t = await arrayTexture(await get(f), srgb, n, pause); t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; out.push([u, t]); } this.fine = out; }
  swapFine() { const f = this.fine?.shift(); if (!f) return false; const [u, t] = f, old = this.uniforms[u].value; this.renderer.initTexture(t); this.uniforms[u].value = t; old.dispose(); this.isFine = !this.fine.length; return true; }
  setQuality(q) { this.sun.dynamic = q !== 'low'; if (this.uniforms) this.uniforms.uDetail.value = q === 'low' ? 0 : 1; }
}
