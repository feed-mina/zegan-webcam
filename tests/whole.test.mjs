// 온몸 3D 나: 옷 자르기, 뼈 옮기기, 머리카락 길, 머리 길이 짐작. 15MB 모델 없이, 뼈 자리만 적어 둔 표로 돈다
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { cut, cloth } from '../src/whole/clothes.js'; import { hairMaterial } from '../src/whole/hair.js'; import { SELF } from '../src/whole/self.js'; import { frame } from '../src/whole/frame.js'; import { createRig, NAMES } from '../src/whole/rig.js'; import { strand, dice, KINDS } from '../src/whole/hair.js'; import { guessHair } from '../src/whole/whole.js';
import { GNMBodyModel } from '../src/soft/gnm/GNMBodyModel.js'; import { even } from '../src/me3d/even.js'; import { pose } from '../src/anime/drive.js'; import { createBody } from '../src/soft/body.js'; import { STAND } from '../src/anime/torso.js';

test('옷은 끝단에서 매끈하게 잘린다', () => {
  const height = [0, 0, 1, 1], { points, triangles } = cut([0, 1, 2, 1, 3, 2], height.map((y) => y - 0.25)); assert.equal(triangles.length % 3, 0);
  for (const [a, b, k] of points) { const y = height[a] * (1 - k) + height[b] * k; assert.ok(y >= 0.25 - 1e-9, `${y}`); } assert.ok(points.filter(([a, b, k]) => Math.abs(height[a] * (1 - k) + height[b] * k - 0.25) < 1e-9).length >= 3); assert.equal(cut([0, 1, 2], [-1, -1, -1]).triangles.length, 0);
});

const J = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'gnm-joints.json')));
function skeleton() { const b = Object.create(GNMBodyModel.prototype), n = J.names.length; return Object.assign(b, { jointCount: n, deformationJointCount: J.rigJoints.length, jointNames: J.names, jointParents: J.parents, jointIndex: new Map(J.names.map((k, i) => [k, i])), bindJoints: Float32Array.from(J.joints), boneFrames: Float32Array.from(J.frames), rigJoints: J.rigJoints, rigTwistDrivers: J.drivers, rigTwistFractions: J.fractions, rotations: new Float32Array(n * 3), translation: new Float32Array(3), jointRotations: new Float64Array(n * 9), jointPositions: new Float64Array(n * 3), skinMatrices: new Float32Array(J.rigJoints.length * 16), _worldAxisAngles: new Float64Array(n * 3), _localRotation: new Float64Array(9), _twistRotation: new Float64Array(9), _rigRotation: new Float64Array(9) }); }
const rest = createBody().step(null, 0.1), eye = (open) => ({ open, squint: 0 }), act = (o = {}) => ({ gap: 0, width: 0, pucker: 0, sl: 0, sr: 0, L: eye(1), R: eye(1), bL: { y: 0, tilt: 0 }, bR: { y: 0, tilt: 0 }, gx: 0, gy: 0, head: [0, 0, 0], ...rest, torso: { lean: 0, twist: 0, bow: 0, shrug: 0, hipTwist: 0 }, legs: { on: 1, ...STAND }, breath: 0, ...o });
/** 화면에서 보이는 방향. 몸을 뒤집어 그리므로 x 를 바꾼다 */
function move(o) { const body = skeleton(), rig = createRig(body); rig.measure(); pose(rig.vrm, act(o)); rig.apply(); const at = (n) => [0, 1, 2].map((a) => body.jointPositions[body.jointIndex.get(n) * 3 + a]); return { body, at, way: (a, b) => { const p = at(a), q = at(b), d = q.map((v, i) => (v - p[i]) * (i ? 1 : -1)), l = Math.hypot(...d); return d.map((v) => v / l); } }; }
const near = (a, b, most, why) => { const l = Math.hypot(...b), dot = a.reduce((s, v, i) => s + v * b[i] / l, 0); assert.ok(dot > Math.cos(most), `${why}: ${a.map((v) => v.toFixed(2))} ≠ ${b}`); };

