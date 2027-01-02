// 3D 나의 얼굴: 35MB 모델 없이, 여러 장 평균 내기와 정면 판단, 입술 연결 고치기를 본다
import test from 'node:test'; import assert from 'node:assert/strict';
import { shot } from './shot.mjs';
import { average, facing } from '../src/me3d/twin.js'; import { fixLips, UPPER, LOWER } from '../src/me3d/lips.js';
import { FACE_CORRESPONDENCE as F } from '../src/soft/gnm/FaceCorrespondence.js';
const { landmarks, width, height } = shot('long'), aspect = width / height, full = landmarks.length >= 478 ? landmarks : [...landmarks, ...Array(478 - landmarks.length).fill(landmarks[0])];

test('자리와 크기만 다른 같은 얼굴을 평균 내면 첫 얼굴 그대로다', () => {
  const moved = full.map(({ x, y, z }) => ({ x: x * 1.2 + 0.05, y: y * 1.2 - 0.1, z: z * 1.2 })), a = average([full], aspect), b = average([full, moved], aspect);
  for (let i = 0; i < 478; i++) for (const k of ['x', 'y', 'z']) assert.ok(Math.abs(a[i][k] - b[i][k]) < 1e-3, `${i} ${k}`);
});
test('떨림은 여러 장을 평균 내면 줄어든다', () => {
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.01, shake = () => full.map(({ x, y, z }) => ({ x: x + rnd(), y: y + rnd(), z: z + rnd() })), clean = average([full], aspect);
  const off = (l) => l.reduce((s, p, i) => s + Math.hypot(p.x - clean[i].x, p.y - clean[i].y), 0) / l.length; assert.ok(off(average(Array.from({ length: 14 }, shake), aspect)) < off(average([shake()], aspect)) * 0.6);
});
test('옆을 보면 정면이 아니라고 안다', () => {
  const l = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 })); l[234] = { x: 0.35, y: 0.5 }; l[454] = { x: 0.65, y: 0.5 }; l[33] = { x: 0.42, y: 0.4 }; l[263] = { x: 0.58, y: 0.4 };
  assert.ok(facing(l, 4 / 3).side < 0.01); l[1] = { x: 0.6, y: 0.5 }; assert.ok(facing(l, 4 / 3).side > 0.09); l[263].y = 0.45; assert.ok(facing(l, 4 / 3).tilt > 0.14);
});
test('안쪽 입술 점은 모두 제 입술에 붙는다', () => {
  const n = Math.max(...F.vertices) + 1, regionId = new Uint8Array(n).fill(255), template = new Float32Array(n * 3).map((_, i) => Math.sin(i * 1.7)), at = (l) => F.vertices[F.landmarks.indexOf(l)];
  regionId[at(37)] = 0; regionId[at(0)] = 0; regionId[at(17)] = 1; regionId[at(84)] = 1; regionId[at(82)] = 1; regionId[at(87)] = 0;      // 82 와 87 이 뒤바뀐 모델
  const model = { numVertices: n, regionId, template, componentId: new Uint8Array(n), meta: { regionNames: ['upper_lip', 'lower_lip'] } }; assert.ok(fixLips(model) >= 2);
  for (const [ids, id] of [[UPPER, 0], [LOWER, 1]]) for (const l of ids) if (F.landmarks.includes(l)) assert.equal(regionId[at(l)], id, `점 ${l}`); assert.equal(fixLips(model), 0);
});
