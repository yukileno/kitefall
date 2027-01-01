// 算数の出題画面、学年と単元えらび、学習の記録。
// 問題づくり（questions / words / tips / choices / qdata / sansu）は「つみきロワイヤル」の game/js をそのまま写したもの。直すときはあちらで直して写し直す。
import { GRADES, LV, units, unitName, question, right, math, comma, answer } from './questions.js';
import { tier, words } from './words.js';
import { COUNT } from '../core/study.js';
const KEY = 'kitefall.study', WAIT = 2000, GAP = 3, BACK = [1, 3, 7]; // まちがえたら解説を2秒見せる／3問あとにもう一度／正解した次の日・3日後・7日後にも同じ単元を出す
const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);

// 場面ごとの言葉。1・2年はひらがな、3・4年は習っていない漢字をひらく
const SAY = {
  low: { drop: 'しゅつげきの まえに 5もん', boost: 'さんすう ブースト', revive: '3もんで ふっかつ', back: 'もどる', game: 'ゲームに もどる', later: 'あとで', give: 'あきらめる', sure: 'もういちど おすと おわり', go: 'しゅつげき', live: 'ふっかつする', more: 'もう 1もん', one: 'せいかいすると つよくなる', left: (n) => `あと ${n}もん せいかいで ふっかつ`, nth: (n, m) => `${n} / ${m}もんめ`, got: (g) => `${g} を ゲット！`, gifts: ['ワスプ', 'シールド Lv2', 'ヴォルテクス', 'シールド Lv3', 'かいふくと ひっさつ'], up: (l) => `ブースト Lv${l}！ こうげきと あしが つよくなる。たいりょくと シールド +50、たまも ふえる`, old: 'まえに まちがえた たんげん', note: 'せいかいした かずだけ、もちものが つよくなる' },
  mid: { drop: '出げきの前に5問', boost: '算数ブースト', revive: '3問でふっかつ', back: 'もどる', game: 'ゲームにもどる', later: 'あとで', give: 'あきらめる', sure: 'もう一度おすと終わり', go: '出げき', live: 'ふっかつする', more: 'もう1問', one: '正かいすると強くなる', left: (n) => `あと${n}問正かいでふっかつ`, nth: (n, m) => `${n} / ${m}問目`, got: (g) => `${g}をゲット！`, gifts: ['ワスプ', 'シールド Lv2', 'ヴォルテクス', 'シールド Lv3', '回ふくとひっさつ'], up: (l) => `ブースト Lv${l}！ こうげきと足が強くなる。体力とシールド +50、たまもふえる`, old: '前にまちがえた単元', note: '正かいした数だけ、持ち物が強くなる' },
  high: { drop: '出撃の前に5問', boost: '算数ブースト', revive: '3問で復活', back: 'もどる', game: 'ゲームにもどる', later: 'あとで', give: 'あきらめる', sure: 'もう一度押すと終わり', go: '出撃', live: '復活する', more: 'もう1問', one: '正解すると強くなる', left: (n) => `あと${n}問正解で復活`, nth: (n, m) => `${n} / ${m}問目`, got: (g) => `${g}をゲット！`, gifts: ['ワスプ', 'シールド Lv2', 'ヴォルテクス', 'シールド Lv3', '回復と必殺'], up: (l) => `ブースト Lv${l}！ こうげきと足が強くなる。体力とシールド +50、弾もふえる`, old: '前にまちがえた単元', note: '正解した数だけ、持ち物が強くなる' },
};