test('뼈 이름은 모두 온몸 모델에 있다', () => { for (const n of Object.values(NAMES)) assert.ok(J.names.includes(n), n); });
test('화면의 왼팔을 들면 이 몸의 오른팔이 잰 방향을 본다', () => {
  const up = [0.75, 0.45, 0.2], fore = [0.15, 0.95, 0.25], m = move({ armL: { ...rest.armL, up, fore, hand: fore, palm: [0, 0, 1], curl: [0, 0, 0, 0, 0] } });
  near(m.way('right_arm', 'right_elbow'), up, 0.12, '위팔'); near(m.way('right_elbow', 'right_hand'), fore, 0.12, '아래팔'); near(m.way('right_hand', 'right_hand_middle_1'), fore, 0.15, '손'); near(m.way('left_arm', 'left_elbow'), rest.armR.up, 0.12, '쉬는 팔');
});
test('무릎을 들면 다리가 따라가고, 딛은 발은 바닥에 있다', () => {
  const stand = move({}), up = [0.1, -0.35, 0.93], m = move({ legs: { on: 1, L: { up, low: [0, -1, -0.1], toe: [0.1, 0, 1] }, R: STAND.R } }); near(m.way('right_leg', 'right_knee'), up, 0.1, '허벅지'); assert.ok(m.at('right_foot')[1] > m.at('left_foot')[1] + 0.15);
  for (const p of [stand, m]) assert.ok(Math.abs(Math.min(p.at('left_foot')[1], p.at('right_foot')[1]) - J.joints[J.names.indexOf('left_foot') * 3 + 1]) < 0.02); const sit = { up: [0.25, -0.45, 0.85], low: [0.05, -1, -0.35], toe: [0.2, 0, 1] }, down = move({ legs: { on: 1, L: sit, R: { ...sit, up: [-0.25, -0.45, 0.85], low: [-0.05, -1, -0.35] } } }); assert.ok(down.at('hips')[1] < stand.at('hips')[1] - 0.15, '앉으면 골반이 내려간다');
});
test('숫자가 깨지지 않는다', () => { const { body } = move({ head: [0.4, 0.8, 0.4], armL: { ...rest.armL, up: [0, 1, 0], fore: [0, 1, 0], curl: [1, 1, 1, 1, 1] } }); assert.ok(body.skinMatrices.every(Number.isFinite)); });

test('머리카락은 머리뼈를 뚫지 않고, 고른 길이까지 내려온다', () => {
  const centre = [0, 1.632, 0.022], reach = () => 0.095, wall = () => (9), rnd = dice(5);
  for (const kind of ['short', 'bob', 'long', 'tied']) for (const fringe of [false, true]) for (let i = 0; i < 60; i++) {
    const path_ = strand([(rnd() - 0.5) * 6.2, 0.1 + rnd() * 1.7, rnd()], { kind, fringe, part: 0.4, low: KINDS[kind] }, reach, centre, (x, y, front) => (front ? -9 : 9), rnd); assert.equal(path_.length, 14); assert.ok(path_.flat().every(Number.isFinite));
    for (const p of path_) if (p[1] > centre[1]) assert.ok(Math.hypot(...p.map((v, a) => v - centre[a])) > 0.0945, `${kind} ${p}`); if (kind === 'long') { const end = path_.at(-1)[1]; assert.ok(end < 1.32 || fringe); } if (kind === 'short') assert.ok(path_.at(-1)[1] > 1.5);
  }
});
test('양쪽 턱 옆이 모두 어두울 때만 내려온 머리로 본다', () => {
  const l = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 })); l[234] = { x: 0.35, y: 0.5 }; l[454] = { x: 0.65, y: 0.5 }; l[152] = { x: 0.5, y: 0.7 }; l[10] = { x: 0.5, y: 0.3 }; l[9] = { x: 0.5, y: 0.42 }; l[108] = { x: 0.45, y: 0.38 }; l[337] = { x: 0.55, y: 0.38 };
  const tone = { skin: [200, 160, 130], hair: [35, 28, 22] }, photo = (dark) => ({ width: 200, height: 200, getContext: () => ({ getImageData: (x, y, w, h) => { const c = dark((x + w / 2) / 200, (y + h / 2) / 200) ? tone.hair : [210, 205, 200], data = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < data.length; i += 4) data.set([...c, 255], i); return { data }; } }) });
  assert.equal(guessHair(photo(() => false), l, tone).kind, 'short'); assert.equal(guessHair(photo((x) => x > 0.6), l, tone).kind, 'short'); assert.equal(guessHair(photo((x, y) => (x < 0.36 || x > 0.64) && y < 0.75), l, tone).kind, 'bob'); assert.equal(guessHair(photo((x) => x < 0.36 || x > 0.64), l, tone).kind, 'long'); assert.equal(guessHair(photo((x, y) => y < 0.45), l, tone).fringe, true);
});

