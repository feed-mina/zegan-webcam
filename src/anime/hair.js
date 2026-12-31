/*
 * 머리카락을 흔들리게 한다. 캐릭터 파일의 머리카락은 머리뼈에 딱 붙어 있어서, 띄울 때 둘레를 여러 가닥으로 나눠 작은 뼈를 달아 준다.
 * 흔들림과 부딪힘(머리, 목, 어깨) 셈은 three-vrm 의 스프링 뼈를 쓴다. 파일은 그대로라서 캐릭터를 다시 만들 필요가 없다.
 */
import { Bone, BufferAttribute, Skeleton, Vector3 } from 'three'; import { VRMSpringBoneCollider, VRMSpringBoneColliderShapeCapsule, VRMSpringBoneColliderShapeSphere, VRMSpringBoneJoint, VRMSpringBoneManager } from '@pixiv/three-vrm';
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, TAU = Math.PI * 2;
export const AROUND = 14;      // 둘레의 가닥 수
const HOLD = 0.099, STEP = 0.066, SKULL = [0.0905, 0.0945, 0.0970];      // 정수리에서 여기까지는 머리에 붙어 있고, 그 아래로 이만큼마다 마디가 하나씩 있다 (미터)

/** 머리 길이에 맞춘 마디 깊이들(정수리에서 잰 거리). 단발은 둘, 긴 머리는 여섯까지 */
export const joints = (tall) => { const n = Math.max(1, Math.min(6, Math.round((tall - HOLD - 0.03) / STEP))); return Array.from({ length: n + 1 }, (_, i) => HOLD + i * Math.min(STEP, (tall - HOLD - 0.02) / n)); };
/** 점 하나를 어느 뼈들이 얼마씩 끄는지. 뼈 번호 0 은 머리, 1 + 가닥 * 마디 수 + 마디 는 흔들리는 뼈. free 가 0이면 머리에 딱 붙는다 */
export function share(turn, deep, levels, free = 1) {
  const at = ((turn / TAU) % 1 + 1) % 1 * AROUND, a = Math.floor(at) % AROUND, b = (a + 1) % AROUND, f = ss(0, 1, at - Math.floor(at)), n = levels.length - 1;
  let k = 0; while (k < n - 1 && deep > levels[k + 1]) k++; const t = ss(levels[k], levels[k + 1], deep), out = [];
  // 뼈는 점마다 넷까지다. 이웃한 가닥 둘과 이웃한 마디 둘이면 꼭 넷이다. 첫 마디 위는 머리다
  const give = (bone, w) => { if (bone < 0) out.push([0, w]); else out.push([1 + a * n + bone, w * (1 - f)], [1 + b * n + bone, w * f]); };
  give(k - 1, 1 - t); give(k, t); const got = free < 1 ? [[0, 1 - free], ...out.map(([i, w]) => [i, w * free])] : out;
  const sum = new Map(); for (const [i, w] of got) sum.set(i, (sum.get(i) || 0) + w); return [...sum].filter((p) => p[1] > 1e-5).sort((p, q) => q[1] - p[1]).slice(0, 4);
}

