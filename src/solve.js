/*
 * 인식 결과 → 연기 데이터. 웹캠 없이도 시험할 수 있는 순수 계산이다.
 * 2026-12-06 병아리 시제품의 tracker.js 에서 가져와 찰흙 병아리에 맞게 줄이고 고쳤다.
 *
 *   face : { blendshapes: {이름: 0~1}, matrix: 16칸 회전 행렬(열 우선) } 또는 null
 *   pose : { landmarks: [33점 화면 좌표], worldLandmarks: [33점 3D 좌표] } 또는 null
 *   memory : 호출 사이에 이어지는 값(내 기준 자세). 빈 객체로 시작한다.
 *
 * 화면은 거울이다: 내 오른쪽 → 화면 오른쪽(캐릭터의 왼쪽, L).
 */
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const crisp = (v, lo, hi) => clamp(((v || 0) - lo) / (hi - lo), 0, 1);
const unit = (v) => { const n = Math.hypot(...v) || 1e-6; return v.map((x) => x / n); };
const SIDES = { L: { shoulder: 12, elbow: 14, wrist: 16 }, R: { shoulder: 11, elbow: 13, wrist: 15 } };
const SEEN = 0.5, CALIBRATE = 20;

/** 얼굴 행렬에서 고개를 끄덕인 각만 (라디안) */
export const nodOf = (m) => Math.asin(clamp(-unit([m[8], m[9], m[10]])[1], -1, 1));

export function solve(face, pose, memory, dt = 0.05, aspect = 4 / 3) {
  const out = { head: null, face: null, arms: {}, torso: null, lift: 0, squash: 1, found: false, calibrating: false };

  if (face?.matrix) {
    const m = face.matrix, col = (i) => unit([m[i * 4], m[i * 4 + 1], m[i * 4 + 2]]);
    const cx = col(0), cy = col(1), cz = col(2);
    const nod = nodOf(m), turn = Math.atan2(cz[0], cz[2]), tilt = Math.atan2(cx[1], cy[1]);
    // 카메라 높이마다 고개 각도가 달라 보여서, 처음 1초쯤의 각도를 "정면"으로 삼는다
    memory.frames = (memory.frames || 0) + 1;
    if (memory.frames <= CALIBRATE) memory.nod = memory.frames === 1 ? nod : memory.nod + (nod - memory.nod) / memory.frames;
    out.calibrating = memory.frames <= CALIBRATE;
    out.head = { nod: clamp(nod - memory.nod, -0.5, 0.5), turn: clamp(-turn, -0.85, 0.85), tilt: clamp(-tilt, -0.6, 0.6) };
    out.found = true;
  }
  if (face?.blendshapes) {
    const b = face.blendshapes, two = (k) => ((b[k + 'Left'] || 0) + (b[k + 'Right'] || 0)) / 2;
    out.face = {
      // 거울이라 내 왼쪽 눈은 캐릭터의 오른쪽 눈을 움직인다
      eyeBlinkRight: crisp(b.eyeBlinkLeft, 0.25, 0.6),
      eyeBlinkLeft: crisp(b.eyeBlinkRight, 0.25, 0.6),
      jawOpen: crisp(b.jawOpen, 0.05, 0.55),
      mouthSmile: crisp(two('mouthSmile'), 0.15, 0.7),
      surprise: Math.max(crisp(b.browInnerUp, 0.45, 0.85), crisp(two('eyeWide'), 0.25, 0.6)),
    };
    out.found = true;
  }

  const w = pose?.worldLandmarks, flat = pose?.landmarks;
  if (w) {
    const seen = (i) => (w[i].visibility ?? flat[i].visibility ?? 1) > SEEN;
    const at = (i) => [-w[i].x, -w[i].y, -w[i].z];          // 거울 + y 를 위로 + z 를 앞으로
    if (seen(11) && seen(12)) {
      for (const side of ['L', 'R']) {
        const p = SIDES[side], end = seen(p.wrist) ? p.wrist : seen(p.elbow) ? p.elbow : null;
        if (end != null) { const a = at(p.shoulder), b = at(end); out.arms[side] = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); }
      }
      const a = at(12), b = at(11), across = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
      out.torso = { lean: clamp(Math.atan2(across[1], Math.hypot(across[0], across[2])) * 0.9, -0.4, 0.4), twist: clamp(Math.atan2(-across[2], across[0]) * 0.4, -0.3, 0.3), bow: 0 };
      // 폴짝·움츠리기: 어깨 높이가 평소보다 빨리 오르내리면 따라 한다
      const width = Math.hypot((flat[12].x - flat[11].x) * aspect, flat[12].y - flat[11].y) || 1e-6;
      const height = -((flat[11].y + flat[12].y) / 2) / width;
      if (memory.height == null) memory.height = height;
      const rise = height - memory.height;
      memory.height += rise * Math.min(1, dt / 3);
      out.lift = clamp((rise - 0.1) * 1.2, 0, 0.8);
      out.squash = 1 + clamp(rise + 0.08, -0.35, 0) * 0.35;
    }
  }
  return out;
}

// 인식값은 조금씩 떨린다. 표정은 빠르게, 몸은 천천히 따라가게 해서 떨림을 줄인다.
export function smooth(prev, next, dt) {
  if (!prev) return structuredClone(next);
  const k = (tau) => 1 - Math.exp(-dt / tau), mix = (a, b, r) => (a ?? 0) + ((b ?? 0) - (a ?? 0)) * r;
  const bag = (a, b, r) => { const o = {}; for (const key of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) o[key] = mix(a?.[key], b?.[key], r); return o; };
  const arm = (side) => { const a = prev.arms?.[side], b = next.arms?.[side]; if (!b) return undefined; return a ? a.map((v, i) => mix(v, b[i], k(0.09))) : b; };
  return {
    head: bag(prev.head, next.head, k(0.07)), face: bag(prev.face, next.face, k(0.04)), torso: bag(prev.torso, next.torso, k(0.12)),
    arms: { L: arm('L'), R: arm('R') }, lift: mix(prev.lift, next.lift, k(0.06)), squash: mix(prev.squash ?? 1, next.squash ?? 1, k(0.08)),
  };
}
