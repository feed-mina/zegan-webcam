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
    /** 믿을 만한 점만, 면 위로 모아서 PLY 파일로 만든다. times 번 넘게 본 칸만 쓴다 */
    ply(times = 2) {
      const off = this.flip ? 3 : 0, order = []; for (const [k, i] of at) if (seen[i] >= times) order.push([k, i]); order.sort((a, b) => a[0] - b[0]);
      let now = { keys: Float64Array.from(order, (o) => o[0]), load: Float64Array.from(order, (o) => sum[o[1] * 4 + 3]), spot: new Float64Array(order.length * 3), color: new Float64Array(order.length * 3) };
      order.forEach(([, i], c) => { for (let j = 0; j < 3; j++) { now.spot[c * 3 + j] = sum[i * 4 + j] / now.load[c]; now.color[c * 3 + j] = ink[i * 6 + off + j] / now.load[c]; } });
      for (let t = 0; t < PASSES; t++) now = gather(now, voxel); const { spot, color } = now, points = now.load.length;
      const head = new TextEncoder().encode(`ply\nformat binary_little_endian 1.0\nelement vertex ${points}\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nend_header\n`);
      const out = new Uint8Array(head.length + points * 15), v = new DataView(out.buffer); out.set(head); let o = head.length;
      for (let i = 0; i < points; i++) { for (let j = 0; j < 3; j++) { v.setFloat32(o, spot[i * 3 + j], true); o += 4; } for (let j = 0; j < 3; j++) out[o++] = Math.round(color[i * 3 + j]); }
      return { file: out, points };
    },
  };
}

const PASSES = 2, REACH = 2, RARE = 0.2, FLAT = 0.35;      // 모으는 횟수 / 몇 칸 옆까지 볼지 / 둘레에서 가장 많이 잡힌 칸의 이 비율보다 적으면 버린다 / 이보다 납작하게 모여 있으면 면이다

/**
 * 오래 찍으면 잘못 잰 점도 쌓여 벽이 두꺼워진다. 그래서 마지막에 두 가지를 한다.
 * 1. 둘레에 비해 드물게 잡힌 칸을 버린다.  2. 남은 칸을, 둘레 칸에 잡힌 점의 수만큼 무게를 줘서 구한 면 위로 옮긴다. 많이 볼수록 면이 정확해진다.
 */
function gather({ keys, load: w, spot: x, color: ink }, voxel) {
  const n = keys.length;
  // 칸 번호 순서로 줄 세워 두면, 둘레의 25줄을 손가락 25개로 짚으며 한 번에 훑을 수 있다
  const rows = []; for (let a = -REACH; a <= REACH; a++) for (let b = -REACH; b <= REACH; b++) rows.push((a * SIDE + b) * SIDE);
  const around = new Int32Array((2 * REACH + 1) ** 3), finger = new Int32Array(rows.length); let found = 0;
  const look = (c) => { found = 0; if (!c) finger.fill(0); for (let r = 0; r < rows.length; r++) { const from = keys[c] + rows[r] - REACH, to = from + 2 * REACH; let f = finger[r]; while (f < n && keys[f] < from) f++; finger[r] = f; for (; f < n && keys[f] <= to; f++) if (f !== c) around[found++] = f; } };
  const good = new Uint8Array(n); for (let c = 0; c < n; c++) { let top = w[c]; look(c); for (let s = 0; s < found; s++) if (w[around[s]] > top) top = w[around[s]]; good[c] = w[c] >= top * RARE ? 1 : 0; }
  const merged = new Map(), spot = [], color = [], load = [], names = [], p = [0, 0, 0];
  for (let c = 0; c < n; c++) {
    look(c); if (!good[c]) continue; let W = w[c], near = 1, mx = 0, my = 0, mz = 0, xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0; const X = x[c * 3], Y = x[c * 3 + 1], Z = x[c * 3 + 2];
    for (let s = 0; s < found; s++) { const o = around[s]; if (!good[o]) continue; const t = w[o], a = x[o * 3] - X, b = x[o * 3 + 1] - Y, d = x[o * 3 + 2] - Z; near++; W += t; mx += t * a; my += t * b; mz += t * d; xx += t * a * a; yy += t * b * b; zz += t * d * d; xy += t * a * b; xz += t * a * d; yz += t * b * d; }
    p[0] = X; p[1] = Y; p[2] = Z;
    if (near >= 8) {
      mx /= W; my /= W; mz /= W; const f = facing(xx / W - mx * mx, yy / W - my * my, zz / W - mz * mz, xy / W - mx * my, xz / W - mx * mz, yz / W - my * mz);
      if (f && f.flat < FLAT) { const go = mx * f.x + my * f.y + mz * f.z; p[0] += go * f.x; p[1] += go * f.y; p[2] += go * f.z; }
    }
    const k = (Math.floor(p[0] / voxel) + HALF) * SIDE * SIDE + (Math.floor(p[1] / voxel) + HALF) * SIDE + Math.floor(p[2] / voxel) + HALF; let m = merged.get(k); if (m === undefined) { m = load.length; merged.set(k, m); load.push(0); names.push(k); spot.push(0, 0, 0); color.push(0, 0, 0); }
    const t = w[c]; load[m] += t; for (let j = 0; j < 3; j++) { spot[m * 3 + j] += p[j] * t; color[m * 3 + j] += ink[c * 3 + j] * t; }
  }
  // 다음에 또 모을 수 있게 칸 번호 순서로 돌려준다
  const line = Int32Array.from(names, (_, m) => m).sort((a, b) => names[a] - names[b]), out = { keys: new Float64Array(line.length), load: new Float64Array(line.length), spot: new Float64Array(line.length * 3), color: new Float64Array(line.length * 3) };
  line.forEach((m, c) => { out.keys[c] = names[m]; out.load[c] = load[m]; for (let j = 0; j < 3; j++) { out.spot[c * 3 + j] = spot[m * 3 + j] / load[m]; out.color[c * 3 + j] = color[m * 3 + j] / load[m]; } }); return out;
}

/** 퍼진 모양(대칭 3x3)에서 가장 얇은 쪽과 납작한 정도(가장 얇은 폭² ÷ 가운데 폭²)를 구한다 */
export function facing(a, b, c, d, e, f) {
  const q = (a + b + c) / 3, r = Math.sqrt(((a - q) ** 2 + (b - q) ** 2 + (c - q) ** 2 + 2 * (d * d + e * e + f * f)) / 6); if (!(r > 1e-12)) return null;
  const A = (a - q) / r, B = (b - q) / r, C = (c - q) / r, D = d / r, E = e / r, F = f / r, half = (A * (B * C - F * F) - D * (D * C - F * E) + E * (D * F - B * E)) / 2, t = Math.acos(Math.max(-1, Math.min(1, half))) / 3;
  const big = q + 2 * r * Math.cos(t), low = q + 2 * r * Math.cos(t + 2 * Math.PI / 3), mid = 3 * q - big - low, R = [[a - low, d, e], [d, b - low, f], [e, f, c - low]]; let best = null, len = 0;
  for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) { const u = R[i], v = R[j], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n); if (l > len) { len = l; best = n; } }
  return best && mid > 0 ? { x: best[0] / len, y: best[1] / len, z: best[2] / len, flat: Math.max(0, low) / mid } : null;
}
