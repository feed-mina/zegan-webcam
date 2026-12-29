/*
 * 얼굴 점 478개 → 병아리의 얼굴 연기.
 * 1) 무표정일 때 GNM 얼굴 틀(구글의 3D 얼굴 모델)을 내 얼굴에 맞춘다. 그 값은 메모리에만 있다.
 * 2) 매 순간 이마와 광대처럼 안 움직이는 점으로 머리 움직임을 빼고, 나머지 점이 몇 mm 움직였는지 잰다.
 * 3) 그 거리로 눈, 눈썹, 볼, 부리를 움직인다. 화면은 거울이라 마지막에 왼쪽과 오른쪽을 바꾼다.
 */
import { fitIdentity, fitSimilarity, applySimilarity, landmarksToModelAxes } from './gnm/FaceFit.js';
import { FACE_CORRESPONDENCE as F } from './gnm/FaceCorrespondence.js';
import { model } from './gnm/model-lite.js';

const cl = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const where = new Map(); F.landmarks.forEach((l, i) => where.set(l, i));
const RIGID = []; F.rigid.forEach((r, i) => { if (r) RIGID.push(i); });
const LIDS = { L: [[386, 385, 387], [374, 380, 373]], R: [[159, 158, 160], [145, 153, 144]] };

export function createFace() {
  let rigidBase = null, rest = null, asked = true, pool = [], since = 0;
  const seen = new Float64Array(F.count * 3), rigidSeen = new Float64Array(RIGID.length * 3);

  // 얼마나 무표정한가: 작을수록 편안한 얼굴
  const effort = (b) => (b.jawOpen || 0) * 2 + Math.max(b.mouthSmileLeft || 0, b.mouthSmileRight || 0) + Math.max(b.eyeBlinkLeft || 0, b.eyeBlinkRight || 0) + (b.mouthPucker || 0) + (b.browInnerUp || 0) + Math.max(b.browDownLeft || 0, b.browDownRight || 0) + Math.max(b.mouthFrownLeft || 0, b.mouthFrownRight || 0);
  function align(landmarks, aspect) {
    landmarksToModelAxes(landmarks, F.landmarks, aspect, seen);
    RIGID.forEach((r, i) => { for (let a = 0; a < 3; a++) rigidSeen[i * 3 + a] = seen[r * 3 + a]; });
    return applySimilarity(seen, fitSimilarity(rigidSeen, rigidBase), new Float64Array(seen.length));
  }
  function settle(frame, aspect) {
    const { identity } = fitIdentity(model, frame.landmarks, aspect), stride = model.numVertices * 3;
    rigidBase = new Float64Array(RIGID.length * 3);
    RIGID.forEach((r, i) => { for (let a = 0; a < 3; a++) { let v = F.reference[r * 3 + a]; for (let k = 0; k < identity.length; k++) v += identity[k] * model.identityBasis[k * stride + F.vertices[r] * 3 + a] * model.identityScales[k]; rigidBase[i * 3 + a] = v; } });
    rest = { p: align(frame.landmarks, aspect), b: { ...frame.blendshapes } };
  }

  return {
    get ready() { return !!rest; },
    /** 지금부터 1초 동안 가장 편안한 얼굴을 새 기준으로 삼는다 */
    recenter() { asked = true; pool = []; },
    read({ landmarks, blendshapes }, aspect, stamp) {
      if (asked) {
        if (!pool.length) since = stamp;
        pool.push({ landmarks: landmarks.map(({ x, y, z }) => ({ x, y, z })), blendshapes: { ...blendshapes }, effort: effort(blendshapes) });
        if (stamp - since > 1000 && pool.length > 4) { settle(pool.reduce((a, b) => (b.effort < a.effort ? b : a)), aspect); asked = false; pool = []; }
        if (!rest) return null;
      }
      return act(align(landmarks, aspect), rest, blendshapes);
    },
  };
}

function act(p, rest, b) {
  const at = (q, l) => { const j = where.get(l) * 3; return [q[j] * 1000, q[j + 1] * 1000, q[j + 2] * 1000]; }, D = (l) => { const x = at(p, l), y = at(rest.p, l); return [x[0] - y[0], x[1] - y[1], x[2] - y[2]]; };
  const d = (k) => cl((b[k] || 0) - (rest.b[k] || 0), 0, 1), l = D(308), r = D(78), up = D(13), m = D(86), n = D(316), low = [0, 1, 2].map((i) => (m[i] + n[i]) / 2), mid = (up[1] + low[1]) / 2;
  const lid = (q, s) => LIDS[s][0].reduce((sum, u, i) => sum + Math.abs(at(q, u)[1] - at(q, LIDS[s][1][i])[1]), 0), open = (s) => lid(p, s) / Math.max(0.5, lid(rest.p, s));
  const eye = (s, side) => ({ open: cl((open(s) - 0.32) / 0.62, 0, 1.35) * (1 - ss(0.45, 0.7, b['eyeBlink' + side] || 0)), squint: d('eyeSquint' + side) });
  const brow = (inner, middle, outer) => ({ y: D(middle)[1], tilt: D(inner)[1] - D(outer)[1] });
  const left = d('mouthSmileLeft') - d('mouthFrownLeft'), right = d('mouthSmileRight') - d('mouthFrownRight'), flip = (c) => [-c[0], c[1], c[2]];
  const look = ((b.eyeLookOutLeft || 0) - (b.eyeLookInLeft || 0) + (b.eyeLookInRight || 0) - (b.eyeLookOutRight || 0)) / 2;
  return {                                    // 거울: 내 왼쪽이 화면 왼쪽(캐릭터의 R)으로 간다
    gap: Math.max(0, up[1] - low[1] - 1.2), width: (l[0] - r[0]) / 2, shift: -cl((l[0] + r[0]) / 2, -5, 5), pucker: d('mouthPucker'), sr: left, sl: right,
    cornerR: cl((l[1] - mid) * 0.45 + left * 5, -6, 7), cornerL: cl((r[1] - mid) * 0.45 + right * 5, -6, 7),
    R: eye('L', 'Left'), L: eye('R', 'Right'), bR: brow(336, 334, 300), bL: brow(107, 105, 70), cR: flip(D(280)), cL: flip(D(50)), gx: -look, gy: (b.eyeLookUpLeft || 0) - (b.eyeLookDownLeft || 0),
  };
}
