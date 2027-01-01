export const SHIELDS = [
  { max: 0, name: 'シールドなし', color: '#6d7480' }, { max: 50, name: 'シールド Lv1', color: '#dfe7ee', xp: 180 }, { max: 75, name: 'シールド Lv2', color: '#4aa8ff', xp: 420 },
  { max: 100, name: 'シールド Lv3', color: '#b06cff', xp: 800 }, { max: 125, name: 'シールド Lv4', color: '#ff5a4a', xp: Infinity },
];
export const MEDS = {
  cell: { name: 'シールドセル', time: 1.9, shield: 25, max: 6, short: 'セル' },
  battery: { name: 'シールドバッテリー', time: 3.6, shield: 999, max: 3, short: 'バッテリー' },
  spray: { name: '救急スプレー', time: 2.6, hp: 25, max: 6, short: 'スプレー' },
  kit: { name: '医療キット', time: 4.6, hp: 999, max: 3, short: 'キット' },
};
export const RULES = {
  hp: 100, downHp: 100, downTime: 48, reviveTime: 4.2, reviveHp: 35, finishTime: 1.55, finishRange: 1.9, melee: 30, meleeRange: 2.1, meleeCool: 0.85, useRange: 2.4,
  regenNone: true,
};
export const RING = [
  { wait: 70, shrink: 30, r: 50, dps: 2 }, { wait: 34, shrink: 26, r: 29, dps: 4 }, { wait: 26, shrink: 22, r: 15, dps: 8 }, { wait: 18, shrink: 18, r: 5.5, dps: 14 }, { wait: 9, shrink: 14, r: 0, dps: 24 },
];
