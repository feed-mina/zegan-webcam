/* 웹캠 사진에서 턱 아래에 보이는 윗옷을 한 조각 잘라, 옷에 되풀이해 입힐 무늬로 만든다.
   카메라는 앞만 보므로 등과 옆은 같은 조각을 거울처럼 이어 붙여 채운다. 얼굴 너비를 14cm로 보고 무늬의 실제 크기를 맞춘다. */
const FACE = 0.14, light = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;
/** 상자 흐림 (가로, 세로 한 번씩) */
function soften(a, w, h, r) {
  const pass = (src, n, m, step, jump) => { const out = new Float32Array(src.length); for (let j = 0; j < m; j++) { const o = j * jump; let sum = 0; for (let i = -r; i <= r; i++) sum += src[o + Math.min(n - 1, Math.max(0, i)) * step]; for (let i = 0; i < n; i++) { out[o + i * step] = sum / (2 * r + 1); sum += src[o + Math.min(n - 1, i + r + 1) * step] - src[o + Math.max(0, i - r) * step]; } } return out; };
  return pass(pass(a, w, h, 1, w), h, w, w, 1);
}
/**
 * data: RGBA 사진, l: 얼굴 점, skin: 살색. 옷이 충분히 안 보이면 null.
 * { data, width, height, metres: [가로, 세로], color: 옷의 가운데 색, plain: 무늬가 없는 옷인지 }
 */
export function printOf(data, w, h, l, skin) {
  const chin = l[152], wide = Math.abs(l[454].x - l[234].x) * w; if (!(wide > 8)) return null;
  const x0 = Math.max(0, Math.round(chin.x * w - 0.9 * wide)), x1 = Math.min(w, Math.round(chin.x * w + 0.9 * wide)), y0 = Math.round(chin.y * h + 0.5 * wide), W = x1 - x0, H = h - y0; if (W < 24 || H < 24) return null;
  const n = W * H, out = new Uint8ClampedArray(n * 4), cloth = new Uint8Array(n), list = [[], [], []]; let count = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, j = ((y0 + y) * w + x0 + x) * 4, c = [data[j], data[j + 1], data[j + 2]]; if (Math.hypot(c[0] - skin[0], c[1] - skin[1], c[2] - skin[2]) >= 38) { cloth[i] = 1; count += 1; if ((x + y * 7) % 3 === 0) c.forEach((v, a) => list[a].push(v)); } out.set(c, i * 4); out[i * 4 + 3] = 255; }
  if (count < n * 0.5 || list[0].length < 40) return null;
  const color = list.map((v) => v.sort((p, q) => p - q)[v.length >> 1]), usual = light(...color), L = new Float32Array(n);
  // 목처럼 살이 보이는 곳은 옷의 가운데 색으로 메운다
  for (let i = 0; i < n; i++) { if (!cloth[i]) out.set(color, i * 4); L[i] = light(out[i * 4], out[i * 4 + 1], out[i * 4 + 2]); }
  // 사진의 넓은 빛과 그늘은 걷어낸다. 남겨 두면 이어 붙일 때 얼룩 띠가 된다
  const wideL = soften(L, W, H, Math.max(4, Math.round(Math.min(W, H) / 3))); let spread = 0;
  for (let i = 0; i < n; i++) { const k = Math.max(0.6, Math.min(1.6, (usual + 8) / (wideL[i] + 8))); for (let a = 0; a < 3; a++) out[i * 4 + a] = out[i * 4 + a] * k; spread += (L[i] * k - usual) ** 2; }
  const metre = FACE / wide; return { data: out, width: W, height: H, metres: [W * metre, H * metre], color, plain: Math.sqrt(spread / n) / (usual + 8) < 0.05 };
}
