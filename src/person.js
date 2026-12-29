/*
 * 찰흙 사람: look.js 가 읽은 숫자로 나를 닮은 캐릭터를 빚는다.
 * 움직임은 병아리(chick.js)와 똑같은 연기 데이터(act)를 받는다. 그래서 웹캠 쪽 코드는 그대로다.
 *
 * 닮게 만드는 방법은 캐리커처와 같다. 보통 얼굴과 다른 만큼을 재서, 그 차이를 조금 더 크게 빚는다.
 */

// 보통 얼굴의 값과 흔한 차이. 예시 얼굴 19장(합성 얼굴과 공개 예시 사진)에서 잰 값이다
export const NORMAL = {
  eyeHigh: [0.823, 0.047], jaw: [0.792, 0.021], chin: [0.436, 0.023],
  eyeApart: [0.46, 0.022], eyeWide: [0.204, 0.011], eyeTall: [0.064, 0.013], eyeTilt: [0.071, 0.045],
  browHigh: [0.183, 0.021], browTilt: [-0.167, 0.037], noseWide: [0.306, 0.028], noseLow: [0.332, 0.029],
  mouthWide: [0.403, 0.05], mouthLow: [0.494, 0.034], lips: [0.131, 0.017],
};
const PLAIN = { skin: [214, 170, 140], lip: [170, 96, 88], hair: [52, 38, 32], cloth: [120, 146, 176], hairline: 0.6, hairLow: -0.6, hairWide: 0.62, part: 0 };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const light = ([r, g, b]) => 0.3 * r + 0.59 * g + 0.11 * b;
const hex = (c) => c.reduce((n, v) => n * 256 + Math.round(clamp(v, 0, 255)), 0);
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
// 방이 어둡거나 너무 밝아도 색이 뭉개지지 않게 밝기만 알맞은 범위로 옮긴다
const lit = (c, lo, hi) => { const l = Math.max(1, light(c)), want = clamp(l, lo, hi), out = c.map((v) => v * want / l), top = Math.max(...out); return top > 250 ? out.map((v) => v * 250 / top) : out; };

// 찰흙은 노란 조명 아래에서 사진보다 어둡고 누렇게 보여서, 미리 밝히고 파란빛을 보탠다
const lift = (c, g) => c.map((v, i) => 255 * (v / 255) ** (g - 0.07 * i));
// 방 조명 때문에 머리카락에 초록이나 파랑이 돌면 갈색 쪽으로 되돌린다
const natural = ([r, g, b]) => { const l = light([r, g, b]); return mix([r, g, b], [l * 1.12, l * 0.97, l * 0.84], g > r || b > g ? 0.8 : 0.35); };

