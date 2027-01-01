// 인형처럼 다듬기와 캐릭터의 옷 맞추기. 모델 파일 없이, 만든 그림과 통 모양으로 돈다
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { polish } from '../src/me3d/doll.js'; import { finder, moves, spread, trunk } from '../src/whole/borrow.js'; import { OUTFITS } from '../src/whole/clothes.js'; import { COLORS } from '../src/whole/whole.js';
const near = (a, b, e = 1e-4) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < e, `${a} ~ ${b}`));

test('잔주름은 펴고 짙은 선은 남긴다', () => {
  const w = 120, h = 120, data = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = x > 55 && x < 65 ? 0.15 : 1 + 0.06 * Math.sin(y * 1.6); [200, 160, 140].forEach((c, i) => { data[(y * w + x) * 4 + i] = c * v; }); data[(y * w + x) * 4 + 3] = 255; }
  const out = polish(data, w, h, 100, { skin: [200, 160, 140], lips: [170, 90, 90] }), wave = (d) => { let lo = 255, hi = 0; for (let y = 40; y < 80; y++) { const v = d[(y * w + 20) * 4]; lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi - lo; };
  assert.ok(wave(out) < wave(data) * 0.35, `${wave(data)} -> ${wave(out)}`); assert.ok(out[(60 * w + 60) * 4] < 70, '짙은 선'); assert.equal(data[(60 * w + 20) * 4 + 3], 255);
});
test('옷의 몸통은 어깨와 다리 높이가 내 몸에 맞고, 사이에서 끊기지 않는다', () => {
  const at = { leftUpperLeg: [0.08, 0.9, 0], chest: [0, 1.1, 0], leftUpperArm: [0.12, 1.3, 0], neck: [0, 1.36, 0] }, me = { left_leg: [0.1, 1, 0.02], spine_2: [0, 1.25, 0.02], left_arm: [0.18, 1.5, 0.02], neck: [0, 1.6, 0.02] }, f = trunk((k) => at[k], (k) => me[k]);
  near(f(0.08, 0.9, 0), [0.1, 1, 0.02]); near(f(0.12, 1.3, 0), [0.18, 1.5, 0.02]); let last = f(0.1, 0.8, 0); for (let y = 0.801; y < 1.45; y += 0.001) { const p = f(0.1, y, 0); assert.ok(p[1] > last[1] && Math.hypot(...p.map((v, i) => v - last[i])) < 0.006, `${y}`); last = p; }
});
test('팔다리는 내 뼈의 자리와 길이에 맞추고 비틀지 않는다', () => {
  const at = { leftUpperLeg: [0.08, 0.9, 0], leftLowerLeg: [0.08, 0.5, 0] }, me = { left_leg: [0.1, 1, 0], left_knee: [0.14, 0.52, 0.02] }, m = moves((k) => at[k], (k) => me[k]).leftUpperLeg, go = (p) => { const e = m.elements; return [0, 1, 2].map((r) => e[r] * p[0] + e[4 + r] * p[1] + e[8 + r] * p[2] + e[12 + r]); };
  near(go(at.leftUpperLeg), me.left_leg); near(go(at.leftLowerLeg), me.left_knee); const front = go([0.08, 0.9, 0.05]).map((v, i) => v - me.left_leg[i]); assert.ok(front[2] > 0.05 && Math.abs(front[0]) < 0.01, `앞은 그대로 앞이다 ${front}`);
});
test('함께 옮길 때 겹이 다르면 섞지 않는다', () => {
  const n = 40, at = Float32Array.from({ length: n * 3 }, (_, i) => (i % 3 ? 0 : Math.floor(i / 6) * 0.002)), layer = Uint8Array.from({ length: n }, (_, i) => i % 2), only = [...layer.keys()], move = [Float32Array.from(layer, (l) => (l ? 1 : -1)), new Float32Array(n), new Float32Array(n)], out = spread(at, only, layer, move, 0.01, 1);
  for (const i of only) assert.ok(Math.abs(out[i * 3] - (layer[i] ? 1 : -1)) < 1e-5); assert.equal(finder(at, n, 0.01, () => true)(0.01, 0, 0, 2)[0] >= 0, true);
});
test('화면의 옷과 색 고르기는 모두 진짜로 있는 것이고, 얼굴 얹기 단추는 없다', () => {
  for (const f of ['room', 'anime']) { const html = fs.readFileSync(path.join(import.meta.dirname, `../src/${f}/index.html`), 'utf8'), pick = (id) => [...html.match(new RegExp(`id="${id}">(.*?)</select>`))[1].matchAll(/value="(\w+)"/g)].map((m) => m[1]); assert.doesNotMatch(html, /id="real"/); assert.match(html, /id="me_doll"/);
    for (const k of pick('me_outfit')) assert.ok(k === 'anime' || OUTFITS[k], k); for (const k of pick('me_color')) assert.ok(k === 'auto' || COLORS[k], k); }
});
