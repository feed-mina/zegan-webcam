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

function setup({ fail = '', late = null, gnm = null, ...more } = {}) {
  const made = [], closed = [], seen = { acts: [], people: [], first: 0, status: '', hands: 0 }, open = (kind, make) => ({ createFromOptions: async (files, options) => { if (options.baseOptions.delegate === 'GPU') throw new Error('그래픽 칩 없음'); made.push(kind); if (fail === kind && made.filter((k) => k === kind).length > (kind === 'FaceDetector' ? 0 : 1)) throw new Error('받지 못함'); if (late?.kind === kind && made.filter((k) => k === kind).length > 1) await late.until; return Object.assign(make(options), { close: () => closed.push(kind) }); } });      // late: 그 도구의 두 번째 것은 until 까지 켜지지 않는다
  globalThis.fetch = async () => ({ arrayBuffer: async () => zip.buffer.slice(0) });
  const tracker = createTracker({ video, fingers: true, bodyAlone: true, gnm, onAct: (a) => seen.acts.push(a), onStatus: (s) => { seen.status = s; }, onPeople: (p) => { seen.people = p.map(({ id, x }) => [id, Math.round(x)]).filter(([id]) => id).sort(); }, onFirst: () => { seen.first++; },
    loadVision: async () => ({ FilesetResolver: { forVisionTasks: async () => ({}) }, FaceLandmarker: open('FaceLandmarker', () => makeFace()), PoseLandmarker: open('PoseLandmarker', () => makePose()), HandLandmarker: open('HandLandmarker', () => makeHand()), FaceDetector: open('FaceDetector', () => makeScout()) }), ...more });
  return { tracker, seen, made, closed, mouth: () => seen.acts.at(-1)?.face?.jawOpen };
}

