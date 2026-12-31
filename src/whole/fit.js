/* 카메라가 읽은 몸 점에서 내 몸의 비율을 재서, 온몸 모델의 비율 값으로 바꾼다.
   길이는 모두 몸통 길이로 나눈 비율이라, 카메라와의 거리나 키를 몰라도 된다. 몸의 두께는 재지 않는다. */
const POINT = { shoulder: [11, 12], elbow: [13, 14], wrist: [15, 16], hip: [23, 24], knee: [25, 26], ankle: [27, 28] };
const JOINT = { shoulder: 'arm', elbow: 'elbow', wrist: 'hand', hip: 'leg', knee: 'knee', ankle: 'foot' };
/** 잰 부분 → 그 길이를 바꾸는 모델 값 번호 (GNM Body v4의 비율 값) */
export const PARTS = { shoulder: 10, upperArm: 11, lowerArm: 12, hip: 13, thigh: 14, shin: 15 };
export const NAMES = { shoulder: '어깨', upperArm: '위팔', lowerArm: '아래팔', hip: '골반', thigh: '허벅지', shin: '종아리' };
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), mid = (a, b) => a.map((v, i) => (v + b[i]) / 2);
const mean = (list) => (list.length ? list.reduce((s, v) => s + v, 0) / list.length : null);

/** 양쪽 점 여섯 쌍 → 몸통으로 나눈 길이들. at(이름, 0|1)은 [x, y, z] 또는 안 보이면 null */
function ratios(at) {
  const [ls, rs, lh, rh] = [at('shoulder', 0), at('shoulder', 1), at('hip', 0), at('hip', 1)]; if (!ls || !rs || !lh || !rh) return null;
  const torso = far(mid(ls, rs), mid(lh, rh)); if (!(torso > 1e-6)) return null;
  const side = (a, b) => mean([0, 1].map((s) => (at(a, s) && at(b, s) ? far(at(a, s), at(b, s)) : null)).filter((v) => v !== null));
  const out = { shoulder: far(ls, rs), hip: far(lh, rh), upperArm: side('shoulder', 'elbow'), lowerArm: side('elbow', 'wrist'), thigh: side('hip', 'knee'), shin: side('knee', 'ankle') };
  for (const k in out) { if (out[k] === null) delete out[k]; else out[k] /= torso; } return out;
}
/** 카메라가 읽은 몸 점 33개(실제 길이) → 비율. 또렷이 보이는 점만 쓴다 */
export const measure = (world, sure = 0.6) => (world ? ratios((name, s) => { const p = world[POINT[name][s]]; return p && (p.visibility ?? 1) >= sure ? [p.x, p.y, p.z] : null; }) : null);
/** 모델이 지금 서 있는 몸의 비율 */
export function modelRatios(body) {
  return ratios((name, s) => { const i = body.jointNames.indexOf(`${s ? 'right' : 'left'}_${JOINT[name]}`); return [0, 1, 2].map((c) => body.bindJoints[i * 3 + c]); });
}
/** 여러 번 잰 것을 모아 가운데 값을 낸다. 한두 번 튄 값에 속지 않는다 */
export function createGauge(need = 8) {
  const seen = {}; let count = 0;
  return {
    get count() { return count; },
    add(world) { const r = measure(world); if (!r) return; count += 1; for (const k in r) (seen[k] ||= []).push(r[k]); },
    result() { const out = {}; for (const k in seen) if (seen[k].length >= need) { const list = [...seen[k]].sort((a, b) => a - b); out[k] = list[list.length >> 1]; } return out; },
  };
}
/** 잰 비율에 맞는 모델 값을 찾는다. 모델의 길이는 값에 곧게 따라 변하므로 두 번 재서 맞춘다. { 값 번호: 값 } */
export function fitTo(body, want, limit = 2) {
  const out = {}, kept = body.identity.slice();
  for (const part in PARTS) {
    if (!(want[part] > 0)) continue; const k = PARTS[part], from = modelRatios(body)[part];
    body.setIdentityCoefficient(k, kept[k] + 1); const slope = modelRatios(body)[part] - from; body.setIdentityCoefficient(k, kept[k]);
    if (Math.abs(slope) > 1e-6) out[k] = Math.max(-limit, Math.min(limit, kept[k] + (want[part] - from) / slope));
  }
  return out;
}
