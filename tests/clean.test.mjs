// 깔끔한 방: 찍은 점에서 가구의 높이와 색을 재는지, 가구가 벽을 등지는지, 목록을 다듬고 저장하는지, 위에서 본 그림과 네모 그리기가 맞는지,
// 그리고 꾸미기 화면이 "다 했어요"나 Esc 로 저장하고 나가는지 본다 (진짜 브라우저는 아니다)
import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { KINDS, bright, build, facing, footprint, hexOfPoint, measure, pack, shade, tidyList, tidyThing } from '../src/room/things.js';
import { createClean, keyOf, meanColor, shaky } from '../src/room/clean.js'; import { besideSpot, connectPlan, hit, inWay, nudge, rectOf, roomy, topView } from '../src/room/plan.js';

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
  clean.set(true); assert.equal(clean.group.visible, true); assert.equal(scan.shown, false); assert.equal(shell.visible, true);
  // 꾸미는 동안에도 고른 대로 보인다: 깔끔한 방이면 벽과 바닥, 아니면 찍은 점. 가구 모형은 꾸미는 동안 어느 쪽에서나 보인다
  clean.plan(true); assert.deepEqual([scan.shown, shell.visible, clean.group.visible], [false, true, true]); clean.set(false); assert.deepEqual([scan.shown, shell.visible, clean.group.visible], [true, false, true]); clean.set(true); assert.deepEqual([scan.shown, shell.visible], [false, true]);
  clean.plan(false); assert.deepEqual([scan.shown, shell.visible, clean.group.visible], [false, true, true]); clean.set(false); assert.deepEqual([scan.shown, clean.group.visible], [true, false]);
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

/* ---------- 꾸미기 화면: "다 했어요"로 나갈 때의 저장 (5단계) ---------- */
/** 부르는 쪽에서 답할 때를 정하는 가짜 서버. calls 에 보낸 글이 차례로 쌓이고, answer(ok) 가 가장 오래 기다린 것에 답한다 */
function slowServer() { const calls = [], waiting = []; return { calls, waiting, put: (body) => { calls.push(body); return new Promise((done, fail) => waiting.push({ done, fail })); }, answer(ok = true) { const w = waiting.shift(); if (ok === 'throw') w.fail(new Error('끊김')); else w.done({ ok }); } }; }
const tick = () => new Promise((r) => setTimeout(r));
test('가구 저장은 하나씩 차례로 하고, 넣는 사이에 또 고치면 끝난 뒤에 새 목록으로 한 번 더 넣는다', async () => {
  const server = slowServer(), keep = memory(), clean = createClean(fakeScan(), { get: async () => ({ ok: false }), put: server.put, keep }); await clean.sync(); assert.equal(clean.touched, false);
  const a = clean.add({ x0: 0, x1: 1, z0: 0, z1: 1 }, 'desk'); clean.add({ x0: -1, x1: -0.5, z0: 0, z1: 0.5 }, 'chair'); clean.edit(a.id, { h: 1 }); assert.equal(clean.touched, true);
  assert.equal(server.calls.length, 1); assert.equal(JSON.parse(server.calls[0]).things.length, 1);      // 첫 저장이 끝나기 전에는 다음 것을 보내지 않는다
  server.answer(false); await tick(); assert.equal(server.calls.length, 2); assert.deepEqual(JSON.parse(server.calls[1]).things.map((t) => [t.kind, t.h]), [['desk', 1], ['chair', KINDS.chair.h]]);      // 두 번 고친 것을 한 번에, 마지막 목록으로
  assert.equal(JSON.parse(keep.getItem(keyOf(info))).things.length, 1);      // 서버가 받지 않은 첫 목록은 브라우저에 있다
  server.answer(true); await tick(); assert.equal(server.calls.length, 2); assert.equal(clean.where, 'server'); assert.equal(keep.getItem(keyOf(info)), null);      // 뒤에 끝난 새 목록이 남고, 옛 목록이 덮어쓰지 않는다
});
test('꾸미기를 마칠 때(settle)는 하던 저장을 기다리고, 서버가 받지 않은 목록은 한 번 더 넣어 본다', async () => {
  const server = slowServer(), keep = memory(), clean = createClean(fakeScan(), { get: async () => ({ ok: false }), put: server.put, keep }); await clean.sync();
  assert.equal(await clean.settle(), 'browser'); assert.equal(server.calls.length, 0);      // 고친 것이 없으면 아무것도 보내지 않는다 (where 는 읽은 곳)
  clean.add({ x0: 0, x1: 1, z0: 0, z1: 1 }, 'desk'); let ended = null; const leaving = clean.settle().then((w) => { ended = w; }); await tick(); assert.equal(ended, null);      // 저장이 끝나기 전에는 나가지 않는다
  server.answer('throw'); await tick(); assert.equal(ended, null); assert.equal(server.calls.length, 2);      // 서버에 닿지 못했다: 한 번 더 넣어 본다
  server.answer(true); await leaving; assert.equal(ended, 'server'); assert.equal(keep.getItem(keyOf(info)), null);
  assert.equal(await clean.settle(), 'server'); assert.equal(server.calls.length, 2);      // 다 넣었으면 다시 보내지 않는다
  clean.remove(clean.things[0].id); const off = clean.settle(); await tick(); server.answer(false); await tick(); server.answer(false); assert.equal(await off, 'browser'); assert.equal(server.calls.length, 4); assert.deepEqual(JSON.parse(keep.getItem(keyOf(info))).things, []);      // 끝내 받지 않으면 브라우저에 둔다
});
test('다른 방으로 바뀌면 고친 적 없는 것으로 돌아가고, 저장하던 목록은 옛 방의 이름으로 남는다', async () => {
  const server = slowServer(), keep = memory(), scan = fakeScan(), clean = createClean(scan, { get: async () => ({ ok: false }), put: server.put, keep }); await clean.sync();
  clean.add({ x0: 0, x1: 1, z0: 0, z1: 1 }, 'desk'); const other = { ...info, points: 7 }; scan.info = other; await clean.sync(); assert.equal(clean.touched, false); assert.deepEqual(clean.things, []);
  server.answer(false); await tick(); assert.equal(JSON.parse(keep.getItem(keyOf(info))).things.length, 1); assert.equal(keep.getItem(keyOf(other)), null);
});

