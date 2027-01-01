// 애니메이션 캐릭터의 몸통, 다리, 새 표정, 머리카락 나누기. 3D 로 만든 사람을 가짜 웹캠에 비춰서 시험한다. 모델 데이터 없이 돈다
import test from 'node:test'; import assert from 'node:assert/strict'; import { Object3D, Quaternion, Vector3 } from 'three';
import { createTorso, STAND } from '../src/anime/torso.js'; import { legTurns, pose, weigh } from '../src/anime/drive.js'; import { share, joints, AROUND } from '../src/anime/hair.js'; import { corners, shape } from '../src/anime/extra.js'; import { createBody, mirrorBody } from '../src/soft/body.js';

/** 사람 하나를 세워 웹캠이 읽은 것처럼 바꾼다. 각은 사람 기준: bend 는 자기 오른쪽으로 기울기, bow 는 숙이기, turn 은 자기 왼쪽으로 돌기 */
export function person({ bend = 0, bow = 0, turn = 0, shrug = 0, far = 0.8, seated = true, knee = [0, 0], thigh = [0, 0], side = [0, 0], shift = 0, high = 0 } = {}) {
  const P = Array.from({ length: 33 }, () => new Vector3()), hip = new Vector3(0, 0, 0), torso = (v) => v.applyAxisAngle(new Vector3(0, 1, 0), turn).applyAxisAngle(new Vector3(1, 0, 0), bow).applyAxisAngle(new Vector3(0, 0, 1), bend);
  // 사람 자리: x 는 사람의 왼쪽(화면 오른쪽), y 는 위, z 는 카메라 쪽
  const up = (x, y, z = 0) => torso(new Vector3(x, y, z)).add(hip); P[11] = up(0.18, 0.48 + shrug); P[12] = up(-0.18, 0.48 + shrug); P[0] = up(0, 0.68, 0.10); P[7] = up(0.075, 0.69, 0); P[8] = up(-0.075, 0.69, 0);
  for (const i of [1, 2, 3, 4, 5, 6, 9, 10]) P[i] = up(0, 0.7, 0.08); for (const [s, i] of [[1, 13], [-1, 14]]) { P[i] = up(s * 0.24, 0.2); P[i + 2] = up(s * 0.26, -0.05, 0.05); for (const k of [4, 6, 8]) P[i + k] = up(s * 0.26, -0.12, 0.05); }
  for (const [n, s, i] of [[0, 1, 23], [1, -1, 24]]) { P[i] = new Vector3(s * 0.1, 0, 0); const swing = (v, a) => v.applyAxisAngle(new Vector3(1, 0, 0), a).applyAxisAngle(new Vector3(0, 0, 1), s * side[n]); P[i + 2] = P[i].clone().add(swing(new Vector3(0, -0.42, 0), -thigh[n])); P[i + 4] = P[i + 2].clone().add(swing(new Vector3(0, -0.42, 0), knee[n] - thigh[n])); P[i + 6] = P[i + 4].clone().add(new Vector3(0, -0.05, -0.05)); P[i + 8] = P[i + 4].clone().add(new Vector3(0, -0.06, 0.16)); }
  const eye = new Vector3(shift, high, far), aspect = 4 / 3, landmarks = P.map((p) => { const d = Math.max(0.1, eye.z - p.z), x = 0.5 + (p.x - eye.x) * 1.15 / d / aspect, y = 0.5 - (p.y - eye.y) * 1.15 / d; return { x, y, z: 0, visibility: y < 1 && y > 0 && x > 0 && x < 1 ? 0.95 : 0.1 }; });
  return { landmarks, worldLandmarks: P.map((p) => ({ x: p.x, y: -p.y, z: -p.z, visibility: 1 })) };
}
const DESK = { far: 0.85, high: 0.45 }, WHOLE = { far: 2.6, high: -0.05 };
const run = (from, to, seconds = 1.5) => { const t = createTorso(); for (let i = 0; i < 40; i++) t.see(person(from), 4 / 3, 0.05); let v; for (let i = 0; i < seconds * 20; i++) { t.see(person(to), 4 / 3, 0.05); v = t.step(0.05); } return { ...v, legs: v.legs }; };
const near = (a, b, d, why) => assert.ok(Math.abs(a - b) < d, `${why}: ${a.toFixed(3)} ≠ ${b.toFixed(3)}`);

