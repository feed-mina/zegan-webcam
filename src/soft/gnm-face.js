/*
 * GNM 이 잰 얼굴 점 70개(mm) → 병아리의 얼굴 연기. face.js 와 같은 값을 돌려주므로 그대로 바꿔 끼울 수 있다.
 * 점은 gnm/face_math.py 가 머리에 붙은 자리로 바꿔 보낸다. 그래서 고개를 돌려도 표정 때문에 움직인 거리만 남는다.
 * 순서: 얼굴 점 68개의 표준 순서 + 오른쪽 볼(68) + 왼쪽 볼(69). x 는 사람의 왼쪽, y 는 위.
 */
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const COUNT = 70, LIDS = { L: [[43, 47], [44, 46]], R: [[37, 41], [38, 40]] };
const middle = (list) => list.sort((a, b) => a - b)[list.length >> 1];

export function createGnmFace() {
  let rest = null, asked = true, pool = [], since = 0;
  return {
    get ready() { return !!rest; },
    /** 지금부터 1초 동안의 가운데 값을 새 무표정으로 삼는다 */
    recenter() { asked = true; pool = []; },
    read(points, stamp) {
      if (points?.length !== COUNT * 2) return null;
      if (asked) {
        if (!pool.length) since = stamp;
        pool.push(points);
        // 눈을 깜빡인 장면이 섞여도 흔들리지 않게 점마다 가운데 값을 쓴다
        if (stamp - since > 1000 && pool.length > 4) { rest = points.map((_, i) => middle(pool.map((p) => p[i]))); asked = false; pool = []; }
        if (!rest) return null;
      }
      return act(points, rest);
    },
  };
}

function act(p, rest) {
  const D = (i) => [p[i * 2] - rest[i * 2], p[i * 2 + 1] - rest[i * 2 + 1], 0], y = (q, i) => q[i * 2 + 1];
  const mean = (...ids) => ids.reduce((s, i) => s + D(i)[1], 0) / ids.length;
  const lid = (q, s) => LIDS[s].reduce((sum, [up, low]) => sum + Math.max(0, y(q, up) - y(q, low)), 0), open = (s) => lid(p, s) / Math.max(3, lid(rest, s));
  const l = D(54), r = D(48), up = mean(61, 62, 63), low = mean(65, 66, 67), mid = (up + low) / 2, width = (l[0] - r[0]) / 2;
  // 작은 모델은 벌린 입, 감은 눈, 올린 눈썹을 실제보다 덜 움직인 것으로 읽어서, 그만큼 키워 준다 (2026-12-30 예시 얼굴로 잼)
  const gap = Math.max(0, up - low - 1) * 1.9, smile = (out, rise) => { const v = out * 0.45 + rise * 0.55; return cl(Math.sign(v) * Math.max(0, Math.abs(v) - 0.6) / 3.6, -0.6, 1); };
  const left = smile(l[0], l[1]), right = smile(-r[0], r[1]);
  const eye = (s, lower) => ({ open: cl((open(s) - 0.48) / 0.47, 0, 1.35), squint: ss(0.4, 2.2, mean(...lower)) });
  const brow = (inner, centre, outer) => ({ y: D(centre)[1] * 1.5, tilt: D(inner)[1] - D(outer)[1] }), flip = (c) => [-c[0], c[1], c[2]];
  return {                                    // 거울: 내 왼쪽이 화면 왼쪽(캐릭터의 R)으로 간다
    gap, width, shift: -cl((l[0] + r[0]) / 2, -5, 5), pucker: cl((-width - 1.8) / 4, 0, 1), sr: Math.max(0, left), sl: Math.max(0, right),
    cornerR: cl((l[1] - mid) * 0.45 + left * 5, -6, 7), cornerL: cl((r[1] - mid) * 0.45 + right * 5, -6, 7),
    R: eye('L', [46, 47]), L: eye('R', [40, 41]), bR: brow(22, 24, 26), bL: brow(21, 19, 17), cR: flip(D(69)), cL: flip(D(68)), gx: 0, gy: 0,
  };
}
