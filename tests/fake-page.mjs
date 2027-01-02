// 페이지 전체를 가짜 브라우저 + 진짜 3D 그리기로 돌려 단추, 카메라 오류, 표정 전달을 확인한다 (진짜 크롬은 아니다)
import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
const SIZE = 200, here = import.meta.dirname, gl = createRequire(import.meta.url)('gl')(SIZE, SIZE, { preserveDrawingBuffer: true });
export const S = JSON.parse(fs.readFileSync(path.join(here, 'samples.json')));
const html = fs.readFileSync(path.join(here, '../src/index.html'), 'utf8');

// 시험마다 바꿔 끼우는 것들
export const on = { sample: 'portrait', camera: 'ok', gpu: true, stopped: 0, poseCalls: 0, copied: '', person: 0, modelOk: true, shot: null, partsOk: true, cut: 0 };
let now = 0, frames = [];
// GNM 서버 흉내: 사진을 받으면 정해 둔 답을 돌려준다
export const server = { sockets: [], frames: 0, face: null, alive: true };
globalThis.WebSocket = class { readyState = 0; constructor(url) { this.url = url; server.sockets.push(this); queueMicrotask(() => { if (server.alive) { this.readyState = 1; this.onopen(); } }); } send(d) { if (d === 'reset') return; server.frames++; queueMicrotask(() => this.onmessage({ data: JSON.stringify({ face: server.face, ms: 40 }) })); } close() { this.readyState = 3; } };
const cls = () => { const s = new Set(); return { toggle: (k) => (s.has(k) ? (s.delete(k), false) : (s.add(k), true)) }; };
const el = (id) => ({ id, style: {}, dataset: {}, attrs: {}, hidden: false, textContent: '', clientWidth: SIZE, clientHeight: SIZE, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] ?? null; }, addEventListener() {}, removeEventListener() {} });
export const els = Object.fromEntries([...html.matchAll(/id="(\w+)"/g)].map(([, id]) => [id, el(id)]));
els.arms.attrs['aria-pressed'] = els.gnm.attrs['aria-pressed'] = 'true'; els.like.attrs['aria-pressed'] = 'false';
for (const [, id] of html.matchAll(/id="(\w+)"[^>]* hidden>/g)) els[id].hidden = true;
Object.assign(els.clay, { getContext: (n) => (n === 'webgl2' ? null : gl) });
Object.assign(els.meet, { open: false, showModal() { this.open = true; }, close() { this.open = false; } });
Object.assign(els.webcam, { readyState: 4, currentTime: 0, videoWidth: 640, videoHeight: 480, play: async () => {} });
const meters = [...html.matchAll(/data-key="(\w+)"/g)].map(([, key]) => Object.assign(el(), { dataset: { key } }));
globalThis.self = globalThis.window = globalThis;
globalThis.document = { hidden: false, documentElement: { dataset: { gnm: process.env.GNM_PAGE || '' } }, baseURI: 'file:///x/', body: { classList: cls(), style: {}, prepend() {} }, getElementById: (id) => els[id], querySelectorAll: () => meters, createElement: () => Object.assign(el(), { getContext: () => ({ fillRect() {}, setTransform() {}, translate() {}, scale() {}, rotate() {}, drawImage() {}, getImageData: () => ({ data: on.shot.rgba }) }), toBlob: (f) => f('jpeg') }), addEventListener() {}, removeEventListener() {} };
globalThis.location = { protocol: 'file:', host: 'localhost:8000' };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', clipboard: { writeText: async (t) => { on.copied = t; } }, mediaDevices: { getUserMedia: async () => {
  if (on.camera !== 'ok') throw Object.assign(new Error(on.camera), { name: on.camera });
  return { getTracks: () => [{ stop: () => { on.stopped++; } }] };
} } } });
Object.assign(globalThis, { innerWidth: SIZE, innerHeight: SIZE, devicePixelRatio: 1, matchMedia: () => ({ matches: true }), ResizeObserver: class { observe() {} disconnect() {} }, addEventListener() {}, removeEventListener() {},
  requestAnimationFrame: (f) => frames.push(f), cancelAnimationFrame() {}, setInterval: () => 0 });
