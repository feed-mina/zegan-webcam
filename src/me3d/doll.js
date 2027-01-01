/*
 * 실사 느낌의 인형처럼 다듬기. 내 얼굴의 생김새는 남기고 살결, 눈, 볼, 입술만 손본다. 세기는 0(사진 그대로)~1.
 * 살결: 눈매, 눈썹, 입술의 선은 남기고 잔주름과 얼룩만 편다. 모양: 눈을 조금 크게, 턱 옆을 조금 갸름하게.
 */
import { blur, fill } from './even.js';
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146], LIDS = [[33, 246, 161, 160, 159, 158, 157, 173, 133], [263, 466, 388, 387, 386, 385, 384, 398, 362]];
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

/** 수염이 나는 자리(0~1): 코 밑부터 턱까지, 얼굴 안쪽. 입술은 뺀다. 얼굴이 기울어도 이마에서 턱으로 가는 쪽을 아래로 본다 */
export function beardZone(w, h, wide, l) {
  const spot = (i) => [l[i].x * w, l[i].y * h], top = spot(10), chin = spot(152), nose = spot(2), len = Math.hypot(chin[0] - top[0], chin[1] - top[1]) || 1, dx = (chin[0] - top[0]) / len, dy = (chin[1] - top[1]) / len;
  const inside = blur(fill([OVAL.map(spot)], w, h), w, h, Math.max(2, wide * 0.04)), mouth = blur(fill([LIPS.map(spot)], w, h), w, h, Math.max(1, wide * 0.012)), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, below = ((x - nose[0]) * dx + (y - nose[1]) * dy) / wide; if (below > 0.02 && inside[i] > 0.5) out[i] = ss(0.02, 0.09, below) * ss(0.5, 0.95, inside[i]) * (1 - Math.min(1, mouth[i] * 1.5)); }
  return out;
}

/** 선은 두고 잔무늬만 펴는 흐림(guided filter). data: RGBA, wide: 사진 속 얼굴 폭(px), tone: 잰 색들. 입술, 속눈썹, 수염 자리는 얼굴 점(l)으로 찾는다. 새 그림을 돌려주고, 투명도 칸에는 입술이면 0 을 적는다 */
export function polish(data, w, h, wide, { skin: tone, lips: red }, l = null) {
  const n = w * h, out = new Uint8ClampedArray(data), L = new Float32Array(n), r = Math.max(2, wide * 0.022), near = (v) => blur(v, w, h, r); for (let i = 0; i < n; i++) L[i] = (0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2]) / 255;
  const mean = near(L), sq = near(L.map((v) => v * v)), a = new Float32Array(n), EPS = 0.006; for (let i = 0; i < n; i++) { const v = Math.max(0, sq[i] - mean[i] ** 2); a[i] = v / (v + EPS); } const A = near(a);
  const usual = (0.3 * tone[0] + 0.59 * tone[1] + 0.11 * tone[2]) / 255, beard = l ? beardZone(w, h, wide, l) : null;      // 수염 자국은 잔무늬가 짙어서 선으로 남는다. 수염 자리에서는 선으로 보지 않고 편다
  for (let c = 0; c < 3; c++) { const v = new Float32Array(n); for (let i = 0; i < n; i++) v[i] = data[i * 4 + c]; const soft = near(near(v)); for (let i = 0; i < n; i++) { const k = ss(0.1, 0.75, A[i]) * (beard ? 1 - 0.92 * beard[i] : 1), flat = soft[i] + (tone[c] - soft[i]) * 0.55 * ss(0.5, 0.8, mean[i] / usual) * (1 - k); out[i * 4 + c] = flat + (v[i] - flat) * k; } }
  if (!l) return out; const spot = (i) => [l[i].x * w, l[i].y * h], lum = (d, i) => 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2];
  // 입술: 옆으로만 길게 펴서 세로로 난 금과 얼룩을 지운다. 입을 다문 가로줄은 남는다. 색은 잰 입술색에 분홍을 조금 더한다
  const lip = fill([LIPS.map(spot)], w, h), soft = blur(lip, w, h, Math.max(1, wide * 0.006)), reach = Math.round(wide * 0.07), want = red.map((v, c) => v * 0.75 + [214, 118, 122][c] * 0.25), usualLip = Math.max(20, 0.3 * want[0] + 0.59 * want[1] + 0.11 * want[2]);
  for (let y = 0; y < h; y++) { let any = false; const sum = new Float64Array(w + 1), all = new Float64Array(w + 1); for (let x = 0; x < w; x++) { const i = y * w + x, on = lip[i]; if (on) any = true; sum[x + 1] = sum[x] + (on ? lum(data, i) : 0); all[x + 1] = all[x] + on; } for (let x = 0; x < w; x++) { const i = y * w + x; if (soft[i] < 0.02) continue; out[i * 4 + 3] = 255 * (1 - soft[i]); if (!any) continue; const a = Math.max(0, x - reach), b = Math.min(w, x + reach + 1), n1 = all[b] - all[a]; if (!n1) continue; const k = cl((sum[b] - sum[a]) / n1 / usualLip, 0.25, 1.25), bright = k < 0.6 ? k : 0.6 + (k - 0.6) * 0.75 + 0.1 * ss(0.6, 0.8, k); for (let c = 0; c < 3; c++) out[i * 4 + c] += (want[c] * bright - out[i * 4 + c]) * 0.8 * soft[i]; } }
  // 속눈썹: 윗눈꺼풀을 따라 바깥쪽으로 갈수록 짙은 선
  for (const lid of LIDS) { const line = lid.map(spot), fat = wide * 0.0085, xs = line.map((p) => p[0]), ys = line.map((p) => p[1]); for (let y = Math.max(0, Math.floor(Math.min(...ys) - fat * 3)); y < Math.min(h, Math.max(...ys) + fat * 3); y++) for (let x = Math.max(0, Math.floor(Math.min(...xs) - fat * 3)); x < Math.min(w, Math.max(...xs) + fat * 3); x++) { let best = 1e9, along = 0; for (let k = 0; k + 1 < line.length; k++) { const [a, b] = [line[k], line[k + 1]], dx = b[0] - a[0], dy = b[1] - a[1], t = cl(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); if (d < best) { best = d; along = (k + t) / (line.length - 1); } } const thick = fat * (1.5 - 0.9 * along), k = 0.72 * (1 - ss(thick * 0.5, thick * 1.5, best)) * (1 - 0.5 * along); if (k > 0) for (let c = 0; c < 3; c++) out[(y * w + x) * 4 + c] *= 1 - k; } }
  return out;
}

