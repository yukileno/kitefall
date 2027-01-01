// 光の共通部品: 夕方の太陽、空の色、かすみ、影の図。世界・人物・小物・手の全部の材質がこれを使う
import * as THREE from 'three';
export const SUN = new THREE.Vector3(-0.62, 0.52, 0.58).normalize();
export const SUN_COLOR = new THREE.Color(1, 0.78, 0.52).multiplyScalar(3.9 / Math.PI);
const ortho = (half, near, far) => new THREE.OrthographicCamera(-half, half, half, -half, near, far);
const depthTarget = (n) => { const t = new THREE.WebGLRenderTarget(n, n, { colorSpace: THREE.NoColorSpace }); t.texture.minFilter = t.texture.magFilter = THREE.NearestFilter; const d = (t.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType)); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; return t; };

export const GLSL = `
uniform mat4 uSunM, uDynM; uniform highp sampler2DShadow uSunT, uDynT; uniform vec3 uSunD, uSunC; uniform float uDynOn, uSunPx, uFog;
float sunVis(vec3 p, vec3 n, float r) {
  vec3 s = (uSunM * vec4(p + n * .05 + uSunD * .03, 1.)).xyz; float v = 1.;
  if (all(lessThan(abs(s - .5), vec3(.5)))) {
    v = 0.; float a = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) * 6.2832; mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a)) * uSunPx * r;
    v += texture(uSunT, vec3(s.xy + m * vec2(.9, .2), s.z)); v += texture(uSunT, vec3(s.xy + m * vec2(-.3, .8), s.z)); v += texture(uSunT, vec3(s.xy + m * vec2(-.7, -.6), s.z)); v += texture(uSunT, vec3(s.xy + m * vec2(.4, -.8), s.z)); v *= .25;
  }
  return v;
}
float dynVis(vec3 p, vec3 n) {
  if (uDynOn < .5) return 1.; vec3 s = (uDynM * vec4(p + n * .03 + uSunD * .03, 1.)).xyz; vec2 e = abs(s.xy - .5); if (max(e.x, e.y) > .495 || s.z > 1.) return 1.;
  float k = 1. / 2048., v = texture(uDynT, vec3(s.xy + vec2(k, k), s.z)) + texture(uDynT, vec3(s.xy + vec2(-k, k), s.z)) + texture(uDynT, vec3(s.xy + vec2(k, -k), s.z)) + texture(uDynT, vec3(s.xy - vec2(k, k), s.z));
  return mix(v * .25, 1., smoothstep(.42, .495, max(e.x, e.y)));
}
vec3 skyBase(vec3 d) {
  float y = d.y; vec3 c = mix(vec3(.10, .16, .2), vec3(.2, .27, .3), clamp((y + 1.) / .94, 0., 1.)); c = mix(c, vec3(1.02, .8, .6), smoothstep(-.06, .01, y)); c = mix(c, vec3(.74, .7, .7), smoothstep(.01, .16, y)); c = mix(c, vec3(.36, .5, .74), smoothstep(.12, .46, y)); c = mix(c, vec3(.16, .31, .62), smoothstep(.4, 1., y));
  return c * (1. + 1.5 * smoothstep(.1, 1., dot(d, uSunD)));
}
vec3 haze(vec3 c, vec3 p, vec3 eye) {
  vec3 v = p - eye; float d = length(v); vec3 r = v / max(d, .001); float k = 1. - exp(-d * uFog * mix(1.25, .6, clamp((p.y + 6.) / 30., 0., 1.))); vec3 f = skyBase(normalize(vec3(r.x, max(r.y, .02) * .4 + .03, r.z))) * .86; f += uSunC * .16 * pow(max(dot(r, uSunD), 0.), 6.); return mix(c, f, k);
}
`;

