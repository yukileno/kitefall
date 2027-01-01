// 武器の数字。recoil(i) は i 発目の跳ね上がり [上, 右]（度）。毎回ほぼ同じ形なので、撃ち込むと覚えられる。
const s = Math.sin;
export const AMMO = { light: { name: 'ライト弾', max: 180, box: 40, color: '#ffe14a', glow: [1.7, 1.25, 0.2] }, heavy: { name: 'ヘビー弾', max: 150, box: 36, color: '#2affc8', glow: [0.15, 1.7, 1.25] }, shell: { name: 'ショット弾', max: 32, box: 8, color: '#ff4d9d', glow: [1.9, 0.3, 1.0] } };

export const WEAPONS = {
  suzume: {
    name: 'バイト9', kind: 'ピストル', ammo: 'light', dmg: 21, head: 1.6, leg: 0.9, rpm: 400, auto: false, mag: 14, reload: 1.35, reloadEmpty: 1.65, speed: 460,
    hip: 1.5, ads: 0.12, move: 0.9, bloom: 0.35, adsTime: 0.14, sprintOut: 0.12, raise: 0.28, zoom: 1.15, falloff: [22, 45, 0.75], loud: 40, tier: 0,
    recoil: (i) => [0.75, 0.22 * s(i * 1.9)], settle: 11, kick: 0.75,
  },
  tsubame: {
    name: 'ワスプ', kind: 'サブマシンガン', ammo: 'light', dmg: 13, head: 1.5, leg: 0.9, rpm: 990, auto: true, mag: 28, reload: 1.7, reloadEmpty: 2.05, speed: 440,
    hip: 2.1, ads: 0.3, move: 0.7, bloom: 0.14, adsTime: 0.17, sprintOut: 0.15, raise: 0.34, zoom: 1.2, falloff: [16, 38, 0.7], loud: 42, tier: 1,
    recoil: (i) => [i < 6 ? 0.42 : 0.3, i < 6 ? -0.08 : 0.34 * s((i - 6) * 0.42)], settle: 10, kick: 0.5,
  },
  ibuki: {
    name: 'ヴォルテクス', kind: 'アサルトライフル', ammo: 'heavy', dmg: 17, head: 1.75, leg: 0.85, rpm: 660, auto: true, mag: 24, reload: 2.1, reloadEmpty: 2.55, speed: 620,
    hip: 3.1, ads: 0.1, move: 1.2, bloom: 0.2, adsTime: 0.24, sprintOut: 0.2, raise: 0.42, zoom: 1.5, falloff: [45, 90, 0.8], loud: 58, tier: 1,
    recoil: (i) => [i < 4 ? 0.62 : i < 12 ? 0.44 : 0.3, i < 4 ? 0.06 : i < 11 ? 0.26 : i < 18 ? -0.34 : 0.3], settle: 9, kick: 0.8,
  },
  shirasagi: {
    name: 'ゼロレイ', kind: 'スナイパー', ammo: 'heavy', dmg: 44, head: 2.0, leg: 0.85, rpm: 215, auto: false, mag: 9, reload: 2.35, reloadEmpty: 2.9, speed: 880,
    hip: 4.6, ads: 0.02, move: 1.9, bloom: 0.9, adsTime: 0.32, sprintOut: 0.25, raise: 0.5, zoom: 3, scope: true, falloff: [120, 200, 0.9], loud: 80, tier: 2,
    recoil: (i) => [1.7, 0.4 * s(i * 2.3)], settle: 7, kick: 1.5,
  },
  taiko: {
    name: 'オーバーロード', kind: 'ショットガン', ammo: 'shell', dmg: 11, pellets: 9, head: 1.25, leg: 0.95, rpm: 66, auto: false, mag: 6, reload: 0.62, single: true, reloadStart: 0.4, speed: 380,
    hip: 3.1, ads: 2.3, move: 0.3, bloom: 0, adsTime: 0.2, sprintOut: 0.18, raise: 0.42, zoom: 1.12, falloff: [9, 24, 0.45], loud: 60, tier: 1,
    recoil: () => [3.4, 0.5], settle: 6, kick: 2.2, pump: true,
  },
};
export const WEAPON_IDS = Object.keys(WEAPONS);
for (const [id, w] of Object.entries(WEAPONS)) { w.id = id; w.gap = 60 / w.rpm; w.pellets ??= 1; }
export const newGun = (id) => ({ id, mag: WEAPONS[id].mag, cool: 0, shots: 0, sinceShot: 9, bloom: 0 });
export const dps = (w) => (w.dmg * w.pellets * w.rpm) / 60;
export const falloff = (w, d) => { const [a, b, m] = w.falloff; return d <= a ? 1 : d >= b ? m : 1 - ((1 - m) * (d - a)) / (b - a); };