/** 잰 숫자 → 빚을 치수. wish = { amount 과장(0~1.6), hair 'auto|short|bob|long|tied', bangs 'auto|yes|no', wave, glasses, tone 피부 밝기(-1~1), cloth '#rrggbb' } */
export function plan(look, wish = {}) {
  const { amount = 1, hair = 'auto', bangs = 'auto', glasses = false, wave = false, tone = 0, cloth = '' } = wish, l = { ...PLAIN };
  for (const k in look) if (Array.isArray(look[k]) ? look[k].every(Number.isFinite) : Number.isFinite(look[k])) l[k] = look[k];
  const z = (k) => (Number.isFinite(l[k]) ? 2.4 * Math.tanh((l[k] - NORMAL[k][0]) / NORMAL[k][1] / 2.4) * amount : 0);
  const kind = hair !== 'auto' ? hair : l.hairLow > -0.12 ? 'short' : l.hairLow > -0.75 ? 'bob' : 'long';
  const EYE = 0.44, low = { short: 0.3, tied: 0.3, bob: clamp(EYE + l.hairLow * 0.95, -0.22, 0.05), long: clamp(EYE + l.hairLow * 0.95, -0.82, -0.42) }[kind];
  const fringe = bangs === 'auto' ? l.hairline < 0.44 : bangs === 'yes', skin = lift(lit(l.skin, 96, 205), 0.56 - 0.14 * tone), strands = lift(lit(natural(l.hair), 30, 200), 0.82);
  return {
    kind, fringe, wave: !!wave, glasses: !!glasses, part: clamp(-l.part * 0.9, -0.2, 0.2), low,
    hairline: fringe ? 0.7 : EYE + clamp(0.47 + (l.hairline - 0.6) * 0.8, 0.33, 0.56),
    puff: clamp((l.hairWide - 0.6) * 0.25, -0.02, 0.09),
    chin: clamp(-0.05 - 0.062 * z('eyeHigh'), -0.22, 0.08), jaw: clamp(0.47 + 0.055 * z('jaw'), 0.34, 0.6), tip: clamp(0.2 + 0.065 * z('chin'), 0.07, 0.4),
    eye: { x: clamp(0.225 + 0.027 * z('eyeApart'), 0.165, 0.3), y: EYE, w: clamp(0.074 + 0.013 * z('eyeWide'), 0.045, 0.11), h: clamp(0.083 + 0.021 * z('eyeTall'), 0.034, 0.135), tilt: clamp(0.1 + 0.14 * z('eyeTilt'), -0.25, 0.45) },
    brow: { y: EYE + clamp(0.178 + 0.03 * z('browHigh'), 0.115, 0.25), tilt: clamp(-0.03 + 0.13 * z('browTilt'), -0.35, 0.3) },
    nose: { y: EYE - 0.17 - 0.026 * z('noseLow'), w: clamp(0.05 + 0.017 * z('noseWide'), 0.028, 0.1) },
    mouth: { y: EYE - 0.3 - 0.028 * z('mouthLow'), w: clamp(0.125 + 0.032 * z('mouthWide'), 0.07, 0.21), r: clamp(0.021 + 0.0075 * z('lips'), 0.009, 0.036) },
    color: { skin: hex(skin), blush: hex(mix(skin, [232, 110, 100], 0.42)), nose: hex(mix(skin, [205, 105, 85], 0.2)), lip: hex(lift(lit(mix(l.lip, [196, 84, 84], 0.4), 62, 140), 0.75)), hair: hex(strands), brow: hex(lit(strands, 30, 105).map((v) => v * 0.85)), cloth: /^#[0-9a-f]{6}$/i.test(cloth) ? parseInt(cloth.slice(1), 16) : hex(lift(lit(l.cloth, 40, 205), 0.72)) },
  };
}

export function build({ THREE, kit, scene, camera, aspect, plan: P }) {
  const { sd, op, piece } = kit, C = P.color;
  const fit = (a) => kit.frame(camera, a, {
    target: [0, 1.27, 0], dir: [0, 0.06, 1], width: 2.9, height: 2.75, fov: 26,
    tallTarget: [0, 1.3, 0], tallWidth: 2.4, tallHeight: 2.9, tallFov: 32,
  });
  fit(aspect);
  scene.add(piece(sd.cylinder(0, 0.07, 0, 0.95, 0.07, 0.05), [-1.1, 0, -1.1, 1.1, 0.25, 1.1], 0xb9c9a4, { seed: 2, detail: 40, floor: 0, lumps: 0.35, dents: 1 }));
  const hero = new THREE.Group(); scene.add(hero);
  const GROUND = 0.13, soft = { lumps: 0.3, dents: 0, floor: null, ao: 0.3 };

  // ── 몸: 옷은 내가 입은 옷 색 ──
  const legs = [-1, 1].map((s) => sd.capsule([s * 0.17, 0.4, 0], [s * 0.18, 0.16, 0.01], 0.155, 0.14));
  hero.add(piece(op.blend(0.05, ...legs, sd.ellipsoid(0, 0.42, 0, 0.33, 0.16, 0.27)), [-0.42, 0, -0.36, 0.42, 0.62, 0.36], 0x4a5670, { seed: 4, detail: 56, material: { hand: 1 } }));
  for (const s of [-1, 1]) hero.add(piece(sd.ellipsoid(s * 0.19, 0.075, 0.07, 0.155, 0.1, 0.22), [s * 0.19 - 0.2, 0, -0.2, s * 0.19 + 0.2, 0.2, 0.34], 0xf4efe4, { seed: 33 + s, detail: 60 }));
  hero.add(piece(op.blend(0.1, sd.ellipsoid(0, 0.62, 0, 0.36, 0.28, 0.3), sd.ellipsoid(0, 0.84, 0, 0.33, 0.25, 0.26)), [-0.5, 0.25, -0.45, 0.5, 1.2, 0.45], C.cloth, { seed: 3, detail: 56, flats: 5, floor: null, material: { hand: 1 } }));
  const collar = []; for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI * 2; collar.push([Math.cos(a) * 0.2, 1.03 - 0.05 * Math.sin(a), Math.sin(a) * 0.17 + 0.03]); }
  hero.add(piece(sd.coil(collar, 0.045, 0.045), [-0.3, 0.9, -0.25, 0.3, 1.16, 0.3], C.cloth, { seed: 5, detail: 80, dents: 0, floor: null }));
  const arms = {};
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const g = new THREE.Group(); g.position.set(s * 0.29, 0.92, 0.02);
    g.add(piece(sd.capsule([0, 0.0, 0], [0, -0.3, 0], 0.115, 0.11), [-0.17, -0.45, -0.17, 0.17, 0.17, 0.17], C.cloth, { seed: 6 + s, detail: 66, floor: null, material: { hand: 1 } }));
    g.add(piece(op.blend(0.03, sd.ellipsoid(0, -0.45, 0, 0.09, 0.095, 0.08), sd.capsule([0, -0.42, 0.04], [0, -0.47, 0.1], 0.032, 0.028)), [-0.14, -0.6, -0.14, 0.14, -0.3, 0.18], C.skin, { seed: 36 + s, detail: 90, floor: null }));
    hero.add(g); arms[side] = g;
  }

  // ── 머리통: 이마는 그대로 두고 볼, 턱 너비, 턱 끝을 잰 값으로 ──
  const head = new THREE.Group(); head.position.set(0, 1.05, 0); hero.add(head);
  const jawY = P.chin + 0.33, skull = op.blend(0.1, sd.ellipsoid(0, 0.6, 0, 0.57, 0.53, 0.53), sd.ellipsoid(0, jawY, 0.03, P.jaw, 0.29, 0.47), sd.ellipsoid(0, P.chin + 0.15, 0.13, P.tip + 0.06, 0.15, 0.32));
  head.add(piece(skull, [-0.75, P.chin - 0.15, -0.7, 0.75, 1.25, 0.72], C.skin, { seed: 8, detail: 54, flats: 0, lumps: 0.6, dents: 0, floor: null, material: { hand: 1 } }));
  const onSkull = (x, y, out = 0) => { let z = 0.9; for (let i = 0; i < 40; i++) { const d = skull(x, y, z); if (Math.abs(d) < 0.0015) break; z -= d * 0.8; } return z + out; };
  const openEars = P.kind === 'short' || P.kind === 'tied';
  if (openEars) for (const s of [-1, 1]) head.add(piece(op.carve(0.02, sd.ellipsoid(s * 0.585, 0.37, 0, 0.07, 0.125, 0.09), sd.ellipsoid(s * 0.63, 0.38, 0.07, 0.035, 0.07, 0.04)), [s * 0.585 - 0.12, 0.2, -0.14, s * 0.585 + 0.12, 0.54, 0.14], C.skin, { seed: 50 + s, detail: 100, floor: null }));

  // ── 머리카락: 머리통에 씌운 모자 모양에서 얼굴 자리를 파낸다 ──
  const puff = 0.04 + P.puff, top = P.hairline, wall = openEars ? 0.545 : 0.49, bare = (top - 0.2);
  const cap = sd.ellipsoid(0, 0.64, -0.05, 0.58 + puff, 0.55 + puff, 0.54 + puff);
  const face = P.fringe
    ? op.blend(0.05, sd.box(0, top - 0.5, 0.72, wall, 0.5, 0.62, 0.14), ...[-0.3, -0.04, 0.2].map((x) => sd.capsule([x, top - 0.1, 0.6], [x + 0.04, top + 0.06, 0.52], 0.045, 0.01)))
    : op.blend(0.06, sd.ellipsoid(0, 0.2, 0.7, wall, bare * 0.92, 0.76), sd.capsule([P.part, top - 0.06, 0.62], [P.part - 0.2, 0.45, 0.62], 0.05, 0.3), sd.capsule([P.part, top - 0.06, 0.62], [P.part + 0.2, 0.45, 0.62], 0.05, 0.3));
  let hair;
  if (openEars) {
    // 짧거나 묶은 머리: 옆은 귀 위에서 끝나고, 짧은 머리는 앞머리를 가르마 반대쪽으로 쓸어 올린다
    hair = op.carve(0.05, cap, op.blend(0.1, sd.box(0, -0.4, 0, 1, 0.62, 1, 0.05), sd.box(0, 0.1, 0.55, 1, 0.42, 0.5, 0.12)));
    if (P.kind === 'short' && !P.fringe) { const d = P.part > 0 ? -1 : 1; hair = op.blend(0.07, hair, sd.coil([[-0.34 * d, top + 0.05, 0.36], [-0.05 * d, top + 0.15, 0.42], [0.3 * d, top + 0.1, 0.34]], 0.09, 0.12)); }
  } else {
    const w = 0.53 + P.puff * 0.7, L = P.low, long = L < -0.1, end = long ? [w - 0.03, -0.12] : [w - 0.07, -0.02];
    hair = op.blend(0.1, op.carve(0.04, cap, sd.box(0, -0.6, 0, 1.2, 0.75, 1.2, 0.05)),
      ...[-1, 1].map((s) => sd.coil([[s * w, 0.6, -0.04], [s * (w + 0.05), 0.25, -0.03], [s * (w + 0.03), (0.25 + L) / 2 + 0.05, -0.06], [s * end[0], L + 0.1, end[1]]], 0.13, 0.12)),
      sd.box(0, (0.6 + L) / 2 + 0.03, long ? -0.42 : -0.2, w - 0.1, (0.6 - L) / 2, 0.15, 0.14));
  }
  hair = op.carve(0.035, hair, face);
  const LOW = openEars ? 0.1 : P.low - 0.12;
  // 빗자국처럼 얕은 결을 낸다
  if (!P.fringe && P.kind !== 'short') hair = op.carve(0.03, hair, sd.coil([[P.part, top + 0.03, 0.62], [P.part, top + 0.17, 0.42], [P.part * 0.8, 1.24, 0.05]], 0.022, 0.012));   // 가르마
  const straight = hair; hair = P.wave ? (x, y, z) => { const k = clamp((0.75 - y) / 0.5, 0, 1); return straight(x + 0.05 * k * Math.sin(y * 15), y, z) + (0.012 + 0.02 * k) * Math.sin(y * 15 + Math.abs(x) * 9 + z * 7); } : op.folds(hair, [1, 0.1, 0.3], 0.16, 0.009, 7);
  head.add(piece(hair, [-0.95, LOW, -0.85, 0.95, 1.4, 0.8], C.hair, { seed: 10, detail: 58, lumps: 0.4, dents: 0, floor: null }));
  const tail = new THREE.Group(); tail.position.set(0.42, 1.0, -0.12); head.add(tail);
  if (P.kind === 'tied') {                             // 옆으로 높이 묶은 머리와 빨간 방울
    tail.add(piece(sd.coil([[0, 0, 0], [0.18, 0.16, 0], [0.36, 0.08, 0.02], [0.44, -0.14, 0.03], [0.43, -0.4, 0.05], [0.5, -0.56, 0.05]], 0.12, 0.045), [-0.2, -0.7, -0.25, 0.7, 0.4, 0.3], C.hair, { seed: 12, detail: 64, floor: null }));
    tail.add(piece(sd.torus(0, 0, 0, 0.1, 0.045), [-0.18, -0.08, -0.18, 0.18, 0.08, 0.18], 0xd8433c, { seed: 13, detail: 90, dents: 0, floor: null })); tail.children[1].position.set(0.1, 0.09, 0); tail.children[1].rotation.z = -0.8;
  }

  // ── 눈: 뜬 눈(구슬+윗눈꺼풀)과 감은 눈(찰흙 줄)을 바꿔 끼운다 ──
  const eyes = {}, INK = 0x2a1a14, E = P.eye;
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const g = new THREE.Group(); g.position.set(s * E.x, E.y, onSkull(s * E.x, E.y, 0.012)); g.rotation.set(0, s * 0.34, 0);
    const white = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), kit.bead(0xfbf6ee)); white.scale.set(E.w * 1.12, E.h, 0.035); white.rotation.z = s * E.tilt;
    const iris = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), kit.bead(0x2b1b14)); const r = Math.min(E.w * 0.92, 0.078); iris.scale.set(r, Math.min(E.h * 0.98, r * 1.2), 0.03); iris.position.z = 0.022;
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.016, 16, 12), kit.bead(0xffffff)); spark.position.set(-0.02, E.h * 0.38, 0.05);
    const turned = (x, y) => [x * Math.cos(s * E.tilt) - y * Math.sin(s * E.tilt), x * Math.sin(s * E.tilt) + y * Math.cos(s * E.tilt)];
    const arc = (w, h, r0, seed) => { const pts = []; for (let i = 0; i <= 12; i++) { const u = i / 6 - 1, [x, y] = turned(u * w, h * (1 - u * u)); pts.push([x, y, 0.03 - 0.035 * u * u]); }
      return piece(sd.coil(pts, r0, r0), [-0.2, -0.16, -0.06, 0.2, 0.2, 0.08], INK, { seed: seed + s, detail: 170, ...soft }); };
    const lid = arc(E.w * 1.2, E.h * 1.02, 0.015, 40), open = new THREE.Group(); open.add(white, iris, spark, lid);
    const shut = arc(E.w * 1.15, -0.035, 0.016, 20), happy = arc(E.w * 1.15, 0.05, 0.016, 23);
    g.add(open, shut, happy); head.add(g); eyes[side] = { open, shut, happy };
  }
  const brows = {};
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const pts = []; for (let i = 0; i <= 10; i++) { const u = i / 5 - 1; pts.push([s * u * 0.095, u * 0.095 * P.brow.tilt + 0.024 * (1 - u * u), -0.02 * u]); }
    const m = piece(sd.coil(pts, 0.024, 0.013), [-0.16, -0.08, -0.07, 0.16, 0.1, 0.07], C.brow, { seed: 60 + s, detail: 150, ...soft });
    m.position.set(s * (E.x + 0.005), P.brow.y, onSkull(s * E.x, P.brow.y, 0.008)); m.rotation.y = s * 0.3; head.add(m); brows[side] = m;
  }
  const nose = piece(op.blend(0.02, sd.ellipsoid(0, 0, 0, P.nose.w, 0.038, 0.05), sd.ellipsoid(0, 0.035, -0.012, 0.03, 0.06, 0.035)), [-0.13, -0.08, -0.09, 0.13, 0.14, 0.09], C.nose, { seed: 27, detail: 140, ...soft });
  nose.position.set(0, P.nose.y, onSkull(0, P.nose.y, 0.012)); head.add(nose);
  const cheeks = {};
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const x = s * (E.x + 0.1), y = P.nose.y - 0.035, m = piece(sd.ellipsoid(0, 0, 0, 0.085, 0.062, 0.02), [-0.12, -0.1, -0.05, 0.12, 0.1, 0.05], C.blush, { seed: 24 + s, detail: 110, ...soft });
    m.position.set(x, y, onSkull(x, y, 0.004)); m.rotation.y = s * 0.6; head.add(m); cheeks[side] = m;
  }

  // ── 입: 다문 입 줄, 웃는 줄, 벌린 입 ──
  const M = P.mouth, mouth = new THREE.Group(); mouth.position.set(0, M.y, onSkull(0, M.y, 0.012)); mouth.rotation.x = 0.12; head.add(mouth);
  const line = (bend, seed) => { const pts = []; for (let i = 0; i <= 12; i++) { const u = i / 6 - 1; pts.push([u * M.w, bend * (u * u - 0.5), -0.05 * u * u]); }
    return piece(sd.coil(pts, M.r, M.r), [-0.28, -0.12, -0.12, 0.28, 0.12, 0.06], C.lip, { seed, detail: 140, ...soft }); };
  const rest = line(0.022, 32), grin = line(0.085, 34);
  const ring = piece(op.carve(0.01, sd.ellipsoid(0, 0, 0, M.w * 0.95, 0.12, 0.045), sd.ellipsoid(0, 0, 0.05, M.w * 0.95 - M.r * 1.4, 0.12 - M.r * 1.4, 0.06)), [-0.28, -0.17, -0.08, 0.28, 0.17, 0.08], C.lip, { seed: 35, detail: 110, ...soft });
  const inside = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), kit.bead(0x6d2626)); inside.scale.set(M.w * 0.9, 0.11, 0.03);
  const teeth = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), kit.bead(0xfffaf0)); teeth.scale.set(M.w * 0.62, 0.028, 0.02); teeth.position.set(0, 0.07, 0.02);
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), kit.bead(0xe7746f)); tongue.scale.set(M.w * 0.55, 0.04, 0.02); tongue.position.set(0, -0.065, 0.02);
  const wide = new THREE.Group(); wide.add(ring, inside, teeth, tongue); mouth.add(rest, grin, wide);

  if (P.glasses) {
    const rim = (s) => { const pts = []; for (let i = 0; i <= 28; i++) { const a = (i / 28) * Math.PI * 2, x = s * (E.x + 0.005) + Math.cos(a) * 0.158, y = E.y - 0.005 + Math.sin(a) * 0.14; pts.push([x, y, onSkull(s * E.x, E.y, 0.085) - 0.35 * (Math.abs(x) - E.x)]); } return sd.coil(pts, 0.017, 0.017); };
    const z0 = onSkull(E.x, E.y, 0.085), gap = Math.max(0.03, E.x - 0.153);
    head.add(piece(op.union(rim(1), rim(-1), sd.capsule([-gap, E.y + 0.02, z0 + 0.05], [gap, E.y + 0.02, z0 + 0.05], 0.016, 0.016), ...[-1, 1].map((s) => sd.capsule([s * (E.x + 0.16), E.y + 0.02, z0 - 0.055], [s * 0.6, E.y + 0.03, 0.05], 0.016, 0.016))), [-0.68, E.y - 0.2, 0, 0.68, E.y + 0.2, 0.8], 0x33302f, { seed: 70, detail: 96, lumps: 0.15, dents: 0, floor: null, ao: 0, material: { shine: 0.6 } }));
  }

  // ── 자세: 병아리와 같은 연기 데이터 ──
  const down = new THREE.Vector3(0, -1, 0), dir = new THREE.Vector3(), q = new THREE.Quaternion();
  const REST = { L: [0.42, -0.9, 0.12], R: [-0.42, -0.9, 0.12] };
  let sway = 0, before = 0;
  function pose(p, t) {
    const f = p.face || {}, h = p.head || {}, b = p.torso || {}, smile = f.mouthSmile || 0, jaw = f.jawOpen || 0, wow = f.surprise || 0, tilt = h.tilt || 0;
    hero.position.y = GROUND + (p.lift || 0) * 0.7;
    kit.squash(hero, (p.squash || 1) * (1 + 0.008 * Math.sin(t * 2.2)));
    hero.rotation.set((b.bow || 0) * 0.5, (b.twist || 0) * 0.8, (b.lean || 0) * 0.7);
    head.rotation.set((h.nod || 0) * 0.85, h.turn || 0, tilt * 0.9, 'YXZ');
    for (const side of ['L', 'R']) {
      const s = side === 'L' ? 1 : -1; dir.fromArray(p.arms?.[side] || REST[side]);
      if (s * dir.x < 0.25) dir.x = s * 0.25;
      arms[side].quaternion.copy(q.setFromUnitVectors(down, dir.normalize()));
    }
    sway += (clamp((before - tilt) * 1.6, -0.4, 0.4) - sway) * 0.55; before = tilt;
    tail.rotation.z = sway + (p.ears || 0);
    for (const [side, key] of [['L', 'eyeBlinkLeft'], ['R', 'eyeBlinkRight']]) {
      const e = eyes[side], shut = f[key] || 0, closed = shut > 0.55;
      e.open.visible = !closed; e.shut.visible = closed && smile < 0.45; e.happy.visible = closed && smile >= 0.45;
      e.open.scale.setScalar(1 + 0.2 * wow); e.open.scale.y *= 1 - 0.5 * shut;
      brows[side].position.y = P.brow.y + 0.055 * wow - 0.015 * shut;
      cheeks[side].position.y = P.nose.y - 0.035 + 0.03 * smile; cheeks[side].scale.setScalar(1 + 0.18 * smile);
    }
    const talking = jaw > 0.18;
    wide.visible = talking; rest.visible = !talking && smile <= 0.35; grin.visible = !talking && smile > 0.35;
    wide.scale.set(0.7 + 0.35 * smile + 0.1 * jaw - 0.12 * wow, 0.35 + 0.75 * jaw, 1); wide.position.y = -0.045 * jaw;
    grin.scale.set(0.95 + 0.2 * smile, 0.6 + 0.5 * smile, 1);
  }
  return { resize: fit, pose };
}
