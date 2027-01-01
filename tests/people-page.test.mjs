// 두 사람 보기를 켜고 끄는 길: 웹캠 읽기(tracker.js)에 이어지는지, 미리보기의 번호표와 단추가 맞는지. 흉내 낸 사람들과 가짜 화면으로 돈다
import test from 'node:test'; import assert from 'node:assert/strict';
import { makeFace, makeHand, makePose, makeScout, video, world } from './fake-crowd.mjs';
import { createTracker } from '../src/tracker.js'; import { connectPair, KEPT, noteFor, onPreview } from '../src/people/panel.js';

let now = 0, frames = []; Object.defineProperty(globalThis, 'performance', { configurable: true, value: { now: () => now } });
Object.assign(globalThis, { requestAnimationFrame: (f) => frames.push(f), cancelAnimationFrame: () => { frames = []; } }); Object.assign(video, { readyState: 4, currentTime: 0, srcObject: null, play: async () => {} });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) } } });
const calm = async () => { for (let i = 0; i < 30; i++) await new Promise((r) => setTimeout(r, 0)); }, run = (ms) => { for (let t = 0; t < ms; t += 20) { now += 20; video.currentTime = now; frames.splice(0).forEach((f) => f()); } };
// 얼굴 점 모델 묶음 흉내: 얼굴 찾기 모델 하나만 든 zip
const zip = (() => { const n = new TextEncoder().encode('face_detector.tflite'), b = new Uint8Array(33 + n.length), v = new DataView(b.buffer); v.setUint32(0, 0x04034b50, true); v.setUint32(18, 3, true); v.setUint16(26, n.length, true); b.set(n, 30); return b; })();
const MIN = { who: '민', x: 420, y: 200, size: 88, hair: [40, 30, 25], shirt: [190, 60, 50], mouth: 0.5 }, JUN = { who: '준', x: 200, y: 200, size: 80, hair: [90, 60, 40], shirt: [50, 80, 170], mouth: 0 };

function setup({ fail = '', gnm = null, ...more } = {}) {
  const made = [], seen = { acts: [], people: [], first: 0, second: [], status: '', hands: 0 }, open = (kind, make) => ({ createFromOptions: async (files, options) => { if (options.baseOptions.delegate === 'GPU') throw new Error('그래픽 칩 없음'); made.push(kind); if (fail === kind && made.filter((k) => k === kind).length > (kind === 'FaceDetector' ? 0 : 1)) throw new Error('받지 못함'); return make(options); } });
  globalThis.fetch = async () => ({ arrayBuffer: async () => zip.buffer.slice(0) });
  const tracker = createTracker({ video, fingers: true, bodyAlone: true, gnm, onAct: (a) => seen.acts.push(a), onStatus: (s) => { seen.status = s; }, onPeople: (p) => { seen.people = p.map(({ id, x }) => [id, Math.round(x)]).filter(([id]) => id).sort(); }, onFirst: () => { seen.first++; }, onSecond: (got) => seen.second.push(got),
    loadVision: async () => ({ FilesetResolver: { forVisionTasks: async () => ({}) }, FaceLandmarker: open('FaceLandmarker', () => makeFace()), PoseLandmarker: open('PoseLandmarker', () => makePose()), HandLandmarker: open('HandLandmarker', () => makeHand()), FaceDetector: open('FaceDetector', () => makeScout()) }), ...more });
  return { tracker, seen, made, mouth: () => seen.acts.at(-1)?.face?.jawOpen, /** 두 사람 보기를 켜고, 둘째를 알아볼 때까지 돌린다 */ async two() { tracker.setPeople(true); await calm(); run(1700); await calm(); } };
}

