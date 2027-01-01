// 마법사 의상: 재는 도구, 옷감, 그리고 통으로 만든 가짜 몸에 한 벌을 지어 보기
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { cloth, COLORS, fields, limbs, OUTFITS, sew } from '../src/whole/clothes.js'; import { evenLine, evenRing, follow, hat, pairOf, robe, sheet, WIZARD } from '../src/whole/wizard.js';
const J = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'gnm-joints.json'))), joint = (n) => J.joints.slice(J.names.indexOf(n) * 3, J.names.indexOf(n) * 3 + 3), mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), lin = (v) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const near = (a, b, e, why) => assert.ok(Math.abs(a - b) < e, `${why || ''} ${a} ~ ${b}`), rig = [...J.rigJoints], slot = (name) => rig.indexOf(J.names.indexOf(name));

test('둘레와 줄의 빈 칸은 가까운 값으로 채우고 고르게 편다', () => {
  assert.deepEqual([...evenRing([2, 2, 2, 2, 2, 2], 0)], [2, 2, 2, 2, 2, 2], '고른 값은 그대로다');
  const ring = evenRing([0, 0, 0, 3, 0, 0, 0, 0], 0, 0); assert.deepEqual([...ring], [3, 3, 3, 3, 3, 3, 3, 3], '하나만 재어도 둘레를 다 채운다'); assert.deepEqual([...evenRing([0, 0, 0], 0)], [0, 0, 0], '잰 것이 없으면 빈 그대로다');
  const round = evenRing([1, 0, 0, 0, 0, 5], 0, 0); near(round[0], 1, 1e-6); near(round[5], 5, 1e-6); assert.ok(round[1] > 0.9 && round[1] < 5.1 && round[4] > 0.9 && round[4] < 5.1, '둘레는 끝과 처음이 이어진다');
  const line = evenLine([-9, -9, 4, -9, 8, -9], -9, 0); assert.deepEqual([...line], [4, 4, 4, 4, 8, 8], '줄은 양 끝이 이어지지 않는다'); const soft = evenLine([0, 0, 6, 0, 0], 99, 1); assert.ok(soft[2] < 6 && soft[1] > 0 && soft[0] < soft[1], '이웃과 고르게 편다');
});

test('목도리의 다른 줄은 고른 색이 밝으면 짙게, 어두우면 밝게 짝짓는다', () => {
  assert.deepEqual(pairOf(WIZARD.accent), WIZARD.pale); for (const k of ['yellow', 'white', 'beige', 'pink', 'sky']) assert.deepEqual(pairOf(COLORS[k]), [58, 56, 70], k); for (const k of ['black', 'navy', 'red', 'brown', 'green', 'purple']) assert.deepEqual(pairOf(COLORS[k]), WIZARD.pale, k);
  assert.ok(Math.max(...WIZARD.robe) < 90 && WIZARD.trim[0] > WIZARD.trim[2], '처음 색은 짙은 천과 금색 띠다');
});

test('격자 천은 가로로 이어 붙일 수 있고, 같은 뼈는 합쳐 네 개까지만 남긴다', () => {
  const body = { rigJoints: J.rigJoints, jointIndex: new Map(J.names.map((k, i) => [k, i])) }, spot = (u, t) => ({ p: [Math.cos(u * Math.PI * 2), t, Math.sin(u * Math.PI * 2)], w: [['hips', 0.25], ['hips', 0.25], ['neck', 0.5], ['nobody', 3], ['head', 0.00001]], c: [u, t, 0] });
  const open = sheet(body, 6, 3, spot), closed = sheet(body, 6, 3, spot, true); assert.equal(open.attributes.position.count, 7 * 4); assert.equal(closed.attributes.position.count, 6 * 4); assert.equal(open.index.count, 6 * 3 * 6); assert.equal(closed.index.count, 6 * 3 * 6); assert.ok(Math.max(...closed.index.array) < 24);
  const who = [...closed.attributes.skinIndex.array.slice(0, 4)], much = [...closed.attributes.skinWeight.array.slice(0, 4)]; assert.deepEqual(who.slice(0, 2).sort(), [slot('hips'), slot('neck')].sort()); near(much[0], 0.5, 1e-6); near(much[1], 0.5, 1e-6); assert.deepEqual(much.slice(2), [0, 0], '없는 뼈와 아주 작은 몫은 버린다');
  assert.equal(closed.attributes.color.count, 24); assert.equal(sheet(body, 2, 2, (u, t) => ({ p: [u, t, 0], w: [['hips', 1]] })).attributes.color, undefined, '색을 주지 않으면 색 칸도 없다'); assert.ok(closed.attributes.normal.array.every(Number.isFinite));
});

