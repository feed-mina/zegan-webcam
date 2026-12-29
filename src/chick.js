/*
 * 찰흙 병아리: 토끼 귀 후드를 쓴 노랑 캐릭터를 코드로 빚는다.
 *
 * 외부 3D 파일은 쓰지 않는다. claymation 의 점토 도형(sd)을 이어 붙여(op) 조각(piece)으로 만들고,
 * update() 가 초당 12번 불릴 때마다 연기 데이터(act)대로 자세를 바꾼다.
 *   act.head  { nod, turn, tilt }          고개 (라디안)
 *   act.face  { eyeBlinkLeft, eyeBlinkRight, jawOpen, mouthSmile, surprise }   0~1
 *   act.arms  { L: 0~1 들기 각도, R }      팔 방향 [x, y, z]
 *   act.torso { lean, twist, bow }, act.lift, act.squash
 */
const YELLOW = 0xffd768, FACE = 0xffe39a, HAIR = 0x5e3626, PINK = 0xff9c98, RED = 0xd8433c, BEAK = 0xee8a35, MOUTH = 0xb8433f, STAND = 0xb9c9a4;

export const meta = {
  size: [1080, 1080], fps: 12, seconds: 9, loop: false, still: 0, light: 'studio',
  set: { backdrop: 0xf3ead6, size: 6 },
  lens: { focus: 0.5, band: 0.42, blur: 1.6, vignette: 0 },
};

// 밖(app.js)에서 채워 넣는 값. 비어 있으면 가만히 숨만 쉰다.
export const live = { act: null };

