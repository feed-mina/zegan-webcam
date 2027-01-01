// 내 방: 다듬은 점 파일을 벽마다 나눠 읽는지, 카메라를 가리는 벽만 숨기는지, 파일이 없거나 어긋나면 조용히 넘어가는지 본다
import test from 'node:test'; import assert from 'node:assert/strict'; import { PerspectiveCamera } from 'three';
import { createScan, dot, good, outside } from '../src/room/scan.js'; import { SCANS, SEATS, THEMES } from '../src/room/themes.js';

const size = { w: 4, d: 3, h: 2.4 }, info = { size, spot: { x: 0.2, z: 0, gap: 0.6 }, voxel: 0.02, points: 5, parts: [{ name: 'inside', start: 0, count: 2 }, { name: 'left', start: 2, count: 1 }, { name: 'ceiling', start: 3, count: 2 }] };
const ply = (n) => new TextEncoder().encode(`ply\nformat ascii 1.0\nelement vertex ${n}\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nend_header\n` + Array.from({ length: n }, (_, i) => `${i} 0 0 255 ${i} 0`).join('\n') + '\n').buffer;
const files = (json, n) => async (name) => (name.endsWith('json') ? { ok: !!json, json: async () => json } : { ok: true, arrayBuffer: async () => ply(n) });

test('내 방 테마에 화면 색과 빛이 있고, 이름이 다른 테마와 겹치지 않는다', () => {
  for (const [id, t] of Object.entries(SCANS)) { assert.ok(!(id in THEMES) && !(id in SEATS)); for (const k of ['bg', 'ink', 'panel', 'accent', 'on']) assert.match(t.page[k], /^#[0-9a-f]{6}$/); assert.equal(t.hemi.length, 3); assert.equal(t.key.length, 2); assert.ok(t.self > 0 && t.self <= 1); }
});
test('점을 벽마다 나누어 읽고, 두 번 불러도 한 번만 읽는다', async () => {
  const scan = createScan(files(info, 5)); assert.equal(await scan.find(), true); await Promise.all([scan.load(), scan.load()]); const points = scan.scene.children.filter((o) => o.isPoints);
  assert.deepEqual(points.map((p) => [p.name, p.geometry.attributes.position.count, p.geometry.attributes.position.getX(0)]), [['inside', 2, 0], ['left', 1, 2], ['ceiling', 2, 3]]); assert.ok(points[0].geometry.attributes.color);
  const camera = new PerspectiveCamera(); camera.position.set(-5, 1, 0); scan.hideNear(camera); assert.deepEqual(points.map((p) => p.visible), [true, false, true]); camera.position.set(1, 4, 1); scan.hideNear(camera); assert.deepEqual(points.map((p) => p.visible), [true, true, false]);
});
test('방 파일이 없거나 망가졌으면 없는 것으로 보고, 점 수가 다르면 까닭을 말한다', async () => {
  assert.equal(await createScan(files(null, 0)).find(), false); assert.equal(await createScan(async () => { throw new Error('x'); }).find(), false); assert.equal(good({ ...info, size: { w: 1 } }), false); assert.equal(good(null), false);
  const scan = createScan(files(info, 4)); await scan.find(); await assert.rejects(scan.load(), /tidy\.py/);
});
test('바닥과 안쪽 물건은 숨기지 않고, 점 크기는 화각을 되돌린 값이다', () => {
  assert.equal(outside('floor', { x: 0, y: -3, z: 0 }, size), false); assert.equal(outside('inside', { x: 9, y: 9, z: 9 }, size), false); assert.equal(outside('front', { x: 0, y: 1, z: 2 }, size), true); assert.ok(Math.abs(dot(0.02, 90) - 0.03) < 1e-9);
});
test('다른 공간의 방으로 바꾸면 지난 점을 치우고 새로 읽는다', async () => {
  let now = info, n = 5, list = { ok: false }; const scan = createScan(async (name) => (name === 'rooms' ? list : files(now, n)(name))), dots = () => scan.scene.children.filter((o) => o.isPoints).length; await scan.find(); await scan.load(); assert.equal(dots(), 3); assert.deepEqual(await scan.spaces(), []);
  now = { ...info, size: { ...size, w: 6 }, parts: [{ name: 'inside', start: 0, count: 4 }] }; n = 4; assert.equal(await scan.renew(), true); assert.equal(dots(), 0); assert.equal(scan.info.size.w, 6); await scan.load(); assert.equal(dots(), 1);
  const late = (scan.renew(), scan.load()); await scan.renew(); await late; await scan.load(); assert.equal(dots(), 1);      // 읽는 도중에 바꿔도 점이 겹치지 않는다
  list = { ok: true, json: async () => ({ places: [{ id: 'a', name: '원룸' }, { id: 'b', name: '본가' }, { id: 'c', name: '빈 곳' }], rooms: [{ id: 'now', place: 'b', current: true }, { id: '9', place: 'a' }, { id: '8', place: 'a' }] }) }; assert.deepEqual((await scan.spaces()).map((p) => [p.name, p.id]), [['원룸', '9'], ['본가', 'now']]);
});
