// 体の動き。プレイヤーもボットも同じ規則で動く。速さの数字は全部 MOVE にまとめてある。
import { SOLID } from './world.js';
import { clamp, wrap } from './math.js';

export const MOVE = {
  radius: 0.36, stand: 1.8, crouch: 1.25, low: 0.95, eyeStand: 1.64, eyeCrouch: 1.1, eyeLow: 0.72, eyeDown: 0.55,
  walk: 4.9, sprint: 7.5, crouchSpeed: 2.7, adsScale: 0.62, downSpeed: 1.35, backScale: 0.86,
  accel: 62, friction: 9.5, stopSpeed: 2.2,
  gravity: 18.5, jump: 7.1, step: 0.46, coyote: 0.11, buffer: 0.13, maxFall: 42,
  airAccel: 26, airCap: 1.35, airTurn: 1.75,
  slideMin: 5.4, slideBoost: 2.9, slideCap: 10.6, slideFriction: 3.1, slideEnd: 3.1, slideCooldown: 1.5, slideSlope: 15, slideTurn: 1.1, slideJumpKeep: 0.985,
  climbSpeed: 4.7, climbMax: 2.35, mantleReach: 2.05, mantleMin: 0.5,
  zipSpeed: 11.5, zipReach: 2.3,
};
const M = MOVE;

export function createBody(x, y, z, yaw = 0) {
  return {
    x, y, z, vx: 0, vy: 0, vz: 0, yaw, pitch: 0,
    height: M.stand, eye: M.eyeStand, grounded: true, sprinting: false, crouching: false, sliding: false, slideTime: 0, slideReady: 0,
    air: 0, jumpWant: 0, climbing: false, climbed: 0, wallX: 0, wallZ: 0, mantle: null, zip: null, zipCool: 0, doubleJump: false, jumpsLeft: 0,
    lastFall: 0, slopeX: 0, slopeZ: 0, down: false, speedScale: 1, prevCrouch: false, surf: '', padCool: 0,
  };
}

