/*
 * 애니메이션 캐릭터가 입은 옷을 벗겨 3D 나(온몸 GNM)에게 맞춰 입힌다.
 * 1) 캐릭터의 뼈마다 내 뼈로 가는 자리를 구해서 옷을 내 자세와 키로 옮긴다. 2) 내 몸의 겉에 맞게 당기거나 민다. 주름은 남긴다. 3) 가장 가까운 살의 뼈를 따라가게 한다.
 * 옷은 이 화면의 메모리에만 있고 파일로 내보내지 않는다 (anime-body Model Data Terms 1.1 은 옷만 따로 나눠 주는 것을 막는다).
 */
import * as THREE from 'three'; import { SELF } from './self.js';
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
/** 캐릭터 뼈 → [내 뼈, 내 다음 뼈, 캐릭터의 다음 뼈] */
export const PAIRS = { hips: ['hips', 'spine_1', 'spine'], spine: ['spine_1', 'spine_2', 'chest'], chest: ['spine_2', 'spine_3', 'upperChest'], upperChest: ['spine_3', 'neck', 'neck'], neck: ['neck', 'head', 'head'], head: ['head'] };
for (const s of ['left', 'right']) Object.assign(PAIRS, { [s + 'Shoulder']: [s + '_shoulder', s + '_arm', s + 'UpperArm'], [s + 'UpperArm']: [s + '_arm', s + '_elbow', s + 'LowerArm'], [s + 'LowerArm']: [s + '_elbow', s + '_hand', s + 'Hand'], [s + 'Hand']: [s + '_hand'], [s + 'UpperLeg']: [s + '_leg', s + '_knee', s + 'LowerLeg'], [s + 'LowerLeg']: [s + '_knee', s + '_foot', s + 'Foot'], [s + 'Foot']: [s + '_foot', s + '_toe_base', s + 'Toes'], [s + 'Toes']: [s + '_toe_base'] });

/** 가까운 점을 빨리 찾는 칸 */
export function finder(points, count, size = 0.03, use = () => true) {
  const grid = new Map(), key = (x, y, z) => (Math.floor(x / size) + 512) * 1048576 + (Math.floor(y / size) + 512) * 1024 + Math.floor(z / size) + 512; for (let i = 0; i < count; i++) if (use(i)) { const k = key(points[i * 3], points[i * 3 + 1], points[i * 3 + 2]); if (grid.has(k)) grid.get(k).push(i); else grid.set(k, [i]); }
  return (x, y, z, far = 6) => { let best = Infinity, who = -1; for (let r = 0; r <= far; r++) { if (who >= 0 && best <= ((r - 1) * size) ** 2) break; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) { if (Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) !== r) continue; for (const i of grid.get(key(x + a * size, y + b * size, z + c * size)) || []) { const d = (points[i * 3] - x) ** 2 + (points[i * 3 + 1] - y) ** 2 + (points[i * 3 + 2] - z) ** 2; if (d < best) { best = d; who = i; } } } } return [who, Math.sqrt(best)]; };
}

/** 몸통의 점을 옮긴다. 다리, 배, 어깨, 목의 높이를 서로 맞추고 그 사이는 곧게 잇는다. 뼈마다 따로 늘이면 골반과 어깨에서 옷이 벌어진다 */
export function trunk(rest, mine) {
  const pair = (a, b, wide) => { const u = rest(a), v = mine(b); return { from: u[1], to: v[1], z: [u[2], v[2]], wide }; }, ratio = (a, b) => Math.abs(mine(b)[0] / rest(a)[0]), low = ratio('leftUpperLeg', 'left_leg'), high = ratio('leftUpperArm', 'left_arm');
  const knots = [pair('leftUpperLeg', 'left_leg', low), pair('chest', 'spine_2', 1.15), pair('leftUpperArm', 'left_arm', high), pair('neck', 'neck', high * 0.9)], mix = (a, b, k) => a + (b - a) * k;
  return (x, y, z) => { let k = 0; while (k < knots.length - 2 && y > knots[k + 1].from) k++; const a = knots[k], b = knots[k + 1], t = (y - a.from) / (b.from - a.from), c = cl(t, 0, 1), height = t < 0 ? a.to + (y - a.from) : t > 1 ? b.to + (y - b.from) : mix(a.to, b.to, t); return [x * mix(a.wide, b.wide, c), height, mix(a.z[1], b.z[1], c) + (z - mix(a.z[0], b.z[0], c)) * 1.15]; };
}
/** 팔다리 뼈마다의 4x4: 캐릭터의 기본 자세 → 내 기본 자세. rest(이름): 캐릭터 뼈의 자리, mine(이름): 내 뼈의 자리 */
export function moves(rest, mine) {
  const V = (p) => p && new THREE.Vector3(...p), out = {};
  for (const [name, [to, next, after]] of Object.entries(PAIRS)) {
    if (!/Arm|Leg|Hand|Foot|Toes/.test(name)) continue; const a = V(rest(name)), b = V(mine(to)); if (!a || !b) continue; const c = V(after && rest(after)), d = V(next && mine(next)), m = new THREE.Matrix4().makeTranslation(-a.x, -a.y, -a.z);
    if (c && d && /Arm|Leg/.test(name)) { const u = c.sub(a), w = d.sub(b), long = cl(w.length() / u.length(), 0.6, 1.7); u.normalize(); w.normalize(); const k = long - 1.1;      // 뼈를 따라 늘이고, 비틀지 않고 곧바로 돌린다
      m.premultiply(new THREE.Matrix4().set(1.1 + k * u.x * u.x, k * u.x * u.y, k * u.x * u.z, 0, k * u.y * u.x, 1.1 + k * u.y * u.y, k * u.y * u.z, 0, k * u.z * u.x, k * u.z * u.y, 1.1 + k * u.z * u.z, 0, 0, 0, 0, 1)).premultiply(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(u, w))); }
    out[name] = m.premultiply(new THREE.Matrix4().makeTranslation(b.x, b.y, b.z));
  }
  return out;
}