/** 한쪽이 어두운 가짜 얼굴 사진: 고른 살색에 빛만 비스듬히 준다 */
test('사진의 그늘을 걷어내면 얼굴 양쪽이 같은 살색이 된다', () => {
  const w = 240, h = 300, l = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 })), ring = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
  ring.forEach((k, i) => { const a = i / ring.length * Math.PI * 2; l[k] = { x: 0.5 + 0.3 * Math.sin(a), y: 0.5 - 0.36 * Math.cos(a), z: 0 }; }); l[6] = { x: 0.5, y: 0.42, z: 0 };
  const data = new Uint8ClampedArray(w * h * 4), at = (x, y) => (Math.round(y * h) * w + Math.round(x * w)) * 4; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = 0.35 + 0.65 * x / w, i = (y * w + x) * 4; [210, 165, 135].forEach((c, a) => { data[i + a] = c * k; }); data[i + 3] = 255; }
  // 관자놀이에 머리카락 한 줄
  for (let y = 100; y < 140; y++) for (let x = 60; x < 68; x++) for (let a = 0; a < 3; a++) data[(y * w + x) * 4 + a] = 18;
  const before = data[at(0.68, 0.6)] - data[at(0.32, 0.6)], got = even(data, w, h, l), after = Math.abs(data[at(0.68, 0.6)] - data[at(0.32, 0.6)]); assert.ok(before > 40 && after < 10, `${before} → ${after}`); assert.ok(got.dark > 0.5, '왼쪽이 어둡다');
  assert.ok(Math.abs(data[at(0.265, 0.4)] - got.tone[0]) < 25, '머리카락이 얼굴에 묻지 않는다'); assert.ok(Math.abs(got.tone[0] / got.tone[2] - 210 / 135) < 0.1, '살색의 색감은 그대로'); assert.ok(Math.abs(data[at(0.03, 0.03)] - got.tone[0]) < 2, '얼굴 밖은 살색');
});

test('옷과 머리카락이 스스로 내는 빛은 한 값을 함께 써서, 테마가 한 번에 줄일 수 있다', () => {
  for (const m of [cloth([58, 72, 98]), hairMaterial([40, 30, 25])]) {
    const s = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>\n#include <skinnormal_vertex>', fragmentShader: '#include <common>\n#include <normal_fragment_maps>\n#include <normal_fragment_begin>\n#include <color_fragment>\n#include <emissivemap_fragment>\n#include <opaque_fragment>' };
    m.onBeforeCompile(s); assert.equal(s.uniforms.selfLight, SELF); assert.match(s.fragmentShader, /uniform float selfLight;/); assert.match(s.fragmentShader, /\* selfLight;/);
  }
});
test('예시 얼굴 사진은 가로 4, 세로 3 그림판의 가운데에 비율대로 놓인다', () => {
  const calls = [], ink = { set filter(v) { calls.push(['filter', v]); }, drawImage: (...a) => calls.push(a.slice(1)) }; frame(ink, { width: 384, height: 480 }, 640, 480);
  assert.deepEqual(calls, [['filter', 'blur(18px)'], [0, 0, 640, 480], ['filter', 'none'], [128, 0, 384, 480]]);
});

