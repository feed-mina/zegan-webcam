// 3D 병아리의 계산: 얼굴 점과 몸 점이 거울처럼, 알맞은 크기로 옮겨지는지
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { createFace } from '../src/soft/face.js'; import { createBody, mirrorBody } from '../src/soft/body.js'; import { shot } from './shot.mjs';
const B = JSON.parse(fs.readFileSync(new URL('./bodies.json', import.meta.url)));
const still = () => { const s = shot('short'), aspect = s.width / s.height, face = createFace(), blendshapes = {}; let out = null; for (let t = 0; t <= 1300; t += 100) out = face.read({ landmarks: s.landmarks, blendshapes }, aspect, t); return { s, aspect, face, out, read: (landmarks, b = {}) => face.read({ landmarks, blendshapes: b }, aspect, 5000) }; };
const move = (points, ids, dx, dy) => points.map((p, i) => (ids.includes(i) ? { ...p, x: p.x + dx, y: p.y + dy } : p));

test('1초 동안 기준을 잡고, 같은 얼굴이면 움직임이 0이다', () => {
  const { face, out } = still(); assert.equal(face.ready, true);
  for (const v of [out.gap, out.width, out.shift, out.cornerL, out.bL.y, out.cR[1]]) assert.ok(Math.abs(v) < 1e-6, `${v}`);
  assert.ok(out.L.open > 0.95 && out.L.open < 1.15);
});
test('아랫입술이 내려가면 부리가 벌어지고, 고개만 돌리면 벌어지지 않는다', () => {
  const { s, read } = still(); assert.ok(read(move(s.landmarks, [86, 316, 14, 87], 0, 0.03)).gap > 5);
  const c = Math.cos(0.3), k = Math.sin(0.3), tilted = s.landmarks.map((p) => { const x = (p.x - 0.5) * s.width / s.height, y = p.y - 0.5; return { x: (x * c - y * k) / (s.width / s.height) + 0.5, y: x * k + y * c + 0.5, z: p.z }; });
  assert.ok(read(tilted).gap < 0.2);
});
test('거울이다: 내 왼쪽 눈을 감으면 화면 왼쪽(R) 눈이 감기고, 왼쪽 입꼬리도 화면 왼쪽이 오른다', () => {
  const { s, read } = still(), a = read(s.landmarks, { eyeBlinkLeft: 0.9, mouthSmileLeft: 0.8 });
  assert.equal(a.R.open, 0); assert.ok(a.L.open > 0.9); assert.ok(a.cornerR > 2 && Math.abs(a.cornerL) < 0.1); assert.ok(a.sr > 0.7 && a.sl === 0);
});
const point = (p) => ({ x: p[0], y: p[1], z: p[2], visibility: p[3] }), read = (k) => mirrorBody({ landmarks: B[k].pose.map(point), worldLandmarks: B[k].world.map(point) }, B[k].hands.map((h) => ({ landmarks: h.l.map(point), worldLandmarks: h.w.map(point), side: h.c })), B[k].aspect);
test('검지를 세운 사진: 든 팔의 검지는 펴지고 나머지는 접힌다. 안 든 팔은 내려가 있다', () => {
  const o = read('pointing_up'), up = Object.entries(o).filter(([k, a]) => k.startsWith('arm') && a?.fore[1] > 0.5); assert.equal(up.length, 1);
  const [side, a] = up[0]; assert.ok(a.curl[1] < 0.3, `${a.curl}`); assert.ok(a.curl[3] > 0.5 && a.curl[4] > 0.5, `${a.curl}`);
  const raised = B.pointing_up.pose[15][1] < B.pointing_up.pose[16][1] ? 'armR' : 'armL'; assert.equal(side, raised);       // 15 는 왼 손목 → 화면 왼쪽(R)
});
test('두 팔을 벌린 사진: 두 팔이 양옆으로 간다', () => { const o = read('pose'); assert.ok(o.armL.up[0] > 0.8 && o.armR.up[0] < -0.8); });
test('몸이 안 보이면 팔이 천천히 내려가고, 숫자가 깨지지 않는다', () => {
  const b = createBody(); let o; for (let i = 0; i < 12; i++) o = b.step(read('pose'), 1 / 12); assert.ok(o.armL.up[0] > 0.7);
  o = b.step(null, 1 / 12); assert.ok(o.armL.up[0] > 0.5); for (let i = 0; i < 40; i++) o = b.step(mirrorBody(null, [], 1), 1 / 12); assert.ok(o.armL.up[1] < -0.9);
  assert.ok(Object.values(o).flatMap((v) => Object.values(v).flat()).every(Number.isFinite));
});
