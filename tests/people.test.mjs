// 두 사람 보기: 번호가 사람을 따라가는지, 얼굴과 몸을 제 사람에게서 읽는지. 웹캠도 모델도 없이 흉내 낸 사람들로 돈다
import test from 'node:test'; import assert from 'node:assert/strict';
import { canvas, makeFace, makeHand, makePose, makeScout, video, world } from './fake-crowd.mjs';
import { createCrowd, createEye, createSheet, takeOut } from '../src/people/crowd.js'; import { createBadges, swappedBy, unlike } from '../src/people/badges.js'; import { faceBox, gap, headOfBody, headOfFace, outOf, shareView } from '../src/people/heads.js';

const near = (a, b, e, why = '') => assert.ok(Math.abs(a - b) <= e, `${why} ${a} ≠ ${b}`), step = (t, a, b, from, to) => from + (to - from) * Math.max(0, Math.min(1, (t - a) / (b - a)));
const RED = { hair: [40, 30, 25], shirt: [190, 60, 50] }, BLUE = { hair: [90, 60, 40], shirt: [50, 80, 170] }, GREEN = { hair: [20, 20, 20], shirt: [60, 140, 70] };
const one = (who, x, more = {}) => ({ who, x, y: 200, size: 88, ...RED, ...more });

/** plan(초) → 그때 웹캠 앞의 사람들. 읽을 때마다 번호가 누구에게 붙어 있는지 적는다 */
function play(plan, { seconds, tick = 85, options = {}, seed = null } = {}) {
  const sheet = createSheet(video, canvas), { zoom } = sheet; let view = null; sheet.zoom = (box, v) => zoom(box, view = v);
  const crowd = createCrowd({ video, sheet, eye: createEye(video, canvas), clock: () => 0 }), log = [], reads = []; for (const tool of crowd.tools) Object.assign(tool, { face: makeFace(), pose: makePose() }); crowd.scout = makeScout();
  world.calls = []; world.list = plan(0); crowd.start(seed, 1000);
  for (let ms = 0; ms < seconds * 1000; ms += tick) {
    world.list = plan(ms / 1000); const got = crowd.look(1000 + ms, options), who = {};
    for (const p of crowd.people) if (p.id) { const s = world.list.map((q) => [Math.hypot(q.x - p.x, q.y - p.y) / q.size, q.who]).sort((a, b) => a[0] - b[0])[0]; who[p.id] = s && s[0] < 0.6 ? s[1] : '?'; }
    log.push(who); if (got.person) reads.push({ ...got, id: got.person.id, t: ms / 1000, x: got.person.x, view });
  }
  return { crowd, log, reads, last: log.at(-1), calls: world.calls };
}
const sitting = () => [one('민', 420), one('준', 200, BLUE)];