/** 캐릭터가 입은 옷을 기본 자세의 점으로 꺼낸다 */
export function undress(vrm) {
  let mesh = null; vrm.scene.traverse((o) => { if (o.isSkinnedMesh && [o.material].flat().some((m) => m.name === 'clothes')) mesh = o; }); if (!mesh) return null;
  const pose = vrm.humanoid.getNormalizedPose(); vrm.humanoid.resetNormalizedPose(); vrm.humanoid.update(); vrm.scene.updateWorldMatrix(true, true); mesh.skeleton.update();
  const inside = vrm.scene.matrixWorld.clone().invert(), p = new THREE.Vector3(), place = {}; for (const n of Object.keys(PAIRS)) { const o = vrm.humanoid.getRawBoneNode(n); if (o) place[n] = p.setFromMatrixPosition(o.matrixWorld).applyMatrix4(inside).toArray(); }
  // 꼬임 뼈처럼 이름이 없는 뼈는, 이름이 있는 윗뼈를 따른다
  const names = new Map(Object.keys(PAIRS).map((n) => [vrm.humanoid.getRawBoneNode(n), n])), own = mesh.skeleton.bones.map((b) => { while (b && !names.has(b)) b = b.parent; return names.get(b) || 'hips'; });
  const g = mesh.geometry, n = g.attributes.position.count, points = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p.fromBufferAttribute(g.attributes.position, i); mesh.applyBoneTransform(i, p).applyMatrix4(mesh.matrixWorld).applyMatrix4(inside); points.set([p.x, p.y, p.z], i * 3); }
  const bones = Array.from({ length: n * 4 }, (_, i) => own[g.attributes.skinIndex.getComponent(Math.floor(i / 4), i % 4)]), weights = Float32Array.from({ length: n * 4 }, (_, i) => g.attributes.skinWeight.getComponent(Math.floor(i / 4), i % 4)); vrm.humanoid.setNormalizedPose(pose); vrm.humanoid.update(); vrm.scene.updateWorldMatrix(true, true);
  const m = [mesh.material].flat()[0]; return { points, bones, weights, index: Uint32Array.from(g.index.array), uv: Float32Array.from({ length: n * 2 }, (_, i) => g.attributes.uv.getComponent(Math.floor(i / 2), i % 2)), map: m.map || m.uniforms?.map?.value || null, place };
}

/**
 * 꺼낸 옷을 내 몸에 맞춘다. body: 온몸 모델, skin: 지금 살의 자리, gap: 살에서 띄울 거리.
 * { geometry, covered } 를 준다. covered 는 옷에 가려져 그리지 않을 살
 */
