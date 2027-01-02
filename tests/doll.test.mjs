// 인형처럼 다듬기와 캐릭터의 옷 맞추기. 모델 파일 없이, 만든 그림과 통 모양으로 돈다
// 옷 고르기: 소매와 바지 길이, 색, 고른 것 기억하기. 15MB 모델 없이 뼈 자리만 적어 둔 표와 가짜 화면으로 돈다
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { beardZone, polish } from '../src/me3d/doll.js'; import { finder, moves, spread, trunk } from '../src/whole/borrow.js'; import { COLORS, COLOR_NAMES, fields, OUTFITS, SLEEVES } from '../src/whole/clothes.js';
import { DOLL } from '../src/whole/self.js'; import { hairMaterial } from '../src/whole/hair.js'; import { CHOICES, connectMe, KEPT } from '../src/whole/panel.js';
const near = (a, b, e = 1e-4) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < e, `${a} ~ ${b}`));

test('잔주름은 펴고 짙은 선은 남긴다', () => {
  const w = 120, h = 120, data = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = x > 55 && x < 65 ? 0.15 : 1 + 0.06 * Math.sin(y * 1.6); [200, 160, 140].forEach((c, i) => { data[(y * w + x) * 4 + i] = c * v; }); data[(y * w + x) * 4 + 3] = 255; }
  const out = polish(data, w, h, 100, { skin: [200, 160, 140], lips: [170, 90, 90] }), wave = (d) => { let lo = 255, hi = 0; for (let y = 40; y < 80; y++) { const v = d[(y * w + 20) * 4]; lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi - lo; };
  assert.ok(wave(out) < wave(data) * 0.35, `${wave(data)} -> ${wave(out)}`); assert.ok(out[(60 * w + 60) * 4] < 70, '짙은 선'); assert.equal(data[(60 * w + 20) * 4 + 3], 255);
});
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109], LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
const EYES = [[33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7], [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249]], SKIN = [210, 165, 135];
/** 얼굴 점: 둥근 얼굴 안에 눈, 코 밑, 입술을 놓는다. turn 만큼 얼굴을 돌려 놓을 수 있다 */
function points(turn = 0) {
  const l = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 })), round = (list, [cx, cy, rx, ry]) => list.forEach((k, i) => { const a = i / list.length * Math.PI * 2; l[k] = { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a), z: 0 }; });
  OVAL.forEach((k, i) => { const a = i / OVAL.length * Math.PI * 2; l[k] = { x: 0.5 + 0.3 * Math.sin(a), y: 0.5 - 0.36 * Math.cos(a), z: 0 }; }); EYES.forEach((e, i) => round(e, [i ? 0.62 : 0.38, 0.44, 0.05, 0.018])); round(LIPS, [0.5, 0.68, 0.1, 0.03]); l[2] = { x: 0.5, y: 0.58, z: 0 };
  const c = Math.cos(turn), s = Math.sin(turn); return l.map((q) => ({ x: 0.5 + (q.x - 0.5) * c - (q.y - 0.5) * s, y: 0.5 + (q.x - 0.5) * s + (q.y - 0.5) * c, z: 0 }));
}
test('수염 자리는 코 밑부터 턱까지이고 입술과 얼굴 밖은 빠진다. 얼굴이 누워 있어도 따라간다', () => {
  const w = 300, h = 300, wide = 0.59 * w, at = (z, x, y) => z[Math.round(y * h) * w + Math.round(x * w)], up = beardZone(w, h, wide, points());
  assert.ok(at(up, 0.5, 0.78) > 0.9 && at(up, 0.38, 0.72) > 0.9, `턱 ${at(up, 0.5, 0.78)}, 입 옆 ${at(up, 0.38, 0.72)}`); assert.ok(at(up, 0.5, 0.63) > 0.2, `코와 입술 사이 ${at(up, 0.5, 0.63)}`);
  for (const [x, y, what] of [[0.5, 0.68, '입술'], [0.5, 0.57, '코'], [0.35, 0.5, '볼'], [0.5, 0.25, '이마'], [0.38, 0.44, '눈'], [0.05, 0.9, '얼굴 밖'], [0.5, 0.88, '턱 끝 바깥']]) assert.ok(at(up, x, y) < 0.03, `${what} ${at(up, x, y)}`);
  const lying = beardZone(w, h, wide, points(Math.PI / 2)), moved = (x, y) => [0.5 - (y - 0.5), 0.5 + (x - 0.5)]; assert.ok(at(lying, ...moved(0.5, 0.78)) > 0.9 && at(lying, ...moved(0.35, 0.5)) < 0.03 && at(lying, ...moved(0.5, 0.68)) < 0.03, '돌린 얼굴');
});
test('수염 자국은 수염 자리에서만 펴고, 같은 얼룩도 눈썹 높이의 짙은 선은 남긴다', () => {
  const w = 300, h = 300, wide = 0.59 * w, data = new Uint8ClampedArray(w * h * 4), l = points(), dot = (x, y) => (((x * 7919 + y * 104729) % 7) < 3 ? 0.62 : 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = x / w, Y = y / h, beard = ((X - 0.5) / 0.22) ** 2 + ((Y - 0.74) / 0.11) ** 2 < 1, cheek = ((X - 0.3) / 0.06) ** 2 + ((Y - 0.5) / 0.05) ** 2 < 1, line = Math.abs(Y - 0.36) < 0.012 && Math.abs(X - 0.5) < 0.2, v = line ? 0.2 : beard || cheek ? dot(x, y) : 1; SKIN.forEach((c, i) => { data[(y * w + x) * 4 + i] = c * v; }); data[(y * w + x) * 4 + 3] = 255; }
  const rough = (d, cx, cy) => { const v = []; for (let y = Math.round((cy - 0.02) * h); y < (cy + 0.02) * h; y++) for (let x = Math.round((cx - 0.04) * w); x < (cx + 0.04) * w; x++) v.push(d[(y * w + x) * 4]); const m = v.reduce((s, a) => s + a, 0) / v.length; return Math.sqrt(v.reduce((s, a) => s + (a - m) ** 2, 0) / v.length); };
  const tone = { skin: SKIN, lips: [170, 90, 90] }, plain = polish(data, w, h, wide, tone), found = polish(data, w, h, wide, tone, l), before = rough(data, 0.5, 0.8);
  assert.ok(rough(plain, 0.5, 0.8) > before * 0.6, `얼굴 점이 없으면 짙은 얼룩이 선처럼 남는다 ${before.toFixed(1)} → ${rough(plain, 0.5, 0.8).toFixed(1)}`); assert.ok(rough(found, 0.5, 0.8) < before * 0.2, `수염 자리 ${before.toFixed(1)} → ${rough(found, 0.5, 0.8).toFixed(1)}`);
  assert.ok(Math.abs(rough(found, 0.3, 0.5) - rough(plain, 0.3, 0.5)) < 0.5, '볼의 얼룩은 그대로 다룬다'); assert.ok(found[(Math.round(0.36 * h) * w + w / 2) * 4] < 75, `짙은 선 ${found[(Math.round(0.36 * h) * w + w / 2) * 4]}`);
  // 수염 자리는 살빛에 가까워진다
  const mean = (d) => { let s = 0, n = 0; for (let y = Math.round(0.78 * h); y < 0.82 * h; y++) for (let x = Math.round(0.46 * w); x < 0.54 * w; x++) { s += d[(y * w + x) * 4]; n++; } return s / n; }; assert.ok(mean(found) > mean(data) + 8 && mean(found) <= SKIN[0] + 1, `${mean(data).toFixed(0)} → ${mean(found).toFixed(0)}`);
});
test('옷의 몸통은 어깨와 다리 높이가 내 몸에 맞고, 사이에서 끊기지 않는다', () => {
  const at = { leftUpperLeg: [0.08, 0.9, 0], chest: [0, 1.1, 0], leftUpperArm: [0.12, 1.3, 0], neck: [0, 1.36, 0] }, me = { left_leg: [0.1, 1, 0.02], spine_2: [0, 1.25, 0.02], left_arm: [0.18, 1.5, 0.02], neck: [0, 1.6, 0.02] }, f = trunk((k) => at[k], (k) => me[k]);
  near(f(0.08, 0.9, 0), [0.1, 1, 0.02]); near(f(0.12, 1.3, 0), [0.18, 1.5, 0.02]); let last = f(0.1, 0.8, 0); for (let y = 0.801; y < 1.45; y += 0.001) { const p = f(0.1, y, 0); assert.ok(p[1] > last[1] && Math.hypot(...p.map((v, i) => v - last[i])) < 0.006, `${y}`); last = p; }
});
test('팔다리는 내 뼈의 자리와 길이에 맞추고 비틀지 않는다', () => {
  const at = { leftUpperLeg: [0.08, 0.9, 0], leftLowerLeg: [0.08, 0.5, 0] }, me = { left_leg: [0.1, 1, 0], left_knee: [0.14, 0.52, 0.02] }, m = moves((k) => at[k], (k) => me[k]).leftUpperLeg, go = (p) => { const e = m.elements; return [0, 1, 2].map((r) => e[r] * p[0] + e[4 + r] * p[1] + e[8 + r] * p[2] + e[12 + r]); };
  near(go(at.leftUpperLeg), me.left_leg); near(go(at.leftLowerLeg), me.left_knee); const front = go([0.08, 0.9, 0.05]).map((v, i) => v - me.left_leg[i]); assert.ok(front[2] > 0.05 && Math.abs(front[0]) < 0.01, `앞은 그대로 앞이다 ${front}`);
});
test('함께 옮길 때 겹이 다르면 섞지 않는다', () => {
  const n = 40, at = Float32Array.from({ length: n * 3 }, (_, i) => (i % 3 ? 0 : Math.floor(i / 6) * 0.002)), layer = Uint8Array.from({ length: n }, (_, i) => i % 2), only = [...layer.keys()], move = [Float32Array.from(layer, (l) => (l ? 1 : -1)), new Float32Array(n), new Float32Array(n)], out = spread(at, only, layer, move, 0.01, 1);
  for (const i of only) assert.ok(Math.abs(out[i * 3] - (layer[i] ? 1 : -1)) < 1e-5); assert.equal(finder(at, n, 0.01, () => true)(0.01, 0, 0, 2)[0] >= 0, true);
});
test('화면의 옷과 색 고르기는 모두 진짜로 있는 것이고, 얼굴 얹기 단추는 없다', () => {
  { const html = fs.readFileSync(path.join(import.meta.dirname, '../src/room/index.html'), 'utf8'), pick = (id) => [...html.match(new RegExp(`id="${id}">(.*?)</select>`))[1].matchAll(/value="(\w+)"/g)].map((m) => m[1]); assert.doesNotMatch(html, /id="real"/); assert.match(html, /id="me_doll"/);
    for (const k of pick('me_outfit')) assert.ok(k === 'anime' || OUTFITS[k], k); for (const id of ['me_color', 'me_bottom']) for (const k of pick(id)) assert.ok(k === 'auto' || COLORS[k], k);
    assert.deepEqual(pick('me_outfit').filter((k) => k !== 'anime').sort(), Object.keys(OUTFITS).sort(), '옷은 빠짐없이 고를 수 있다'); for (const id of Object.keys(CHOICES)) assert.match(html, new RegExp(`id="${id}"`), id);
    assert.deepEqual(pick('me_hat'), ['both', 'hat', 'scarf', 'none']); assert.match(html, /<label id="me_hatrow" hidden>/, '소품 칸은 마법사 옷을 고를 때만 보인다'); assert.match(html, /<span id="me_bottomname">아래옷 색<\/span>/); }
});

