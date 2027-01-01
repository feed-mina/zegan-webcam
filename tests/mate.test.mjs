// 함께 온 사람: 방에서 설 자리(거울처럼 같은 쪽, 겹치지 않기, 지나치기), 옷과 머리 물들이기, 캐릭터를 부르고 내리기
import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { createPlaces, SPACE } from '../src/people/places.js'; import { createMate, dyeHair, dyeShirt, HAIR, share, SHIRT } from '../src/room/mate.js';

const W = 640, who = (id, x, size = 88) => ({ id, x, y: 200, size }), near = (a, b, e, why = '') => assert.ok(Math.abs(a - b) <= e, `${why} ${a} ≠ ${b}`);
const go = (p, people, seconds = 4, each = () => {}) => { let now; for (let i = 0; i < seconds * 24; i++) { p.see(people, W); now = p.step(1 / 24); each(now); } return now; };

test('혼자면 가운데에 서고, 둘이면 미리보기(거울)와 같은 쪽에 떨어져 선다', () => {
  const p = createPlaces(); let now = go(p, [who(1, 320)]); assert.equal(now.come, 0); near(now.one.x, 0, 1e-9); near(now.one.z, 0, 1e-9);
  now = go(p, [who(1, 200), who(2, 440)]); assert.equal(now.come, 1); assert.ok(now.one.x > 0.3 && now.two.x < -0.3, '그림의 왼쪽은 거울의 오른쪽'); near(now.one.x, -now.two.x, 1e-9); const q = createPlaces(); now = go(q, [who(1, 440), who(2, 200)]); assert.ok(now.one.x < -0.3 && now.two.x > 0.3);
  now = go(p, [who(1, 200)]); assert.equal(now.come, 0); near(now.one.x, 0, 1e-9, '나가면 도로 가운데');
});
test('아무리 붙어 앉아도 팔이 닿지 않고, 아무리 떨어져도 카메라 밖으로 안 나간다', () => {
  for (const [a, b, want] of [[300, 360, SPACE[0]], [60, 600, SPACE[1]]]) { const now = go(createPlaces(), [who(1, a), who(2, b)]); near(Math.abs(now.one.x - now.two.x), want, 0.01); }
});
test('자리를 바꾸면 서로 부딪치지 않게 비켜 지나가고, 겹쳐 있는 동안에는 오락가락하지 않는다', () => {
  const p = createPlaces(); go(p, [who(1, 200), who(2, 440)]); let closest = 9, flips = 0, last = 1; const watch = (n) => { closest = Math.min(closest, Math.hypot(n.one.x - n.two.x, n.one.z - n.two.z)); const s = Math.sign(n.one.x - n.two.x); if (s && s !== last) { flips++; last = s; } };
  for (const d of [-20, 15, -25, 30, -10]) go(p, [who(1, 320 + d), who(2, 320)], 0.3, (n) => { watch(n); assert.ok(n.one.x - n.two.x > 0.65, '겹친 동안에는 제자리에 있는다'); }); const now = go(p, [who(1, 440), who(2, 200)], 4, watch); assert.ok(now.one.x < -0.3); assert.equal(flips, 1); assert.ok(closest > 0.5, `가장 가까울 때 ${closest}`);
});
test('뒤로 물러나면 조금 뒤에 선다. 얼굴 크기가 비슷하면 나란히 선다', () => {
  const at = (a, b) => go(createPlaces(), [who(1, 200, a), who(2, 440, b)]).two.z; near(at(88, 80), 0, 1e-9); near(at(80, 92), 0, 1e-9); assert.ok(at(88, 55) < -0.1 && at(88, 55) > -0.3); near(at(88, 25), -0.45, 0.01); assert.ok(at(50, 100) > 0.1); near(at(30, 150), 0.3, 0.01);
});
test('2번만 보일 때도 제 쪽에 서고, 1번이 나가도 자리를 지킨다', () => {
  assert.ok(go(createPlaces(), [who(2, 480)]).two.x < -0.3); assert.ok(go(createPlaces(), [who(2, 100)]).two.x > 0.3); const p = createPlaces(), was = go(p, [who(1, 440), who(2, 200)]), now = go(p, [who(2, 500)]); near(now.two.x, was.two.x, 1e-9);
});
test('움직임을 줄이는 설정이면 미끄러지지 않고 바로 선다', () => { const p = createPlaces(); p.see([who(1, 200), who(2, 440)], W); const now = p.step(1 / 24, true); assert.equal(now.come, 1); assert.ok(now.one.x > 0.3); });

