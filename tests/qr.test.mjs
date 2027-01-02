// QR 그림 만드는 부품(src/qr.js): 널리 쓰는 라이브러리가 만든 무늬와 칸 하나까지 같은지, 규격대로 거꾸로 읽으면 넣은 글이 그대로 나오는지,
// 가장 작은 판과 읽기 좋은 무늬를 고르는지 본다. 거꾸로 읽는 코드는 부품의 것을 쓰지 않고 여기에 따로 적었다 (표도, 곱셈도, 칸을 도는 순서도)
import test from 'node:test'; import assert from 'node:assert/strict';
import { qr, qrPath, qrSvg } from '../src/qr.js';

/*
 * 견줄 무늬: qrcode-generator 2.0.4 (Kazuhiko Arase, MIT) 가 같은 글로 만든 것 (바이트 방식, 오류 고침 M, 뒤집는 방법은 그 라이브러리가 고른 것).
 * [글, 한 줄의 칸 수, 칸들을 줄 순서로 여덟 칸씩 묶은 16진수 글 (검은 칸이 1, 끝에 남는 자리는 0)]. 라이브러리는 이 저장소에 넣지 않고 결과만 적어 둔다
 */
const REF = [
  ['a', 21, 'feebfc15506e8ebb75a5dba12ec10d07faafe01b00b75a5d07f226ac1b3967cbe692006923fa65105836ba2f8dd79faebac1044a5fec4800'],
  ['https://myroom.example.com/phone', 29, 'fef9abfc10f7506eb2fcbb7414c5dba6762ec158a107faaaafe0087500a356092ea832d8eab4461b1a984f832a59309aa86d8ffd7b4422a5758027f6ae0a60b2d9f2aa44322139450e3f59fd006cd477fa3faa30497310ba2e9fddd19e2f6ea25d2704ef3a8fefe8a480'],
  ['내 방 찍기 https://example.com/phone', 29, 'fe74f3fc118a506ea446bb75dfa5dbab4b2ec157c107faaaafe01e5200be5e5be684a290e5e1eb84997368e4a964e26ea45d9489ce97e02c50a7cf884cf6c8e7f0a183e1275bb8195939b4fb80504c5ff8c4eb30535712bad04fbdd59308eeade58504b37defec355200'],
  ['https://example.com/' + 'room-'.repeat(20) + 'ab', 45, 'fef159338bfc14be6600906eb6dae974bb74b7cabfb5dbafd9fe23aec110b4580107faaaaaaaafe002ed1149009fe9efb834bb26bc93ffdaa3bbc1b34b4711846e01804970aedc9b4d70ff039765eb885767e2791784edfac68e0e7bbe43f4572e4ceaf36059fd1cf1716a62f81b14e34afe36fb81f8fc7a8c7ffc72eb19ea35abe91cab1013151f93ffc9ef9b4ec539f60ab7faff983631105ce3a872ce7f51841f0c6882c82df9c4ab6ac1113ebb0d06f18e848f6803b8030d056f8bffae02edd8c35beef0a83bc19559af38fa99f9807a6c7f6c73fa8c2b836a9055a718871fbabbefc18f95d600f69fb8ee889117162b0487201af67fecca5be16000'],
  ['Z'.repeat(213), 57, 'fec332b333333fc1071d666664906ea987533333cbb74d67a66666a5dba2b1aff33352ec14d31716667107faaaaaaaaaaafe0087e546666500a31442becccc92e82342966666a59cdd8754cccccd2c3b0e5a6666569db96c6accccccb3a21c0966666a597d52754cccccd28371e5a666656aefd758accccccaae138b966666a598dd7fd4cccccd29a7005a6666569ef2f68accccccb28efae966666a5898d67d4cccccd21ad0a5a6666569ee3750accccccb48579a966666a5abed73cfccccff311e0b5466667195aa330eacccdab145fdab16666c5bbe9f2dfccccbf2d2dab5da66659972a0b2accccdcb689d5889666699bfd112d4cccc8d0f156b9da6665984ae7b8accccdcbf69f9689666699b7c113d4cccc8d2c994c9da66659942cfe4accccdcb708b988966669984c707d4cccc8d24124b9da6665990647e4accccdcb54e38489666699a9831bd4cccc8d3f13429da66659903dd44fecccdfb0060f4b1666645bfa65b5accccab3043e2946666519ba58c4beccccfb5d23f6a96666992ea67ad34cccb3704f32d5a666598fe9e44b2cccd3280'],
];
const hex = ({ cells }) => { let out = ''; for (let i = 0; i < cells.length; i += 8) { let b = 0; for (let k = 0; k < 8; k++) b = b << 1 | (cells[i + k] ?? 0); out += b.toString(16).padStart(2, '0'); } return out; };
const unhex = (text, n) => ({ size: n, cells: Uint8Array.from({ length: n * n }, (_, i) => parseInt(text.slice(i >> 3 << 1, (i >> 3 << 1) + 2), 16) >> (7 - (i & 7)) & 1) });
const bytes = (text) => new TextEncoder().encode(text).length;