test('인형처럼 다듬는 세기는 살갗과 머리카락이 함께 쓴다', () => {
  const m = hairMaterial([40, 30, 25]), s = { uniforms: {}, vertexShader: '#include <common>\n#include <skinnormal_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>\n#include <normal_fragment_begin>\n#include <opaque_fragment>' };
  m.onBeforeCompile(s); assert.equal(s.uniforms.doll, DOLL); assert.match(s.fragmentShader, /uniform float doll;/); assert.equal(DOLL.value, 0, '3D 나를 만들기 전에는 사진 그대로다');
});

const J = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'gnm-joints.json'))), joint = (n) => J.joints.slice(J.names.indexOf(n) * 3, J.names.indexOf(n) * 3 + 3), mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
test('소매는 민소매, 반소매, 긴소매로, 바지는 발목까지나 무릎 위까지로 자르고, 치마를 입으면 윗옷 끝이 허리 위로 올라간다', () => {
  const arm = joint('left_arm'), elbow = joint('left_elbow'), hand = joint('left_hand'), knee = joint('left_knee'), hips = joint('hips'), out = hand.map((v, i) => v + (v - elbow[i]) / Math.hypot(...hand.map((h, a) => h - elbow[a])) * 0.04);
  const spots = { cap: [arm[0], arm[1] + 0.02, arm[2]], upper: mix(arm, elbow, 0.4), fore: mix(elbow, hand, 0.5), wrist: mix(elbow, hand, 0.97), past: out, thigh: [0.1, 0.7, 0.02], knee, shin: [0.15, 0.3, 0], chest: [0, 1.2, 0.1], waist: [0, hips[1], 0.1] }, names = Object.keys(spots), at = (k) => names.indexOf(k), arms = ['cap', 'upper', 'fore', 'wrist', 'past'];
  const body = { vertexCount: names.length, identityVertices: Float32Array.from(names.flatMap((k) => spots[k])), innerVertices: [], bindJoints: Float32Array.from(J.joints), jointIndex: new Map(J.names.map((k, i) => [k, i])) };
  const part = { arm: Float32Array.from(names, (k) => (arms.includes(k) ? 1 : 0)), left: Uint8Array.from(names, (k) => (k === 'chest' || k === 'waist' ? 0 : 1)) }, cut = (o) => fields(body, part, o), worn = (f, k) => f[at(k)] > 0;
  const short = cut({}), long = cut({ sleeve: SLEEVES.long }), none = cut({ sleeve: SLEEVES.none }), shorts = cut({ leg: knee[1] + OUTFITS.summer.leg }), tucked = cut({ tuck: true });
  assert.deepEqual(arms.map((k) => worn(short.shirt, k)), [true, true, false, false, false], '반소매');
  assert.deepEqual(arms.map((k) => worn(long.shirt, k)), [true, true, true, false, false], '긴소매는 손목 조금 위에서 끝난다');
  assert.deepEqual(arms.map((k) => worn(none.shirt, k)), [true, false, false, false, false], '민소매도 어깨는 덮는다');
  assert.deepEqual(['thigh', 'knee', 'shin'].map((k) => worn(short.pants, k)), [true, true, true], '긴바지'); assert.deepEqual(['thigh', 'knee', 'shin'].map((k) => worn(shorts.pants, k)), [true, false, false], '반바지는 무릎이 보인다');
  assert.ok(worn(short.shirt, 'waist') && !worn(tucked.shirt, 'waist'), '치마 위의 윗옷은 허리에서 끝난다');
  for (const f of [short, long, none, shorts, tucked]) assert.ok(worn(f.shirt, 'chest') && !worn(f.pants, 'upper'), '몸통은 늘 윗옷이 덮고, 바지는 팔을 덮지 않는다');
  // 팔이 길어지면 긴소매도 길어진다
  const longer = { ...body, bindJoints: Float32Array.from(J.joints) }, i = J.names.indexOf('left_hand') * 3, d = hand.map((v, a) => (v - elbow[a]) * 0.25); d.forEach((v, a) => { longer.bindJoints[i + a] += v; });
  const far = Float32Array.from(body.identityVertices); mix(elbow, hand.map((v, a) => v + d[a]), 0.8).forEach((v, a) => { far[at('wrist') * 3 + a] = v; }); assert.ok(fields({ ...longer, identityVertices: far }, part, { sleeve: SLEEVES.long }).shirt[at('wrist')] > 0 && fields({ ...body, identityVertices: far }, part, { sleeve: SLEEVES.long }).shirt[at('wrist')] <= 0, '긴 팔에서는 더 내려온다');
});

