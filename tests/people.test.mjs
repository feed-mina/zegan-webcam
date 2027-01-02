// 두 사람 보기: 번호가 사람을 따라가는지, 얼굴과 몸을 제 사람에게서 읽는지. 웹캠도 모델도 없이 흉내 낸 사람들로 돈다
import test from 'node:test'; import assert from 'node:assert/strict';
import { canvas, makeFace, makeHand, makePose, makeScout, video, world } from './fake-crowd.mjs';
import { createCrowd, createEye, createSheet, takeOut } from '../src/people/crowd.js'; import { createBadges, shared, swappedBy, unlike } from '../src/people/badges.js'; import { faceBox, gap, headOfBody, headOfFace, outOf, shareView } from '../src/people/heads.js';

const near = (a, b, e, why = '') => assert.ok(Math.abs(a - b) <= e, `${why} ${a} ≠ ${b}`), step = (t, a, b, from, to) => from + (to - from) * Math.max(0, Math.min(1, (t - a) / (b - a)));
const RED = { hair: [40, 30, 25], shirt: [190, 60, 50] }, BLUE = { hair: [90, 60, 40], shirt: [50, 80, 170] }, GREEN = { hair: [20, 20, 20], shirt: [60, 140, 70] };
const one = (who, x, more = {}) => ({ who, x, y: 200, size: 88, ...RED, ...more });

/** plan(초) → 그때 웹캠 앞의 사람들. 읽을 때마다 번호가 누구에게 붙어 있는지 적는다 */
async function play(plan, { seconds, tick = 85, options = {}, seed = null } = {}) {
  const sheet = createSheet(video, canvas), { zoom } = sheet; let view = null; sheet.zoom = (box, v) => zoom(box, view = v);
  const crowd = createCrowd({ video, sheet, eye: createEye(video, canvas), clock: () => 0 }), log = [], reads = []; for (const tool of crowd.tools) Object.assign(tool, { face: makeFace(), pose: makePose() }); crowd.scout = makeScout();
  world.calls = []; world.list = plan(0); crowd.start(seed, 1000);
  for (let ms = 0; ms < seconds * 1000; ms += tick) {
    world.list = plan(ms / 1000); const got = await crowd.look(1000 + ms, options), who = {};
    for (const p of crowd.people) if (p.id) { const s = world.list.map((q) => [Math.hypot(q.x - p.x, q.y - p.y) / q.size, q.who]).sort((a, b) => a[0] - b[0])[0]; who[p.id] = s && s[0] < 0.6 ? s[1] : '?'; }
    log.push(who); if (got.person) reads.push({ ...got, id: got.person.id, t: ms / 1000, x: got.person.x, view });
  }
  return { crowd, log, reads, last: log.at(-1), calls: world.calls };
}
const sitting = () => [one('민', 420), one('준', 200, BLUE)];

