// 3人のヒーロー。技の中身は match.js の useAbility にある。id（nagi など）は内部の名前で、画面には出ない。
export const HEROES = {
  nagi: {
    name: 'リンクス', role: '偵察', color: '#19f0e0', line: 'もう見えてる。全部ね。',
    passive: { name: 'シグナル傍受', text: '撃った敵の位置が、少しのあいだミニマップに出る。' },
    tactical: { name: 'スキャンドローン', text: '小さなドローンを飛ばし、22 m以内の敵を壁ごしに映す。', cool: 24, key: 'Q' },
    ultimate: { name: 'オーバークロック', text: '8秒間、味方全員の足と再装填が速くなる。', charge: 105, key: 'Z' },
  },
  gantetsu: {
    name: 'グリッド', role: '守り', color: '#ffc21a', line: '下がってろ。ここは通さない。',
    passive: { name: '強化アーム', text: '味方を起こすのが速く、起きた味方の体力も多い。' },
    tactical: { name: 'ホロシールド', text: '弾を止める光の壁を立てる。350ダメージで壊れる。', cool: 22, key: 'Q' },
    ultimate: { name: 'EMPブラスト', text: 'まわりの敵を吹き飛ばし、味方のシールドを50回復する。', charge: 115, key: 'Z' },
  },
  hibari: {
    name: 'フレア', role: '突撃', color: '#ff2e88', line: '置いてくよ、ついてきて！',
    passive: { name: 'エアジャンプ', text: '空中でもう一度跳べる。' },
    tactical: { name: 'ターボダッシュ', text: '向いている方向へ一気に進む。2回までためられる。', cool: 13, charges: 2, key: 'Q' },
    ultimate: { name: 'グラビティリフト', text: '25秒残る打ち上げ台を置く。味方も敵も使える。', charge: 85, key: 'Z' },
  },
};
export const HERO_IDS = Object.keys(HEROES);