test('책상 앞(골반이 안 보임)에서도 기울기와 숙이기를 거의 그대로 잰다', () => {
  assert.ok(person(DESK).landmarks[23].y > 1, '골반이 화면 밖이어야 하는 시험');
  const lean = run(DESK, { ...DESK, bend: 0.35 }); near(lean.lean, 0.35, 0.07, '오른쪽으로 20도 → 캐릭터는 왼쪽(+x)'); near(run(DESK, { ...DESK, bend: -0.35 }).lean, -0.35, 0.07, '왼쪽으로');
  near(run(DESK, { ...DESK, bow: 0.35 }).bow, 0.35, 0.10, '숙이기'); assert.ok(run(DESK, { ...DESK, bow: -0.2 }).bow < -0.08, '뒤로 젖히기');
});
test('돌기는 숙이기나 기울기로 새지 않는다', () => { const v = run(DESK, { ...DESK, turn: 0.4 }); assert.ok(Math.abs(v.twist) > 0.3); near(v.bow, 0, 0.08, '숙이기'); near(v.lean, 0, 0.06, '기울기'); });
test('으쓱은 어깨만 올렸을 때 나오고, 숙일 때는 거의 안 나온다', () => { assert.ok(run(DESK, { ...DESK, shrug: 0.05 }).shrug > 0.6); assert.ok(run(DESK, { ...DESK, bow: 0.3 }).shrug < 0.25); assert.equal(run(DESK, DESK).shrug < 0.01, true); });
test('처음부터 비스듬히 앉아 있어도 그 자세가 기준이다', () => { const v = run({ ...DESK, bend: 0.12, shift: 0.1 }, { ...DESK, bend: 0.12, shift: 0.1 }); near(v.lean, 0, 0.01, '기울기'); near(v.bow, 0, 0.01, '숙이기'); });
test('다리는 보일 때만 읽고, 안 보이면 서 있는 자세로 돌아온다', () => {
  assert.ok(run(DESK, DESK).legs.on < 0.01); const v = run(WHOLE, { ...WHOLE, thigh: [0, 1.2], knee: [0, 1.4] }); assert.ok(v.legs.on > 0.95);
  assert.ok(v.legs.L.up[2] > 0.6, '사람의 오른 무릎을 들면 캐릭터의 왼 무릎이 앞으로'); assert.ok(Math.abs(v.legs.R.up[2]) < 0.1); assert.ok(run(WHOLE, { ...WHOLE, side: [0, 0.6] }).legs.L.up[0] > 0.4, '옆으로 벌리기');
  const t = createTorso(); for (let i = 0; i < 60; i++) { t.see(person({ ...WHOLE, thigh: [0, 1.2] }), 4 / 3, 0.05); t.step(0.05); } t.lose(); let w; for (let i = 0; i < 80; i++) w = t.step(0.05); near(w.legs.L.up[2], new Vector3(...STAND.L.up).normalize().z, 0.05, '서 있는 자세');
});
test('무릎은 앞으로만 접히고, 다리 뼈는 잰 방향을 본다', () => {
  const down = () => new Vector3(0, -1, 0), leg = { up: [0.1, -0.7, 0.7], low: [0, -1, -0.1], toe: [0.2, 0, 1] }, q = legTurns(leg); assert.ok(down().applyQuaternion(q.UpperLeg).distanceTo(new Vector3(...leg.up).normalize()) < 1e-5); assert.ok(down().applyQuaternion(q.LowerLeg).distanceTo(new Vector3(...leg.low).normalize()) < 1e-5);
  for (const l of [{ up: [0, -1, -0.4], low: [0, -1, 0.4], toe: [0, 0, 1] }, STAND.L, { up: [0, -1, 0], low: [0, -1, 0], toe: [0, 0, 1] }]) assert.ok(new Vector3(1, 0, 0).applyQuaternion(legTurns(l).UpperLeg).x > 0.95, '허벅지가 뒤집히지 않는다');
});

test('온몸을 보이다가 책상에 앉아도, 앉아 있다가 물러나도 몸이 기운 채로 남지 않는다', () => {
  const t = createTorso(), go = (who, seconds) => { let v; for (let i = 0; i < seconds * 20; i++) { t.see(person(who), 4 / 3, 0.05); v = t.step(0.05); for (const k of ['lean', 'bow', 'twist', 'shrug']) assert.ok(Number.isFinite(v[k]), k); } return v; };
  for (const who of [DESK, WHOLE, { ...DESK, far: 0.6, shift: 0.15 }, WHOLE]) { const v = go(who, 30); near(v.lean, 0, 0.02, '기울기'); near(v.bow, 0, 0.02, '숙이기'); }
  go({ ...DESK, far: 0.7 }, 3); near(go({ ...DESK, far: 0.7, bend: 0.3 }, 2).lean, 0.3, 0.08, '다시 앉은 뒤 기울기');
});

