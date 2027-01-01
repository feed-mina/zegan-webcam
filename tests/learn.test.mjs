// 얼굴형을 재기 좋은 때인지 고르는 말. 모델 파일 없이 돈다
import test from 'node:test'; import assert from 'node:assert/strict';
import { advice, createLearner, SHOTS } from '../src/me3d/learn.js';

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