export class SunLight {
  constructor(renderer) {
    this.renderer = renderer; this.stat = depthTarget(4096); this.dyn = depthTarget(1024); this.cam = ortho(104, 1, 330); this.cam.position.copy(SUN).multiplyScalar(165); this.cam.lookAt(0, 0, 0); this.cam.updateMatrixWorld(); this.dcam = ortho(24, 1, 200);
    const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1); this.bias = bias;
    this.uniforms = { uSunM: { value: new THREE.Matrix4() }, uDynM: { value: new THREE.Matrix4() }, uSunT: { value: this.stat.depthTexture }, uDynT: { value: this.dyn.depthTexture }, uSunD: { value: SUN }, uSunC: { value: SUN_COLOR }, uDynOn: { value: 0 }, uSunPx: { value: 1 / 4096 }, uFog: { value: 0.00135 }, uTime: { value: 0 } };
    this.uniforms.uSunM.value.copy(bias).multiply(this.cam.projectionMatrix).multiply(this.cam.matrixWorldInverse); this.dynamic = true; this.v = new THREE.Vector3();
    this.flat = new THREE.MeshBasicMaterial({ colorWrite: false }); this.scene = new THREE.Scene();
  }
  #render(scene, cam, target) { const r = this.renderer, a = r.autoClear, k = r.getRenderTarget(); r.autoClear = true; r.setRenderTarget(target); r.render(scene, cam); r.setRenderTarget(k); r.autoClear = a; }
  // 動かない世界の影は一度だけ
  bakeStatic(group) { const p = group.parent, s = new THREE.Scene(); s.overrideMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }); s.add(group); this.#render(s, this.cam, this.stat); p?.add(group); s.overrideMaterial.dispose(); }
  // 人物の影。layer 3 に入れた物だけを、見ている所のまわりに描く
  drawDynamic(scene, at) {
    this.uniforms.uDynOn.value = this.dynamic ? 1 : 0; if (!this.dynamic && this.drawn) return; this.drawn = true; /* 影なしの画質でも1回は描く。図が無いと島と人物の描画ごと失敗する */ const c = this.dcam, t = 48 / 1024; c.position.copy(at).addScaledVector(SUN, 90); c.lookAt(at); c.updateMatrixWorld();
    const o = this.v.set(0, 0, 0).applyMatrix4(c.matrixWorldInverse), dx = o.x - Math.round(o.x / t) * t, dy = o.y - Math.round(o.y / t) * t; c.position.addScaledVector(this.x ??= new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 0), dx).addScaledVector(this.y ??= new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 1), dy); c.updateMatrixWorld();   // 影の図の目に合わせて動かし、ちらつきを防ぐ
    c.layers.set(3); this.uniforms.uDynM.value.copy(this.bias).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); const bg = scene.background; scene.background = null; const o2 = scene.overrideMaterial; this.#render(scene, c, this.dyn); scene.overrideMaterial = o2; scene.background = bg;
  }
}

// 空: 重い雲の計算は最初に一度だけ、横長の絵に焼いておく
export function makeSky(renderer, sun) {
  const t = new THREE.WebGLRenderTarget(2048, 1024, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); t.texture.wrapS = THREE.RepeatWrapping;
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: sun.uniforms, depthTest: false, depthWrite: false, vertexShader: 'out vec2 q; void main() { q = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `${GLSL} in vec2 q; out vec4 o;
    float h(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float n(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(mix(h(i), h(i + vec3(1, 0, 0)), f.x), mix(h(i + vec3(0, 1, 0)), h(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h(i + vec3(0, 0, 1)), h(i + vec3(1, 0, 1)), f.x), mix(h(i + vec3(0, 1, 1)), h(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
    float fb(vec3 p) { float a = .5, s = 0.; for (int i = 0; i < 6; i++) { s += a * n(p); p = p * 2.03 + 17.3; a *= .5; } return s; }
    void main() {
      float az = (q.x - .5) * 6.2832, el = (q.y - .5) * 3.1416; vec3 d = vec3(sin(az) * cos(el), sin(el), -cos(az) * cos(el)), c = skyBase(d); float s = dot(d, uSunD);
      if (d.y > .0) {
        vec2 p = d.xz / (d.y + .12); float hi = fb(vec3(p * vec2(1.1, 2.6), 3.)), wisp = smoothstep(.5, .82, hi) * .42 * smoothstep(.04, .3, d.y);        // 高い薄雲
        c = mix(c, vec3(1.25, .98, .8) * (1. + smoothstep(.4, 1., s)), wisp);
        vec3 b = vec3(cos(az) * 3.4, d.y * 9., sin(az) * 3.4); float base = fb(b), puff = fb(b * 2.3 + 9.), y = d.y, sh = smoothstep(.42, .62, base * .72 + puff * .36 - max(0., y - .1) * 1.5 + smoothstep(.0, .05, y) * .03) * smoothstep(-.0, .025, y) * smoothstep(.36, .12, y);     // 水平線の入道雲
        float li = clamp((base * .72 + fb(b * 2.3 + 9. + uSunD * .5) * .36 - .4) * 3., 0., 1.); vec3 cl = mix(vec3(1.7, 1.28, .92), vec3(.52, .5, .6), li * .85) * (.8 + .7 * smoothstep(-.2, 1., s)); c = mix(c, cl, sh * .88);
      }
      c += vec3(1., .72, .42) * (pow(max(s, 0.), 900.) * 60. + pow(max(s, 0.), 60.) * .9 + pow(max(s, 0.), 9.) * .28); o = vec4(c, 1.);
    }` });
  const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m)); const k = renderer.getRenderTarget(); renderer.setRenderTarget(t); renderer.render(s, new THREE.Camera()); renderer.setRenderTarget(k); m.dispose();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(700, 24, 16), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.BackSide, depthWrite: false, uniforms: { uSky: { value: t.texture } }, vertexShader: 'out vec3 v; void main() { v = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }', fragmentShader: 'uniform sampler2D uSky; in vec3 v; out vec4 o; void main() { vec3 d = normalize(v); o = vec4(textureLod(uSky, vec2(atan(d.x, -d.z) / 6.2832 + .5, asin(d.y) / 3.1416 + .5), 0.).rgb, 1.); }' }));
  dome.frustumCulled = false; dome.renderOrder = 10; dome.name = 'sky'; return { dome, texture: t.texture, dispose() { t.dispose(); } };
}