/* ---------- 규격(ISO/IEC 18004)대로 거꾸로 읽기 ---------- */
/** 판마다 작은 네모(자리 맞춤 무늬)의 가운데 줄과 칸 */
const ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50] };
/** 판마다 (오류 고침 M): [묶음 하나의 오류 고침 글자 수, 묶음 수] */
const BLOCKS = { 1: [10, 1], 2: [16, 1], 3: [26, 1], 4: [18, 2], 5: [24, 2], 6: [16, 4], 7: [18, 4], 8: [22, 4], 9: [22, 5], 10: [26, 5] };
/** 바이트 방식, 오류 고침 M 으로 판마다 담기는 글자 수 (규격의 표) */
const HOLDS = [14, 26, 42, 62, 84, 106, 122, 152, 180, 213];
/** 뒤집는 방법 여덟 가지: 참이면 그 칸(i 줄, j 칸)을 뒤집는다 */
const FLIP = [(i, j) => (i + j) % 2 === 0, (i) => i % 2 === 0, (i, j) => j % 3 === 0, (i, j) => (i + j) % 3 === 0, (i, j) => (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0, (i, j) => (i * j) % 2 + (i * j) % 3 === 0, (i, j) => ((i * j) % 2 + (i * j) % 3) % 2 === 0, (i, j) => ((i * j) % 3 + (i + j) % 2) % 2 === 0];
/** GF(256) 의 곱셈 (x^8 + x^4 + x^3 + x^2 + 1). 표 없이 한 비트씩 */
const mul = (a, b) => { let p = 0; for (; b; b >>= 1) { if (b & 1) p ^= a; a <<= 1; if (a & 256) a ^= 0x11d; } return p; };
/** 2진 다항식 나눗셈의 나머지. 0 이면 덧붙인 확인 비트가 맞다 */
const rest = (value, gen) => { const top = 31 - Math.clz32(gen); while (value && 31 - Math.clz32(value) >= top) value ^= gen << (31 - Math.clz32(value) - top); return value; };

/** 무늬를 읽어 { text, mask, version } 을 돌려준다. 정해진 무늬, 적어 둔 값, 오류 고침 글자, 남는 자리 채움이 규격과 다르면 시험이 깨진다 */
function read({ size: n, cells }) {
  const v = (n - 17) / 4, at = (r, c) => cells[r * n + c], fixed = new Uint8Array(n * n), keep = (r0, c0, r1, c1) => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) fixed[r * n + c] = 1; };
  assert.ok(Number.isInteger(v) && v >= 1 && v <= 10, `칸 수 ${n}`); assert.equal(cells.length, n * n);
  // 자료가 아닌 칸: 세 모서리(큰 네모, 흰 띠, 적어 둔 값), 점선 두 줄, 작은 네모, 판 번호
  keep(0, 0, 8, 8); keep(0, n - 8, 8, n - 1); keep(n - 8, 0, n - 1, 8); keep(6, 0, 6, n - 1); keep(0, 6, n - 1, 6);
  const small = ALIGN[v].flatMap((r) => ALIGN[v].map((c) => [r, c])).filter(([r, c]) => !(r === 6 && c === 6) && !(r === 6 && c === n - 7) && !(r === n - 7 && c === 6)); for (const [r, c] of small) keep(r - 2, c - 2, r + 2, c + 2);
  if (v >= 7) { keep(0, n - 11, 5, n - 9); keep(n - 11, 0, n - 9, 5); }
  const a = Math.floor(v / 7) + 2, room = (16 * v + 128) * v + 64 - (v >= 2 ? (25 * a - 10) * a - 55 : 0) - (v >= 7 ? 36 : 0); assert.equal(n * n - fixed.reduce((s, x) => s + x, 0), room, '자료 칸 수');
  // 정해진 무늬가 제자리에 있는지
  for (const [R, C] of [[0, 0], [0, n - 7], [n - 7, 0]]) for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) { if (R + r < 0 || R + r >= n || C + c < 0 || C + c >= n) continue; const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3)); assert.equal(at(R + r, C + c), ring === 2 || ring === 4 ? 0 : 1, `큰 네모 ${R + r},${C + c}`); }
  for (const [R, C] of small) for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) assert.equal(at(R + r, C + c), Math.max(Math.abs(r), Math.abs(c)) === 1 ? 0 : 1, `작은 네모 ${R + r},${C + c}`);
  for (let i = 8; i < n - 8; i++) { assert.equal(at(6, i), i % 2 ? 0 : 1, `가로 점선 ${i}`); assert.equal(at(i, 6), i % 2 ? 0 : 1, `세로 점선 ${i}`); }
  assert.equal(at(n - 8, 8), 1, '늘 검은 칸');
  // 적어 둔 값 15칸 (두 군데가 같아야 한다): 오류 고침 단계와 뒤집는 방법
  let one = 0, two = 0; for (let i = 0; i < 15; i++) { one |= (i < 6 ? at(i, 8) : i === 6 ? at(7, 8) : i === 7 ? at(8, 8) : i === 8 ? at(8, 7) : at(8, 14 - i)) << i; two |= (i < 8 ? at(8, n - 1 - i) : at(n - 15 + i, 8)) << i; }
  assert.equal(one, two, '적어 둔 값 두 군데'); const word = one ^ 0x5412; assert.equal(rest(word, 0x537), 0, '적어 둔 값의 확인 비트'); assert.equal(word >> 13, 0, '오류 고침 단계는 M'); const mask = word >> 10 & 7;
  if (v >= 7) { let x = 0, y = 0; for (let i = 0; i < 18; i++) { x |= at(Math.floor(i / 3), n - 11 + i % 3) << i; y |= at(n - 11 + i % 3, Math.floor(i / 3)) << i; } assert.equal(x, y, '판 번호 두 군데'); assert.equal(x >> 12, v, '판 번호'); assert.equal(rest(x, 0x1f25), 0, '판 번호의 확인 비트'); }
  // 자료 칸을 오른쪽 아래부터 두 칸씩 지그재그로 읽는다
  const bits = []; let up = true; for (let right = n - 1; right > 0; right -= 2, up = !up) { if (right === 6) right = 5; for (let k = 0; k < n; k++) { const r = up ? n - 1 - k : k; for (const c of [right, right - 1]) if (!fixed[r * n + c]) bits.push(at(r, c) ^ (FLIP[mask](r, c) ? 1 : 0)); } }
  const words = []; for (let i = 0; i + 8 <= bits.length; i += 8) words.push(bits.slice(i, i + 8).reduce((s, b) => s << 1 | b, 0)); assert.ok(bits.slice(words.length * 8).every((b) => b === 0), '끝에 남는 칸은 0');
  // 묶음으로 되돌리고, 묶음마다 오류 고침 글자가 맞는지 본다 (맞으면 α^0 .. α^(e-1) 을 넣은 값이 모두 0)
  const [e, count] = BLOCKS[v], short = Math.floor(words.length / count), long = words.length % count, sizes = Array.from({ length: count }, (_, i) => short - e + (i >= count - long ? 1 : 0)), packs = sizes.map(() => []); let next = 0;
  for (let i = 0; i < short - e + 1; i++) for (let b = 0; b < count; b++) if (i < sizes[b]) packs[b].push(words[next++]);
  for (let i = 0; i < e; i++) for (let b = 0; b < count; b++) packs[b].push(words[next++]);
  assert.equal(next, words.length); for (const pack of packs) for (let k = 0, root = 1; k < e; k++, root = mul(root, 2)) assert.equal(pack.reduce((s, x) => mul(s, root) ^ x, 0), 0, `오류 고침 ${k}`);
  // 글: 방식 4비트(바이트는 0100), 글자 수, 글자들, 끝 표시, 남는 자리는 0xEC 와 0x11 을 번갈아
  const data = packs.flatMap((pack, i) => pack.slice(0, sizes[i])), stream = data.flatMap((x) => Array.from({ length: 8 }, (_, i) => x >> (7 - i) & 1)), take = (len) => stream.splice(0, len).reduce((s, b) => s << 1 | b, 0);
  assert.equal(take(4), 4, '바이트 방식'); const size = take(v < 10 ? 8 : 16), text = Uint8Array.from({ length: size }, () => take(8)); assert.equal(take(Math.min(4, stream.length)), 0, '끝 표시'); assert.equal(take(stream.length % 8), 0, '글자 맞춤');
  for (let i = 0; stream.length; i++) assert.equal(take(8), i % 2 ? 0x11 : 0xec, '남는 자리 채움');
  return { text: new TextDecoder('utf-8', { fatal: true }).decode(text), mask, version: v };
}

