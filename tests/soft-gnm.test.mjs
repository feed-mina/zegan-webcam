// GNM 점 70개 → 병아리 표정. 점을 정해 둔 만큼 옮기고, 연기 값이 맞는 쪽으로 나오는지 본다
import test from 'node:test'; import assert from 'node:assert/strict';
import { createGnmFace } from '../src/soft/gnm-face.js';
const at = {}; for (const [i, x, y] of [[36, -44, 300], [37, -36, 305], [38, -26, 305], [39, -18, 299], [40, -26, 296], [41, -36, 296], [48, -25, 231], [54, 25, 231], [68, -50, 256], [69, 50, 256]]) at[i] = [x, y];
for (const [l, r] of [[42, 39], [43, 38], [44, 37], [45, 36], [46, 41], [47, 40]]) at[l] = [-at[r][0], at[r][1]];
for (const i of [61, 62, 63]) at[i] = [0, 233]; for (const i of [65, 66, 67]) at[i] = [0, 232.5];
const face = (move = {}) => Array.from({ length: 70 }, (_, i) => { const a = at[i] || [0, 320], m = move[i] || [0, 0]; return [a[0] + m[0], a[1] + m[1]]; }).flat();
const ready = () => { const f = createGnmFace(); for (let i = 0; i < 8; i++) f.read(face(i === 3 ? { 43: [0, -9], 44: [0, -9] } : {}), i * 200); return f; };

test('1초 동안 기준을 잡고, 가만히 있으면 표정이 없다 (깜빡임이 섞여도)', () => {
  const f = createGnmFace(); assert.equal(f.read(face(), 0), null); assert.equal(f.ready, false); assert.equal(f.read([1, 2], 100), null);
  const a = ready().read(face(), 3000); assert.equal(a.gap, 0); assert.equal(a.sl + a.sr + a.pucker, 0); assert.ok(a.L.open > 0.95 && a.R.open > 0.95);
});
test('웃음, 입 벌림, 오므림', () => {
  const f = ready(), smile = f.read(face({ 48: [-4, 3.5], 54: [4, 3.5] }), 3000); assert.ok(smile.sl > 0.7 && smile.sr > 0.7 && smile.cornerL > 3 && smile.width > 3);
  const down = Object.fromEntries([65, 66, 67].map((i) => [i, [0, -8]])), open = f.read(face(down), 3100); assert.ok(open.gap > 7, `${open.gap}`); assert.equal(open.sl, 0);
  assert.ok(f.read(face({ 48: [6, 0], 54: [-6, 0] }), 3200).pucker > 0.9);
});
test('거울: 내 왼쪽 눈을 감으면 캐릭터의 R 눈이 감긴다', () => {
  const a = ready().read(face({ 43: [0, -8], 44: [0, -8] }), 3000); assert.ok(a.R.open < 0.1); assert.ok(a.L.open > 0.95);
});
test('다시 정면을 잡으면 그때 얼굴이 새 무표정이 된다', () => {
  const f = ready(), grin = face({ 48: [-4, 3.5], 54: [4, 3.5] }); f.recenter(); for (let i = 0; i < 8; i++) f.read(grin, 5000 + i * 200); assert.equal(f.read(grin, 7000).sl, 0);
});
