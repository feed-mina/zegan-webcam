// 입체 화면: 모델 없이, 거리 숫자를 펴고 떨림을 줄이는 계산과 모델에 넣을 사진 크기를 본다
import test from 'node:test'; import assert from 'node:assert/strict';
import { range, spread } from '../src/depth/spread.js'; import { sizeFor, SIZES } from '../src/depth/eye.js';
const slope = (n, k = 1, b = 0) => Float32Array.from({ length: n }, (_, i) => b + k * i / (n - 1));

test('가까운 것은 1, 먼 것은 0 에 가깝게 편다', () => { const near = spread(slope(5000, 8, 3)); assert.equal(near[0], 0); assert.equal(near[4999], 1); assert.ok(Math.abs(near[2500] - 0.5) < 0.01); });
test('튀는 점 하나가 전체를 납작하게 만들지 않는다', () => { const d = slope(5000); d[10] = 900; const [low, high] = range(d); assert.ok(low < 0.05 && high < 1); assert.ok(spread(d)[2500] > 0.45); });
test('벽만 보이면 작은 차이를 크게 부풀리지 않는다', () => { const near = spread(slope(5000, 0.01, 5)); assert.ok(Math.max(...near) - Math.min(...near) < 0.05); });
test('조금 떨리면 섞고, 많이 움직이면 바로 따라간다', () => {
  const memory = {}, first = Float32Array.from(spread(slope(5000), memory)), next = slope(5000); next[2000] += 0.04; next[3000] = 0; const near = spread(next, memory);
  assert.ok(near[2000] - first[2000] > 0.005 && near[2000] - first[2000] < 0.03); assert.ok(near[3000] < 0.01);
});
test('그림 크기가 바뀌면 앞 장면을 섞지 않는다', () => { const memory = {}; spread(slope(5000), memory); assert.equal(spread(slope(3000), memory).length, 3000); });
test('모델에 넣는 사진은 가로세로가 14의 배수다', () => { for (const s of Object.values(SIZES)) for (const long of Object.values(s)) for (const a of [4 / 3, 16 / 9, 9 / 16, 1]) { const [w, h] = sizeFor(long, a); assert.ok(w % 14 === 0 && h % 14 === 0 && Math.max(w, h) === long); assert.ok(Math.abs(w / h / a - 1) < 0.08, `${w}x${h}`); } });
