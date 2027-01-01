// 算数の問題を1問ずつ作る（1〜6年）。画面とは切りはなしてある
import { UNITS, gcd, table } from './sansu.js';
import { BANK } from './qdata.js';
import { tip } from './tips.js';
import { FR, number, rnd, shuf, wrong } from './choices.js';

export const GRADES = [1, 2, 3, 4, 5, 6];
export const units = g => BY[g], unitName = (g, u) => BY[g]?.find(x => x.no === u)?.name || '';
const BY = Object.fromEntries(GRADES.map(g => [g, UNITS.filter(u => u.g === g).map(u => ({ no: u.no, name: u.name.replace(/（\d年(?:・(.+))?）/, (_, s) => s ? `（${s}）` : '') }))])), GEN = Object.fromEntries(UNITS.map(u => [u.g + '-' + u.no, u.fn]));
export const LV = ['きほん', 'ふつう', 'チャレンジ'];

// 分数のたし算・ひき算の途中の式（通分したところ）を入れる
function steps(e) {
  const p = e.split('＝'), T = [...p[0].matchAll(new RegExp(FR, 'g'))], o = p[0].match(/[＋−]/); if (T.length !== 2 || !o || p.length !== 2) return e; const l = +T[0][3] * +T[1][3] / gcd(+T[0][3], +T[1][3]), t = T.map(([, w, n, m]) => `${w || ''}{${n * l / m}/${l}}`); return `${p[0]}＝${t[0]}${o[0]}${t[1]}＝${p[1]}`;
}

