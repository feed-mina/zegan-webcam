/*
 * 방에서 설 자리: 웹캠 그림에서 1번과 2번이 있는 자리를, 방에서 옆으로(x) 앞뒤로(z) 몇 미터인지로 바꾼다. 가운데(0)는 혼자일 때 서는 자리다.
 * 거울처럼 같은 쪽에 선다: 미리보기에서 왼쪽에 있는 사람이 방에서도 왼쪽이다. 서로 겹치지 않게 떼어 놓고, 뒤로 물러난 사람은 조금 뒤에 세운다.
 * 자리를 바꾸면 1번이 앞으로, 2번이 뒤로 비켜 지나간다. 웹캠 없이도 시험할 수 있는 순수 계산이다.
 */
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (k) => k * k * (3 - 2 * k), FACE = 0.145;      // 얼굴 너비(미터)
/** 둘 사이의 거리. 이보다 가까우면 팔이 닿고, 이보다 멀면 카메라 밖으로 나간다 (미터) */
export const SPACE = [0.72, 1];
const DEEP = [-0.45, 0.3], CROSS = 0.9, COME = 0.45, PASS = 0.36;      // 2번이 뒤와 앞으로 갈 수 있는 만큼(미터), 자리 바꾸기와 나타나기에 걸리는 시간(초), 지나칠 때 앞뒤로 비키는 만큼

export function createPlaces() {
  let side = 0, here = false, want = { wide: SPACE[0], deep: 0 }; const now = { turn: 0, come: 0, wide: SPACE[0], deep: 0 };      // side: 2번이 화면 오른쪽이면 1, 왼쪽이면 -1
  return {
    /** 사람들이 어디 있는지 읽을 때마다. W: 웹캠 그림의 너비(px) */
    see(people, W) {
      const a = people.find((p) => p.id === 1), b = people.find((p) => p.id === 2); here = !!b; if (!b) return;
      // 그림은 거울이 아니라서, 그림의 왼쪽이 방의 오른쪽이다
      if (!a) { if (!side) side = b.x < W / 2 ? 1 : -1; return; }
      const size = (a.size + b.size) / 2, off = (a.x - b.x) / size; if (!side || Math.sign(off) !== side && Math.abs(off) > 0.6) side = off > 0 ? 1 : -1;
      // 얼굴이 작을수록 멀리 있는 것이다. 사람마다 얼굴 크기가 달라서, 많이 다를 때만 물러난 것으로 본다
      const far = a.size / b.size; want = { wide: cl(Math.abs(off) * FACE * 1.3, ...SPACE), deep: cl(far > 1.25 ? (1.25 - far) * 0.6 : far < 0.8 ? (1 / far - 1.25) * 0.6 : 0, ...DEEP) };
    },
    /** 지난 시간만큼 옮긴 자리. come: 2번이 얼마나 나타났나 (0~1). quick 이면 바로 옮긴다 */
    step(dt, quick = false) {
      if (now.come < 0.02) { now.turn = side; now.wide = want.wide; now.deep = want.deep; }      // 2번이 안 보이는 동안에는 미리 그 자리에 가 있는다
      const go = (k, to, time) => { now[k] = quick ? to : now[k] + cl(to - now[k], -dt / time, dt / time); }; go('come', here ? 1 : 0, COME); go('turn', side, CROSS / 2);
      const soft = quick ? 1 : 1 - Math.exp(-dt / 0.6); for (const k of ['wide', 'deep']) now[k] += (want[k] - now[k]) * soft;
      const come = ease(now.come), turn = Math.sin(now.turn * Math.PI / 2), half = turn * now.wide / 2 * come, pass = (1 - turn * turn) * PASS * come;
      return { come, one: { x: -half, z: pass }, two: { x: half, z: now.deep - pass } };
    },
  };
}
