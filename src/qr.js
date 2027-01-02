/*
 * QR 그림을 만든다: 글(주소 한 줄)을 넣으면 검은 칸과 흰 칸의 네모 무늬가 나온다. 핸드폰 카메라로 비추면 그 글이 읽힌다.
 * 핸드폰으로 여는 화면이 가벼워야 해서 라이브러리를 묶지 않고 이 파일 하나로 한다. 그래서 꼭 필요한 것만 한다:
 * 글자는 바이트(UTF-8)로, 오류 고침은 M(무늬의 15%가 가려져도 읽힘), 크기는 1~10판(21~57칸)까지. 213바이트까지 담겨서 주소 한 줄에는 넉넉하다.
 * 규격은 ISO/IEC 18004 를 따른다. "QR 코드"는 (주)덴소웨이브의 등록상표다.
 */
/** 판(1~10)마다: 묶음 하나의 오류 고침 글자 수, 묶음 수, 묶음 하나의 자료 글자 수, 자료가 한 글자 더 긴 묶음 수 (오류 고침 M) */
const PLAN = [[10, 1, 16, 0], [16, 1, 28, 0], [26, 1, 44, 0], [18, 2, 32, 0], [24, 2, 43, 0], [16, 4, 27, 0], [18, 4, 31, 0], [22, 2, 38, 2], [22, 3, 36, 2], [26, 4, 43, 1]];
/** 무늬가 한쪽으로 쏠리지 않게 자료 칸을 뒤집는 여덟 가지 방법 (r: 줄, c: 칸) */
const MASKS = [(r, c) => (r + c) % 2, (r) => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => ((r >> 1) + (c / 3 | 0)) % 2, (r, c) => r * c % 2 + r * c % 3, (r, c) => (r * c % 2 + r * c % 3) % 2, (r, c) => (r * c % 3 + (r + c) % 2) % 2];
// 오류 고침 셈에 쓰는 곱셈표 (GF(256), x^8 + x^4 + x^3 + x^2 + 1)
const EXP = new Uint8Array(510), LOG = new Uint8Array(256); for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
const times = (x, y) => (x && y ? EXP[LOG[x] + LOG[y]] : 0);

/** 자료 글자들에 붙일 오류 고침 글자 n개 (리드 솔로몬) */
function mend(data, n) {
  let g = [1]; for (let i = 0; i < n; i++) { const next = new Array(g.length + 1).fill(0); g.forEach((k, j) => { next[j] ^= k; next[j + 1] ^= times(k, EXP[i]); }); g = next; }
  const rest = new Array(n).fill(0); for (const d of data) { const f = d ^ rest.shift(); rest.push(0); for (let j = 0; j < n; j++) rest[j] ^= times(g[j + 1], f); }
  return rest;
}
/** 덧붙이는 확인 비트 (BCH). value 를 위로 밀고, gen 으로 나눈 나머지를 아래에 붙인다 */
function guard(value, gen, len) { let x = value << len; for (let i = len + 7; i >= len; i--) if (x >> i & 1) x ^= gen << (i - len); return value << len | x; }
/** 읽기 어려운 무늬일수록 큰 값: 같은 색이 다섯 칸 넘게 이어짐, 같은 색 2x2 덩어리, 모서리 무늬와 닮은 줄, 검은 칸이 절반에서 벗어남 */
function cost(g, n) {
  let p = 0, dark = 0;
  for (let turn = 0; turn < 2; turn++) for (let i = 0; i < n; i++) {
    let run = 0, last = -1, seen = 0;
    for (let j = 0; j < n; j++) {
      const x = turn ? g[j * n + i] : g[i * n + j]; if (x === last) run++; else { if (run >= 5) p += run - 2; run = 1; last = x; }
      seen = (seen << 1 | x) & 0x7ff; if (j >= 10 && (seen === 0x5d0 || seen === 0x05d)) p += 40;
    }
    if (run >= 5) p += run - 2;
  }
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const x = g[r * n + c]; dark += x; if (r < n - 1 && c < n - 1 && x === g[r * n + c + 1] && x === g[r * n + n + c] && x === g[r * n + n + c + 1]) p += 3; }
  return p + 10 * Math.floor(Math.abs(dark * 20 / (n * n) - 10));
}

/**
 * 글을 QR 무늬로 바꾼다. 돌려주는 것: size(한 줄의 칸 수), cells(줄마다 이어 붙인 칸, 1이 검은 칸), version(판), mask(뒤집는 방법의 번호).
 * mask 를 0~7 로 주면 그 방법을 쓰고, 안 주면 가장 읽기 좋은 것을 고른다. 글이 너무 길면 오류를 던진다
 */