test('나란히 앉은 둘에게 1번과 2번을 달고, 얼굴과 몸을 제 사람에게서만 읽는다', async () => {
  const { last, reads, calls, crowd } = (await play(sitting, { seconds: 5 })); assert.deepEqual(last, { 1: '민', 2: '준' }, '비슷한 크기면 미리보기(거울)에서 왼쪽 사람이 1번');
  for (const r of reads.slice(4)) { const x = r.person.id === 1 ? 420 : 200; near(headOfFace(r.face.landmarks, 640, 480).x, x, 1, '얼굴'); if (r.pose) near(headOfBody(r.pose.landmarks, 640, 480).x, x, 1, '몸이 옆 사람과 섞였다'); }
  const ids = reads.slice(4).map((r) => r.id); ids.forEach((id, i) => { if (i) assert.notEqual(id, ids[i - 1], '번갈아 읽는다'); }); assert.equal(crowd.info.parted, 0);
  assert.ok(calls.filter(([k, size]) => k === '얼굴' && size === '384x384').length > 40, '얼굴은 잘라서 크게'); assert.ok(calls.every(([k, size]) => k === '찾기' || size !== '전체'), '전체 화면은 찾을 때만');
  assert.ok(crowd.people.every((p) => p.rate.face > 4 && p.rate.body > 2), JSON.stringify(crowd.people.map((p) => p.rate)));
});
test('가까이 있는 사람이 1번이다. 읽던 사람이 있으면 그 사람이 1번이다', async () => {
  const big = () => [one('민', 200, { size: 120 }), one('준', 470, { ...BLUE, size: 80 })]; assert.equal((await play(big, { seconds: 2 })).last[1], '민'); assert.equal((await play(big, { seconds: 2, seed: { x: 470, y: 200, size: 80 } })).last[1], '준');
});
const PASS = (a, b) => (t) => [one('민', step(t, 2, 3.4, 430, 190), a), one('준', step(t, 2, 3.4, 190, 430), b)];
test('자리를 바꿔도 번호가 사람을 따라간다: 앞으로 지나가도, 뒤로 지나가도, 드문드문 읽어도', async () => {
  for (const tick of [60, 85, 170, 320]) for (const flip of [false, true]) { const plan = PASS(RED, BLUE), { last } = (await play((t) => (flip ? plan(t).reverse() : plan(t)), { seconds: 8, tick })); assert.deepEqual(last, { 1: '민', 2: '준' }, `${tick}ms ${flip}`); }
});
test('가까이 갔다가 제자리로 돌아와도 번호가 바뀌지 않는다', async () => {
  for (const same of [false, true]) { const plan = (t) => [one('민', t < 4 ? step(t, 1.5, 2.5, 430, 330) : step(t, 4, 5, 330, 430)), one('준', t < 4 ? step(t, 1.5, 2.5, 190, 300) : step(t, 4, 5, 300, 190), same ? RED : BLUE)]; assert.deepEqual((await play(plan, { seconds: 7 })).last, { 1: '민', 2: '준' }, `같은 옷 ${same}`); }
});
test('옷과 머리 색이 똑같아도, 빠르게 지나치면 지나친 것으로 안다', async () => { assert.deepEqual((await play(PASS(RED, RED), { seconds: 6 })).last, { 1: '민', 2: '준' }); });
test('나갔다 오면 쓰던 번호를 받고, 둘 다 나갔다가 자리를 바꿔 앉아도 옷 색으로 알아본다', async () => {
  const gone = (await play((t) => [one('민', t > 2 && t < 6 ? -200 : 430), one('준', 190, BLUE)], { seconds: 9 })); assert.deepEqual(gone.log[Math.round(5.5 / 0.085)], { 2: '준' }, '1번이 없어도 2번은 2번이다'); assert.deepEqual(gone.last, { 1: '민', 2: '준' });
  const both = (await play((t) => (t < 2 ? sitting() : t < 6 ? [] : [one('민', 200), one('준', 420, BLUE)]), { seconds: 9 })); assert.deepEqual(both.log[Math.round(5 / 0.085)], {}); assert.deepEqual(both.last, { 1: '민', 2: '준' });
  assert.deepEqual((await play((t) => (t < 2 ? sitting() : t < 6 ? [] : sitting()), { seconds: 9 })).last, { 1: '민', 2: '준' });
  for (const out of [2, 2.2, 2.4, 2.6, 2.8]) assert.deepEqual((await play((t) => (t < out ? [one('서', 300, GREEN)] : t < 6 ? [] : sitting()), { seconds: 9 })).last, { 1: '민', 2: '준' }, `빈 화면에 둘이 함께 들어오면 늘 같은 차례다 ${out}`);
});
test('화면이 멈춘 사이에 자리가 바뀌어도, 한 명이 나가고 다른 한 명이 그 자리에 앉아도 번호를 바로잡는다', async () => {
  assert.deepEqual((await play((t) => (t < 3 ? sitting() : [one('민', 200), one('준', 420, BLUE)]), { seconds: 8 })).last, { 1: '민', 2: '준' });
  const moved = (back) => (t) => (t < 3 ? sitting() : [one('준', 420, BLUE), ...(t > back ? [one('민', 200)] : [])]); assert.deepEqual((await play(moved(99), { seconds: 9 })).last, { 2: '준' }, '민이 나가고 준이 민의 자리에 앉았다'); assert.deepEqual((await play(moved(8), { seconds: 11 })).last, { 1: '민', 2: '준' }); assert.deepEqual((await play(moved(4.7), { seconds: 8 })).last, { 1: '민', 2: '준' }, '바로잡기 전에 돌아와도');
});
test('빨리 움직여서 놓쳐도 같은 번호를 쓰고, 그사이 다른 사람이 왔으면 새 번호를 준다', async () => {
  const only = (log) => log.every((w) => !w[2] && (!w[1] || w[1] === '민' || w[1] === '?')); for (const tick of [85, 320]) { const jump = (await play((t) => [one('민', t < 3 ? 90 : 560)], { seconds: 8, tick })); assert.deepEqual(jump.last, { 1: '민' }, `${tick}ms`); assert.ok(only(jump.log), '혼자인데 2번이 생겼다'); }
  const late = (await play(() => [one('민', 540)], { seconds: 4, seed: { x: 90, y: 200, size: 88 } })); assert.deepEqual(late.last, { 1: '민' }, '켜는 동안 자리를 옮겼다'); assert.ok(only(late.log));
  assert.deepEqual((await play((t) => [t < 3 ? one('민', 90) : one('준', 560, BLUE)], { seconds: 6 })).last, { 2: '준' }, '민이 나가면서 준이 들어왔다');
});
test('한 번 읽는 데 1초 가까이 걸려도, 앉아 있는 사람의 번호를 거두지 않는다', async () => {
  const { log, last } = (await play(sitting, { seconds: 40, tick: 900 })); assert.deepEqual(last, { 1: '민', 2: '준' }); assert.ok(log.slice(6).every((w) => w[1] === '민' && w[2] === '준'), JSON.stringify(log)); assert.deepEqual((await play((t) => (t < 15 ? sitting() : [sitting()[0]]), { seconds: 40, tick: 900 })).last, { 1: '민' }, '나간 사람은 거둔다');
});
test('볼을 맞대고 있어도 서로의 얼굴과 몸을 가져가지 않는다. 한 명이 고개를 돌려도 번호는 제자리다', async () => {
  for (const melt of [false, true]) for (const away of ['민', '준']) { world.melt = melt; const turned = (who, t) => who !== away || t < 3.5 || t > 4.3, { log, reads, last } = (await play((t) => [one('민', step(t, 1.5, 2.5, 430, 355), { face: turned('민', t) }), one('준', step(t, 1.5, 2.5, 190, 285), { ...BLUE, face: turned('준', t) })], { seconds: 6.5 }));
    world.melt = false; assert.deepEqual(last, { 1: '민', 2: '준' }, `${melt} ${away}`); for (const w of log.slice(5)) { assert.ok(!w[1] || w[1] === '민', `1번이 ${w[1]} (${melt} ${away})`); assert.ok(!w[2] || w[2] === '준', `2번이 ${w[2]} (${melt} ${away})`); }
    for (const r of reads.filter((o) => o.t > 2.8)) { const x = r.id === 1 ? 355 : 285; near(r.x, x, 20, `${r.t.toFixed(1)}초 ${r.id}번`); if (r.face) near(headOfFace(r.face.landmarks, 640, 480).x, x, 20, '얼굴'); } }
});
test('한 명이 뒤로 반쯤 가려지면, 앞사람은 가리지 않고 다 본다', async () => {
  for (const [front, back] of [['준', '민'], ['민', '준']]) { const look = { 민: RED, 준: BLUE }, from = { 민: 430, 준: 190 }, id = front === '민' ? 1 : 2, { reads } = (await play((t) => [one(front, step(t, 1.5, 2.5, from[front], 310), look[front]), one(back, step(t, 1.5, 2.5, from[back], front === '준' ? 365 : 255), look[back])], { seconds: 5 })), ahead = reads.filter((r) => r.t > 3.2 && r.id === id);
    assert.ok(ahead.length > 5 && ahead.every((r) => r.face && r.view.from === 0 && r.view.to === 640 && !r.view.hide), `${front} 이 앞`); assert.ok(reads.every((r) => r.t < 3.2 || r.id === id || !r.face), '가려진 사람의 얼굴로 앞사람을 읽지 않는다'); }
});
test('누가 바로 옆에 서서 몸이 섞여 읽히면, 그 몸은 쓰지 않는다', async () => {
  const { reads, crowd } = (await play((t) => [one('민', 430), one('준', 150, BLUE), ...(t > 2 ? [one('서', 570, { ...GREEN, face: false })] : [])], { seconds: 5 })), after = reads.filter((r) => r.id === 1 && r.t > 2.2); assert.ok(after.length > 10 && after.every((r) => !r.pose && r.face)); assert.ok(crowd.info.parted > 3);
});
test('몸만 보이는 것은 두 번 보여야, 얼굴이 보이면 한 번에 번호를 준다. 세 번 못 읽으면 없던 것으로 한다', () => {
  const b = createBadges(), head = { x: 300, y: 200, size: 80 }, p = () => b.people[0]; b.find([head], 0); b.move(p(), head, 100, false); assert.equal(p().id, 0); b.move(p(), head, 200, false); assert.equal(p().id, 1);
  b.clear(); b.find([head], 0); b.move(p(), head, 100, true); assert.equal(p().id, 1); b.clear(); b.find([head], 0); for (let i = 0; i < 3; i++) { assert.equal(b.people.length, 1); b.lose(p()); b.sweep(300 + i); } assert.equal(b.people.length, 0);
});
test('혼자 있을 때 헛번호를 달지 않고, 셋째 사람이 옆에 와도 번호가 옮겨 가지 않는다', async () => {
  assert.ok((await play((t) => [one('민', 320 + 60 * Math.sin(t))], { seconds: 6 })).log.slice(3).every((w) => w[1] === '민' && !w[2]));
  const { last, crowd, reads } = (await play((t) => [one('민', 150), one('준', 330, BLUE), one('서', step(t, 2, 3, 700, 510), GREEN)], { seconds: 7 })); assert.deepEqual(Object.values(last).sort(), ['민', '준']); assert.equal(crowd.badges.extras.length, 1);
  for (const r of reads.filter((o) => o.t > 4.2 && o.pose !== undefined)) near(headOfBody(r.pose.landmarks, 640, 480).x, r.x, 1, '셋째 사람과 몸이 섞였다');
});
test('얼굴이 작거나 옆을 봐서 얼굴로 못 찾는 사람은 몸으로 찾는다. 몸도 안 읽으면 찾지 않는다', async () => {
  const far = () => [one('민', 430), one('준', 190, { ...BLUE, size: 40, face: false })]; assert.deepEqual((await play(far, { seconds: 4 })).last, { 1: '민', 2: '준' }); assert.deepEqual((await play(far, { seconds: 4, options: { arms: false } })).last, { 1: '민' });
  const small = (await play(() => [one('민', 430, { size: 45 }), one('준', 190, { ...BLUE, size: 44 })], { seconds: 4 })); assert.equal(Object.keys(small.last).length, 2); assert.ok(small.reads.slice(-6).every((r) => r.face), '몸으로 찾은 뒤에는 잘라서 얼굴도 읽는다');
});
test('한 명이 뒤에 숨어 있다가 나가면 남은 사람의 번호가 맞다', async () => {
  for (const [front, back, stay] of [['민', '준', 1], ['준', '민', 2]]) { const look = { 민: RED, 준: BLUE }, from = { 민: 430, 준: 190 }; const { last, log } = (await play((t) => [one(front, step(t, 1.5, 2.5, from[front], 310), look[front]), ...(t < 4 ? [one(back, step(t, 1.5, 2.5, from[back], 310), look[back])] : [])], { seconds: 9 })); assert.deepEqual(last, { [stay]: front }, `${front} 이 앞`);
    for (const w of log.slice(Math.round(4 / 0.085))) if (Object.keys(w).length === 1) assert.deepEqual(w, { [stay]: front }, '잠깐이라도 나간 사람의 번호를 달지 않는다'); }
});
test('손가락은 1번만 읽고, 사람을 찾는 일은 가끔만 한다', async () => {
  const hand = makeHand(), { reads, calls } = (await play(sitting, { seconds: 6, options: { hand, pace: 2 } })); assert.ok(reads.some((r) => r.hands)); assert.ok(reads.every((r) => !r.hands || r.id === 1)); const finds = calls.filter(([k]) => k === '찾기').length; assert.ok(finds >= 5 && finds <= 8, `6초에 ${finds}번`);
});
test('단추로 1번과 2번을 맞바꾼다', async () => { const { crowd } = (await play(sitting, { seconds: 2 })), x = (id) => crowd.people.find((p) => p.id === id).x; near(x(1), 420, 1); crowd.badges.swap(); near(x(1), 200, 1); assert.equal(crowd.first.fresh, true); });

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
  const top = (c) => [c[0], null], fair = [[210, 170, 120], [50, 80, 170]]; assert.equal(shared(a, b, top(a)), 1); assert.equal(shared(a, null), 0); assert.equal(swappedBy(a, b, top(b), a), null, '어두운 머리끼리는 머리색 하나로 가리지 않는다'); assert.equal(swappedBy(a, fair, top(fair), a), true, '머리색이 아주 다르면 하나로도 가린다'); assert.equal(swappedBy(a, fair, top(fair), a, 2), null, '또렷이 봐야 할 때는 모른다고 한다'); assert.equal(swappedBy([[40, 30, 25], null], [[70, 60, 55], [60, 60, 58]], [[40, 30, 25], null], [[70, 60, 55], [255, 255, 253]]), null, '한쪽만 보인 옷의 색이 달라진 것은 견주지 않는다');
});
test('카메라에 바짝 앉아 머리색만 보일 때는, 겹친 적 없는 둘의 번호를 바꾸지 않는다', () => {
  const look = (hair, up, low) => [hair, up ? [up, up, up - 2] : null, low ? [low, low, low - 2] : null], FRONT = { x: 330, y: 295, size: 140 }, BACK = { x: 461, y: 170, size: 67 }; let eyes = {};
  const seat = (front, back) => { eyes = { front: look(front), back: look(back, 155, 154) }; const b = createBadges({ eye: (h) => (h.x < 400 ? eyes.front : eyes.back) }); b.find([FRONT], 0); b.move(b.people[0], FRONT, 0); b.find([FRONT, BACK], 3500); b.move(b.people[0], FRONT, 3600); b.move(b.people[1], BACK, 3840); return b; }, who = (b, id) => b.people.find((p) => p.id === id), right = (b) => who(b, 1).x === FRONT.x && who(b, 2).x === BACK.x;
  const feed = (b, list) => { for (const [t, id, ...c] of list) b.paint(who(b, id), look(...c), t); };
  // 앞사람의 옷은 화면 아래로 나가 있다. 첫째 것은 진짜 모델로 돌리다 나온 색(고개가 흔들려 머리색이 비슷해졌다), 둘째 것은 머리색이 통째로 뒤바뀌어 보인 때
  for (const [front, back, list] of [[[118, 108, 97], [114, 102, 92], [[3900, 1, [81, 69, 59]], [4000, 1, [81, 72, 62]], [4480, 2, [95, 80, 66], 184, 157], [4800, 1, [71, 62, 53]], [5760, 2, [92, 75, 60], 200, 200], [6080, 1, [69, 54, 42]], [8000, 1, [113, 103, 91]], [8320, 2, [87, 72, 58], 201, 200]]], [[30, 25, 22], [210, 170, 120], [[4480, 2, [210, 170, 120], 155, 154], [4800, 1, [30, 25, 22]], [5760, 2, [30, 25, 22], 155, 154], [6080, 1, [210, 170, 120]], [7000, 2, [30, 25, 22], 155, 154], [7300, 1, [210, 170, 120]]]]]) { const b = seat(front, back); assert.ok(right(b)); feed(b, list); assert.equal(b.info.traded, 0); assert.ok(right(b)); }
  // 한 명이 나가고 혼자 남았을 때도, 나갔던 사람이 돌아왔을 때도 머리색 하나로는 바꾸지 않는다
  const DARK = [30, 25, 22], FAIR = [210, 170, 120], away = () => { const c = seat(DARK, FAIR); feed(c, [[4480, 2, FAIR, 175, 169], [4800, 1, DARK]]); for (let i = 0; i < 3; i++) c.lose(who(c, 2)); c.move(who(c, 1), FRONT, 9000); c.sweep(9000); assert.deepEqual(c.people.map((p) => p.id), [1]); return c; };
  const c = away(); feed(c, [[9100, 1, FAIR], [9200, 1, FAIR], [9300, 1, FAIR]]); assert.equal(c.info.traded, 0);
  const d = away(); eyes = { front: look(FAIR), back: look(DARK, 175, 169) }; d.find([FRONT, BACK], 9500); d.move(who(d, 1), FRONT, 9600); d.move(d.people[1], BACK, 9700); assert.equal(d.info.traded, 0); assert.ok(right(d));
});
test('볼이 닿을 만큼 붙어 앉아 서로 가린 적이 없으면, 머리색만 보고 번호를 바꾸지 않는다. 가렸다 나오면 아주 다른 머리색으로는 알아본다', () => {
  const DARK = [[30, 25, 22], null, null], FAIR = [[210, 170, 120], null, null], L = { x: 200, y: 250, size: 150 }, R = { x: 390, y: 250, size: 150 }; let flip = false; const b = createBadges({ eye: (h) => ((h.x < 300) !== flip ? DARK : FAIR) }), at = (id) => b.people.find((p) => p.id === id).x;
  b.find([L, R], 0); for (let t = 50; t < 2000; t += 50) for (const p of b.people) b.move(p, p.x < 300 ? L : R, t); assert.equal(b.tight, true); const first = at(1); flip = true; b.find([L, R], 2100); b.find([L, R], 2400); assert.equal(at(1), first); assert.equal(b.info.traded, 0);
  b.find([L], 2700); b.find([L, R], 3000); assert.equal(at(1), first, '한 번은 잘못 잰 것일 수 있다'); flip = false; b.find([L, R], 3300); flip = true; b.find([L, R], 3600); assert.equal(at(1), first, '이어서 두 번이 아니면 그대로다'); b.find([L, R], 3900); assert.notEqual(at(1), first, '한 명이 안 보이던 참이 있었고, 아주 다른 머리색이 이어서 두 번 뒤바뀌어 보이면 믿는다'); assert.equal(b.info.traded, 1);
});
test('가려졌다 나온 뒤 옷까지 보고 누구인지 정했으면, 그다음에 머리색이 달라 보여도 다시 정하지 않는다', () => {
  const A = [[30, 25, 22], [150, 150, 150], null], B = [[210, 170, 120], [30, 60, 160], null], L = { x: 200, y: 250, size: 150 }, R = { x: 390, y: 250, size: 150 }; let eyes = [A, B]; const b = createBadges({ eye: (h) => eyes[h.x < 300 ? 0 : 1] }), at = (id) => b.people.find((p) => p.id === id).x;
  b.find([L, R], 0); for (let t = 50; t < 2000; t += 50) for (const p of b.people) b.move(p, p.x < 300 ? L : R, t); const first = at(1); b.find([L], 2100); b.find([L, R], 2400); eyes = [[B[0], null, null], [A[0], null, null]]; for (const t of [2700, 3000, 3300, 3600]) b.find([L, R], t); assert.equal(at(1), first); assert.equal(b.info.traded, 0);
  eyes = [B, A]; b.find([L, R], 3900); assert.notEqual(at(1), first, '옷까지 뒤바뀌어 보이면 한 번에 바로잡는다');
});
test('옷이 같거나 안 보여도, 서로 가린 적 없이 다가갔다 돌아온 것은 지나친 것으로 보지 않는다', async () => {
  const back = (from, to) => (t) => (t < 4.55 ? step(t, 4, 4.5, from, to) : step(t, 4.55, 5.05, to, from)), near = back(460, 340), wide = back(430, 290);
  for (const tick of [60, 85, 170]) {
    assert.deepEqual((await play((t) => [one('민', near(t), { y: 270, size: 170 }), one('준', 180, { y: 270, size: 168 })], { seconds: 9, tick })).last, { 1: '민', 2: '준' }, `카메라 가까이 ${tick}ms`);
    const { last, crowd } = await play((t) => [one('민', wide(t)), one('준', 190)], { seconds: 9, tick }); assert.deepEqual(last, { 1: '민', 2: '준' }, `같은 옷 ${tick}ms`); assert.ok(crowd.badges.info.mixed > 0); assert.equal(crowd.badges.info.traded, 0);
  }
});
test('카메라에 가까이 나란히 앉아 거리가 조금씩 흔들려 보여도, 지나친 것으로 착각하지 않는다', async () => {
  const plan = (t) => [one('민', 436 + 18 * Math.sin(t * 3.1), { y: 270, size: 168 - 10 * Math.sin(t * 3.1) }), one('준', 198 - 18 * Math.sin(t * 3.1), { y: 270, size: 168 - 10 * Math.sin(t * 3.1) })];
  for (const tick of [60, 85, 170, 320]) { const { last, crowd } = await play(plan, { seconds: 14, tick }); assert.deepEqual(last, { 1: '민', 2: '준' }, `${tick}ms`); assert.ok(crowd.badges.info.mixed > 0, '겹침으로 볼 만큼 좁아진 적이 있다'); assert.equal(crowd.badges.info.traded, 0); }
});
test('앞사람이 뒤에 선 사람을 잠깐 가렸다가 비키면, 옷이 같아도 얼굴 크기로 누구인지 안다', async () => {
  const plan = (t) => [one('민', t < 4.5 ? step(t, 4, 4.4, 250, 435) : step(t, 4.6, 5, 435, 250), { y: 250, size: 130 }), one('준', 450, { y: 180, size: 76 })];
  for (const tick of [60, 85, 120]) { const { last, log, crowd } = await play(plan, { seconds: 9, tick }); assert.deepEqual(last, { 1: '민', 2: '준' }, `${tick}ms`); assert.ok(crowd.badges.info.mixed > 0); assert.equal(crowd.badges.info.traded, 0, JSON.stringify(log.at(-1))); }
});
test('앞사람이 몸을 흔들어 뒤에 선 사람과 겹친 듯 보여도 번호를 그대로 둔다', async () => {
  const plan = (t) => { const k = t > 4 ? Math.max(0, Math.sin((t - 4) * 4)) : 0; return [one('민', 300 + 45 * k, { y: 285, size: 150 + 50 * k }), ...(t > 2 ? [one('준', 457, { y: 172, size: 80, shirt: RED.shirt })] : [])]; };
  for (const tick of [60, 90, 170, 320]) { const { last, crowd } = await play(plan, { seconds: 12, tick }); assert.deepEqual(last, { 1: '민', 2: '준' }, `${tick}ms`); assert.ok(crowd.badges.info.mixed > 0); assert.equal(crowd.badges.info.traded, 0); }
});
test('노트북 앞에 둘이 붙어 앉아 얼굴이 크게 잡히고 머리색이 흔들려 보여도 번호가 그대로다. 자리를 바꾸면 옷 색으로 알아본다', async () => {
  const sway = (t, k) => [80, 70, 60].map((v) => v + 35 * Math.sin(t * 5 + k)), pair = (t, l, r) => [one('민', r + 6 * Math.sin(t * 2), { y: 250, size: 145, hair: sway(t, 0) }), one('준', l, { ...BLUE, y: 245, size: 150, hair: sway(t, 2) })];
  for (const tick of [85, 170, 320]) {
    const sit = await play((t) => pair(t, 200, 390), { seconds: 14, tick }); assert.deepEqual(sit.last, { 1: '민', 2: '준' }, `${tick}ms`); assert.equal(sit.crowd.badges.info.traded, 0); assert.ok(sit.crowd.badges.info.mixed > 0, '겹친 것으로 보는 거리다');
    assert.deepEqual((await play((t) => pair(t, step(t, 3, 4.5, 200, 400), step(t, 3, 4.5, 390, 190)), { seconds: 10, tick })).last, { 1: '민', 2: '준' }, `자리를 바꾼 뒤 ${tick}ms`);
  }
});
test('모델 묶음에서 얼굴 찾기 모델만 꺼낸다', () => {
  const file = (name, body) => { const n = new TextEncoder().encode(name), b = new Uint8Array(30 + n.length + body.length), v = new DataView(b.buffer); v.setUint32(0, 0x04034b50, true); v.setUint32(18, body.length, true); v.setUint32(22, body.length, true); v.setUint16(26, n.length, true); b.set(n, 30); b.set(body, 30 + n.length); return b; };
  const pack = Uint8Array.from([0, 0, ...file('face_detector.tflite', [7, 8, 9]), 0, ...file('face_blendshapes.tflite', [1, 2])]); assert.deepEqual([...takeOut(pack, 'face_detector.tflite')], [7, 8, 9]); assert.deepEqual([...takeOut(pack, 'face_blendshapes.tflite')], [1, 2]); assert.throws(() => takeOut(pack, '없는 것'), /없음/);
});
