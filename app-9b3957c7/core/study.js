// 算数のごほうび。数字はここにまとめてある。出題の画面は src/study/quiz.js
import { WEAPONS, AMMO, newGun } from './weapons.js'; import { SHIELDS, MEDS, RULES } from './items.js';

// 出す数: 降下の前は5問、ブーストは1問、復活は3問正解
export const COUNT = { drop: 5, boost: 1, revive: 3 };
// 降下の前: 正解した数だけ、上から順にもらえる
export const GIFTS = [
  { name: 'ワスプ（サブマシンガン）', give: (a) => { a.guns[1] = newGun('tsubame'); a.cur = 1; more(a, 'light', 84); } },
  { name: 'シールド Lv2', give: (a) => shield(a, 2) },
  { name: 'ヴォルテクス（ライフル）', give: (a) => { a.guns[0] = newGun('ibuki'); a.cur = 0; more(a, 'heavy', 96); } },
  { name: 'シールド Lv3', give: (a) => shield(a, 3) },
  { name: '回復セットと必殺スキル', give: (a) => { med(a, 'battery', 1); med(a, 'kit', 1); med(a, 'spray', 1); a.ult = 1; } },
];
// ブースト: 効いている間にもう1問正解すると段が上がり、時間も元に戻る
export const BOOST = { time: 30, max: 3, dmg: [1, 1.15, 1.3, 1.45], speed: [1, 1.06, 1.1, 1.14], hp: 50, shield: 50, ult: 0.15 };

const more = (a, k, n) => { a.ammo[k] = Math.min(AMMO[k].max, a.ammo[k] + n); }, med = (a, k, n) => { a.meds[k] = Math.min(MEDS[k].max, a.meds[k] + n); }, shield = (a, t) => { a.tier = Math.max(a.tier, t); a.shield = SHIELDS[a.tier].max; };
export function giveDrop(a, n) { GIFTS.slice(0, n).forEach((g) => g.give(a)); }
export function giveBoost(a) {
  a.boost = a.boostT > 0 ? Math.min(BOOST.max, a.boost + 1) : 1; a.boostT = BOOST.time; a.hp = Math.min(RULES.hp, a.hp + BOOST.hp); a.shield = Math.min(SHIELDS[a.tier].max, a.shield + BOOST.shield); a.ult = Math.min(1, a.ult + BOOST.ult);
  for (const g of a.guns) if (g) { const w = WEAPONS[g.id]; g.mag = w.mag; more(a, w.ammo, AMMO[w.ammo].box); } if (a.act?.type === 'reload') a.act = null; return a.boost;
}
// 復活したときの持ち物。倒れただけなら、持っていた物はそのまま
export function giveBack(a) { a.hp = RULES.hp; if (!a.guns[0] && !a.guns[1]) { a.guns = [newGun('suzume'), newGun('tsubame')]; a.cur = 1; more(a, 'light', 140); med(a, 'cell', 2); med(a, 'spray', 2); } shield(a, 2); }
