// まちがいの選択肢を作る。子どもがよくするまちがい（くり上がりわすれ、分母どうしをたす、逆数にしない など）を先に入れる
import { fr, gcd } from './sansu.js';
export const rnd = n => Math.floor(Math.random() * n), shuf = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const FR = /(\d+)?\{(\d+)\/(\d+)\}/;
const all = s => [...s.matchAll(new RegExp(FR, 'g'))].map(t => [(+t[1] || 0) * +t[3] + +t[2], +t[3]]), raw = (n, m) => `{${n}/${m}}`;
const uniq = (a, L, n = 3) => [...new Set(L)].filter(v => v && v !== a).slice(0, n), others = (a, L) => shuf(L.filter(v => v !== a)).slice(0, 3);

// ---- 答えを入力にするか、選ぶ形にするか。単位や形で答えが分かってしまうものは、選ぶ形にする
const PICK = { 1: { 10: /./ }, 2: { 3: /時こく/, 7: /どれだけ/, 14: /あわせた/ }, 3: { 4: /時こくは/, 8: /何km何m/, 10: /全体の|−.*＝$/, 16: /./ }, 6: { 11: /角の大きさ/, 12: /式で/ } };
export const number = (g, u, q, a) => a.includes('あまり') || PICK[g]?.[u]?.test(q) ? null : a.match(/^([^\d{]*)([\d,]+(?:\.\d+)?)([^\d{、：]*)$/);

// ---- 分数（約分した形）
function wrongFr(g, u, q, a) {
  const [, w = 0, n, m] = a.match(FR).map((v, i) => i ? +(v || 0) : v), t = a.match(FR)[0], i = a.indexOf(t), pre = a.slice(0, i), suf = a.slice(i + t.length), ok = w + n / m, out = [], ov = [ok];
  const add = (N, M, far) => { if (!(N > 0 && M > 0) || M > 400 || out.length > 2) return; const v = N / M; if ((!far && (v > ok * 3 || v < ok / 5)) || ov.some(o => Math.abs(o - v) < 1e-9)) return; ov.push(v); out.push(pre + fr(N, M) + suf); };
  const T = all(q), N = w * m + n;
  if (g === 6) {
    const [A, M] = T[0] || [], [B, K] = T[1] || [], k = +(q.match(/(?:×|÷|を)(\d+)(?:＝|人)/)?.[1] || q.match(/ペンキ(\d+)dL/)?.[1] || q.match(/^(\d+)[×÷]/)?.[1] || 0), S = [];
    if (u === 3) { if (/÷|等分/.test(q)) S.push([A * k, M], [A, M + k]); else S.push([A, M * k], [A + k, M], [A * k, M * k]); }
    if (u === 4) { if (k) S.push([A, M * k], [k * M + A, M]); else { S.push([A * K, M * B], [A * B, M + K]); if (/^\d+\{/.test(q)) S.unshift([M * K + (A - M) * B, M * K]); } }
    if (u === 5) { const z = q.match(/^(\d+)\.(\d)÷/); if (z) S.push([+(z[1] + z[2]) * A, M * 10]); else if (k) S.push([k * A, M], [A, M * k]); else if (T.length > 2) { const [C, L] = T[2]; S.push([A * B * C, M * K * L], [M * K * C, A * B * L]); } else S.push([A * B, M * K], /重さ/.test(q) ? [A * K, M * B] : [M * B, A * K]); }
    if (u === 10) { const [x, y] = q.match(/(\d+)：(\d+)/).slice(1).map(Number); S.push([y, x], [x, x + y]); }
    for (const [x, y] of S) add(x, y, true);
  } else if (T.length > 1) { const [[A, M], [B, K]] = T, l = M * K / gcd(M, K), s = q.includes('＋') ? 1 : -1; add(Math.abs(A + s * B), s > 0 ? M + K : Math.abs(M - K)); add(Math.abs(A + s * B), l); } // 分母をそろえずに計算したとき
  if (g === 5 && /÷/.test(q) && n < m) { const v = m / n; if (Math.abs(v - ok) > 1e-9) { ov.push(v); out.push(fr(m, n)); } }
  for (const [x, y] of shuf([[N + 1, m], [N - 1, m], [N, m + 1], [N + 2, m], [N, m - 1]])) add(x, y); for (let k = 3; out.length < 3; k++) add(N + k, m, true); return out.slice(0, 3);
}
// 分数（3・4年: 約分しない形。3年は1より大きい分数を出さない）。sh は、1より大きいときの書き方
function wrongRaw(g, q, a) {
  const T = all(q), K = T[0][1], suf = a.endsWith('m') ? 'm' : '', body = suf ? a.slice(0, -1) : a, N = all(body)[0]?.[0] ?? +body * K, P = T.map(t => t[0]), imp = /^\{(\d+)\//.test(body) && N > K, w = +(q.match(/^(\d+)\{/)?.[1] || 0), nn = w ? P[0] - w * K : 0;
  const sh = v => v < K || imp ? raw(v, K) : v % K ? `${Math.floor(v / K)}${raw(v % K, K)}` : String(v / K), C = [];
  if (/仮分数で/.test(q)) C.push([raw(w + nn, K), (w + nn) / K], [raw(w * nn + K, K), (w * nn + K) / K]);
  else if (/こ分は/.test(q)) C.push([raw(1, N), 1 / N], [raw(N, K + 1), N / (K + 1)]);
  else if (/＋|あわせて/.test(q)) { const W = Math.floor(N / K); C.push(N > K ? (N % K ? [`${W}${raw(N % K, K * 2)}`, W + N % K / K / 2] : null) : [raw(N, K * 2), N / K / 2]); }
  else if (/^1−/.test(q)) C.push([raw(P[0], K), P[0] / K]);
  else if (/−/.test(q) && N > K) C.push([sh(N + K), (N + K) / K]);
  for (const v of shuf([N + 1, N - 1, N > K ? N + K : N + 2, N > K ? N - K : N - 2])) if (v > 0 && (v % K || imp)) C.push([sh(v), v / K]);
  for (const v of [N + 3, N + 2, N + 4]) C.push([sh(v), v / K]);
  for (const M of [K * 2, K + 1, K + 2]) C.push([raw(N, M), N / M]);
  const V = [N / K], out = []; for (const c of C) if (c && out.length < 3 && (g > 3 || c[1] < 1 || c[0] === '1') && !V.some(v => Math.abs(v - c[1]) < 1e-9)) { V.push(c[1]); out.push(c[0] + suf); } return out;
}

// ---- 時こく
const ampm = h => (h + 11) % 12 + 1, fun = m => '2579'.includes(String(m % 10)) ? 'ふん' : 'ぷん';
function wrongClock(g, q, a) {
  const [, H, half, M] = a.match(/^(\d+)(?:じ|時)(はん)?(?:(\d+)\D+)?$/), h = +H, m = +(M || 0), ji = g === 1 ? 'じ' : '時', f = (h, m) => m > 0 && m < 60 || m === 0 ? `${ampm(h)}${ji}${m ? m + (g === 1 ? fun(m) : '分') : ''}` : '';
  if (g === 1 && !M) { const s = half ? 'はん' : '', o = half ? '' : 'はん'; return uniq(a, half ? [`${ampm(h + 1)}じはん`, `${h}じ`, `${ampm(h - 1)}じはん`] : [`${h}じ${o}`, ...shuf([`${ampm(h + 1)}じ${s}`, `${ampm(h - 1)}じ${s}`])]); }
  const t = +(q.match(/(\d+)(?:分|ふん|ぷん) ?(?:後|前|あと)/)?.[1] || 0);
  if (t) { const T = h * 60 + m, g2 = v => f(Math.floor(v / 60), (v % 60 + 60) % 60), c = shuf([T + 10, T - 10, T + 5, T - 5].filter(v => v > 60)); return uniq(a, [g2(T - (/前/.test(q) ? -t : t)), g2(T + (/前/.test(q) ? 60 : -60)), ...c.map(g2)]); } // 時計を進めていない／1時間のくり上がりをわすれた
  return uniq(a, [f(m > 30 ? h + 1 : h - 1, m), m % 5 === 0 ? f(h, m / 5) : f(h, m + 5), ...shuf([f(h, m + 5), f(h, m - 5), f(h, m + 10), f(h, m - 10)])]); // 短いはりの読みちがい／長いはりの数字をそのまま読んだ
}

// ---- 単位が2つの答え（3cm3mm、1分49秒 など）
const RATIO = { cm: 10, L: 10, m: 100, km: 1000, kg: 1000, 分: 60 }, SMALL = { cm: 'mm', L: 'dL', m: 'cm', km: 'm', kg: 'g', 分: '秒' };
function wrongPair(q, a) {
  const [, B, big0, S, small0] = a.match(/^(?:(\d+)(km|kg|cm|m|L|分))?(?:(\d+)(mm|cm|dL|m|g|秒))?$/), big = big0 || 'kg', small = small0 || SMALL[big], r = RATIO[big], b = +(B || 0), s = +(S || 0), T = b * r + s, f = (b, s) => (b ? b + big : '') + (s ? s + small : ''), g = v => v > 0 ? f(Math.floor(v / r), v % r) : '';
  const near = r === 10 ? [T + 1, T - 1, T + 10, T - 10] : r === 100 ? [T + 10, T - 10, T + 100, T - 100] : r === 60 ? [T + 10, T - 10, T + 60] : [T + 100, T - 100, T + 1000, T - 1000];
  const slip = r === 60 ? [T >= 100 ? f(Math.floor(T / 100), T % 100) : ''] : r === 10 ? [s && s !== b ? f(s, b) : ''] : [s % 10 === 0 && s ? f(b, s / 10) : s * 10 < r ? f(b, s * 10) : '']; // けたの取りちがい
  return uniq(a, [...(s ? slip : []), ...shuf(near).map(g)]);
}

const SHAPE2 = ['三角形', '四角形', '長方形', '正方形', '直角三角形'], SHAPE4 = ['台形', '平行四辺形', 'ひし形', '長方形', '正方形'];
export function wrong(g, u, q, a, f) {
  if (g === 5) return five(q, a); let m;
  if (g < 5 && a.includes('あまり')) { const [, Q, k, r, k2] = a.match(/^(\d+)(こ )?あまり(\d+)(こ)?$/), b = +(q.match(/÷(\d+)/) || q.match(/を(\d+)人/))[1], w = (x, y) => `${x}${k || ''}あまり${y}${k2 || ''}`; return uniq(a, [w(Q - 1, +r + b), w(+Q + 1, b - r), w(Q, +r + 1), w(Q, r - 1)]); }
  if (/^\d+(じ|時)/.test(a)) return wrongClock(g, q, a);
  if ((g === 3 && u === 16) || (g === 4 && u === 14)) return wrongRaw(g, q, a);
  if (g === 2 && u === 17) return shuf([2, 3, 4, 5, 6, 8].map(k => raw(1, k)).filter(v => v !== a)).slice(0, 3);
  if (a.includes('{') && !/逆数/.test(q)) return wrongFr(g, u, q, a);
  if (g < 4 && /^\d+(km|kg|cm|m|L|分|g)(\d+(mm|cm|dL|m|g|秒))?$/.test(a)) return wrongPair(q, a);
  switch (g * 100 + u) {
    case 104: return ['ア', 'イ', 'ウ'].filter(v => v !== a);
    case 108: return others(a, ['いぬ', 'ねこ', 'うま', 'とり']);
    case 111: return [a === 'うえ' ? 'した' : 'うえ', 'おなじ'];
    case 123: return [{ ア: 'イ', イ: 'ア', あか: 'あお', あお: 'あか' }[a], 'おなじ'];
    case 212: return a === '同じ' ? ['ちがう'] : a === '四角形' ? ['三角形', '長方形', '正方形'] : others(a, SHAPE2);
    case 213: { const [x, y] = a.match(/\d+/g).map(Number), n = x * y; return shuf([[x, y - 1], [x, y + 1], [x + 1, y], [x - 1, y], [x + 1, y - 1]].filter(([i, j]) => i > 1 && j > 1 && i < 10 && j < 10 && i * j !== n)).slice(0, 3).map(v => v.join('×')); }
    case 216: return ['長方形', '三角形', '直角三角形'];
    case 311: return ['正方形', '長方形', '三角形'];
    case 317: return a === '同じ' ? ['ちがう'] : [a === '正三角形' ? '二等辺三角形' : '正三角形', '直角三角形'];
    case 401: { const [x, y] = a.match(/\d+/g).map(Number); return [`${x}兆${y / 10}億`, `${x}兆${y / 100}億`, `${x * 10 + y / 1000}億`]; }
    case 402: { const L = [...f.matchAll(/font-size="10"[^>]*>(\d+)</g)].map(t => +t[1]); return shuf(L.slice(1).map((v, i) => `${L[i]}月から${v}月`).filter(v => v !== a)).slice(0, 3); }
    case 405: return a === '垂直' ? ['平行', '対角線', '頂点'] : a === '平行' ? ['垂直', '対角線', '直角'] : /2組/.test(q) ? ['台形', '二等辺三角形', '正三角形'] : /4つの辺/.test(q) ? ['正方形', '長方形', '台形'] : others(a, SHAPE4);
    case 409: return [a === 'ゴムA' ? 'ゴムB' : 'ゴムA', 'どちらも同じ'];
    case 411: { const [x] = a.match(/\d+/g).map(Number), w = (i, j) => `${i}以上${j}以下`; return shuf([w(x, x + 10), w(x + 1, x + 10), w(x + 5, x + 14), w(x - 5, x + 15), w(x - 5, x + 5)]).slice(0, 3); }
    case 601: return a === '両方' ? ['線対称だけ', '点対称だけ', 'どちらでもない'] : /交わる/.test(a) ? ['ななめに交わる', '交わらない', '平行になる'] : [a === '点対称である' ? '点対称でない' : '点対称である'];
    case 604: { const [[n, k]] = all(q), V = [k / n], out = []; for (const [x, y] of [[n, k], [k - n, k], [k + n, n], [k, n + 1], [k + 1, n]]) if (x > 0 && !V.some(v => Math.abs(v - x / y) < 1e-9)) { V.push(x / y); out.push(raw(x, y)); } return out.slice(0, 3); }
    case 609: { const L = [10, 20, 30, 40].map(v => `${v}m以上${v + 10}m未満`); return L.filter(v => v !== a); }
    case 610: { const [x, y] = a.split('：').map(Number), out = [`${y}：${x}`], V = [x / y, y / x]; for (const [i, j] of shuf([[x + 1, y], [x, y + 1], [x - 1, y], [x, y - 1], [x + y, y]])) if (i > 0 && j > 0 && gcd(i, j) === 1 && !V.includes(i / j)) { V.push(i / j); out.push(`${i}：${j}`); } return out.slice(0, 3); }
    case 611: { const k = +q.match(/(\d+)倍/)[1]; return [`${k}倍`, `${k * k}倍`, `${raw(1, k)}倍`]; }
    case 612: { m = a.match(/＝(\d+)(.)x/); const [X, Y] = q.match(/x＝(\d+)のときy＝(\d+)/).slice(1).map(Number); return m[2] === '×' ? [`y＝${m[1]}÷x`, `y＝${X * Y}÷x`, `y＝x÷${m[1]}`] : [`y＝${m[1]}×x`, ...(Y % X ? [`y＝${Y}×x`] : [`y＝${Y / X}×x`]), `y＝x÷${m[1]}`]; }
  }
  throw Error(`選択肢を作れません: ${g}年 ${u} ${q} → ${a}`);
}

// ---- 5年
function five(q, a) {
  if (a.includes('{')) return wrongFr(5, 0, q, a);
  let m = a.match(/^(\d+)あまり([\d.]+)$/); if (m) { const b = +q.match(/÷([\d.]+)/)[1], Q = +m[1], r = +m[2], f = v => String(+v.toFixed(2)); return [`${Q}あまり${f(r * 10)}`, `${Q - 1}あまり${f(r + b)}`, `${f(Q / 10)}あまり${f(r)}`]; }
  if (a.includes('、')) {
    const L = a.split('、').map(Number); if (/倍数/.test(q)) { const g = L[0]; return [[1, g, 2 * g], [g, 2 * g, 4 * g], [2 * g, 3 * g, 4 * g]].map(v => v.join('、')); }
    const n = L[L.length - 1], k = 1 + rnd(L.length - 2), no = []; for (let i = 2; i < n; i++) if (n % i) no.push(i); return [L.filter((_, i) => i !== k), L.slice(1, -1), [...L, no[rnd(Math.min(no.length, 6))]].sort((x, y) => x - y)].map(v => v.join('、'));
  }
  if (/数$/.test(a)) return [a === '偶数' ? '奇数' : '偶数']; if (/^頂点/.test(a)) return ['D', 'E', 'F'].map(v => '頂点' + v).filter(v => v !== a); if (/^辺/.test(a)) return ['DE', 'DF', 'EF'].map(v => '辺' + v).filter(v => v !== a);
  if (a === 'A' || a === 'B') return [a === 'A' ? 'B' : 'A', 'どちらも同じ']; if (a === '長方形') return ['三角形', '円', '台形']; if (/柱$/.test(a)) { const C = ['三角柱', '四角柱', '五角柱', '六角柱', '七角柱', '八角柱'], i = C.indexOf(a); return i < 0 ? shuf(C).slice(0, 3) : [C[i ? i - 1 : 2], C[i < 5 ? i + 1 : 3], '円柱']; }
  throw Error('選択肢を作れません: ' + q + ' → ' + a);
}