test('두 사람 보기를 켜면 읽는 도구를 한 벌만 더 켜고, 1번의 표정만 캐릭터에게 간다', async (t) => {
  t.mock.method(console, 'warn', () => {}); world.list = [MIN, JUN]; const { tracker, seen, made, mouth } = setup(); await tracker.start(); await calm(); run(600); assert.deepEqual(seen.people, [], '켜기 전에는 번호가 없다'); assert.equal(tracker.crowd, null);
  const before = made.length; tracker.setPeople(true); await calm(); assert.equal(tracker.info.people, '기다림'); assert.deepEqual(made.slice(before), ['FaceDetector'], '둘째가 보이기 전에는 작은 도구만 켠다'); run(1600); assert.equal(tracker.info.people, '준비 중'); run(200); assert.ok(mouth() > 0.8, '준비하는 동안에도 따라 한다'); await calm(); assert.equal(tracker.info.people, '켜짐'); assert.deepEqual(made.slice(before).sort(), ['FaceDetector', 'FaceLandmarker', 'PoseLandmarker']);
  run(3000); assert.deepEqual(seen.people, [[1, 420], [2, 200]]); assert.equal(seen.status, 'tracking'); assert.ok(seen.acts.slice(-20).every((a) => a.face.jawOpen > 0.8), '2번의 다문 입이 섞이지 않는다');
  tracker.swapPeople(); const was = seen.first; run(2500); assert.deepEqual(seen.people, [[1, 200], [2, 420]]); assert.ok(seen.first > was, '1번이 바뀌면 정면을 다시 잡는다'); assert.ok(mouth() < 0.1);
  // 1번(준)이 나가면 2번이 있어도 캐릭터는 쉬고, 끄면 남은 사람을 원래대로 읽는다
  world.list = [MIN]; run(3000); assert.deepEqual(seen.people, [[2, 420]]); assert.equal(seen.acts.at(-1), null); assert.equal(seen.status, 'lost'); world.calls = []; run(300); assert.ok(world.calls.every(([k, size]) => k === '찾기' || size !== '전체'));
  tracker.setPeople(false); assert.deepEqual(seen.people, []); world.calls = []; run(1500); assert.ok(mouth() > 0.8); assert.ok(world.calls.length && world.calls.every(([, size]) => size === '전체')); tracker.stop();
});
test('혼자일 때는 읽던 대로 읽으면서 1초에 한 번만 둘러보고, 둘째가 와서 앉으면 그때 켠다', async (t) => {
  t.mock.method(console, 'warn', () => {}); world.list = [MIN]; const { tracker, seen, made, mouth } = setup(); await tracker.start(); await calm(); run(600); const before = made.length; tracker.setPeople(true); await calm(); world.calls = []; run(6000); await calm();
  assert.equal(tracker.info.people, '기다림'); assert.deepEqual(made.slice(before), ['FaceDetector']); const looks = (size) => world.calls.filter(([k, s]) => k === '찾기' && s === size).length; for (const size of ['전체', '384x384']) assert.ok(looks(size) >= 5 && looks(size) <= 7, `6초에 ${size} ${looks(size)}번`); assert.ok(world.calls.every(([k, size]) => k === '찾기' || size === '전체')); assert.ok(mouth() > 0.8); assert.deepEqual(seen.second, []);
  world.list = [{ ...JUN, size: 120 }]; run(900); world.list = [MIN]; run(1500); await calm(); assert.equal(tracker.info.people, '기다림', '자리를 바꿔 앉은 것은 둘이 아니다'); world.list = [MIN, JUN]; run(300); world.list = [MIN]; run(2500); await calm(); assert.equal(tracker.info.people, '기다림', '스쳐 지나간 얼굴에 켜지 않는다');
  world.list = [{ ...JUN, size: 110 }, MIN]; run(1700); await calm(); run(2000); assert.deepEqual(seen.people, [[1, 420], [2, 200]], '더 가까이 앉아도 먼저 있던 사람이 1번이다'); tracker.stop();
});
test('뒤에 멀리 서서 얼굴이 작은 사람도 둘째로 알아본다', async (t) => {
  t.mock.method(console, 'warn', () => {}); for (const x of [70, 250, 590]) { world.list = [{ ...MIN, x: x === 590 ? 300 : 470, y: 240 }, { ...JUN, x, y: 120, size: 48 }]; const { tracker, seen } = setup(); await tracker.start(); await calm(); run(400); tracker.setPeople(true); await calm(); run(4500); await calm(); run(2500); assert.deepEqual(seen.people.map(([id]) => id), [1, 2], `${x}`); assert.equal(seen.people[1][1], x); tracker.stop(); }
});
test('오래 쓰던 중에 친구가 오면, 잡아 둔 정면을 그대로 이어 쓴다', async (t) => {
  t.mock.method(console, 'warn', () => {}); const high = { ...MIN, y: 130 }; world.slant = 1.5; world.list = [high]; const { tracker, seen, two } = setup(), nod = () => Math.abs(seen.acts.at(-1).head.nod); await tracker.start(); await calm(); run(5000); assert.ok(nod() < 0.01); await two(); const was = seen.first; world.list = [high, JUN]; run(1700); await calm(); run(2500); assert.equal(seen.people.length, 2);
  assert.equal(seen.first, was, '정면을 다시 잡지 않는다'); assert.ok(nod() < 0.05, `고개가 ${nod().toFixed(2)} 만큼 틀어졌다`); assert.notEqual(seen.status, 'calibrating'); tracker.swapPeople(); run(300); assert.ok(seen.first > was, '다른 사람이 1번이 되면 다시 잡는다'); tracker.stop(); world.slant = 0;
});
test('2번의 얼굴과 몸은 따로 나가고, 나가면 알린다. 사람이 바뀌면 처음부터 잰다', async (t) => {
  t.mock.method(console, 'warn', () => {}); world.list = [MIN, { ...JUN, mouth: 0.3 }]; const { tracker, seen, two } = setup(); await tracker.start(); await calm(); run(400); await two(); run(3000); const got = seen.second; assert.ok(got.length > 15); assert.ok(got.every((g) => !g.face || Math.abs(g.face.blendshapes.jawOpen - 0.3) < 1e-9), '1번의 벌린 입이 섞이지 않는다'); assert.ok(got.filter((g) => g.pose).length > 5); assert.ok(got.every((g) => g.dt > 0));
  assert.deepEqual(got.map((g) => g.fresh).filter(Boolean).length, 1, '처음 한 번만'); seen.second = []; tracker.swapPeople(); run(1000); assert.equal(seen.second.find((g) => g.face).face.blendshapes.jawOpen, 0.5); assert.equal(seen.second[0].fresh, true); assert.ok(seen.second.slice(1).every((g) => !g.fresh));
  seen.second = []; world.list = [{ ...JUN, mouth: 0.3 }]; run(3000); assert.equal(seen.second.at(-1), null); assert.equal(seen.second.filter((g) => !g).length, 1); world.list = [MIN, JUN]; run(3000); assert.ok(seen.second.at(-1)); tracker.setPeople(false); assert.equal(seen.second.at(-1), null); tracker.stop();
});
test('1번을 둘째 도구가 읽고 있을 때 꺼도, 같은 사람을 이어서 따라 한다', async (t) => {
  t.mock.method(console, 'warn', () => {}); world.list = [MIN, { ...JUN, size: 88 }]; const { tracker, seen, mouth, two } = setup(); await tracker.start(); await calm(); run(400); await two(); run(2500); tracker.swapPeople(); run(1500); assert.ok(mouth() < 0.1); assert.deepEqual(seen.people, [[1, 200], [2, 420]]);
  const was = seen.first; tracker.setPeople(false); assert.equal(seen.first, was + 1, '읽는 방법이 바뀌었으니 정면을 다시 잡는다'); run(1500); assert.ok(mouth() < 0.1, '1번이던 준을 계속 따라 한다'); tracker.stop();
});
test('도구가 첫 번째에 얼굴을 놓쳐도, 읽던 사람이 1번이다', async (t) => {
  t.mock.method(console, 'warn', () => {}); for (const arms of [true, false]) for (const wait of [600, 645, 690, 735, 5000]) { world.list = [MIN]; const { tracker, seen, two } = setup(); tracker.setArms(arms); await tracker.start(); await calm(); run(wait); world.list = [{ ...JUN, size: 100 }, MIN]; await two(); run(3000); assert.deepEqual(seen.people, [[1, 420], [2, 200]], `팔 ${arms} ${wait}ms`); tracker.stop(); }
});
test('카메라를 껐다 켜면 다시 번호를 달고, 팔을 꺼도 얼굴로 번호를 단다', async (t) => {
  t.mock.method(console, 'warn', () => {}); world.list = [MIN, JUN]; const { tracker, seen, made } = setup(), again = async () => { await tracker.start(); await calm(); run(1700); await calm(); run(2500); }; tracker.setPeople(true); await again(); assert.equal(seen.people.length, 2); const n = made.length; tracker.stop(); assert.deepEqual(seen.people, []); assert.equal(tracker.info.people, '');
  await again(); assert.equal(seen.people.length, 2); assert.equal(made.length, n, '도구를 다시 받지 않는다'); tracker.setArms(false); world.calls = []; run(2500); assert.equal(seen.people.length, 2); assert.ok(world.calls.every(([k]) => k !== '몸' && k !== '손')); tracker.stop();
});
test('팔을 꺼 둔 채 둘이 되었다가 팔을 켜면, 둘째 몸 도구도 그때 켠다', async (t) => {
  t.mock.method(console, 'warn', () => {}); world.list = [MIN, JUN]; const { tracker, seen, made, two } = setup(); tracker.setArms(false); await tracker.start(); await calm(); await two(); run(1000); assert.equal(seen.people.length, 2); assert.ok(!made.includes('PoseLandmarker')); tracker.setArms(true); await calm(); seen.second = []; run(2000); assert.equal(made.filter((k) => k === 'PoseLandmarker').length, 2); assert.ok(seen.second.some((g) => g.pose)); tracker.stop();
});
test('둘째 도구를 못 켜면 알려 주고, 한 사람은 읽던 대로 읽는다', async (t) => {
  t.mock.method(console, 'warn', () => {}); for (const fail of ['FaceLandmarker', 'FaceDetector', 'PoseLandmarker']) { world.list = [MIN, JUN]; const { tracker, seen, mouth, two } = setup({ fail }); await tracker.start(); await calm(); run(400); await two(); assert.equal(tracker.info.people, '못 켬', fail); run(1000); assert.ok(mouth() > 0.8, fail); assert.deepEqual(seen.people, []); assert.match(tracker.info.error, /받지 못함/); tracker.stop(); }
});
test('읽는 도중에 자꾸 오류가 나면, 한 사람 보기로 돌아가서 이어 간다', async (t) => {
  t.mock.method(console, 'warn', () => {}); world.list = [MIN, JUN]; const { tracker, seen, mouth, two } = setup(); await tracker.start(); await calm(); run(400); await two(); run(2000); assert.equal(seen.people.length, 2); world.broken = '얼굴'; run(200); world.broken = ''; run(1000); assert.equal(tracker.info.people, '켜짐', '잠깐 안 된 것은 넘긴다');
  world.broken = '얼굴'; run(1500); world.broken = ''; assert.equal(tracker.info.people, '못 켬'); assert.deepEqual(seen.people, []); assert.equal(seen.second.at(-1), null); assert.match(tracker.info.error, /도구가 멈춤/); run(1500); assert.ok(mouth() > 0.8, '1번을 이어서 따라 한다'); tracker.stop();
});
test('GNM 서버로 읽는 동안에는 쉬고, 끄면 다시 둘을 본다', async (t) => {
  t.mock.method(console, 'warn', () => {}); world.list = [MIN, JUN]; const { tracker, seen, two } = setup({ gnm: { info: { state: '꺼짐' }, start() {}, stop() {}, reset() {}, send() {}, take: () => null } }); await tracker.start(); await calm(); await two(); run(2000); assert.equal(seen.people.length, 2);
  tracker.setGnm(true); assert.equal(tracker.info.people, '쉼'); assert.deepEqual(seen.people, []); run(500); tracker.setGnm(false); await calm(); run(1700); await calm(); run(2500); assert.equal(seen.people.length, 2); tracker.stop();
});
test('내가 옆을 봐서 몸만 보일 때 친구가 와도, 먼저 있던 내가 1번이다', async (t) => {
  t.mock.method(console, 'warn', () => {}); world.list = [MIN]; const { tracker, seen, two } = setup(); await tracker.start(); await calm(); run(800); world.list = [{ ...MIN, x: 200, face: false }]; run(1500); await two(); assert.equal(tracker.info.people, '기다림'); const away = [{ ...MIN, x: 200, face: false }, { ...JUN, x: 530, size: 100 }]; world.list = away; run(1700); await calm(); run(3000); assert.deepEqual(seen.people, [[1, 200], [2, 530]]); tracker.stop();
  // 친구를 돌아보는 동안 얼굴 읽기가 친구에게 옮겨 갔다가, 다시 화면을 볼 때 둘이 잡혀도
  const b = setup(); await b.tracker.start(); await calm(); b.tracker.setPeople(true); await calm(); world.list = [MIN]; run(900); world.list = [{ ...MIN, face: false }, { ...JUN, x: 90, size: 100 }]; run(150); world.list = [MIN, { ...JUN, x: 90, size: 100 }]; run(1700); await calm(); run(2500); assert.deepEqual(b.seen.people, [[1, 420], [2, 90]]); b.tracker.stop();
});
test('읽기를 따로 돌리는 방송 화면에서는 쉬고, 한 사람 읽기는 그대로 이어진다', async (t) => {
  t.mock.method(console, 'warn', () => {}); world.list = [MIN, JUN]; let looks = 0; const reader = makeFace(), { tracker, seen, made, mouth } = setup({ apart: true, picture: async () => video, makeApart: () => ({ open: async () => 'CPU', look: async (p, stamp) => { looks++; return { out: { FaceLandmarker: reader.detectForVideo(p, stamp) }, cost: 5 }; }, close() {} }) });
  tracker.setPeople(true); await tracker.start(); await calm(); assert.equal(tracker.info.people, '쉼'); for (let i = 0; i < 30; i++) { run(60); await calm(); } assert.ok(looks > 20); assert.ok(mouth() > 0.8); assert.deepEqual(seen.people, []); assert.deepEqual(made, [], '화면 쪽 도구는 켜지 않는다'); tracker.stop();
});

