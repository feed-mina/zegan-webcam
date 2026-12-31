/*
 * 사진에서 빛과 그늘을 걷어내고 살결만 남긴다. 그늘진 사진을 3D 얼굴에 그대로 입히면 멍이나 껍데기처럼 보이기 때문이다.
 * 넓게 번진 밝기(빛)는 고른 살색으로 나누어 없애고, 눈썹, 주름, 점 같은 작은 무늬는 남긴다. 얼굴 밖과 머리카락은 살색으로 메운다.
 */
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, light = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const PARTS = { eyes: [[33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7], [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249]], brows: [[70, 63, 105, 66, 107, 55, 65, 52, 53, 46], [300, 293, 334, 296, 336, 285, 295, 282, 283, 276]], lips: [[61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146]], nose: [[98, 240, 75, 2, 305, 460, 327, 326, 97]] };

/** 여러 칸을 상자로 세 번 흐린다. 종 모양 흐림과 거의 같고 빠르다 */
export function blur(a, w, h, r) {
  let from = a, to = new Float32Array(a.length); r = Math.max(1, Math.round(r));
  for (let turn = 0; turn < 6; turn++) { const along = turn % 2 === 0, L = along ? w : h, M = along ? h : w, s = along ? 1 : w, t = along ? w : 1; for (let m = 0; m < M; m++) { let sum = 0; const o = m * t; for (let i = -r; i <= r; i++) sum += from[o + cl(i, 0, L - 1) * s]; for (let i = 0; i < L; i++) { to[o + i * s] = sum / (2 * r + 1); sum += from[o + Math.min(L - 1, i + r + 1) * s] - from[o + Math.max(0, i - r) * s]; } } const x = from === a ? new Float32Array(a.length) : from; from = to; to = x; }
  return from;
}
/** 여러 각형 안쪽을 1로 칠한다 */
export function fill(polygons, w, h) {
  const out = new Float32Array(w * h); for (const p of polygons) for (let y = 0; y < h; y++) { const cross = []; for (let i = 0; i < p.length; i++) { const [ax, ay] = p[i], [bx, by] = p[(i + 1) % p.length]; if ((ay <= y) !== (by <= y)) cross.push(ax + (y - ay) / (by - ay) * (bx - ax)); } cross.sort((a, b) => a - b); for (let i = 0; i + 1 < cross.length; i += 2) for (let x = Math.max(0, Math.ceil(cross[i])); x <= Math.min(w - 1, cross[i + 1]); x++) out[y * w + x] = 1; }
  return out;
}

/** 가중 최소제곱: 여섯 항의 계수를 푼다 */
function solve(dots, c) {
  const K = 6, m = Array.from({ length: K }, (_, i) => Array.from({ length: K + 1 }, (_, j) => (i === j ? 1e-3 * dots.length * (i > 2 ? 4 : i ? 1 : 0) + 1e-6 : 0))); for (const d of dots) for (let i = 0; i < K; i++) { for (let j = 0; j < K; j++) m[i][j] += d.w * d.t[i] * d.t[j]; m[i][K] += d.w * d.t[i] * d.c[c]; }
  for (let i = 0; i < K; i++) { let p = i; for (let r = i + 1; r < K; r++) if (Math.abs(m[r][i]) > Math.abs(m[p][i])) p = r; [m[i], m[p]] = [m[p], m[i]]; for (let r = 0; r < K; r++) if (r !== i) { const k = m[r][i] / m[i][i]; for (let j = i; j <= K; j++) m[r][j] -= k * m[i][j]; } }
  return m.map((r, i) => r[K] / r[i]);
}

