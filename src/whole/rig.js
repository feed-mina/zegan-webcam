/*
 * 애니메이션 캐릭터를 움직이던 연기 값(drive.js 의 pose)을 온몸 GNM 의 뼈 64개로 옮긴다.
 * pose 는 양팔을 벌린 자세가 기본인 뼈대를 움직인다. 그런 뼈대를 하나 만들어 두고, 온몸 GNM 의 기본 자세(팔을 비스듬히 내린 자세)와의 차이만큼 돌려 넣는다.
 * 화면은 거울이다. 몸 전체를 좌우로 뒤집어 그리므로, 화면의 왼팔은 이 몸의 오른팔이다.
 */
import { Matrix4, Object3D, Quaternion, Vector3 } from 'three';
const SIDES = [['left', 1], ['right', -1]], FINGERS = { Index: 'index', Middle: 'middle', Ring: 'ring', Little: 'pinky' }, PARTS = ['Proximal', 'Intermediate', 'Distal'];
const PARENT = { hips: null, spine: 'hips', chest: 'spine', upperChest: 'chest', neck: 'upperChest', head: 'neck' };
for (const [s] of SIDES) {
  Object.assign(PARENT, { [s + 'Shoulder']: 'upperChest', [s + 'UpperArm']: s + 'Shoulder', [s + 'LowerArm']: s + 'UpperArm', [s + 'Hand']: s + 'LowerArm', [s + 'UpperLeg']: 'hips', [s + 'LowerLeg']: s + 'UpperLeg', [s + 'Foot']: s + 'LowerLeg' });
  for (const f in FINGERS) PARTS.forEach((p, i) => { PARENT[s + f + p] = i ? s + f + PARTS[i - 1] : s + 'Hand'; }); ['ThumbMetacarpal', 'ThumbProximal', 'ThumbDistal'].forEach((p, i, all) => { PARENT[s + p] = i ? s + all[i - 1] : s + 'Hand'; });
}
/** 뼈 이름 → 온몸 GNM 의 뼈 이름 */
export const NAMES = { hips: 'hips', spine: 'spine_1', chest: 'spine_2', upperChest: 'spine_3', neck: 'neck', head: 'head' };
for (const [s] of SIDES) {
  Object.assign(NAMES, { [s + 'Shoulder']: s + '_shoulder', [s + 'UpperArm']: s + '_arm', [s + 'LowerArm']: s + '_elbow', [s + 'Hand']: s + '_hand', [s + 'UpperLeg']: s + '_leg', [s + 'LowerLeg']: s + '_knee', [s + 'Foot']: s + '_foot' });
  for (const f in FINGERS) PARTS.forEach((p, i) => { NAMES[s + f + p] = `${s}_hand_${FINGERS[f]}_${i + 1}`; }); ['ThumbMetacarpal', 'ThumbProximal', 'ThumbDistal'].forEach((p, i) => { NAMES[s + p] = `${s}_hand_thumb_${i + 1}`; });
}
const basis = (x, near) => { const X = x.clone().normalize(), Y = near.clone().addScaledVector(X, -near.dot(X)).normalize(); return new Matrix4().makeBasis(X, Y, new Vector3().crossVectors(X, Y)); };