// ---- 1問を作る。kind: num=数を入力 / sel=選ぶ
// 作り直すもの: 小数で答える問題なのにわり切れない数、「0km850m」「2m0cm」のような書き方、マイナスになる式、たてと横が同じ長さの「長方形」、4つの辺が同じ「平行四辺形」
const again = (g, r) => (g === 5 && /小数で答え/.test(r.q) && r.a.includes('{')) || /-\d/.test(r.q + r.a) || /^0(km|kg|m)|[a-zA-Z分]0(mm|cm|dL|m|g|秒)$/.test(r.a) || (g === 4 && /長方形の面積は|長方形の横は|平行四辺形のまわり/.test(r.q) && square(r)) || (/最頻値/.test(r.q) && !mode(r.q));
const mode = q => { const c = {}; q.match(/\d+/g).forEach(v => { c[v] = (c[v] || 0) + 1; }); const n = Object.values(c).sort((a, b) => b - a); return n[0] > n[1]; };
const square = r => { const [a, b] = (/面積は？/.test(r.q) ? r.e : /横は/.test(r.q) ? r.q.match(/たてが(\d+)/)[1] + ' ' + r.a : r.q).match(/\d+/g); return a === b; };
// 図と問題文を見やすくする
const up = (f, h) => f.replace(/viewBox="0 0 ([\d.]+) ([\d.]+)"/, (_, w, H) => `viewBox="0 ${-h} ${w} ${+H + h}"`), CUBE = '<svg viewBox="0 0 110 100" preserveAspectRatio="xMidYMid meet" fill="none" stroke="#000" stroke-width="1.2"><polygon points="8,34 68,34 68,94 8,94"/><polygon points="8,34 34,10 94,10 68,34"/><polygon points="68,34 94,10 94,70 68,94"/></svg>';
function tidy(g, r) {
  let { q, f } = r; if (/<text x="14" y="8" font-size="9"/.test(f)) f = up(f.replace('<text x="14" y="8"', '<text x="14" y="-2"'), 11); // グラフの単位が、いちばん上の目もりの数字と重なっていた
  if (q.startsWith('↑の目もり')) { q = q.replace('↑', '「あ」'); f = up(f.replace(/y="8" font-size="10"([^>]*)>あ/, 'y="5" font-size="12"$1>あ'), 6); } // 図の印は「あ」で、「↑」ではない
  if (q === '図の形の面積は？') f = f.replace(/<text x="([\d.]+)" y="([\d.]+)" font-size="10" text-anchor="start"/, (_, x, y) => `<text x="${x - 8}" y="${y}" font-size="10" text-anchor="end"`); // 2つの長さの字が重なっていた
  if (q === 'あの角度は何度？') { const b = +r.e.match(/−(\d+)/)[1], put = (t, w, mid, size) => { const R = w < 60 ? 46 : 27, a = mid * Math.PI / 180; f = f.replace(new RegExp(`<text [^>]*>${t}<`), `<text x="${(85 + R * Math.cos(a)).toFixed(1)}" y="${(80 - R * Math.sin(a) + 4).toFixed(1)}" font-size="${size}" text-anchor="middle" fill="#000" stroke="none">${t}<`); }; put(b + '°', b, b / 2, 11); put('あ', 180 - b, 90 + b / 2, 12); } // せまい角の字が線と重なっていた
  if (g === 4 && /^立方体/.test(q)) f = CUBE; return { ...r, q, f }; // 直方体の図が付いていた
}
// もとの問題では答えがいつも「20m以上30m未満」なので、人数のちらばりを変える
function classes(r) { const i = rnd(4), top = 9 + rnd(5), n = [0, 1, 2, 3].map(k => k === i ? top : 1 + rnd(top - 2)); return { ...r, a: `${i * 10 + 10}m以上${i * 10 + 20}m未満`, f: table([['記録(m)', '人数'], ['10以上20未満', n[0]], ['20〜30', n[1]], ['30〜40', n[2]], ['40〜50', n[3]]]) }; }
export function make(g, u, lv) {
  let r, i = 0; do r = GEN[g + '-' + u](lv); while (again(g, r) && ++i < 50); r = tidy(g, r); if (/階級は/.test(r.q)) r = classes(r);
  if (g === 6 && /逆数/.test(r.q) && r.a.includes('{')) r = { ...r, a: r.q.replace(/^\{(\d+)\/(\d+)\}.*$/, '{$2/$1}') }; if (g === 2 && r.a.startsWith('(例)')) r = { ...r, a: r.a.slice(3) };
  const it = { g, u, lv, q: r.q, a: r.a, f: r.f, e: g === 5 && u === 9 ? steps(r.e) : r.e, h: tip(g, u, r.q, r.a) }, m = number(g, u, r.q, r.a);
  if (m) return { ...it, kind: 'num', a: m[2].replace(/,/g, ''), pre: m[1], n: m[3] };
  const c = shuf([r.a, ...wrong(g, u, r.q, r.a, r.f)]), last = v => /^(どちら|おなじ)/.test(v); if (c.length < 4) c.sort((x, y) => last(x) - last(y) || (x > y ? 1 : -1)); return { ...it, kind: 'sel', q: r.q.replace('書きましょう', g < 4 ? 'えらびましょう' : '選びましょう'), c };
}
const key = b => b.q.replace(/[\d.]+/g, '#'), seen = new Set();
// 並べてある問題（5年だけ）
export function fromBank(u, lv) { // 同じ形の問題が続かないよう、形を選んでから数を選ぶ
  let L = BANK.filter(b => b.u === u && b.lv === lv); if (!L.length) return null; const f = L.filter(b => !seen.has(b.id)); if (f.length) L = f; const ks = [...new Set(L.map(key))], k = ks[rnd(ks.length)]; L = L.filter(b => key(b) === k); const b = L[rnd(L.length)]; seen.add(b.id);
  return { g: 5, u, lv, q: b.q, a: b.a, f: '', e: b.e, h: b.h || '', n: b.n || '', pre: '', kind: b.c ? 'sel' : 'num', c: b.c && shuf(b.c), id: b.id };
}
export const hasBank = (u, lv) => BANK.some(b => b.u === u && b.lv === lv);
export const question = (g, u, lv) => (g === 5 && hasBank(u, lv) && Math.random() < .5 && fromBank(u, lv)) || make(g, u, lv);
export const right = (q, v) => q.kind === 'num' ? v !== '' && Math.abs(Number(v) - Number(q.a)) < 1e-9 : v === q.a;

// ---- 表示。{2/3} を分数の形にする
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
export const math = s => esc(s).replace(/\{([^/}]+)\/([^}]+)\}/g, '<span class="fr"><i>$1</i><i>$2</i></span>').replace(/\n/g, '<br>');
export const comma = s => String(s).replace(/^\d{4,}/, v => v.replace(/\B(?=(\d{3})+(?!\d))/g, ','));
export const answer = q => q.kind === 'num' ? math((q.pre || '') + comma(q.a) + (q.n || '')) : math(q.a);
