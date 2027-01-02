// 핸드폰 촬영: 거리와 위치로 점 자리를 바로 구하는지, 잘못된 거리를 버리는지, 색의 위아래를 스스로 찾는지, PLY 가 맞는지 본다
import test from 'node:test'; import assert from 'node:assert/strict'; import { Matrix4, PerspectiveCamera, Vector3 } from 'three'; import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import { createCloud, facing, moved, place, trust } from '../src/phone/gather.js'; import { createFloor, ENOUGH } from '../src/phone/floor.js'; import { sendFile } from '../src/phone/send.js'; import { createAlbum, group, locate, note } from '../src/phone/spot.js'; import { checkThings } from '../src/door/things.mjs'; import { createFilm, even } from '../src/phone/film.js'; import { times } from '../src/phone/eye.js'; import { make } from '../build.mjs';
const close = (a, b, e = 1e-4) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

test('화면 자리와 거리로 구한 점을 다시 비추면 같은 자리에 온다 (가운데가 어긋난 렌즈에서도)', () => {
  const cam = new PerspectiveCamera(60, 0.5, 0.1, 50); cam.position.set(1, 1.5, -2); cam.rotation.set(0.3, 1.1, -0.2); cam.updateMatrixWorld(); const P = cam.projectionMatrix.clone(); P.elements[8] = 0.07; P.elements[9] = -0.04;
  for (const [u, v, d] of [[0.5, 0.5, 2], [0.1, 0.8, 1.3], [0.95, 0.05, 4]]) {
    const w = new Vector3(...place(P.elements, cam.matrixWorld.elements, u, v, d)), eye = w.clone().applyMatrix4(cam.matrixWorldInverse); close(-eye.z, d); const s = eye.applyMatrix4(P); close((s.x + 1) / 2, u); close((1 - s.y) / 2, v);
  }
  const A = new Matrix4().makeRotationX(0.4).setPosition(1, 2, 3), B = new Matrix4().makeRotationY(1).setPosition(-1, 0, 2); times(A.elements, B.elements).forEach((x, i) => close(x, A.clone().multiply(B).elements[i]));
});
test('너무 가깝거나 먼 거리, 빈 칸, 물건 가장자리는 버린다', () => {
  const w = 7, h = 5, d = new Float32Array(w * h).fill(2); assert.equal(trust(d, w, h).filter(Boolean).length, 15); for (let r = 0; r < h; r++) for (let c = 4; c < w; c++) d[r * w + c] = 3;
  const s = trust(d, w, h); assert.equal(s[2 * w + 3], 0); assert.equal(s[2 * w + 4], 0); assert.equal(s[2 * w + 2], 2); assert.equal(s[2 * w + 5], 3); assert.equal(trust(new Float32Array(35).fill(0.1), w, h).some(Boolean), false); assert.equal(trust(new Float32Array(35).fill(9), w, h).some(Boolean), false); d[2 * w + 2] = 0; assert.equal(trust(d, w, h)[2 * w + 1], 0);
});
test('움직인 거리와 돈 각도를 잰다', () => { const m = moved(new Matrix4().elements, new Matrix4().makeRotationY(Math.PI / 6).setPosition(0.3, 0, 0.4).elements); close(m.far, 0.5); close(m.turn, 30, 1e-3); });
test('두 번 넘게 본 칸만, 평균 자리와 색으로 PLY 에 담는다', () => {
  const c = createCloud({ voxel: 0.02 }); c.next(); assert.equal(c.add([0.011, 1.011, -0.991], [100, 0, 50], [9, 9, 9]), 0); assert.equal(c.add([0.013, 1.013, -0.989], [100, 0, 50], [9, 9, 9]), -1); c.add([2, 1, 1], [1, 1, 1], [1, 1, 1]); assert.equal(c.ply().points, 0);
  c.next(); c.add([0.012, 1.012, -0.99], [100, 0, 50], [99, 200, 9]); const { file, points } = c.ply(); assert.equal(points, 1); assert.equal(c.count, 2); const g = new PLYLoader().parse(file.buffer); const p = g.attributes.position; close(p.getX(0), 0.012); close(p.getY(0), 1.012); close(p.getZ(0), -0.99); assert.ok(g.attributes.color); assert.equal(file.at(-3), 100); assert.equal(file.at(-1), 50);
});
test('다시 봤을 때 색이 덜 흔들린 쪽을 고르고, 가득 차면 새 칸을 만들지 않는다', () => {
  for (const flip of [false, true]) { const c = createCloud(); for (let f = 0; f < 4; f++) { c.next(); for (let i = 0; i < 20; i++) { const real = [i * 10, 40, 200 - i * 9], off = [(i * 37 + f * 91) % 255, (f * 60) % 255, i]; c.add([i * 0.1, 0, 0], flip ? off : real, flip ? real : off); } } assert.equal(c.flip, flip); assert.deepEqual([...c.ply().file.slice(-3)], [190, 40, 29]); }
  const c = createCloud({ most: 1 }); c.next(); c.add([0, 0, 0], [0, 0, 0], [0, 0, 0]); assert.equal(c.add([1, 0, 0], [0, 0, 0], [0, 0, 0]), -1); assert.equal(c.count, 1); assert.ok(c.full); assert.equal(c.add([999, 0, 0], [0, 0, 0], [0, 0, 0]), -1);
});
test('가장 얇은 쪽을 찾는다', () => { const n = new Vector3(1, 2, -1).normalize(), [x, y, z] = n.toArray(), f = facing(1 - 0.9 * x * x, 1 - 0.9 * y * y, 1 - 0.9 * z * z, -0.9 * x * y, -0.9 * x * z, -0.9 * y * z); close(Math.abs(f.x * x + f.y * y + f.z * z), 1, 1e-6); close(f.flat, 0.1, 1e-6); assert.equal(facing(0, 0, 0, 0, 0, 0), null); });
test('같은 벽을 많이 볼수록 얇고 정확해지고, 벽에서 튀어나온 상자는 남는다', () => {
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, g = () => Math.sqrt(-2 * Math.log(r())) * Math.cos(2 * Math.PI * r()) * 0.012, c = createCloud(), miss = []; let n = 0;
  for (const upto of [3, 10, 60]) {
    for (; n < upto; n++) { c.next(); for (let i = 0; i < 2500; i++) { const x = r() * 0.5, y = r() * 0.5, box = x > 0.15 && x < 0.35 && y > 0.15 && y < 0.35; c.add([x, y, (box ? 1.9 : 2) + g()], [9, 9, 9], [9, 9, 9]); } }
    const p = new PLYLoader().parse(c.ply().file.buffer).attributes.position, e = []; let box = 0; for (let i = 0; i < p.count; i++) { const z = p.getZ(i); e.push(Math.min(Math.abs(z - 2), Math.abs(z - 1.9))); if (Math.abs(z - 1.9) < 0.01) box++; } e.sort((a, b) => a - b); miss.push(e[e.length >> 1]); assert.ok(box > 80, `상자 점 ${box}개`);
  }
  assert.ok(miss[1] < miss[0] * 0.7 && miss[1] < 0.001 && miss[2] < 0.001, miss.join());
});
test('책상이나 어쩌다 잘못 잰 낮은 자리가 아니라 바닥의 높이를 재고, 덜 찍힌 바닥을 안다', () => {
  const f = createFloor(), at = (y, up = 1) => { const m = new Matrix4().elements.slice(); m[5] = up; m[13] = y; return m; }; assert.equal(f.y, null); assert.equal(f.seen, 0);
  for (let i = 0; i < 30; i++) { f.hit(at(0.55), 1.2); f.hit(at(-0.31 + i % 3 * 0.005), 1.2); f.hit(at(-0.9, 0.2), 1.2); } f.hit(at(-0.8), 1.2); assert.ok(Math.abs(f.y + 0.305) < 0.01, String(f.y));
  for (let i = 0; i < 50; i++) f.add(i % 10 * 0.1 + 0.05, -0.3, Math.floor(i / 10) * 0.1 + 0.05); assert.ok(f.seen > 0.4 && f.seen < 0.6, String(f.seen));
  for (let i = 0; i < 400; i++) f.add(i % 20 * 0.1 + 0.05, -0.3, Math.floor(i / 20) * 0.1 + 0.05); assert.ok(f.seen > ENOUGH);
  const g = createFloor(); for (let i = 0; i < 400; i++) g.add(i % 20 * 0.1 + 0.05, 0, Math.floor(i / 20) * 0.1 + 0.05); g.add(0, -1, 0); assert.equal(g.y, null); assert.ok(g.seen > ENOUGH);
});
test('영상을 조각으로 나눠 올리고, 끊기면 그 조각만 다시, 거절되면 바로 멈춘다', async () => {
  const body = new Blob(['0123456789']), got = [], told = []; let n = 0; const ask = async (name) => ({ url: 'u', fields: { public_id: name, signature: 's' } });
  const get = async (url, { body: f, headers }) => { if (++n === 2) throw new Error('끊김'); if (n === 3) return { ok: false, status: 503, json: async () => ({}) }; got.push([await f.get('file').text(), headers['Content-Range'], f.get('public_id')]); assert.equal(f.get('signature'), 's'); return { ok: true }; };
  await sendFile({ name: 'video-1', file: 'video-1.mp4', body }, ask, (v) => told.push(v), { get, piece: 4, pause: 0 }); assert.deepEqual(got, [['0123', 'bytes 0-3/10', 'video-1'], ['4567', 'bytes 4-7/10', 'video-1'], ['89', 'bytes 8-9/10', 'video-1']]); assert.deepEqual(told, [4, 8, 10]);
  let calls = 0; await assert.rejects(sendFile({ name: 'a', file: 'a', body }, ask, undefined, { pause: 0, get: async (u, o) => { calls++; assert.deepEqual(o.headers, {}); return { ok: false, status: 400, json: async () => ({ error: { message: 'File size too large' } }) }; } }), /too large/); assert.equal(calls, 1);
});
test('영상을 못 만드는 브라우저에서는 까닭만 남기고 방 찍기를 막지 않는다', async () => { assert.equal(even(481), 480); const f = createFilm(); assert.equal(f.due(0, 480, 640), false); assert.match(f.wrong, /영상/); f.depth(new Float32Array(4).fill(1), 2, 2, 0, new Float32Array(16), new Float32Array(16)); assert.deepEqual(await f.finish(), []); });
test('촬영 화면을 한 파일로 만들 수 있다', async () => { const p = await make('src/phone'); assert.match(p, /<script type="module">/); assert.ok(p.length < 80_000, String(p.length)); });      // 핸드폰 데이터로 받는 화면이라 가볍게 지킨다. QR 그림과 찍는 동안의 안내가 들어와 7만에서 8만으로 올렸다