export function loosen(vrm) {
  let mesh = null; vrm.scene.traverse((o) => { if (o.isSkinnedMesh && o.name === 'hair') mesh = o; }); if (!mesh) return null;
  const raw = (n) => vrm.humanoid.getRawBoneNode(n), head = raw('head'), place = mesh.geometry.attributes.position, count = place.count, v = new Vector3(); vrm.scene.updateWorldMatrix(true, true);
  // 기본 자세의 자리로 센다. 머리카락 점은 머리뼈가 기본 자세일 때의 자리다
  const old = mesh.skeleton, slot = old.bones.indexOf(head), bind = old.boneInverses[slot].clone(), toWorld = bind.clone().invert(), kind = mesh.userData.hair || 'bob'; let low = 9, high = -9;
  for (let i = 0; i < count; i++) { const y = place.getY(i); low = Math.min(low, y); high = Math.max(high, y); }
  const mid = new Vector3(0, high - 0.113, 0.002), tall = high - low, levels = joints(tall), n = levels.length - 1, angle = (x, z) => Math.atan2(x - mid.x, z - mid.z);
  // 짧은 머리와 묶은 머리는 머리뼈에 붙은 곳을 움직이지 않는다. 뜬 끝과 묶은 꼬리만 흔들린다
  const off = (p) => (kind === 'short' || kind === 'tied' ? ss(0.016, 0.040, (Math.hypot((p.x - mid.x) / SKULL[0], (p.y - mid.y) / SKULL[1], (p.z - mid.z) / SKULL[2]) - 1) * 0.094) : 1);
  // 가닥마다 높이별 겉자리를 재서 뼈를 그 위에 둔다
  const spots = Array.from({ length: AROUND }, () => levels.map(() => [0, 0]));
  for (let i = 0; i < count; i++) { v.fromBufferAttribute(place, i); const a = Math.round((((angle(v.x, v.z) / TAU) % 1 + 1) % 1) * AROUND) % AROUND, r = Math.hypot(v.x - mid.x, v.z - mid.z); levels.forEach((l, k) => { if (Math.abs(high - v.y - l) < 0.03) { spots[a][k][0] += r; spots[a][k][1]++; } }); }
  const bones = [head], inverses = [bind], links = [];
  // 새 뼈는 머리뼈와 같은 쪽을 보게 두고 자리만 옮긴다. at 은 기본 자세에서의 자리
  const put = (name, parent, at) => { const rest = toWorld.clone().setPosition(at), bone = new Bone(); bone.name = name; bone.position.copy(at).applyMatrix4(parent.rest.clone().invert()); parent.bone.add(bone); return { bone, rest }; };
  for (let a = 0; a < AROUND; a++) {
    const turn = a / AROUND * TAU; let parent = { bone: head, rest: toWorld }, r = 0.095;
    levels.forEach((l, k) => { const [sum, seen] = spots[a][k]; if (seen) r = sum / seen; const next = put(`hair${a}_${k}`, parent, new Vector3(mid.x + Math.sin(turn) * r, high - l, mid.z + Math.cos(turn) * r)); if (k) links.push([parent.bone, next.bone]); if (k < n) { bones.push(next.bone); inverses.push(next.rest.clone().invert()); } parent = next; });
  }
  const index = new Uint16Array(count * 4), weight = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) { v.fromBufferAttribute(place, i); const parts = share(angle(v.x, v.z), high - v.y, levels, off(v)), sum = parts.reduce((s, p) => s + p[1], 0) || 1; parts.forEach(([b, w], k) => { index[4 * i + k] = b; weight[4 * i + k] = w / sum; }); }
  mesh.geometry.setAttribute('skinIndex', new BufferAttribute(index, 4)); mesh.geometry.setAttribute('skinWeight', new BufferAttribute(weight, 4)); mesh.bind(new Skeleton(bones, inverses), mesh.bindMatrix);
  // 머리, 목, 어깨, 긴 머리는 등과 가슴까지 뚫고 들어가지 않게 막는다. 자리는 모두 기본 자세에서의 자리다
  const wall = (name, a, radius, b = null) => { const node = raw(name); if (!node) return null; const inside = node.matrixWorld.clone().invert(), spot = (p) => new Vector3(...p).applyMatrix4(inside), c = new VRMSpringBoneCollider(b ? new VRMSpringBoneColliderShapeCapsule({ offset: spot(a), tail: spot(b), radius }) : new VRMSpringBoneColliderShapeSphere({ offset: spot(a), radius })); node.add(c); return c; };
  const at = (name) => raw(name).getWorldPosition(new Vector3()).toArray(), [nx, ny, nz] = at('neck');
  const colliders = [wall('head', [0, high - 0.117, 0.002], 0.082), wall('neck', [nx, ny - 0.02, nz], 0.043, [nx, ny + 0.07, nz + 0.01]), wall('leftUpperArm', at('leftUpperArm'), 0.055), wall('rightUpperArm', at('rightUpperArm'), 0.055)];
  if (kind === 'long' || kind === 'tied') colliders.push(wall('upperChest', [0, ny - 0.03, 0], 0.052, [0, ny - 0.13, 0.004]), wall('chest', [0, ny - 0.13, 0.004], 0.058, [0, ny - 0.25, 0.020]), wall('upperChest', [0.045, ny - 0.145, 0.058], 0.050), wall('upperChest', [-0.045, ny - 0.145, 0.058], 0.050));
  const springs = vrm.springBoneManager ||= new VRMSpringBoneManager(), group = { name: 'hair', colliders: colliders.filter(Boolean) };
  for (const [bone, child] of links) springs.addJoint(new VRMSpringBoneJoint(bone, child, { hitRadius: 0.008, stiffness: 0.65, gravityPower: n > 2 ? 0.22 : 0.10, gravityDir: new Vector3(0, -1, 0), dragForce: n > 2 ? 0.34 : 0.28 }, [group]));
  vrm.scene.updateWorldMatrix(true, true); springs.setInitState(); springs.reset(); return { mesh, bones, springs };
}