// ---------------------------------------------------------------- 記録と、次に出す問題（画面を使わない）
const blank = () => ({ u: {}, lv: {}, up: {}, miss: [], back: [], n: 0, units: [] }); // 学年ごと。units が空なら全部の単元
export class Study {
  // url = { grade, units }: アドレスで決められた学年と単元
  constructor({ store, url = {}, day = today } = {}) { try { this.store = store ?? globalThis.localStorage; } catch { /* 保存できないブラウザ */ } this.day = day; this.url = url.grade ? url : null; this.D = this.#load(); this.grade = url.grade || this.D.grade; this.begin(); }
  #load() {
    let s = {}; try { s = JSON.parse(this.store.getItem(KEY) || '{}') || {}; } catch { /* 保存できないブラウザ */ }
    const D = { grade: GRADES.includes(s.grade) ? s.grade : 5, level: s.level ?? 'auto', left: s.left ?? null, g: {} };
    for (const g of GRADES) { const o = s.g?.[g] || {}, b = blank(); for (const k in b) if (o[k] != null) b[k] = o[k]; b.units = b.units.filter((u) => unitName(g, u)); D.g[g] = b; } return D;
  }
  save() { try { this.store.setItem(KEY, JSON.stringify(this.D)); } catch { /* 同上 */ } }
  begin() { this.recent ??= []; this.m = { n: 0, ok: 0 }; this.last = 0; this.olds = 0; } // 1試合ぶん
  get S() { return this.D.g[this.grade]; }
  get all() { return units(this.grade).map((u) => u.no); }
  get units() { const L = this.url?.units?.length ? this.url.units : this.S.units; return L.length ? L : this.all; }
  get label() { const n = this.units.length; return n === this.all.length ? '全部の単元' : n === 1 ? unitName(this.grade, this.units[0]) : `${n}個の単元`; }
  setGrade(g) { if (g !== this.grade) this.url = null; this.grade = this.D.grade = g; this.D.left = null; this.save(); }
  setUnits(L) { this.url = null; this.D.grade = this.grade; this.S.units = L.length === this.all.length ? [] : L; this.D.left = null; this.save(); }
  setLevel(v) { this.D.level = v; this.D.left = null; this.save(); }
  erase(g) { this.D.g[g] = { ...blank(), units: this.D.g[g].units }; this.D.left = null; this.save(); }