export function build({ THREE, kit, scene, camera, aspect }) {
  const { sd, op, piece } = kit;
  const fit = (a) => kit.frame(camera, a, {
    target: [0, 1.4, 0], dir: [0, 0.1, 1], width: 3.4, height: 3.6, fov: 26,
    tallTarget: [0, 1.48, 0], tallWidth: 2.9, tallHeight: 3.6, tallFov: 32,
  });
  fit(aspect);

  // 받침대: 배경을 빼도 그림자가 떨어질 자리가 있게 한다
  const stand = piece(sd.cylinder(0, 0.07, 0, 1.05, 0.07, 0.05), [-1.2, 0, -1.2, 1.2, 0.25, 1.2], STAND, { seed: 2, detail: 40, floor: 0, lumps: 0.35, dents: 1 });
  scene.add(stand);

  const hero = new THREE.Group(); scene.add(hero);
  const GROUND = 0.13;

  // ── 몸 ──
  const torso = op.blend(0.1, sd.ellipsoid(0, 0.66, 0, 0.47, 0.5, 0.4), sd.ellipsoid(0, 0.48, 0, 0.55, 0.36, 0.45));
  const legs = [-1, 1].map((s) => op.blend(0.05, sd.capsule([s * 0.25, 0.3, 0], [s * 0.26, 0.13, 0.02], 0.19, 0.18), sd.ellipsoid(s * 0.26, 0.1, 0.09, 0.19, 0.11, 0.24)));
  hero.add(piece(op.blend(0.05, torso, ...legs), [-0.7, 0, -0.6, 0.7, 1.25, 0.6], YELLOW, { seed: 3, detail: 52, flats: 6, material: { hand: 1 } }));
  // 후드 끈 두 가닥
  for (const s of [-1, 1]) hero.add(piece(sd.coil([[s * 0.07, 1.02, 0.36], [s * 0.1, 0.9, 0.44], [s * 0.09, 0.8, 0.46]], 0.028, 0.034), [s * 0.09 - 0.12, 0.72, 0.28, s * 0.09 + 0.12, 1.08, 0.54], 0xfff2cf, { seed: 30 + s, detail: 90, dents: 0, floor: null }));
  const tail = piece(sd.sphere(0, 0, 0, 0.15), [-0.2, -0.2, -0.2, 0.2, 0.2, 0.2], 0xfbe7ad, { seed: 5, floor: null }); tail.position.set(0, 0.45, -0.46); hero.add(tail);

  // ── 팔: 어깨에 달린 한 덩이. -y 를 향하게 빚고, 자세에서 방향을 돌린다 ──
  const arms = {};
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const g = new THREE.Group(); g.position.set(s * 0.4, 0.93, 0.02);
    g.add(piece(op.blend(0.05, sd.capsule([0, 0.02, 0], [0, -0.33, 0], 0.15, 0.135), sd.ellipsoid(0, -0.38, 0, 0.14, 0.13, 0.13)), [-0.22, -0.62, -0.22, 0.22, 0.22, 0.22], YELLOW, { seed: 6 + s, detail: 60, floor: null, material: { hand: 1 } }));
    hero.add(g); arms[side] = g;
  }

  // ── 머리: 목을 축으로 돈다 ──
  const head = new THREE.Group(); head.position.set(0, 1.05, 0); hero.add(head);
  const skull = op.blend(0.12, sd.ellipsoid(0, 0.52, 0, 0.68, 0.6, 0.58), sd.ellipsoid(0, 0.36, 0.02, 0.7, 0.42, 0.56));
  head.add(piece(skull, [-0.85, -0.2, -0.75, 0.85, 1.3, 0.75], YELLOW, { seed: 8, detail: 50, flats: 8, floor: null, material: { hand: 1 } }));
  // 얼굴 자리와 앞머리는 머리 위에 눌러 붙인 얇은 판
  const opening = sd.ellipsoid(0, 0.43, 0.5, 0.5, 0.43, 0.5);
  const parting = op.blend(0.05, sd.capsule([0.04, 0.72, 0.6], [-0.1, 0.4, 0.6], 0.05, 0.36), sd.capsule([0.04, 0.72, 0.6], [0.1, 0.4, 0.6], 0.05, 0.36), sd.ellipsoid(0, 0.2, 0.6, 0.56, 0.36, 0.6));
  head.add(piece(op.skin(skull, opening, 0.045, 0.03), [-0.62, -0.1, 0.0, 0.62, 0.95, 0.75], FACE, { seed: 9, detail: 64, lumps: 0.5, dents: 0, floor: null }));
  head.add(piece(op.skin(skull, op.carve(0.03, opening, parting), 0.085, 0.03), [-0.62, 0.3, 0.0, 0.62, 0.98, 0.8], HAIR, { seed: 10, detail: 76, lumps: 0.6, dents: 0, floor: null }));
  // 얼굴 둘레의 후드 테두리
  const onSkull = (x, y, out = 0) => {           // 머리 표면에서 (x, y) 에 해당하는 z
    let z = 0.9; for (let i = 0; i < 40; i++) { const d = skull(x, y, z); if (Math.abs(d) < 0.0015) break; z -= d * 0.8; }
    return z + out;
  };
  const rim = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2, x = Math.cos(a) * 0.51, y = 0.43 + Math.sin(a) * 0.44; rim.push([x, y, onSkull(x, y)]); }
  head.add(piece(sd.coil(rim, 0.055, 0.055), [-0.64, -0.12, -0.1, 0.64, 0.98, 0.72], YELLOW, { seed: 11, detail: 60, dents: 0, floor: null }));

  // 옆머리 묶음과 빨간 방울
  const bun = new THREE.Group(); bun.position.set(0.62, 0.72, 0.12); head.add(bun);
  bun.add(piece(sd.coil([[0.06, 0.02, 0], [0.17, 0.09, 0], [0.27, 0.04, 0], [0.31, -0.08, 0], [0.33, -0.2, 0], [0.4, -0.26, 0]], 0.13, 0.025), [-0.1, -0.36, -0.2, 0.5, 0.28, 0.2], HAIR, { seed: 12, detail: 70, floor: null }));
  bun.add(piece(op.blend(0.02, sd.sphere(0.02, 0.05, 0.06, 0.075), sd.sphere(0.03, -0.07, 0.07, 0.07)), [-0.1, -0.18, -0.06, 0.14, 0.16, 0.18], RED, { seed: 13, detail: 90, dents: 0, floor: null, material: { shine: 0.7 } }));

  // 토끼 귀
  const ears = {};
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const g = new THREE.Group(); g.position.set(s * 0.27, 1.04, -0.02);
    const shape = op.scale(sd.capsule([0, 0, 0], [0, 0.4, 0], 0.15, 0.2), 1, 1, 0.62);
    g.add(piece(shape, [-0.28, -0.2, -0.2, 0.28, 0.7, 0.2], YELLOW, { seed: 14 + s, detail: 60, floor: null }));
    g.add(piece(op.skin(shape, sd.ellipsoid(0, 0.3, 0.12, 0.09, 0.23, 0.12), 0.03, 0.02), [-0.16, -0.02, 0, 0.16, 0.6, 0.22], PINK, { seed: 16 + s, detail: 90, lumps: 0.4, dents: 0, floor: null }));
    head.add(g); ears[side] = g;
  }

  // 눈: 뜬 눈(구슬)과 감은 눈(가는 찰흙 줄)을 바꿔 끼운다. 진짜 클레이 애니메이션이 하는 방식이다
  const eyes = {};
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const x = s * 0.21, y = 0.42, g = new THREE.Group(); g.position.set(x, y, onSkull(x, y, 0.045)); g.rotation.y = s * 0.3;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.066, 32, 24), kit.bead(0x1c1310)); ball.scale.set(1, 1.15, 0.6); ball.castShadow = true;
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.017, 16, 12), kit.bead(0xffffff)); spark.position.set(-0.02, 0.032, 0.036);
    const lash = piece(op.union(sd.capsule([s * 0.045, 0.045, 0], [s * 0.115, 0.07, -0.01], 0.013, 0.007), sd.capsule([s * 0.05, 0.02, 0], [s * 0.12, 0.03, -0.01], 0.012, 0.007)), [-0.15, -0.02, -0.05, 0.15, 0.1, 0.04], 0x2a1a14, { seed: 40 + s, detail: 220, lumps: 0.2, dents: 0, floor: null, ao: 0 });
    const open = new THREE.Group(); open.add(ball, spark, lash);
    const arc = (dir) => { const pts = []; for (let i = 0; i <= 10; i++) { const u = i / 5 - 1; pts.push([u * 0.09, dir * 0.045 * (1 - u * u), 0.01]); }
      return piece(sd.coil(pts, 0.018, 0.018), [-0.14, -0.08, -0.04, 0.14, 0.08, 0.06], 0x2a1a14, { seed: 20 + s, detail: 170, lumps: 0.3, dents: 0, floor: null, ao: 0.3 }); };
    const shut = arc(-1), happy = arc(1);         // 아래로 휜 줄 = 감은 눈, 위로 휜 줄 = 웃는 눈
    g.add(open, shut, happy); head.add(g); eyes[side] = { open, shut, happy, g, y };
  }

  // 볼
  const cheeks = {};
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const x = s * 0.335, y = 0.27, m = piece(sd.ellipsoid(0, 0, 0, 0.1, 0.092, 0.032), [-0.14, -0.13, -0.06, 0.14, 0.13, 0.06], PINK, { seed: 24 + s, detail: 110, lumps: 0.4, dents: 0, floor: null, ao: 0.3 });
    m.position.set(x, y, onSkull(x, y, 0.035)); m.rotation.y = s * 0.55; head.add(m); cheeks[side] = m;
  }

  // 부리: 윗부리와 아랫부리가 벌어지고, 사이로 입속과 혀가 보인다
  const beak = new THREE.Group(); beak.position.set(0, 0.315, onSkull(0, 0.315, 0.03)); head.add(beak);
  const half = (seed) => piece(op.blend(0.02, sd.ellipsoid(0, 0, 0.02, 0.08, 0.034, 0.065), sd.ellipsoid(0, 0, 0.07, 0.04, 0.026, 0.06)), [-0.14, -0.07, -0.08, 0.14, 0.07, 0.16], BEAK, { seed, detail: 130, lumps: 0.4, dents: 0, floor: null, ao: 0.3 });
  const upper = half(27), lower = half(28);
  const inside = piece(sd.ellipsoid(0, 0, 0, 0.085, 0.1, 0.03), [-0.13, -0.13, -0.06, 0.13, 0.13, 0.06], MOUTH, { seed: 29, detail: 110, lumps: 0.3, dents: 0, floor: null, ao: 0 });
  const tongue = piece(sd.ellipsoid(0, 0, 0, 0.055, 0.035, 0.03), [-0.08, -0.06, -0.06, 0.08, 0.06, 0.06], 0xe7746f, { seed: 31, detail: 130, lumps: 0.3, dents: 0, floor: null, ao: 0 });
  // 웃을 때 부리 밑에 붙이는 웃는 입 줄
  const grinPts = []; for (let i = 0; i <= 12; i++) { const u = i / 6 - 1; grinPts.push([u * 0.13, 0.05 * u * u - 0.05, -0.03 * u * u]); }
  const grin = piece(sd.coil(grinPts, 0.013, 0.013), [-0.17, -0.09, -0.07, 0.17, 0.05, 0.04], 0x7a3b2a, { seed: 32, detail: 170, lumps: 0.2, dents: 0, floor: null, ao: 0 });
  grin.position.set(0, -0.04, -0.005);
  beak.add(upper, lower, inside, tongue, grin);

  // ── 자세 ──
  const down = new THREE.Vector3(0, -1, 0), dir = new THREE.Vector3(), q = new THREE.Quaternion();
  const REST = { L: [0.72, -0.68, 0.14], R: [-0.72, -0.68, 0.14] };
  let sway = 0, tiltBefore = 0;

  function pose(p, t) {
    const f = p.face || {}, h = p.head || {}, b = p.torso || {};
    const smile = f.mouthSmile || 0, jaw = f.jawOpen || 0, wow = f.surprise || 0;

    hero.position.y = GROUND + (p.lift || 0) * 0.7;
    kit.squash(hero, (p.squash || 1) * (1 + 0.008 * Math.sin(t * 2.2)));
    hero.rotation.set((b.bow || 0) * 0.5, (b.twist || 0) * 0.8, (b.lean || 0) * 0.7);
    head.rotation.set(h.nod || 0, h.turn || 0, h.tilt || 0, 'YXZ');

    for (const side of ['L', 'R']) {
      dir.fromArray(p.arms?.[side] || REST[side]);
      const s = side === 'L' ? 1 : -1;
      if (s * dir.x < 0.34) dir.x = s * 0.34;      // 통통한 몸에 팔이 파묻히지 않게
      arms[side].quaternion.copy(q.setFromUnitVectors(down, dir.normalize()));
    }

    // 귀와 머리 묶음은 고개보다 한 박자 늦게 따라온다. 놀라면 귀가 쫑긋 선다
    const tilt = h.tilt || 0;
    sway += (Math.max(-0.5, Math.min(0.5, (tiltBefore - tilt) * 1.6)) - sway) * 0.55; tiltBefore = tilt;
    for (const [side, s] of [['L', 1], ['R', -1]]) {
      ears[side].rotation.set(-0.25 * (h.nod || 0), 0, -s * (0.27 - 0.2 * wow) + sway + (p.ears || 0) * s);
      ears[side].scale.y = 1 + 0.14 * wow;
    }
    bun.rotation.z = sway * 1.2;

    for (const [side, key] of [['L', 'eyeBlinkLeft'], ['R', 'eyeBlinkRight']]) {
      const e = eyes[side], shut = f[key] || 0, closed = shut > 0.55;
      e.open.visible = !closed; e.shut.visible = closed && smile < 0.45; e.happy.visible = closed && smile >= 0.45;
      e.open.scale.setScalar(1 + 0.22 * wow); e.open.scale.y *= 1 - 0.55 * shut;
      cheeks[side].position.y = 0.27 + 0.035 * smile; cheeks[side].scale.setScalar(1 + 0.16 * smile);
    }

    const gap = jaw > 0.18 ? jaw * 0.15 : 0;
    upper.position.y = 0.01 + gap * 0.3; upper.rotation.x = -0.3 * jaw;
    lower.position.y = -0.014 - gap * 0.95; lower.rotation.x = 0.35 * jaw; lower.scale.set(0.86, 0.9, 0.8);
    beak.scale.x = 1 + 0.24 * smile - 0.18 * wow;
    grin.visible = smile > 0.35 && jaw < 0.35; grin.scale.set(0.75 + 0.3 * smile, 0.5 + 0.6 * smile, 1);
    inside.visible = tongue.visible = jaw > 0.18;
    inside.position.set(0, -0.012 - gap * 0.27, 0.005); inside.scale.y = 0.2 + jaw * 0.75;
    tongue.position.set(0, -0.015 - gap * 0.6, 0.045); tongue.scale.y = 0.4 + 0.6 * jaw;
  }

  return { resize: fit, pose, update(t) { pose(live.act || {}, t); } };
}
