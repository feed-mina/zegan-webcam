import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { STUDY, buildStudy } from '../src/room/study.js';
import { OVERVIEW_LIMITS, overviewPlace, overviewWalls } from '../src/room/study-view.js';

test('마법사 방 전체: 데스크톱과 핸드폰에서 방 모서리가 화면 안에 들어온다', () => {
  for (const aspect of [16 / 9, 658 / 585, 390 / 844, 360 / 640]) {
    const { position, target, fov } = overviewPlace(aspect, STUDY), camera = new PerspectiveCamera(fov, aspect, 0.1, 60);
    camera.position.copy(position); camera.lookAt(target); camera.updateMatrixWorld();
    const offset = position.clone().sub(target), distance = offset.length(), polar = Math.acos(offset.y / distance), yaw = Math.atan2(offset.x, offset.z);
    assert.ok(distance >= OVERVIEW_LIMITS.minDistance && distance <= OVERVIEW_LIMITS.maxDistance);
    assert.ok(polar >= OVERVIEW_LIMITS.minPolarAngle && polar <= OVERVIEW_LIMITS.maxPolarAngle);
    assert.ok(yaw >= OVERVIEW_LIMITS.minAzimuthAngle && yaw <= OVERVIEW_LIMITS.maxAzimuthAngle);
    for (const x of [STUDY.left - 0.34, STUDY.right + 0.34]) for (const y of [-0.26, STUDY.high]) for (const z of [STUDY.back - 0.34, STUDY.front + 0.16]) {
      const p = new Vector3(x, y, z).project(camera);
      assert.ok(Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && Math.abs(p.z) < 1, `aspect=${aspect}, ${p.toArray()}`);
    }
  }
});

test('카메라를 좌우로 돌리면 가까운 벽만 열리고 스튜디오로 돌아오면 모두 닫힌다', () => {
  assert.deepEqual(overviewWalls(true, -5, STUDY), { left: false, right: true, front: false, roof: false });
  assert.deepEqual(overviewWalls(true, 0, STUDY), { left: true, right: true, front: false, roof: false });
  assert.deepEqual(overviewWalls(true, 5, STUDY), { left: true, right: false, front: false, roof: false });
  assert.deepEqual(overviewWalls(false, 5, STUDY), { left: true, right: true, front: true, roof: true });
});

test('서재 실제 3D 도형: 방 분리, 카메라 이동, 정면 복귀가 정상이다 (그림 재료만 모의)', async (t) => {
  // WebGL 없이도 실제 Three.js 지오메트리와 병합, 객체 가시성을 검사한다. 색/무늬의 픽셀은 시험하지 않는다.
  const gradient = { addColorStop() {} };
  const ctx = new Proxy({}, { get(target, key) { if (key in target) return target[key]; if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => gradient; return () => {}; } });
  t.mock.method(globalThis, 'setTimeout', (fn, ms = 0, ...args) => ms === 10000 ? 0 : realTimeout(fn, ms, ...args));
  const oldDoc = globalThis.document, oldWorker = globalThis.Worker;
  globalThis.document = { createElement() { return { width: 0, height: 0, getContext: () => ctx }; } };
  globalThis.Worker = class { postMessage([, size]) { queueMicrotask(() => this.onmessage({ data: Object.fromEntries(['color', 'normal', 'rough'].map(k => [k, new Uint8Array(size * size * 4)])) })); } terminate() {} };
  try {
    const study = await buildStudy(), camera = { position: new Vector3(6, 4, 8) };
    assert.deepEqual(Object.keys(study.shellGroups), ['left', 'right', 'front', 'roof']);
    for (const part of Object.values(study.shellGroups)) { assert.ok(part.children.length); for (const mesh of part.children) assert.ok(mesh.geometry.attributes.position.count > 0); }
    assert.equal(study.cutaway(camera, true), true);
    assert.equal(study.shellGroups.right.visible, false); assert.equal(study.shellGroups.roof.visible, false);
    assert.equal(study.cutaway(camera, true), false, '그대로일 때 그림자를 다시 그리지 않는다');
    camera.position.x = -6; assert.equal(study.cutaway(camera, true), true);
    assert.equal(study.shellGroups.left.visible, false); assert.equal(study.shellGroups.right.visible, true);
    assert.equal(study.cutaway(camera, false), true);
    assert.ok(Object.values(study.shellGroups).every(g => g.visible));
    assert.ok(study.live.children.length > 0);
    study.step(0.5);
  } finally { if (oldDoc === undefined) delete globalThis.document; else globalThis.document = oldDoc; if (oldWorker === undefined) delete globalThis.Worker; else globalThis.Worker = oldWorker; }
});
const realTimeout = globalThis.setTimeout;
