// Applies poses from pose-motion.js to a Three.js skeleton. Works for any upright rig whose rest
// pose faces +Z with the character's left at +X (glTF convention), whatever its bone axes are.
import * as THREE from 'three';
import { createLayout, readChannel, twoBoneIK } from './pose-motion.js';

// hips            metres from the rest position
// *Rot            Euler radians (YXZ) in character axes: x = lean forward, y = turn left, z = tilt right
// handL / handR   wrist position from the shoulder, in arm lengths, in chest axes ([0,-1,0] hangs down)
// blade           direction of the weapon in chest axes
// footL / footR   ankle offset from rest in metres, in character axes (independent of the hips: feet stay planted)
// footRotL / R    pitch in radians, + = toes down
export const LAYOUT = createLayout({
  hips: 3, hipsRot: 3, spineRot: 3, chestRot: 3, headRot: 3,
  handL: 3, handR: 3, elbowL: 3, elbowR: 3, blade: 3,
  footL: 3, footR: 3, footRotL: 1, footRotR: 1,
});
export const REST = {
  handL: [0.12, -0.96, 0.08], handR: [-0.12, -0.96, 0.08], blade: [0, -0.35, 1],
  elbowL: [0.35, -0.3, -1], elbowR: [-0.35, -0.3, -1],
};

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const A = (v) => [v.x, v.y, v.z];

// map: { hips, spine:[..], chest:[..], head:[..], armL:[upper,lower,hand], armR, legL:[upper,lower,foot], legR }
export class PoseRig {
  constructor(root, map) {
    this.root = root; this.map = map; this.rest = new Map();
    const bone = (n) => {
      const b = root.getObjectByName(n);
      if (!b) throw new Error(`PoseRig: bone "${n}" not found`);
      return b;
    };
    const list = (v) => (Array.isArray(v) ? v : [v]).map(bone);
    this.b = {
      hips: bone(map.hips), spine: list(map.spine), chest: list(map.chest), head: list(map.head),
      armL: list(map.armL), armR: list(map.armR), legL: list(map.legL), legR: list(map.legR),
    };
    for (const o of [this.b.hips, ...this.b.spine, ...this.b.chest, ...this.b.head, ...this.b.armL, ...this.b.armR, ...this.b.legL, ...this.b.legR]) {
      this.rest.set(o, { q: this.#quat(o), p: this.#pos(o), local: o.position.clone() });
    }
    for (const k of ['armL', 'armR', 'legL', 'legR']) {
      const [a, m, e] = this.b[k].map((o) => this.rest.get(o).p);
      this.b[k].l1 = a.distanceTo(m); this.b[k].l2 = m.distanceTo(e);
      const straight = e.clone().sub(a).normalize();
      // Bend side of the rest pose; a perfectly straight limb needs a stated one.
      const bend = m.clone().sub(a); bend.addScaledVector(straight, -bend.dot(straight));
      this.b[k].restSide = bend.length() > 0.004 ? bend.normalize() : new THREE.Vector3(0, 0, k.startsWith('leg') ? 1 : -1);
    }
    this.bladeRest = new THREE.Vector3(0, 0, 1);
  }

  apply(pose) {
    const ch = (n) => readChannel(LAYOUT, pose, n), b = this.b;
    const hipsRest = this.rest.get(b.hips), delta = euler(ch('hipsRot'));
    const want = hipsRest.p.clone().add(V(ch('hips')));
    const parent = this.#frame(b.hips.parent);
    b.hips.position.copy(want.sub(parent.p).applyQuaternion(parent.q.clone().invert()));
    this.#turn(b.hips, delta);
    for (const [bones, rot] of [[b.spine, 'spineRot'], [b.chest, 'chestRot']]) {
      const part = euler(ch(rot), 1 / bones.length);
      for (const o of bones) { delta.multiply(part); this.#turn(o, delta); }
    }
    const chest = delta.clone(), headPart = euler(ch('headRot'), 1 / b.head.length);
    for (const o of b.head) { delta.multiply(headPart); this.#turn(o, delta); }

    for (const side of ['L', 'R']) {
      const arm = b['arm' + side], from = this.#pos(arm[0]);
      const to = V(ch('hand' + side)).multiplyScalar(arm.l1 + arm.l2).applyQuaternion(chest).add(from);
      const lower = this.#limb(arm, from, to, V(ch('elbow' + side)).applyQuaternion(chest));
      if (side === 'R') this.#aimBlade(arm[2], V(ch('blade')).applyQuaternion(chest), lower);
      else this.#turn(arm[2], lower);

      const leg = b['leg' + side], hip = this.#pos(leg[0]);
      const ankle = this.rest.get(leg[2]).p.clone().add(V(ch('foot' + side)));
      const yaw = new THREE.Quaternion().setFromAxisAngle(UP, ch('hipsRot')[1] * 0.5);
      this.#limb(leg, hip, ankle, new THREE.Vector3(0, 0, 1).applyQuaternion(yaw));
      this.#turn(leg[2], yaw.multiply(new THREE.Quaternion().setFromAxisAngle(RIGHT, ch('footRot' + side)[0])));
    }
  }

  #limb([upper, lower], from, to, pole) {
    const limb = this.b.armL[0] === upper ? this.b.armL : this.b.armR[0] === upper ? this.b.armR : this.b.legL[0] === upper ? this.b.legL : this.b.legR;
    const ik = twoBoneIK(A(from), A(to), A(pole), limb.l1, limb.l2);
    const mid = V(ik.mid), end = V(ik.end), side = V(ik.side);
    const [u, l, e] = limb.map((o) => this.rest.get(o).p);
    this.#turn(upper, basisDelta(l.clone().sub(u), limb.restSide, mid.clone().sub(from), side));
    const d = basisDelta(e.clone().sub(l), limb.restSide, end.sub(mid), side);
    this.#turn(lower, d);
    return d;
  }
  // The weapon points along `bladeRest` (character axes) in the rest pose.
  #aimBlade(hand, dir, follow) {
    const now = this.bladeRest.clone().applyQuaternion(follow);
    if (dir.lengthSq() < 1e-8) return this.#turn(hand, follow);
    this.#turn(hand, new THREE.Quaternion().setFromUnitVectors(now, dir.normalize()).multiply(follow));
  }
  // Set a bone from its rotation relative to rest, both in character axes.
  #turn(bone, delta) {
    const parent = this.#quat(bone.parent).invert();
    bone.quaternion.copy(parent.multiply(delta).multiply(this.rest.get(bone).q)).normalize();
  }
  #frame(o) {
    const p = new THREE.Vector3(), q = new THREE.Quaternion();
    for (; o && o !== this.root; o = o.parent) { p.multiply(o.scale).applyQuaternion(o.quaternion).add(o.position); q.premultiply(o.quaternion); }
    return { p, q };
  }
  #quat(o) { return this.#frame(o).q; }
  #pos(o) { return this.#frame(o).p; }
}

const UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3(1, 0, 0);
const euler = (r, k = 1) => new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * k, r[1] * k, r[2] * k, 'YXZ'));
// Rotation that carries (dirA, sideA) onto (dirB, sideB). Using both vectors keeps limbs from twisting.
function basisDelta(dirA, sideA, dirB, sideB) {
  return basis(dirB, sideB).multiply(basis(dirA, sideA).invert());
}
function basis(dir, side) {
  const x = dir.clone().normalize(), z = new THREE.Vector3().crossVectors(x, side);
  if (z.lengthSq() < 1e-8) z.crossVectors(x, Math.abs(x.y) < 0.9 ? UP : RIGHT);
  z.normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z));
}

// Stand-in figure for tuning motion before the real character exists.
export function createMannequin({ height = 1.65, color = 0x8a93a6, accent = 0xd8dde8 } = {}) {
  const k = height / 1.65, root = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color, roughness: 0.75 }), light = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.6 });
  const joint = (name, parent, p) => { const o = new THREE.Bone(); o.name = name; o.position.set(p[0] * k, p[1] * k, p[2] * k); parent.add(o); return o; };
  const limb = (parent, to, r, mat = body) => {
    const v = V(to).multiplyScalar(k), m = new THREE.Mesh(new THREE.CapsuleGeometry(r * k, Math.max(0.01, v.length() - r * k), 4, 10), mat);
    m.position.copy(v).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, v.clone().normalize()); m.castShadow = true; parent.add(m); return m;
  };
  const hips = joint('hips', root, [0, 0.9, 0]), spine = joint('spine', hips, [0, 0.1, 0]), chest = joint('chest', spine, [0, 0.16, 0]);
  const neck = joint('neck', chest, [0, 0.26, 0]), head = joint('head', neck, [0, 0.08, 0.01]);
  limb(hips, [0, 0.1, 0], 0.12); limb(spine, [0, 0.16, 0], 0.11); limb(chest, [0, 0.22, 0], 0.135); limb(neck, [0, 0.08, 0], 0.045);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.105 * k, 20, 14), light); skull.scale.set(0.9, 1.15, 1); skull.position.y = 0.1 * k; head.add(skull);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.03 * k, 0.03 * k, 0.05 * k), body); nose.position.set(0, 0.09 * k, 0.11 * k); head.add(nose);
  for (const [s, x] of [['L', 1], ['R', -1]]) {
    const ua = joint('upperArm' + s, chest, [0.17 * x, 0.2, 0]), la = joint('lowerArm' + s, ua, [0.02 * x, -0.27, -0.01]), hand = joint('hand' + s, la, [0.01 * x, -0.25, 0.01]);
    limb(ua, [0.02 * x, -0.27, -0.01], 0.042); limb(la, [0.01 * x, -0.25, 0.01], 0.036); limb(hand, [0, -0.07, 0], 0.032, light);
    const ul = joint('upperLeg' + s, hips, [0.095 * x, -0.03, 0]), ll = joint('lowerLeg' + s, ul, [0.005 * x, -0.4, 0.01]), foot = joint('foot' + s, ll, [0, -0.39, -0.02]);
    limb(ul, [0.005 * x, -0.4, 0.01], 0.066); limb(ll, [0, -0.39, -0.02], 0.048); limb(foot, [0, -0.04, 0.15], 0.036, light);
  }
  root.userData.map = {
    hips: 'hips', spine: 'spine', chest: 'chest', head: ['neck', 'head'],
    armL: ['upperArmL', 'lowerArmL', 'handL'], armR: ['upperArmR', 'lowerArmR', 'handR'],
    legL: ['upperLegL', 'lowerLegL', 'footL'], legR: ['upperLegR', 'lowerLegR', 'footR'],
  };
  return root;
}

// Weapon path in the root's space for a whole retimed attack, sampled far above the frame rate.
// Feed it to the slash ribbon and to hit tests, so both follow the true arc instead of 3-5 frames.
export function bakeWeaponPath(rig, sampleAt, duration, weapon, { base = 0.15, tip = 1, rate = 720 } = {}) {
  const n = Math.ceil(duration * rate) + 1, path = [];
  const inv = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const t = Math.min(duration, i / rate);
    rig.apply(sampleAt(t));
    rig.root.updateMatrixWorld(true);
    inv.copy(rig.root.matrixWorld).invert();
    const at = (d) => A(new THREE.Vector3(0, 0, d).applyMatrix4(weapon.matrixWorld).applyMatrix4(inv));
    path.push({ t, base: at(base), tip: at(tip) });
  }
  return path;
}