/** 규격의 벌점 네 가지를 줄을 글로 바꿔 센다 (부품과 다른 방법으로). 값이 작을수록 읽기 좋은 무늬다 */
function penalty({ size: n, cells }) {
  const rows = Array.from({ length: n }, (_, r) => Array.from(cells.subarray(r * n, r * n + n)).join('')), cols = Array.from({ length: n }, (_, c) => rows.map((row) => row[c]).join('')); let p = 0;
  for (const line of [...rows, ...cols]) { for (const run of line.match(/0{5,}|1{5,}/g) || []) p += run.length - 2; for (let i = 0; i + 11 <= n; i++) if (['10111010000', '00001011101'].includes(line.slice(i, i + 11))) p += 40; }
  for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) if (new Set([rows[r][c], rows[r][c + 1], rows[r + 1][c], rows[r + 1][c + 1]]).size === 1) p += 3;
  return p + 10 * Math.floor(Math.abs(cells.reduce((s, x) => s + x, 0) * 100 / (n * n) - 50) / 5);
}
const TEXTS = ['a', 'https://myroom.example.com/phone', 'https://room.example.com/phone', '내 방 찍기', '방 🏠 phone', 'HTTPS://EXAMPLE.COM/PHONE', '0123456789'.repeat(9), ...HOLDS.map((n, i) => String.fromCharCode(97 + i).repeat(n)), ...Array.from({ length: 24 }, (_, i) => 'https://example.com/' + 'ab-'.repeat(i * 2) + i),
  'https://example.com/r87', 'https://example.com/r168', 'https://example.com/r891'];      // 마지막 셋: 검은 칸과 흰 칸의 균형을 세지 않으면 다른 방법을 고르게 되는 글