test('그림 속 네모와 거리로 물건의 가운데를 구하고, 뒤쪽 벽은 섞지 않는다', () => {
  const W = 120, H = 160, cam = new PerspectiveCamera(60, W / H, 0.1, 10), depth = new Float32Array(W * H).fill(4); cam.position.set(0.5, 1.4, 1); cam.updateMatrixWorld(); for (let r = 60; r < 100; r++) for (let c = 40; c < 80; c++) depth[r * W + c] = 2;
  const s = { depth, W, H, P: cam.projectionMatrix.elements, M: cam.matrixWorld.elements }, at = locate([38 / W, 58 / H, 82 / W, 102 / H], s); assert.ok(Math.hypot(at[0] - 0.5, at[1] - 1.4, at[2] + 1) < 0.05, String(at)); depth.fill(0); assert.equal(locate([0.3, 0.3, 0.7, 0.7], s), null);
});
test('여러 번 본 물건은 하나로 묶고, 한 번 어렴풋이 본 것은 버린다', () => {
  const s = (name, score, x) => ({ name, score, at: [x, 0.4, 0] }), g = group([s('bed', 0.5, 0), s('bed', 0.5, 0.6), s('chair', 0.4, 3), s('chair', 0.5, 1), s('chair', 0.5, 1.2), s('tv', 0.8, 2), s('person', 0.9, 0), { name: 'bed', score: 0.9, at: null }]);
  assert.deepEqual(g.map((t) => t.kind).sort(), ['bed', 'chair', 'tv']); assert.ok(Math.abs(g.find((t) => t.kind === 'bed').x - 0.3) < 0.01);
  const a = createAlbum(3), M = (x) => new Matrix4().setPosition(x, 0, 0).elements; assert.ok(a.want(M(0))); a.add({ P: M(0), M: M(0), depth: new Float32Array(4) }); assert.equal(a.want(M(0.1)), false); assert.ok(a.want(M(0.6)));
});
test('물건의 자리를 적어도 점 파일은 그대로 읽힌다', () => {
  const c = createCloud(); for (let n = 0; n < 2; n++) { c.next(); for (let i = 0; i < 30; i++) c.add([i * 0.02, 0, 0], [9, 9, 9], [9, 9, 9]); } const { file, points } = c.ply(2), out = note(file, [{ kind: 'bed', x: 1, y: 0.5, z: -2 }]), text = Buffer.from(out).toString('latin1');
  assert.match(text, /^ply\nformat binary_little_endian 1\.0\ncomment thing \{"kind":"bed","x":1,"y":0\.5,"z":-2\}\nelement vertex/); assert.equal(out.length - text.indexOf('end_header\n') - 11, points * 15);
});
test('가구 목록은 아는 칸만 남기고, 꼴이 틀리면 받지 않는다', () => {
  const t = { id: 'a1', kind: 'bed', x: 0.12345, z: 1, w: 1.2, d: 2, h: 0.5 }, ok = (...things) => checkThings({ version: 1, things }); assert.deepEqual(ok({ ...t, color: '#AABBCC', by: 'x', extra: '<b>' }).things, [{ id: 'a1', kind: 'bed', x: 0.123, y: 0, z: 1, w: 1.2, d: 2, h: 0.5, turn: 0, color: '#aabbcc', by: 'hand' }]);
  for (const bad of [{ kind: 'bomb' }, { id: '<' }, { id: null }, { w: -1 }, { x: 'a' }, { x: null }, { h: undefined }, { turn: 99 }]) assert.throws(() => ok({ ...t, ...bad }), undefined, JSON.stringify(bad)); assert.throws(() => ok(t, t)); assert.throws(() => checkThings({ things: [] })); assert.throws(() => ok(...Array.from({ length: 61 }, (_, i) => ({ ...t, id: 'i' + i }))));
});
