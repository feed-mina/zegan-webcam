// 페이지 전체를 가짜 브라우저 + 진짜 3D 그리기로 돌려 단추, 카메라 오류, 표정 전달을 확인한다 (진짜 크롬은 아니다)
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
import { build } from 'esbuild';
const here = import.meta.dirname, gl = createRequire(import.meta.url)('gl')(400, 400, { preserveDrawingBuffer: true });
const S = JSON.parse(fs.readFileSync(path.join(here, 'samples.json')));
const html = fs.readFileSync(path.join(here, '../src/index.html'), 'utf8');

let now = 0, frames = [], sample = 'portrait', camera = 'ok', stopped = 0, gpu = true, poseCalls = 0, copied = '';
const cls = () => { const s = new Set(); return { toggle: (k) => (s.has(k) ? (s.delete(k), false) : (s.add(k), true)) }; };
const el = (id) => ({ id, style: {}, dataset: {}, attrs: {}, hidden: false, textContent: '', clientWidth: 400, clientHeight: 400, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] ?? null; }, addEventListener() {}, removeEventListener() {} });
const els = Object.fromEntries([...html.matchAll(/id="(\w+)"/g)].map(([, id]) => [id, el(id)]));
els.arms.attrs['aria-pressed'] = 'true';
Object.assign(els.clay, { getContext: (n) => (n === 'webgl2' ? null : gl) });
Object.assign(els.webcam, { readyState: 4, currentTime: 0, videoWidth: 640, videoHeight: 480, play: async () => {} });
const meters = [...html.matchAll(/data-key="(\w+)"/g)].map(([, key]) => Object.assign(el(), { dataset: { key } }));
globalThis.self = globalThis.window = globalThis;
globalThis.document = { hidden: false, baseURI: 'file:///x/', body: { classList: cls(), style: {}, prepend() {} }, getElementById: (id) => els[id], querySelectorAll: () => meters, createElement: () => el(), addEventListener() {}, removeEventListener() {} };
globalThis.location = { protocol: 'file:' };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', clipboard: { writeText: async (t) => { copied = t; } }, mediaDevices: { getUserMedia: async () => {
  if (camera !== 'ok') throw Object.assign(new Error(camera), { name: camera });
  return { getTracks: () => [{ stop: () => { stopped++; } }] };
} } } });
Object.assign(globalThis, { innerWidth: 400, innerHeight: 400, devicePixelRatio: 1, matchMedia: () => ({ matches: true }), ResizeObserver: class { observe() {} disconnect() {} }, addEventListener() {}, removeEventListener() {},
  requestAnimationFrame: (f) => frames.push(f), cancelAnimationFrame() {}, setInterval: () => 0 });
Object.defineProperty(globalThis, 'performance', { configurable: true, value: { now: () => now } });
const wait = async (n = 6) => { for (let i = 0; i < n; i++) { frames.splice(0).forEach((f) => f(now)); await new Promise((r) => setTimeout(r, 0)); } };
const run = (ms) => { for (let t = 0; t < ms; t += 1000 / 60) { now += 1000 / 60; els.webcam.currentTime = Math.floor(now / 33); frames.splice(0).forEach((f) => f(now)); } };

globalThis.__vision = async () => ({
  FilesetResolver: { forVisionTasks: async () => ({}) },
  FaceLandmarker: { createFromOptions: async (_, o) => { if (o.baseOptions.delegate === 'GPU' && !gpu) throw new Error('no gpu'); return { detectForVideo: () => { const f = S[sample].face; return f ? { faceBlendshapes: [{ categories: Object.entries(f.blendshapes).map(([categoryName, score]) => ({ categoryName, score })) }], facialTransformationMatrixes: [{ data: f.matrix }] } : { faceBlendshapes: [] }; } }; } },
  PoseLandmarker: { createFromOptions: async () => ({ detectForVideo: () => { poseCalls++; const p = S[sample].pose; return p ? { landmarks: [p.landmarks], worldLandmarks: [p.worldLandmarks] } : { landmarks: [] }; } }) },
});