test('나란히 앉은 둘에게 1번과 2번을 달고, 얼굴과 몸을 제 사람에게서만 읽는다', () => {
  const { last, reads, calls, crowd } = play(sitting, { seconds: 5 }); assert.deepEqual(last, { 1: '민', 2: '준' }, '비슷한 크기면 미리보기(거울)에서 왼쪽 사람이 1번');
  for (const r of reads.slice(4)) { const x = r.person.id === 1 ? 420 : 200; near(headOfFace(r.face.landmarks, 640, 480).x, x, 1, '얼굴'); if (r.pose) near(headOfBody(r.pose.landmarks, 640, 480).x, x, 1, '몸이 옆 사람과 섞였다'); }
  const ids = reads.slice(4).map((r) => r.id); ids.forEach((id, i) => { if (i) assert.notEqual(id, ids[i - 1], '번갈아 읽는다'); }); assert.equal(crowd.info.parted, 0);
  assert.ok(calls.filter(([k, size]) => k === '얼굴' && size === '384x384').length > 40, '얼굴은 잘라서 크게'); assert.ok(calls.every(([k, size]) => k === '찾기' || size !== '전체'), '전체 화면은 찾을 때만');
  assert.ok(crowd.people.every((p) => p.rate.face > 4 && p.rate.body > 2), JSON.stringify(crowd.people.map((p) => p.rate)));
});
test('가까이 있는 사람이 1번이다. 읽던 사람이 있으면 그 사람이 1번이다', () => {
  const big = () => [one('민', 200, { size: 120 }), one('준', 470, { ...BLUE, size: 80 })]; assert.equal(play(big, { seconds: 2 }).last[1], '민'); assert.equal(play(big, { seconds: 2, seed: { x: 470, y: 200, size: 80 } }).last[1], '준');
});
const PASS = (a, b) => (t) => [one('민', step(t, 2, 3.4, 430, 190), a), one('준', step(t, 2, 3.4, 190, 430), b)];
test('자리를 바꿔도 번호가 사람을 따라간다: 앞으로 지나가도, 뒤로 지나가도, 드문드문 읽어도', () => {
  for (const tick of [60, 85, 170, 320]) for (const flip of [false, true]) { const plan = PASS(RED, BLUE), { last } = play((t) => (flip ? plan(t).reverse() : plan(t)), { seconds: 8, tick }); assert.deepEqual(last, { 1: '민', 2: '준' }, `${tick}ms ${flip}`); }
});
test('가까이 갔다가 제자리로 돌아와도 번호가 바뀌지 않는다', () => {
  for (const same of [false, true]) { const plan = (t) => [one('민', t < 4 ? step(t, 1.5, 2.5, 430, 330) : step(t, 4, 5, 330, 430)), one('준', t < 4 ? step(t, 1.5, 2.5, 190, 300) : step(t, 4, 5, 300, 190), same ? RED : BLUE)]; assert.deepEqual(play(plan, { seconds: 7 }).last, { 1: '민', 2: '준' }, `같은 옷 ${same}`); }
});
test('옷과 머리 색이 똑같아도, 빠르게 지나치면 지나친 것으로 안다', () => { assert.deepEqual(play(PASS(RED, RED), { seconds: 6 }).last, { 1: '민', 2: '준' }); });
test('나갔다 오면 쓰던 번호를 받고, 둘 다 나갔다가 자리를 바꿔 앉아도 옷 색으로 알아본다', () => {
  const gone = play((t) => [one('민', t > 2 && t < 6 ? -200 : 430), one('준', 190, BLUE)], { seconds: 9 }); assert.deepEqual(gone.log[Math.round(5.5 / 0.085)], { 2: '준' }, '1번이 없어도 2번은 2번이다'); assert.deepEqual(gone.last, { 1: '민', 2: '준' });
  const both = play((t) => (t < 2 ? sitting() : t < 6 ? [] : [one('민', 200), one('준', 420, BLUE)]), { seconds: 9 }); assert.deepEqual(both.log[Math.round(5 / 0.085)], {}); assert.deepEqual(both.last, { 1: '민', 2: '준' });
  assert.deepEqual(play((t) => (t < 2 ? sitting() : t < 6 ? [] : sitting()), { seconds: 9 }).last, { 1: '민', 2: '준' });
  for (const out of [2, 2.2, 2.4, 2.6, 2.8]) assert.deepEqual(play((t) => (t < out ? [one('서', 300, GREEN)] : t < 6 ? [] : sitting()), { seconds: 9 }).last, { 1: '민', 2: '준' }, `빈 화면에 둘이 함께 들어오면 늘 같은 차례다 ${out}`);
});
test('화면이 멈춘 사이에 자리가 바뀌어도, 한 명이 나가고 다른 한 명이 그 자리에 앉아도 번호를 바로잡는다', () => {
  assert.deepEqual(play((t) => (t < 3 ? sitting() : [one('민', 200), one('준', 420, BLUE)]), { seconds: 8 }).last, { 1: '민', 2: '준' });
  const moved = (back) => (t) => (t < 3 ? sitting() : [one('준', 420, BLUE), ...(t > back ? [one('민', 200)] : [])]); assert.deepEqual(play(moved(99), { seconds: 9 }).last, { 2: '준' }, '민이 나가고 준이 민의 자리에 앉았다'); assert.deepEqual(play(moved(8), { seconds: 11 }).last, { 1: '민', 2: '준' }); assert.deepEqual(play(moved(4.7), { seconds: 8 }).last, { 1: '민', 2: '준' }, '바로잡기 전에 돌아와도');
});
test('빨리 움직여서 놓쳐도 같은 번호를 쓰고, 그사이 다른 사람이 왔으면 새 번호를 준다', () => {
  const only = (log) => log.every((w) => !w[2] && (!w[1] || w[1] === '민' || w[1] === '?')); for (const tick of [85, 320]) { const jump = play((t) => [one('민', t < 3 ? 90 : 560)], { seconds: 8, tick }); assert.deepEqual(jump.last, { 1: '민' }, `${tick}ms`); assert.ok(only(jump.log), '혼자인데 2번이 생겼다'); }
  const late = play(() => [one('민', 540)], { seconds: 4, seed: { x: 90, y: 200, size: 88 } }); assert.deepEqual(late.last, { 1: '민' }, '켜는 동안 자리를 옮겼다'); assert.ok(only(late.log));
  assert.deepEqual(play((t) => [t < 3 ? one('민', 90) : one('준', 560, BLUE)], { seconds: 6 }).last, { 2: '준' }, '민이 나가면서 준이 들어왔다');
});
test('한 번 읽는 데 1초 가까이 걸려도, 앉아 있는 사람의 번호를 거두지 않는다', () => {
  const { log, last } = play(sitting, { seconds: 40, tick: 900 }); assert.deepEqual(last, { 1: '민', 2: '준' }); assert.ok(log.slice(6).every((w) => w[1] === '민' && w[2] === '준'), JSON.stringify(log)); assert.deepEqual(play((t) => (t < 15 ? sitting() : [sitting()[0]]), { seconds: 40, tick: 900 }).last, { 1: '민' }, '나간 사람은 거둔다');
});
test('볼을 맞대고 있어도 서로의 얼굴과 몸을 가져가지 않는다. 한 명이 고개를 돌려도 번호는 제자리다', () => {
  for (const melt of [false, true]) for (const away of ['민', '준']) { world.melt = melt; const turned = (who, t) => who !== away || t < 3.5 || t > 4.3, { log, reads, last } = play((t) => [one('민', step(t, 1.5, 2.5, 430, 355), { face: turned('민', t) }), one('준', step(t, 1.5, 2.5, 190, 285), { ...BLUE, face: turned('준', t) })], { seconds: 6.5 });
    world.melt = false; assert.deepEqual(last, { 1: '민', 2: '준' }, `${melt} ${away}`); for (const w of log.slice(5)) { assert.ok(!w[1] || w[1] === '민', `1번이 ${w[1]} (${melt} ${away})`); assert.ok(!w[2] || w[2] === '준', `2번이 ${w[2]} (${melt} ${away})`); }
    for (const r of reads.filter((o) => o.t > 2.8)) { const x = r.id === 1 ? 355 : 285; near(r.x, x, 20, `${r.t.toFixed(1)}초 ${r.id}번`); if (r.face) near(headOfFace(r.face.landmarks, 640, 480).x, x, 20, '얼굴'); } }
});
test('한 명이 뒤로 반쯤 가려지면, 앞사람은 가리지 않고 다 본다', () => {
  for (const [front, back] of [['준', '민'], ['민', '준']]) { const look = { 민: RED, 준: BLUE }, from = { 민: 430, 준: 190 }, id = front === '민' ? 1 : 2, { reads } = play((t) => [one(front, step(t, 1.5, 2.5, from[front], 310), look[front]), one(back, step(t, 1.5, 2.5, from[back], front === '준' ? 365 : 255), look[back])], { seconds: 5 }), ahead = reads.filter((r) => r.t > 3.2 && r.id === id);
    assert.ok(ahead.length > 5 && ahead.every((r) => r.face && r.view.from === 0 && r.view.to === 640 && !r.view.hide), `${front} 이 앞`); assert.ok(reads.every((r) => r.t < 3.2 || r.id === id || !r.face), '가려진 사람의 얼굴로 앞사람을 읽지 않는다'); }
});
test('누가 바로 옆에 서서 몸이 섞여 읽히면, 그 몸은 쓰지 않는다', () => {
  const { reads, crowd } = play((t) => [one('민', 430), one('준', 150, BLUE), ...(t > 2 ? [one('서', 570, { ...GREEN, face: false })] : [])], { seconds: 5 }), after = reads.filter((r) => r.id === 1 && r.t > 2.2); assert.ok(after.length > 10 && after.every((r) => !r.pose && r.face)); assert.ok(crowd.info.parted > 3);
});
test('몸만 보이는 것은 두 번 보여야, 얼굴이 보이면 한 번에 번호를 준다. 세 번 못 읽으면 없던 것으로 한다', () => {
  const b = createBadges(), head = { x: 300, y: 200, size: 80 }, p = () => b.people[0]; b.find([head], 0); b.move(p(), head, 100, false); assert.equal(p().id, 0); b.move(p(), head, 200, false); assert.equal(p().id, 1);
  b.clear(); b.find([head], 0); b.move(p(), head, 100, true); assert.equal(p().id, 1); b.clear(); b.find([head], 0); for (let i = 0; i < 3; i++) { assert.equal(b.people.length, 1); b.lose(p()); b.sweep(300 + i); } assert.equal(b.people.length, 0);
});
test('혼자 있을 때 헛번호를 달지 않고, 셋째 사람이 옆에 와도 번호가 옮겨 가지 않는다', () => {
  assert.ok(play((t) => [one('민', 320 + 60 * Math.sin(t))], { seconds: 6 }).log.slice(3).every((w) => w[1] === '민' && !w[2]));
  const { last, crowd, reads } = play((t) => [one('민', 150), one('준', 330, BLUE), one('서', step(t, 2, 3, 700, 510), GREEN)], { seconds: 7 }); assert.deepEqual(Object.values(last).sort(), ['민', '준']); assert.equal(crowd.badges.extras.length, 1);
  for (const r of reads.filter((o) => o.t > 4.2 && o.pose !== undefined)) near(headOfBody(r.pose.landmarks, 640, 480).x, r.x, 1, '셋째 사람과 몸이 섞였다');
});
test('얼굴이 작거나 옆을 봐서 얼굴로 못 찾는 사람은 몸으로 찾는다. 몸도 안 읽으면 찾지 않는다', () => {
  const far = () => [one('민', 430), one('준', 190, { ...BLUE, size: 40, face: false })]; assert.deepEqual(play(far, { seconds: 4 }).last, { 1: '민', 2: '준' }); assert.deepEqual(play(far, { seconds: 4, options: { arms: false } }).last, { 1: '민' });
  const small = play(() => [one('민', 430, { size: 45 }), one('준', 190, { ...BLUE, size: 44 })], { seconds: 4 }); assert.equal(Object.keys(small.last).length, 2); assert.ok(small.reads.slice(-6).every((r) => r.face), '몸으로 찾은 뒤에는 잘라서 얼굴도 읽는다');
});
test('한 명이 뒤에 숨어 있다가 나가면 남은 사람의 번호가 맞다', () => {
  for (const [front, back, stay] of [['민', '준', 1], ['준', '민', 2]]) { const look = { 민: RED, 준: BLUE }, from = { 민: 430, 준: 190 }; const { last, log } = play((t) => [one(front, step(t, 1.5, 2.5, from[front], 310), look[front]), ...(t < 4 ? [one(back, step(t, 1.5, 2.5, from[back], 310), look[back])] : [])], { seconds: 9 }); assert.deepEqual(last, { [stay]: front }, `${front} 이 앞`);
    for (const w of log.slice(Math.round(4 / 0.085))) if (Object.keys(w).length === 1) assert.deepEqual(w, { [stay]: front }, '잠깐이라도 나간 사람의 번호를 달지 않는다'); }
});
test('손가락은 1번만 읽고, 사람을 찾는 일은 가끔만 한다', () => {
  const hand = makeHand(), { reads, calls } = play(sitting, { seconds: 6, options: { hand, pace: 2 } }); assert.ok(reads.some((r) => r.hands)); assert.ok(reads.every((r) => !r.hands || r.id === 1)); const finds = calls.filter(([k]) => k === '찾기').length; assert.ok(finds >= 5 && finds <= 8, `6초에 ${finds}번`);
});
test('단추로 1번과 2번을 맞바꾼다', () => { const { crowd } = play(sitting, { seconds: 2 }), x = (id) => crowd.people.find((p) => p.id === id).x; near(x(1), 420, 1); crowd.badges.swap(); near(x(1), 200, 1); assert.equal(crowd.first.fresh, true); });