Object.defineProperty(globalThis, 'performance', { configurable: true, value: { now: () => now } });
export const wait = async (n = 6) => { for (let i = 0; i < n; i++) { frames.splice(0).forEach((f) => f(now)); await new Promise((r) => setTimeout(r, 0)); } };
export const run = (ms) => { for (let t = 0; t < ms; t += 1000 / 60) { now += 1000 / 60; els.webcam.currentTime = Math.floor(now / 33); frames.splice(0).forEach((f) => f(now)); } };

// 얼굴 비교 모델 흉내: 사람(on.person)마다 정해진 숫자에 떨림을 조금 섞어 준다
let seed = 1; export const kept = new Map(globalThis.__kept || []);
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
const face = (who) => Float32Array.from({ length: 128 }, (_, i) => (i % 3 === who ? 0.12 : 0) + rand() * 0.04);
const front = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
for (const [ids, x, y] of [[[33, 160, 158, 133, 153, 144], 0.43, 0.42], [[362, 385, 387, 263, 373, 380], 0.57, 0.42], [[61, 39, 37, 0, 267, 269, 291, 405, 314, 17, 84, 181, 78, 82, 13, 312, 308, 317, 14, 87], 0.5, 0.66], [[234], 0.36, 0.5], [[454], 0.64, 0.5]]) for (const i of ids) front[i] = { x, y };
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
globalThis.__faces = async () => { if (!on.modelOk) throw new Error('offline'); return { tf: { setBackend: async () => true, ready: async () => {} }, nets: { faceRecognitionNet: { loadFromUri: async () => {}, computeFaceDescriptor: async () => face(on.person) } } }; };
export const live = async (ms) => { for (let t = 0; t < ms; t += 200) { run(200); await new Promise((r) => setTimeout(r, 0)); } };

globalThis.__vision = async () => ({
  FilesetResolver: { forVisionTasks: async () => ({}) },
  FaceLandmarker: { createFromOptions: async (_, o) => { if (o.baseOptions.delegate === 'GPU' && !on.gpu) throw new Error('no gpu'); return { detectForVideo: () => { on.faceCalls = (on.faceCalls || 0) + 1; const f = on.shot || S[on.sample].face; return f ? { faceLandmarks: [on.shot?.landmarks || front], faceBlendshapes: [{ categories: Object.entries(f.blendshapes).map(([categoryName, score]) => ({ categoryName, score })) }], facialTransformationMatrixes: [{ data: f.matrix }] } : { faceBlendshapes: [] }; } }; } },
  ImageSegmenter: { createFromOptions: async () => { if (!on.partsOk) throw new Error('offline'); return { segment: () => { on.cut++; return { categoryMask: { width: on.shot.width, height: on.shot.height, getAsUint8Array: () => on.shot.mask, close() {} } }; } }; } },
  PoseLandmarker: { createFromOptions: async () => ({ detectForVideo: () => { on.poseCalls++; const p = S[on.sample].pose; return p ? { landmarks: [p.landmarks], worldLandmarks: [p.worldLandmarks] } : { landmarks: [] }; } }) },
});

const out = await build({ entryPoints: [path.join(here, '../src/app.js')], bundle: true, format: 'esm', write: false, target: 'chrome110', logLevel: 'error' });
let code = out.outputFiles[0].text; const call = /import\(\s*(?:\/\*.*?\*\/\s*)?LIBRARY\d? \+ "\/vision_bundle\.mjs"\s*\)/s;
assert.match(code, call); code = code.replace(call, 'globalThis.__vision()');
const call2 = /import\(\s*(?:\/\*.*?\*\/\s*)?LIBRARY\d? \+ "\/dist\/face-api\.esm\.js"\s*\)/s;
assert.match(code, call2); code = code.replace(call2, 'globalThis.__faces()');
const tmp = path.join(here, `.page.${process.pid}.mjs`); fs.writeFileSync(tmp, code);
const app = await import(pathToFileURL(tmp).href).finally(() => fs.rmSync(tmp)); await wait(); 
export const stage = await app.ready;
export const pixels = () => { stage.redraw(); const px = new Uint8Array(SIZE * SIZE * 4); gl.readPixels(0, 0, SIZE, SIZE, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
export const mean = () => { stage.redraw(); const px = new Uint8Array(SIZE * SIZE * 4); gl.readPixels(0, 0, SIZE, SIZE, gl.RGBA, gl.UNSIGNED_BYTE, px); let n = 0; for (let i = 3; i < px.length; i += 4) n += px[i] > 128; return n / SIZE ** 2; };
export const meter = (k) => parseInt(meters.find((m) => m.dataset.key === k).style.width);