export function tailor(cloth, body, skin, { gap = 0.005 } = {}) {
  const n = cloth.points.length / 3, N = body.bindNormals, rest = (k) => cloth.place[k], mine = (k) => { const i = body.jointIndex.get(k); return i === undefined ? null : Array.from(body.bindJoints.subarray(i * 3, i * 3 + 3)); }, M = moves(rest, mine), middle = trunk(rest, mine), at = new Float32Array(n * 3), p = new THREE.Vector3();
  for (let i = 0; i < n; i++) { const own = cloth.points.subarray(i * 3, i * 3 + 3), rested = middle(...own); for (let k = 0; k < 4; k++) { const w = cloth.weights[i * 4 + k], m = w && M[cloth.bones[i * 4 + k]]; if (!w) continue; const to = m ? p.fromArray(own).applyMatrix4(m).toArray() : rested; for (let a = 0; a < 3; a++) at[i * 3 + a] += to[a] * w; } }
  // 그림 때문에 둘로 나뉜 점은 하나로 묶는다. 안 묶으면 솔기가 벌어진다
  const root = new Int32Array(n), seen = new Map(); for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((a) => Math.round(cloth.points[i * 3 + a] * 20000)).join(); if (!seen.has(k)) seen.set(k, i); root[i] = seen.get(k); }
  const rim = new Map(); for (let i = 0; i < cloth.index.length; i += 3) for (let e = 0; e < 3; e++) { const a = root[cloth.index[i + e]], b = root[cloth.index[i + (e + 1) % 3]]; if (a === b) continue; const back = b + '_' + a; if (rim.has(back)) rim.delete(back); else rim.set(a + '_' + b, [a, b]); }
  const inner = new Uint8Array(body.vertexCount); for (const v of body.innerVertices) inner[v] = 1; const find = finder(skin, body.vertexCount, 0.02, (v) => !inner[v]), only = Array.from({ length: n }, (_, i) => i).filter((i) => root[i] === i), host = new Int32Array(n);
  // 이어진 조각(윗옷, 바지)마다 살에서 띄울 거리. 위쪽 조각일수록 바깥에 입는다
  const up = Int32Array.from(root), top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (let i = 0; i < cloth.index.length; i += 3) { const a = top(cloth.index[i]); up[top(cloth.index[i + 1])] = a; up[top(cloth.index[i + 2])] = a; }
  const piece = new Map(); for (const i of only) { const k = top(i), o = piece.get(k) || { n: 0, y: 0 }; o.n++; o.y += at[i * 3 + 1]; piece.set(k, o); } const order = [...piece].sort((a, b) => a[1].y / a[1].n - b[1].y / b[1].n).map(([k]) => k), layer = new Uint8Array(n); for (const i of only) layer[i] = Math.min(3, order.indexOf(top(i)));
  const space = (i) => gap + layer[i] * 0.007, measure = () => { const d = new Float32Array(n); for (const i of only) { const [v] = find(at[i * 3], at[i * 3 + 1], at[i * 3 + 2], 12), h = host[i] = Math.max(0, v) * 3; d[i] = (at[i * 3] - skin[h]) * N[h] + (at[i * 3 + 1] - skin[h + 1]) * N[h + 1] + (at[i * 3 + 2] - skin[h + 2]) * N[h + 2]; } return d; };
  // 가까운 자리의 점은 안감이든 겉감이든 함께 옮긴다. 그래야 두 겹이 서로 뚫지 않고 잔주름도 남는다
  const along = (size, reach, amount) => { const move = [0, 1, 2].map((a) => Float32Array.from({ length: n }, (_, i) => (root[i] === i ? N[host[i] + a] * amount[i] : 0))), soft = spread(at, only, layer, move, size, reach); for (const i of only) for (let a = 0; a < 3; a++) at[i * 3 + a] += soft[i * 3 + a]; };
  for (let turn = 0; turn < 4; turn++) { const d = measure(); along(0.016, 2, Float32Array.from(d, (v, i) => space(i) + 0.003 - v)); }
  for (let turn = 0; turn < 5; turn++) { const d = measure(); along(0.010, 1, Float32Array.from(d, (v, i) => Math.max(0, space(i) - 0.002 - v) * 1.6)); }
  { const d = measure(); for (const i of only) { const k = space(i) * 0.4 - d[i]; if (k > 0) for (let a = 0; a < 3; a++) at[i * 3 + a] += N[host[i] + a] * k; } }
  const skinIndex = new Uint8Array(n * 4), skinWeight = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const r = root[i], v = host[r] / 3; for (let a = 0; a < 3; a++) at[i * 3 + a] = at[r * 3 + a]; for (let k = 0; k < 4; k++) { skinIndex[i * 4 + k] = body.skinIndices[v * 4 + k]; skinWeight[i * 4 + k] = body.skinWeights[v * 4 + k] / 65535; } }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(at, 3)); geometry.setAttribute('uv', new THREE.BufferAttribute(cloth.uv.slice(), 2)); geometry.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4)); geometry.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4)); geometry.setIndex(new THREE.BufferAttribute(cloth.index.slice(), 1)); geometry.setAttribute('normal', new THREE.BufferAttribute(joined(at, cloth.index, root), 3));
  // 옷감이 바로 바깥에 있는 살은 숨긴다. 드러난 살 가까이는 남겨서 깃과 소매 끝에 틈이 생기지 않게 한다
  const over = finder(at, n, 0.02, (i) => root[i] === i), first = new Uint8Array(body.vertexCount); for (let v = 0; v < first.length; v++) { if (inner[v]) { first[v] = 1; continue; } const s = [0, 1, 2].map((a) => skin[v * 3 + a]), [i] = over(...s.map((x, a) => x + N[v * 3 + a] * 0.01), 1); if (i < 0) continue; const d = s.map((x, a) => at[i * 3 + a] - x), out = d[0] * N[v * 3] + d[1] * N[v * 3 + 1] + d[2] * N[v * 3 + 2]; first[v] = out > 0 && out < 0.03 && Math.hypot(...d) ** 2 - out ** 2 < 0.012 ** 2 ? 1 : 0; }
  const bare = finder(skin, body.vertexCount, 0.02, (v) => !first[v]), covered = Uint8Array.from(first, (on, v) => (on && !inner[v] && bare(skin[v * 3], skin[v * 3 + 1], skin[v * 3 + 2], 1)[0] < 0 ? 1 : 0));
  return { geometry, covered };
}
/** 점마다의 이동량을 칸(size)으로 모아 둘레 reach 칸까지 고르게 편 뒤 다시 읽는다. 겹(layer)이 다르면 섞지 않는다 */
export function spread(at, only, layer, move, size, reach) {
  const cells = new Map(), key = (x, y, z, l) => (((x + 512) * 1024 + y + 512) * 1024 + z + 512) * 4 + l, spot = (i, a) => at[i * 3 + a] / size; for (const i of only) { const c = [0, 1, 2].map((a) => Math.floor(spot(i, a))), k = key(...c, layer[i]), o = cells.get(k) || { c, l: layer[i], n: 0, s: [0, 0, 0] }; o.n++; for (let a = 0; a < 3; a++) o.s[a] += move[a][i]; cells.set(k, o); }
  const around = []; for (let a = -reach; a <= reach; a++) for (let b = -reach; b <= reach; b++) for (let c = -reach; c <= reach; c++) around.push([a, b, c, Math.exp(-(a * a + b * b + c * c) / (reach * reach))]);
  const soft = new Map(); for (const [k, o] of cells) { let w = 0; const s = [0, 0, 0]; for (const [a, b, c, g] of around) { const q = cells.get(key(o.c[0] + a, o.c[1] + b, o.c[2] + c, o.l)); if (!q) continue; w += g; for (let e = 0; e < 3; e++) s[e] += q.s[e] / q.n * g; } soft.set(k, s.map((v) => v / w)); }
  const out = new Float32Array(layer.length * 3); for (const i of only) { const f = [0, 1, 2].map((a) => spot(i, a) - 0.5), b = f.map(Math.floor); let w = 0; const s = [0, 0, 0]; for (let c = 0; c < 8; c++) { const o = [c & 1, (c >> 1) & 1, c >> 2], q = soft.get(key(b[0] + o[0], b[1] + o[1], b[2] + o[2], layer[i])); if (!q) continue; const g = o.reduce((m, v, a) => m * (v ? f[a] - b[a] : 1 - f[a] + b[a]), 1) + 1e-6; w += g; for (let e = 0; e < 3; e++) s[e] += q[e] * g; } for (let e = 0; e < 3; e++) out[i * 3 + e] = w ? s[e] / w : 0; }
  return out;
}
/** 솔기를 넘어 이어지는 법선 */
function joined(at, index, root) { const out = new Float32Array(at.length); for (let i = 0; i < index.length; i += 3) { const [a, b, c] = [index[i], index[i + 1], index[i + 2]].map((v) => root[v] * 3), u = [0, 1, 2].map((k) => at[b + k] - at[a + k]), w = [0, 1, 2].map((k) => at[c + k] - at[a + k]), m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (const v of [a, b, c]) for (let k = 0; k < 3; k++) out[v + k] += m[k]; } for (let i = 0; i < root.length; i++) { const r = root[i] * 3, l = Math.hypot(out[r], out[r + 1], out[r + 2]) || 1; if (root[i] === i) for (let k = 0; k < 3; k++) out[r + k] /= l; else for (let k = 0; k < 3; k++) out[i * 3 + k] = out[r + k]; } return out; }

/** 만화 그늘 대신 진짜 천처럼 빛을 받는 재질. 무늬와 주름 그림은 캐릭터 옷의 것이다 */
export function fabric(map) { const m = new THREE.MeshStandardMaterial({ map, roughness: 0.9, metalness: 0, side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { s.uniforms.selfLight = SELF; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float selfLight;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.22 * selfLight;'); }; return m; }
