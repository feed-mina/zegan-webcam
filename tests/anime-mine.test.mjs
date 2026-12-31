// 웹캠에서 잰 생김새 → 캐릭터를 만들 숫자와 머리카락. 모델 데이터 없이 돈다
import test from 'node:test'; import assert from 'node:assert/strict';
import { recipe, clean, skinTint, MAP, KINDS } from '../src/anime/mine.js'; import { comb, surface } from '../anime/hair.mjs'; import { NORMAL } from '../src/person.js';
const usual = (o = {}) => ({ ...Object.fromEntries(Object.entries(NORMAL).map(([k, v]) => [k, v[0]])), hairLow: -0.6, hairline: 0.6, part: 0, skin: [214, 170, 140], hair: [60, 44, 38], hairDeep: [50, 34, 28], haze: 5, ...o });

test('보통 얼굴은 기본 캐릭터 그대로고, 다르게 생긴 만큼만 움직인다', () => {
  const base = recipe(usual()).values; for (const k in MAP) assert.equal(base[k] + 0, 0, k);
  const more = (look, item) => recipe(usual({ [look]: NORMAL[look][0] + NORMAL[look][1] })).values[item]; assert.ok(more('jaw', 'jaw_width_mm') > 1 && more('eyeApart', 'eye_spacing_mm') > 1 && more('eyeTall', 'eye_open_pct') > 3 && more('eyeTilt', 'eye_tilt_deg') > 1 && more('mouthWide', 'mouth_width_mm') > 1);
  assert.ok(more('mouthLow', 'mouth_height_mm') < 0, '입이 낮으면 아래로'); assert.ok(more('eyeHigh', 'chin_length_mm') > 0 && more('eyeHigh', 'face_width_mm') < 0, '긴 얼굴은 턱이 길고 좁게');
  const wide = usual({ jaw: 0.84 }); assert.ok(recipe(wide, { amount: 1.6 }).values.jaw_width_mm > recipe(wide, { amount: 0.5 }).values.jaw_width_mm);
});
test('머리 길이를 재서 모양을 고르고, 고른 것이 있으면 그것을 쓴다', () => {
  const kind = (low, wish) => recipe(usual({ hairLow: low }), wish).hair; assert.equal(kind(0.1).kind, 'short'); assert.equal(kind(-0.5).kind, 'bob'); assert.equal(kind(-1.6).kind, 'long'); assert.ok(kind(-2.2).low < kind(-1.2).low, '길수록 낮게');
  assert.equal(kind(-1.6, { hair: 'tied' }).kind, 'tied'); assert.equal(recipe(usual({ hairline: 0.3 })).hair.fringe, true); assert.equal(recipe(usual({ hairline: 0.3 }), { bangs: 'no' }).hair.fringe, false);
});
test('색: 흐린 눈동자는 갈색으로 두고, 또렷한 색과 고른 색은 따른다', () => {
  const eye = (o, wish) => recipe(usual(o), wish).values.iris_left_hue_deg; assert.equal(eye({}), 22); assert.equal(eye({ iris: [50, 46, 52] }), 22); assert.ok(eye({ iris: [70, 100, 160] }) > 190); assert.equal(eye({ iris: [70, 100, 160] }, { eye: 'green' }), 86);
  assert.deepEqual(skinTint([214, 170, 140]), [1, 1, 1]); const deep = skinTint([120, 80, 60]); assert.ok(deep[0] < 0.8 && deep[0] > deep[1] && deep[1] > deep[2]); assert.ok(skinTint([120, 80, 60], 0.8)[0] > deep[0]);
});
test('잘못된 숫자와 모르는 이름은 버린다', () => {
  const r = clean({ values: { jaw_width_mm: 1e9, height_cm: 300, chin_length_mm: 'x', __proto__: 1 }, hair: { kind: '../x', low: NaN, part: 9 }, color: { hair: [1, 2], skin: [9, -1, 0.5] } }); assert.deepEqual(Object.keys(r.values), ['jaw_width_mm']); assert.equal(r.values.jaw_width_mm, 400); assert.equal(r.hair.kind, 'bob'); assert.equal(r.hair.part, 1); assert.deepEqual(r.color.skin, [1, 0.1, 0.5]); assert.equal(clean(null).hair.kind, 'bob');
  for (const v of Object.values(recipe({}).values)) assert.ok(Number.isFinite(v), '아무것도 못 재도 숫자가 나온다');
});
test('네 가지 머리 모양 모두 깨진 곳 없이 정한 길이로 빚는다', () => {
  for (const kind of KINDS) for (const fringe of [true, false]) for (const wave of [true, false]) {
    const low = { short: 1.4, bob: 1.34, long: 1.12, tied: 1.27 }[kind], h = comb({ kind, low, fringe, wave, part: 0.5 }), n = h.place.length / 3, what = `${kind} 앞머리 ${fringe} 웨이브 ${wave}`; let bottom = 9; assert.ok(h.place.every(Number.isFinite) && h.normals.every(Number.isFinite) && h.triangles.every((i) => i < n), what); assert.ok(h.triangles.length / 3 < 30000, '너무 무겁지 않게');
    for (let i = 1; i < h.place.length; i += 3) bottom = Math.min(bottom, h.place[i]); if (kind !== 'short') assert.ok(Math.abs(bottom - low) < 0.025, `${what}: 끝 ${bottom}`); for (let i = 0; i < n; i += 7) assert.ok(Math.abs(Math.hypot(...h.normals.slice(3 * i, 3 * i + 3)) - 1) < 1e-3, what);
    assert.deepEqual(comb({ kind, low, fringe, wave, part: 0.5 }).place, h.place, '같은 숫자면 늘 같은 머리');
  }
});
test('긴 머리는 몸을 뚫지 않는다', () => {
  const body = []; for (let y = 1.0; y < 1.36; y += 0.005) for (let x = -0.12; x <= 0.12; x += 0.005) { const d = Math.sqrt(Math.max(0, 1 - (x / 0.125) ** 2)); body.push(x, y, -0.06 * d, x, y, (0.05 + 0.05 * Math.exp(-(((y - 1.17) / 0.05) ** 2))) * d); }
  const wall = surface(Float32Array.from(body)), h = comb({ kind: 'long', low: 1.1, fringe: false }, wall); let deep = 0, seen = 0; for (let i = 0; i < h.place.length; i += 3) { const [x, y, z] = h.place.slice(i, i + 3); if (y > 1.33 || Math.abs(x) > 0.1) continue; seen++; deep = Math.max(deep, z > 0 ? wall(x, y, true) - z : z - wall(x, y, false)); } assert.ok(seen > 500 && deep < 0.012, `${(deep * 1000).toFixed(1)}mm 파고듦`);
});
