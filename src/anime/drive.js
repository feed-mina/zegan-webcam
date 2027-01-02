/*
 * 연기 값(face.js, gnm-face.js, body.js 가 만든 것) → VRM 1.0 의 표정, 시선, 뼈.
 * 표정 이름은 VRM 표준(aa, ou, oh, blinkLeft…)과 anime-body 가 더한 것(smile, raise, worry, frown, wideLeft…), extra.js 가 만든 것(EXTRA)이다.
 */
import { Matrix4, Quaternion, Vector3, Euler } from 'three'; import { EXTRA } from './extra.js'; import { STAND } from './torso.js';
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

export function weigh(A) {
  const open = cl(A.gap / 13, 0, 1), purse = cl(A.pucker, 0, 1), grin = cl((A.sl + A.sr) / 2, 0, 1), bL = A.bL.y, bR = A.bR.y, tilt = (A.bL.tilt + A.bR.tilt) / 2, brow = (bL + bR) / 2;
  const spread = cl(((A.width || 0) - 0.8) / 3, 0, 1) * (1 - purse), wide = spread * (1 - grin * 0.7), show = (1 - purse) * (1 - open * 0.4), l = cl(A.sl, 0, 1), r = cl(A.sr, 0, 1), upL = cl(bL / 6, 0, 1), upR = cl(bR / 6, 0, 1);
  // 두 쪽이 같이 움직인 만큼은 있던 표정으로, 한쪽만 더 움직인 만큼은 extra.js 가 만든 반쪽 표정으로 보낸다
  const both = Math.min(l, r), up = Math.min(upL, upR), low = (s, corner) => cl(Math.max(-s * 1.8, -(corner || 0) / 3.5) - 0.12, 0, 1) * (1 - purse) * (1 - open * 0.5);
  const w = { aa: open * (1 - purse) * (1 - wide * 0.8), ee: open * wide * 0.8, ih: (1 - open) * wide * 0.8, oh: open * purse, ou: purse * (1 - open) * 0.8, smile: both * show, smileLeft: (l - both) * show, smileRight: (r - both) * show, raise: up, raiseLeft: upL - up, raiseRight: upR - up, downLeft: low(A.sl, A.cornerL), downRight: low(A.sr, A.cornerR), slide: cl((A.shift || 0) / 4, -1, 1), frown: cl(-brow / 5, 0, 1) * (tilt > 1.5 ? 0.3 : 1), worry: cl((tilt - 1.5) / 4, 0, 1) };
  for (const [side, e, cheek] of [['Left', A.L, A.cL], ['Right', A.R, A.cR]]) {
    const shut = 1 - ss(0.08, 0.80, e.open), happy = ss(0.45, 0.85, grin);      // 웃으면서 감으면 웃는 눈
    w['joy' + side] = shut * happy; w['blink' + side] = shut * (1 - happy); w['wide' + side] = cl((e.open - 1.12) / 0.2, 0, 0.8) * (1 - shut); w['squint' + side] = (1 - shut) * cl(0.6 * Math.max(e.squint, cl(((cheek?.[1] || 0) - 0.8) / 4, 0, 1)), 0, 0.6) * (1 - w['wide' + side]);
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

/**
 * 다리 하나: 허벅지, 종아리, 발끝이 보는 방향을 화면 기준 회전으로. 기본 자세에서 다리는 아래(-y), 발끝은 앞(+z)을 본다.
 * 무릎은 앞으로만 나온다. 거의 편 다리나 거꾸로 읽힌 무릎에서는 골반의 옆 방향을 축으로 쓴다.
 */
export function legTurns(leg, side = new Vector3(1, 0, 0)) {
  const up = new Vector3(...leg.up).normalize(), low = new Vector3(...leg.low).normalize(), hinge = new Vector3().crossVectors(up, low), sure = hinge.dot(side) > 0 ? ss(0.12, 0.45, hinge.length()) : 0; if (hinge.lengthSq() > 1e-8) hinge.normalize();
  const axis = side.clone().lerp(hinge, sure), stand = (dir) => { const y = dir.clone().negate(), x = axis.clone().addScaledVector(y, -axis.dot(y)); if (x.lengthSq() < 1e-6) x.set(1, 0, 0).addScaledVector(y, -y.x); x.normalize(); return new Quaternion().setFromRotationMatrix(M.makeBasis(x, y, Z.crossVectors(x, y))); };
  const toe = new Vector3(leg.toe[0], 0, Math.max(0.05, leg.toe[2])).normalize(); return { UpperLeg: stand(up), LowerLeg: stand(low), Foot: new Quaternion().setFromAxisAngle(Y.set(0, 1, 0), cl(Math.atan2(toe.x, toe.z), -1, 1)) };
}

const FINGERS = ['Index', 'Middle', 'Ring', 'Little'], FAN = [0.5, 0.12, -0.22, -0.6], BEND = { Proximal: 1.25, Intermediate: 1.55, Distal: 0.95 }, E = new Euler(), ARM = 0.9;
const spin = (x, y, z) => new Quaternion().setFromEuler(E.set(x, y, z, 'YXZ')), WHERE = new Vector3(), FLOOR = new WeakMap();
/** 몸통이 굽고 도는 양을 뼈마다 나눈 몫. 다 더하면 1이다 */
export const SHARE = { hips: 0.12, spine: 0.30, chest: 0.33, upperChest: 0.25 };
/** gaze: true 면 잰 눈동자를, false 면 화면(카메라)을 본다. GNM 의 가벼운 모델은 눈동자를 못 재기 때문이다 */
export function pose(vrm, A, { gaze = true, camera = null, extras = null } = {}) {
  const bone = (n) => vrm.humanoid.getNormalizedBoneNode(n), put = (n, q) => bone(n)?.quaternion.copy(q), b = A.body, t = { shrug: 0, hipTwist: b.twist * 0.15, ...b, ...A.torso }, h = A.head, breath = Math.sin(A.breath || 0);
  // world: 지금까지 이어 붙인 뼈가 화면에서 향하는 쪽. 팔, 다리, 고개는 잰 방향 그대로 보이게 이 값을 빼고 넣는다
  const world = new Quaternion(), rest = t.twist - t.hipTwist, chain = 1 - SHARE.hips;
  const hips = spin(t.bow * SHARE.hips, t.hipTwist, -t.lean * SHARE.hips); put('hips', hips); world.copy(hips);
  for (const n of ['spine', 'chest', 'upperChest']) { const k = SHARE[n], q = spin(t.bow * k - (n === 'upperChest' ? breath * 0.014 : 0), rest * k / chain, -t.lean * k); put(n, q); if (bone(n)) world.multiply(q); }
  // 고개: 몸이 기울거나 숙여도 얼굴은 잰 쪽을 본다. 목이 5분의 2를 맡는다
  const neck = world.clone().invert().multiply(spin(...h)), bent = 2 * Math.acos(cl(Math.abs(neck.w), 0, 1)); if (bent > 1.15) neck.slerp(one, 1 - 1.15 / bent);
  const part = one.clone().slerp(neck, 0.4); put('neck', part); put('head', part.clone().invert().multiply(neck));
  // 팔 방향은 body.js 가 몸 기준으로 바꿔 둔 값이다. 화면 기준으로 되돌린 다음, 실제로 굽힌 몸통만큼 다시 뺀다
  const back = new Quaternion().setFromAxisAngle(Z.set(0, 0, 1), -b.lean * ARM).multiply(new Quaternion().setFromAxisAngle(Y.set(0, 1, 0), b.twist * ARM));
  for (const [side, arm] of [['left', A.armL], ['right', A.armR]]) {
    const s = side === 'left' ? 1 : -1, lift = ss(0, 1, arm.up[1]), shoulder = spin(0, 0, s * (lift * 0.30 + t.shrug * 0.34 + breath * 0.012)); put(side + 'Shoulder', shoulder);
    const turns = armTurns(side, arm); turns.UpperArm.premultiply(back).premultiply(world.clone().multiply(shoulder).invert()); for (const n in turns) put(side + n, turns[n]);
    FINGERS.forEach((f, i) => { const c = cl(arm.curl[i + 1], 0, 1); for (const p in BEND) put(side + f + p, spin(0, p === 'Proximal' ? -s * FAN[i] * 0.45 * arm.spread * (1 - c) : 0, -s * c * BEND[p])); });
    const c = cl(arm.curl[0], 0, 1); put(side + 'ThumbMetacarpal', spin(0, s * c * 0.35, -s * c * 0.30)); put(side + 'ThumbProximal', spin(0, s * c * 0.65, 0)); put(side + 'ThumbDistal', spin(0, s * c * 0.80, 0));
  }
  step(vrm, bone, put, hips, A.legs, t.hipTwist);
  const w = weigh(A); for (const k in w) if (!EXTRA.includes(k)) vrm.expressionManager.setValue(k, w[k]); extras?.set(w);
  if (gaze) { vrm.lookAt.target = null; vrm.lookAt.yaw = cl(A.gx * 1.6, -1, 1) * 30; vrm.lookAt.pitch = -cl(A.gy * 1.6, -1, 1) * 20; } else vrm.lookAt.target = camera;
}

/** 다리를 놓고, 더 낮은 발이 바닥에 닿게 골반 높이를 맞춘다. 그래서 무릎을 굽히면 저절로 앉는다 */
function step(vrm, bone, put, hips, legs, twist) {
  const root = bone('hips'); if (!root || !bone('leftFoot')) return;
  const side = new Vector3(1, 0, 0).applyAxisAngle(Y.set(0, 1, 0), twist), inverse = hips.clone().invert();
  for (const [name, key] of [['left', 'L'], ['right', 'R']]) {
    const q = legTurns(legs?.[key] || STAND[key], side); put(name + 'UpperLeg', inverse.clone().multiply(q.UpperLeg)); put(name + 'LowerLeg', q.UpperLeg.clone().invert().multiply(q.LowerLeg));
    put(name + 'Foot', q.LowerLeg.clone().invert().multiply(q.Foot));
  }
  // 처음 불릴 때의 골반 높이가 기본 자세다. 거기서 다리뼈 길이를 빼면 발목 높이가 된다
  if (!FLOOR.has(vrm)) FLOOR.set(vrm, ['leftUpperLeg', 'leftLowerLeg', 'leftFoot'].reduce((y, n) => y + bone(n).position.y, root.position.y));
  root.updateWorldMatrix(true, true); root.position.y += FLOOR.get(vrm) - Math.min(...['left', 'right'].map((s) => bone(s + 'Foot').getWorldPosition(WHERE).y));
}

/**
 * 얼굴만 크게 잡히면 MediaPipe 가 안 보이는 팔을 "들었다"고 지어낼 때가 있다. 그런 팔은 버리고 쉬는 자세로 둔다.
 * 표시: 팔꿈치는 어깨보다 위인데, 화면 안에 있어야 할 손목이 안 보이고, 손도 안 잡혔다. 거울이라 armL 이 12, 14, 16 번이다.
 * 늘어뜨린 팔은 손목이 안 보이면 몸 바깥쪽과 앞쪽에만 둔다. 옆 사람 쪽 팔꿈치는 가려져서 몸 안쪽이나 등 뒤에 있다고 읽힐 때가 있는데, 그대로 두면 손이 다리 속에 묻힌다.
 */
const CHAIN = { armL: [12, 14, 16, 1], armR: [11, 13, 15, -1] };
export function sure(limbs, points) {
  const keep = (side) => {
    const arm = limbs[side], [shoulder, elbow, wrist, s] = CHAIN[side]; if (!arm || arm.touch || points[wrist].visibility >= 0.5) return arm;
    if (points[elbow].y < points[shoulder].y && points[wrist].y > 0 && points[wrist].x > 0 && points[wrist].x < 1) return null;
    const clear = (v, least) => { if (!v) return v; const hang = ss(0.7, 0.9, -v[1]), out = Math.max(0, least - s * v[0]) * hang, front = Math.max(0, -v[2]) * hang; return out || front ? [v[0] + s * out, v[1], v[2] + front] : v; };
    const up = clear(arm.up, 0.2), fore = clear(arm.fore, 0.05); return up === arm.up && fore === arm.fore ? arm : { ...arm, up, fore };
  };
  return { ...limbs, armL: keep('armL'), armR: keep('armR') };
}
