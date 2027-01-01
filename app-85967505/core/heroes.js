// 3人のヒーロー。技の中身は match.js の useAbility にある。
export const HEROES = {
  nagi: {
    name: 'ナギ', role: '偵察', color: '#3fd0c2', line: '風は、もう答えを知ってる。',
    passive: { name: '風読み', text: '撃った敵の位置が、少しのあいだミニマップに出る。' },
    tactical: { name: '索敵だこ', text: '小さなたこを飛ばし、22 m以内の敵を壁ごしに映す。', cool: 24, key: 'Q' },
    ultimate: { name: '追い風', text: '8秒間、味方全員の足と再装填が速くなる。', charge: 105, key: 'Z' },
  },
  gantetsu: {
    name: 'ガンテツ', role: '守り', color: '#f0a63a', line: '下がってろ。ここは通さねえ。',
    passive: { name: '頑丈な手', text: '味方を起こすのが速く、起きた味方の体力も多い。' },
    tactical: { name: 'ついたて', text: '弾を止める板を立てる。350ダメージで壊れる。', cool: 22, key: 'Q' },
    ultimate: { name: '吹き返し', text: 'まわりの敵を吹き飛ばし、味方のシールドを50回復する。', charge: 115, key: 'Z' },
  },
  hibari: {
    name: 'ヒバリ', role: '突撃', color: '#ff6b57', line: '置いてくよ、ついてきて！',
    passive: { name: '二段跳び', text: '空中でもう一度跳べる。' },
    tactical: { name: '疾風', text: '向いている方向へ一気に進む。2回までためられる。', cool: 13, charges: 2, key: 'Q' },
    ultimate: { name: '上昇気流', text: '25秒残る打ち上げ台を置く。味方も敵も使える。', charge: 85, key: 'Z' },
  },
};
export const HERO_IDS = Object.keys(HEROES);
