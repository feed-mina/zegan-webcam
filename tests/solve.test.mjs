// 사진에서 실제로 읽은 인식값(samples.json)을 넣어 캐릭터가 거울처럼 맞는 쪽으로 움직이는지 본다
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { solve, smooth } from '../src/solve.js';
const S = JSON.parse(fs.readFileSync(new URL('./samples.json', import.meta.url)));
const ready = () => { const m = {}; for (let i = 0; i < 20; i++) solve(S.portrait.face, null, m); return m; };
const read = (k) => solve(S[k].face, S[k].pose, { ...ready(), height: null }, 0.05, S[k].aspect);

test('정면 사진은 고개가 거의 가운데이고, 웃음이 잡힌다', () => { const r = read('portrait'); for (const v of Object.values(r.head)) assert.ok(Math.abs(v) < 0.08); assert.ok(r.face.mouthSmile > 0.8); assert.ok(r.face.eyeBlinkLeft < 0.3 && r.face.eyeBlinkRight < 0.3); });
test('고개를 20도 기울이면 거울 쪽으로 약 20도 기울인다', () => { const a = read('tilt+20(ccw)').head.tilt * 180 / Math.PI; assert.ok(a < -16 && a > -26, `${a}`); });
test('좌우를 뒤집은 사진은 고개 돌림도 뒤집힌다', () => { const a = read('hands').head.turn, b = read('hands_mirror').head.turn; assert.ok(a > 0.1 && b < -0.1); });
test('두 팔을 벌리면 캐릭터 팔도 양쪽으로 벌어진다', () => { const r = read('pose'); assert.ok(r.arms.L[0] > 0.9 && r.arms.R[0] < -0.9); });
test('사람이 없으면 못 찾았다고 한다', () => { const r = read('empty'); assert.equal(r.found, false); });
test('한쪽 눈만 감으면 화면의 같은 쪽 눈이 감긴다', () => { const r = solve({ blendshapes: { eyeBlinkLeft: 0.9, eyeBlinkRight: 0.05 } }, null, {}); assert.equal(r.face.eyeBlinkRight, 1); assert.equal(r.face.eyeBlinkLeft, 0); });
test('떨림 줄이기는 몇 번 안에 새 값에 도착하고 이상한 숫자를 만들지 않는다', () => { let a = null; for (let i = 0; i < 12; i++) a = smooth(a, i ? read('hands') : read('portrait'), 0.05); assert.ok(Math.abs(a.head.tilt - read('hands').head.tilt) < 0.02); assert.ok(!JSON.stringify(a).includes('null')); });
