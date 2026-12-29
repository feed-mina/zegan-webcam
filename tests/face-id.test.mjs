import test from 'node:test'; import assert from 'node:assert/strict';
import { faceBox, isFacing, closeness, createJudge, createFaceId } from '../src/face-id.js';
const points = (tilt = 0, nose = 0.5) => {      // 640×480 화면 가운데에 있는 얼굴
  const p = Array.from({ length: 478 }, () => null), put = (ids, x, y) => { const c = Math.cos(tilt), s = Math.sin(tilt); for (const i of ids) p[i] = { x: (320 + x * c - y * s) / 640, y: (240 + x * s + y * c) / 480 }; };
  put([33, 160, 158, 133, 153, 144], -40, -30); put([362, 385, 387, 263, 373, 380], 40, -30);
  put([61, 39, 37, 0, 267, 269, 291, 405, 314, 17, 84, 181, 78, 82, 13, 312, 308, 317, 14, 87], 0, 60); put([234], -80, 0); put([454], 80, 0); put([1], (nose - 0.5) * 160, 10); return p;
};
test('얼굴 네모는 고개를 기울여도 크기가 같고 기울기를 따라간다', () => { const a = faceBox(points(), 640, 480), b = faceBox(points(0.4), 640, 480); assert.ok(Math.abs(a.size - b.size) < 1e-6); assert.ok(Math.abs(b.angle - 0.4) < 1e-6 && Math.abs(a.angle) < 1e-6); assert.ok(Math.abs(Math.hypot(a.x - 320, a.y - 240) - Math.hypot(b.x - 320, b.y - 240)) < 1e-6); });
test('옆얼굴은 쓰지 않는다', () => { assert.ok(isFacing(points(0.3), 640, 480)); assert.ok(!isFacing(points(0, 0.85), 640, 480)); });
test('한 번 잘못 읽어서는 답이 바뀌지 않는다', () => { const j = createJudge(); j.add(0.3); assert.equal(j.verdict, null); j.add(0.3); assert.equal(j.verdict, 'me'); for (let i = 0; i < 5; i++) j.add(0.9); assert.equal(j.verdict, 'me'); j.add(0.9); assert.equal(j.verdict, 'other'); });
test('애매한 거리에서는 아무 말도 하지 않는다', () => { const j = createJudge(); for (let i = 0; i < 20; i++) j.add(0.54); assert.equal(j.verdict, null); });
test('가까운 것이 하나뿐이면 같은 사람으로 보지 않는다', () => { const v = (n) => Array(128).fill(n); assert.ok(closeness(v(0), [v(0), v(0.09), v(0.09), v(0.09)]) > 0.6); });
test('저장된 내용이 깨져 있어도 처음부터 시작한다', () => { for (const bad of ['{', 'null', '{"name":"a","samples":[[1,2]]}']) assert.equal(createFaceId({ onVerdict() {}, onLearn() {}, storage: () => ({ getItem: () => bad }) }).person, null); assert.equal(createFaceId({ onVerdict() {}, onLearn() {}, storage: () => { throw new Error('막힘'); } }).person, null); });
