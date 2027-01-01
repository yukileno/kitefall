// World at reduced resolution, heroes and effects at full resolution, with correct occlusion.
// Put the world on layer 0 and everything that must stay sharp on CRISP. Lights need both layers.
import * as THREE from 'three';

export const CRISP = 1;
export const makeCrisp = (o) => { o.traverse((x) => { if (x.isLight) x.layers.enable(CRISP); else x.layers.set(CRISP); }); return o; };

export class LayeredRenderer {
  constructor(renderer, { scale = 1, samples = 4 } = {}) {
    this.renderer = renderer; this.scale = scale; this.size = new THREE.Vector2();
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples });
    this.target.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { tColor: { value: this.target.texture }, tDepth: { value: this.target.depthTexture } }, depthFunc: THREE.AlwaysDepth,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      // Writing the world's depth lets the full-resolution pass be hidden by walls as usual.
      fragmentShader: `uniform sampler2D tColor, tDepth; varying vec2 vUv;
        void main() { gl_FragColor = texture2D(tColor, vUv); gl_FragDepth = texture2D(tDepth, vUv).r;
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.quad.frustumCulled = false; this.quadScene = new THREE.Scene(); this.quadScene.add(this.quad); this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  render(scene, camera) {
    const r = this.renderer; r.getDrawingBufferSize(this.size);
    const w = Math.max(1, Math.round(this.size.x * this.scale)), h = Math.max(1, Math.round(this.size.y * this.scale));
    if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h);
    const mask = camera.layers.mask, background = scene.background, auto = r.autoClear;
    try {
      r.autoClear = true;
      camera.layers.set(0); r.setRenderTarget(this.target); r.render(scene, camera);
      r.setRenderTarget(null); r.render(this.quadScene, this.quadCamera);
      r.autoClear = false; scene.background = null;              // or the sky would paint over the world
      camera.layers.set(CRISP); r.render(scene, camera);
    } finally { camera.layers.mask = mask; scene.background = background; r.autoClear = auto; }
  }
  dispose() { this.target.depthTexture.dispose(); this.target.dispose(); this.quad.geometry.dispose(); this.quad.material.dispose(); }
}
