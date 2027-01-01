/*
 * 인형 느낌에 쓰는 그림 두 장을 사진에서 만든다.
 * soft: 잔주름, 점, 수염 자국을 지우고 살빛만 남긴 흐린 사본. 눈, 눈썹, 입, 콧구멍은 둘레의 살빛으로 메운 뒤에 흐려서 얼룩이 번지지 않는다.
 * marks: 어디를 어떻게 다룰지 적은 표시. 빨강은 살보다 어두운 무늬를 남길 곳(눈썹, 속눈썹 선, 콧구멍), 초록은 볼 홍조, 파랑은 사진 그대로 남기고 윤기를 줄 입술.
 * 그림은 가로 256칸쯤으로 줄여서 만든다. 흐린 그림이라 작아도 되고, 느린 컴퓨터에서도 금방 끝난다.
 */
import { blur, fill } from './even.js';
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const EYES = [[33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7], [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249]], BROWS = [[70, 63, 105, 66, 107, 55, 65, 52, 53, 46], [300, 293, 334, 296, 336, 285, 295, 282, 283, 276]];
const LIPS = [[61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146]], NOSE = [[98, 240, 75, 2, 305, 460, 327, 326, 97]], CHEEKS = [[50, 205], [280, 425]];
export const WIDE = 256, NEEDED = 468;

/**
 * data: 그늘을 걷어낸 RGBA 사진, l: 얼굴 점(0~1), tone: 고른 살빛 [r, g, b].
 * { width, height, soft, marks } 를 돌려준다. 둘 다 RGBA 이고 줄인 크기다. 얼굴 점이 모자라면 null
 */
export function dollSheets(data, w, h, l, tone) {
  if (!l || l.length < NEEDED) return null;
  const k = Math.max(1, Math.ceil(w / WIDE)), W = Math.floor(w / k), H = Math.floor(h / k), N = W * H; if (W < 8 || H < 8) return null;
  // 1. 칸마다 평균을 내어 줄인다
  const small = [0, 1, 2].map(() => new Float32Array(N));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = [0, 0, 0]; for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) { const i = ((y * k + b) * w + x * k + a) * 4; s[0] += data[i]; s[1] += data[i + 1]; s[2] += data[i + 2]; } for (let c = 0; c < 3; c++) small[c][y * W + x] = s[c] / (k * k); }
  const spot = (i) => [l[i].x * W, l[i].y * H], wide = Math.abs(l[454].x - l[234].x) * W, poly = (list) => list.map((p) => p.map(spot)), near = (m, r) => blur(m, W, H, Math.max(1, r));
  const eyes = fill(poly(EYES), W, H), brows = fill(poly(BROWS), W, H), lips = fill(poly(LIPS), W, H), nose = fill(poly(NOSE), W, H), oval = fill(poly([OVAL]), W, H);
  // 2. 살인 곳만 모아 흐린다. 눈, 눈썹, 입, 콧구멍과 얼굴 밖은 빼고, 그 자리는 둘레의 살빛이 채운다
  const parts = near(Float32Array.from(eyes, (v, i) => Math.max(v, brows[i], lips[i], nose[i])), wide * 0.022), inside = near(oval, wide * 0.02), skin = new Float32Array(N); for (let i = 0; i < N; i++) skin[i] = ss(0.6, 0.95, inside[i]) * (1 - ss(0.02, 0.2, parts[i]));
  const r = wide * 0.045, weight = near(skin, r), soft = new Uint8ClampedArray(N * 4);
  for (let c = 0; c < 3; c++) { const v = new Float32Array(N); for (let i = 0; i < N; i++) v[i] = small[c][i] * skin[i]; const sum = near(v, r); for (let i = 0; i < N; i++) { const have = ss(0.01, 0.12, weight[i]); soft[i * 4 + c] = have * (weight[i] > 1e-4 ? sum[i] / weight[i] : tone[c]) + (1 - have) * tone[c]; } }
  for (let i = 0; i < N; i++) soft[i * 4 + 3] = 255;
  // 3. 표시: 어두운 무늬를 남길 곳, 볼, 입술
  const keepEyes = near(Float32Array.from(eyes, (v, i) => Math.max(v, brows[i])), wide * 0.014), keepLips = near(lips, wide * 0.008), keepNose = near(nose, wide * 0.01), marks = new Uint8ClampedArray(N * 4);
  const cheeks = CHEEKS.map(([a, b]) => { const p = spot(a), q = spot(b); return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; }), reach = wide * 0.13;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, blush = Math.max(...cheeks.map(([cx, cy]) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * reach * reach))));
    marks[i * 4] = 255 * Math.max(ss(0.03, 0.45, keepEyes[i]), 0.85 * ss(0.05, 0.6, keepNose[i])); marks[i * 4 + 1] = 255 * blush * inside[i]; marks[i * 4 + 2] = 255 * ss(0.08, 0.6, keepLips[i]); marks[i * 4 + 3] = 255;
  }
  return { width: W, height: H, soft, marks };
}
