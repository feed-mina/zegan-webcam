// 생김새 읽기와 찰흙 치수 시험. faces.json 은 사람이 아니라 컴퓨터가 만든 얼굴(google/gnm 예시, Apache-2.0)에서 뽑은 점과 색이다
import test from 'node:test'; import assert from 'node:assert/strict'; 
import { readLook, settle, isCalm } from '../src/look.js'; import { plan, NORMAL } from '../src/person.js'; import { F, shot } from './shot.mjs';
const L = Object.fromEntries(Object.keys(F).map((n) => [n, settle([readLook(shot(n))])]));

test('긴 머리와 짧은 머리를 구별하고, 고른 머리 모양이 먼저다', () => {
  assert.deepEqual(['long', 'dark', 'short', 'wavy'].map((n) => plan(L[n]).kind), ['long', 'short', 'short', 'long']);
  assert.equal(plan(L.long, { hair: 'bob' }).kind, 'bob'); assert.equal(plan(L.short, { bangs: 'yes' }).fringe, true); assert.equal(plan(L.short).fringe, false);
});
test('색을 자리에 맞게 읽는다: 머리카락은 피부보다 어둡고, 피부가 밝은 사람이 더 밝게 나온다', () => {
  const sum = (c) => c[0] + c[1] + c[2];
  for (const n in L) assert.ok(sum(L[n].hair) < sum(L[n].skin) * 0.6, n);
  assert.ok(sum(L.long.skin) > sum(L.dark.skin) + 60);
});
test('거리와 고개 기울기가 달라도 비율이 그대로다', () => {
  const f = shot('short'), a = 0.3, c = Math.cos(a), s = Math.sin(a), k = 0.6, W = f.width, H = f.height;
  const m = [...f.matrix], turned = [0, 1, 2].flatMap((i) => [m[i * 4] * c + m[i * 4 + 1] * s, -m[i * 4] * s + m[i * 4 + 1] * c, m[i * 4 + 2], 0]).concat(m.slice(12));
  const moved = f.landmarks.map((p) => { const x = (p.x - 0.5) * W, y = (p.y - 0.5) * H; return { x: 0.5 + k * (x * c - y * s) / W, y: 0.5 + k * (x * s + y * c) / H, z: p.z * k }; });
  const b = readLook({ ...f, landmarks: moved, matrix: turned });
  for (const key in NORMAL) assert.ok(Math.abs(b[key] - L.short[key]) < 0.012, `${key} ${b[key]} ${L.short[key]}`);
});
test('사람마다 다른 치수가 나오고, 과장을 0으로 하면 보통 얼굴이 된다', () => {
  const size = (p) => [p.chin, p.jaw, p.tip, p.eye.x, p.eye.w, p.eye.h, p.eye.tilt, p.brow.y, p.nose.w, p.mouth.w];
  const names = Object.keys(L);
  for (const a of names) for (const b of names) if (a < b) assert.ok(Math.hypot(...size(plan(L[a])).map((v, i) => v - size(plan(L[b]))[i])) > 0.04, a + b);
  assert.deepEqual(size(plan(L.long, { amount: 0 })), size(plan(L.dark, { amount: 0 })));
});
test('이상한 값이 들어와도 치수는 정해진 범위 안이다', () => {
  for (const v of [-50, 0, 50, NaN, null]) for (const amount of [0, 1, 1.6]) {
    const p = plan({ ...Object.fromEntries(Object.keys(NORMAL).map((k) => [k, v])), hairLow: v, hairWide: v, hairline: v, part: v, skin: null, hair: null, cloth: null, lip: null }, { amount });
    for (const n of [p.chin, p.low, p.hairline, p.jaw, p.tip, p.part, p.puff, ...Object.values(p.eye), ...Object.values(p.mouth), ...Object.values(p.nose), ...Object.values(p.color)]) assert.ok(Number.isFinite(n), JSON.stringify(p));
    assert.ok(p.eye.w > 0.015 && p.eye.h > 0.015 && p.mouth.w > 0 && p.mouth.r > 0.002 && p.nose.w > 0 && p.tip > 0 && p.jaw > 0.2, JSON.stringify(p));
  }
});
test('옆을 보거나 눈을 감거나 입을 벌리면 재지 않는다', () => {
  const f = shot('short'), b = f.blendshapes; assert.equal(isCalm(f), '');
  assert.equal(isCalm({ ...f, blendshapes: { ...b, jawOpen: 0.6 } }), 'moving'); assert.equal(isCalm({ ...f, blendshapes: { ...b, eyeBlinkLeft: 0.9 } }), 'moving');
  const smiling = { ...f, blendshapes: { ...b, mouthSmileLeft: 0.9 } }; assert.equal(isCalm(smiling), 'moving'); assert.equal(isCalm(smiling, true), '');
  const m = [...f.matrix]; m[8] = 0.5; assert.equal(isCalm({ ...f, matrix: m }), 'turned');
});