test('두 사람 보기를 켜면 읽는 도구를 한 벌만 더 켜고, 1번의 표정만 캐릭터에게 간다', async (t) => {
  t.mock.method(console, 'warn', () => {}); world.list = [MIN, JUN]; const { tracker, seen, made, mouth } = setup(); await tracker.start(); await calm(); run(600); assert.deepEqual(seen.people, [], '켜기 전에는 번호가 없다'); assert.equal(tracker.crowd, null);
  const before = made.length; tracker.setPeople(true); assert.equal(tracker.info.people, '준비 중'); run(200); assert.ok(mouth() > 0.8, '준비하는 동안에도 따라 한다'); await calm(); assert.equal(tracker.info.people, '켜짐'); assert.deepEqual(made.slice(before).sort(), ['FaceDetector', 'FaceLandmarker', 'PoseLandmarker']);
  run(3000); assert.deepEqual(seen.people, [[1, 420], [2, 200]]); assert.equal(seen.status, 'tracking'); assert.ok(seen.acts.slice(-20).every((a) => a.face.jawOpen > 0.8), '2번의 다문 입이 섞이지 않는다');
  tracker.swapPeople(); const was = seen.first; run(2500); assert.deepEqual(seen.people, [[1, 200], [2, 420]]); assert.ok(seen.first > was, '1번이 바뀌면 정면을 다시 잡는다'); assert.ok(mouth() < 0.1);
  // 1번(준)이 나가면 2번이 있어도 캐릭터는 쉬고, 끄면 남은 사람을 원래대로 읽는다
  world.list = [MIN]; run(3000); assert.deepEqual(seen.people, [[2, 420]]); assert.equal(seen.acts.at(-1), null); assert.equal(seen.status, 'lost'); world.calls = []; run(300); assert.ok(world.calls.every(([k, size]) => k === '찾기' || size !== '전체'));
  tracker.setPeople(false); assert.deepEqual(seen.people, []); world.calls = []; run(1500); assert.ok(mouth() > 0.8); assert.ok(world.calls.length && world.calls.every(([, size]) => size === '전체')); tracker.stop();
});
test('1번을 둘째 도구가 읽고 있을 때 꺼도, 같은 사람을 이어서 따라 한다', async (t) => {
  t.mock.method(console, 'warn', () => {}); world.list = [MIN, { ...JUN, size: 88 }]; const { tracker, seen, mouth } = setup(); await tracker.start(); await calm(); run(400); tracker.setPeople(true); await calm(); run(2500); tracker.swapPeople(); run(1500); assert.ok(mouth() < 0.1); assert.deepEqual(seen.people, [[1, 200], [2, 420]]);
  const was = seen.first; tracker.setPeople(false); assert.equal(seen.first, was + 1, '읽는 방법이 바뀌었으니 정면을 다시 잡는다'); run(1500); assert.ok(mouth() < 0.1, '1번이던 준을 계속 따라 한다'); tracker.stop();
});
test('카메라를 껐다 켜면 다시 번호를 달고, 팔을 꺼도 얼굴로 번호를 단다', async (t) => {
  t.mock.method(console, 'warn', () => {}); world.list = [MIN, JUN]; const { tracker, seen, made } = setup(); tracker.setPeople(true); await tracker.start(); await calm(); run(2500); assert.equal(seen.people.length, 2); const n = made.length; tracker.stop(); assert.deepEqual(seen.people, []); assert.equal(tracker.info.people, '');
  await tracker.start(); await calm(); run(2500); assert.equal(seen.people.length, 2); assert.equal(made.length, n, '도구를 다시 받지 않는다'); tracker.setArms(false); world.calls = []; run(2500); assert.equal(seen.people.length, 2); assert.ok(world.calls.every(([k]) => k !== '몸' && k !== '손')); tracker.stop();
});
test('둘째 도구를 못 켜면 알려 주고, 한 사람은 읽던 대로 읽는다', async (t) => {
  t.mock.method(console, 'warn', () => {}); for (const fail of ['FaceLandmarker', 'FaceDetector', 'PoseLandmarker']) { world.list = [MIN, JUN]; const { tracker, seen, mouth } = setup({ fail }); await tracker.start(); await calm(); run(400); tracker.setPeople(true); await calm(); assert.equal(tracker.info.people, '못 켬', fail); run(1000); assert.ok(mouth() > 0.8, fail); assert.deepEqual(seen.people, []); assert.match(tracker.info.error, /받지 못함/); tracker.stop(); }
});
test('읽는 도중에 자꾸 오류가 나면, 한 사람 보기로 돌아가서 이어 간다', async (t) => {
  t.mock.method(console, 'warn', () => {}); world.list = [MIN, JUN]; const { tracker, seen, mouth } = setup(); await tracker.start(); await calm(); tracker.setPeople(true); await calm(); run(2000); assert.equal(seen.people.length, 2); world.broken = '얼굴'; run(200); world.broken = ''; run(1000); assert.equal(tracker.info.people, '켜짐', '잠깐 안 된 것은 넘긴다');
  world.broken = '얼굴'; run(1500); world.broken = ''; assert.equal(tracker.info.people, '못 켬'); assert.deepEqual(seen.people, []); assert.match(tracker.info.error, /도구가 멈춤/); run(1500); assert.ok(mouth() > 0.8, '1번을 이어서 따라 한다'); tracker.stop();
});
test('GNM 서버로 읽는 동안에는 쉬고, 끄면 다시 둘을 본다', async (t) => {
  t.mock.method(console, 'warn', () => {}); world.list = [MIN, JUN]; const { tracker, seen } = setup({ gnm: { info: { state: '꺼짐' }, start() {}, stop() {}, reset() {}, send() {}, take: () => null } }); await tracker.start(); await calm(); tracker.setPeople(true); await calm(); run(2000); assert.equal(seen.people.length, 2);
  tracker.setGnm(true); assert.equal(tracker.info.people, '쉼'); assert.deepEqual(seen.people, []); run(500); tracker.setGnm(false); await calm(); run(2500); assert.equal(seen.people.length, 2); tracker.stop();
});
test('몸만 보일 때 켜도 지금 있는 자리의 사람이 1번이다', async (t) => {
  t.mock.method(console, 'warn', () => {}); world.list = [MIN]; const { tracker, seen } = setup(); await tracker.start(); await calm(); run(800); world.list = [{ ...MIN, x: 200, face: false }]; run(1500); tracker.setPeople(true); await calm(); run(4000); assert.deepEqual(seen.people, [[1, 200]]); tracker.stop();
});
test('읽기를 따로 돌리는 방송 화면에서는 쉬고, 한 사람 읽기는 그대로 이어진다', async (t) => {
  t.mock.method(console, 'warn', () => {}); world.list = [MIN, JUN]; let looks = 0; const reader = makeFace(), { tracker, seen, made, mouth } = setup({ apart: true, picture: async () => video, makeApart: () => ({ open: async () => 'CPU', look: async (p, stamp) => { looks++; return { out: { FaceLandmarker: reader.detectForVideo(p, stamp) }, cost: 5 }; }, close() {} }) });
  tracker.setPeople(true); await tracker.start(); await calm(); assert.equal(tracker.info.people, '쉼'); for (let i = 0; i < 30; i++) { run(60); await calm(); } assert.ok(looks > 20); assert.ok(mouth() > 0.8); assert.deepEqual(seen.people, []); assert.deepEqual(made, [], '화면 쪽 도구는 켜지 않는다'); tracker.stop();
});
/** 방송 칸을 열 때 읽기를 넘겨받는 일꾼 흉내. 전체 화면에서 얼굴 하나만 읽는다 */
const worker = (opened, looks) => { const reader = makeFace('일꾼'); return () => ({ open: async (kind) => { opened.push(kind); return 'CPU'; }, look: async (p, stamp) => { looks.push(stamp); return { out: { FaceLandmarker: reader.detectForVideo(p, stamp) }, cost: 5 }; }, close() {} }); };
test('두 사람을 보다가 방송 칸을 열어 읽기를 일꾼에게 넘기면 쉬고, 화면 쪽 도구를 모두 닫고, 한 사람 읽기로 이어 간다', async (t) => {
  t.mock.method(console, 'warn', () => {}); world.list = [MIN, { ...JUN, size: 88 }]; const opened = [], looks = [], { tracker, seen, made, closed, mouth } = setup({ picture: async () => video, makeApart: worker(opened, looks) });
  await tracker.start(); await calm(); run(400); tracker.setPeople(true); await calm(); run(2500); tracker.swapPeople(); run(1500); assert.deepEqual(seen.people, [[1, 200], [2, 420]]); assert.ok(mouth() < 0.1, '1번이 된 준을 둘째 도구가 읽고 있다');
  const was = seen.first, n = made.length; await tracker.move({ apart: true }); assert.equal(tracker.info.apart, '켜짐'); assert.equal(tracker.info.people, '쉼'); assert.deepEqual(seen.people, []); assert.equal(tracker.crowd, null); assert.equal(seen.first, was + 1, '이제 전체 화면을 읽으니 정면을 다시 잡는다');
  assert.deepEqual(opened.sort(), ['FaceLandmarker', 'HandLandmarker', 'PoseLandmarker'], '일꾼에게는 한 사람 몫만 켠다'); assert.equal(n, 6); assert.deepEqual(closed.sort(), [...made].sort(), '화면 쪽 도구는 둘째 사람 몫까지 모두 닫는다');
  world.calls = []; for (let i = 0; i < 30; i++) { run(60); await calm(); } assert.ok(looks.length > 20, '일꾼이 읽는다'); assert.ok(world.calls.length && world.calls.every(([kind, size]) => kind === '일꾼' && size === '전체'), '화면 쪽 도구로는 더 읽지 않는다'); assert.equal(seen.status, 'tracking'); assert.ok(mouth() > 0.8, '이제는 가장 크게 보이는 한 사람(민)을 따라 한다');
  // 단추를 껐다 켜거나 팔을 껐다 켜도, 화면 쪽 도구를 다시 켜지 않고 쉰다
  tracker.setPeople(false); assert.equal(tracker.info.people, ''); tracker.setPeople(true); assert.equal(tracker.info.people, '쉼'); tracker.setArms(false); tracker.setArms(true); await calm(); assert.equal(tracker.info.people, '쉼'); assert.equal(made.length, n); assert.equal(opened.length, 3); tracker.stop(); assert.equal(tracker.info.people, '');
});
test('옆 사람 몫을 켜는 도중에 방송 칸을 열면, 늦게 켜진 것까지 닫고 쉰다', async (t) => {
  t.mock.method(console, 'warn', () => {}); world.list = [MIN, JUN]; let go; const until = new Promise((ok) => { go = ok; }), opened = [], looks = [], { tracker, seen, made, closed, mouth } = setup({ late: { kind: 'FaceLandmarker', until }, picture: async () => video, makeApart: worker(opened, looks) });
  await tracker.start(); await calm(); run(400); tracker.setPeople(true); await calm(); assert.equal(tracker.info.people, '준비 중'); assert.deepEqual(made, ['FaceLandmarker', 'PoseLandmarker', 'HandLandmarker', 'FaceLandmarker'], '둘째 얼굴 도구를 켜는 중이다');
  await tracker.move({ apart: true }); assert.equal(tracker.info.people, '쉼'); assert.equal(closed.length, 3, '읽던 도구 세 개를 닫았다'); go(); await calm(); assert.equal(tracker.info.people, '쉼', '다 켜져도 두 사람 보기로 넘어가지 않는다'); assert.deepEqual(closed.sort(), [...made].sort(), '늦게 켜진 둘째 얼굴 도구도 닫는다'); assert.equal(made.length, 4, '나머지는 켜지 않는다'); assert.equal(opened.length, 3, '일꾼에게 더 켜 달라고 하지도 않는다');
  for (let i = 0; i < 30; i++) { run(60); await calm(); } assert.ok(looks.length > 20); assert.ok(mouth() > 0.8); assert.deepEqual(seen.people, []); tracker.stop();
});

