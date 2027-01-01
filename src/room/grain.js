/* 돌, 나무, 가죽, 천의 결을 코드로 만든다. 색, 높낮이(법선), 거칠기를 함께 구워서 빛을 받으면 진짜 재료처럼 보인다. 그림은 이어 붙여도 이음매가 없다 */
import * as THREE from 'three';
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k; export const ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const hash = (x, y, s = 0) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** 가로 px, 세로 py 칸마다 되풀이되는 부드러운 잡음 (0~1) */
export function noise(x, y, px, py, s = 0) { const i = Math.floor(x), j = Math.floor(y), u = ss(0, 1, x - i), v = ss(0, 1, y - j), at = (a, b) => hash(((i + a) % px + px) % px, ((j + b) % py + py) % py, s); return mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), v); }
const cloud = (x, y, p, q, s) => noise(x * p, y * q, p, q, s) * 0.5 + noise(x * p * 2, y * q * 2, p * 2, q * 2, s + 1) * 0.28 + noise(x * p * 5, y * q * 5, p * 5, q * 5, s + 2) * 0.22;

/** 재료마다 (x, y: 0~1) → [높이 0~1, 빨강, 초록, 파랑 0~1, 거칠기] */
export const GRAINS = {
  /** 다듬은 돌을 어긋나게 쌓은 벽 */
  stone(x, y) {
    const rows = 6, r = Math.floor(y * rows), cols = 3, off = hash(r, 7) * 0.8, wob = (noise(x * 14, y * 14, 14, 14, 3) - 0.5) * 0.012, X = ((x + off / cols + wob) % 1 + 1) % 1 * cols, c = Math.floor(X), cut = 0.5 + (hash(c, r, 5) - 0.5) * 0.5, halved = hash(c, r, 9) > 0.55, fx = X - c, part = halved && fx > cut ? 1 : 0, left = part ? cut : 0, right = halved && !part ? cut : 1, fy = y * rows - r + wob * 3;
    const gap = Math.min((fx - left) * 1.9, (right - fx) * 1.9, fy, 1 - fy), body = ss(0.015, 0.11, gap), tone = hash(c * 2 + part, r, 11), rough = cloud(x, y, 9, 9, 20), grit = noise(x * 170, y * 170, 170, 170, 31) * 0.6 + noise(x * 330, y * 330, 330, 330, 33) * 0.4, chip = ss(0.6, 0.9, noise(x * 30, y * 30, 30, 30, 35)) * ss(0.45, 0.75, grit), h = body * (0.66 + tone * 0.14 + rough * 0.2 + (grit - 0.5) * 0.10 - chip * 0.10), k = (0.46 + tone * 0.26 + (rough - 0.5) * 0.55 + (grit - 0.5) * 0.3 - chip * 0.12) * mix(0.42, 1, body);
    return [h, k * mix(0.86, 0.96, hash(c, r, 15)), k * 0.84, k * mix(0.7, 0.8, tone), mix(0.98, 0.84, body)];
  },
  /** 넓은 널을 깐 마루. 널은 세로(y)로 길다 */
  floor(x, y) {
    const cols = 6, c = Math.floor(x * cols), fx = x * cols - c, Y = (y + hash(c, 3)) % 1, end = Math.min(Y, 1 - Y) * 14, gap = Math.min(fx, 1 - fx) * 9, seam = ss(0.03, 0.2, Math.min(gap, end)), tone = hash(c, 21), bend = noise(y * 5, c, 5, 64, 4) * 0.5, line = noise(x * 90 + bend * 9, y * 4, 9999, 4, 6 + c), fine = noise(x * 260, y * 14, 260, 14, 8), worn = cloud(x, y, 4, 4, 40), k = (0.58 + tone * 0.24 + (line - 0.5) * 0.17 + (fine - 0.5) * 0.16 + (worn - 0.5) * 0.22) * mix(0.2, 1, seam);
    return [seam * (0.8 + (line - 0.5) * 0.16 + (fine - 0.5) * 0.08), k * 0.40, k * 0.235, k * 0.14, mix(0.9, 0.34 + worn * 0.4, seam)];
  },
  /** 짙은 가구 나무. 결은 세로(y)로 흐른다 */
  oak(x, y) { const warp = noise(x * 3, y * 2, 3, 2, 50) * 1.4, ring = Math.abs(((x * 7 + warp) % 1) * 2 - 1), line = noise(x * 110, y * 5, 110, 5, 52), fine = noise(x * 250, y * 18, 250, 18, 54), k = 0.5 + ring * 0.2 + (line - 0.5) * 0.42 + (fine - 0.5) * 0.16; return [0.5 + (line - 0.5) * 0.35 + (fine - 0.5) * 0.15, k * 0.46, k * 0.255, k * 0.15, 0.5 + (1 - line) * 0.22]; },
  /** 오래 쓴 가죽 */
  hide(x, y) { const a = cloud(x, y, 12, 12, 60), cell = Math.abs(noise(x * 40, y * 40, 40, 40, 62) - 0.5) * 2, k = 0.55 + a * 0.45; return [ss(0, 0.35, cell) * 0.5 + a * 0.3, k * 0.42, k * 0.13, k * 0.10, 0.42 + a * 0.25]; },
  /** 벨벳처럼 짠 천 (흰색. 재질의 색을 곱해 쓴다) */
  cloth(x, y) { const warp = Math.sin(x * Math.PI * 2 * 64) * 0.5 + 0.5, weft = Math.sin(y * Math.PI * 2 * 64) * 0.5 + 0.5, a = cloud(x, y, 6, 6, 70), k = 0.72 + a * 0.28; return [warp * weft * 0.5 + a * 0.3, k, k, k, 0.95]; },
};
/** 재료 그림 세 장을 굽는다. bump: 높낮이의 세기. 오래 걸리므로 12ms 마다 쉬어 화면이 멈추지 않게 한다 */
export async function grain(name, size = 512, bump = 2) {
  const f = GRAINS[name], H = new Float32Array(size * size), color = new Uint8Array(size * size * 4), normal = new Uint8Array(size * size * 4), rough = new Uint8Array(size * size * 4), out = (v) => 255 * cl(v) ** (1 / 2.2);
  let from = performance.now(); const rest = async () => { if (performance.now() - from > 12) { await new Promise((ok) => setTimeout(ok)); from = performance.now(); } };
  for (let y = 0, i = 0; y < size; y++, await rest()) for (let x = 0; x < size; x++, i++) { const [h, r, g, b, q] = f(x / size, y / size); H[i] = h; color.set([out(r), out(g), out(b), 255], i * 4); rough.set([255, q * 255, 0, 255], i * 4); }
  const at = (x, y) => H[((y + size) % size) * size + (x + size) % size], depth = bump * size / 512;
  for (let y = 0, i = 0; y < size; y++, await rest()) for (let x = 0; x < size; x++, i++) { const dx = (at(x - 1, y) - at(x + 1, y)) * depth, dy = (at(x, y - 1) - at(x, y + 1)) * depth, l = Math.hypot(dx, dy, 1); normal.set([(dx / l * 0.5 + 0.5) * 255, (dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], i * 4); }
  const wrap = (data, srgb) => { const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat); if (srgb) t.colorSpace = THREE.SRGBColorSpace; Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true }); return t; };
  return { map: wrap(color, true), normalMap: wrap(normal), roughnessMap: wrap(rough) };
}