test('옆으로 옮겨 앉으면 곧 바로 서고, 기울인 채로 있으면 기운 채로 있다', () => {
  const t = createTorso(), go = (who, seconds) => { let v; for (let i = 0; i < seconds * 20; i++) { t.see(person({ ...DESK, ...who }), 4 / 3, 0.05); v = t.step(0.05); } return v; };
  go({}, 3); for (const shift of [0.3, -0.15, 0.1]) { assert.ok(Math.abs(go({ shift }, 0.8).lean) > 0.08, '옮기는 동안에는 기울어 보인다'); near(go({ shift }, 3.5).lean, 0, 0.02, `${shift}m 옮겨 앉음`); } const u = createTorso(); let v;
  for (let i = 0; i < 180; i++) { u.see(person({ ...DESK, bend: i < 60 ? 0 : 0.35 }), 4 / 3, 0.05); v = u.step(0.05); } near(v.lean, 0.32, 0.08, '6초 동안 기울이고 있음');
});

/** 뼈만 있는 가짜 캐릭터 */
function doll() {
  const T = { hips: [null, 0, 0.9, 0], spine: ['hips', 0, 0.1, 0], chest: ['spine', 0, 0.12, 0], upperChest: ['chest', 0, 0.12, 0], neck: ['upperChest', 0, 0.14, 0], head: ['neck', 0, 0.08, 0] }, scene = new Object3D(), b = {};
  for (const [n, s] of [['left', 1], ['right', -1]]) Object.assign(T, { [n + 'Shoulder']: ['upperChest', s * 0.03, 0.1, 0], [n + 'UpperArm']: [n + 'Shoulder', s * 0.1, 0, 0], [n + 'LowerArm']: [n + 'UpperArm', s * 0.24, 0, 0], [n + 'Hand']: [n + 'LowerArm', s * 0.22, 0, 0], [n + 'UpperLeg']: ['hips', s * 0.08, -0.04, 0], [n + 'LowerLeg']: [n + 'UpperLeg', 0, -0.4, 0], [n + 'Foot']: [n + 'LowerLeg', 0, -0.39, 0] });
  for (const n in T) { b[n] = new Object3D(); b[n].position.set(...T[n].slice(1)); (b[T[n][0]] || scene).add(b[n]); } const said = {};
  return { b, said, at: (n) => { scene.updateMatrixWorld(true); return b[n].getWorldPosition(new Vector3()); }, way: (n) => { scene.updateMatrixWorld(true); return b[n].getWorldQuaternion(new Quaternion()); }, vrm: { humanoid: { getNormalizedBoneNode: (n) => b[n] || null }, expressionManager: { setValue: (k, v) => { said[k] = v; } }, lookAt: {} } };
}
const eye = { open: 1, squint: 0 }, calm = (o = {}) => { const r = createBody().step(null, 0.1); return { gap: 0, pucker: 0, sl: 0, sr: 0, L: eye, R: eye, bL: { y: 0, tilt: 0 }, bR: { y: 0, tilt: 0 }, gx: 0, gy: 0, head: [0, 0, 0], ...r, ...o }; };
test('기울인 각이 그대로 몸통에 나오고, 얼굴은 잰 쪽을 본다', () => {
  const d = doll(); pose(d.vrm, calm({ torso: { lean: 0.35, twist: 0, bow: 0, shrug: 0, hipTwist: 0 }, head: [0.1, 0.3, 0] })); const top = d.at('neck').sub(d.at('spine')); near(Math.atan2(top.x, top.y), 0.35, 0.12, '기울기');
  const look = new Vector3(0, 0, 1).applyQuaternion(d.way('head')); near(Math.atan2(look.x, look.z), 0.3, 0.02, '고개 돌리기'); near(-Math.asin(look.y), 0.1, 0.02, '끄덕이기');
});
test('몸을 기울이고 돌려도 팔은 웹캠이 본 방향을 가리킨다', () => {
  for (const o of [{}, { bend: 0.3 }, { turn: 0.4 }, { bend: -0.2, turn: -0.3 }]) {
    const p = person({ ...WHOLE, ...o }), want = new Vector3(-(p.worldLandmarks[14].x - p.worldLandmarks[12].x), -(p.worldLandmarks[14].y - p.worldLandmarks[12].y), -(p.worldLandmarks[14].z - p.worldLandmarks[12].z)).normalize(), limb = mirrorBody(p, [], 4 / 3), t = run(WHOLE, { ...WHOLE, ...o });
    const d = doll(), rest = calm(), hand = { hand: limb.armL.fore }; pose(d.vrm, { ...rest, body: limb.body, armL: { ...rest.armL, ...limb.armL, ...hand }, torso: t, legs: t.legs }); const got = d.at('leftLowerArm').sub(d.at('leftUpperArm')).normalize(); assert.ok(got.angleTo(want) < 0.12, `${JSON.stringify(o)}: ${(got.angleTo(want) * 57.3).toFixed(1)}도 어긋남`);
  }
});
test('무릎을 굽히면 앉고, 한 발을 들어도 다른 발은 바닥에 있다', () => {
  const stand = doll(); pose(stand.vrm, calm()); const floor = stand.at('leftFoot').y, tall = stand.at('hips').y, bent = { up: [0, -0.6, 0.8], low: [0, -0.8, -0.6], toe: [0, 0, 1] };
  const sit = doll(); pose(sit.vrm, calm()); pose(sit.vrm, calm({ legs: { on: 1, L: bent, R: bent } })); assert.ok(sit.at('hips').y < tall - 0.12); near(sit.at('leftFoot').y, floor, 1e-3, '발 높이');
  const one = doll(); pose(one.vrm, calm()); pose(one.vrm, calm({ legs: { on: 1, L: bent, R: STAND.R } })); near(one.at('rightFoot').y, floor, 1e-3, '디딘 발'); assert.ok(one.at('leftFoot').y > floor + 0.1);
});
test('한쪽 웃음, 시무룩한 입, 이 하는 입이 따로 나온다', () => {
  const base = calm(), one = weigh({ ...base, sl: 0.8, sr: 0.1 }); assert.ok(one.smileLeft > 0.6 && one.smileRight === 0 && one.smile < 0.2); const sad = weigh({ ...base, sl: -0.4, sr: -0.4, cornerL: -2, cornerR: -2 }); assert.ok(sad.downLeft > 0.4 && sad.smile === 0);
  const e = weigh({ ...base, width: 4 }); assert.ok(e.ih > 0.6 && e.aa === 0); const ee = weigh({ ...base, width: 4, gap: 7 }); assert.ok(ee.ee > ee.aa); assert.ok(weigh({ ...base, bL: { y: 6, tilt: 0 } }).raiseLeft > 0.9);
});
test('반쪽 표정 둘을 더하면 원래 표정과 같다', () => {
  const place = Float32Array.from([0.02, 0, 0.1, -0.02, 0, 0.1, 0.003, 0, 0.1, 0, 0.01, 0.1]), smile = Float32Array.from([0.001, 0.004, 0, -0.001, 0.004, 0, 0, 0.001, 0, 0, 0.0005, 0]), m = corners(place, smile), src = { smile, raise: smile }; assert.ok(m.Left[0] > 0 && m.Right[0] < 0);
  const l = shape('smileLeft', place, src, m), r = shape('smileRight', place, src, m); l.forEach((v, i) => near(v + r[i], smile[i], 1e-8, i)); const down = shape('downLeft', place, src, m); assert.ok(down[1] < -0.004 && Math.abs(down[4]) < 1e-3);
});
test('머리카락 점마다 끄는 힘의 합은 1이고, 정수리는 흔들리지 않는다', () => {
  for (const tall of [0.17, 0.26, 0.40, 0.54]) { const levels = joints(tall), n = levels.length - 1; assert.ok(levels[n] < tall && levels.every((l, i) => !i || l > levels[i - 1]), `마디 ${levels}`);
    for (let a = -3.2; a < 6.4; a += 0.17) for (let d = 0; d <= tall; d += 0.01) for (const free of [0, 0.5, 1]) { const p = share(a, d, levels, free); near(p.reduce((s, x) => s + x[1], 0), 1, free === 0.5 ? 0.26 : 1e-4, '합'); assert.ok(p.length <= 4 && p.every(([b]) => b >= 0 && b <= AROUND * n)); if (d <= levels[0] || free === 0) assert.deepEqual(p.map((x) => x[0]), [0]); } }
  assert.ok(joints(0.54).length > joints(0.26).length, '긴 머리는 마디가 더 많다');
});
