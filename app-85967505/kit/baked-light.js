// Runtime side of bake_light.py: static meshes read the lightmap, moving things read the probe grid.
import * as THREE from 'three';

// The bake stores outgoing light of a white surface (irradiance / PI). Three.js divides a lightmap by
// PI again when it shades, hence the PI here. Without it everything is 3.14 times too dark.
export function applyLightmap(root, meta, texture) {
  texture.colorSpace = THREE.SRGBColorSpace; texture.flipY = false; texture.channel = 1;
  texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter; // mipmaps bleed between charts
  texture.needsUpdate = true;
  const wanted = new Set(meta.receivers.map((n) => THREE.PropertyBinding.sanitizeNodeName(n))), done = new Map(); let count = 0;
  root.traverse((o) => {
    if (!o.isMesh || !(wanted.has(o.name) || wanted.has(o.parent?.name))) return;
    if (!o.geometry.attributes.uv1) throw new Error(`${o.name}: no second UV set, the lightmap cannot be placed`);
    const convert = (m) => {
      if (!done.has(m)) { const c = m.clone(); c.lightMap = texture; c.lightMapIntensity = meta.lightmap.white * Math.PI; done.set(m, c); }
      return done.get(m);
    };
    o.material = Array.isArray(o.material) ? o.material.map(convert) : convert(o.material); count++;
  });
  if (!count) throw new Error('No mesh matched bake.json receivers');
  return count;
}

export class ProbeGrid {
  constructor(meta, bytes) {
    const g = meta.probes; this.count = g.count; this.origin = g.origin; this.step = g.step;
    const n = g.count[0] * g.count[1] * g.count[2] * 18;
    if (bytes.length !== n) throw new Error(`probes.bin has ${bytes.length} bytes, expected ${n}`);
    this.data = new Float32Array(n);
    for (let i = 0; i < n; i++) { const s = bytes[i] / 255; this.data[i] = (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4) * g.white; }
  }
  // Six directional colours at a point: +X -X +Y -Y +Z -Z. One trilinear lookup per character per frame.
  sample(p, out = new Float32Array(18)) {
    const c = this.count, i0 = [], f = [], v = [p.x, p.y, p.z];
    for (let a = 0; a < 3; a++) { const x = Math.min(c[a] - 1.0001, Math.max(0, (v[a] - this.origin[a]) / this.step[a])); i0[a] = Math.floor(x); f[a] = x - i0[a]; }
    out.fill(0);
    for (let k = 0; k < 8; k++) {
      const ix = k & 1, iy = (k >> 1) & 1, iz = k >> 2;
      const w = (ix ? f[0] : 1 - f[0]) * (iy ? f[1] : 1 - f[1]) * (iz ? f[2] : 1 - f[2]);
      if (w === 0) continue;
      const at = ((((i0[2] + iz) * c[1]) + i0[1] + iy) * c[0] + i0[0] + ix) * 18;
      for (let j = 0; j < 18; j++) out[j] += this.data[at + j] * w;
    }
    return out;
  }
}

// Light for one character. Attach its materials once, then call update with its chest position.
export class ProbeLight {
  constructor(grid) { this.grid = grid; this.uniform = { value: new Float32Array(18) }; this.now = null; this.next = new Float32Array(18); }
  attach(object) { object.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) this.attachMaterial(m); }); return this; }
  attachMaterial(m) {
    if (m.userData.probeLight === this) return;
    if (m.userData.probeLight) throw new Error('Material already belongs to another ProbeLight; clone it per character');
    Object.defineProperty(m.userData, 'probeLight', { value: this, enumerable: false });
    const before = m.onBeforeCompile;
    m.onBeforeCompile = (shader, renderer) => {
      before?.call(m, shader, renderer);
      shader.uniforms.uProbe = this.uniform;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform vec3 uProbe[6];
          vec3 probeIrradiance(vec3 n) { vec3 s = n * n; return PI * (s.x * uProbe[n.x > 0. ? 0 : 1] + s.y * uProbe[n.y > 0. ? 2 : 3] + s.z * uProbe[n.z > 0. ? 4 : 5]); }`)
        .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
          irradiance += probeIrradiance(inverseTransformDirection(normal, viewMatrix));`);
      if (!shader.fragmentShader.includes('irradiance += probeIrradiance')) throw new Error('Three.js shader chunk changed: probe light was not inserted');
    };
    m.customProgramCacheKey = () => 'probe-light'; m.needsUpdate = true;
  }
  // Smoothing hides the grid when running fast; the first call snaps.
  update(position, dt) {
    this.grid.sample(position, this.next);
    if (!this.now) { this.now = this.next.slice(); } else { const k = 1 - Math.exp(-dt * 8); for (let i = 0; i < 18; i++) this.now[i] += (this.next[i] - this.now[i]) * k; }
    this.uniform.value.set(this.now);
  }
}
