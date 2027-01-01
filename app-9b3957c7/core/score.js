// 得点とコンボ。勝ち負けや強さには関係しない、気持ちよさのための数え方だけ（描画も音も知らない）
export const COMBO = { hold: 5, drain: 0.45, max: 5, chain: 7 };
export const MULTI = ['', 'TAKEDOWN', 'DOUBLE', 'TRIPLE', 'QUAD', 'PENTA', 'OVERKILL'], STREAK = { 3: 'ON FIRE', 5: 'UNSTOPPABLE', 8: 'LEGEND', 12: 'GODLIKE' };
// 条件つきのおまけ: [表示, 説明, 点]
export const BONUS = { first: ['FIRST STRIKE', '試合で最初の撃破', 100], head: ['HEADSHOT', '頭に命中', 50], far: ['LONG SHOT', '遠くから', 75], air: ['AIR SHOT', '空中から', 75], slide: ['SLIDE SHOT', '滑りながら', 50], clutch: ['CLUTCH', '体力わずかで逆転', 100], avenge: ['REVENGE', '仲間のかたき', 75] };
export const POINTS = { take: 200, multi: 150, finish: 50, squad: 400, revive: 150, evolve: 100, boost: 100, win: 2000, place: 150 };
export class Score {
  constructor() { Object.assign(this, { total: 0, heat: 0, wait: 0, best: 1, run: 0, runT: 0, chain: 0, chainT: 0, streak: 0, multi: 0, takes: 0, heads: 0, squads: 0, seen: new Map() }); }
  get mult() { return Math.min(COMBO.max, 1 + Math.floor(this.heat)); }
  get hot() { return this.heat >= COMBO.max - 1; }
  add(points, heat = 0) { const v = Math.round(points * this.mult); this.total += v; this.heat = Math.min(COMBO.max - 0.01, this.heat + heat); this.wait = COMBO.hold; this.best = Math.max(this.best, this.mult); return v; }
  // 弾が当たった。run = 途切れずに当てた数（音の高さに使う）
  hit(dmg, { head = false, broke = false } = {}) { this.run = this.runT > 0 ? this.run + 1 : 0; this.runT = 1.1; if (head) this.heads++; return { run: this.run, points: this.add(dmg + (head ? 10 : 0) + (broke ? 50 : 0), dmg / 110 + (broke ? 0.15 : 0)) }; }
  // 気絶か脱落をさせた。同じ相手のとどめは、別の撃破に数えない
  take(id, now, flags = []) {
    if (now - (this.seen.get(id) ?? -99) < 40) { this.seen.delete(id); return { again: true, points: this.add(POINTS.finish, 0.2) }; } this.seen.set(id, now); this.chain = this.chainT > 0 ? this.chain + 1 : 1; this.chainT = COMBO.chain; this.streak++; this.takes++; this.multi = Math.max(this.multi, this.chain);
    let points = this.add(POINTS.take + POINTS.multi * (this.chain - 1), 0.7); const extra = flags.map((k) => { const v = this.add(BONUS[k][2]); points += v; return { k, v }; }); return { multi: Math.min(this.chain, MULTI.length - 1), chain: this.chain, streak: STREAK[this.streak] ?? '', extra, points };
  }
  fall() { this.heat = 0; this.chain = 0; this.chainT = 0; this.streak = 0; this.run = 0; }
  tick(dt) { this.runT = Math.max(0, this.runT - dt); this.chainT = Math.max(0, this.chainT - dt); if (this.wait > 0) this.wait -= dt; else this.heat = Math.max(0, this.heat - COMBO.drain * dt); }
}
// 試合のあとの評価
export const rank = (score, place, of = 6) => { const v = score / 4200 + (of - place) / (of - 1) * 0.9 + (place === 1 ? 0.5 : 0); return v >= 2.4 ? 'S' : v >= 1.05 ? 'A' : v >= 0.45 ? 'B' : 'C'; };
// 経験値とレベル。上がると、自分の弾の光の色を選べるようになる
export const level = (xp) => Math.floor(Math.sqrt(Math.max(0, xp) / 1200)) + 1, need = (lv) => (lv - 1) ** 2 * 1200;
export const TRACERS = [{ k: 'ammo', name: '弾の種類の色', lv: 1 }, { k: 'cyan', name: 'シアン', lv: 2, color: '#19e6ff' }, { k: 'pink', name: 'ピンク', lv: 3, color: '#ff2e9a' }, { k: 'lime', name: 'ライム', lv: 5, color: '#9dff2e' }, { k: 'gold', name: 'ゴールド', lv: 7, color: '#ffc21a' }, { k: 'rainbow', name: 'レインボー', lv: 10, color: '#ffffff' }];
