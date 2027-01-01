// Drives the *_twist_* helper bones that gnm_to_glb.py writes. Without this, twisted arms and legs collapse like a candy wrapper.
//
//   const twist = new TwistBones(gltf.scene);      // once per character, also after SkeletonUtils.clone
//   poseTheBones(); twist.update();                // every frame, after posing and before rendering
//
// Each helper follows one bone and takes only a fraction of the twist of its driver (swing-twist decomposition, as GNM does).
export class TwistBones {
  constructor(root) {
    this.items = [];
    root.traverse((bone) => {
      const t = bone.userData?.twist;
      const driver = t && root.getObjectByName(t.driver);
      if (driver) this.items.push({ bone, driver, factor: t.factor, axis: t.axis, rest: t.rest });
    });
  }

  update() {
    for (const { bone, driver, factor, axis: a, rest: r } of this.items) {
      const q = driver.quaternion;
      // p = inverse(rest) * q: the pose of the driver without its rest rotation
      const x = r[3] * q.x - r[0] * q.w - r[1] * q.z + r[2] * q.y;
      const y = r[3] * q.y - r[1] * q.w - r[2] * q.x + r[0] * q.z;
      const z = r[3] * q.z - r[2] * q.w - r[0] * q.y + r[1] * q.x;
      const w = r[3] * q.w + r[0] * q.x + r[1] * q.y + r[2] * q.z;
      const sign = w < 0 ? -1 : 1;                 // q and -q are the same rotation; take the short way round
      const half = factor * Math.atan2(sign * (x * a[0] + y * a[1] + z * a[2]), sign * w);
      bone.quaternion.set(0, 0, Math.sin(half), Math.cos(half));
    }
  }
}
