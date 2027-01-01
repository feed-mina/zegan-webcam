/* 모델이 낸 "가까울수록 큰 숫자"를 0(가장 멂)~1(가장 가까움)로 펴고, 떨림을 줄인다. 진짜 길이(미터)가 아니라 서로의 앞뒤 순서다. */
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
/** 가장자리 2%씩은 버리고 잰 범위. 튀는 점 하나 때문에 화면 전체가 납작해지지 않는다 */
export function range(depth) {
  const step = Math.max(1, Math.floor(depth.length / 4000)), some = []; for (let i = 0; i < depth.length; i += step) some.push(depth[i]); some.sort((a, b) => a - b);
  const at = (p) => some[Math.round((some.length - 1) * p)]; return [at(0.02), at(0.98)];
}
/** memory 에 앞 장면을 남겨 두고, 조금 바뀐 점은 섞고 많이 바뀐 점은 바로 따라간다. 움직인 것이 꼬리를 남기지 않는다 */
export function spread(depth, memory = {}) {
  let [low, high] = range(depth); if (memory.range) { low = memory.range[0] + (low - memory.range[0]) * 0.25; high = memory.range[1] + (high - memory.range[1]) * 0.25; } memory.range = [low, high];
  const wide = Math.max(high - low, Math.abs(high) * 0.12, 1e-6), before = memory.near?.length === depth.length ? memory.near : null, near = new Float32Array(depth.length);
  for (let i = 0; i < near.length; i++) { const v = cl((depth[i] - low) / wide, 0, 1); near[i] = before && Math.abs(v - before[i]) < 0.07 ? before[i] + (v - before[i]) * 0.45 : v; }
  return (memory.near = near);
}
