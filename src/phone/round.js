/*
 * 방을 한 바퀴 찍는 동안 어느 쪽이 덜 찍혔는지 센다. 둘레를 12쪽(30도씩)으로 나누고, 카메라가 그쪽을 볼 때 쓸 만한 거리가 잡힌 만큼 채운다.
 * 창문, 거울, 아주 먼 벽처럼 거리가 잡히지 않는 쪽은 몇 번 비춰 보고 나면 더 찍으라고 하지 않는다. 끝나지 않는 화살표가 되기 때문이다.
 * 화면도 카메라도 몰라서 시험하기 쉽다.
 */
export const SIDES = 12, NEED = 2.5, TRIES = 20;      // 한 쪽이 다 차는 양(그림 전체에 거리가 잡힌 장면을 1로 센다) / 이만큼 비춰도 안 차면 그만 재촉한다
const WIDE = 360 / SIDES, KEEP = 50;      // 한 쪽의 너비(도) / 돌던 쪽으로 계속 돌게, 반대쪽은 이만큼 더 먼 것으로 친다

/** 카메라가 보는 방향(도). 앞(-z)이 0 이고 오른쪽으로 돌수록 커진다. 바로 위나 아래를 보면 방향을 알 수 없어 null. M 은 view.transform.matrix */
export function heading(M) { const x = -M[8], z = -M[10]; return Math.hypot(x, z) < 0.3 ? null : (Math.atan2(x, -z) * 180 / Math.PI + 360) % 360; }
/** a 에서 b 로 가려면 얼마나 돌아야 하나 (-180~180, 오른쪽이 +) */
export const turnTo = (a, b) => ((b - a + 540) % 360 + 360) % 360 - 180;

/** ground: 바닥이 충분히 찍힌 만큼 (0~1). 얼마나 찍었는지에 바닥도 한 쪽만큼 들어간다 */
export function createRound() {
  const got = new Float64Array(SIDES), tries = new Uint16Array(SIDES); let side = 0;
  const at = (look) => Math.round(look / WIDE) % SIDES, full = (i) => got[i] >= NEED, skip = (i) => !full(i) && tries[i] >= TRIES;
  return {
    /** 장면 하나를 센다. share: 거리가 쓸 만하게 잡힌 칸의 비율 (0~1) */
    add(look, share) { if (look === null) return; const i = at(look); got[i] += share; tries[i]++; },
    /** 얼마나 찍었나 (0~1). 거리가 안 잡혀 건너뛴 쪽은 빼고 센다. 모두 건너뛰었으면 0 */
    done(ground = 1) { let sum = 0, n = 0; for (let i = 0; i < SIDES; i++) if (!skip(i)) { sum += Math.min(1, got[i] / NEED); n++; } return n ? (sum + Math.max(0, Math.min(1, ground))) / (n + 1) : 0; },
    /** 덜 찍힌 쪽으로 가려면: -1 왼쪽, 1 오른쪽, 0 지금 보는 쪽이거나 방향을 모름, null 남은 쪽이 없음 */
    way(look) {
      if (look === null) return 0; const now = at(look); if (!full(now) && !skip(now)) return 0; let best = null, cost = Infinity;
      for (let i = 0; i < SIDES; i++) { if (full(i) || skip(i)) continue; const t = turnTo(look, i * WIDE), c = Math.abs(t) + (side && Math.sign(t) !== side ? KEEP : 0); if (c < cost) { cost = c; best = t; } }
      return best === null ? null : (side = Math.sign(best));
    },
  };
}

const TROUBLE = { lost: '자리를 찾는 중이에요. 물건이 많은 쪽을 비춰 주세요', wait: '거리를 재는 중이에요. 옆으로 조금 움직여 주세요', fast: '너무 빨라요. 천천히 돌려 주세요', flat: '거리가 잘 안 잡혀요. 1~3m 떨어져서 비춰 주세요', full: '충분히 모았어요. 둥근 단추를 눌러 주세요' };
/** 찍는 화면에 보여 줄 것: { tip: 글 ('' 이면 숨긴다), way: 화살표 (-1, 1, 0), percent }. 문제가 있을 때는 그 글만 보이고 화살표는 쉰다. 다만 창문처럼 거리가 안 잡히는 쪽을 다 비춰 봤으면 다음 쪽을 알려 준다 */
export function guide({ state, done = 0, way = null }) {
  const percent = done >= 1 ? 100 : Math.min(99, Math.floor(done * 100)), at = (tip, arrow = 0) => ({ tip, way: arrow, percent }); if (TROUBLE[state] && !(state === 'flat' && way)) return at(TROUBLE[state]);
  if (percent === 100) return at('한 바퀴 다 찍었어요. 둥근 단추를 눌러 주세요. 한 바퀴 더 돌면 더 정확해져요'); if (way) return at(way < 0 ? '왼쪽이 덜 찍혔어요' : '오른쪽이 덜 찍혔어요', way);
  if (state === 'floor' || way === null) return at('바닥이 덜 찍혔어요. 바닥을 천천히 비춰 주세요'); return at(percent < 5 ? '옆으로 걸으며 천천히 한 바퀴 돌아요' : '');
}