// input: { mx 右+, mz 前+, jump 押した瞬間, crouch 押している, sprint, ads, use }
// ev(name, data) は音や揺れのための合図。
export function stepBody(b, input, dt, map, ev = () => {}) {
  const w = map.world;
  b.slideReady = Math.max(0, b.slideReady - dt); b.zipCool = Math.max(0, b.zipCool - dt); b.padCool = Math.max(0, b.padCool - dt);
  b.jumpWant = input.jump ? M.buffer : Math.max(0, b.jumpWant - dt);
  if (b.mantle) { stepMantle(b, dt, ev); setHeight(b, w, input.crouch, dt); return; }
  if (b.zip) { stepZip(b, input, dt, map, ev); setHeight(b, w, false, dt); return; }

  let mx = input.mx, mz = input.mz; const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
  const s = Math.sin(b.yaw), c = Math.cos(b.yaw), wx = mx * c - mz * s, wz = -mx * s - mz * c; // 望む向き（世界）
  const wl = Math.hypot(wx, wz), speed = Math.hypot(b.vx, b.vz);
  const crouchEdge = input.crouch && !b.prevCrouch; b.prevCrouch = input.crouch;

  b.sprinting = !b.down && !input.crouch && !input.ads && input.sprint && mz > 0.35 && !b.sliding;

  b.wasSliding = b.sliding;
  // ---- 滑り込み
  if (!b.down && b.grounded && !b.sliding && input.crouch && (crouchEdge || b.justLanded) && speed > M.slideMin) {
    b.sliding = true; b.slideTime = 0;
    if (b.slideReady <= 0) {
      const to = Math.max(speed, Math.min(M.slideCap, speed + M.slideBoost)); b.vx *= to / speed; b.vz *= to / speed; b.slideReady = M.slideCooldown;
    }
    ev('slide', speed);
  }
  b.justLanded = false;
  if (b.sliding && (!input.crouch || !b.grounded && b.air > 0.35 || b.down)) b.sliding = false;

  // 跳ぶコマでは地面の摩擦をかけない。滑りから跳んだ勢いがここで消えると、つながりが悪くなる
  const leaving = b.jumpWant > 0 && !b.down && (b.grounded || b.air < M.coyote);
  if (leaving) { if (!b.wasSliding && speed > M.sprint) { b.vx *= 0.95; b.vz *= 0.95; } }
  else if (b.grounded) {
    b.climbed = 0;
    if (b.sliding) {
      b.slideTime += dt;
      // 下り坂で速くなり、上り坂で遅くなる
      const g = -M.slideSlope; b.vx += b.slopeX * g * dt; b.vz += b.slopeZ * g * dt;
      const v = Math.hypot(b.vx, b.vz), k = Math.max(0, v - M.slideFriction * dt) / Math.max(1e-6, v); b.vx *= k; b.vz *= k;
      if (wl > 0.1) turnVelocity(b, wx / wl, wz / wl, M.slideTurn * dt);
      if (v < M.slideEnd) { b.sliding = false; }
    } else {
      let want = b.down ? M.downSpeed : input.crouch ? M.crouchSpeed : b.sprinting ? M.sprint : M.walk;
      if (input.ads && !b.down) want *= M.adsScale; if (mz < -0.1) want *= M.backScale;
      want *= wl * b.speedScale;
      const v = Math.hypot(b.vx, b.vz), drop = Math.max(v, M.stopSpeed) * M.friction * dt, k = v > 1e-6 ? Math.max(0, v - drop) / v : 0; b.vx *= k; b.vz *= k;
      if (wl > 1e-3) {
        const dx = wx / wl, dz = wz / wl, along = b.vx * dx + b.vz * dz, add = clamp(want - along, 0, (M.accel + M.friction * want) * dt); b.vx += dx * add; b.vz += dz * add;
      }
    }
  } else {
    b.air += dt;
    if (wl > 1e-3 && !b.climbing) {
      // 空中: 少しだけ足せる加速と、速さを変えずに向きだけ曲げる力
      const dx = wx / wl, dz = wz / wl, along = b.vx * dx + b.vz * dz, cap = Math.max(M.airCap, 0), add = clamp(cap - along, 0, M.airAccel * dt);
      b.vx += dx * add; b.vz += dz * add;
      if (along > 0.2) turnVelocity(b, dx, dz, M.airTurn * dt);
    }
  }

  // ---- 跳ぶ
  if (b.jumpWant > 0 && !b.down) {
    if (b.grounded || b.air < M.coyote) {
      b.vy = M.jump; b.grounded = false; b.air = M.coyote; b.jumpWant = 0; b.jumpsLeft = b.doubleJump ? 1 : 0;
      if (b.wasSliding) { b.vx *= M.slideJumpKeep; b.vz *= M.slideJumpKeep; b.sliding = false; ev('slidejump'); } else ev('jump');
    } else if (b.jumpsLeft > 0 && !b.climbing && b.air > 0.18) {
      b.jumpsLeft--; b.vy = M.jump * 0.95; b.jumpWant = 0; b.climbed = 0;
      if (wl > 0.1) { const v = Math.max(speed, 5.2); b.vx = b.vx * 0.35 + (wx / wl) * v * 0.65; b.vz = b.vz * 0.35 + (wz / wl) * v * 0.65; }
      ev('airjump');
    }
  }

  // ---- 壁を登る・ふちに上がる
  const facingWall = b.wallT > 0 && wl > 0.1 && mz > 0.2 && (wx / wl) * b.wallX + (wz / wl) * b.wallZ < -0.55 && -s * b.wallX - c * b.wallZ < -0.5;
  b.wallT = Math.max(0, (b.wallT || 0) - dt);
  if (!b.down && !b.grounded && facingWall && !b.sliding) {
    if (tryMantle(b, w, ev)) return;
    if (b.vy < M.climbSpeed && b.climbed < M.climbMax && b.air > 0.12) { if (!b.climbing) ev('climb'); b.climbing = true; b.vy = M.climbSpeed; b.climbed += M.climbSpeed * dt; b.vx *= 0.8; b.vz *= 0.8; b.vx += wx * 0.6; b.vz += wz * 0.6; }
    else b.climbing = false;
  } else b.climbing = false;

  if (!b.grounded && !b.climbing) b.vy = Math.max(-M.maxFall, b.vy - M.gravity * dt);

  // ---- 動かす（速いときは小さく刻む）
  const hl = Math.hypot(b.vx, b.vz) * dt, n = Math.max(1, Math.ceil(hl / 0.22));
  for (let i = 0; i < n; i++) moveSlice(b, dt / n, w, ev);

  // ---- 打ち上げ台
  if (b.padCool <= 0) for (const p of map.pads) {
    if (Math.abs(b.y - p.y) < 1.2 && (b.x - p.x) ** 2 + (b.z - p.z) ** 2 < p.r * p.r) {
      b.vy = p.vy; if (p.vx || p.vz) { b.vx = p.vx; b.vz = p.vz; } b.grounded = false; b.air = M.coyote; b.climbed = 0; b.sliding = false; b.padCool = 0.4; b.jumpsLeft = b.doubleJump ? 1 : 0; ev('pad', p); break;
    }
  }
  setHeight(b, w, input.crouch, dt);
}