/* ---------- 꾸미기 화면의 틀: 들어가기, "다 했어요", Esc, 공간을 바꾸는 동안 (5단계) ---------- */
/** connectPlan 이 쓰는 만큼만 흉내 낸 화면. 그림 그리는 붓은 무엇을 시켜도 받아 주기만 한다 */
function fakePanel() {
  const ink = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } }), els = {};
  const el = (id) => ({ id, hidden: id === 'planPanel', disabled: false, textContent: id === 'plan_done' ? '다 했어요' : '', value: id === 'plan_kind' ? 'desk' : '', attrs: {}, focused: 0,
    setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; }, focus() { this.focused++; }, replaceChildren() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 240 }), getContext: () => ink, setPointerCapture() {} });
  Object.assign(globalThis, { Option: class { constructor(text, value) { Object.assign(this, { text, value }); } }, ImageData: class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } }, document: { createElement: () => ({ getContext: () => ink }) } });
  return { els, $: (id) => (els[id] ||= el(id)) };
}
/** 꾸미기 화면 하나: 가짜 화면, 가짜 방, 느린 가짜 서버, 그리고 밖에서 들은 것들(heard) */
async function decorate(options = {}) {
  const { $, els } = fakePanel(), server = slowServer(), scan = fakeScan(), clean = createClean(scan, { get: async () => ({ ok: false }), put: server.put, keep: memory() }), heard = { open: [], done: [], keys: null }; await clean.sync();
  const plan = connectPlan({ $, clean, scan, onOpen: (on) => heard.open.push(on), onDone: (d) => heard.done.push(d), listen: (f) => { heard.keys = f; }, ...options });
  return { $, els, server, scan, clean, plan, heard };
}
test('꾸미기 화면에 들어가면 칸이 열리고 자판의 자리가 칸으로 오며, "다 했어요"는 저장이 끝난 뒤에 닫고 어디에 두었는지 알려 준다', async () => {
  const { els, server, clean, plan, heard } = await decorate(); assert.equal(plan.open_, false);
  plan.open(); assert.equal(plan.open_, true); assert.equal(clean.planning, true); assert.deepEqual(heard.open, [true]); assert.equal(els.planPanel.focused, 1);
  els.plan_add.onclick(); assert.equal(clean.things.length, 1); assert.equal(plan.chosen, clean.things[0].id); assert.equal(els.plan_map.focused, 1);
  assert.match(els.plan_note.textContent, /^책상: 가로 [\d.]+m, 세로 [\d.]+m, 높이 [\d.]+m\. $/, '저장이 끝나기 전에는 어디에 두었는지 적지 않는다 (지난번 값은 틀릴 수 있다)');
  const leaving = els.plan_done.onclick(); await tick(); assert.equal(plan.open_, true); assert.equal(els.plan_done.disabled, true); assert.deepEqual(heard.done, []);      // 서버가 답하기 전에는 닫지 않고, 단추를 두 번 누르지 못하게 막아 둔다
  els.plan_done.onclick(); server.answer(true); await leaving;
  assert.equal(plan.open_, false); assert.equal(clean.planning, false); assert.deepEqual(heard.open, [true, false]); assert.deepEqual(heard.done, [{ where: 'server', count: 1, touched: true }]);      // 두 번 눌러도 한 번만 나간다
  assert.equal(els.plan_done.disabled, false); assert.equal(els.plan_done.textContent, '다 했어요'); assert.equal(server.calls.length, 1);
  await plan.done(); assert.equal(heard.done.length, 1);      // 닫혀 있을 때는 아무 일도 없다
  // 꾸미는 동안에는 저장이 끝나는 대로 알림 글에 어디에 두었는지 적는다
  plan.open(); els.plan_add.onclick(); assert.doesNotMatch(els.plan_note.textContent, /저장/); server.answer(true); await tick(); assert.match(els.plan_note.textContent, /높이 [\d.]+m\. 서버에 저장했어요\.$/);
  els.plan_turn.onclick(); server.answer(false); await tick(); assert.match(els.plan_note.textContent, /이 브라우저에만 저장했어요\.$/);
});
test('"가운데에 하나 놓기"는 캐릭터가 서는 자리를 비켜서 놓고, 가구가 그 자리를 덮으면 알림 글이 알려 준다', async () => {
  const spot = info.spot, at = (kind, x, z, more = {}) => tidyThing({ kind, x, z, ...more });      // 캐릭터 자리는 (0, 0.5), 반지름 0.2m
  // 덮는지: 0.2m 안으로 들어오면 덮는다. 돌린 가구는 돌린 자리로 본다. 러그는 밟고 서면 되고, 머리 위에 걸린 것도 괜찮다
  assert.equal(inWay(at('bed', 0, 0), spot), true); assert.equal(inWay(at('chair', 0.5, 0.5), spot), false); assert.equal(inWay(at('chair', 0.4, 0.5), spot), true);
  assert.equal(inWay(at('desk', 0, 1.2), spot), false); assert.equal(inWay(at('desk', 0, 1.2, { turn: Math.PI / 2 }), spot), true);
  assert.equal(inWay(at('rug', 0, 0.5), spot), false); assert.equal(inWay(at('picture', 0, 0.5), spot), true); assert.equal(inWay(at('clock', 0, 0.5, { y: 1.8 }), spot), false);
  // 놓을 자리: 가운데가 비어 있으면 가운데, 캐릭터가 서 있으면 그 옆. 방 안에 다 들어가고 가운데에서 가장 가까운 곳을 고른다
  const clear = (k, c, s = size, where = spot) => !inWay({ ...at('other', c.x, c.z), w: k.w, d: k.d, h: k.h, y: k.y || 0 }, where) && Math.abs(c.x) + k.w / 2 <= s.w / 2 && Math.abs(c.z) + k.d / 2 <= s.d / 2;
  assert.deepEqual(besideSpot(KINDS.desk, spot, size), { x: 0, z: 0 }); assert.deepEqual(besideSpot(KINDS.rug, { x: 0, z: 0 }, size), { x: 0, z: 0 });
  const bed = besideSpot(KINDS.bed, spot, size); assert.ok(clear(KINDS.bed, bed), JSON.stringify(bed)); assert.ok(Math.abs(Math.abs(bed.x) - 0.85) < 1e-9 && bed.z === 0, '침대는 캐릭터 옆으로 0.3m 띄워 놓는다: ' + JSON.stringify(bed));
  const right = { x: 0.7, z: 0 }, left = besideSpot(KINDS.bed, right, size); assert.ok(clear(KINDS.bed, left, size, right) && Math.abs(left.x + 0.15) < 1e-9 && left.z === 0, '오른쪽에 자리가 없으면 왼쪽에 놓는다: ' + JSON.stringify(left)); assert.deepEqual(besideSpot(KINDS.bed, { x: 0.9, z: 0 }, size), { x: 0, z: 0 }, '캐릭터가 가운데에서 떨어져 서 있으면 가운데에 놓는다');
  for (const k of Object.values(KINDS)) { const c = besideSpot(k, { x: 0, z: 0 }, size); assert.ok(clear(k, c, size, { x: 0, z: 0 }), k.name + ' 를 캐릭터 위에 놓았다: ' + JSON.stringify(c)); }
  assert.deepEqual(besideSpot(KINDS.bed, { x: 0, z: 0 }, { w: 1.4, d: 2.2 }), { x: 0, z: 0 }, '비킬 데가 없는 좁은 방에서는 가운데에 둔다');
  // 화면에서: 침대를 놓으면 캐릭터 옆에 서고 알림 글은 조용하다. 자판으로 캐릭터 자리까지 밀면 알려 주고, 다시 빼면 그 말이 사라진다
  const { els, clean, plan, scan } = await decorate(), press = (key) => els.plan_map.onkeydown({ key, preventDefault() {} }), now = () => clean.things[0]; plan.open(); els.plan_kind.value = 'bed'; els.plan_add.onclick();
  assert.equal(now().kind, 'bed'); assert.equal(inWay(now(), scan.info.spot), false, '침대를 캐릭터 자리 위에 놓았다'); assert.ok(Math.abs(now().x) + 0.55 <= 2 && Math.abs(now().z) + 1 <= 1.5, '침대가 방 밖으로 나갔다'); assert.doesNotMatch(els.plan_note.textContent, /겹쳐요/);
  const toward = now().x > 0 ? 'ArrowLeft' : 'ArrowRight', away = now().x > 0 ? 'ArrowRight' : 'ArrowLeft'; for (let i = 0; i < 3; i++) press(toward);
  assert.equal(inWay(now(), scan.info.spot), true); assert.match(els.plan_note.textContent, /^캐릭터가 서는 자리\(빨간 동그라미\)와 겹쳐요\. 화살표 키로 옮기거나, 지우고 다시 그려 주세요\. 침대: 가로 /);
  for (let i = 0; i < 3; i++) press(away); assert.equal(inWay(now(), scan.info.spot), false); assert.doesNotMatch(els.plan_note.textContent, /겹쳐요/);
  els.plan_map.onkeydown({ key: 'Delete', preventDefault() {} }); assert.equal(clean.things.length, 0); assert.doesNotMatch(els.plan_note.textContent, /겹쳐요/);
});
test('화살표 키로 민 가구는 벽에서 멈춘다. 벽에 붙인 것은 벽을 따라 옮길 수 있고, 벽에 닿은 뒤에는 더 고치지 않는다', async () => {
  const near = (got, x, z) => assert.ok(Math.abs(got.x - x) < 1e-9 && Math.abs(got.z - z) < 1e-9, JSON.stringify(got) + ` 는 (${x}, ${z}) 가 아니다`), desk = tidyThing({ kind: 'desk', x: 0, z: 0 });      // 책상은 가로 1.2, 세로 0.6. 방은 가로 4, 세로 3
  near(nudge(desk, [0.05, 0], size), 0.05, 0); near(nudge(desk, [0, -0.05], size), 0, -0.05); near(nudge({ ...desk, x: 1.38 }, [0.05, 0], size), 1.4, 0); near(nudge({ ...desk, x: -1.4 }, [-0.05, 0], size), -1.4, 0); near(nudge({ ...desk, z: 1.19 }, [0, 0.05], size), 0, 1.2);
  near(nudge({ ...desk, turn: Math.PI / 2, x: 1.69 }, [0.05, 0], size), 1.7, 0);      // 돌린 가구는 돌린 크기로 잰다
  near(nudge({ ...desk, x: 2.6 }, [0.05, 0], size), 1.4, 0);      // 벽 밖에 있던 것은 밀면 벽 안으로 들어온다
  near(nudge(tidyThing({ kind: 'window', x: 0, z: -1.5 }), [0.05, 0], size), 0.05, -1.5);      // 뒷벽에 붙인 창문은 반쯤 벽에 걸쳐 있다. 옆으로 밀 때 앞으로 끌려 나오지 않는다
  near(nudge(tidyThing({ kind: 'rug', x: 0.3, z: 0, w: 5 }), [0.05, 0], size), 0, 0);      // 방보다 큰 것은 가운데에
  const { els, clean, plan } = await decorate(), press = (key) => els.plan_map.onkeydown({ key, preventDefault() {} }), box = () => footprint(clean.things[0]); plan.open(); els.plan_add.onclick();
  for (let i = 0; i < 100; i++) press('ArrowLeft'); assert.ok(Math.abs(box().x0 + 2) < 1e-9, '왼쪽 벽에서 멈추지 않았다: ' + JSON.stringify(box())); const kept = clean.things[0]; press('ArrowLeft'); assert.equal(clean.things[0], kept, '벽에 닿았는데 또 고쳤다');
  for (let i = 0; i < 100; i++) press('ArrowUp'); assert.ok(Math.abs(box().z0 + 1.5) < 1e-9, '뒷벽에서 멈추지 않았다: ' + JSON.stringify(box()));
  for (let i = 0; i < 200; i++) press(i % 2 ? 'ArrowRight' : 'ArrowDown'); assert.ok(Math.abs(box().x1 - 2) < 1e-9 && Math.abs(box().z1 - 1.5) < 1e-9, '오른쪽 앞 구석에서 멈추지 않았다: ' + JSON.stringify(box()));
  press('ArrowLeft'); assert.ok(Math.abs(box().x1 - 1.95) < 1e-9, '벽에서 다시 떼지 못한다');
});
test('꾸미기 화면에서 Esc 를 누르면 "다 했어요"와 같고, 종류를 고르거나 높이를 쓰는 칸 안에서는 가로채지 않는다', async () => {
  const { server, plan, heard } = await decorate(); let stopped = 0; const key = (k, target = {}) => heard.keys({ key: k, target, preventDefault() { stopped++; } });
  key('Escape'); assert.equal(stopped, 0);      // 닫혀 있을 때는 Esc 를 건드리지 않는다 (서랍을 닫는 데 쓰인다)
  plan.open(); key('Escape', { tagName: 'SELECT' }); key('Escape', { tagName: 'INPUT', type: 'number' }); key('Enter'); await tick(); assert.equal(plan.open_, true); assert.equal(stopped, 0);
  key('Escape', { tagName: 'CANVAS' }); await tick(); assert.equal(stopped, 1); assert.equal(plan.open_, false); assert.deepEqual(heard.done, [{ where: 'browser', count: 0, touched: false }]); assert.equal(server.calls.length, 0);      // 고친 것이 없으면 서버에 보내지 않는다
});
test('서버가 오래 답하지 않아도 정해 둔 시간 뒤에는 나가고, 늦는다고 알려 준다. 0.3초가 넘으면 단추에 저장하는 중이라고 적는다', async () => {
  const { els, server, plan, heard } = await decorate({ wait: 400 }); plan.open(); els.plan_add.onclick(); const leaving = plan.done();
  await new Promise((r) => setTimeout(r, 340)); assert.equal(els.plan_done.textContent, '저장하는 중…'); assert.equal(plan.open_, true);
  await leaving; assert.equal(plan.open_, false); assert.deepEqual(heard.done, [{ where: 'late', count: 1, touched: true }]); assert.equal(els.plan_done.textContent, '다 했어요'); assert.equal(server.waiting.length, 1);      // 저장은 뒤에서 이어진다
});
test('공간을 바꾸는 동안에는 옛 방의 그림에 가구를 놓지 못하고, 새 방을 읽으면 다시 놓을 수 있다', async () => {
  const { els, clean, plan } = await decorate(); plan.open(); els.plan_add.onclick(); assert.equal(clean.things.length, 1);
  plan.hold(); assert.equal(els.planPanel.attrs['aria-busy'], 'true'); assert.equal(plan.chosen, null); els.plan_add.onclick(); els.plan_map.onpointerdown({ pointerId: 1, clientX: 150, clientY: 120 }); els.plan_map.onkeydown({ key: 'Delete', preventDefault() {} }); els.plan_del.onclick(); assert.equal(clean.things.length, 1);
  plan.renew(); assert.equal(els.planPanel.attrs['aria-busy'], undefined); els.plan_add.onclick(); assert.equal(clean.things.length, 2);
  plan.hold(); plan.close(); assert.equal(els.planPanel.attrs['aria-busy'], undefined);      // 바꾸지 못해서 닫을 때도 바쁜 표시를 남기지 않는다
});