/** 머리 모델의 점마다: 볼의 붉은 기(rouge)와 세기 1일 때 옮길 거리(shift, 세 칸) */
export function makeup(model, part) {
  const n = model.numVertices, t = model.template, rouge = new Float32Array(n), shift = new Float32Array(n * 3), comp = Array.from(model.componentId, (c) => model.meta.componentNames[c]), eyes = [2, 3].map((j) => Array.from(model.templateJoints.subarray ? model.templateJoints.subarray(j * 3, j * 3 + 3) : model.templateJoints.slice(j * 3, j * 3 + 3)));
  for (let v = 0; v < n; v++) {
    const x = t[v * 3], y = t[v * 3 + 1], z = t[v * 3 + 2], own = { left_eye: 0, right_eye: 1 }[comp[v]];
    for (const [i, c] of eyes.entries()) { const far = Math.hypot(x - c[0], (y - c[1]) * 1.15), k = own === undefined ? (part[v] === 'skin' ? ss(0.036, 0.018, far) * ss(0.055, 0.085, z) : 0) : own === i ? 1 : 0; if (k) { shift[v * 3] += (x - c[0]) * 0.13 * k; shift[v * 3 + 1] += (y - c[1]) * 0.17 * k; shift[v * 3 + 2] += (own === undefined ? 0.0012 : (z - c[2]) * 0.10) * k; } }
    if (own !== undefined) continue; const low = ss(0.262, 0.215, y) * ss(0.160, 0.182, y); shift[v * 3] -= x * 0.065 * low * ss(0.025, 0.055, Math.abs(x));
    if (part[v] !== 'skin') continue; for (const s of [-1, 1]) rouge[v] += Math.exp(-(((x - s * 0.049) / 0.021) ** 2 + ((y - 0.258) / 0.016) ** 2)) * ss(0.05, 0.08, z); rouge[v] += 0.35 * Math.exp(-((x / 0.012) ** 2 + ((y - 0.262) / 0.01) ** 2)) * ss(0.11, 0.14, z);
  }
  return { rouge, shift };
}
