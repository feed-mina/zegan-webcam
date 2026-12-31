/*
 * 웹캠이 찍은 얼굴 점 478개 → 구글 GNM 머리(점 17,821개)로 빚은 내 얼굴.
 * 1) learn: 편안한 얼굴 여러 장을 평균 내어 얼굴형을 한 번 맞춘다.
 * 2) follow: 그 얼굴을 기준으로 표정, 고개, 눈동자를 매 순간 계산한다. 얼굴형은 다시 바꾸지 않는다.
 * 카메라나 화면 없이도 시험할 수 있다. 길이는 미터, x 는 내 왼쪽, y 는 위, z 는 얼굴 앞.
 */
import { applySimilarity, choleskySolve, FaceRetargeter, fitIdentity, fitSimilarity, landmarksToModelAxes } from '../soft/gnm/FaceFit.js';
import { FACE_CORRESPONDENCE as F } from '../soft/gnm/FaceCorrespondence.js';
import { fixLips } from './lips.js';

const cl = (v, a, b) => Math.max(a, Math.min(b, v)), mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const RIGID = [...F.landmarks].filter((_, i) => F.rigid[i]);
/** 벌어지는 곳마다: 위쪽 점들, 아래쪽 점들 */
export const GAPS = { eyeL: [[387, 386, 385], [373, 374, 380]], eyeR: [[160, 159, 158], [144, 145, 153]], mouth: [[81, 82, 13, 312, 311], [178, 87, 402]] };
const LIDS = { eyeL: [[466, 388, 387, 386, 385, 384, 398], [249, 390, 373, 374, 380, 381, 382], 'left_eye_region', [263, 362, 334, 296, 336]], eyeR: [[246, 161, 160, 159, 158, 157, 173], [7, 163, 144, 145, 153, 154, 155], 'right_eye_region', [33, 133, 105, 66, 107]] };
const IRIS = { L: [473, 263, 362], R: [468, 33, 133] };

/** 얼굴 점 여러 장을 같은 자리에 겹쳐 평균 낸다. 카메라의 자잘한 떨림이 줄어든다 */
export function average(shots, aspect) {
  const all = Uint16Array.from({ length: 478 }, (_, i) => i), rigid = Uint16Array.from(RIGID);
  const clouds = shots.map((s) => landmarksToModelAxes(s, all, aspect, new Float64Array(478 * 3))), firm = shots.map((s) => landmarksToModelAxes(s, rigid, aspect, new Float64Array(rigid.length * 3)));
  const sum = new Float64Array(478 * 3);
  clouds.forEach((c, n) => { const moved = applySimilarity(c, fitSimilarity(firm[n], firm[0]), new Float64Array(c.length)); for (let i = 0; i < sum.length; i++) sum[i] += moved[i] / shots.length; });
  return Array.from({ length: 478 }, (_, i) => ({ x: sum[i * 3], y: -sum[i * 3 + 1], z: -sum[i * 3 + 2] }));      // 가로세로 비율이 이미 풀려 있어 다음부터는 1 로 읽는다
}

/** 정면을 보고 있는지: 코끝이 두 볼의 가운데쯤이고, 두 눈이 나란한가 */
export function facing(l, aspect) { const wide = Math.abs(l[454].x - l[234].x) || 1; return { side: Math.abs((l[1].x - l[234].x) / (l[454].x - l[234].x || 1) - 0.5), tilt: Math.abs(Math.atan2(l[263].y - l[33].y, (l[263].x - l[33].x) * aspect)), wide }; }