const slide = { x: 0, z: 0 };
let who = null;
function contact(nx, nz) {
  const into = who.vx * nx + who.vz * nz;
  if (into < 0) { who.vx -= nx * into; who.vz -= nz * into; }
  who.wallX = nx; who.wallZ = nz; who.wallT = 0.1;
}
function moveSlice(b, dt, w, ev) {
  who = b; slide.x = b.x + b.vx * dt; slide.z = b.z + b.vz * dt;
  const lift = b.grounded ? M.step : 0.12;
  w.pushOut(slide, M.radius, b.y + lift, b.y + b.height, contact);
  // 押し出しきれない隅では元の場所に残る
  if (!w.fits(slide.x, slide.z, M.radius - 0.04, b.y + lift, b.height - lift)) { slide.x = b.x; slide.z = b.z; b.vx *= 0.2; b.vz *= 0.2; }
  b.x = slide.x; b.z = slide.z;

  let ny = b.y + b.vy * dt;
  if (b.vy > 0) { const top = w.ceiling(b.x, b.z, M.radius - 0.06, b.y + b.height - 0.05); if (ny + b.height > top) { ny = Math.max(b.y, top - b.height); b.vy = 0; } }
  const g = w.ground(b.x, b.z, M.radius - 0.05, b.y + (b.grounded ? M.step : 0.14));
  if (b.vy <= 0 && ny <= g + (b.grounded ? M.step + 0.06 : 0)) {          // 接地、または段差に吸いつく
    if (!b.grounded) { b.lastFall = -b.vy; b.justLanded = true; ev('land', -b.vy); }
    b.grounded = true; b.air = 0; b.vy = 0; b.climbed = 0; b.jumpsLeft = 0; ny = b.y > g + 1e-3 && b.y - g < 0.6 ? Math.max(g, b.y - 9 * dt) : g;
    if (b.y < g) ny = Math.min(g, b.y + Math.max(7 * dt, (g - b.y) * 0.5)); // 段を上がるときもなめらかに
    b.slopeX = w.gSlopeX; b.slopeZ = w.gSlopeZ; b.surf = w.gCol?.mat ?? '';
  } else if (b.grounded) { b.grounded = false; b.air = 0; if (b.sliding) b.sliding = false; }
  b.y = ny;
}

function turnVelocity(b, dx, dz, max) {
  const v = Math.hypot(b.vx, b.vz); if (v < 0.5) return;
  const a = Math.atan2(b.vx, b.vz), d = wrap(Math.atan2(dx, dz) - a); if (Math.abs(d) > 2.4) return;
  const n = a + clamp(d, -max, max); b.vx = Math.sin(n) * v; b.vz = Math.cos(n) * v;
}

function tryMantle(b, w, ev) {
  const fx = -b.wallX, fz = -b.wallZ, px = b.x + fx * (M.radius + 0.32), pz = b.z + fz * (M.radius + 0.32);
  const top = w.ground(px, pz, 0.1, b.y + M.mantleReach);
  if (top < b.y + M.mantleMin) return false;
  if (!w.fits(px, pz, M.radius - 0.06, top + 0.03, M.crouch)) return false;
  if (w.ceiling(b.x, b.z, M.radius - 0.1, b.y + b.height - 0.05) < top + M.crouch) return false;
  const rise = top - b.y;
  b.mantle = { t: 0, time: 0.16 + rise * 0.13, x0: b.x, y0: b.y, z0: b.z, x1: px, y1: top, z1: pz, keep: Math.min(6.2, Math.max(3.8, Math.hypot(b.vx, b.vz))), fx, fz };
  b.climbing = false; b.vx = b.vy = b.vz = 0; ev('mantle', rise); return true;
}
function stepMantle(b, dt, ev) {
  const m = b.mantle; m.t += dt; const u = Math.min(1, m.t / m.time), up = 1 - (1 - Math.min(1, u / 0.72)) ** 2, over = Math.max(0, (u - 0.38) / 0.62);
  b.y = m.y0 + (m.y1 - m.y0) * up; b.x = m.x0 + (m.x1 - m.x0) * over; b.z = m.z0 + (m.z1 - m.z0) * over;
  if (u >= 1) { b.mantle = null; b.grounded = true; b.air = 0; b.climbed = 0; b.vx = m.fx * m.keep; b.vz = m.fz * m.keep; b.vy = 0; ev('mantled'); }
}