/* ---------- 셈 ---------- */
test('얼굴 네모에서 읽은 점은 화면 전체의 자리로 돌아오고, 네모는 조금 움직일 때는 그대로다', () => {
  const box = faceBox({ x: 300, y: 200, size: 80 }), [p] = outOf(box, [{ x: 0.5, y: 0.53, z: 0.1 }], 640, 480); near(p.x * 640, 300, 1e-6); near(p.y * 480, 200, 1e-6); near(p.z * 640, 0.1 * box.side, 1e-6);
  assert.equal(faceBox({ x: 310, y: 205, size: 84 }, box), box); assert.notEqual(faceBox({ x: 350, y: 200, size: 80 }, box), box); assert.notEqual(faceBox({ x: 300, y: 200, size: 120 }, box), box);
});
test('나란하면 사이에서 자르고, 겹치면 뒷사람만 가리고, 셋째 사람 쪽도 자른다', () => {
  const a = { x: 200, y: 200, size: 80 }, b = { x: 440, y: 200, size: 80 }, big = { x: 440, y: 200, size: 160 }, on = { x: 215, y: 200, size: 80 }, up = { x: 205, y: 100, size: 80 }; assert.deepEqual(shareView(a, null, 640, 480), { from: 0, to: 640, hide: null });
  assert.deepEqual(shareView(a, b, 640, 480), { from: 0, to: 320, hide: null }); assert.deepEqual(shareView(b, a, 640, 480), { from: 320, to: 640, hide: null }); near(shareView(a, big, 640, 480).to, 280, 1e-9, '큰 사람 쪽을 넓게');
  assert.deepEqual(shareView(a, on, 640, 480), { from: 0, to: 640, hide: null }); assert.ok(shareView(a, on, 640, 480, true).hide); assert.ok(shareView(a, up, 640, 480).hide && shareView(a, up, 640, 480).to === 640, '머리 위로 나온 사람은 머리만'); assert.equal(shareView(b, a, 640, 480, false, [{ x: 600, y: 200, size: 80 }]).to, 520);
});
test('고개를 돌려도 얼굴 크기가 크게 줄지 않고, 코가 안 보이는 몸은 머리로 치지 않는다', () => {
  const l = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 })); Object.assign(l, { 234: { x: 0.47, y: 0.5 }, 454: { x: 0.5, y: 0.5 }, 10: { x: 0.5, y: 0.39 }, 152: { x: 0.5, y: 0.6 } }); assert.ok(headOfFace(l, 640, 480).size > 70);
  const body = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 })); body[0].visibility = 0.1; assert.equal(headOfBody(body, 640, 480), null); near(gap({ x: 0, y: 0, size: 50 }, { x: 150, y: 0, size: 100 }), 2, 1e-9);
});
test('색으로 정하기: 분명할 때만 답하고, 견줄 것이 없으면 모른다고 한다', () => {
  const a = [[40, 30, 25], [190, 60, 50]], b = [[90, 60, 40], [50, 80, 170]]; assert.equal(unlike(a, a), 0); assert.equal(unlike(a, null), null); assert.equal(unlike([null, a[1]], [b[0], null]), null); assert.equal(swappedBy(a, b, a, b), false); assert.equal(swappedBy(a, b, b, a), true); assert.equal(swappedBy(a, a, a, a), null); assert.equal(swappedBy(a, b, null, a), null);
  const dim = (c) => c.map((p) => p.map((v) => v * 0.8)); assert.equal(swappedBy(a, b, dim(a), dim(b)), false, '조금 어두워져도');
});
test('모델 묶음에서 얼굴 찾기 모델만 꺼낸다', () => {
  const file = (name, body) => { const n = new TextEncoder().encode(name), b = new Uint8Array(30 + n.length + body.length), v = new DataView(b.buffer); v.setUint32(0, 0x04034b50, true); v.setUint32(18, body.length, true); v.setUint32(22, body.length, true); v.setUint16(26, n.length, true); b.set(n, 30); b.set(body, 30 + n.length); return b; };
  const pack = Uint8Array.from([0, 0, ...file('face_detector.tflite', [7, 8, 9]), 0, ...file('face_blendshapes.tflite', [1, 2])]); assert.deepEqual([...takeOut(pack, 'face_detector.tflite')], [7, 8, 9]); assert.deepEqual([...takeOut(pack, 'face_blendshapes.tflite')], [1, 2]); assert.throws(() => takeOut(pack, '없는 것'), /없음/);
});
