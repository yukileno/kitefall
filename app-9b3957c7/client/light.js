// 光の共通部品: 夜の月、ネオンで染まった空の色、かすみ、影の図。世界・人物・小物・手の全部の材質がこれを使う
import * as THREE from 'three';
export const SUN = new THREE.Vector3(-0.3, 0.88, 0.37).normalize();
export const SUN_COLOR = new THREE.Color(0.5, 0.66, 1).multiplyScalar(1.9 / Math.PI);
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
  float y = d.y; vec3 c = mix(vec3(.02, .02, .05), vec3(.06, .03, .12), clamp((y + 1.) / .94, 0., 1.)), hz = mix(vec3(.8, .13, .5), vec3(.14, .36, .8), smoothstep(-.75, .9, d.x * .8 + d.z * .45));
  c = mix(c, hz, smoothstep(-.06, .01, y)); c = mix(c, mix(hz, vec3(.26, .1, .5), .7) * .62, smoothstep(.01, .13, y)); c = mix(c, vec3(.085, .07, .25), smoothstep(.1, .36, y)); c = mix(c, vec3(.022, .03, .1), smoothstep(.3, .85, y));
  return c * (1. + .5 * smoothstep(.1, 1., dot(d, uSunD)));
}
vec3 haze(vec3 c, vec3 p, vec3 eye) {
  vec3 v = p - eye; float d = length(v); vec3 r = v / max(d, .001); float k = 1. - exp(-d * uFog * mix(1.25, .6, clamp((p.y + 6.) / 30., 0., 1.))); vec3 f = skyBase(normalize(vec3(r.x, max(r.y, .02) * .4 + .03, r.z))) * .86; f += uSunC * .16 * pow(max(dot(r, uSunD), 0.), 6.); return mix(c, f, k);
}
`;

export class SunLight {
  constructor(renderer) {
    this.renderer = renderer; this.stat = depthTarget(4096); this.dyn = depthTarget(1024); this.cam = ortho(104, 1, 330); this.cam.position.copy(SUN).multiplyScalar(165); this.cam.lookAt(0, 0, 0); this.cam.updateMatrixWorld(); this.dcam = ortho(24, 1, 200);
    const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1); this.bias = bias;
    this.uniforms = { uSunM: { value: new THREE.Matrix4() }, uDynM: { value: new THREE.Matrix4() }, uSunT: { value: this.stat.depthTexture }, uDynT: { value: this.dyn.depthTexture }, uSunD: { value: SUN }, uSunC: { value: SUN_COLOR }, uDynOn: { value: 0 }, uSunPx: { value: 1 / 4096 }, uFog: { value: 0.0019 }, uTime: { value: 0 } };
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
        float st = h(floor(d * 420.)), tw = smoothstep(.9982, 1., st) * smoothstep(.12, .5, d.y); c += vec3(.8, .9, 1.2) * tw * 1.6;                          // 星
        vec2 p = d.xz / (d.y + .12); float hi = fb(vec3(p * vec2(1.1, 2.6), 3.)); c = mix(c, vec3(.2, .09, .34), smoothstep(.5, .82, hi) * .5 * smoothstep(.04, .3, d.y));        // 高い薄雲
        vec3 b = vec3(cos(az) * 3.4, d.y * 9., sin(az) * 3.4); float base = fb(b), puff = fb(b * 2.3 + 9.), y = d.y, sh = smoothstep(.4, .64, base * .72 + puff * .36 - max(0., y - .16) * .9) * smoothstep(-.0, .03, y) * smoothstep(.55, .16, y);
        vec3 lit = mix(vec3(.95, .16, .55), vec3(.14, .5, .95), smoothstep(-.75, .9, d.x * .8 + d.z * .45)); c = mix(c, lit * mix(.62, .1, smoothstep(.03, .34, y)) * (.55 + .8 * puff) + vec3(.03, .02, .07), sh * .8);   // 街の光を下から受けた雲
        float m = smoothstep(.99885, .9991, s); c = mix(c, vec3(1.5, 1.75, 2.3) * (.72 + .5 * n(d * 90.)), m); c += vec3(.45, .6, 1.1) * (pow(max(s, 0.), 260.) * .5 + pow(max(s, 0.), 24.) * .14);                                 // 月
      }
      for (int k = 0; k < 2; k++) {                                                        // いちばん遠いビルの影と窓
        float fk = float(k), w = 74. - fk * 26., id = floor(az * w / 6.2832 * 3.1 + fk * 7.), r = h(vec3(id, fk, 3.)), ht = (.02 + .075 * r * r + .03 * n(vec3(az * 2.5, fk, 1.))) * (1. - fk * .3); if (d.y < ht && d.y > -.01) { vec3 hz = skyBase(normalize(vec3(d.x, .01, d.z))); vec2 g = vec2(az * 330., d.y * 400.); float on = step(.66, h(vec3(floor(g), id))); c = mix(vec3(.035, .02, .08), hz, .42 - fk * .2) + on * (h(vec3(floor(g), 5.)) > .5 ? vec3(1., .55, .3) : vec3(.3, .75, 1.)) * .55; }
      }
      o = vec4(c, 1.);
    }` });
  const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m)); const k = renderer.getRenderTarget(); renderer.setRenderTarget(t); renderer.render(s, new THREE.Camera()); renderer.setRenderTarget(k); m.dispose();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(700, 24, 16), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.BackSide, depthWrite: false, uniforms: { uSky: { value: t.texture } }, vertexShader: 'out vec3 v; void main() { v = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }', fragmentShader: 'uniform sampler2D uSky; in vec3 v; out vec4 o; void main() { vec3 d = normalize(v); o = vec4(textureLod(uSky, vec2(atan(d.x, -d.z) / 6.2832 + .5, asin(d.y) / 3.1416 + .5), 0.).rgb, 1.); }' }));
  dome.frustumCulled = false; dome.renderOrder = 10; dome.name = 'sky'; return { dome, texture: t.texture, dispose() { t.dispose(); } };
}
