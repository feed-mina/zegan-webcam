/*
 * 연기 값(face.js, gnm-face.js, body.js 가 만든 것) → VRM 1.0 의 표정, 시선, 뼈.
 * 표정 이름은 VRM 표준(aa, ou, oh, blinkLeft…)과 anime-body 가 더한 것(smile, raise, worry, frown, wideLeft…)이다.
 */
import { Matrix4, Quaternion, Vector3, Euler } from 'three';
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

export function weigh(A) {
  const open = cl(A.gap / 13, 0, 1), purse = cl(A.pucker, 0, 1), grin = cl((A.sl + A.sr) / 2, 0, 1), bL = A.bL.y, bR = A.bR.y, tilt = (A.bL.tilt + A.bR.tilt) / 2, brow = (bL + bR) / 2;
  const w = { aa: open * (1 - purse), oh: open * purse, ou: purse * (1 - open) * 0.8, smile: grin * (1 - purse) * (1 - open * 0.4), raise: cl(brow / 6, 0, 1), frown: cl(-brow / 5, 0, 1) * (tilt > 1.5 ? 0.3 : 1), worry: cl((tilt - 1.5) / 4, 0, 1) };
  for (const [side, e] of [['Left', A.L], ['Right', A.R]]) {
    const shut = 1 - ss(0.08, 0.80, e.open), happy = ss(0.45, 0.85, grin);      // 웃으면서 감으면 웃는 눈
    w['joy' + side] = shut * happy; w['blink' + side] = shut * (1 - happy); w['wide' + side] = cl((e.open - 1.12) / 0.2, 0, 0.8) * (1 - shut); w['squint' + side] = (1 - shut) * cl(0.6 * e.squint, 0, 0.6) * (1 - w['wide' + side]);
  }
  return w;
}

const X = new Vector3(), Y = new Vector3(), Z = new Vector3(), M = new Matrix4(), one = new Quaternion();
/** 기본 자세에서 옆(왼팔은 +x)을 보던 뼈가 along 을 보게 하는 회전. top 은 그때 위를 보던 쪽 */
function aim(s, along, top) { X.copy(along).normalize().multiplyScalar(s); Y.copy(top).addScaledVector(X, -top.dot(X)); if (Y.lengthSq() < 1e-6) Y.set(0, 0, 1).addScaledVector(X, -X.z); Y.normalize(); Z.crossVectors(X, Y); return new Quaternion().setFromRotationMatrix(M.makeBasis(X, Y, Z)); }

/** 팔 하나: 몸 기준 방향 셋(위팔, 아래팔, 손)을 뼈마다의 회전으로 */
export function armTurns(side, arm) {
  const s = side === 'left' ? 1 : -1, up = new Vector3(...arm.up).normalize(), fore = new Vector3(...arm.fore).normalize(), hand = new Vector3(...arm.hand).normalize(), palm = new Vector3(...arm.palm).normalize();
  // 팔꿈치는 한 방향으로만 접힌다. 거의 편 팔에서는 접히는 쪽을 알 수 없어 기본값을 섞는다
  const plain = new Vector3(0, 1, 0).applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(s, 0, 0), up)), hinge = new Vector3().crossVectors(fore, up).multiplyScalar(s), sure = ss(0.10, 0.45, hinge.length());
  if (hinge.lengthSq() > 1e-8) hinge.normalize(); const top = plain.lerp(hinge, sure); if (top.lengthSq() < 1e-4) top.copy(hinge);
  const a = aim(s, up, top), b = aim(s, fore, top), c = aim(s, hand, palm.negate());
  // 손목은 팔에서 너무 많이 꺾이지 않는다
  const wrist = b.clone().invert().multiply(c), angle = 2 * Math.acos(cl(Math.abs(wrist.w), 0, 1)); if (angle > 1.9) wrist.slerp(one, 1 - 1.9 / angle);
  return { UpperArm: a, LowerArm: a.clone().invert().multiply(b), Hand: wrist };
}

const FINGERS = ['Index', 'Middle', 'Ring', 'Little'], FAN = [0.5, 0.12, -0.22, -0.6], BEND = { Proximal: 1.25, Intermediate: 1.55, Distal: 0.95 }, E = new Euler();
/** gaze: true 면 잰 눈동자를, false 면 화면(카메라)을 본다. GNM 의 가벼운 모델은 눈동자를 못 재기 때문이다 */
export function pose(vrm, A, { gaze = true, camera = null } = {}) {
  const bone = (n) => vrm.humanoid.getNormalizedBoneNode(n), turn = (n, x, y, z) => bone(n)?.quaternion.setFromEuler(E.set(x, y, z, 'YXZ')), b = A.body, h = A.head;
  for (const n of ['spine', 'chest']) turn(n, b.bow * 0.25, b.twist * 0.375, -b.lean * 0.3);
  turn('neck', h[0] * 0.35, h[1] * 0.40, h[2] * 0.40); turn('head', h[0] * 0.55, h[1] * 0.60, h[2] * 0.55);
  for (const [side, arm] of [['left', A.armL], ['right', A.armR]]) {
    const s = side === 'left' ? 1 : -1, lift = ss(0, 1, arm.up[1]); turn(side + 'Shoulder', 0, 0, s * lift * 0.30);
    const turns = armTurns(side, arm), back = bone(side + 'Shoulder').quaternion.clone().invert(); turns.UpperArm.premultiply(back); for (const n in turns) bone(side + n)?.quaternion.copy(turns[n]);
    FINGERS.forEach((f, i) => { const c = cl(arm.curl[i + 1], 0, 1); for (const part in BEND) turn(side + f + part, 0, part === 'Proximal' ? -s * FAN[i] * 0.45 * arm.spread * (1 - c) : 0, -s * c * BEND[part]); });
    const t = cl(arm.curl[0], 0, 1); turn(side + 'ThumbMetacarpal', 0, s * t * 0.35, -s * t * 0.30); turn(side + 'ThumbProximal', 0, s * t * 0.65, 0); turn(side + 'ThumbDistal', 0, s * t * 0.80, 0);
  }
  const w = weigh(A); for (const k in w) vrm.expressionManager.setValue(k, w[k]);
  if (gaze) { vrm.lookAt.target = null; vrm.lookAt.yaw = cl(A.gx * 1.6, -1, 1) * 30; vrm.lookAt.pitch = -cl(A.gy * 1.6, -1, 1) * 20; } else vrm.lookAt.target = camera;
}

/**
 * 얼굴만 크게 잡히면 MediaPipe 가 안 보이는 팔을 "들었다"고 지어낼 때가 있다. 그런 팔은 버리고 쉬는 자세로 둔다.
 * 표시: 팔꿈치는 어깨보다 위인데, 화면 안에 있어야 할 손목이 안 보이고, 손도 안 잡혔다. 거울이라 armL 이 12, 14, 16 번이다.
 */
export function sure(limbs, points) {
  const made = ([shoulder, elbow, wrist], arm) => arm && !arm.touch && points[elbow].y < points[shoulder].y && points[wrist].visibility < 0.5 && points[wrist].y > 0 && points[wrist].x > 0 && points[wrist].x < 1;
  return { ...limbs, armL: made([12, 14, 16], limbs.armL) ? null : limbs.armL, armR: made([11, 13, 15], limbs.armR) ? null : limbs.armR };
}
