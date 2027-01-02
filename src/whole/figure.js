/*
 * 온몸 GNM 에 내 얼굴을 옮겨 심는다. 온몸 모델의 머리는 얼굴을 빚는 머리 모델과 점 하나까지 같아서, 얼굴형과 표정을 그대로 옮길 수 있다.
 * 자세는 뼈마다의 행렬 88개만 보내고 그래픽 카드가 움직인다. 점을 다시 보내는 것은 표정이 바뀐 얼굴뿐이다.
 */
import * as THREE from 'three';
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, lin = (v) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4);
export const NECK = [1.385, 1.455];      // 이 높이 사이에서 내 얼굴형과 몸이 섞인다 (미터)

/** 온몸의 점마다 머리 모델의 어느 점인지. 못 찾으면 -1 */
export function match(body, head) {
  const eye = body.jointIndex.get('left_eye') * 3, move = [0, 1, 2].map((a) => body.templateJoints[eye + a] - head.templateJoints[6 + a]), K = 0.006, grid = new Map(), key = (x, y, z) => `${Math.floor(x / K)},${Math.floor(y / K)},${Math.floor(z / K)}`;
  for (let j = 0; j < head.numVertices; j++) { const k = key(...[0, 1, 2].map((a) => head.template[j * 3 + a] + move[a])); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(j); }
  const to = new Int32Array(body.vertexCount).fill(-1); let exact = 0;
  for (let v = 0; v < body.vertexCount; v++) {
    const p = [0, 1, 2].map((a) => body.templateVertices[v * 3 + a]); if (p[1] < NECK[0] - 0.01) continue; let best = 0.012 ** 2;
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const j of grid.get(key(p[0] + x * K, p[1] + y * K, p[2] + z * K)) || []) { let d = 0; for (let a = 0; a < 3; a++) d += (head.template[j * 3 + a] + move[a] - p[a]) ** 2; if (d < best) { best = d; to[v] = j; } }
    if (to[v] >= 0 && best < 1e-8) exact++;
  }
  return { to, exact, move };
}

/** 뼈 물체 없이 행렬만 쓰는 뼈대. 행렬은 온몸 모델이 계산해 둔다 */
export class Bones extends THREE.Skeleton {
  constructor(model) { super(new Array(model.deformationJointCount)); this.model = model; }
  update() { this.boneMatrices.set(this.model.skinMatrices); if (this.boneTexture) this.boneTexture.needsUpdate = true; }
}
export function skinned(geometry, material, bones) { const mesh = new THREE.SkinnedMesh(geometry, material); mesh.bindMode = THREE.DetachedBindMode; mesh.bind(bones, new THREE.Matrix4()); mesh.frustumCulled = false; mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.6); return mesh; }