export function qr(text, mask = -1) {
  const bytes = [...new TextEncoder().encode(text)], v = PLAN.findIndex(([, a, d, b], i) => bytes.length <= a * d + b * (d + 1) - (i < 9 ? 2 : 3)) + 1;
  if (!v) throw new Error('QR 에 담기에는 글이 너무 길어요 (213바이트까지)');
  const [e, a, d, b] = PLAN[v - 1], total = a * d + b * (d + 1), n = v * 4 + 17;
  // 자료: 방식(바이트) 4비트, 글자 수, 글자들, 끝 표시. 남는 자리는 정해진 두 글자를 번갈아 채운다
  const bits = [], put = (value, len) => { for (let i = len - 1; i >= 0; i--) bits.push(value >> i & 1); };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16); for (const k of bytes) put(k, 8); put(0, Math.min(4, total * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const words = []; for (let i = 0; i < bits.length; i += 8) words.push(bits.slice(i, i + 8).reduce((s, x) => s << 1 | x, 0)); for (let i = 0; words.length < total; i++) words.push(i % 2 ? 0x11 : 0xec);
  // 묶음으로 나눠 오류 고침 글자를 붙이고, 묶음들의 글자를 하나씩 번갈아 늘어놓는다 (한 곳이 가려져도 여러 묶음이 조금씩만 다치게)
  const packs = []; for (let i = 0, at = 0; i < a + b; i++) { const data = words.slice(at, at += d + (i >= a)); packs.push([data, mend(data, e)]); }
  const line = []; for (let i = 0; i <= d; i++) for (const [data] of packs) if (i < data.length) line.push(data[i]); for (let i = 0; i < e; i++) for (const [, fix] of packs) line.push(fix[i]);
  // 정해진 무늬: 세 모서리의 큰 네모(둘레의 흰 띠까지), 작은 네모(2판부터), 점선 두 줄, 판 번호(7판부터). -1 은 아직 빈 칸
  const base = new Int8Array(n * n).fill(-1), set = (g, r, c, on) => { if (r >= 0 && r < n && c >= 0 && c < n) g[r * n + c] = on ? 1 : 0; };
  for (const [R, C] of [[0, 0], [n - 7, 0], [0, n - 7]]) for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) set(base, R + r, C + c, (r >= 0 && r <= 6 && (c === 0 || c === 6)) || (c >= 0 && c <= 6 && (r === 0 || r === 6)) || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
  const spots = v < 2 ? [] : v < 7 ? [6, n - 7] : [6, (n - 1) / 2, n - 7];
  for (const R of spots) for (const C of spots) if (base[R * n + C] < 0) for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) set(base, R + r, C + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  for (let i = 8; i < n - 8; i++) { if (base[6 * n + i] < 0) set(base, 6, i, i % 2 === 0); if (base[i * n + 6] < 0) set(base, i, 6, i % 2 === 0); }
  if (v > 6) for (let i = 0, x = guard(v, 0x1f25, 12); i < 18; i++) { set(base, i / 3 | 0, i % 3 + n - 11, x >> i & 1); set(base, i % 3 + n - 11, i / 3 | 0, x >> i & 1); }
  /** 오류 고침 단계(M)와 뒤집는 방법의 번호를 적는 15칸. 두 군데에 똑같이 적는다 */
  const note = (g, k) => { const x = guard(k, 0x537, 10) ^ 0x5412; for (let i = 0; i < 15; i++) { set(g, i < 6 ? i : i < 8 ? i + 1 : n - 15 + i, 8, x >> i & 1); set(g, 8, i < 8 ? n - i - 1 : i < 9 ? 7 : 14 - i, x >> i & 1); } set(g, n - 8, 8, 1); };
  note(base, 0);      // 자리를 먼저 맡아 둔다. 진짜 값은 방법을 고른 뒤에 적는다
  /** 빈 칸에 자료를 오른쪽 아래부터 두 칸씩 지그재그로 채우고, 고른 방법으로 뒤집는다 */
  const fill = (k) => {
    const g = Int8Array.from(base); let at = 0;
    for (let c = n - 1, up = true; c > 0; c -= 2, up = !up) { if (c === 6) c--; for (let i = 0; i < n; i++) { const r = up ? n - 1 - i : i; for (const cc of [c, c - 1]) if (base[r * n + cc] < 0) { g[r * n + cc] = ((line[at >> 3] ?? 0) >> (7 - (at & 7)) & 1) ^ (MASKS[k](r, cc) ? 0 : 1); at++; } } }
    note(g, k); return g;
  };
  let best = null; for (let k = 0; k < 8; k++) { if (mask >= 0 && k !== mask) continue; const g = fill(k), p = cost(g, n); if (!best || p < best.p) best = { g, p, k }; }
  return { size: n, cells: Uint8Array.from(best.g), version: v, mask: best.k };
}

/** QR 무늬를 SVG 의 path 글로 바꾼다. 가로로 이어진 검은 칸은 한 번에 그린다. 그림은 둘레에 흰 띠 네 칸을 두고 그려야 잘 읽힌다 */
export function qrPath({ size, cells }) {
  let d = ''; for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (cells[r * size + c]) { let len = 1; while (c + len < size && cells[r * size + c + len]) len++; d += `M${c} ${r}h${len}v1h-${len}z`; c += len - 1; }
  return d;
}

/** 글을 QR 그림(SVG 글)으로 바꾼다. 어두운 화면에서도 읽히게 바탕은 희게, 칸은 검게 칠하고, 둘레에 흰 띠 네 칸을 두른다. 글이 너무 길면 오류를 던진다 */
export function qrSvg(text) {
  const q = qr(text), n = q.size + 8;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${n} ${n}" shape-rendering="crispEdges"><path fill="#fff" d="M-4-4h${n}v${n}h-${n}z"/><path fill="#000" d="${qrPath(q)}"/></svg>`;
}