export function createRig(body) {
  const joint = (name) => body.jointIndex.get(name), spot = (name) => new Vector3().fromArray(body.bindJoints, joint(name) * 3), bones = {}, fix = {}, root = new Object3D(), swap = (n) => (n.startsWith('left') ? 'right' + n.slice(4) : n.startsWith('right') ? 'left' + n.slice(5) : n);
  for (const name in PARENT) { bones[name] = new Object3D(); (PARENT[name] ? bones[PARENT[name]] : root).add(bones[name]); }

  /** 뼈 길이가 바뀌면 다시 잰다 */
  function measure() {
    const dir = (a, b) => spot(b).sub(spot(a)), len = (a, b) => dir(a, b).length();
    bones.hips.position.copy(spot('hips')); for (const [b, a] of [['spine', 'hips'], ['chest', 'spine'], ['upperChest', 'chest'], ['neck', 'upperChest'], ['head', 'neck']]) bones[b].position.copy(dir(NAMES[a], NAMES[b]));
    for (const [side, s] of SIDES) {
      // 뒤집어 그리므로 화면의 왼쪽 뼈는 이 몸의 오른쪽에서 잰다
      const o = swap(side), flip = (v) => v.setX(-v.x); bones[side + 'Shoulder'].position.copy(flip(dir('spine_3', o + '_shoulder'))); bones[side + 'UpperArm'].position.copy(flip(dir(o + '_shoulder', o + '_arm'))); bones[side + 'LowerArm'].position.set(s * len(o + '_arm', o + '_elbow'), 0, 0); bones[side + 'Hand'].position.set(s * len(o + '_elbow', o + '_hand'), 0, 0);
      bones[side + 'UpperLeg'].position.copy(flip(dir('hips', o + '_leg'))); bones[side + 'LowerLeg'].position.set(0, -len(o + '_leg', o + '_knee'), 0); bones[side + 'Foot'].position.set(0, -len(o + '_knee', o + '_foot'), 0);
      // 기본 자세의 뼈를 벌린 자세로 돌리는 회전. 이 몸의 팔 기준이다
      const out = new Vector3(s, 0, 0), front = new Vector3(0, 0, 1), swing = (v, want) => new Quaternion().setFromUnitVectors(v.normalize(), want);
      fix[side + '_arm'] = swing(dir(side + '_arm', side + '_elbow'), out); fix[side + '_elbow'] = swing(dir(side + '_elbow', side + '_hand'), out); fix[side + '_leg'] = swing(dir(side + '_leg', side + '_knee'), new Vector3(0, -1, 0)); fix[side + '_knee'] = swing(dir(side + '_knee', side + '_foot'), new Vector3(0, -1, 0));
      // 손은 방향과 손바닥을 함께 맞춘다. 벌린 자세에서 손바닥은 아래, 검지는 앞을 본다
      const across = dir(side + '_hand_pinky_1', side + '_hand_index_1'), want = (x) => new Quaternion().setFromRotationMatrix(basis(out, front).multiply(basis(x, across).transpose())); fix[side + '_hand'] = want(dir(side + '_hand', side + '_hand_middle_1'));
      for (const f of Object.values(FINGERS)) for (let i = 1; i < 4; i++) fix[`${side}_hand_${f}_${i}`] = want(dir(`${side}_hand_${f}_${i}`, `${side}_hand_${f}_${i + 1}`)); for (let i = 1; i < 4; i++) fix[`${side}_hand_thumb_${i}`] = fix[side + '_hand'];
    }
    root.updateMatrixWorld(true); fake = fresh();      // drive.js 는 뼈대마다 바닥 높이를 외워 둔다. 길이가 바뀌면 새 뼈대로 알게 한다
  }
  const order = body.jointNames.map((name) => Object.keys(NAMES).find((n) => NAMES[n] === name) || null), q = new Quaternion(), m = new Matrix4(), nine = new Float64Array(9), eye = new Vector3();
  const fresh = () => ({ humanoid: { getNormalizedBoneNode: (n) => bones[n] || null }, expressionManager: { setValue() {} }, lookAt: { yaw: 0, pitch: 0, target: null } }); let fake = fresh();
  return {
    /** drive.js 의 pose 가 움직이는 뼈대 */
    get vrm() { return fake; }, bones, measure,
    /** 뼈대의 지금 자세를 온몸 GNM 으로 옮긴다. eyes: [옆, 위아래] 라디안 */
    apply(eyes = [0, 0]) {
      root.updateMatrixWorld(true); const home = spot('hips'); bones.hips.position.x = home.x;
      for (let j = 0; j < order.length; j++) {
        const name = order[j]; if (!name) { body.rotations.fill(0, j * 3, j * 3 + 3); if (/toe|_4$/.test(body.jointNames[j])) { const p = body.jointParents[j] * 9; for (let k = 0; k < 9; k++) body.jointRotations[j * 9 + k] = body.jointRotations[p + k]; } continue; }
        bones[swap(name)].getWorldQuaternion(q); q.set(q.x, -q.y, -q.z, q.w); const c = fix[body.jointNames[j]]; if (c) q.multiply(c); const e = m.makeRotationFromQuaternion(q).elements; for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) nine[r * 3 + k] = e[k * 4 + r]; body.setJointWorldRotation(j, nine);
      }
      for (const n of ['left_eye', 'right_eye']) { const j = joint(n), f = j * 9; eye.set(eyes[1], eyes[0], 0); for (let k = 0; k < 3; k++) body.rotations[j * 3 + k] = body.boneFrames[f + k] * eye.x + body.boneFrames[f + 3 + k] * eye.y + body.boneFrames[f + 6 + k] * eye.z; }
      body.translation[0] = 0; body.translation[1] = bones.hips.position.y - home.y; body.updatePose();
    },
  };
}
