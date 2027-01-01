// 動く景色（光る風車の羽根・空を走る車・立体映像・雨）と、題名・ヒーロー選択の舞台
import * as THREE from 'three'; import { box, cyl, part, merge, propMaterial } from './props.js'; import { Body } from './actors.js'; import { Skins } from './skins.js'; import { HEROES } from '../core/heroes.js';
const { sin, cos, exp, PI, min } = Math, damp = (a, b, k, dt) => a + (b - a) * (1 - exp(-k * dt));
export class Turbines {
  constructor(map, island) {
    this.group = new THREE.Group(); const blade = () => { const g = new THREE.BufferGeometry(), v = [], n = 9, sec = (u) => { const w = 0.34 + 0.62 * sin(min(1, u * 3.2) * PI * 0.5) * (1 - u * 0.78), t = 0.2 * (1 - u * 0.75), a = 0.5 * (1 - u) + 0.06, y = 0.8 + u * 10.6; return [[-w * 0.35, t], [w * 0.65, 0.02], [w * 0.65, -0.02], [-w * 0.35, -t]].map(([x, z]) => [x * cos(a) - z * sin(a), y, x * sin(a) + z * cos(a)]); }; for (let i = 0; i < n; i++) { const p = sec(i / n), q = sec((i + 1) / n); for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; v.push(...p[k], ...q[k], ...q[j], ...p[k], ...q[j], ...p[j]); } } const e = sec(1); v.push(...e[0], ...e[2], ...e[1], ...e[0], ...e[3], ...e[2]); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((v.length / 3) * 2).fill(0), 2)); return g; };
    const g = merge([cyl(0.85, 0.9, '#20223a', { rx: PI / 2, n: 20, r2: 0.7 }), cyl(0.7, 0.5, '#8dff3a', { rx: PI / 2, z: 0.65, n: 20, r2: 0.3, glow: 1.2 }), ...[0, 1, 2].map((i) => part(blade(), '#1b1d33', { rz: (i * 2 * PI) / 3, z: 0.1 })), ...[0, 1, 2].map((i) => box(0.12, 9.6, 0.1, i % 2 ? '#19f0ff' : '#8dff3a', { x: -sin((i * 2 * PI) / 3) * 6.2, y: cos((i * 2 * PI) / 3) * 6.2, z: 0.3, rz: (i * 2 * PI) / 3, glow: 2 }))]); this.geo = g; this.mat = propMaterial({ side: THREE.DoubleSide });
    for (const v of map.visuals.filter((q) => q.k === 'turbine')) { const m = new THREE.Mesh(g, this.mat); m.position.set(v.x, v.y + (v.h ?? 24) + 0.85, v.z + 2.55); m.userData = { ph: v.phase ?? 0, sp: 0.9 + (v.phase ?? 0) * 0.08 }; m.rotation.z = m.userData.ph; this.group.add(m); } this.mat.uniforms.uLight.value.setRGB(0.3, 0.32, 0.45); void island;
  }
  update(dt) { for (const m of this.group.children) m.rotation.z -= dt * m.userData.sp; }
}
// 舞台: 町の広場に3人を立たせる。選択画面では選んだ1人だけを近くから映す
const CAST = { nagi: ['shirasagi', { crouch: true }, -2.0, 0.5, 0.5], gantetsu: ['taiko', { relax: true }, -0.75, -0.55, 0.12], hibari: ['tsubame', { relax: true }, 0.35, 0.15, -0.3] }, SOLO = { nagi: 'shirasagi', gantetsu: 'taiko', hibari: 'tsubame' };
export class Showcase {
  constructor(assets) {
    this.A = assets; const P = assets.people, nb = P.heroes.nagi.bones.length, S = (this.S = new Skins(assets.meshes, { rows: 3, bones: nb, shared: assets.island.uniforms })); this.b = {}; this.list = Object.keys(HEROES).map((k, i) => { const g = CAST[k][0]; for (const n of [k, g]) { this.b[n] = [S.batch(n, 'main', undefined, n === g ? nb - 3 : 0), S.batch(n + '_lo', 'shadow', undefined, n === g ? nb - 3 : 0)]; } const b = new Body(P.heroes[k], P.guns); b.gun = P.guns[g]; S.team(i, new THREE.Color(HEROES[k].color), 0.2); return { k, g, i, b, in: 1, turn: 0 }; }); this.name = ''; this.hero = 'nagi'; this.t = 0; this.v = new THREE.Vector3(); this.c = new THREE.Vector3(); this.l = new THREE.Vector3(); this.first = true; assets.app.scene.add(S.group);
  }
  set(name, hero) { const was = this.name; this.name = name; if (hero !== this.hero || was !== name) { this.hero = hero; const o = this.list.find((q) => q.k === hero); if (name === 'select') { o.turn = 1; o.b.castT = 0; } } this.first = was !== name && name !== 'select'; this.S.group.visible = name !== 'match'; }
  update(dt, t, cam) {
    const S = this.S, solo = this.name === 'select', C = this.v.set(35.1, 4, 24.7); S.begin(); this.t += dt;
    for (const o of this.list) {
      o.in = damp(o.in, solo ? (o.k === this.hero ? 1 : 0) : 1, 9, dt); o.turn = damp(o.turn, 0, 4.5, dt); if (o.in < 0.02) continue; const cst = CAST[o.k], me = solo && o.k === this.hero, x = me ? C.x : C.x + cst[2] * 1.15, z = me ? C.z : C.z + cst[3], yaw = me ? 0.42 + o.turn * 2.4 + sin(this.t * 0.4) * 0.05 : cst[4]; o.b.pose({ vx: 0, vz: 0, pitch: -0.05 + sin(this.t * 0.5 + o.i) * 0.03, grounded: true, fin: -1, gun: o.b.gun, ...(solo ? { relax: o.b.castT > 0.7 } : cst[1]) }, dt); o.b.rig.write(S.data, S.offset(o.i), x, C.y, z, yaw); S.light(o.i, this.A.island.probes.sample(this.c.set(x, C.y + 1.2, z))); S.par(o.i, 1 - o.in, 0, 0, 1); for (const n of [o.k, o.g]) for (const b of this.b[n]) S.put(b, o.i);
    } S.flush();
    // カメラ: 題名は左にメニューを置くので、3人は画面の右に寄せる
    const a = sin(this.t * 0.11) * 0.16, w = solo ? this.c.set(C.x + sin(a * 0.5 + 0.02) * 4.1, C.y + 1.28, C.z + cos(a * 0.5) * 4.1) : this.c.set(C.x - 1.9 + sin(a) * 6.4, C.y + 1.15 + sin(this.t * 0.17) * 0.12, C.z + cos(a) * 6.4), at = solo ? this.l.set(C.x - 0.05, C.y + 1.0, C.z) : this.l.set(C.x - 1.95, C.y + 1.5, C.z), k = this.first ? 1 : 1 - exp(-3.6 * dt); this.first = false; (this.cp ??= w.clone()).lerp(w, k); (this.cl ??= at.clone()).lerp(at, k); cam.position.copy(this.cp); cam.lookAt(this.cl); this.f = this.f ? damp(this.f, solo ? 34 : 40, 3.6, dt) : 40; cam.fov = this.f; cam.updateProjectionMatrix();
  }
}
// 銃の横顔をアイコンにする
export function gunIcon(mesh, w = 220, h = 84) {
  const p = mesh.attrs.position.array, n = mesh.attrs.normal.array, c = mesh.attrs.aCol.array, m = mesh.attrs.aMat.array, ix = mesh.index.array, s = mesh.scale; let z0 = 9, z1 = -9, y0 = 9, y1 = -9; for (let i = 0; i < p.length; i += 4) { z0 = min(z0, p[i + 2] / s); z1 = Math.max(z1, p[i + 2] / s); y0 = min(y0, p[i + 1] / s); y1 = Math.max(y1, p[i + 1] / s); }
  const k = min((w - 8) / (z1 - z0), (h - 8) / (y1 - y0)), X = (z) => w / 2 + (z - (z0 + z1) / 2) * k, Y = (y) => h / 2 - (y - (y0 + y1) / 2) * k, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), T = []; for (let i = 0; i < ix.length; i += 3) { const a = ix[i], b = ix[i + 1], d = ix[i + 2]; T.push([p[a * 4] + p[b * 4] + p[d * 4], a, b, d]); } T.sort((a, b) => b[0] - a[0]);
  // -X 側（右側面）を手前に描く → 銃口が右を向く
  for (const [, a, b, d] of T) { const l = 0.62 + 0.38 * Math.max(0, (n[a * 4 + 1] * 0.7 - n[a * 4] * 0.7) / 127), glow = m[a * 4 + 3] > 0, q = [0, 1, 2].map((j) => Math.round(255 * min(1, (0.5 + (c[a * 4 + j] / 255) * 0.75) * l + (glow ? 0.3 : 0)))); g.fillStyle = g.strokeStyle = `rgb(${q})`; g.lineWidth = 0.7; g.beginPath(); g.moveTo(X(p[a * 4 + 2] / s), Y(p[a * 4 + 1] / s)); g.lineTo(X(p[b * 4 + 2] / s), Y(p[b * 4 + 1] / s)); g.lineTo(X(p[d * 4 + 2] / s), Y(p[d * 4 + 1] / s)); g.closePath(); g.fill(); g.stroke(); }
  return cv.toDataURL();
}
// 骨つきの形を、落ちている物用のふつうの形に直す
export function plainShape(mesh) {
  const n = mesh.attrs.position.count, p = mesh.attrs.position.array, q = mesh.attrs.normal.array, c = mesh.attrs.aCol.array, m = mesh.attrs.aMat.array, P = new Float32Array(n * 3), N = new Float32Array(n * 3), T = new Float32Array(n * 4), lin = (v) => (v / 255) ** 2.2; for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = p[i * 4 + k] / mesh.scale; N[i * 3 + k] = q[i * 4 + k] / 127; T[i * 4 + k] = lin(c[i * 4 + k]) * (0.35 + (0.65 * c[i * 4 + 3]) / 255) * 1.5; } T[i * 4 + 3] = min(2, m[i * 4 + 3] / 40); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('tint', new THREE.BufferAttribute(T, 4)); g.setIndex(new THREE.BufferAttribute(mesh.index.array.slice(), 1)); return g;
}