/** data: RGBA 사진(이 자리에서 고친다). 고른 살색을 돌려준다 */
export function even(data, w, h, l) {
  const n = w * h, spot = (i) => [l[i].x * w, l[i].y * h], wide = Math.abs(l[454].x - l[234].x) * w, poly = (list) => list.map((p) => p.map(spot)), oval = fill(poly([OVAL]), w, h);
  const brows = fill(poly(PARTS.brows), w, h), other = fill(poly([...PARTS.eyes, ...PARTS.lips, ...PARTS.nose]), w, h), near = (m, r) => blur(m, w, h, r);
  const browNear = near(brows, wide * 0.012), otherNear = near(other, wide * 0.022), inside = near(oval, wide * 0.03);
  // 1. 빛의 방향: 얼굴을 가로지르는 완만한 밝기 변화를 색마다 이차식으로 맞춘다. 머리카락처럼 유난히 어두운 점은 번갈아 빼면서 맞춘다
  const clear = (i) => oval[i] && browNear[i] < 0.02 && otherNear[i] < 0.02, [cx, cy] = spot(6), term = (x, y) => { const u = (x - cx) / wide, v = (y - cy) / wide; return [1, u, v, u * u, u * v, v * v]; }, dots = [], leap = Math.max(1, Math.round(wide / 90));
  for (let y = 0; y < h; y += leap) for (let x = 0; x < w; x += leap) { const i = y * w + x; if (clear(i)) dots.push({ t: term(x, y), c: [0, 1, 2].map((c) => Math.log(data[i * 4 + c] + 4)), w: 1 }); }
  if (dots.length < 50) return null; let fit = null;
  for (let turn = 0; turn < 9; turn++) { fit = [0, 1, 2].map((c) => solve(dots, c)); for (const d of dots) { const off = d.c[1] - fit[1].reduce((s, k, i) => s + k * d.t[i], 0), reach = Math.max(0.16, 0.6 - turn * 0.06); d.w = off < 0 ? 1 / (1 + (off / reach * 1.6) ** 4) : 1 / (1 + (off / reach) ** 4 * 0.3); } }
  const lit = [0, 1, 2].map(() => new Float32Array(n)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (inside[i] <= 0) continue; const t = term(x, y); for (let c = 0; c < 3; c++) lit[c][i] = Math.exp(cl(fit[c].reduce((s, k, j) => s + k * t[j], 0), 2.6, 5.7)) - 4; }
  // 고른 살색은 잘 비친 쪽의 밝기로 정한다
  const tone = [0, 1, 2].map((c) => { const v = dots.filter((d) => d.w > 0.5).map((d) => fit[c].reduce((s, k, i) => s + k * d.t[i], 0)).sort((p, q) => p - q); return cl(Math.exp(v[Math.floor(v.length * 0.5)] ?? 5.2) - 4, 30, 245); });
  for (let i = 0; i < n; i++) if (inside[i] > 0) for (let c = 0; c < 3; c++) data[i * 4 + c] = data[i * 4 + c] * cl(tone[c] / Math.max(6, lit[c][i]), 0.4, 3.2);
  // 2. 살인 곳: 얼굴 안쪽이고, 눈, 눈썹, 입이 아니고, 둘레보다 유난히 어둡지 않은 곳
  const usual = light(...tone), skin = new Float32Array(n); for (let i = 0; i < n; i++) skin[i] = oval[i] * ss(0.5, 0.72, light(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) / usual) * (1 - ss(0.02, 0.15, browNear[i] + otherNear[i]));
  // 머리카락 바로 옆의 그늘도 살로 치지 않는다. 얼굴 가운데의 어두운 곳(콧방울, 수염)은 머리카락이 아니다
  const hairy = new Float32Array(n); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; hairy[i] = clear(i) && skin[i] < 0.5 && (Math.abs(x - cx) > wide * 0.3 || y < cy - wide * 0.25) ? 1 : 0; } const hairNear = near(hairy, wide * 0.018); for (let i = 0; i < n; i++) skin[i] *= 1 - ss(0.03, 0.25, hairNear[i]);
  const partNear = near(Float32Array.from(brows, (v, i) => v + other[i]), wide * 0.035), soft = near(skin, wide * 0.02);
  const r = wide * 0.035, under = near(skin, r), far = near(skin, r * 3.2), base = [0, 1, 2].map((c) => { const v = new Float32Array(n); for (let i = 0; i < n; i++) v[i] = data[i * 4 + c] * skin[i]; const a = near(v, r), b = near(v, r * 3.2); for (let i = 0; i < n; i++) { const k = ss(0.05, 0.4, under[i]), wideOne = far[i] > 1e-3 ? b[i] / far[i] : tone[c]; v[i] = k * (under[i] > 1e-3 ? a[i] / under[i] : 0) + (1 - k) * wideOne; } return near(v, r * 0.5); });
  // 수염이 있는 아래쪽 얼굴은 어두운 만큼 남긴다. 억지로 밝히면 수염이 하얗게 센다
  for (let i = 0; i < n; i++) {
    const part = cl(ss(0.01, 0.22, browNear[i]) + ss(0.01, 0.22, otherNear[i]), 0, 1), keep = Math.max(ss(0.35, 1, soft[i]) * ss(0.55, 0.95, inside[i]), part * ss(0.5, 0.8, inside[i])); const low = ss(0.12, 0.3, (Math.floor(i / w) - cy) / wide), near1 = (low > 0 ? 1 : 0.5) * cl((browNear[i] + otherNear[i]) * 4 + partNear[i] * 3, 0, 1), L = light(base[0][i], base[1][i], base[2][i]) / light(...tone);
    for (let c = 0; c < 3; c++) { const own = base[c][i] / tone[c], k0 = 1 + 0.88 * (0.75 * own + 0.25 * L - 1), dim = Math.max(near1, 0.75 * low), k = k0 + (Math.max(k0, 1) - k0) * dim, v = data[i * 4 + c] / cl(k, 0.5, 1.8); data[i * 4 + c] = cl(tone[c] + (v - tone[c]) * keep, 0, 255); } data[i * 4 + 3] = 255;
  }
  // 입술: 입술과 그 둘레는 살처럼 그늘을 걷어내지 않고 남겨 둔다. 그래서 사진의 그늘 경계가 입을 지나가면 입술 반쪽만 어둡고, 가운데에 금이 생긴다.
  // 입술 가운데 선 건너편의 같은 자리가 더 밝으면 그 밝기에 맞춘다. 밝게만 하므로 원래 고른 입술은 그대로다
  { const lip = fill(poly(PARTS.lips), w, h), zone = near(lip, wide * 0.03), rl = wide * 0.035, sum = near(zone, rl), L = new Float32Array(n); for (let i = 0; i < n; i++) L[i] = light(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) * zone[i];
    const mean = near(L, rl), [ax, ay] = spot(0), [bx, by] = spot(17), len = Math.hypot(bx - ax, by - ay) || 1, dx = (bx - ax) / len, dy = (by - ay) / len;
    if (len > wide * 0.02) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (zone[i] < 0.05 || sum[i] < 0.05) continue; const t = (x - ax) * dx + (y - ay) * dy, mx = Math.round(2 * (ax + t * dx) - x), my = Math.round(2 * (ay + t * dy) - y); if (mx < 0 || my < 0 || mx >= w || my >= h) continue; const j = my * w + mx; if (sum[j] < 0.05) continue;
      const g = (mean[j] / sum[j] + 4) / (mean[i] / sum[i] + 4), k = 1 + (Math.min(g, 2.6) - 1) * ss(1.08, 1.3, g) * ss(0.05, 0.5, zone[i]); if (k > 1) for (let c = 0; c < 3; c++) data[i * 4 + c] = cl(data[i * 4 + c] * k, 0, 255); } }
  // 3. 어느 쪽이 더 어두웠는지. 차이가 크면 어두운 쪽은 밝은 쪽 살결을 빌린다. 1이면 사진의 왼쪽이 어둡다
  const side = (at) => { const t = term(cx + at * wide, cy + 0.15 * wide); return fit[1].reduce((s, k, i) => s + k * t[i], 0); }, gap = side(0.3) - side(-0.3); return { tone, dark: Math.sign(gap) * ss(0.12, 0.45, Math.abs(gap)) };
}
