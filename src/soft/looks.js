/* 같은 몸에 끼우는 얼굴 두 가지: 병아리(CHICK), 잰 숫자로 만드는 내 얼굴(mine) */
export const CHICK = {
  skin: [0.985, 0.775, 0.475], blush: [0.98, 0.30, 0.27], eye: { x: 0.212, y: 0.392, w: 0.060, h: 0.079, kind: 'dot' }, browAt: { x: 0.165, y: 0.560, len: 0.62, thick: 0.62 },
  nose: { y: 0.27, w: 0.05, h: 0 }, mouth: { y: 0.262 }, cheek: { x: 0.330, y: 0.262, r: 0.082, hard: 1, k: 0.80, puff: 0.9 }, beak: true,
};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), rgb = (h) => [h >> 16, (h >> 8) & 255, h & 255].map((v) => lin(v / 255));
const light = ([r, g, b]) => 0.3 * r + 0.59 * g + 0.11 * b, mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), PEACH = [0.96, 0.70, 0.545];

/**
 * look: 웹캠에서 잰 비율과 색(zegan-webcam 의 look.js). plan, normal: person.js 의 plan(), NORMAL.
 * 보통 얼굴과 다른 만큼만 옮긴다. 귀여움을 지키려고 눈은 실제보다 크게, 턱은 짧게 둔다.
 */
export function mine(look, wish, { plan, NORMAL }) {
  const P = plan(look, wish), amount = wish?.amount ?? 1, z = (k) => (Number.isFinite(look[k]) ? 2.4 * Math.tanh((look[k] - NORMAL[k][0]) / NORMAL[k][1] / 2.4) * amount : 0);
  // 살색: 방 밝기는 덜어 내고 색감만 남긴다
  const raw = (look.skin || [214, 170, 140]), L = light(raw), bright = clamp((L - 60) / 125 + (wish?.tone || 0) * 0.35, 0, 1), base = raw.map((v) => lin(v / 255)), top = Math.max(...base, 0.01), skin = mix(base.map((v) => v / top), PEACH.map((v) => v / PEACH[0]), 0.5).map((v) => v * (0.34 + 0.62 * bright));
  const lipC = rgb(P.color.lip), hair = rgb(P.color.hair).map((v) => v * 0.9 + 0.004), chin = clamp(0.012 - 0.030 * z('eyeHigh'), -0.045, 0.07), my = clamp(0.172 - 0.014 * z('mouthLow') + (chin - 0.012) * 0.4, chin + 0.10, 0.23);
  return {
    skin, blush: mix(skin, [skin[0], skin[1] * 0.42, skin[2] * 0.45], 0.9), lip: mix(lipC, skin.map((v, i) => v * [0.82, 0.36, 0.36][i]), 0.55), hair, brow: mix(rgb(P.color.brow), hair, 0.5),
    eye: { x: clamp(0.198 + 0.012 * z('eyeApart'), 0.165, 0.232), y: 0.405, w: clamp(0.096 + 0.0075 * z('eyeWide'), 0.074, 0.110), h: clamp(0.084 + 0.012 * z('eyeTall'), 0.050, 0.104), tilt: clamp(0.045 + 0.075 * z('eyeTilt'), -0.14, 0.24), kind: 'real' },
    browAt: { x: 0.118, y: clamp(0.572 + 0.016 * z('browHigh') + 0.006 * z('eyeTall'), 0.530, 0.625), tilt: clamp(0.05 + 0.16 * z('browTilt'), -0.4, 0.4), len: 1.42, thick: 1.05 },
    nose: { y: clamp(0.272 - 0.012 * z('noseLow'), my + 0.070, 0.30), w: clamp(0.043 + 0.0075 * z('noseWide'), 0.030, 0.062), h: 0.052, real: 1 },
    mouth: { y: my, w: clamp(0.092 + 0.013 * z('mouthWide'), 0.066, 0.122), lip: clamp(1.22 + 0.28 * z('lips'), 0.75, 1.9) },
    cheek: { x: 0.290, y: 0.262, r: 0.082, k: 0.36, puff: 0.62 },
    face: { half: 0.462, top: 0.40, chin, side: clamp(2.05 + 0.20 * z('jaw'), 1.65, 2.6), jaw: clamp(1.60 + 0.26 * z('jaw') + 0.16 * z('chin'), 1.2, 2.7) },
    fringe: P.fringe ? 'full' : 'none', part: P.part, length: { short: 'short', tied: 'mid', bob: 'bob', long: 'long' }[P.kind], glasses: P.glasses,
  };
}
