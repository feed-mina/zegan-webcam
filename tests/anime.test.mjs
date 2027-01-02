// 애니메이션 캐릭터: 연기 값 → VRM 표정과 팔 회전, 그리고 VRM 파일을 풀고 다시 묶기. 모델 데이터 없이 돈다
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { Quaternion, Vector3 } from 'three';
import { weigh, armTurns, sure } from '../src/anime/drive.js'; import { unpack } from '../anime/glb.mjs'; import { createBody } from '../src/soft/body.js';
const eye = (open, squint = 0) => ({ open, squint }), act = (o) => ({ gap: 0, pucker: 0, sl: 0, sr: 0, L: eye(1), R: eye(1), bL: { y: 0, tilt: 0 }, bR: { y: 0, tilt: 0 }, ...o });
const close = (v, want, why) => v.toArray().forEach((x, i) => assert.ok(Math.abs(x - want[i]) < 1e-4, `${why}: ${v.toArray().map((n) => n.toFixed(3))} ≠ ${want}`)), unit = (v) => new Vector3(...v).normalize().toArray();

test('무표정은 0, 표정은 맞는 이름으로 간다', () => {
  for (const [k, v] of Object.entries(weigh(act({})))) assert.equal(v + 0, 0, k);
  assert.ok(weigh(act({ gap: 13 })).aa > 0.95); const purse = weigh(act({ pucker: 1 })); assert.ok(purse.ou > 0.7 && purse.aa === 0);
  assert.ok(weigh(act({ sl: 0.8, sr: 0.8 })).smile > 0.7); assert.ok(weigh(act({ bL: { y: 5, tilt: 0 }, bR: { y: 5, tilt: 0 } })).raise > 0.7);
  const wink = weigh(act({ R: eye(0.05) })); assert.ok(wink.blinkRight > 0.95 && wink.blinkLeft === 0);
  const grin = weigh(act({ sl: 1, sr: 1, L: eye(0), R: eye(0) })); assert.ok(grin.joyLeft > 0.95 && grin.blinkLeft < 0.05);
});
test('한쪽 눈의 움직임을 다 더해도 1을 넘지 않는다', () => {
  for (const open of [0, 0.2, 0.4, 0.6, 0.8, 1, 1.2, 1.35]) for (const squint of [0, 1]) for (const s of [0, 0.6, 1]) { const w = weigh(act({ sl: s, sr: s, L: eye(open, squint) })); const sum = w.blinkLeft + w.joyLeft + w.wideLeft + w.squintLeft; assert.ok(sum <= 1.0001, `${open} ${squint} ${s}: ${sum}`); }
});
test('팔 뼈를 돌리면 위팔, 아래팔, 손이 잰 방향을 본다', () => {
  for (const [side, s] of [['left', 1], ['right', -1]]) for (const [up, fore] of [[[0.3, -0.95, 0.06], [0.1, -0.97, 0.22]], [[0.55, -0.7, 0.45], [0.12, 0.95, 0.28]], [[1, 0, 0], [1, 0, 0]], [[0.6, 0.75, 0.1], [0, 1, 0.1]]]) {
    const flip = (v) => [v[0] * s, v[1], v[2]], t = armTurns(side, { up: flip(up), fore: flip(fore), hand: flip(fore), palm: flip([0, 0, 1]) }), start = () => new Vector3(s, 0, 0);
    close(start().applyQuaternion(t.UpperArm), unit(flip(up)), '위팔'); const all = t.UpperArm.clone().multiply(t.LowerArm); close(start().applyQuaternion(all), unit(flip(fore)), '아래팔');
    for (const q of Object.values(t)) assert.ok(Math.abs(q.length() - 1) < 1e-6);
  }
  const still = armTurns('left', { up: [1, 0, 0], fore: [1, 0, 0], hand: [1, 0, 0], palm: [0, -1, 0] }); for (const q of Object.values(still)) assert.ok(q.angleTo(new Quaternion()) < 1e-3, '양팔 벌린 기본 자세');
});
test('쉬는 팔도 셈이 깨지지 않는다', () => { const rest = createBody().step(null, 0.1); for (const [side, arm] of [['left', rest.armL], ['right', rest.armR]]) for (const q of Object.values(armTurns(side, arm))) assert.ok(q.toArray().every(Number.isFinite)); });
test('GLB 를 풀고 조각을 더해 다시 묶어도 숫자와 모르는 확장이 그대로다', () => {
  const hair = unpack(new Uint8Array(fs.readFileSync(path.join(import.meta.dirname, '../anime/hair.glb')))), p = hair.json.meshes[0].primitives[0], was = hair.table(p.attributes.POSITION);
  hair.json.extensions = { VRMC_vrm: { specVersion: '1.0' } }; const extra = hair.put(Float32Array.of(1, 2, 3, 4, 5, 6), 'VEC3', { bounds: true }); hair.json.meshes[0].primitives[0].attributes.NORMAL = extra;
  const file = hair.pack(), again = unpack(new Uint8Array(file)); assert.equal(file.length % 4, 0); assert.equal(file.readUInt32LE(8), file.length); assert.deepEqual(again.table(p.attributes.POSITION), was); assert.deepEqual([...again.table(extra)], [1, 2, 3, 4, 5, 6]); assert.deepEqual(again.json.accessors[extra].max, [4, 5, 6]); assert.equal(again.json.extensions.VRMC_vrm.specVersion, '1.0');
});
test('저장소에 모델 데이터가 섞이지 않는다', () => { const ignore = fs.readFileSync(path.join(import.meta.dirname, '../.gitignore'), 'utf8'); assert.match(ignore, /anime\/cache\//); assert.match(ignore, /anime\/model\//); });
test('지어낸 팔만 버린다: 손목이 화면 안인데 안 보이면 버리고, 화면 밖으로 든 팔과 손이 잡힌 팔은 남긴다', () => {
  const points = (wrist, v) => Array.from({ length: 33 }, (_, i) => (i === 12 ? { x: 0.2, y: 0.9, visibility: 1 } : i === 14 ? { x: 0.14, y: 0.2, visibility: 0.9 } : i === 16 ? { x: 0.44, y: wrist, visibility: v } : { x: 0.7, y: 0.5, visibility: 1 })), arm = { up: [0, 1, 0] };
  assert.equal(sure({ armL: arm, armR: arm }, points(0.22, 0.3)).armL, null); assert.equal(sure({ armL: arm, armR: arm }, points(0.22, 0.3)).armR, arm);
  assert.equal(sure({ armL: arm }, points(-0.2, 0.1)).armL, arm); assert.equal(sure({ armL: arm }, points(0.22, 0.9)).armL, arm); const held = { ...arm, touch: [1, 0, 1, 1] }; assert.equal(sure({ armL: held }, points(0.22, 0.3)).armL, held);
});
test('옆 사람에게 가려 몸 안쪽으로 읽힌 팔은 바깥으로 내려 둔다. 손목이 보이거나 앞으로 모은 팔은 읽은 대로 둔다', () => {
  const points = (v) => Array.from({ length: 33 }, (_, i) => ({ x: 0.4, y: [11, 12].includes(i) ? 0.6 : 0.95, visibility: [15, 16].includes(i) ? v : 0.4 })), inward = (s) => ({ up: [-s * 0.15, -0.95, -0.3], fore: [-s * 0.2, -0.97, -0.1] });
  for (const [side, s] of [['armL', 1], ['armR', -1]]) {
    const hidden = sure({ [side]: inward(s) }, points(0.06))[side]; assert.ok(s * hidden.up[0] >= 0.199 && hidden.up[2] >= 0, `${side} 위팔`); assert.ok(s * hidden.fore[0] >= 0.049 && hidden.fore[2] >= 0, `${side} 아래팔`);
    const shown = inward(s); assert.equal(sure({ [side]: shown }, points(0.9))[side], shown); const wide = { up: [s * 0.3, -0.95, 0.06], fore: [s * 0.1, -0.97, 0.22] }; assert.equal(sure({ [side]: wide }, points(0.06))[side], wide);
    const folded = { up: [-s * 0.1, -0.6, 0.8], fore: [-s * 0.7, 0.1, 0.7] }; assert.equal(sure({ [side]: folded }, points(0.06))[side], folded);
  }
});
