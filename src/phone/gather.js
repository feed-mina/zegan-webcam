/*
 * 핸드폰 AR 이 알려 준 거리와 위치로 방의 점을 모은다. 화면도 카메라도 몰라서 시험하기 쉽다.
 * 좌표는 WebXR 그대로다: 단위 m, 위가 +y, 바닥이 y=0 근처.
 */
export const NEAR = 0.3, FAR = 4.5;      // 이보다 가깝거나 먼 거리는 많이 틀려서 버린다 (m)
const EDGE = 0.06;                        // 옆 칸과 거리가 이 비율 넘게 다르면 물건의 가장자리다. 가장자리는 허공에 점을 남긴다
const HALF = 1024, SIDE = HALF * 2;

/** 화면 자리(u, v: 왼쪽 위가 0)와 거리로 세상 자리를 구한다. P 는 projectionMatrix, M 은 view.transform.matrix (둘 다 세로로 적힌 16개) */
export function place(P, M, u, v, d, out = [0, 0, 0]) {
  const x = (2 * u - 1 + P[8]) * d / P[0], y = (1 - 2 * v + P[9]) * d / P[5], z = -d;
  for (let i = 0; i < 3; i++) out[i] = M[i] * x + M[4 + i] * y + M[8 + i] * z + M[12 + i];
  return out;
}

/** 거리 그림에서 쓸 만한 칸만 남긴다. 나머지는 0 */
export function trust(depth, w, h, out = new Float32Array(w * h)) {
  for (let r = 0, i = 0; r < h; r++) for (let c = 0; c < w; c++, i++) {
    const d = depth[i], far = (j) => !(Math.abs(depth[j] - d) < d * EDGE);
    out[i] = d >= NEAR && d <= FAR && c && r && c < w - 1 && r < h - 1 && !far(i - 1) && !far(i + 1) && !far(i - w) && !far(i + w) ? d : 0;
  }
  return out;
}

/** 지난번에 찍은 자리에서 얼마나 움직였는지: { far: m, turn: 도 } */
export function moved(a, b) {
  const far = Math.hypot(a[12] - b[12], a[13] - b[13], a[14] - b[14]); let t = 0; for (const c of [0, 4, 8]) for (let i = 0; i < 3; i++) t += a[c + i] * b[c + i];
  return { far, turn: Math.acos(Math.max(-1, Math.min(1, (t - 1) / 2))) * 180 / Math.PI };
}

/**
 * 같은 자리의 점을 한 칸(voxel)에 모아 평균낸다. 여러 번 본 칸일수록 믿을 만하다.
 * 카메라 그림의 위아래가 기기마다 다를 수 있어 두 가지 색(바로, 뒤집어)을 함께 모으고, 같은 곳을 다시 봤을 때 색이 덜 흔들린 쪽을 쓴다.
 */
export function createCloud({ voxel = 0.015, most = 1_200_000 } = {}) {
  const at = new Map(), sum = [], ink = [], seen = [], last = []; let frame = 0, count = 0; const shake = [0, 0];
  const key = (x, y, z) => { const a = Math.floor(x / voxel) + HALF, b = Math.floor(y / voxel) + HALF, c = Math.floor(z / voxel) + HALF; return a < 0 || b < 0 || c < 0 || a >= SIDE || b >= SIDE || c >= SIDE ? -1 : (a * SIDE + b) * SIDE + c; };
  return {
    voxel, get count() { return count; }, get full() { return count >= most; }, get flip() { return shake[1] < shake[0]; }, get frames() { return frame; },
    next() { frame++; },
    /** 점 하나를 넣는다. 처음 보는 칸이면 그 번호를, 아니면 -1 을 돌려준다 */
    add(p, a, b) {
      const k = key(p[0], p[1], p[2]); if (k < 0) return -1; let i = at.get(k), fresh = false;
      if (i === undefined) { if (count >= most) return -1; i = count++; fresh = true; at.set(k, i); for (let j = 0; j < 4; j++) sum[i * 4 + j] = 0; for (let j = 0; j < 6; j++) ink[i * 6 + j] = 0; seen[i] = 0; last[i] = 0; }
      const n = sum[i * 4 + 3];
      if (n && last[i] !== frame) for (let j = 0; j < 3; j++) { shake[0] += Math.abs(ink[i * 6 + j] / n - a[j]); shake[1] += Math.abs(ink[i * 6 + 3 + j] / n - b[j]); }
      for (let j = 0; j < 3; j++) { sum[i * 4 + j] += p[j]; ink[i * 6 + j] += a[j]; ink[i * 6 + 3 + j] += b[j]; } sum[i * 4 + 3]++;
      if (last[i] !== frame) { last[i] = frame; seen[i]++; } return fresh ? i : -1;
    },
    /** 믿을 만한 점만 PLY 파일로 만든다. times 번 넘게 본 칸만 남긴다 */
    ply(times = 2) {
      const keep = []; for (let i = 0; i < count; i++) if (seen[i] >= times) keep.push(i); const off = this.flip ? 3 : 0;
      const head = new TextEncoder().encode(`ply\nformat binary_little_endian 1.0\nelement vertex ${keep.length}\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nend_header\n`);
      const out = new Uint8Array(head.length + keep.length * 15), v = new DataView(out.buffer); out.set(head); let o = head.length;
      for (const i of keep) { const n = sum[i * 4 + 3]; for (let j = 0; j < 3; j++) { v.setFloat32(o, sum[i * 4 + j] / n, true); o += 4; } for (let j = 0; j < 3; j++) out[o++] = Math.round(ink[i * 6 + off + j] / n); }
      return { file: out, points: keep.length };
    },
  };
}