// 線の上で一番近い点
export function nearestZip(map, x, y, z, reach = M.zipReach) {
  let best = null, bd = reach;
  for (const l of map.zips) {
    const t = clamp(((x - l.a[0]) * l.dx + (y + 1.9 - l.a[1]) * l.dy + (z - l.a[2]) * l.dz), 0, l.len);
    const d = Math.hypot(l.a[0] + l.dx * t - x, (l.a[1] + l.dy * t - y - 1.9) * 0.7, l.a[2] + l.dz * t - z);
    if (d < bd) { bd = d; best = { line: l, t }; }
  }
  return best;
}
export function grabZip(b, map, ev = () => {}) {
  if (b.zip || b.zipCool > 0 || b.down) return false;
  const n = nearestZip(map, b.x, b.y, b.z); if (!n) return false;
  const f = -Math.sin(b.yaw) * n.line.dx - Math.cos(b.yaw) * n.line.dz;
  const dir = n.t < 1.5 ? 1 : n.t > n.line.len - 1.5 ? -1 : f >= 0 ? 1 : -1;
  b.zip = { line: n.line, t: n.t, dir, v: Math.max(4, Math.hypot(b.vx, b.vz)) }; b.sliding = b.climbing = false; b.grounded = false; ev('zip'); return true;
}
function stepZip(b, input, dt, map, ev) {
  const z = b.zip, l = z.line; z.v = Math.min(M.zipSpeed, z.v + 22 * dt); z.t += z.v * z.dir * dt;
  const end = z.dir > 0 ? z.t >= l.len - 0.3 : z.t <= 0.3, t = clamp(z.t, 0.3, l.len - 0.3);
  const tx = l.a[0] + l.dx * t, ty = l.a[1] + l.dy * t - 1.95, tz = l.a[2] + l.dz * t, k = 1 - Math.exp(-14 * dt);
  b.vx = l.dx * z.v * z.dir; b.vy = l.dy * z.v * z.dir; b.vz = l.dz * z.v * z.dir;
  b.x += (tx - b.x) * k + b.vx * dt * (1 - k); b.y += (ty - b.y) * k + b.vy * dt * (1 - k); b.z += (tz - b.z) * k + b.vz * dt * (1 - k); b.air = 0.2;
  if (end || b.jumpWant > 0 || b.down) {
    b.zip = null; b.zipCool = 0.45; b.jumpWant = 0; b.vy = b.down ? 0 : end ? 4.2 : 6.2; b.jumpsLeft = b.doubleJump ? 1 : 0; ev('zipoff');
  }
}

function setHeight(b, w, crouch, dt) {
  const goal = b.down ? M.low : b.sliding ? M.low : crouch ? M.crouch : M.stand;
  if (goal > b.height) {                                         // 頭上が空いているときだけ立つ
    const next = Math.min(goal, b.height + 5.5 * dt);
    if (b.mantle || w.ceiling(b.x, b.z, M.radius - 0.06, b.y + b.height - 0.05) >= b.y + next + 0.02) b.height = next;
  } else b.height = Math.max(goal, b.height - 7 * dt);
  b.crouching = !b.down && !b.sliding && b.height < M.stand - 0.2;
  const eye = b.down ? M.eyeDown : b.sliding ? M.eyeLow : b.height < M.crouch + 0.05 ? M.eyeCrouch : M.eyeCrouch + (b.height - M.crouch) / (M.stand - M.crouch) * (M.eyeStand - M.eyeCrouch);
  b.eye += (eye - b.eye) * (1 - Math.exp(-16 * dt));
}
export { SOLID };