export function createFigure(body, head) {
  const n = body.vertexCount, face = head.model, { to } = match(body, face), blend = new Float32Array(n), inner = new Uint8Array(n); for (const v of body.innerVertices) inner[v] = 1;
  for (let v = 0; v < n; v++) if (to[v] >= 0) blend[v] = inner[v] ? 1 : ss(...NECK, body.templateVertices[v * 3 + 1]);
  const moving = Uint32Array.from({ length: n }, (_, v) => v).filter((v) => blend[v] > 0), geometry = new THREE.BufferGeometry(), attr = (size) => new THREE.BufferAttribute(new Float32Array(n * size), size);
  const at = { position: attr(3), normal: attr(3), color: attr(3), spot: attr(4), cover: attr(2), lift: attr(1), ball: attr(3), pull: attr(3), rouge: attr(1), skinIndex: new THREE.BufferAttribute(body.skinIndices, 4), skinWeight: new THREE.BufferAttribute(body.skinWeights, 4, true) }; for (const k in at) geometry.setAttribute(k, at[k]);
  at.position.usage = at.normal.usage = THREE.DynamicDrawUsage; const first = moving[0], last = moving.at(-1), from = head.mesh.geometry.attributes, bones = new Bones(body), mesh = skinned(geometry, head.skin, bones);
  geometry.setIndex(new THREE.BufferAttribute(body.visibleTriangles, 1));

  // 온몸을 고친 것이 그래픽 카드로 가기 전에 얼굴만 보내면 팔다리가 옛 모양으로 남는다. 다 보낼 때까지 표시해 둔다
  const waiting = new Set(); for (const k of [at.position, at.normal]) k.onUpload(() => waiting.delete(k)); let cuts = 0;

  /** 얼굴 점을 머리 모델에서 옮겨 온다. 목에서는 몸 쪽으로 서서히 섞는다 */
  function face2body() {
    const p = from.position.array, q = from.normal.array, base = body.identityVertices, N = body.bindNormals, P = at.position.array, M = at.normal.array, T = face.template;
    for (const v of moving) { const j = to[v] * 3, w = blend[v], i = v * 3; for (let a = 0; a < 3; a++) { P[i + a] = base[i + a] + (p[j + a] - T[j + a]) * w; M[i + a] = N[i + a] + (q[j + a] - N[i + a]) * w; } }
    for (const k of [at.position, at.normal]) { k.clearUpdateRanges(); if (!waiting.has(k)) k.addUpdateRange(first * 3, (last - first + 1) * 3); k.needsUpdate = true; }
  }
  return {
    mesh, bones, to, blend, body, attributes: at,
    /** 얼굴형과 체형이 바뀌었을 때 온몸을 다시 맞춘다 */
    shape() {
      face.resetPose(); head.update(); body.updateIdentity(); const T = face.template, p = from.position.array;
      // 체형 숫자는 얼굴도 조금 바꾼다. 얼굴은 내 것이어야 하니 머리에서는 되돌린다
      const headAt = body.jointIndex.get('head') * 3, shift = [0, 1, 2].map((a) => body.bindJoints[headAt + a] - body.templateJoints[headAt + a]); for (const v of moving) { const w = blend[v]; for (let a = 0; a < 3; a++) { const i = v * 3 + a; body.identityVertices[i] += (body.templateVertices[i] + shift[a] - body.identityVertices[i]) * w; } }
      for (const [k, name] of [[2, 'left_eye'], [3, 'right_eye']]) { const e = body.jointIndex.get(name) * 3; for (let a = 0; a < 3; a++) { let s = body.templateJoints[e + a] + shift[a]; for (let c = 0; c < face.identityDim; c++) s += face.identity[c] * face.jointIdentityBasis[c * face.numJoints * 3 + k * 3 + a]; body.bindJoints[e + a] = s; } }
      const keep = body.identityVertices.slice(); for (const v of moving) for (let a = 0; a < 3; a++) body.identityVertices[v * 3 + a] += (p[to[v] * 3 + a] - T[to[v] * 3 + a]) * blend[v];
      body.expression.fill(0); body.updateBind(); at.position.array.set(body.bindVertices); at.normal.array.set(body.bindNormals); body.identityVertices.set(keep); for (const k of [at.position, at.normal]) waiting.add(k); face2body();
    },
    /** 사진과 색을 옮긴다 */
    paint() {
      const skin = head.base; for (let v = 0; v < n; v++) { const j = to[v], w = j < 0 ? 0 : inner[v] ? 1 : ss(1.42, 1.50, body.templateVertices[v * 3 + 1]); for (let a = 0; a < 3; a++) at.color.array[v * 3 + a] = lin(skin[a]) * (1 - w) + (w ? from.color.array[j * 3 + a] * w : 0); if (j >= 0) { at.cover.array[v * 2] = from.cover.array[j * 2] * w; at.cover.array[v * 2 + 1] = from.cover.array[j * 2 + 1]; for (let a = 0; a < 4; a++) at.spot.array[v * 4 + a] = from.spot.array[j * 4 + a]; for (let a = 0; a < 3; a++) at.ball.array[v * 3 + a] = from.ball.array[j * 3 + a]; } }
      for (let v = 0; v < n; v++) if (to[v] >= 0) at.lift.array[v] = from.lift.array[to[v]] * 0.4;      // 머리카락 밑의 두피를 조금 올려 틈이 비치지 않게 한다
      for (let v = 0; v < n; v++) if (to[v] >= 0) at.rouge.array[v] = head.rouge.array[to[v]];
      for (const k of ['color', 'cover', 'spot', 'ball', 'lift', 'rouge']) at[k].needsUpdate = true; this.doll();
    },
    /** 인형처럼 다듬은 눈과 턱의 모양을 옮긴다 */
    doll() { for (let v = 0; v < n; v++) if (to[v] >= 0) for (let a = 0; a < 3; a++) at.pull.array[v * 3 + a] = head.shift[to[v] * 3 + a] * head.doll * blend[v]; at.pull.needsUpdate = true; },
    /** 표정이 바뀐 만큼만 */
    express() { head.update(); face2body(); },
    /** 옷에 가려진 살은 그리지 않는다. 옷을 뚫고 나오지 않게 하는 가장 쉬운 방법이다 */
    hide(covered) { const all = body.visibleTriangles, kept = []; for (let i = 0; i < all.length; i += 3) if (!(covered[all[i]] && covered[all[i + 1]] && covered[all[i + 2]])) kept.push(all[i], all[i + 1], all[i + 2]); geometry.setIndex(kept); geometry.index.version = ++cuts; },      // 번호가 늘어야 그물로 볼 때 쓰는 선도 새로 만들어진다
  };
}
