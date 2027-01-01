// 깔끔한 방: 찍은 점에서 가구의 높이와 색을 재는지, 가구가 벽을 등지는지, 목록을 다듬고 저장하는지, 위에서 본 그림과 네모 그리기가 맞는지 본다
import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { KINDS, bright, build, facing, footprint, hexOfPoint, measure, pack, shade, tidyList, tidyThing } from '../src/room/things.js';
import { createClean, keyOf, meanColor, shaky } from '../src/room/clean.js'; import { hit, rectOf, roomy, topView } from '../src/room/plan.js';

const size = { w: 4, d: 3, h: 2.4 }, info = { size, spot: { x: 0, z: 0.5, gap: 0.6 }, voxel: 0.02, points: 1, parts: [{ name: 'inside', start: 0, count: 1 }], notes: [] };
/** 바닥과, (0.5~1.5, -1.4~-0.8) 자리에 높이 0.7m 인 파란 물건이 있는 점들. 색은 찍은 점처럼 선형 값이다 */
function dots() {
  const position = [], color = [], put = (x, y, z, c) => { position.push(x, y, z); color.push(...c); };
  for (let x = -2; x <= 2; x += 0.1) for (let z = -1.5; z <= 1.5; z += 0.1) put(x, 0, z, [0.4, 0.3, 0.2]);
  for (let x = 0.5; x <= 1.5; x += 0.05) for (let z = -1.4; z <= -0.8; z += 0.05) { put(x, 0.7, z, [0.05, 0.1, 0.6]); put(x, 0.3, z, [0.5, 0.5, 0.5]); }
  put(1, 0.75, -1, [1, 1, 1]); put(1, 2.38, -1, [1, 1, 1]);      // 튄 점 하나와 천장의 점
  return { name: 'inside', position: Float32Array.from(position), color: Float32Array.from(color) };
}
/** scan.js 가 주는 것과 같은 꼴의 가짜 방 */
function fakeScan(i = info) { const d = dots(), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(d.position, 3)); g.setAttribute('color', new THREE.BufferAttribute(d.color, 3)); const points = new THREE.Points(g); points.name = 'inside'; return { scene: new THREE.Scene(), info: i, parts: [points], shown: true }; }
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), m }; };

