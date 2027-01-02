// 찍는 화면의 안내: 어느 쪽이 덜 찍혔는지 바로 세는지, 화살표만 따라가면 끝나는지, 거리가 안 잡히는 창문 앞에서 끝없이 재촉하지 않는지 본다
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { Matrix4, Euler } from 'three';
import { createRound, guide, heading, NEED, SIDES, TRIES, turnTo } from '../src/phone/round.js';
const M = (yaw, pitch = 0) => new Matrix4().makeRotationFromEuler(new Euler(pitch, -yaw * Math.PI / 180, 0, 'YXZ')).elements;

test('카메라가 보는 쪽: 앞이 0도, 오른쪽이 90도이고, 바로 아래를 보면 모른다고 한다', () => {
  for (const yaw of [0, 90, 180, 275]) for (const pitch of [0, -0.8, 0.5]) assert.ok(Math.abs(turnTo(heading(M(yaw, pitch)), yaw)) < 1e-4, `${yaw} ${pitch}`); assert.equal(heading(M(40, -Math.PI / 2)), null);
  assert.equal(turnTo(350, 10), 20); assert.equal(turnTo(10, 350), -20); assert.equal(turnTo(0, 90), 90);
});
test('덜 찍힌 쪽 가운데 가까운 쪽을 가리키고, 돌던 쪽으로 계속 돌게 한다', () => {
  const r = createRound(), fill = (...sides) => { for (const i of sides) r.add(i * 30, NEED); }; assert.equal(r.way(0), 0); assert.equal(r.done(0), 0); fill(0); assert.ok(Math.abs(r.done(0) - 1 / (SIDES + 1)) < 1e-9);
  fill(1, 2); assert.equal(r.way(0), -1, '왼쪽은 30도, 오른쪽은 90도 남았다'); fill(11); assert.equal(r.way(330), -1); fill(10, 9, 8); assert.equal(r.way(330), -1, '오른쪽과 똑같이 멀면 돌던 쪽으로 계속 돈다');
  assert.equal(r.way(null), 0, '방향을 모르면 화살표를 보이지 않는다'); r.add(null, 1); fill(3, 4, 5, 6, 7); assert.equal(r.way(100), null); assert.equal(r.done(1), 1); assert.ok(r.done(0) < 1, '바닥이 모자라면 아직이다');
});
test('어디에서 시작하든 화살표만 따라가면 한 바퀴가 끝난다. 거리가 안 잡히는 창문은 몇 번 비춰 보고 넘어간다', () => {
  for (const start of [0, 14.9, 15, 77, 254, 359]) for (const glass of [[], [2, 3, 4]]) {
    const r = createRound(); let yaw = start, n = 0, back = 0, was = 0; for (; n < 1000 && r.way(yaw) !== null; n++) { const way = r.way(yaw); if (way) { yaw = (yaw + way * 4 + 360) % 360; if (was && way !== was) back++; was = way; } const side = Math.round(yaw / 30) % SIDES; r.add(yaw, glass.includes(side) ? 0.02 : 0.6); }
    assert.ok(n < SIDES * 12 + glass.length * TRIES, `${start}도에서 ${n}번`); assert.ok(back <= 1, `${start}도에서 ${back}번 되돌았다`); assert.equal(r.done(1), 1);
  }
  const dark = createRound(); for (let i = 0; i < SIDES; i++) for (let k = 0; k < TRIES; k++) dark.add(i * 30, 0); assert.equal(dark.done(1), 0, '아무것도 안 잡혔으면 다 찍었다고 하지 않는다');
});
test('문제가 있으면 그 글만, 아니면 화살표를 보여 주고, 잘 찍히고 있으면 글을 숨긴다', () => {
  assert.deepEqual(guide({ state: 'good', done: 0.5, way: 0 }), { tip: '', way: 0, percent: 50 }); assert.equal(guide({ state: 'good', done: 0.5, way: 1 }).way, 1); assert.match(guide({ state: 'floor', done: 0.5, way: -1 }).tip, /왼쪽/);
  for (const state of ['lost', 'wait', 'fast', 'flat', 'full']) { const g = guide({ state, done: 0.5, way: state === 'flat' ? 0 : 1 }); assert.ok(g.tip); assert.equal(g.way, 0); }
  assert.equal(guide({ state: 'flat', done: 0.5, way: 1 }).way, 1, '창문을 다 비춰 봤으면 다음 쪽을 알려 준다'); assert.match(guide({ state: 'good', done: 0.95, way: null }).tip, /바닥/); assert.equal(guide({ state: 'good', done: 0.999, way: 0 }).percent, 99); assert.equal(guide({ state: 'good', done: 1, way: null }).percent, 100); assert.match(guide({ state: 'good', done: 0, way: 0 }).tip, /한 바퀴/);
});
test('찍는 화면에는 누를 것이 둥근 단추 하나뿐이고, 찍기 전 화면에서는 찍기 단추가 맨 먼저 나온다', () => {
  const html = fs.readFileSync(path.join(import.meta.dirname, '../src/phone/index.html'), 'utf8'), live = html.slice(html.indexOf('<div id="live"')), ready = html.slice(html.indexOf('<section id="ready">'), html.indexOf('<section id="check"'));
  assert.deepEqual([...live.matchAll(/<(?:button|input|select|a)\b[^>]*id="(\w+)"/g)].map((m) => m[1]), ['stop']); for (const id of ['tip', 'num', 'left', 'right']) assert.match(live, new RegExp(`id="${id}"`)); assert.doesNotMatch(live, /<svg[^>]*id=/, 'svg 에는 hidden 이 듣지 않는다');
  assert.deepEqual([...ready.matchAll(/<(?:button|input|select)\b[^>]*id="(\w+)"/g)].map((m) => m[1]), ['start', 'place', 'newplace', 'film', 'pick']);
});
