// 캐릭터가 사는 방: 테마 표에 빠진 칸이 없는지, 방의 물건이 모두 아는 이름표를 달고 있는지 본다
import test from 'node:test'; import assert from 'node:assert/strict';
import { ROOM, PARTS, THEMES } from '../src/room/themes.js';

const pen = new Proxy({}, { get: (_, k) => (/Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
globalThis.document = { createElement: () => ({ getContext: () => pen }) };
const { createRoom } = await import('../src/room/room.js');

test('테마마다 모든 부분의 색과 빛, 화면 색이 있다', () => {
  for (const [id, t] of Object.entries(THEMES)) {
    for (const part in PARTS) if (part !== 'chara') assert.match(t.parts[part] || '', /^#[0-9a-f]{6}$/, `${id} ${part}`);
    for (const k of ['bg', 'ink', 'panel', 'accent', 'on']) assert.match(t.page[k] || '', /^#[0-9a-f]{6}$/, `${id} ${k}`);
    assert.equal(t.hemi.length, 3); for (const k of ['key', 'lampLight', 'strip', 'patch']) assert.equal(t[k].length, 2, `${id} ${k}`);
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
