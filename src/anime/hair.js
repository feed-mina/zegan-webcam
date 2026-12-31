/*
 * 머리카락을 흔들리게 한다. 캐릭터 파일의 머리카락은 머리뼈에 딱 붙어 있어서, 띄울 때 둘레를 여러 가닥으로 나눠 작은 뼈를 달아 준다.
 * 흔들림과 부딪힘(머리, 목, 어깨) 셈은 three-vrm 의 스프링 뼈를 쓴다. 파일은 그대로라서 캐릭터를 다시 만들 필요가 없다.
 */
import { Bone, BufferAttribute, Skeleton, Vector3 } from 'three'; import { VRMSpringBoneCollider, VRMSpringBoneColliderShapeCapsule, VRMSpringBoneColliderShapeSphere, VRMSpringBoneJoint, VRMSpringBoneManager } from '@pixiv/three-vrm';
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, TAU = Math.PI * 2;
export const AROUND = 14, LEVELS = [0.62, 0.36, 0.12];      // 둘레의 가닥 수, 가닥마다 마디의 높이(끝 0 ~ 정수리 1)

/** 점 하나를 어느 뼈들이 얼마씩 끄는지. 뼈 번호 0 은 머리, 1 + 가닥 * 2 + 마디(0, 1) 는 흔들리는 뼈 */
export function share(turn, high) {
  const at = ((turn / TAU) % 1 + 1) % 1 * AROUND, a = Math.floor(at) % AROUND, b = (a + 1) % AROUND, f = ss(0, 1, at - Math.floor(at));
  const loose = 1 - ss(LEVELS[1], LEVELS[0], high), end = 1 - ss(LEVELS[2], LEVELS[1], high), one = loose * (1 - end), two = loose * end, root = 1 - loose;
  // 뼈는 점마다 넷까지라서, 머리와 마디 둘이 한꺼번에 걸리는 곳은 없게 높이를 나눠 두었다
  return [[0, root], [1 + a * 2, one * (1 - f)], [1 + b * 2, one * f], [2 + a * 2, two * (1 - f)], [2 + b * 2, two * f]].filter((p) => p[1] > 1e-5).sort((p, q) => q[1] - p[1]).slice(0, 4);
}

export function loosen(vrm) {
  let mesh = null; vrm.scene.traverse((o) => { if (o.isSkinnedMesh && o.name === 'hair') mesh = o; }); if (!mesh) return null;
  const raw = (n) => vrm.humanoid.getRawBoneNode(n), head = raw('head'), place = mesh.geometry.attributes.position, count = place.count, v = new Vector3(); vrm.scene.updateWorldMatrix(true, true);
  // 기본 자세의 자리로 센다. 머리카락 점은 머리뼈가 기본 자세일 때의 자리다
  const old = mesh.skeleton, slot = old.bones.indexOf(head), bind = old.boneInverses[slot].clone(), toWorld = bind.clone().invert(), low = new Vector3(9, 9, 9), high = new Vector3(-9, -9, -9);
  for (let i = 0; i < count; i++) { v.fromBufferAttribute(place, i); low.min(v); high.max(v); }
  const mid = low.clone().add(high).multiplyScalar(0.5), tall = high.y - low.y, angle = (x, z) => Math.atan2(x - mid.x, z - mid.z), level = (y) => (y - low.y) / tall;
  // 가닥마다 높이별 겉자리를 재서 뼈를 그 위에 둔다
  const spots = Array.from({ length: AROUND }, () => LEVELS.concat(0).map(() => [0, 0]));
  for (let i = 0; i < count; i++) { v.fromBufferAttribute(place, i); const a = Math.round((((angle(v.x, v.z) / TAU) % 1 + 1) % 1) * AROUND) % AROUND, r = Math.hypot(v.x - mid.x, v.z - mid.z), h = level(v.y); LEVELS.concat(0).forEach((l, k) => { if (Math.abs(h - l) < 0.12) { spots[a][k][0] += r; spots[a][k][1]++; } }); }
  const wide = Math.max(high.x - low.x, high.z - low.z) / 2, bones = [head], inverses = [bind], joints = [];
  // 새 뼈는 머리뼈와 같은 쪽을 보게 두고 자리만 옮긴다. at 은 기본 자세에서의 자리
  const put = (name, parent, at) => { const rest = toWorld.clone().setPosition(at), bone = new Bone(); bone.name = name; bone.position.copy(at).applyMatrix4(parent.rest.clone().invert()); parent.bone.add(bone); return { bone, rest }; };
  for (let a = 0; a < AROUND; a++) {
    const turn = a / AROUND * TAU, at = LEVELS.concat(0).map((l, k) => { const [sum, n] = spots[a][k], r = n ? sum / n : wide * 0.85; return new Vector3(mid.x + Math.sin(turn) * r, low.y + l * tall, mid.z + Math.cos(turn) * r); });
    const one = put(`hair${a}a`, { bone: head, rest: toWorld }, at[1]), two = put(`hair${a}b`, one, at[2]), tip = put(`hair${a}c`, two, at[3]);
    bones.push(one.bone, two.bone); inverses.push(one.rest.clone().invert(), two.rest.clone().invert()); joints.push([one.bone, two.bone], [two.bone, tip.bone]);
  }
  const index = new Uint16Array(count * 4), weight = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) { v.fromBufferAttribute(place, i); const parts = share(angle(v.x, v.z), level(v.y)), sum = parts.reduce((s, p) => s + p[1], 0) || 1; parts.forEach(([b, w], k) => { index[4 * i + k] = b; weight[4 * i + k] = w / sum; }); }
  mesh.geometry.setAttribute('skinIndex', new BufferAttribute(index, 4)); mesh.geometry.setAttribute('skinWeight', new BufferAttribute(weight, 4)); mesh.bind(new Skeleton(bones, inverses), mesh.bindMatrix);
  // 머리, 목, 어깨를 뚫고 들어가지 않게 막는다
  const size = tall / 0.25, wall = (bone, shape) => { const c = new VRMSpringBoneCollider(shape), node = raw(bone); if (!node) return null; node.add(c); return c; }, inHead = (p) => p.applyMatrix4(bind);
  const colliders = [wall('head', new VRMSpringBoneColliderShapeSphere({ offset: inHead(new Vector3(mid.x, low.y + tall * 0.55, mid.z)), radius: 0.082 * size })), wall('neck', new VRMSpringBoneColliderShapeCapsule({ offset: new Vector3(0, -0.02, 0), tail: new Vector3(0, 0.07, 0.01), radius: 0.043 * size })), ...['left', 'right'].map((s) => wall(`${s}UpperArm`, new VRMSpringBoneColliderShapeSphere({ offset: new Vector3(), radius: 0.055 * size })))].filter(Boolean);
  const springs = vrm.springBoneManager ||= new VRMSpringBoneManager(), group = { name: 'hair', colliders };
  for (const [bone, child] of joints) { springs.addJoint(new VRMSpringBoneJoint(bone, child, { hitRadius: 0.008 * size, stiffness: 0.65, gravityPower: 0.10, gravityDir: new Vector3(0, -1, 0), dragForce: 0.28 }, [group])); }
  vrm.scene.updateWorldMatrix(true, true); springs.setInitState(); springs.reset(); return { mesh, bones, springs };
}
