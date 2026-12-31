// 캐릭터가 사는 방: 테마 표에 빠진 칸이 없는지, 방의 물건이 모두 아는 이름표를 달고 있는지 본다
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { build } from 'esbuild'; import { Box3, Vector3 } from 'three';
import { ROOM, PARTS, SEATS, THEMES } from '../src/room/themes.js';

const pen = new Proxy({}, { get: (_, k) => (/Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
globalThis.document = { createElement: () => ({ getContext: () => pen }) };
const { createRoom } = await import('../src/room/room.js');

test('테마마다 모든 부분의 색과 빛, 화면 색이 있다', () => {
  for (const [id, t] of Object.entries(THEMES)) {
    for (const part in PARTS) if (part !== 'chara') assert.match(t.parts[part] || '', /^#[0-9a-f]{6}$/, `${id} ${part}`);
    for (const k of ['bg', 'ink', 'panel', 'accent', 'on']) assert.match(t.page[k] || '', /^#[0-9a-f]{6}$/, `${id} ${k}`);
    assert.equal(t.hemi.length, 3); assert.ok(t.self > 0 && t.self <= 1, `${id} self`); for (const k of ['key', 'lampLight', 'strip', 'patch']) assert.equal(t[k].length, 2, `${id} ${k}`);
  }
});
test('방의 물건은 모두 아는 이름표를 달고, 벽과 바닥은 적어 둔 크기에 맞는다', () => {
  const home = createRoom(), seen = new Set(); home.room.traverse((o) => { if (o.userData.part) seen.add(o.userData.part); });
  assert.deepEqual([...seen].sort(), Object.keys(PARTS).filter((p) => p !== 'chara').sort());
  let floor = null; home.room.traverse((o) => { if (o.userData.part === 'floor') floor = o; }); assert.ok(floor.geometry.parameters.width >= ROOM.w && floor.geometry.parameters.depth >= ROOM.d);
});
test('테마를 고르면 색이 목표 색까지 옮겨 간다', () => {
  const home = createRoom(), wall = () => { let c = ''; home.room.traverse((o) => { if (o.userData.part === 'wall') c = o.material.color.getHexString(); }); return '#' + c; };
  home.setTheme('cozy', true); assert.equal(wall(), THEMES.cozy.parts.wall); home.setTheme('neon'); assert.equal(wall(), THEMES.cozy.parts.wall);
  home.step(0.2); assert.notEqual(wall(), THEMES.cozy.parts.wall); for (let i = 0; i < 60; i++) home.step(0.1); assert.equal(wall(), THEMES.neon.parts.wall);
});

/* ---------- 한자리에서 앞을 보는 테마 ---------- */
const jpg = { name: 'bytes', setup(b) { b.onLoad({ filter: /\.(jpg|glb)$/ }, (a) => ({ contents: fs.readFileSync(a.path), loader: 'binary' })); } };
const built = await build({ entryPoints: [path.join(import.meta.dirname, '../src/room/seat.js')], bundle: true, format: 'esm', write: false, target: 'node20', plugins: [jpg], logLevel: 'error' });
const { bake, createSeat, EYE, GOLD, PLACES } = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].contents).toString('base64'));

test('앉아서 보는 테마마다 화면 색과 빛이 있고, 이름이 방 테마와 겹치지 않는다', () => {
  for (const [id, t] of Object.entries(SEATS)) {
    assert.ok(!(id in THEMES), id); for (const k of ['bg', 'ink', 'panel', 'accent', 'on']) assert.match(t.page[k] || '', /^#[0-9a-f]{6}$/, `${id} ${k}`);
    assert.equal(t.hemi.length, 3); assert.ok(t.self > 0 && t.self <= 1, `${id} self`); for (const k of ['key', 'fire']) assert.equal(t[k].length, 2, `${id} ${k}`); assert.ok(t.face >= 0 && t.face <= 1);
  }
});
test('소품은 캐릭터보다 뒤에 있고, 금가루 30개도 앞을 가리지 않는다', () => {
  for (const [kind, x, y, z, long] of PLACES) { assert.ok(z + long / 2 < -0.2, `${kind} ${x} ${y}`); assert.ok(z < EYE.near); }
  const seat = createSeat(), p = seat.gold.geometry.attributes.position; assert.equal(GOLD, 30); assert.equal(p.count, GOLD);
  for (const t of [0, 7, 100]) { seat.float(t); for (let i = 0; i < GOLD; i++) assert.ok(p.getZ(i) < -0.4 && Number.isFinite(p.getX(i))); }
});
test('소품은 빛 계산이 없는 재질이고, 길이 1m 로 맞춰지며, 삼각형이 5,000개보다 적다', async () => {
  for (const name of ['candles', 'open-book']) {
    const group = await bake(new Uint8Array(fs.readFileSync(path.join(import.meta.dirname, `../src/room/assets/${name}.glb`)))), box = new Box3().setFromObject(group), size = box.getSize(new Vector3()); let n = 0;
    group.traverse((o) => { if (!o.isMesh) return; assert.equal(o.material.type, 'MeshBasicMaterial'); assert.ok(o.geometry.attributes.color); n += o.geometry.index.count / 3; });
    assert.ok(Math.abs(Math.max(...size.toArray()) - 1) < 1e-3, name); assert.ok(n > 100 && n < 5000, `${name} ${n}`);
  }
});
