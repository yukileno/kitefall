// 落ちている物。種類ごとにまとめ描きし、近くの物には色の柱を立てて見つけやすくする
import * as THREE from 'three'; import { SHAPES, Crowd } from './props.js'; import { WEAPON_IDS } from '../core/weapons.js'; import { SHIELDS } from '../core/items.js'; import { itemColor } from './hud.js';
const KINDS = ['light', 'heavy', 'shell', 'cell', 'battery', 'spray', 'kit', 'shield'], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
export class Loot {
  constructor(game) {
    this.game = game; this.group = new THREE.Group(); game.root.add(this.group); this.sets = {}; for (const k of KINDS) this.sets[k] = new Crowd(SHAPES[k](), 160, this.group); for (const k of WEAPON_IDS) this.sets[k] = new Crowd(game.app.gunShape(k), 90, this.group); this.t = 0; this.white = new THREE.Color(1, 1, 1); this.tier = SHIELDS.map((s) => new THREE.Color(s.color));
    const g = new THREE.InstancedBufferGeometry(), max = (this.max = 70); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.at = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.col = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); g.setAttribute('aAt', this.at); g.setAttribute('aCol', this.col); g.instanceCount = 0;
    this.beam = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'attribute vec4 aAt; attribute vec4 aCol; varying vec2 vP; varying vec4 vC; void main() { vP = position.xy; vC = vec4(aCol.rgb, aAt.w); vec4 c = viewMatrix * vec4(aAt.xyz + vec3(0., position.y * aCol.w, 0.), 1.); c.x += position.x * (.045 + aCol.w * .02); gl_Position = projectionMatrix * c; }', fragmentShader: 'varying vec2 vP; varying vec4 vC; void main() { float x = 1. - abs(vP.x); gl_FragColor = vec4(mix(vC.rgb, vec3(1.), pow(x, 6.) * .5), x * x * pow(1. - vP.y, 1.6) * vC.a);\n#include <colorspace_fragment>\n}' })); this.beam.frustumCulled = false; this.beam.renderOrder = 6; this.group.add(this.beam); this.c = new THREE.Color();
  }
  update(dt, game) {
    this.t -= dt; if (this.t > 0) return; this.t = 0.1; const cam = game.camera.position, list = game.m.items; for (const k in this.sets) this.sets[k].begin(); let n = 0;
    for (const it of list) {
      const d = Math.hypot(it.x - cam.x, it.y - cam.y, it.z - cam.z); if (d > 75) continue; const key = it.kind === 'shield' ? 'shield' : it.key, gun = it.kind === 'gun', yaw = it.id * 2.399, light = (it.light ??= game.app.lightAt(it.x, it.y + 0.4, it.z));
      if (gun) M.compose(P.set(it.x, it.y + 0.05, it.z), Q.setFromEuler(E.set(0, yaw, Math.PI / 2, 'YXZ')), S); else M.compose(P.set(it.x, it.y, it.z), Q.setFromEuler(E.set(0, yaw, 0)), S); this.sets[key].add(M, light, it.kind === 'shield' ? this.tier[it.tier] : this.white);
      const fine = it.kind === 'shield' && it.tier >= 2, far = fine ? 60 : gun ? 34 : 24; if (d < far && n < this.max && (gun || it.kind === 'shield' || d < 12)) { this.at.setXYZW(n, it.x, it.y + 0.05, it.z, (fine ? 0.95 : gun || it.kind === 'shield' ? 0.75 : 0.35) * (1 - d / (far + 1))); this.c.set(itemColor(it)); this.col.setXYZW(n, this.c.r, this.c.g, this.c.b, fine ? 1.6 + it.tier * 1.1 : gun ? 1.7 : 0.9); n++; }
    }
    for (const k in this.sets) this.sets[k].end(); this.beam.geometry.instanceCount = n; this.at.needsUpdate = this.col.needsUpdate = true;
  }
  dispose() { for (const k in this.sets) this.sets[k].dispose(); this.beam.geometry.dispose(); this.beam.material.dispose(); this.group.removeFromParent(); }
}
