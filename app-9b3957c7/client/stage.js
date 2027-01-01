// 描画の順番: 世界（解像度を下げてよい）→ 画面へ引き伸ばし＋色調整 → 弾すじ・火花（くっきり）→ 手と銃（奥行きを消してから、専用の画角で）
import * as THREE from 'three';
import { LayeredRenderer, CRISP, makeCrisp } from '../kit/layered-renderer.js';
export { CRISP, makeCrisp };

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false });

export class Stage extends LayeredRenderer {
  constructor(renderer, opt) {
    super(renderer, opt);
    this.hands = new THREE.Scene(); this.handsCamera = new THREE.PerspectiveCamera(54, 1, 0.01, 12); this.handsOn = true; this.bloom = true;
    const half = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.b1 = half(); this.b2 = half();
    this.bright = pass(`uniform sampler2D tColor; uniform vec2 px; varying vec2 vUv; void main() { vec3 c = vec3(0.); for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) c += min(texture2D(tColor, vUv + (vec2(x, y) - .5) * 2. * px).rgb, vec3(12.)); c *= .25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.85, 2.2, l), 1.); }`, { tColor: { value: null }, px: { value: new THREE.Vector2() } });
    this.blur = pass(`uniform sampler2D tColor; uniform vec2 dir; varying vec2 vUv; void main() { vec3 c = texture2D(tColor, vUv).rgb * .196; c += (texture2D(tColor, vUv + dir * 1.41).rgb + texture2D(tColor, vUv - dir * 1.41).rgb) * .297; c += (texture2D(tColor, vUv + dir * 3.29).rgb + texture2D(tColor, vUv - dir * 3.29).rgb) * .094; gl_FragColor = vec4(c * 1.02, 1.); }`, { tColor: { value: null }, dir: { value: new THREE.Vector2() } });
    const m = this.quad.material; Object.assign(m.uniforms, { tBloom: { value: this.b1.texture }, uBloom: { value: 0.5 }, uHurt: { value: 0 }, uLow: { value: 0 }, uFade: { value: 0 }, uTime: { value: 0 }, uShieldFlash: { value: 0 }, uZone: { value: 0 }, uSharp: { value: 0 }, uPx: { value: new THREE.Vector2() }, uAds: { value: 0 }, uPunch: { value: 0 }, uRush: { value: 0 }, uHot: { value: 0 }, uGlow: { value: new THREE.Color(0, 0, 0) }, uWave: { value: new THREE.Vector4(0.5, 0.5, 1, 0) }, uAspect: { value: 1.78 } });
    m.fragmentShader = `uniform sampler2D tColor, tDepth, tBloom; uniform float uBloom, uHurt, uLow, uFade, uTime, uShieldFlash, uZone, uSharp, uAds, uPunch, uRush, uHot, uAspect; uniform vec2 uPx; uniform vec3 uGlow; uniform vec4 uWave; varying vec2 vUv; float hh(float x) { return fract(sin(x * 127.1) * 43758.5453); }
      void main() {
        vec2 c = vUv - .5, uv = vUv; float edge = dot(c, c);
        if (uWave.z < 1. && uWave.w > 0.) { vec2 d = (vUv - uWave.xy) * vec2(uAspect, 1.); float r = length(d), w = uWave.z * 1.1; uv -= d / max(r, .001) / vec2(uAspect, 1.) * smoothstep(.13, 0., abs(r - w)) * (1. - uWave.z) * (1. - uWave.z) * .05 * uWave.w; }   // 撃破した所から広がるゆがみ
        vec3 col = texture2D(tColor, uv).rgb; if (uPunch > .01) { vec2 o = c * (.012 + edge * .09) * uPunch; col.r = texture2D(tColor, uv - o).r; col.b = texture2D(tColor, uv + o).b; }                                       // 色のずれ
        if (uSharp > 0.) { vec3 n = texture2D(tColor, vUv + vec2(uPx.x, 0.)).rgb + texture2D(tColor, vUv - vec2(uPx.x, 0.)).rgb + texture2D(tColor, vUv + vec2(0., uPx.y)).rgb + texture2D(tColor, vUv - vec2(0., uPx.y)).rgb; col = max(vec3(0.), col + clamp((col - n * .25) * uSharp, -.25, .25)); }
        col += texture2D(tBloom, uv).rgb * uBloom * (1. + uPunch * .5);
        float grey = dot(col, vec3(.3, .55, .15)); col = mix(col, vec3(grey) * vec3(1.02, .96, .92), uLow * .75);
        col *= 1. - smoothstep(.12, .62, edge) * (.34 + uAds * .3);
        col = mix(col, vec3(.95, .16, .06) * (.35 + grey), uZone * .28 * smoothstep(.02, .5, edge));
        gl_FragColor = vec4(col, 1.); gl_FragDepth = texture2D(tDepth, vUv).r;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        float ring = smoothstep(.1, .5, edge);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.72, .07, .03), clamp(uHurt * ring * 1.25, 0., .7));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.55, .86, 1.), clamp(uShieldFlash * ring, 0., .5));
        if (uRush > .01) { float an = atan(c.y, c.x * uAspect) * 26., i = floor(an), f = fract(an), k = hh(i + floor(uTime * 14.) * 3.7), l = smoothstep(.62, 1., k) * smoothstep(.5, .0, abs(f - .5)) * smoothstep(.16 + .2 * hh(i * 1.7), .75, length(c) * 1.25); gl_FragColor.rgb += mix(vec3(.3, .9, 1.), vec3(1., .5, .9), hh(i * 2.3)) * l * min(1., uRush) * .42; }   // 速さの線
        gl_FragColor.rgb += uGlow * smoothstep(.1, .55, edge) * .42;
        if (uHot > .01) { float q = .5 + .5 * sin(uTime * 2.6 + atan(c.y, c.x) * 2.); gl_FragColor.rgb += mix(vec3(1., .12, .55), vec3(.1, .8, 1.), q) * smoothstep(.2, .54, edge) * uHot * .4; }
        gl_FragColor.rgb *= 1. - uFade;
      }`; m.needsUpdate = true;
  }
  resize(w, h) { this.quad.material.uniforms.uAspect.value = w / h; this.handsCamera.aspect = w / h; this.handsCamera.updateProjectionMatrix(); }
  #full(material, target) { const keep = this.quad.material; this.quad.material = material; this.renderer.setRenderTarget(target); this.renderer.render(this.quadScene, this.quadCamera); this.quad.material = keep; }
  render(scene, camera) {
    const r = this.renderer, u = this.quad.material.uniforms; r.getDrawingBufferSize(this.size);
    const w = Math.max(1, Math.round(this.size.x * this.scale)), h = Math.max(1, Math.round(this.size.y * this.scale)); if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h);
    const mask = camera.layers.mask, background = scene.background, auto = r.autoClear;
    try {
      r.autoClear = true; camera.layers.set(0); r.setRenderTarget(this.target); r.render(scene, camera); this.calls = r.info.render.calls;
      if (this.bloom) {
        const bw = Math.max(1, Math.round(this.size.x / 5)), bh = Math.max(1, Math.round(this.size.y / 5)); if (this.b1.width !== bw || this.b1.height !== bh) { this.b1.setSize(bw, bh); this.b2.setSize(bw, bh); }
        this.bright.uniforms.tColor.value = this.target.texture; this.bright.uniforms.px.value.set(1 / bw / 2, 1 / bh / 2); this.#full(this.bright, this.b1);
        for (const k of [1, 2.2]) { this.blur.uniforms.tColor.value = this.b1.texture; this.blur.uniforms.dir.value.set(k / bw, 0); this.#full(this.blur, this.b2); this.blur.uniforms.tColor.value = this.b2.texture; this.blur.uniforms.dir.value.set(0, k / bh); this.#full(this.blur, this.b1); }
      }
      u.uBloom.value = this.bloom ? 0.8 : 0; u.uPx.value.set(1 / w, 1 / h); u.uSharp.value = this.scale < 0.95 ? 0.35 : 0;
      r.setRenderTarget(null); r.render(this.quadScene, this.quadCamera);
      r.autoClear = false; scene.background = null; camera.layers.set(CRISP); r.render(scene, camera); this.calls += r.info.render.calls;
      if (this.handsOn) { r.clearDepth(); r.render(this.hands, this.handsCamera); this.calls += r.info.render.calls; }
    } finally { camera.layers.mask = mask; scene.background = background; r.autoClear = auto; }
  }
}