test('옷 색은 이름과 값이 짝이 맞고, 옷마다 정해 둔 색이 있다', () => {
  assert.deepEqual(Object.keys(COLOR_NAMES).sort(), Object.keys(COLORS).sort()); for (const c of [...Object.values(COLORS), ...Object.values(OUTFITS).flatMap((o) => o.colors || [])]) assert.ok(c.length === 3 && c.every((v) => Number.isInteger(v) && v >= 0 && v <= 255));
  assert.ok(!('auto' in COLORS) && !('no' in COLORS), '"그대로"와 겹치지 않는다'); for (const [k, o] of Object.entries(OUTFITS)) assert.equal(!!o.colors, k !== 'photo', k);
});

/** 가짜 화면: 고르는 칸만 있는 3D 나 칸 */
function page(stored, lends = false) {
  const els = {}, el = (id, more = {}) => { els[id] = { id, hidden: false, textContent: '', classList: { toggle() {}, contains: () => false }, setAttribute() {}, ...more }; };
  const select = (id, values) => el(id, { type: 'select-one', options: values.map((value) => ({ value })), value: values[0], append(o) { this.options.push(o); } }), range = (id, min, max, value = '0') => el(id, { type: 'range', min: String(min), max: String(max), value });
  for (const id of ['mePanel', 'body3d', 'me_body', 'me_save', 'coat_photo', 'coat_clay', 'coat_wire']) el(id); el('me_lent', { hidden: true, disabled: true }); select('me_hair', ['auto', 'short', 'bob', 'long', 'tied']); select('me_fringe', ['auto', 'yes', 'no']); select('me_outfit', ['photo', 'anime', ...Object.keys(OUTFITS).filter((k) => k !== 'photo')]); select('me_color', ['auto']); select('me_bottom', ['auto']); select('me_hat', ['both', 'hat', 'scarf', 'none']); select('me_print', ['auto', 'no']); el('me_hatrow', { hidden: true }); el('me_bottomname', { textContent: '아래옷 색' });
  range('me_doll', 0, 100, '70'); range('me_height', -1.8, 1.8); range('me_build', -1, 2.6); range('me_shoulder', -0.9, 2);
  const store = new Map(stored === undefined ? [] : [[KEPT, stored]]), calls = [], whole = { on: false, lends, wish: { outfit: 'photo' }, change(next) { calls.push(next); Object.assign(this.wish, next); }, polish(k) { calls.push({ polish: k }); } };
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) }, configurable: true, writable: true }); globalThis.document = { createElement: () => ({}) };
  const me = connectMe({ $: (id) => els[id], press() {}, whole, face: {}, follow: { on: false }, fail() {} }); return { els, calls, store, whole, me };
}
test('고르는 칸: 옷 색 이름을 채우고, 고른 것을 3D 나에 알리고 브라우저에 남긴다', () => {
  const { els, calls, store } = page(); assert.equal(calls.length, 0, '남긴 것이 없으면 처음 모습 그대로다');
  for (const id of ['me_color', 'me_bottom']) { assert.deepEqual(els[id].options.map((o) => o.value), ['auto', ...Object.keys(COLORS)]); assert.equal(els[id].value, 'auto'); assert.equal(els[id].options[1].textContent, COLOR_NAMES.white); }
  for (const id of Object.keys(CHOICES)) assert.equal(typeof els[id][id === 'me_doll' ? 'oninput' : 'onchange'], 'function', id);
  els.me_outfit.value = 'skirt'; els.me_outfit.onchange(); els.me_height.value = '1.2'; els.me_height.onchange(); els.me_doll.value = '40'; els.me_doll.oninput(); assert.deepEqual(calls, [{ outfit: 'skirt' }, { height: 1.2 }, { polish: 0.4 }]); assert.deepEqual(JSON.parse(store.get(KEPT)), { me_outfit: 'skirt', me_height: '1.2', me_doll: '40' });
});
test('고르는 칸: 다음에 열면 남긴 대로 만들고, 없는 값과 범위를 벗어난 값은 버린다', () => {
  const { els, calls } = page(JSON.stringify({ me_outfit: 'dress', me_bottom: 'jeans', me_height: '1.2', me_doll: '35', me_hair: 'mohawk', me_build: '99', me_shoulder: 3, me_sleeve: 'long', other: 'x' }));
  assert.deepEqual(calls, [{ polish: 0.35 }, { outfit: 'dress', bottom: 'jeans', height: 1.2 }]); assert.equal(els.me_outfit.value, 'dress'); assert.equal(els.me_bottom.value, 'jeans'); assert.equal(els.me_doll.value, '35'); assert.equal(els.me_hair.value, 'auto'); assert.equal(els.me_build.value, '0'); assert.equal(els.me_shoulder.value, '0');
  for (const broken of ['{', 'null', '"text"', '[1]', JSON.stringify({ me_doll: '140' })]) assert.equal(page(broken).calls.length, 0, broken);
});
test('고르는 칸: 골라 둔 캐릭터의 옷은 캐릭터가 있는 곳에서만 보이고, 없는 곳에서는 사진 속 옷으로 보인다', () => {
  const kept = JSON.stringify({ me_outfit: 'anime' }), none = page(kept); none.me.show(); assert.equal(none.whole.wish.outfit, 'anime', '고른 것은 잊지 않는다'); assert.equal(none.els.me_outfit.value, 'photo'); assert.ok(none.els.me_lent.hidden && none.els.me_lent.disabled); assert.equal(JSON.parse(none.store.get(KEPT)).me_outfit, 'anime');
  const lent = page(kept, true); lent.me.show(); assert.equal(lent.els.me_outfit.value, 'anime'); assert.ok(!lent.els.me_lent.hidden && !lent.els.me_lent.disabled);
});
test('고르는 칸: 지금 옷에 듣지 않는 칸은 꺼 둔다', () => {
  const { els, me } = page(undefined, true), off = () => ['me_color', 'me_bottom', 'me_print'].map((id) => !!els[id].disabled), pick = (id, v) => { els[id].value = v; els[id].onchange(); };
  assert.deepEqual(off(), [false, false, false], '사진 속 옷은 색과 무늬를 모두 고른다'); pick('me_color', 'red'); assert.deepEqual(off(), [false, false, true], '색을 고르면 사진의 무늬는 쓰지 않는다'); pick('me_color', 'auto');
  pick('me_outfit', 'skirt'); assert.deepEqual(off(), [false, false, true], '정해 둔 옷에는 사진의 무늬가 없다'); pick('me_outfit', 'anime'); assert.deepEqual(off(), [true, true, true], '캐릭터의 옷은 제 색 그대로다');
  me.show(); assert.deepEqual(off(), [true, true, true]); pick('me_outfit', 'photo'); assert.deepEqual(off(), [false, false, false]);
  // 캐릭터가 없는 곳에서는 골라 둔 캐릭터의 옷이 사진 속 옷으로 보이므로 색 칸이 켜진다
  const none = page(JSON.stringify({ me_outfit: 'anime' })); none.me.show(); assert.deepEqual(['me_color', 'me_bottom', 'me_print'].map((id) => !!none.els[id].disabled), [false, false, false]);
});
test('고르는 칸: 마법사 옷을 고르면 소품 칸이 나오고 아래옷 색의 이름이 포인트 색으로 바뀐다', () => {
  const { els, calls, store } = page(), pick = (id, v) => { els[id].value = v; els[id].onchange(); }, seen = () => [!els.me_hatrow.hidden, els.me_bottomname.textContent];
  assert.deepEqual(seen(), [false, '아래옷 색']); pick('me_outfit', 'wizard'); assert.deepEqual(seen(), [true, '포인트 색']); assert.ok(!els.me_color.disabled && !els.me_bottom.disabled && els.me_print.disabled, '색은 고르고, 사진의 무늬는 쓰지 않는다');
  pick('me_hat', 'scarf'); assert.deepEqual(calls, [{ outfit: 'wizard' }, { hat: 'scarf' }]); assert.deepEqual(JSON.parse(store.get(KEPT)), { me_outfit: 'wizard', me_hat: 'scarf' }); pick('me_outfit', 'knit'); assert.deepEqual(seen(), [false, '아래옷 색']);
  const again = page(JSON.stringify({ me_outfit: 'wizard', me_hat: 'none', me_bottom: 'green' })); assert.deepEqual(again.calls, [{ outfit: 'wizard', bottom: 'green', hat: 'none' }]); assert.ok(!again.els.me_hatrow.hidden); assert.equal(again.els.me_bottomname.textContent, '포인트 색'); assert.equal(page(JSON.stringify({ me_hat: 'crown' })).calls.length, 0, '없는 소품은 버린다');
});
