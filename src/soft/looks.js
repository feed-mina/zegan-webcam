/* 같은 몸에 끼우는 얼굴 두 가지: 병아리(CHICK), 잰 숫자로 만드는 내 얼굴(mine) */
export const CHICK = {
  skin: [0.985, 0.775, 0.475], blush: [0.98, 0.30, 0.27], eye: { x: 0.212, y: 0.392, w: 0.060, h: 0.079, kind: 'dot' }, browAt: { x: 0.165, y: 0.560, len: 0.62, thick: 0.62 },
  nose: { y: 0.27, w: 0.05, h: 0 }, mouth: { y: 0.262 }, cheek: { x: 0.330, y: 0.262, r: 0.082, hard: 1, k: 0.80, puff: 0.9 }, beak: true,
};
// 블렌더에서 빚은 얼굴. 머리카락, 후드, 몸은 병아리와 같다
export const blender = (model) => ({ ...CHICK, blend: model });
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), rgb = (h) => [h >> 16, (h >> 8) & 255, h & 255].map((v) => lin(v / 255));
const light = ([r, g, b]) => 0.3 * r + 0.59 * g + 0.11 * b, mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), PEACH = [0.96, 0.70, 0.545];

// 고를 수 있는 머리색
export const DYES = { black: [30, 25, 24], dark: [58, 38, 29], brown: [98, 62, 42], light: [146, 98, 62], blond: [208, 164, 104], gray: [150, 146, 144] };
/**
 * 머리색: 화면이 뿌연 만큼 빼고, 피부와 견준 밝기로 다시 정한다. 그래서 방 조명이 밝아도 까만 머리는 까맣게 남는다.
 * 예전에 재서 뿌연 정도를 모르는 값은, 색이 거의 없는 회색이면 까만 머리가 뜬 것으로 본다.
 */
export function hairColor(look, dye = 'auto') {
  if (DYES[dye]) return DYES[dye];
  if (!look.hair) return DYES.dark;
  const known = Array.isArray(look.hairDeep) && Number.isFinite(look.haze), fog = known ? look.haze * 0.9 : 0, clear = (c) => c.map((v) => Math.max(0, v - fog) * 255 / (255 - fog)), hair = clear(known ? look.hairDeep : look.hair), most = Math.max(...hair, 1), tint = (most - Math.min(...hair)) / most;
  let r = light(hair) / Math.max(20, light(clear(look.skin || [214, 170, 140]))); r = known ? r * 1.25 : r * (tint < 0.25 && r < 1.3 ? 0.3 : 1);
  const L = clamp(r, 0.14, 1.15) * 172, warm = clamp((0.62 - r) / 0.25, 0, 1), own = hair.map((v) => v * L / Math.max(1, light(hair))), brown = [1.30, 0.90, 0.76].map((v) => v * L);      // 어두운 머리는 방 불빛 색 대신 짙은 갈색 쪽으로
  return mix(own, brown, 0.25 + 0.55 * warm).map((v) => clamp(v, 0, 245));
}

/**
 * look: 웹캠에서 잰 비율과 색(zegan-webcam 의 look.js). plan, normal: person.js 의 plan(), NORMAL.
 * 보통 얼굴과 다른 만큼만 옮긴다. 귀여움을 지키려고 눈은 실제보다 크게, 턱은 짧게 둔다.
 */
export function mine(look, wish, { plan, NORMAL }) {
  const P = plan(look, wish), amount = wish?.amount ?? 1, z = (k) => (Number.isFinite(look[k]) ? 2.4 * Math.tanh((look[k] - NORMAL[k][0]) / NORMAL[k][1] / 2.4) * amount : 0);
  // 살색: 방 밝기는 덜어 내고 색감만 남긴다
  const raw = (look.skin || [214, 170, 140]), L = light(raw), bright = clamp((L - 60) / 125 + (wish?.tone || 0) * 0.35, 0, 1), base = raw.map((v) => lin(v / 255)), top = Math.max(...base, 0.01), skin = mix(base.map((v) => v / top), PEACH.map((v) => v / PEACH[0]), 0.5).map((v) => v * (0.34 + 0.62 * bright));
  const lipC = rgb(P.color.lip), strand = hairColor(look, wish?.dye), hair = strand.map((v) => lin(v / 255) * 0.9 + 0.002), chin = clamp(0.012 - 0.030 * z('eyeHigh'), -0.045, 0.07), my = clamp(0.172 - 0.014 * z('mouthLow') + (chin - 0.012) * 0.4, chin + 0.10, 0.23);
  return {
    skin, blush: mix(skin, [skin[0], skin[1] * 0.42, skin[2] * 0.45], 0.9), lip: mix(lipC, skin.map((v, i) => v * [0.82, 0.36, 0.36][i]), 0.55), hair, brow: hair.map((v, i) => Math.min(v * 0.85, [0.16, 0.10, 0.07][i]) + 0.006),
    eye: { x: clamp(0.198 + 0.012 * z('eyeApart'), 0.165, 0.232), y: 0.405, w: clamp(0.096 + 0.0075 * z('eyeWide'), 0.074, 0.110), h: clamp(0.084 + 0.012 * z('eyeTall'), 0.050, 0.104), tilt: clamp(0.045 + 0.075 * z('eyeTilt'), -0.14, 0.24), kind: 'real' },
    browAt: { x: 0.118, y: clamp(0.572 + 0.016 * z('browHigh') + 0.006 * z('eyeTall'), 0.530, 0.625), tilt: clamp(0.05 + 0.16 * z('browTilt'), -0.4, 0.4), len: 1.42, thick: 1.05 },
    nose: { y: clamp(0.272 - 0.012 * z('noseLow'), my + 0.070, 0.30), w: clamp(0.043 + 0.0075 * z('noseWide'), 0.030, 0.062), h: 0.052, real: 1 },
    mouth: { y: my, w: clamp(0.092 + 0.013 * z('mouthWide'), 0.066, 0.122), lip: clamp(1.22 + 0.28 * z('lips'), 0.75, 1.9) },
    cheek: { x: 0.290, y: 0.262, r: 0.082, k: 0.36, puff: 0.62 },
    face: { half: 0.462, top: 0.40, chin, side: clamp(2.05 + 0.20 * z('jaw'), 1.65, 2.6), jaw: clamp(1.60 + 0.26 * z('jaw') + 0.16 * z('chin'), 1.2, 2.7) },
    fringe: P.fringe ? 'full' : 'none', part: P.part, length: { short: 'short', tied: 'mid', bob: 'bob', long: 'long' }[P.kind], tail: wish?.hair === 'tied', drop: clamp((-0.05 - (Number.isFinite(look.hairLow) ? look.hairLow : -0.4)) / 0.7, 0, 1), glasses: P.glasses,
  };
}
