// 인형 느낌: 사진에서 살빛만 남긴 흐린 사본과, 어디를 어떻게 다룰지 적은 표시를 만든다. 가짜 얼굴 그림으로 돈다
import test from 'node:test'; import assert from 'node:assert/strict';
import { dollSheets, NEEDED, WIDE } from '../src/me3d/doll.js'; import { DOLL } from '../src/whole/self.js'; import { hairMaterial } from '../src/whole/hair.js';

const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const EYES = [[33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7], [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249]], BROWS = [[70, 63, 105, 66, 107, 55, 65, 52, 53, 46], [300, 293, 334, 296, 336, 285, 295, 282, 283, 276]];
const LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146], NOSE = [98, 240, 75, 2, 305, 460, 327, 326, 97];
const SKIN = [210, 165, 135], PLACE = { brows: [[0.38, 0.38, 0.07, 0.015], [0.62, 0.38, 0.07, 0.015]], eyes: [[0.38, 0.44, 0.05, 0.018], [0.62, 0.44, 0.05, 0.018]], lips: [0.5, 0.68, 0.1, 0.03], nose: [0.5, 0.58, 0.05, 0.02] };

/** 얼굴 점: 둥근 얼굴 안에 눈썹, 눈, 코 밑, 입술을 타원으로 놓는다 */
function points() {
  const l = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 })), round = (list, [cx, cy, rx, ry]) => list.forEach((k, i) => { const a = i / list.length * Math.PI * 2; l[k] = { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a), z: 0 }; });
  OVAL.forEach((k, i) => { const a = i / OVAL.length * Math.PI * 2; l[k] = { x: 0.5 + 0.3 * Math.sin(a), y: 0.5 - 0.36 * Math.cos(a), z: 0 }; });
  BROWS.forEach((b, i) => round(b, PLACE.brows[i])); EYES.forEach((e, i) => round(e, PLACE.eyes[i])); round(LIPS, PLACE.lips); round(NOSE, PLACE.nose);
  l[50] = { x: 0.33, y: 0.52 }; l[205] = { x: 0.35, y: 0.60 }; l[280] = { x: 0.67, y: 0.52 }; l[425] = { x: 0.65, y: 0.60 }; return l;
}
/** 가짜 사진: 잡티가 있는 살, 짙은 눈썹과 눈, 붉은 입술, 입 둘레의 어두운 수염 자국 */
function photo(w, h) {
  const data = new Uint8ClampedArray(w * h * 4), inside = (x, y, [cx, cy, rx, ry]) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1;
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const x = px / w, y = py / h, i = (py * w + px) * 4, speck = ((px * 7919 + py * 104729) % 37) - 18; let c = SKIN.map((v) => v + speck);
    if (inside(x, y, [0.5, 0.7, 0.2, 0.1])) c = c.map((v) => v * 0.8); if (inside(x, y, PLACE.lips)) c = [190, 105, 100];
    if (PLACE.brows.some((b) => inside(x, y, b))) c = [60, 40, 30]; if (PLACE.eyes.some((e) => inside(x, y, e))) c = [40, 30, 30];
    data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255;
  }
  return data;
}

