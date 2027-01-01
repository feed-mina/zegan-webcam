/*
 * 방에 있는 침대, 의자 같은 물건을 알아보고 대강의 자리를 구한다.
 * 찍는 동안에는 그림 몇 장만 골라 두고, 다 찍은 뒤에 핸드폰 안에서 알아본다. 그래야 찍을 때 느려지지 않는다.
 * 인식 프로그램과 모델만 인터넷에서 받아 온다. 그림은 이 페이지 밖으로 나가지 않는다. 안 되면 가구 없이 그대로 이어진다.
 */
import { moved, place } from './gather.js';
const LIBRARY = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14', MODEL = 'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite2/float16/1/efficientdet_lite2.tflite';
export const WIDE = 448, MANY = 48;      // 알아볼 그림의 가로 / 골라 둘 그림 수
/** 모델이 부르는 이름 → 우리 이름과, 같은 물건으로 묶을 거리(m) */
const KNOWN = { bed: ['bed', 1.5], chair: ['chair', 0.6], couch: ['sofa', 1.4], 'dining table': ['table', 1], tv: ['tv', 0.5], laptop: ['laptop', 0.4], book: ['books', 0.6], clock: ['clock', 0.5], 'potted plant': ['plant', 0.5], refrigerator: ['fridge', 0.8] };
export const NAMES = { bed: '침대', chair: '의자', sofa: '소파', table: '책상이나 식탁', tv: 'TV나 모니터', laptop: '노트북', books: '책', clock: '시계', plant: '화분', fridge: '냉장고' };

/** 서로 다른 곳을 본 그림만 골라 둔다 */
export function createAlbum(most = MANY) {
  const shots = [];
  return { shots, want: (M) => shots.length < most && shots.every((s) => { const m = moved(M, s.M); return m.far > 0.5 || m.turn > 18; }), add(s) { shots.push({ ...s, P: Float32Array.from(s.P), M: Float32Array.from(s.M), depth: Float32Array.from(s.depth) }); } };
}

/** 그림 속 네모(0~1)에 찍힌 물건의 가운데를 거리 그림으로 구한다. 네모 가장자리에는 뒤쪽 벽이 섞여 있어서 안쪽만 보고, 그중 가까운 쪽을 물건으로 본다 */
export function locate(box, { depth, W, H, P, M }) {
  const near = [], [x0, y0, x1, y1] = box, a = 0.2; for (let r = Math.ceil((y0 + (y1 - y0) * a) * H); r < (y1 - (y1 - y0) * a) * H; r++) for (let c = Math.ceil((x0 + (x1 - x0) * a) * W); c < (x1 - (x1 - x0) * a) * W; c++) { const d = depth[r * W + c]; if (d > 0) near.push([d, (c + 0.5) / W, (r + 0.5) / H]); }
  if (near.length < 12) return null; const d = near.map((n) => n[0]).sort((p, q) => p - q), mid = d[Math.floor(d.length * 0.4)], own = near.filter((n) => Math.abs(n[0] - mid) < 0.5).map(([z, u, v]) => place(P, M, u, v, z)); if (own.length < 12) return null;
  return [0, 1, 2].map((k) => own.map((p) => p[k]).sort((p, q) => p - q)[own.length >> 1]);
}

/** 여러 그림에서 본 것을 물건 하나로 묶는다. 두 번 넘게 봤거나 아주 확실한 것만 남긴다. sights: [{ name, score, at }] */
export function group(sights) {
  const all = []; for (const s of [...sights].sort((a, b) => b.score - a.score)) {
    const known = KNOWN[s.name]; if (!known || !s.at) continue; const [kind, reach] = known, one = all.find((t) => t.kind === kind && Math.hypot(t.x - s.at[0], t.y - s.at[1], t.z - s.at[2]) < reach);
    if (!one) { all.push({ kind, x: s.at[0], y: s.at[1], z: s.at[2], sum: s.score, top: s.score, n: 1 }); continue; } const w = s.score / (one.sum + s.score); ['x', 'y', 'z'].forEach((k, i) => { one[k] += (s.at[i] - one[k]) * w; }); one.sum += s.score; one.n++;
  }
  return all.filter((t) => t.n >= 2 || t.top > 0.7).sort((a, b) => b.sum - a.sum).slice(0, 30).map(({ kind, x, y, z }) => ({ kind, x: +x.toFixed(3), y: +y.toFixed(3), z: +z.toFixed(3) }));
}

/** 물건의 자리를 PLY 머리말에 적어 넣는다. 점은 그대로다 */
export function note(ply, things) {
  const end = ply.indexOf(10, ply.indexOf(10) + 1) + 1, text = new TextEncoder().encode(things.map((t) => `comment thing ${JSON.stringify(t)}\n`).join('')), out = new Uint8Array(ply.length + text.length); out.set(ply.subarray(0, end)); out.set(text, end); out.set(ply.subarray(end), end + text.length); return out;
}

const late = (job, ms) => Promise.race([job, new Promise((_, no) => setTimeout(() => no(new Error('인식 프로그램을 제때 받지 못했어요')), ms))]);
/** 골라 둔 그림에서 물건을 알아본다. flip 이 참이면 그림의 위아래가 거리 그림과 반대다. 길어도 limit 만큼만 본다 */
export async function findThings({ shots }, flip, { limit = 20_000, loadVision = () => globalThis.__vision || import(/* @vite-ignore */ `${LIBRARY}/vision_bundle.mjs`) } = {}) {
  if (!shots.length) return []; let eye = null; const sights = [];
  try {
    eye = await late((async () => { const v = await loadVision(), files = await v.FilesetResolver.forVisionTasks(LIBRARY + '/wasm'); return v.ObjectDetector.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' }, runningMode: 'IMAGE', scoreThreshold: 0.35, maxResults: 12, categoryAllowlist: Object.keys(KNOWN) }); })(), 30_000);
    for (const began = Date.now(), list = shots[Symbol.iterator](); Date.now() - began < limit;) {
      const { value: s, done } = list.next(); if (done) break; const { w, h, rgba } = s, pic = new ImageData(w, h); for (let r = 0; r < h; r++) pic.data.set(rgba.subarray((flip ? r : h - 1 - r) * w * 4, ((flip ? r : h - 1 - r) + 1) * w * 4), r * w * 4);      // readPixels 는 아래 줄부터 나온다
      for (const { boundingBox: b, categories: [c] } of eye.detect(pic).detections) sights.push({ name: c.categoryName, score: c.score, at: locate([b.originX / w, b.originY / h, (b.originX + b.width) / w, (b.originY + b.height) / h], s) });
      await new Promise((ok) => setTimeout(ok));
    }
  } finally { eye?.close?.(); }
  return group(sights);
}