export function createTwin(model) {
  fixLips(model);
  const row = new Map(); F.landmarks.forEach((l, i) => row.set(l, i));
  const vertex = (l) => F.vertices[row.get(l)], stride = model.numVertices * 3, names = model.meta.expressionNames, basis = (k, v, a) => model.expressionBasis[k * stride + v * 3 + a] * model.expressionScales[k];
  const solver = new FaceRetargeter(model, { smoothing: 0, regionBudget: { left_eye_region: 8, right_eye_region: 8, lower_face_region: 30, tongue: 0, pupils: 0 }, regionGain: {} });
  const middle = (ids, get) => mean(ids.filter((l) => row.has(l)).map(get));
  // 표정 성분 하나가 눈이나 입을 몇 m 벌리는지
  const widen = Object.fromEntries(Object.entries(GAPS).map(([k, [up, low]]) => [k, Float64Array.from({ length: model.expressionDim }, (_, c) => middle(up, (l) => basis(c, vertex(l), 1)) - middle(low, (l) => basis(c, vertex(l), 1)))]));
  const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

  /** 원하는 점들이 원하는 만큼 움직이는 표정을 한 번 풀어 둔다. goals: [점, 옮길 거리(m) 셋, 무게] */
  function pose(region, goals) {
    const ids = names.flatMap((n, k) => (n.startsWith(region) ? [k] : [])), n = ids.length, A = new Float64Array(n * n), b = new Float64Array(n);
    for (const [v, move, weight] of goals) for (let a = 0; a < 3; a++) { const line = ids.map((k) => basis(k, v, a) * 1000), want = move[a] * 1000; for (let i = 0; i < n; i++) { b[i] += weight * line[i] * want; for (let j = 0; j < n; j++) A[i * n + j] += weight * line[i] * line[j]; } }
    for (let i = 0; i < n; i++) A[i * n + i] += 0.3;
    const x = choleskySolve(A, b, n), out = new Float64Array(model.expressionDim); ids.forEach((k, i) => { out[k] = x[i]; }); return out;
  }
  const T = (v, a) => model.template[v * 3 + a], still = (l) => [vertex(l), [0, 0, 0], 1];
  const act = {};
  for (const [k, [up, low, region, hold]] of Object.entries(LIDS)) act[k] = pose(region, [...up.map((l, i) => { const u = vertex(l), d = vertex(low[i]); return [u, [0, (T(d, 1) - T(u, 1)) * 0.86, 0.0012], 1]; }), ...low.map((l, i) => { const u = vertex(up[i]), d = vertex(l); return [d, [0, (T(u, 1) - T(d, 1)) * 0.14, 0], 1]; }), ...hold.map(still)]);
  act.mouth = pose('lower_face_region', [...[178, 87, 402].map((l) => [vertex(l), [0, -0.012, -0.004], 1]), ...[181, 84, 17, 314, 405].map((l) => [vertex(l), [0, -0.012, -0.004], 1]), ...[152, 148, 377, 200].map((l) => [vertex(l), [0, -0.011, -0.005], 1]), ...[81, 82, 13, 312, 311, 37, 0, 267, 2, 164].map(still), ...[78, 308, 61, 291].map((l) => [vertex(l), [0, -0.004, -0.002], 0.6])]);

  let identity = null, rest = null, base = {}, usual = {}, expression = new Float32Array(model.expressionDim);
  const seen = new Float64Array(F.count * 3), flat = new Float64Array(F.count * 3);
  const y = (l) => flat[row.get(l) * 3 + 1], x = (l) => flat[row.get(l) * 3];
  function measure(landmarks, aspect, transform) {
    applySimilarity(landmarksToModelAxes(landmarks, F.landmarks, aspect, seen), transform, flat);
    const gap = Object.fromEntries(Object.entries(GAPS).map(([k, [up, low]]) => [k, middle(up, y) - middle(low, y)]));
    const look = Object.values(IRIS).map(([i, a, b]) => [x(i) - (x(a) + x(b)) / 2, y(i) - (y(a) + y(b)) / 2]);
    return { gap, look: [mean(look.map((v) => v[0])), mean(look.map((v) => v[1]))] };
  }

  return {
    get ready() { return !!identity; },
    get identity() { return identity; },
    /** 편안한 얼굴 여러 장으로 얼굴형을 정한다 */
    learn(shots, aspect) {
      const face = average(shots, aspect), fit = fitIdentity(model, face, 1);
      this.use(fit.identity); solver.reset(); rest = measure(face, 1, solver.solve(face, 1).transform);
      return { identity, before: fit.rmsBefore, after: fit.rmsAfter, rest };
    },
    /** 이미 정한 얼굴형을 그대로 쓴다 */
    use(values) {
      identity = Float32Array.from(values); solver.setIdentity(identity); model.setIdentityVector(identity);
      const at = (l) => { const v = vertex(l); let s = T(v, 1); for (let k = 0; k < identity.length; k++) if (identity[k]) s += identity[k] * model.identityBasis[k * stride + v * 3 + 1] * model.identityScales[k]; return s; };
      for (const [k, [up, low]] of Object.entries(GAPS)) { base[k] = middle(up, at) - middle(low, at); const ref = (l) => F.reference[row.get(l) * 3 + 1]; usual[k] = middle(up, ref) - middle(low, ref); }
    },
    set rest(value) { rest = value; }, get rest() { return rest; },
    /** 한 장 → 표정 383개, 고개(축과 각도), 눈동자 각도. blink 는 MediaPipe 가 본 눈 감은 정도(없어도 된다) */
    follow(landmarks, aspect, blink = {}) {
      const s = solver.solve(landmarks, aspect), m = measure(landmarks, aspect, s.transform), r = rest || m; expression.set(s.expression);
      const open = {};
      for (const [k, side] of [['eyeL', 'eyeBlinkLeft'], ['eyeR', 'eyeBlinkRight']]) {
        const shut = cl(((blink[side] || 0) - 0.35) / 0.35, 0, 1); open[k] = cl((m.gap[k] / Math.max(r.gap[k], 0.002) - 0.22) / 0.78, 0, 1.3) * (1 - shut);
        add(k, base[k] * cl(r.gap[k] / usual[k], 0.55, 1.25) * open[k]);     // 원래 눈이 큰지 작은지도 살린다
      }
      open.mouth = Math.max(0, m.gap.mouth - r.gap.mouth - 0.0008); add('mouth', base.mouth + open.mouth);
      return { expression, head: s.headRotation, eyes: [cl((m.look[0] - r.look[0]) / 0.011, -0.55, 0.55), cl(-(m.look[1] - r.look[1]) / 0.011, -0.35, 0.35)], open, transform: s.transform, rms: s.rms };
    },
  };
  /** 눈이나 입이 원하는 만큼 벌어지게, 풀어 둔 표정을 필요한 만큼만 더한다 */
  function add(k, want) {
    const now = base[k] + dot(widen[k], expression), each = dot(widen[k], act[k]), much = cl((want - now) / each, k === 'mouth' ? -0.6 : -0.7, k === 'mouth' ? 4.5 : 1.25);
    for (let i = 0; i < expression.length; i++) if (act[k][i]) expression[i] += act[k][i] * much;
  }
}