/* ---------- 미리보기의 번호표 ---------- */
test('번호표는 거울처럼 뒤집힌 미리보기의 얼굴 자리에 뜬다. 옆으로 긴 카메라는 잘린 만큼 맞춘다', () => {
  assert.deepEqual(onPreview({ x: 160, y: 240, size: 64 }, 640, 480, 160, 120), { x: 120, y: 60, size: 16 }); const wide = onPreview({ x: 320, y: 360, size: 72 }, 1280, 720, 160, 120); assert.ok(Math.abs(wide.x - (80 + 320 / 6)) < 1e-9 && wide.y === 60 && wide.size === 12);
});
test('안내 글은 지금 일어나는 일을 말한다', () => {
  assert.match(noteFor('켜짐', [1, 2]), /1번을 따라/); assert.match(noteFor('켜짐', [1]), /2번이 붙어요/); assert.match(noteFor('켜짐', [2]), /1번이 안 보여요.*2번을 따라/); assert.match(noteFor('준비 중', []), /준비/); assert.match(noteFor('못 켬', []), /못했어요/); assert.match(noteFor('쉼', []), /GNM.*한 사람만/); assert.match(noteFor('쉼', [], false), /방송 칸.*한 사람만.*새로 열면/); assert.equal(noteFor('', []), '');
});
test('단추를 누르면 켜지고 다음에도 기억한다. 안 보이는 사람의 번호표는 감춘다', () => {
  const el = (id) => ({ id, hidden: false, textContent: '', dataset: {}, kids: [], style: { setProperty(k, v) { this[k] = v; } }, attrs: {}, append(...k) { this.kids.push(...k); }, getBoundingClientRect: () => ({ left: 900, top: 16, bottom: 151, width: 180, height: 135 }), clientLeft: 4 }), els = {}, $ = (id) => (els[id] ||= el(id)), press = (id, on) => { $(id).attrs.pressed = on; };
  const kept = new Map(), say = []; globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) }; globalThis.document.createElement = (tag) => el(tag); $('webcam').videoWidth = 640; $('webcam').videoHeight = 480;
  let tell = null, t = 5000, resized = null, left = 900; globalThis.addEventListener = (kind, f) => { if (kind === 'resize') resized = f; }; $('webcam').getBoundingClientRect = () => ({ left, top: 16, bottom: 151, width: 180, height: 135 }); const tracker = { info: { people: '' }, setPeople: (on) => say.push(on), swapPeople: () => say.push('맞바꿈') }, follow = { tracker, onPeople: (f) => { tell = f; } };
  const pair = connectPair({ $, press, follow, now: () => t }); assert.equal(pair.on, false); assert.equal($('tags').hidden, true); assert.equal($('pair').hidden, true); $('two').onclick(); assert.deepEqual(say, [true]); assert.equal($('two').attrs.pressed, true); assert.equal(kept.get(KEPT), '1');
  tracker.info.people = '준비 중'; tell([]); assert.equal($('pair').hidden, false); assert.equal($('tags').hidden, true); assert.equal($('pair_swap').hidden, true); assert.equal($('tags').style.left, '904px'); assert.equal($('pair').style.top, '157px'); left = 700; resized(); assert.equal($('pair').style.left, '700px', '창 크기가 바뀌면 미리보기를 따라간다'); left = 900;
  tracker.info.people = '켜짐'; const people = [{ id: 1, x: 160, y: 240, size: 64, at: t, miss: 0 }, { id: 2, x: 480, y: 240, size: 64, at: t, miss: 0 }, { id: 0, x: 300, y: 200, size: 60, at: t, miss: 0 }]; tell(people); const marks = $('tags').kids; assert.equal(marks.length, 2, '번호가 없는 사람은 아직 안 띄운다'); assert.equal(marks[0].kids[1].textContent, '1번'); assert.match(marks[0].style.transform, /^translate\(129\.0px, 63\.5px\)/); assert.match($('pair_note').textContent, /1번을 따라/);
  t += 900; people[0].miss = 3; people[1].at = t; tell(people); assert.equal(marks[0].style.opacity, 0); assert.equal(marks[1].style.opacity, 1); assert.match($('pair_note').textContent, /1번이 안 보여요/); tell([people[1]]); assert.equal(marks[0].hidden, true);
  $('pair_swap').onclick(); assert.equal(say.at(-1), '맞바꿈'); $('two').onclick(); assert.equal(say.at(-1), false); assert.equal(kept.get(KEPT), ''); kept.set(KEPT, '1'); say.length = 0; connectPair({ $, press, follow }); assert.deepEqual(say, [true], '지난번에 켜 두었으면 켠 채로 시작한다');
});