test('카메라가 읽은 몸 점에서 잰 비율대로 모델의 어깨, 팔, 다리 길이를 맞춘다', async () => {
  const { measure, modelRatios, fitTo, createGauge, PARTS } = await import('../src/whole/fit.js');
  // 값 하나가 길이 하나를 곧게 늘리는 작은 몸. 진짜 모델과 같은 이름의 관절만 가진다
  const names = ['arm', 'elbow', 'hand', 'leg', 'knee', 'foot'].flatMap((j) => [`left_${j}`, `right_${j}`]);
  const stand = (id) => { const g = (k) => 1 + 0.07 * id[k], sh = 0.18 * g(10), hip = 0.10 * g(13), up = 0.27 * g(11), low = 0.24 * g(12), th = 0.42 * g(14), shin = 0.40 * g(15), at = {}; for (const s of [1, -1]) { const n = s > 0 ? 'left' : 'right'; at[`${n}_arm`] = [s * sh, 1.4, 0]; at[`${n}_elbow`] = [s * (sh + up), 1.4, 0]; at[`${n}_hand`] = [s * (sh + up + low), 1.4, 0]; at[`${n}_leg`] = [s * hip, 0.9, 0]; at[`${n}_knee`] = [s * hip, 0.9 - th, 0]; at[`${n}_foot`] = [s * hip, 0.9 - th - shin, 0]; } return Float32Array.from(names.flatMap((n) => at[n])); };
  const make = () => { const b = { jointNames: names, identity: new Float32Array(42), setIdentityCoefficient(k, v) { b.identity[k] = v; b.bindJoints = stand(b.identity); } }; b.bindJoints = stand(b.identity); return b; };
  const me = make(), truth = { 10: 1.2, 11: -0.8, 12: 0.6, 13: 0.5, 14: 1.1, 15: -1.3 }; for (const k in truth) me.setIdentityCoefficient(Number(k), truth[k]);
  // 카메라는 몸을 다른 크기로, 위아래를 뒤집어 읽는다. 비율만 쓰므로 상관없어야 한다
  const POINT = { arm: [11, 12], elbow: [13, 14], hand: [15, 16], leg: [23, 24], knee: [25, 26], foot: [27, 28] }, world = (hide = []) => { const w = []; names.forEach((n, i) => { const [side, j] = n.split('_'), at = POINT[j][side === 'left' ? 0 : 1]; w[at] = { x: me.bindJoints[i * 3] * 1.7, y: -me.bindJoints[i * 3 + 1] * 1.7, z: 0.3, visibility: hide.includes(j) ? 0.2 : 0.9 }; }); return w; };
  const gauge = createGauge(); for (let i = 0; i < 10; i++) gauge.add(world()); const mine = make(), fit = fitTo(mine, gauge.result());
  for (const k in truth) assert.ok(Math.abs(fit[k] - truth[k]) < 1e-3, `${k}: ${fit[k]}`); for (const k in fit) mine.setIdentityCoefficient(Number(k), fit[k]);
  const a = modelRatios(me), b = modelRatios(mine); for (const part in PARTS) assert.ok(Math.abs(a[part] - b[part]) < 1e-4, part);
  // 책상 앞: 다리가 안 보이면 다리 값은 건드리지 않는다. 골반까지 안 보이면 아무것도 재지 않는다
  const desk = measure(world(['knee', 'foot'])); assert.ok(desk.shoulder > 0 && desk.upperArm > 0 && !('thigh' in desk) && !('shin' in desk)); assert.deepEqual(Object.keys(fitTo(make(), desk)).map(Number).sort((x, y) => x - y), [10, 11, 12, 13]);
  assert.equal(measure(world(['leg'])), null); assert.equal(measure(null), null);
  // 너무 튀는 값은 ±2에서 멈추고, 몇 번 못 본 부분은 내지 않는다
  assert.equal(fitTo(make(), { shoulder: 9 })[10], 2); const few = createGauge(); for (let i = 0; i < 3; i++) few.add(world()); assert.deepEqual(few.result(), {});
});

