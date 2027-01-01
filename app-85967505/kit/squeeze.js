// 形のデータを縮みやすく並べ替える: 成分ごとに前との差を取り、上位・下位バイトに分けて並べる（gzip がよく効く）
// 並び: [ {T, count, size} の順の配列 ]。squeeze は梱包のとき、unsqueeze はゲームの中で使う
export function squeeze(arr, size) {
  const B = arr.BYTES_PER_ELEMENT, n = arr.length / size, out = new Uint8Array(arr.byteLength); let o = 0; const mask = B === 1 ? 0xff : B === 2 ? 0xffff : 0xffffffff;
  for (let c = 0; c < size; c++) { const d = new Uint32Array(n); let p = 0; for (let i = 0; i < n; i++) { const v = arr[i * size + c] & mask, s = B === 1 ? ((v - p) << 24) >> 24 : B === 2 ? ((v - p) << 16) >> 16 : (v - p) | 0; d[i] = ((s << 1) ^ (s >> 31)) & mask; p = v; } for (let b = 0; b < B; b++) for (let i = 0; i < n; i++) out[o++] = (d[i] >>> (8 * b)) & 255; }
  return out;
}
export function unsqueeze(bytes, T, size) {
  const B = T.BYTES_PER_ELEMENT, len = bytes.length / B, n = len / size, out = new T(len); let o = 0;
  for (let c = 0; c < size; c++) { let p = 0; const o1 = o + n, o2 = o1 + n, o3 = o2 + n; for (let i = 0, j = c; i < n; i++, j += size) { let z = bytes[o + i]; if (B > 1) z |= bytes[o1 + i] << 8; if (B > 2) z = (z | (bytes[o2 + i] << 16) | (bytes[o3 + i] << 24)) >>> 0; p = (p + ((z >>> 1) ^ -(z & 1))) | 0; out[j] = p; } o += n * B; }
  return out;
}