test('윗옷만 초록으로 물들고 바지는 그대로다. 주름의 밝고 어두움은 남는다', () => {
  const p = Uint8ClampedArray.from([58, 66, 84, 255, 70, 80, 102, 255, 46, 52, 67, 255, 38, 40, 44, 255]), n = dyeShirt(p); assert.equal(n, 3); assert.deepEqual([...p.slice(12)], [38, 40, 44, 255]);
  const light = (i) => p[i * 4 + 1]; assert.ok(light(1) > light(0) && light(0) > light(2)); for (let i = 0; i < 3; i++) assert.ok(p[i * 4 + 1] > p[i * 4] * 1.5, '초록'); near((light(0) + light(1) + light(2)) / 3, SHIRT[1], 8);
  const h = Uint8ClampedArray.from([58, 34, 28, 255, 104, 62, 48, 255, 176, 122, 96, 255]); dyeHair(h); assert.deepEqual([...h.slice(0, 3)], HAIR[0]); assert.deepEqual([...h.slice(8, 11)], HAIR[2]); assert.ok(h[4] > h[0] && h[4] < h[8]);
});

/** 뼈 없는 가짜 캐릭터: 몸 그물 하나와 그림 하나 */
function fake() {
  const map = new THREE.Texture(), mesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial({ map, name: 'body' })), scene = new THREE.Group(); scene.add(mesh); const said = {};
  return { mesh, map, said, vrm: { scene, humanoid: { getNormalizedBoneNode: () => null }, expressionManager: { setValue(k, v) { said[k] = v; } }, lookAt: {}, springBoneManager: { reset() { said.reset = (said.reset || 0) + 1; } }, update() { said.moves = (said.moves || 0) + 1; } }, extras: { set() {} } };
}
test('같은 파일에서 나온 둘은 모양과 그림을 함께 쓴다', () => {
  const a = fake(), b = fake(); let thrown = 0; b.mesh.geometry.addEventListener('dispose', () => thrown++); b.map.addEventListener('dispose', () => thrown++); assert.equal(share(a.vrm, b.vrm), true); assert.equal(b.mesh.geometry, a.mesh.geometry); assert.equal(b.mesh.material.map, a.map); assert.equal(thrown, 2, '안 쓰는 것은 버린다'); assert.notEqual(b.mesh.material, a.mesh.material, '재질은 따로라서 색을 바꿀 수 있다');
  const c = fake(); c.vrm.scene.add(new THREE.Mesh()); assert.equal(share(a.vrm, c.vrm), false);
});
const calm = () => { const eye = { open: 1, squint: 0 }, arm = { up: [1, -1, 0], fore: [0, -1, 0], hand: [0, -1, 0], palm: [0, 0, -1], curl: [0, 0, 0, 0, 0], spread: 0 }; return { value: { gap: 0, pucker: 0, sl: 0, sr: 0, L: eye, R: eye, bL: { y: 0, tilt: 0 }, bR: { y: 0, tilt: 0 }, gx: 0, gy: 0, head: [0, 0, 0], body: { lean: 0, twist: 0 }, armL: arm, armR: arm, torso: { lean: 0, twist: 0, bow: 0, shrug: 0, hipTwist: 0 }, legs: null }, gaze: true }; };
test('둘째가 보이면 한 번만 불러와 옆에 세우고, 나가면 내린다. 캐릭터 파일이 없으면 1번은 가운데에 그대로 선다', async (t) => {
  const lead = new THREE.Group(), group = new THREE.Group(), two = fake(); let loads = 0; const mate = createMate({ lead, group, load: async () => { loads++; return two; } }), camera = new THREE.PerspectiveCamera(), step = (people, n = 60) => { for (let i = 0; i < n; i++) { mate.see(people, W); mate.step(1 / 24, calm, camera, 8); } }, both = [who(1, 200), who(2, 440)];
  mate.call(); step(both); assert.equal(loads, 0); assert.equal(lead.position.x, 0); assert.equal(mate.shown, false); assert.match(mate.state, /파일이 없음/);
  const me = fake(); mate.lend(new ArrayBuffer(8), me); mate.call(); mate.call(); step(both, 5); assert.equal(lead.position.x, 0, '다 불러오기 전에는 비켜 서지 않는다'); assert.match(mate.state, /부르는 중/); await new Promise((r) => setTimeout(r, 0)); assert.equal(loads, 1); mate.call(); assert.equal(loads, 1); assert.equal(two.mesh.geometry, me.mesh.geometry, '1번의 모양을 함께 쓴다');
  step(both); assert.equal(mate.shown, true); assert.ok(lead.position.x > 0.3 && group.position.x < -0.3); near(group.scale.x, 1, 1e-9); assert.ok(two.said.moves > 10); assert.equal(two.said.reset, 1, '나타날 때 머리카락을 가라앉힌다'); assert.ok(lead.rotation.y < 0 && group.rotation.y > 0, '보는 사람 쪽으로 돌아선다');
  step([both[0]]); assert.equal(mate.shown, false); near(lead.position.x, 0, 1e-9); const was = two.said.moves; step([both[0]], 5); assert.equal(two.said.moves, was, '안 보이는 동안에는 쉰다'); step(both); assert.equal(mate.shown, true);
  t.mock.method(console, 'warn', () => {}); const sad = createMate({ lead: new THREE.Group(), group: new THREE.Group(), load: async () => { throw new Error('깨진 파일'); } }); sad.lend(new ArrayBuffer(1), fake()); sad.call(); await new Promise((r) => setTimeout(r, 0)); assert.match(sad.state, /못 띄움: 깨진 파일/);
});
