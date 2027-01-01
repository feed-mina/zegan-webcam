/*
 * 찍는 동안 바닥이 어디이고 얼마나 찍혔는지 센다.
 * 크롬이 주는 local-floor 의 0 은 잰 값이 아니라 시작할 때 핸드폰의 1.2m 아래라서 바닥으로 믿지 않는다.
 */
const CELL = 0.1, STEP = 0.04;
export const ENOUGH = 1.5;      // 바닥이 이만큼(m²) 찍히면 충분하다

export function createFloor() {
  const hits = new Map(), levels = new Map();
  /** 높이별로 센 것에서, 두 칸을 더한 값이 enough 를 넘는 가장 낮은 높이 */
  const lowest = (count, enough) => { const keys = [...count.keys()].sort((a, b) => a - b); for (const k of keys) if (count.get(k) + (count.get(k + 1) || 0) >= enough) return k; return null; };
  const area = (k) => { const all = new Set(); for (const i of [k - 1, k, k + 1]) for (const c of levels.get(i) || []) all.add(c); return all.size * CELL * CELL; };
  return {
    /** 핸드폰이 찾은 평평한 면에 닿은 자리(4x4). 위를 보고 카메라보다 80cm 넘게 아래인 것만 센다 */
    hit(m, eye) { if (m[5] < 0.97 || eye - m[13] < 0.8) return; const k = Math.round(m[13] / STEP), h = hits.get(k) || { n: 0, sum: 0 }; h.n++; h.sum += m[13]; hits.set(k, h); },
    add(x, y, z) { const k = Math.round(y / STEP); let s = levels.get(k); if (!s) levels.set(k, s = new Set()); s.add(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)); },
    /** 잰 바닥 높이 (m). 모르면 null */
    get y() { const k = lowest(new Map([...hits].map(([a, h]) => [a, h.n])), 8); if (k === null) return null; const a = hits.get(k), b = hits.get(k + 1) || { n: 0, sum: 0 }; return (a.sum + b.sum) / (a.n + b.n); },
    /** 바닥이 찍힌 넓이 (m²). 잰 높이를 모르면 넓게 찍힌 가장 낮은 높이에서 센다 */
    get seen() { const y = this.y; if (y !== null) return area(Math.round(y / STEP)); const k = lowest(new Map([...levels].map(([a, s]) => [a, s.size])), ENOUGH / CELL / CELL); return k === null ? 0 : area(k); },
  };
}