test('네모 안의 점에서 가구의 높이와 윗면 색을 잰다. 튄 점, 바닥, 천장은 빼고, 점이 모자라면 재지 않는다', () => {
  const m = measure([dots()], { x0: 0.5, x1: 1.5, z0: -1.4, z1: -0.8 }); assert.equal(m.h, 0.7); assert.equal(m.color, hexOfPoint(0.05, 0.1, 0.6));
  assert.equal(measure([dots()], { x0: -1.9, x1: -1.5, z0: 0.5, z1: 1 }), null);
  assert.ok(Math.abs(bright(0.2140) - 0.5) < 0.01); assert.equal(shade('#808080', 0.5), '#c0c0c0'); assert.equal(shade('#808080', -0.5), '#404040');
});
test('가구는 가까운 벽을 등지고, 구석에서는 긴 면을 벽에 붙이고, 침대는 긴 쪽으로 눕는다', () => {
  assert.equal(facing({ x0: -0.5, x1: 0.5, z0: -1.5, z1: -1 }, size, 'desk'), 0);          // 뒷벽에 붙음: 앞(+z)을 본다
  assert.equal(facing({ x0: 1.5, x1: 2, z0: -0.5, z1: 0.5 }, size, 'wardrobe'), 3);        // 오른쪽 벽: -x 를 본다
  assert.equal(facing({ x0: 0.8, x1: 2, z0: -1.5, z1: -0.9 }, size, 'desk'), 0);           // 구석: 긴 면이 뒷벽
  assert.equal(facing({ x0: -2, x1: -1, z0: -0.4, z1: 1.5 }, size, 'bed'), 2);             // 세로로 긴 침대, 앞벽에 머리
  assert.equal(facing({ x0: -2, x1: 0, z0: -1.5, z1: -0.5 }, size, 'bed'), 1);             // 가로로 긴 침대, 왼쪽 벽에 머리
});
test('가구 목록을 다듬는다: 모르는 종류는 상자로, 이상한 값은 보통 값으로, 겹친 이름표는 새로', () => {
  const t = tidyThing({ kind: 'spaceship', x: NaN, w: 99, h: -1, turn: 1.6, color: 'red', id: 'a b' }); assert.equal(t.kind, 'other'); assert.equal(tidyThing({ kind: 'cabinet' }).kind, 'drawer'); assert.equal(tidyThing({ kind: 'box' }).kind, 'other'); assert.equal(tidyThing({ kind: 'window' }).y, 0.9); assert.equal(tidyThing({ kind: 'picture', color: null, by: 'guess' }).by, 'guess'); assert.equal(t.x, 0); assert.equal(t.w, 6); assert.equal(t.h, 0.02); assert.ok(Math.abs(t.turn - Math.PI / 2) < 1e-9); assert.match(t.color, /^#[0-9a-f]{6}$/); assert.equal(t.id, 't1');
  const list = tidyList({ version: 1, things: [{ id: 'a', kind: 'bed' }, { id: 'a', kind: 'desk' }] }); assert.deepEqual(list.map((x) => [x.id, x.kind]), [['a', 'bed'], ['ab', 'desk']]);
  assert.equal(tidyList([{ kind: 'rug' }]).length, 1); assert.deepEqual(tidyList(null), []); assert.equal(tidyList(Array.from({ length: 99 }, () => ({}))).length, 60); assert.deepEqual(Object.keys(pack(list)), ['version', 'things']);
  assert.deepEqual(footprint(tidyThing({ x: 1, z: 0, w: 2, d: 1, turn: Math.PI / 2 })), { x0: 0.5, x1: 1.5, z0: -1, z1: 1 });
});
test('모든 종류의 모형이 제 자리에, 제 크기 안에 선다', () => {
  for (const kind of Object.keys(KINDS)) {
    const g = build({ kind, x: 1, z: -0.5, ...KINDS[kind], turn: 0, color: '#6688aa' }); assert.ok(g.children.length > 0, kind); g.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(g), k = KINDS[kind];
    assert.ok(Math.abs((box.min.x + box.max.x) / 2 - 1) < k.w * 0.2 && box.max.x - box.min.x < k.w * 1.25 && box.min.y > -0.01, kind);
  }
});
test('찍은 방의 크기로 벽과 바닥을 짓고, 깔끔한 방으로 보면 찍은 점을 끈다', async () => {
  const scan = fakeScan(), clean = createClean(scan, { get: async () => ({ ok: false }), put: async () => ({ ok: false }), keep: memory() }); assert.equal(await clean.sync(), true);
  const shell = clean.group.children[0]; assert.deepEqual([...new Set(shell.children.map((m) => m.name))].sort(), ['back', 'floor', 'front', 'left', 'right']); assert.equal(clean.group.visible, false);
  clean.set(true); assert.equal(clean.group.visible, true); assert.equal(scan.shown, false); clean.plan(true); assert.equal(scan.shown, true); assert.equal(shell.visible, false); clean.plan(false); clean.set(false); assert.equal(scan.shown, true);
  const camera = new THREE.PerspectiveCamera(); camera.position.set(5, 1, 0); clean.hideNear(camera); assert.deepEqual(shell.children.filter((m) => !m.visible).map((m) => m.name), ['right', 'right']);
});
test('네모를 그리면 그 자리의 높이와 색으로 가구가 서고, 고치고 돌리고 지울 수 있다', async () => {
  const scan = fakeScan(), keep = memory(), clean = createClean(scan, { get: async () => ({ ok: false }), put: async () => ({ ok: false }), keep }); await clean.sync();
  const t = clean.add({ x0: 0.5, x1: 1.5, z0: -1.4, z1: -0.8 }, 'desk'); assert.equal(t.h, 0.7); assert.equal(t.w, 1); assert.ok(Math.abs(t.d - 0.6) < 1e-6); assert.equal(t.turn, 0); assert.equal(clean.group.children[1].children.length, 1);
  const r = clean.turn(t.id); assert.ok(Math.abs(r.w - 0.6) < 1e-6 && r.d === 1); assert.deepEqual(Object.values(footprint(r)).map((v) => +v.toFixed(2)), [0.5, 1.5, -1.4, -0.8]);
  assert.equal(clean.kind(t.id, 'bed').turn, Math.PI / 2 * 3); assert.equal(clean.edit('nope', { h: 1 }), null); assert.equal(clean.edit(t.id, { h: 1.2 }).h, 1.2);
  assert.equal(clean.add({ x0: -1.9, x1: -1.5, z0: 0.5, z1: 1 }, 'plant').h, KINDS.plant.h);      // 점이 없는 자리는 보통 높이
  assert.equal(clean.add({ x0: 0.5, x1: 1.5, z0: -1.4, z1: -0.8 }, 'sofa', { gauge: false }).h, KINDS.sofa.h); clean.remove(clean.things.at(-1).id);      // 재지 않고 놓기
  const frame = clean.add({ x0: -0.3, x1: 0.3, z0: -1.5, z1: -1.45 }, 'picture'); assert.equal(frame.y, 1.3); assert.equal(frame.h, 0.4); assert.equal(frame.turn, 0); clean.remove(frame.id);      // 벽에 거는 것은 재지 않는다
  clean.remove(t.id); assert.equal(clean.things.length, 1); assert.equal(clean.group.children[1].children.length, 1);
});
test('가구 목록은 서버에 두고, 서버가 받지 않으면 이 브라우저에 둔다. 방이 바뀌면 다시 읽는다', async () => {
  const keep = memory(), scan = fakeScan(), off = createClean(scan, { get: async () => ({ ok: false }), put: async () => { throw new Error('없음'); }, keep }); await off.sync(); off.add({ x0: 0, x1: 1, z0: 0, z1: 1 }, 'other'); await new Promise((r) => setTimeout(r));
  assert.equal(off.where, 'browser'); assert.equal(JSON.parse(keep.getItem(keyOf(info))).things.length, 1);
  const again = createClean(fakeScan(), { get: async () => ({ ok: false }), put: async () => ({ ok: false }), keep }); await again.sync(); assert.equal(again.things.length, 1);
  let sent = ''; const saved = { version: 1, things: [{ id: 'k', kind: 'sofa', x: 0, z: 0 }] }, on = createClean(scan, { get: async () => ({ ok: true, json: async () => saved }), put: async (b) => { sent = b; return { ok: true }; }, keep }); await on.sync();
  assert.deepEqual(on.things.map((t) => t.kind), ['sofa']); on.remove('k'); await new Promise((r) => setTimeout(r)); assert.equal(on.where, 'server'); assert.deepEqual(JSON.parse(sent), { version: 1, things: [] });
  scan.info = { ...info, points: 2 }; await on.sync(); assert.deepEqual(on.things.map((t) => t.kind), ['sofa']);
});
test('핸드폰이 짐작한 가구는 사람이 맞다고 하거나 고치면 사람이 놓은 것이 된다', async () => {
  const scan = fakeScan(), saved = { version: 1, things: [{ id: 'g1', kind: 'chair', x: 0, z: 0, by: 'guess', color: null }, { id: 'g2', kind: 'plant', x: 1, z: 1, by: 'guess' }] }, clean = createClean(scan, { get: async () => ({ ok: true, json: async () => saved }), put: async () => ({ ok: true }), keep: memory() }); await clean.sync();
  assert.deepEqual(clean.things.map((t) => t.by), ['guess', 'guess']); assert.equal(clean.confirm('g1').by, 'hand'); assert.equal(clean.edit('g2', { h: 1 }).by, 'hand');
  assert.equal(roomy(tidyThing({ kind: 'picture', x: 0, z: 0, w: 0.5, d: 0.03 })).z1 - roomy(tidyThing({ kind: 'picture', x: 0, z: 0, w: 0.5, d: 0.03 })).z0, 0.15);
});
test('바닥을 못 찾은 방은 알려 주고, 벽 색은 찍힌 점의 평균이다', () => {
  assert.equal(shaky({ notes: ['바닥이 넓게 찍히지 않았어요. 가장 낮은 점을 바닥으로 봤어요.'] }), true); assert.equal(shaky({ notes: ['캐릭터가 설 만큼 빈 바닥을 찾지 못했어요.'] }), false); assert.equal(shaky({}), false);
  assert.equal(meanColor({ color: new Float32Array(900).fill(0.214) }, '#000000'), hexOfPoint(0.214, 0.214, 0.214)); assert.equal(meanColor({ color: new Float32Array(30) }, '#123456'), '#123456'); assert.equal(meanColor(undefined, '#123456'), '#123456');
});
test('위에서 본 그림은 칸마다 가장 높은 점의 색을 쓰고 천장과 2m 위는 뺀다. 네모는 방 안으로 자르고, 너무 작으면 버린다', () => {
  const v = topView([dots(), { name: 'ceiling', position: Float32Array.from([1, 2.4, -1]), color: Float32Array.from([1, 0, 0]) }], size), k = (Math.floor((-1 - v.z0) / v.cell) * v.width + Math.floor((1 - v.x0) / v.cell)) * 4;
  assert.deepEqual([...v.rgba.slice(k, k + 4)], [255, 255, 255, 255]); assert.equal(v.width, Math.ceil(4.5 / v.cell));
  assert.deepEqual(rectOf({ x: 3, z: -9 }, { x: 1, z: 0 }, size), { x0: 1, x1: 2, z0: -1.5, z1: 0 }); assert.equal(rectOf({ x: 0, z: 0 }, { x: 0.1, z: 1 }, size), null);
  const big = tidyThing({ id: 'big', kind: 'rug', x: 0, z: 0, w: 2, d: 2 }), small = tidyThing({ id: 'small', kind: 'chair', x: 0.2, z: 0.2, w: 0.4, d: 0.4 }); assert.equal(hit([big, small], { x: 0.3, z: 0.3 }).id, 'small'); assert.equal(hit([big, small], { x: -0.8, z: 0 }).id, 'big'); assert.equal(hit([big], { x: 5, z: 5 }), null);
});