test('통이 따라갈 뼈: 허리 위는 등뼈, 아래는 두 다리, 무릎 아래는 종아리이고 몫의 합은 늘 1이다', () => {
  const along = follow(joint), sum = (list, pick) => list.filter(([k]) => pick.test(k)).reduce((s, [, w]) => s + w, 0), hips = joint('hips')[1], knee = joint('left_knee')[1];
  for (const y of [1.3, 1.1, hips, 0.8, 0.6, knee, 0.3, 0.1]) for (const x of [-0.2, -0.03, 0, 0.05, 0.2]) near(sum(along(x, y), /./), 1, 1e-6, `(${x}, ${y})`);
  assert.ok(sum(along(0, 1.15), /spine/) > 0.99, '가슴은 등뼈만'); assert.ok(sum(along(0.1, 0.6), /^left_leg$/) > 0.8 && sum(along(-0.1, 0.6), /^right_leg$/) > 0.8, '허벅지는 제 쪽 다리'); assert.ok(sum(along(0.12, 0.2), /^left_knee$/) > 0.8, '정강이는 무릎 아래 뼈'); near(sum(along(0, 0.6), /^left_/), sum(along(0, 0.6), /^right_/), 1e-6, '가운데는 두 다리가 반씩');
});

test('옷감은 모두 셰이더 하나를 함께 쓰고, 옷감마다 다른 값(짜임, 주름, 윤기, 안감, 앞섶의 띠)은 값으로만 넘긴다', () => {
  const shade = (m) => { const s = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <normal_fragment_maps>\n#include <color_fragment>\n#include <emissivemap_fragment>' }; m.onBeforeCompile(s); return s; };
  const wide = Array.from({ length: 16 }, (_, i) => 0.06 + i * 0.004), plain = cloth([50, 52, 80]), lined = cloth([50, 52, 80], { lining: [102, 62, 136] }), shiny = cloth([50, 52, 80], { sheen: 0.9 }), banded = cloth([50, 52, 80], { lining: [102, 62, 136], edge: { color: [202, 164, 92], front: 0.05, above: 0.9, from: 1.4, span: 0.5, wide } }), dyed = cloth([255, 255, 255], { tinted: true });
  // 옷감마다 셰이더를 따로 만들면 옷을 처음 고를 때 그만큼 화면이 멈춘다. 그래서 이름표도, 셰이더의 글도 하나여야 한다
  const all = [plain, lined, shiny, banded, dyed, cloth([50, 52, 80], { crease: 0.1 }), cloth([50, 52, 80], { knit: 0.2 })]; assert.deepEqual([...new Set(all.map((m) => m.customProgramCacheKey()))], ['cloth'], '넣는 값이 달라도 이름표는 하나다'); assert.equal(new Set(all.map((m) => shade(m).fragmentShader)).size, 1, '셰이더의 글이 같다'); assert.equal(new Set(all.map((m) => shade(m).vertexShader)).size, 1);
  const printed = cloth([1, 1, 1], { print: { data: new Uint8Array(16), width: 2, height: 2, metres: [0.3, 0.3] } }); assert.equal(printed.customProgramCacheKey(), 'cloth-print', '사진에서 뜬 무늬를 입힌 옷감만 따로 쓴다'); assert.match(shade(printed).fragmentShader, /texture2D\(sheet/); assert.doesNotMatch(shade(plain).fragmentShader, /texture2D\(sheet/);
  // 값: weave 는 (짜임, 주름, 윤기, 안감이 있는지)
  const weave = (m) => shade(m).uniforms.weave.value.toArray(); assert.deepEqual(weave(plain).map((v) => +v.toFixed(4)), [0.05, 0.35, 0, 0]); assert.equal(weave(lined)[3], 1); near(weave(shiny)[2], 0.9, 1e-6); near(weave(all[5])[1], 0.1, 1e-6); near(weave(all[6])[0], 0.2, 1e-6);
  near(shade(lined).uniforms.lining.value.r, lin(102), 1e-6); near(shade(lined).uniforms.lining.value.b, lin(136), 1e-6);
  const band = shade(banded).uniforms, none = shade(plain).uniforms; near(band.edgeColor.value.r, lin(202), 1e-6); assert.deepEqual(band.edgeFrom.value.toArray().map((v) => +v.toFixed(4)), [0.05, 0.9, 1.4, 2], '앞, 위, 표가 시작하는 높이, 표의 길이(나눈 값)'); assert.equal(band.edgeWide.value.length, 16); wide.forEach((v, i) => near(band.edgeWide.value[i], v, 1e-6));
  assert.equal(none.edgeFrom.value.w, 0, '띠가 없는 옷감은 띠를 그리지 않는다'); assert.ok(none.edgeWide.value.every((v) => v === 0)); assert.equal(none.edgeWide.value.length, 16);
  const text = shade(plain).fragmentShader; assert.match(text, /uniform float edgeWide\[16\];/); assert.match(text, /bool inside = weave\.w > 0\.5 && !gl_FrontFacing; if \(inside\) diffuseColor\.rgb = lining;/); assert.match(text, /else if \(edgeFrom\.w > 0\.0 && vRest\.z > edgeFrom\.x && vRest\.y > edgeFrom\.y && abs\(vRest\.x\) < edgeLimit\(vRest\.y\)\) diffuseColor\.rgb = edgeColor;/); assert.match(text, /fuzz \* weave\.z \* \(inside \? 0\.3 : 1\.0\)/, '안감 쪽은 윤기를 줄인다');
  assert.ok(dyed.vertexColors && !plain.vertexColors); assert.deepEqual(dyed.color.toArray(), [1, 1, 1]);
});

test('천을 펼 때 잡아 둔 가장자리는 제자리에 남는다: 앞섶이 허리에서 둥글게 말리지 않는다', () => {
  const body = person(), P = body.identityVertices, part = limbs(body), field = Float32Array.from(fields(body, part, { sleeve: 0 }).shirt, (f, v) => (part.arm[v] > 0.3 ? -1 : Math.min(f, P[v * 3 + 2] > 0 ? Math.abs(P[v * 3]) - 0.06 : 1))), make = (o) => sew(body, field, { gap: () => 0.02, hem: 0.004, ...o }).attributes.position.array;
  const still = make({ loose: 0 }), free = make({ loose: 30 }), held = make({ loose: 30, pin: () => 1 }), half = make({ loose: 30, pin: () => 0.5 }), g = sew(body, field, { gap: () => 0.02, hem: 0.004, loose: 0 }), index = g.index.array, n = still.length / 3; assert.equal(free.length, still.length); assert.equal(held.length, still.length);
  // 가장자리의 점: 접어 넣은 밑단(맨 끝 줄)과 세모를 함께 쓰는 점들
  const use = new Map(); for (let i = 0; i < index.length; i += 3) for (let e = 0; e < 3; e++) { const a = index[i + e], b = index[i + (e + 1) % 3], k = Math.min(a, b) + '_' + Math.max(a, b); use.set(k, (use.get(k) || 0) + 1); }
  const fold = new Set(); for (const [k, c] of use) if (c === 1) k.split('_').forEach((v) => fold.add(+v)); const rim = new Set(); for (let i = 0; i < index.length; i += 3) { const t = [index[i], index[i + 1], index[i + 2]]; if (t.some((v) => fold.has(v))) t.forEach((v) => { if (!fold.has(v)) rim.add(v); }); } assert.ok(rim.size > 60 && rim.size < n / 3, `${rim.size}`);
  const moved = (a, v) => Math.hypot(a[v * 3] - still[v * 3], a[v * 3 + 1] - still[v * 3 + 1], a[v * 3 + 2] - still[v * 3 + 2]), sum = (a) => [...rim].reduce((t, v) => t + moved(a, v), 0);
  for (const v of rim) assert.ok(moved(held, v) < 1e-6, `잡아 둔 가장자리가 움직였다: ${moved(held, v)}`); assert.ok([...rim].filter((v) => moved(free, v) > 0.001).length > rim.size * 0.25, '잡지 않으면 가장자리가 펴지며 움직인다'); assert.ok(sum(half) < sum(free) * 0.9 && sum(half) > 0, '반만 잡으면 덜 움직인다');
  let inner = 0; for (let v = 0; v < n; v++) if (!rim.has(v) && !fold.has(v) && moved(held, v) > 0.0005) inner++; assert.ok(inner > 20, '가장자리를 잡아도 안쪽의 천은 펴진다');
});

test('넓은 겉소매 속의 팔에는 속옷의 소매를 두지 않는다: 어깨와 손목 쪽만 남긴다', () => {
  const arm = joint('left_arm'), elbow = joint('left_elbow'), hand = joint('left_hand'), spots = { cap: [arm[0], arm[1] + 0.02, arm[2]], upper: mix(arm, elbow, 0.4), low: mix(arm, elbow, 0.9), elbow, past: mix(elbow, hand, 0.15), fore: mix(elbow, hand, 0.55), wrist: mix(elbow, hand, 0.97), chest: [0, 1.2, 0.1] }, names = Object.keys(spots), arms = names.filter((k) => k !== 'chest');
  const body = { vertexCount: names.length, identityVertices: Float32Array.from(names.flatMap((k) => spots[k])), innerVertices: [], bindJoints: Float32Array.from(J.joints), jointIndex: new Map(J.names.map((k, i) => [k, i])) }, part = { arm: Float32Array.from(names, (k) => (k === 'chest' ? 0 : 1)), left: Uint8Array.from(names, (k) => (k === 'chest' ? 0 : 1)) };
  const worn = (o) => { const f = fields(body, part, o).shirt; return arms.filter((k) => f[names.indexOf(k)] > 0); };
  assert.deepEqual(worn({ sleeve: OUTFITS.wizard.sleeve }), ['cap', 'upper', 'low', 'elbow', 'past', 'fore'], '보통 긴소매'); assert.deepEqual(worn({ sleeve: OUTFITS.wizard.sleeve, bare: OUTFITS.wizard.bare }), ['cap', 'upper', 'fore'], '마법사 옷의 속옷'); assert.ok(OUTFITS.wizard.robe && fields(body, part, { bare: OUTFITS.wizard.bare }).shirt[names.indexOf('chest')] > 0);
});

/** 통으로 만든 가짜 몸: 몸통, 머리, 두 팔, 두 다리, 두 발. 진짜 몸과 같은 뼈 자리를 쓴다 */
function person() {
  const at = [], up = [], tri = [], who = [], much = [], V = (p) => p, sub = (a, b) => a.map((v, i) => v - b[i]), len = (a) => Math.hypot(...a), unit = (a) => a.map((v) => v / (len(a) || 1)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // path(t): 가운데, wide(t): [옆 반지름, 앞뒤 반지름], own(t): [[뼈, 몫], …]
  const tube = (path, wide, own, rings, around = 24) => {
    const first = at.length / 3; for (let r = 0; r <= rings; r++) { const t = r / rings, c = path(t), d = unit(sub(path(Math.min(1, t + 0.01)), path(Math.max(0, t - 0.01)))), u = unit(cross(d, [0, 0, 1])), v = cross(d, u), [rx, rz] = wide(t), w = own(t), all = w.reduce((s, x) => s + x[1], 0);
      for (let a = 0; a < around; a++) { const phi = a / around * Math.PI * 2, cs = Math.cos(phi), sn = Math.sin(phi); at.push(...c.map((x, i) => x + u[i] * cs * rx + v[i] * sn * rz)); up.push(...unit(u.map((x, i) => x * cs * rz + v[i] * sn * rx))); for (let k = 0; k < 4; k++) { who.push(w[k] ? slot(w[k][0]) : 0); much.push(w[k] ? Math.round(w[k][1] / all * 65535) : 0); } if (r) { const p = first + (r - 1) * around + a, q = first + (r - 1) * around + (a + 1) % around; tri.push(p, q, p + around, q, q + around, p + around); } } }
  };
  const line = (...stops) => (t) => { const f = Math.min(stops.length - 1.0001, t * (stops.length - 1)), k = Math.floor(f); return mix(stops[k], stops[k + 1], f - k); }, ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, back = ['hips', 'spine_1', 'spine_2', 'spine_3', 'neck'], hips = joint('hips'), neck = joint('neck'), head = joint('head');
  const spine = (y) => { let k = 0; while (k < back.length - 2 && y > joint(back[k + 1])[1]) k++; const t = Math.max(0, Math.min(1, (y - joint(back[k])[1]) / (joint(back[k + 1])[1] - joint(back[k])[1]))); return [[back[k], 1 - t], [back[k + 1], t]]; };
  tube(line([0, hips[1] - 0.09, 0.01], [0, neck[1] + 0.07, 0]), (t) => { const y = hips[1] - 0.09 + t * (neck[1] + 0.16 - hips[1]), thin = ss(neck[1] - 0.05, neck[1] + 0.02, y); return [0.165 - 0.11 * thin, 0.105 - 0.05 * thin]; }, (t) => spine(hips[1] - 0.09 + t * (neck[1] + 0.16 - hips[1])), 36);
  tube(line([0, neck[1] + 0.07, 0.01], [0, head[1] + 0.19, 0.01]), (t) => { const r = 0.02 + 0.075 * Math.sin(Math.PI * Math.min(1, t * 1.1)) ** 0.6; return [r, r * 1.15]; }, () => [['head', 1]], 14);
  for (const s of ['left', 'right']) {
    const a = joint(s + '_arm'), e = joint(s + '_elbow'), h = joint(s + '_hand'), U = len(sub(e, a)), L = len(sub(h, e)), tip = h.map((v, i) => v + (v - e[i]) / L * 0.08);
    tube((t) => { const d = t * (U + L + 0.08); return d < U ? mix(a, e, d / U) : mix(e, tip, (d - U) / (L + 0.08)); }, (t) => [0.046 - 0.014 * t, 0.046 - 0.014 * t], (t) => { const d = t * (U + L + 0.08), bend = ss(U - 0.05, U + 0.05, d), end = ss(U + L - 0.03, U + L + 0.03, d); return [[s + '_arm', (1 - bend)], [s + '_elbow', bend * (1 - end)], [s + '_hand', bend * end]]; }, 90, 14);      // 팔은 촘촘하게: 소매 끝의 가는 띠가 점 사이로 빠지지 않는다
    const l = joint(s + '_leg'), k = joint(s + '_knee'), f = joint(s + '_foot'), toe = joint(s + '_toe_base'), T = len(sub(k, l)), S = len(sub(f, k));
    tube((t) => { const d = t * (T + S); return d < T ? mix(l, k, d / T) : mix(k, f, (d - T) / S); }, (t) => [0.082 - 0.04 * t, 0.082 - 0.04 * t], (t) => { const bend = ss(T - 0.06, T + 0.06, t * (T + S)), top = 1 - ss(0, 0.1, t); return [['hips', top * 0.5], [s + '_leg', (1 - bend) * (1 - top * 0.5)], [s + '_knee', bend]]; }, 44, 16);
    tube(line([f[0], f[1] - 0.03, f[2] - 0.03], [toe[0], toe[1] + 0.02, toe[2] + 0.05]), () => [0.04, 0.035], () => [[s + '_foot', 1]], 6, 12);
  }
  const n = at.length / 3, P = Float32Array.from(at);
  return { vertexCount: n, identityVertices: P, templateVertices: P, bindNormals: Float32Array.from(up), visibleTriangles: Uint32Array.from(tri), innerVertices: [], skinIndices: Uint8Array.from(who), skinWeights: Uint16Array.from(much), bindJoints: Float32Array.from(J.joints), jointIndex: new Map(J.names.map((k, i) => [k, i])), jointNames: J.names, rigJoints: J.rigJoints, deformationJointCount: J.rigJoints.length };
}
const spread = (g) => { const p = g.attributes.position.array, box = [[9, 9, 9], [-9, -9, -9]]; for (let i = 0; i < p.length; i++) { box[0][i % 3] = Math.min(box[0][i % 3], p[i]); box[1][i % 3] = Math.max(box[1][i % 3], p[i]); } return box; };

test('마법사 옷 한 벌: 어깨에서 발목까지 덮고 앞이 열려 있으며, 숫자가 깨지지 않고 몸의 뼈만 따라간다', () => {
  const body = person(), skin = body.identityVertices, part = limbs(body), made = robe(body, skin), plain = robe(body, skin, { scarf: false }), hips = joint('hips'), neck = joint('neck'), hem = joint('left_foot')[1] + 0.035;
  assert.equal(made.parts.length - plain.parts.length, 3, '목도리는 목의 고리 하나와 끝자락 둘이다'); assert.ok(plain.parts.length >= 12, `${plain.parts.length}`);
  for (const [g, m] of made.parts) {
    const p = g.attributes.position.array, w = g.attributes.skinWeight.array, b = g.attributes.skinIndex.array; assert.ok(p.length > 0 && p.every(Number.isFinite), '자리'); assert.ok(g.attributes.normal.array.every(Number.isFinite), '면의 방향'); assert.ok(m.isMeshStandardMaterial);
    const box = spread(g); assert.ok(box[0][1] > hem - 0.02 && box[1][1] < neck[1] + 0.12 && box[0][0] > -0.75 && box[1][0] < 0.75 && box[0][2] > -0.45 && box[1][2] < 0.45, `몸 둘레를 벗어나지 않는다: ${box}`);
    for (let i = 0; i < w.length; i += 4) { const sum = w[i] + w[i + 1] + w[i + 2] + w[i + 3]; if (Math.abs(sum - 1) > 2e-3) assert.fail(`몫의 합 ${sum}`); } assert.ok(Math.max(...b) < body.deformationJointCount); assert.ok(Math.max(...g.index.array) < g.attributes.position.count);
  }
  // 가장 큰 조각이 긴 자락이다: 허리에서 발목까지 내려오고, 앞 가운데는 열려 있고, 아래로 갈수록 퍼진다
  const fall = made.parts.map(([g]) => g).sort((a, b) => b.attributes.position.count - a.attributes.position.count)[0], box = spread(fall), p = fall.attributes.position.array; near(box[0][1], hem, 0.005, '밑단'); near(box[1][1], hips[1] + 0.10, 0.005, '허리');
  let gap = 9, top = 0, low = 0; for (let i = 0; i < p.length; i += 3) { if (p[i + 2] > hips[2] + 0.03) gap = Math.min(gap, Math.abs(p[i])); const r = Math.hypot(p[i], p[i + 2] - hips[2]); if (p[i + 1] > hips[1] + 0.08) top = Math.max(top, r); if (p[i + 1] < hem + 0.03) low = Math.max(low, r); } assert.ok(gap > 0.03, `앞이 열려 있다: ${gap}`); assert.ok(low > top + 0.05, `아래로 퍼진다: ${top} → ${low}`);
  // 넓은 소매 속의 팔만 그리지 않는다
  const a = joint('left_arm'), e = joint('left_elbow'), U = Math.hypot(...e.map((v, i) => v - a[i])); let hid = 0; for (let v = 0; v < body.vertexCount; v++) { const d = [0, 1, 2].reduce((s, i) => s + (skin[v * 3 + i] - a[i]) * (e[i] - a[i]) / U, 0); if (!made.hidden[v]) { if (part.arm[v] > 0.5 && skin[v * 3] > 0) assert.ok(d < 0.18 || d > U + 0.08, `가려져야 할 팔: ${d}`); continue; } hid++; assert.ok(part.arm[v] > 0.5, '몸통과 다리는 그대로 그린다'); if (skin[v * 3] > 0) assert.ok(d > 0.17 && d < U + 0.09, `${d}`); }
  assert.ok(hid > 40, `${hid}`);
  // 윗부분(금색 띠를 그리는 옷감)은 허리 아래까지 내려와 긴 자락 속에 들어간다: 허리에 틈이 보이지 않는다
  const shade = (m) => { const s = { uniforms: {}, vertexShader: '', fragmentShader: '' }; m.onBeforeCompile(s); return s.uniforms; }, waist = hips[1] + 0.10, coats = made.parts.filter(([, m]) => shade(m).edgeFrom.value.w > 0); assert.equal(coats.length, 1, '앞섶의 띠는 윗부분 하나에만 그린다');
  const [coat, wool] = coats[0], cp = coat.attributes.position.array, edge = shade(wool); assert.ok(spread(coat)[0][1] < waist - 0.05, `윗부분의 밑단: ${spread(coat)[0][1]} < ${waist}`); const bin = (x, z) => ((Math.round((Math.atan2(x, z - hips[2]) / Math.PI / 2 + 1) * 24) % 24) + 24) % 24, inR = new Float32Array(24), outR = new Float32Array(24).fill(9); for (let i = 0; i < cp.length; i += 3) if (cp[i + 1] < waist - 0.035 && cp[i + 1] > waist - 0.07) { const k = bin(cp[i], cp[i + 2]); inR[k] = Math.max(inR[k], Math.hypot(cp[i], cp[i + 2] - hips[2])); } for (let i = 0; i < p.length; i += 3) if (p[i + 1] < waist - 0.03 && p[i + 1] > waist - 0.08) { const k = bin(p[i], p[i + 2]); outR[k] = Math.min(outR[k], Math.hypot(p[i], p[i + 2] - hips[2])); }
  let tucked = 0; for (let k = 0; k < 24; k++) if (inR[k] > 0 && outR[k] < 9) { tucked++; assert.ok(inR[k] < outR[k] + 0.002, `자락 속에 들어간 밑단은 자락보다 안쪽이다 (${k}): ${inR[k]} < ${outR[k]}`); } assert.ok(tucked >= 16, `${tucked}`);
  // 띠의 표: 허리에서 잰 앞섶의 자리에서 1.5cm 바깥까지. 긴 자락의 띠는 그 자리에서 같은 너비로 이어지고, 자락의 가장자리는 띠 밑에 숨는다
  const wide = [...edge.edgeWide.value], [, above, from, per] = edge.edgeFrom.value.toArray(); assert.ok(wide.every((v) => v > 0.04 && v < 0.2), `${wide}`); near(above, waist - 0.03, 1e-6); near(from - 1 / per, waist - 0.015, 1e-6, '표는 허리 바로 아래까지');
  let lap = 9; for (let i = 0; i < cp.length; i += 3) if (cp[i + 2] > neck[2] + 0.02 && Math.abs(cp[i + 1] - waist) < 0.008) lap = Math.min(lap, Math.abs(cp[i])); const at = (y) => { const f = Math.max(0, Math.min(1, (from - y) * per)) * 15, k = Math.min(14, Math.floor(f)); return wide[k] + (wide[k + 1] - wide[k]) * (f - k); }; near(at(waist), lap + 0.015, 0.003, '허리에서 띠의 바깥 끝');
  const gold = made.parts.filter(([, m]) => Math.abs(m.color.r - lin(WIZARD.trim[0])) < 1e-6), strips = gold.filter(([g]) => g.attributes.position.count === 4 * 41); assert.equal(strips.length, 2, '긴 자락의 앞 띠는 양쪽에 하나씩');
  for (const [g] of strips) { const q = g.attributes.position.array, xs = []; for (let i = 0; i < q.length; i += 3) if (Math.abs(q[i + 1] - waist) < 1e-6) xs.push(Math.abs(q[i])); assert.equal(xs.length, 4); const a = Math.min(...xs), b = Math.max(...xs); near(a, lap, 0.004, '띠의 안쪽 끝이 윗부분의 앞섶과 만난다'); near(b, at(waist), 0.004, '띠의 바깥 끝도 윗부분의 띠와 만난다'); assert.ok(gap > a + 0.002 && gap < b, `자락의 가장자리(${gap})는 띠(${a}~${b}) 밑에 숨는다`); }
  // 넓은 소매마다 금색 고리가 둘: 소매 끝과, 어깨에서 조금 내려온 자리
  const arm = (s) => { const A = joint(s + '_arm'), H = joint(s + '_hand'), L = Math.hypot(...H.map((v, i) => v - A[i])); return (x, y, z) => [x - A[0], y - A[1], z - A[2]].reduce((t, v, i) => t + v * (H[i] - A[i]) / L, 0); };
  for (const s of ['left', 'right']) { const along = arm(s), rings = gold.filter(([g]) => g.attributes.position.count === 48 * 3 && (g.attributes.position.array[0] > 0) === (s === 'left')).map(([g]) => { const q = g.attributes.position.array; let t = 0; for (let i = 0; i < q.length; i += 3) t += along(q[i], q[i + 1], q[i + 2]) / (q.length / 3); return t; }).sort((a, b) => a - b); assert.equal(rings.length, 2, s); assert.ok(rings[0] > 0.16 && rings[0] < 0.22, `위쪽 고리: ${rings[0]}`); assert.ok(rings[1] > 0.4, `소매 끝의 고리: ${rings[1]}`); }
  // 조끼는 속옷보다 길다: 조끼 아래로 속옷의 밑단이 흰 선으로 보이지 않는다
  const vests = made.parts.filter(([, m]) => Math.abs(m.color.r - lin(WIZARD.vest[0])) < 1e-6 && Math.abs(m.color.b - lin(WIZARD.vest[2])) < 1e-6); assert.equal(vests.length, 1); assert.ok(spread(vests[0][0])[0][1] < hips[1] - 0.045 - 0.006, `조끼의 밑단: ${spread(vests[0][0])[0][1]} (속옷의 밑단: ${hips[1] - 0.045})`);
});

test('마법사 옷의 색: 옷 색은 로브에, 포인트 색은 안감과 목도리의 줄에 들어간다', () => {
  const body = person(), shade = (m) => { const s = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <normal_fragment_maps>\n#include <color_fragment>\n#include <emissivemap_fragment>' }; m.onBeforeCompile(s); return s; };
  const look = (o) => { const { parts } = robe(body, body.identityVertices, o), lined = parts.filter(([, m]) => shade(m).uniforms.weave.value.w > 0.5), knit = parts.filter(([g]) => g.attributes.color); return { parts, lined, knit, inks: new Set(knit.flatMap(([g]) => { const c = g.attributes.color.array, out = []; for (let i = 0; i < c.length; i += 3) out.push([c[i], c[i + 1], c[i + 2]].map((v) => v.toFixed(4)).join()); return out; })) }; };
  const first = look({}), dyed = look({ robe: COLORS.red, accent: COLORS.green }), ink = (c) => c.map((v) => lin(v).toFixed(4)).join();
  assert.ok(first.lined.length >= 4, '윗부분, 자락, 두 소매에 안감이 있다'); for (const [, m] of first.lined) { near(m.color.r, lin(WIZARD.robe[0]), 1e-6); near(shade(m).uniforms.lining.value.b, lin(WIZARD.accent[2]), 1e-6); } for (const [, m] of dyed.lined) { near(m.color.r, lin(COLORS.red[0]), 1e-6); near(shade(m).uniforms.lining.value.g, lin(COLORS.green[1]), 1e-6); }
  assert.equal(first.knit.length, 3); assert.deepEqual([...first.inks].sort(), [ink(WIZARD.accent), ink(WIZARD.pale)].sort(), '목도리는 두 색의 줄무늬다'); assert.deepEqual([...dyed.inks].sort(), [ink(COLORS.green), ink(pairOf(COLORS.green))].sort()); assert.deepEqual([...look({ accent: COLORS.yellow }).inks].sort(), [ink(COLORS.yellow), ink([58, 56, 70])].sort(), '밝은 색에는 짙은 줄을 짝짓는다');
});

test('뾰족모자는 머리와 머리카락을 모두 덮고 머리뼈만 따라가며, 챙과 금색 띠가 있다', () => {
  const body = person(), skin = body.identityVertices, head = joint('head'), hair = []; let top = 0; for (let v = 0; v < body.vertexCount; v++) top = Math.max(top, skin[v * 3 + 1]); for (let a = 0; a < 40; a++) hair.push(Math.sin(a) * 0.105, top - 0.03 - (a % 5) * 0.015, head[2] + Math.cos(a) * 0.105);
  const made = hat(body, skin, Float32Array.from(hair)), small = hat(body, skin, new Float32Array(0)), dyed = hat(body, skin, Float32Array.from(hair), { robe: COLORS.red, accent: COLORS.green }); assert.equal(made.length, 4, '고깔, 챙, 띠 둘');
  const all = made.map(([g]) => spread(g)), tip = Math.max(...all.map((b) => b[1][1])), low = Math.min(...all.map((b) => b[0][1])), wide = Math.max(...all.map((b) => b[1][0] - b[0][0])); assert.ok(tip > top + 0.15 && tip < top + 0.32, `끝: ${tip - top}`); assert.ok(low > head[1] && low < top, `챙의 높이: ${low}`); assert.ok(wide > 0.3 && wide < 0.6, `챙의 너비: ${wide}`);
  for (const [g, m] of made) { assert.ok(g.attributes.position.array.every(Number.isFinite)); const w = g.attributes.skinWeight.array, b = g.attributes.skinIndex.array; for (let i = 0; i < w.length; i += 4) { assert.equal(b[i], slot('head')); near(w[i], 1, 1e-6); } assert.ok(m.isMeshStandardMaterial); }
  // 머리카락이 있으면 그만큼 둘레가 넓어진다: 머리카락의 점이 모두 고깔 안에 있다
  const ring = (list) => { const p = list[0][0].attributes.position.array; let r = 0; for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i + 1] - (top - 0.05)) < 0.02) r = Math.max(r, Math.hypot(p[i], p[i + 2] - head[2])); return r; }; assert.ok(ring(made) > 0.105 && ring(made) > ring(small), `${ring(made)} > ${ring(small)}`);
  near(dyed[0][1].color.r, lin(COLORS.red[0]), 1e-6); near(made[0][1].color.b, lin(WIZARD.robe[2]), 1e-6); near(made[2][1].color.r, lin(WIZARD.trim[0]), 1e-6);
});