const out = await build({ entryPoints: [path.join(here, '../src/app.js')], bundle: true, format: 'esm', write: false, target: 'chrome110', logLevel: 'error' });
let code = out.outputFiles[0].text; const call = /import\(\s*(?:\/\*.*?\*\/\s*)?LIBRARY \+ "\/vision_bundle\.mjs"\s*\)/s;
assert.match(code, call); code = code.replace(call, 'globalThis.__vision()');
const tmp = path.join(here, '.page.bundle.mjs'); fs.writeFileSync(tmp, code);
const app = await import(tmp).finally(() => fs.rmSync(tmp)); await wait(); const stage = await app.ready;
const mean = () => { stage.redraw(); const px = new Uint8Array(400 * 400 * 4); gl.readPixels(0, 0, 400, 400, gl.RGBA, gl.UNSIGNED_BYTE, px); let n = 0; for (let i = 3; i < px.length; i += 4) n += px[i] > 128; return n / 160000; };
const meter = (k) => parseInt(meters.find((m) => m.dataset.key === k).style.width);

test('3D 화면이 뜨고, 움직임 줄이기 설정에서도 움직인다', () => { assert.ok(stage, els.note.textContent); const f = stage.clock.frame; run(1000); assert.ok(stage.clock.frame - f >= 11); assert.ok(mean() > 0.12 && mean() < 0.7, `${mean()}`); });
test('시범 보기 12초가 오류 없이 돈다', () => { els.demo.onclick(); run(12500); assert.equal(els.demo.attrs['aria-pressed'], 'true'); els.demo.onclick(); });
test('카메라를 막으면 할 일을 알려 주고 원래대로 돌아온다', async () => { camera = 'NotAllowedError'; els.cam.onclick(); await wait(); assert.match(els.hint.textContent, /허용/); assert.equal(els.cam.textContent, '웹캠 켜기'); camera = 'NotReadableError'; els.cam.onclick(); await wait(); assert.match(els.hint.textContent, /다른 프로그램/); camera = 'ok'; });
test('그래픽 칩이 안 되면 보통 칩으로 켜고, 표정을 읽어 따라 하고 반긴다', async () => { gpu = false; els.cam.onclick(); await wait(12); run(300); assert.equal(els.bubble.hidden, false); run(1500); await wait(); run(1500); assert.match(els.hint.textContent, /갸웃/); assert.ok(meter('mouthSmile') > 80); assert.ok(poseCalls > 5); assert.equal(els.bubble.hidden, true); });
test('자리를 비우면 알려 주고, 돌아오면 다시 반긴다', () => { sample = 'empty'; run(3500); assert.match(els.hint.textContent, /안 보여요/); sample = 'hands'; run(400); assert.equal(els.bubble.hidden, false); run(2500); assert.match(els.hint.textContent, /갸웃/); });
test('팔 끄기를 누르면 몸 인식을 쉬고, 다시 켜면 이어 간다', () => { els.arms.onclick(); run(200); const n = poseCalls; run(1000); assert.equal(poseCalls, n); els.arms.onclick(); run(1000); assert.ok(poseCalls > n); });
test('상태 복사에는 얼굴 숫자가 없고 필요한 것만 있다', async () => { await els.copy.onclick(); assert.match(copied, /보통|CPU/); assert.doesNotMatch(copied, /matrix|blendshape|undefined|NaN/); });
test('끄면 카메라도 꺼진다', () => { const n = stopped; els.cam.onclick(); assert.ok(stopped > n); assert.equal(els.webcam.srcObject, null); assert.equal(els.cam.textContent, '웹캠 켜기'); run(500); });
test('켜는 도중에 꺼도 카메라가 남지 않는다', async () => { const n = stopped; els.cam.onclick(); els.cam.onclick(); await wait(12); assert.ok(stopped > n); assert.equal(els.webcam.srcObject, null); assert.equal(els.cam.textContent, '웹캠 켜기'); });