test('살빛만 남긴 사본: 잡티는 지워지고, 눈썹과 눈 자리는 살빛으로 메워지고, 얼굴 밖은 고른 살빛이다', () => {
  const w = 480, h = 600, data = photo(w, h), got = dollSheets(data, w, h, points(), SKIN); assert.ok(got.width <= WIDE && got.width === 240 && got.height === 300, `${got.width}x${got.height}`);
  const at = (x, y) => (Math.round(y * got.height) * got.width + Math.round(x * got.width)) * 4, spread = (read) => { const v = []; for (let y = 0.5; y < 0.56; y += 0.004) for (let x = 0.3; x < 0.4; x += 0.004) v.push(read(x, y)); const m = v.reduce((s, a) => s + a, 0) / v.length; return Math.sqrt(v.reduce((s, a) => s + (a - m) ** 2, 0) / v.length); };
  const before = spread((x, y) => data[(Math.round(y * h) * w + Math.round(x * w)) * 4]), after = spread((x, y) => got.soft[at(x, y)]); assert.ok(before > 8 && after < 1.5, `잡티 ${before.toFixed(1)} → ${after.toFixed(1)}`);
  for (const [x, y, what] of [[0.38, 0.38, '눈썹'], [0.62, 0.44, '눈']]) assert.ok(Math.abs(got.soft[at(x, y)] - SKIN[0]) < 14, `${what} 자리는 살빛 ${got.soft[at(x, y)]}`);
  assert.deepEqual([...got.soft.slice(at(0.03, 0.03), at(0.03, 0.03) + 4)], [...SKIN, 255]);
  // 수염 자국은 흐려진 채 사본에 남는다. 이것을 얼마나 걷어낼지는 화면에서 정한다
  assert.ok(got.soft[at(0.5, 0.76)] < SKIN[0] - 20, `수염 자리 ${got.soft[at(0.5, 0.76)]}`);
});

test('표시: 눈썹, 눈, 코 밑은 빨강, 볼은 초록, 입술은 파랑이고 서로 번지지 않는다', () => {
  const w = 480, h = 600, got = dollSheets(photo(w, h), w, h, points(), SKIN), at = (x, y) => (Math.round(y * got.height) * got.width + Math.round(x * got.width)) * 4, m = (x, y, c) => got.marks[at(x, y) + c];
  for (const [x, y, what] of [[0.38, 0.38, '눈썹'], [0.62, 0.44, '눈']]) assert.ok(m(x, y, 0) > 200, `${what} ${m(x, y, 0)}`); assert.ok(m(0.5, 0.58, 0) > 150, `코 밑 ${m(0.5, 0.58, 0)}`);
  assert.ok(m(0.34, 0.56, 0) < 5 && m(0.5, 0.68, 0) < 5 && m(0.5, 0.25, 0) < 5, '볼, 입술, 이마에는 빨강이 없다');
  assert.ok(m(0.34, 0.56, 1) > 230 && m(0.66, 0.56, 1) > 230, `볼 ${m(0.34, 0.56, 1)}`); assert.ok(m(0.5, 0.25, 1) < 40 && m(0.05, 0.05, 1) === 0, `이마 ${m(0.5, 0.25, 1)}`);
  assert.ok(m(0.5, 0.68, 2) > 230, `입술 ${m(0.5, 0.68, 2)}`); assert.ok(m(0.34, 0.56, 2) < 3 && m(0.5, 0.58, 2) < 3, '볼과 코에는 파랑이 없다');
  for (let i = 3; i < got.marks.length; i += 4) if (got.marks[i] !== 255 || got.soft[i] !== 255) assert.fail('비치는 칸이 있다');
});

test('얼굴 점이 모자라면 만들지 않고, 작은 사진은 줄이지 않는다', () => {
  const l = points(); assert.equal(dollSheets(photo(480, 600), 480, 600, l.slice(0, NEEDED - 1), SKIN), null); assert.equal(dollSheets(photo(480, 600), 480, 600, null, SKIN), null);
  const got = dollSheets(photo(200, 250), 200, 250, l, SKIN); assert.equal(got.width, 200); assert.equal(got.height, 250);
});

test('인형 느낌의 세기는 살갗과 머리카락이 한 값을 함께 쓴다', () => {
  const m = hairMaterial([40, 30, 25]), s = { uniforms: {}, vertexShader: '#include <common>\n#include <skinnormal_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>\n#include <normal_fragment_begin>\n#include <opaque_fragment>' };
  m.onBeforeCompile(s); assert.equal(s.uniforms.doll, DOLL); assert.match(s.fragmentShader, /uniform float doll;/); assert.equal(DOLL.value, 0, '처음에는 사진 그대로다');
});