/* ---------- 미리보기의 번호표 ---------- */
test('번호표는 거울처럼 뒤집힌 미리보기의 얼굴 자리에 뜬다. 옆으로 긴 카메라는 잘린 만큼 맞춘다', () => {
  assert.deepEqual(onPreview({ x: 160, y: 240, size: 64 }, 640, 480, 160, 120), { x: 120, y: 60, size: 16 }); const wide = onPreview({ x: 320, y: 360, size: 72 }, 1280, 720, 160, 120); assert.ok(Math.abs(wide.x - (80 + 320 / 6)) < 1e-9 && wide.y === 60 && wide.size === 12);
});
test('안내 글은 지금 일어나는 일을 말한다', () => {
  assert.match(noteFor('켜짐', [1, 2]), /캐릭터는 1번을 따라/); assert.match(noteFor('켜짐', [1, 2], '옴'), /함께 나왔어요/); assert.match(noteFor('켜짐', [1, 2], '오는 중'), /부르고 있어요/); assert.match(noteFor('켜짐', [1]), /옆 사람이 오면/); assert.match(noteFor('켜짐', [2]), /1번이 안 보여요.*2번을 따라/); assert.equal(noteFor('켜짐', [2], '옴'), '1번이 안 보여요');
  assert.match(noteFor('기다림', []), /옆 사람이 오면/); assert.match(noteFor('준비 중', []), /준비/); assert.match(noteFor('못 켬', []), /못했어요/); assert.match(noteFor('쉼', []), /한 사람만/); assert.equal(noteFor('', []), '');
});
test('단추를 누르면 켜지고 다음에도 기억한다. 혼자일 때는 번호표도 안내도 띄우지 않고, 안 보이는 사람의 번호표는 감춘다', () => {
  const el = (id) => ({ id, hidden: false, textContent: '', dataset: {}, kids: [], style: { setProperty(k, v) { this[k] = v; } }, attrs: {}, append(...k) { this.kids.push(...k); }, getBoundingClientRect: () => ({ left: 900, top: 16, bottom: 151, width: 180, height: 135 }), clientLeft: 4 }), els = {}, $ = (id) => (els[id] ||= el(id)), press = (id, on) => { $(id).attrs.pressed = on; };
  const kept = new Map(), say = [], waits = []; globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) }; globalThis.document.createElement = (tag) => el(tag); $('webcam').videoWidth = 640; $('webcam').videoHeight = 480;
  let tell = null, t = 5000, resized = null, left = 900; globalThis.addEventListener = (kind, f) => { if (kind === 'resize') resized = f; }; $('webcam').getBoundingClientRect = () => ({ left, top: 16, bottom: 151, width: 180, height: 135 }); const tracker = { info: { people: '' }, setPeople: (on) => { say.push(on); tracker.info.people = on ? '기다림' : ''; }, swapPeople: () => say.push('맞바꿈') }, follow = { tracker, onPeople: (f) => { tell = f; } };
  const pair = connectPair({ $, press, follow, now: () => t, later: (f, ms) => waits.push([f, ms]) }); assert.equal(pair.on, false); assert.equal($('tags').hidden, true); assert.equal($('pair').hidden, true); $('two').onclick(); assert.deepEqual(say, [true]); assert.equal($('two').attrs.pressed, true); assert.equal(kept.get(KEPT), '1');
  assert.equal($('pair').hidden, false, '막 눌렀을 때는 무슨 뜻인지 알려 준다'); assert.match($('pair_note').textContent, /옆 사람이 오면/); assert.equal($('pair_swap').hidden, true); const [[f, ms]] = waits; t += ms; f(); assert.equal($('pair').hidden, true, '혼자면 도로 감춘다');
  tracker.info.people = '준비 중'; tell([]); assert.equal($('pair').hidden, false); assert.equal($('tags').hidden, true); assert.equal($('pair_swap').hidden, true); assert.equal($('tags').style.left, '904px'); assert.equal($('pair').style.top, '157px'); left = 700; resized(); assert.equal($('pair').style.left, '700px', '창 크기가 바뀌면 미리보기를 따라간다'); left = 900;
  tracker.info.people = '켜짐'; const people = [{ id: 1, x: 160, y: 240, size: 64, at: t, miss: 0 }, { id: 2, x: 480, y: 240, size: 64, at: t, miss: 0 }, { id: 0, x: 300, y: 200, size: 60, at: t, miss: 0 }]; tell([people[0], people[2]]); assert.equal($('tags').hidden && $('pair').hidden, true, '혼자면 번호표도 없다'); tell(people); assert.equal($('tags').hidden || $('pair').hidden, false);
  const marks = $('tags').kids; assert.equal(marks.length, 2, '번호가 없는 사람은 아직 안 띄운다'); assert.equal(marks[0].kids[1].textContent, '1번'); assert.match(marks[0].style.transform, /^translate\(129\.0px, 63\.5px\)/); assert.match($('pair_note').textContent, /1번을 따라/); assert.equal($('pair_swap').hidden, false);
  t += 900; people[0].miss = 3; people[1].at = t; tell(people); assert.equal(marks[0].style.opacity, 0); assert.equal(marks[1].style.opacity, 1); assert.match($('pair_note').textContent, /1번이 안 보여요/); tell([people[1]]); assert.equal(marks[0].hidden, true); assert.equal($('pair_swap').hidden, false, '1번이 나갔어도 맞바꿀 수 있다');
  $('pair_swap').onclick(); assert.equal(say.at(-1), '맞바꿈'); $('two').onclick(); assert.equal(say.at(-1), false); assert.equal(kept.get(KEPT), ''); assert.equal($('pair').hidden, true);
  const first = (usual) => { say.length = 0; connectPair({ $, press, follow, usual }); return say[0]; }; assert.equal(first(true), undefined, '꺼 둔 것을 기억한다'); kept.set(KEPT, '1'); assert.equal(first(false), true, '켜 둔 것을 기억한다'); kept.clear(); assert.equal(first(false), undefined); assert.equal(first(true), true, '방 화면은 처음부터 켜 둔다');
});
