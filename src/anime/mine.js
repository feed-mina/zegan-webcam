/*
 * 웹캠에서 잰 생김새(look.js) → 캐릭터를 만들 숫자. 화면과 anime/make.mjs 가 함께 쓴다.
 * 보통 얼굴과 다른 만큼만 옮긴다. 그래서 똑같은 얼굴이 아니라 닮은 애니메이션 얼굴이 된다.
 * 앞뒤 깊이(코 높이, 턱이 나온 정도)는 웹캠 한 대로 믿을 만하게 잴 수 없어서 옮기지 않는다.
 */
import { NORMAL } from '../person.js'; import { hairColor } from '../soft/looks.js';
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), lin = (v) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4), light = ([r, g, b]) => 0.3 * r + 0.59 * g + 0.11 * b;
export const KINDS = ['short', 'bob', 'long', 'tied'], EYES = { brown: [22, 55, 42], dark: [18, 45, 30], hazel: [36, 55, 55], green: [86, 37, 74], blue: [208, 50, 78], gray: [215, 14, 66] };
/** 항목마다: 잰 값 이름과, 보통에서 흔한 차이만큼 다를 때 움직일 양 */
export const MAP = {
  face_width_mm: { eyeHigh: -1.5 }, jaw_width_mm: { jaw: 2.4, chin: 0.8 }, chin_length_mm: { eyeHigh: 1.8 }, face_fat_pct: { jaw: 4, chin: 3, eyeHigh: -4 },
  eye_spacing_mm: { eyeApart: 1.8 }, eye_width_pct: { eyeWide: 4.5 }, eye_size_pct: { eyeWide: 2.5, eyeTall: 2 }, eye_open_pct: { eyeTall: 7 }, eye_tilt_deg: { eyeTilt: 2.6 }, eye_height_mm: { eyeHigh: 0.8 },
  nose_length_mm: { noseLow: 1.2 }, mouth_width_mm: { mouthWide: 2.8 }, mouth_height_mm: { mouthLow: -1.3 },
};
const EYE_LINE = 1.434, WIDTH = 0.150;      // 캐릭터의 눈높이와 얼굴 너비(미터). 머리 길이를 얼굴 너비로 재기 때문에 필요하다

function iris(look, eye) {
  let c = EYES[eye]; if (!c && look.iris) { const [r, g, b] = look.iris, top = Math.max(r, g, b), gap = top - Math.min(r, g, b), s = top ? gap / top : 0; if (s > 0.25 && top > 80) { const h = top === r ? ((g - b) / gap + 6) % 6 : top === g ? (b - r) / gap + 2 : (r - g) / gap + 4; c = [h * 60, cl(s * 110, 20, 75), cl(35 + top / 255 * 90, 38, 85)]; } }
  const [h, s, v] = c || EYES.brown;       // 어둡거나 흐리게 찍힌 눈동자는 색을 믿을 수 없어 갈색으로 둔다
  return Object.fromEntries(['left', 'right'].flatMap((side) => [[`iris_${side}_hue_deg`, Math.round(h)], [`iris_${side}_saturation_pct`, Math.round(s)], [`iris_${side}_brightness_pct`, Math.round(v)]]));
}
/** 살색: 방 밝기는 덜어 내고, 보통 살색과 견준 밝기와 색감을 캐릭터의 흰 살색에 곱할 값으로 바꾼다 (밝기를 더한 값 그대로, 0~1) */
export function skinTint(skin, tone = 0) {
  if (!skin) return [1, 1, 1]; const base = skin.map(lin), top = Math.max(...base, 1e-3), usual = [214, 170, 140].map(lin), bright = cl(0.40 + 0.60 * (light(skin) - 60) / 105 + tone * 0.3, 0.22, 1);
  return base.map((v, i) => { const hue = cl((v / top) / (usual[i] / usual[0]), 0.5, 1.25); return Math.min(1, bright * (0.3 + 0.7 * hue) * (i ? 1 - (1 - bright) * 0.28 * i : 1)); });
}

export function recipe(look, wish = {}) {
  const { amount = 1, hair = 'auto', bangs = 'auto', wave = false, tone = 0, dye = 'auto', eye = 'auto' } = wish, z = (k) => (Number.isFinite(look[k]) ? 2.4 * Math.tanh((look[k] - NORMAL[k][0]) / NORMAL[k][1] / 2.4) * amount : 0);
  const values = iris(look, eye); for (const name in MAP) values[name] = Object.entries(MAP[name]).reduce((s, [k, gain]) => s + z(k) * gain, 0);
  const down = Number.isFinite(look.hairLow) ? look.hairLow : -0.6, kind = KINDS.includes(hair) ? hair : down > -0.12 ? 'short' : down > -0.75 ? 'bob' : 'long', line = EYE_LINE + down * WIDTH;
  return clean({ values, hair: { kind, low: { short: 1.40, bob: cl(line, 1.318, 1.395), long: cl(line, 1.04, 1.30), tied: 1.27 }[kind], fringe: bangs === 'auto' ? (look.hairline ?? 0.6) < 0.44 : bangs === 'yes' || bangs === true, part: -(look.part || 0) / 0.24, wave: !!wave }, color: { hair: hairColor(look, dye), skin: skinTint(look.skin, tone) } });
}
/** 밖에서 온 숫자를 믿지 않고, 아는 이름과 안전한 범위만 남긴다 */
export function clean(r) {
  const n = (v, a, b, usual) => (Number.isFinite(v) ? cl(v, a, b) : usual), three = (v, a, b, usual) => (Array.isArray(v) && v.length === 3 ? v.map((x, i) => n(x, a, b, usual[i])) : usual), values = {}, h = r?.hair || {}, kind = KINDS.includes(h.kind) ? h.kind : 'bob';
  for (const [k, v] of Object.entries(r?.values || {})) if ((k in MAP || /^iris_(left|right)_(hue_deg|saturation_pct|brightness_pct)$/.test(k)) && Number.isFinite(v)) values[k] = Math.round(cl(v, -400, 400) * 100) / 100;
  return { values, hair: { kind, low: n(h.low, 1.02, 1.42, 1.338), fringe: h.fringe !== false, part: n(h.part, -1, 1, 0), wave: h.wave === true }, color: { hair: three(r?.color?.hair, 0, 255, [84, 50, 40]), skin: three(r?.color?.skin, 0.1, 1, [1, 1, 1]) } };
}