  // 答えずに閉じたり、ページを開き直したりしても、同じ問題から始まる（やさしい問題が出るまでやり直せない）
  next(kind) {
    const L = this.D.left; if (L && L.g === this.grade && this.units.includes(L.u)) return L;
    const q = this.#pick(kind); this.D.left = q; this.save(); return q;
  }
  // 新しい1問。直前の5問と、やり直しを待っている問題とは同じにならないようにする
  #fresh(u, lv) { const no = new Set([...this.recent, ...this.S.miss.map((q) => q.q + q.a)]); let q, i = 0; do q = question(this.grade, u, lv); while (no.has(q.q + q.a) && ++i < 12); return q; }
  #pick(kind) {
    const S = this.S, U = this.units, miss = S.miss.find((q) => q.due <= S.n && U.includes(q.u)); if (miss) return { ...miss, again: true };
    if (kind === 'drop' && this.olds < 2) { const b = S.back.find((x) => x.day <= this.day() && U.includes(x.u)); if (b) { this.olds++; return { ...this.#fresh(b.u, b.lv), old: true }; } } // 日をあけた復習は、数を変えて出す
    const w = U.map((u) => { const [n, ok] = S.u[u] || [0, 0]; return (1 + (n ? 1.5 * (1 - ok / n) : 0.5)) * (u === this.last ? 0.2 : 1); }); let r = Math.random() * w.reduce((a, b) => a + b, 0), i = 0; while (i < w.length - 1 && (r -= w[i]) > 0) i++;
    const u = U[i]; this.last = u; return this.#fresh(u, this.D.level === 'auto' ? S.lv[u] || 0 : Number(this.D.level));
  }
  // first: 1回目で、ヒントを見ずに正解したか
  record(q, ok, first) {
    const S = this.S, s = (S.u[q.u] ||= [0, 0]); S.n++; s[0]++; this.m.n++; if (ok) { s[1]++; this.m.ok++; } this.D.left = null; this.recent = [...this.recent.slice(-4), q.q + q.a];
    const { again, old, due, ...o } = q, i = S.miss.findIndex((m) => m.q === q.q && m.a === q.a), j = S.back.findIndex((b) => b.u === q.u); void due;
    if (!ok) { if (i >= 0) S.miss[i].due = S.n + GAP; else S.miss.push({ ...o, due: S.n + GAP }); if (S.miss.length > 40) S.miss.shift(); if (j >= 0) S.back.splice(j, 1); }
    else {
      if (i >= 0) { S.miss.splice(i, 1); if (j < 0) S.back.push({ u: q.u, lv: q.lv, step: 0, day: this.day() + BACK[0] }); }
      if (old && j >= 0) { const b = S.back[j]; b.step++; if (b.step >= BACK.length) S.back.splice(j, 1); else b.day = this.day() + BACK[b.step]; }
    }
    if (this.D.level === 'auto' && !again) { const l = S.lv[q.u] || 0; if (!ok) { S.lv[q.u] = Math.max(0, l - 1); S.up[q.u] = 0; } else if (first) { S.up[q.u] = (S.up[q.u] || 0) + 1; if (S.up[q.u] >= 2 && l < 2) { S.lv[q.u] = l + 1; S.up[q.u] = 0; } } } this.save();
  }
}

// ---------------------------------------------------------------- 画面
export class Quiz {
  constructor(root, { url = {}, sound = () => {} } = {}) {
    this.study = new Study({ url }); this.sound = sound; this.on = false; const e = (this.el = document.createElement('section')); e.className = 'quiz'; e.hidden = true; root.append(e);
    e.innerHTML = `<div class="card" role="dialog" aria-modal="true" aria-labelledby="qk" tabindex="-1"><header><h2 id="qk"></h2><p class="nth"></p><p class="unit"></p><button class="quit"></button></header><ol class="gifts"></ol>
      <div class="paper"><div class="q"></div><div class="fig"></div></div><p class="tip"></p><div class="ans"></div><div class="res" aria-live="polite"></div><footer><p class="memo"></p><button class="hint">ヒント<kbd>H</kbd></button><button class="pass">わからない</button><button class="more"></button><button class="ok go"></button></footer></div>`;
    for (const k of ['card', 'nth', 'unit', 'quit', 'gifts', 'paper', 'q', 'fig', 'tip', 'ans', 'res', 'memo', 'hint', 'pass', 'more', 'ok']) this['$' + k] = e.querySelector('.' + k); this.$title = e.querySelector('h2');
    this.$quit.onclick = () => this.quit(); this.$hint.onclick = () => this.hint(); this.$pass.onclick = () => this.submit(null); this.$more.onclick = () => this.show(); this.$ok.onclick = () => this.enter();
    addEventListener('keydown', (ev) => { if (this.on) this.#key(ev); }, true); addEventListener('keyup', (ev) => { if (this.on) ev.stopPropagation(); }, true);
  }
  // kind: drop / boost / revive。each(正解か) は、ごほうびの文を返す。done は { ok 正解数, full やりとげたか } を受け取る
  open(kind, { each, done, good = 0, last = false } = {}) {
    Object.assign(this, { kind, each, done, good, last, cnt: 0, on: true, sure: false, need: COUNT[kind], w: words(this.study.grade), s: SAY[tier(this.study.grade)] }); if (kind === 'drop') this.study.begin(); this.el.hidden = false; this.el.dataset.kind = kind; this.$card.dataset.tier = tier(this.study.grade); this.$title.textContent = this.s[kind]; this.show();
  }
  show() {
    const { w, s, kind } = this, q = (this.q = this.study.next(kind)); this.st = 'ask'; this.v = ''; this.hinted = false; this.at = performance.now(); clearTimeout(this.tm); this.sound('open');
    this.#head(); this.$unit.innerHTML = `${q.again ? `<b>${w.again}</b>` : q.old ? `<b>${s.old}</b>` : ''}${unitName(q.g, q.u)}<small>${LV[q.lv]}</small>`; this.$q.innerHTML = math(q.q); this.$fig.innerHTML = q.f || ''; this.$fig.hidden = !q.f; this.$res.hidden = this.$tip.hidden = this.$more.hidden = true; this.$hint.hidden = !q.h; this.$pass.hidden = false; this.$memo.textContent = kind === 'drop' ? s.note : w.calm;
    this.#quitLabel(); const A = this.$ans; A.className = q.kind === 'num' ? 'ans keys' : 'ans sel'; A.innerHTML = ''; this.$ok.disabled = false; this.$ok.innerHTML = `${w.do}<kbd>Enter</kbd>`;
    if (q.kind === 'num') { A.innerHTML = `<p class="val"><span>${math(q.pre || '')}</span><output></output><span>${math(q.n || '')}</span></p><div class="pad"></div>`; for (const k of ['1', '2', '3', '4', '5', '⌫', '6', '7', '8', '9', '0', '.']) { const b = document.createElement('button'); b.textContent = k; b.tabIndex = -1; if (k === '⌫') b.setAttribute('aria-label', '1文字消す'); if (k === '.' && q.g < 3) b.style.visibility = 'hidden'; b.onclick = () => this.type(k); A.lastChild.append(b); } this.type(''); this.$ok.hidden = false; }
    else { q.c.forEach((c, i) => { const b = document.createElement('button'); b.innerHTML = `<kbd>${i + 1}</kbd><span>${math(c)}</span>`; b._c = c; b.onclick = () => this.submit(c); A.append(b); }); this.$ok.hidden = true; }
    this.$card.scrollTop = 0; this.$card.focus({ preventScroll: true });
  }
  #head() { const { s, kind } = this, n = Math.min(this.need, this.cnt + (this.st === 'ask' ? 1 : 0)); this.$nth.textContent = kind === 'drop' ? s.nth(n, this.need) : kind === 'revive' ? s.left(Math.max(0, this.need - this.good)) : s.one; this.$gifts.hidden = kind !== 'drop'; if (kind === 'drop') this.$gifts.innerHTML = s.gifts.map((g, i) => `<li class="${i < this.good ? 'on' : ''}">${g}</li>`).join(''); }
  #quitLabel() { const { s, kind } = this; this.$quit.textContent = this.sure ? s.sure : kind === 'drop' ? s.back : kind === 'boost' ? s.game : this.last ? s.give : s.later; this.$quit.classList.toggle('sure', this.sure); }
  type(k) { if (this.st !== 'ask') return; if (k === '⌫') this.v = this.v.slice(0, -1); else if (k === '.') { if (this.q.g > 2 && !this.v.includes('.')) this.v = (this.v || '0') + '.'; } else if (this.v.length < 10) this.v = (this.v === '0' ? '' : this.v) + k; this.$ans.querySelector('output').textContent = this.v.includes('.') ? this.v : comma(this.v); this.$ok.disabled = !this.v; }
  hint() { if (this.st !== 'ask' || !this.q.h) return; this.hinted = true; this.$tip.hidden = false; this.$tip.innerHTML = '<b>ヒント</b>' + math(this.q.h); this.$hint.hidden = true; }
  enter() { if (this.st === 'ask') { if (this.q.kind === 'num' && this.v) this.submit(this.v); } else if (!this.$ok.disabled) { if (this.end) this.close(true); else this.show(); } }
  // 正解のお祝い: 光る紙ふぶきと、つづけて正解した数
  #cheer() {
    const e = document.createElement('div'), n = this.row, low = this.$card.dataset.tier === 'low'; e.className = 'cheer'; e.innerHTML = `${Array.from({ length: 12 + Math.min(18, n * 4) }, (_, i) => { const a = Math.random() * 6.283, d = 9 + Math.random() * 15; return `<i style="--x:${(Math.cos(a) * d).toFixed(1)}em;--y:${(Math.sin(a) * d * 0.6 - 3).toFixed(1)}em;--r:${(Math.random() * 900 - 450) | 0}deg;--c:${['#19e6ff', '#ff2e9a', '#ffe03a', '#9dff2e'][i % 4]}"></i>`; }).join('')}${n > 1 ? `<b>${low ? `${n}もん つづけて せいかい！` : `${n}問連続正解！`}</b>` : ''}`; this.el.append(e); setTimeout(() => e.remove(), 1500);
  }
  submit(v) {
    if (this.st !== 'ask' || performance.now() - this.at < 300) return; const { q, w, s, kind } = this, ok = v != null && right(q, v); this.st = 'res'; this.cnt++; if (ok) this.good++; this.study.record(q, ok, ok && !this.hinted); const gift = this.each?.(ok) || (ok && kind === 'drop' ? s.got(s.gifts[this.good - 1]) : ''); this.row = ok ? (this.row ?? 0) + 1 : 0; this.sound(ok ? 'right' : 'wrong', this.row); if (ok) this.#cheer();
    this.end = kind === 'drop' ? this.cnt >= this.need : kind === 'boost' ? true : this.good >= this.need; this.sure = false; this.#quitLabel(); this.#head();
    for (const b of this.$ans.querySelectorAll('button')) { b.disabled = true; if (b._c === q.a) b.classList.add('yes'); else if (b._c && b._c === v) b.classList.add('no'); } if (q.kind === 'num') { this.$ans.lastChild.hidden = true; const o = this.$ans.firstChild; o.classList.add(ok ? 'yes' : 'no'); o.hidden = v == null; }
    this.$res.hidden = false; this.$res.className = 'res ' + (ok ? 'yes' : 'no'); const ex = q.e && q.e !== '＝' + q.a ? `<p>${math(q.e)}</p>` : ''; this.$res.innerHTML = `<h3>${ok ? w.ok : v == null ? w.pass : w.ng}${ok ? '' : `<span>${w.ans} <b>${answer(q)}</b></span>`}</h3>${ex}${!ok && q.h ? `<p>${math(q.h)}</p>` : ''}${gift ? `<p class="gift">${gift}</p>` : ''}`;
    this.$tip.hidden = this.$hint.hidden = this.$pass.hidden = true; this.$ok.hidden = false; this.$ok.innerHTML = `${this.end ? (kind === 'drop' ? s.go : kind === 'boost' ? s.game : s.live) : ok ? w.next : w.other}<kbd>Enter</kbd>`; this.$more.hidden = kind !== 'boost'; this.$more.innerHTML = `${s.more}<kbd>B</kbd>`; this.$memo.textContent = ok ? '' : w.later;
    this.$ok.disabled = this.$more.disabled = !ok; if (!ok) this.tm = setTimeout(() => { this.$ok.disabled = this.$more.disabled = false; }, WAIT); this.$card.scrollTop = 9999; // まちがえたときは、解説を読む時間をとる
  }
  quit() { if (performance.now() - this.at < 300) return; if (this.st === 'res' && this.end) return this.enter(); if (this.kind === 'revive' && this.last && !this.sure) { this.sure = true; this.#quitLabel(); return; } this.close(false); } // 最後の1人のときは、うっかり終わらないように2回押す
  close(full) { clearTimeout(this.tm); this.on = false; this.el.hidden = true; const d = this.done; this.done = this.each = null; d?.({ ok: this.good, full }); }
  #key(e) {
    const c = e.code, d = c.match(/^(?:Digit|Numpad)(\d)$/)?.[1]; e.stopPropagation(); if (/^F\d/.test(e.key) || c === 'Tab') return; if (e.ctrlKey || e.metaKey || e.altKey) { if (c === 'KeyW') e.preventDefault(); return; } if (c === 'Space' && document.activeElement?.tagName === 'BUTTON') return; e.preventDefault(); if (e.repeat && c !== 'Backspace' || performance.now() - this.at < 300) return; // 撃つキーなどを押したまま開いたとき
    if (c === 'Escape') return this.quit(); if (c === 'Enter' || c === 'NumpadEnter') return this.enter(); if (this.st === 'res') { if (c === 'KeyB' && !this.$more.hidden && !this.$more.disabled) this.show(); return; }
    if (c === 'KeyH') return this.hint(); if (this.q.kind === 'num') { if (d) this.type(d); else if (c === 'Period' || c === 'NumpadDecimal') this.type('.'); else if (c === 'Backspace' || c === 'Delete') this.type('⌫'); } else if (d && this.q.c[d - 1] !== undefined) this.submit(this.q.c[d - 1]);
  }

  // ---- 学年・単元えらびと、学習の記録（Screens の重ね画面の中身）
  setupHtml() {
    const t = this.study, pick = (k, L, on) => `<div class="picks" data-k="${k}">${L.map(([v, n]) => `<button data-v="${v}" class="${String(v) === String(on) ? 'on' : ''}">${n}</button>`).join('')}</div>`;
    return `<div class="fields"><label>学年</label>${pick('grade', GRADES.map((g) => [g, g + '年']), t.grade)}<label>むずかしさ</label>${pick('level', [['auto', '自動'], ...LV.map((n, i) => [i, n])], t.D.level)}<label>単元</label><div class="picks" data-k="units"><button data-v="all">全部選ぶ</button><button data-v="none">全部外す</button></div></div><div class="units">${units(t.grade).map((u) => `<label><input type="checkbox" value="${u.no}" ${t.units.includes(u.no) ? 'checked' : ''}>${u.no} ${u.name}</label>`).join('')}</div><p class="small">${t.url?.units?.length ? 'このページのアドレスで、出す単元が決められています。' : '出したい単元だけを選べます。何も選ばないと、全部の単元から出ます。'}</p>`;
  }
  bindSetup(box, redraw) {
    const t = this.study, checks = () => [...box.querySelectorAll('.units input')], units_ = () => t.setUnits(checks().filter((i) => i.checked).map((i) => Number(i.value)));
    box.querySelectorAll('.picks').forEach((p) => p.addEventListener('click', (e) => { const b = e.target.closest('button'), v = b?.dataset.v; if (!b) return; if (p.dataset.k === 'grade') { t.setGrade(Number(v)); redraw(); } else if (p.dataset.k === 'level') { t.setLevel(v === 'auto' ? v : Number(v)); redraw(); } else { checks().forEach((i) => { i.checked = v === 'all'; }); units_(); } })); checks().forEach((i) => i.addEventListener('change', units_));
  }
  recordHtml(g = this.study.grade) {
    const S = this.study.D.g[g]; let n = 0, ok = 0; const rows = units(g).map((u) => { const [a, b] = S.u[u.no] || [0, 0], p = a ? Math.round((b / a) * 100) : 0; n += a; ok += b; return `<tr class="${a ? '' : 'none'}"><th>${u.no} ${u.name}</th><td>${a ? `${b} / ${a}` : '－'}</td><td><i style="width:${p}%"></i></td><td>${a ? p + '%' : ''}</td></tr>`; }).join('');
    const miss = [...S.miss].reverse().map((q) => `<li><small>${unitName(q.g, q.u)}</small><div>${math(q.q)}</div>${q.f ? `<div class="fig">${q.f}</div>` : ''}<p>答え <b>${answer(q)}</b> ${q.e ? math(q.e) : ''}</p></li>`).join('');
    return `<div class="picks" data-k="see">${GRADES.map((x) => `<button data-v="${x}" class="${x === g ? 'on' : ''}">${x}年</button>`).join('')}</div><p>${n ? `${g}年の問題を ${n}問といて、<b>${ok}問</b>正解` : `${g}年の記録は、まだありません。`}</p><table>${rows}</table>${miss ? `<h3>もう少しの問題（${S.miss.length}問）</h3><ol>${miss}</ol>` : ''}${n ? `<div class="btns"><button data-v="erase">${g}年の記録を消す</button></div>` : ''}<p class="small">記録は、このブラウザの中だけに残ります。</p>`;
  }
  bindRecord(box, redraw, g = this.study.grade) { let sure = false; box.querySelectorAll('[data-k=see] button').forEach((b) => b.addEventListener('click', () => redraw(Number(b.dataset.v)))); const x = box.querySelector('[data-v=erase]'); x?.addEventListener('click', () => { if (!sure) { sure = true; x.textContent = 'もう一度押すと消えます'; return; } this.study.erase(g); redraw(g); }); }
}