test('그늘 경계가 입을 지나가도 입술 양쪽이 같은 밝기가 된다', () => {
  const w = 240, h = 300, l = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 })), ring = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
  ring.forEach((k, i) => { const a = i / ring.length * Math.PI * 2; l[k] = { x: 0.5 + 0.3 * Math.sin(a), y: 0.5 - 0.36 * Math.cos(a), z: 0 }; }); l[6] = { x: 0.5, y: 0.42, z: 0 };
  // 입술: 가로로 긴 타원. 0이 윗입술 가운데, 17이 아랫입술 가운데
  const lips = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146]; lips.forEach((k, i) => { const a = Math.PI + i / lips.length * Math.PI * 2; l[k] = { x: 0.5 + 0.12 * Math.cos(a), y: 0.68 - 0.035 * Math.sin(a), z: 0 }; });
  const paint = (shade) => { const data = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, lip = ((x / w - 0.5) / 0.12) ** 2 + ((y / h - 0.68) / 0.035) ** 2 < 1, k = x > w / 2 ? shade : 1; (lip ? [190, 105, 100] : [210, 165, 135]).forEach((c, a) => { data[i + a] = c * k; }); data[i + 3] = 255; } return data; }, at = (x, y) => (Math.round(y * h) * w + Math.round(x * w)) * 4;
  const data = paint(0.45), before = data[at(0.44, 0.68)] - data[at(0.56, 0.68)]; even(data, w, h, l); const after = Math.abs(data[at(0.44, 0.68)] - data[at(0.56, 0.68)]); assert.ok(before > 90 && after < 25, `${before} → ${after}`); assert.ok(data[at(0.44, 0.68)] > data[at(0.44, 0.68) + 1] + 40, '입술 색은 그대로 붉다');
  // 그늘이 없는 사진의 입술은 건드리지 않는다
  const plain = paint(1), was = plain[at(0.56, 0.68)]; even(plain, w, h, l); const flat = paint(1); assert.ok(Math.abs(plain[at(0.56, 0.68)] - plain[at(0.44, 0.68)]) < 4); assert.ok(was === flat[at(0.56, 0.68)]);
});

test('사진의 턱 아래에서 윗옷 무늬를 뜬다: 줄무늬는 남기고, 빛의 기울기와 목의 살은 걷어낸다', async () => {
  const { printOf } = await import('../src/whole/print.js'), w = 320, h = 240, skin = [205, 160, 135], l = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.3, z: 0 })); l[234] = { x: 0.4, y: 0.3, z: 0 }; l[454] = { x: 0.6, y: 0.3, z: 0 }; l[152] = { x: 0.5, y: 0.45, z: 0 };
  // 줄무늬 옷: 왼쪽이 어둡게 찍혔고, 가운데 위에는 목(살색)이 보인다
  const paint = (stripe) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, neck = Math.abs(x - 160) < 14 && y < 160, c = neck ? skin : stripe && (y >> 3) % 2 ? [40, 60, 130] : [220, 215, 200], k = neck ? 1 : 0.6 + 0.4 * x / w; c.forEach((v, a) => { d[i + a] = v * k; }); d[i + 3] = 255; } return d; };
  const p = printOf(paint(true), w, h, l, skin); assert.ok(p && !p.plain); assert.equal(p.data.length, p.width * p.height * 4); assert.ok(p.width >= 100 && p.height >= 80);
  // 얼굴 너비 64점을 14cm로 본다
  assert.ok(Math.abs(p.metres[0] - p.width * 0.14 / 64) < 1e-9);
  const at = (x, y) => (y * p.width + x) * 4, bright = (x, y) => p.data[at(x, y)], rowOf = (want) => { for (let y = 2; y < p.height - 2; y++) if ((((h - p.height + y) >> 3) % 2 === 1) === want && (((h - p.height + y + 2) >> 3) % 2 === 1) === want && (((h - p.height + y - 2) >> 3) % 2 === 1) === want) return y; };
  const lightRow = rowOf(false), darkRow = rowOf(true); assert.ok(bright(10, lightRow) - bright(10, darkRow) > 80, '줄무늬가 남는다');
  assert.ok(Math.abs(bright(6, lightRow) - bright(p.width - 6, lightRow)) < 30, `빛의 기울기가 걷힌다: ${bright(6, lightRow)} ${bright(p.width - 6, lightRow)}`);
  const mid = p.width >> 1; assert.ok(Math.hypot(...[0, 1, 2].map((a) => p.data[at(mid, 2) + a] - skin[a])) > 38, '목의 살색은 옷 색으로 메운다');
  // 무늬 없는 옷은 한 가지 색으로 두고, 옷이 안 보이면(사진 밖이거나 살만 보이면) 뜨지 않는다
  assert.equal(printOf(paint(false), w, h, l, skin).plain, true); const low = l.map((q) => ({ ...q })); low[152] = { x: 0.5, y: 0.9, z: 0 }; assert.equal(printOf(paint(true), w, h, low, skin), null);
  const bare = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) bare.set([...skin, 255], i * 4); assert.equal(printOf(bare, w, h, l, skin), null);
});
