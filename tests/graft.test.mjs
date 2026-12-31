// 내 3D 얼굴을 몸에 얹기: 목을 오므리고 자르는 셈과, 얼굴을 고르는 말. 모델 파일 없이 돈다
import test from 'node:test'; import assert from 'node:assert/strict';
import { trimNeck } from '../src/me3d/graft.js'; import { advice, createLearner, SHOTS } from '../src/me3d/learn.js';

const RINGS = 40, AROUND = 24, grid = [], faces = [];
for (let r = 0; r < RINGS; r++) for (let a = 0; a < AROUND; a++) { const y = 0.07 + r * 0.004, wide = Math.max(0.06, 0.06 + (0.17 - y) * 1.2), t = a / AROUND * Math.PI * 2; grid.push(Math.sin(t) * wide, y, Math.cos(t) * 0.055); if (r) { const p = r * AROUND + a, q = r * AROUND + (a + 1) % AROUND; faces.push(p, q, p - AROUND, q, q - AROUND, p - AROUND); } }
const n = grid.length / 3, buffer = () => { const array = new Float32Array(n * 3); return { array, setXYZ(v, ...p) { array.set(p, v * 3); } }; };
function fake() { let index = null; const pull = buffer(), lift = { array: new Float32Array(n).fill(1) }; return { model: { template: Float32Array.from(grid), numVertices: n, triangles: Uint16Array.from(faces) }, part: Array(n).fill('skin'), region: Array(n).fill(''), pull, lift, mesh: { geometry: { setIndex(i) { index = i; } } }, get index() { return index; } }; }

test('넓은 목은 캐릭터 목 굵기로 오므라들고, 어깨는 잘린다', () => {
  const head = fake(); trimNeck(head, 0); let seen = 0;
  for (let v = 0; v < n; v++) { const x = grid[v * 3] + head.pull.array[v * 3], y = grid[v * 3 + 1]; if (y > 0.145 && y < 0.160) { assert.ok(Math.abs(x) < 0.062, `${y}: ${x}`); seen++; } if (y > 0.21) assert.equal(head.pull.array[v * 3], 0); }
  assert.ok(seen > 40); assert.ok(head.index.length > 0 && head.index.length < faces.length); for (const v of head.index) assert.ok(grid[v * 3 + 1] > 0.104); assert.ok(head.lift.array.every((v) => v === 0));
});
test('얼굴 이름이 붙은 점은 건드리지 않는다', () => { const head = fake(); head.region = Array(n).fill('chin'); trimNeck(head, 0); assert.ok(head.pull.array.every((v) => v === 0)); });

const looking = (o = {}) => { const l = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 })); l[234] = { x: 0.35, y: 0.5, z: 0 }; l[454] = { x: 0.65, y: 0.5, z: 0 }; l[33] = { x: 0.42, y: 0.4, z: 0 }; l[263] = { x: 0.58, y: 0.4, z: 0 }; for (const k in o) l[k] = { z: 0, ...o[k] }; return l; };
test('얼굴형을 재기 좋지 않으면 까닭을 말한다', () => {
  assert.equal(advice(looking(), {}, 4 / 3), ''); assert.match(advice(looking({ 1: { x: 0.6, y: 0.5 } }), {}, 4 / 3), /정면/); assert.match(advice(looking(), { jawOpen: 0.6 }, 4 / 3), /입을 다물고/);
  assert.match(advice(looking({ 234: { x: 0.46, y: 0.5 }, 454: { x: 0.54, y: 0.5 } }), {}, 4 / 3), /가까이/); assert.equal(advice(looking(), { jawOpen: 0.6 }, 4 / 3, true), '');
});
test('편안한 얼굴이 다 모여야 끝난다', () => {
  globalThis.document = { createElement: () => ({ getContext: () => ({ drawImage() {} }) }) }; const learner = createLearner({ videoWidth: 640, videoHeight: 480 }); let done = null;
  for (let i = 0; i < 5; i++) assert.equal(learner.see(looking(), i * 40, { jawOpen: 0.9 }, 4 / 3), null); assert.match(learner.text, /입을/);
  for (let i = 0; i < SHOTS; i++) { assert.equal(done, null); done = learner.see(looking(), 300 + i * 40, {}, 4 / 3); } assert.equal(done.shots.length, Math.ceil(SHOTS * 0.6), "편안한 장만 남긴다"); assert.equal(done.landmarks.length, 478); assert.match(learner.text, /0%/);
});
test('움직이는 동안에는 재지 않는다', () => {
  const learner = createLearner({ videoWidth: 640, videoHeight: 480 }), slide = (k) => looking().map((p) => ({ ...p, x: p.x + k * 0.02 })); let done = null; for (let i = 0; i < SHOTS * 2; i++) done ||= learner.see(slide(i % 5), 100 + i * 40, {}, 4 / 3); assert.equal(done, null); assert.match(learner.text, /가만히/);
});