test('널리 쓰는 라이브러리가 만든 무늬와 칸 하나까지 같다', () => {
  for (const [text, n, want] of REF) {
    const made = Array.from({ length: 8 }, (_, k) => qr(text, k)), same = made.filter((q) => hex(q) === want);
    assert.equal(made[0].size, n, text.slice(0, 30)); assert.equal(same.length, 1, `${text.slice(0, 30)}: 여덟 방법 가운데 하나가 같아야 한다`);
    const ref = read(unhex(want, n)); assert.equal(ref.text, text); assert.equal(ref.mask, same[0].mask);      // 거꾸로 읽는 코드가 라이브러리의 무늬도 읽는다
  }
});
test('무늬를 규격대로 거꾸로 읽으면 넣은 글이 그대로 나온다', () => {
  for (const text of TEXTS) { const q = qr(text), got = read(q); assert.equal(got.text, text); assert.equal(got.mask, q.mask); assert.equal(got.version, q.version); assert.equal(q.size, q.version * 4 + 17); assert.ok(q.cells.every((x) => x === 0 || x === 1)); }
  for (let k = 0; k < 8; k++) for (const text of ['https://myroom.example.com/phone', 'Z'.repeat(213)]) { const got = read(qr(text, k)); assert.equal(got.text, text); assert.equal(got.mask, k); }
  for (let size = 1; size <= 213; size += 7) assert.equal(read(qr('x'.repeat(size))).text.length, size);
});
test('글이 들어가는 가장 작은 판을 고르고, 너무 길면 오류를 낸다', () => {
  HOLDS.forEach((most, i) => { assert.equal(qr('a'.repeat(most)).version, i + 1, `${most}자`); if (i < 9) assert.equal(qr('a'.repeat(most + 1)).version, i + 2, `${most + 1}자`); });
  assert.equal(qr('').version, 1); assert.equal(read(qr('')).text, '');
  assert.equal(bytes('가'.repeat(71)), 213); assert.equal(qr('가'.repeat(71)).version, 10); assert.equal(read(qr('가'.repeat(71))).text, '가'.repeat(71));      // 한글은 글자 하나가 3바이트
  assert.throws(() => qr('a'.repeat(214)), /너무 길어요/); assert.throws(() => qr('가'.repeat(72)), /너무 길어요/);
});
test('뒤집는 방법 여덟 가지 가운데 가장 읽기 좋은 것을 고른다', () => {
  const picked = new Set();
  for (const text of TEXTS) { const q = qr(text), scores = Array.from({ length: 8 }, (_, k) => penalty(qr(text, k))); assert.equal(q.mask, scores.indexOf(Math.min(...scores)), `${text.slice(0, 30)}: ${scores}`); assert.deepEqual(qr(text, q.mask), q); picked.add(q.mask); }
  assert.ok(picked.size >= 5, [...picked].join());      // 글에 따라 고르는 방법이 달라진다
});
test('그림으로 그리면 칸이 그대로이고, 둘레에 흰 띠 네 칸이 있다', () => {
  for (const text of ['a', 'https://myroom.example.com/phone', 'Z'.repeat(213)]) {
    const q = qr(text), d = qrPath(q), drawn = new Uint8Array(q.size * q.size); assert.match(d, /^(M\d+ \d+h\d+v1h-\d+z)+$/);
    for (const [, c, r, len, back] of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-(\d+)z/g)) { assert.equal(len, back); for (let i = 0; i < +len; i++) { assert.equal(drawn[+r * q.size + +c + i], 0, '겹쳐 그리지 않는다'); drawn[+r * q.size + +c + i] = 1; } }
    assert.deepEqual(drawn, q.cells); assert.ok(d.split('M').length - 1 < q.cells.reduce((s, x) => s + x, 0), '이어진 칸은 한 번에 그린다');
    const svg = qrSvg(text), all = q.size + 8; assert.ok(svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${all} ${all}"`)); assert.ok(svg.includes(`<path fill="#fff" d="M-4-4h${all}v${all}h-${all}z"/>`)); assert.ok(svg.includes(`<path fill="#000" d="${d}"/>`));
    assert.doesNotMatch(svg, /href|script|style|url\(|<image|<text/);      // 그림에는 칸만 있다. 글(주소)도, 바깥 것을 부르는 것도 없다
  }
  assert.throws(() => qrSvg('a'.repeat(214)), /너무 길어요/);
});
