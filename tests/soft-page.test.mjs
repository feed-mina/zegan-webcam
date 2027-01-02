// 3D 병아리 화면 전체를 가짜 브라우저 + 진짜 3D 그리기로 돌린다 (진짜 크롬은 아니다). SHOTS=폴더 를 주면 그림도 남긴다
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
import { build } from 'esbuild'; import { shot } from './shot.mjs';
const SIZE = 160, WIDE = 480, here = import.meta.dirname, require = createRequire(import.meta.url), GL = require('gl');
for (const k of ['WebGLRenderingContext', 'WebGL2RenderingContext']) if (GL[k]) globalThis[k] = GL[k];
const gl = GL(WIDE, SIZE, { alpha: true, preserveDrawingBuffer: true, antialias: false }, { contextType: 'webgl2' }), html = fs.readFileSync(path.join(here, '../src/soft/index.html'), 'utf8');
const B = JSON.parse(fs.readFileSync(path.join(here, 'bodies.json'))).pointing_up, point = (p) => ({ x: p[0], y: p[1], z: p[2], visibility: p[3] });
const on = { shot: null, camera: 'ok', parts: true, cut: 0, body: false, hands: 0, handsOk: true }; let now = 0, frames = [], copied = '';
const el = (id) => ({ id, style: {}, attrs: {}, on: {}, hidden: false, textContent: '', clientWidth: WIDE, clientHeight: SIZE, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] ?? null; }, addEventListener(k, f) { this.on[k] = f; }, removeEventListener() {} });
const els = Object.fromEntries([...html.matchAll(/id="(\w+)"/g)].map(([, id]) => [id, el(id)])); els.arms.attrs['aria-pressed'] = 'true';
Object.assign(els.clay, { getContext: (n) => (n === 'webgl2' ? gl : null) }); Object.assign(els.webcam, { readyState: 4, currentTime: 0, videoWidth: 640, videoHeight: 480, play: async () => {} });
globalThis.self = globalThis.window = globalThis; globalThis.location = { protocol: 'file:' };
globalThis.document = { hidden: false, baseURI: 'file:///x/', body: { style: {}, prepend() {} }, getElementById: (id) => { assert.ok(els[id], `없는 자리: ${id}`); return els[id]; }, querySelectorAll: () => [], createElement: () => Object.assign(el(), { getContext: () => ({ drawImage() {}, getImageData: () => ({ data: on.shot.rgba }) }) }), addEventListener() {}, removeEventListener() {} };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', clipboard: { writeText: async (t) => { copied = t; } }, mediaDevices: { getUserMedia: async () => { if (on.camera !== 'ok') throw Object.assign(new Error('x'), { name: on.camera }); return { getTracks: () => [{ stop() {} }] }; } } } });
Object.assign(globalThis, { innerWidth: WIDE, innerHeight: SIZE, devicePixelRatio: 1, matchMedia: () => ({ matches: true }), ResizeObserver: class { observe() {} disconnect() {} }, addEventListener() {}, removeEventListener() {}, requestAnimationFrame: (f) => frames.push(f), cancelAnimationFrame() {}, setInterval: () => 0 });
Object.defineProperty(globalThis, 'performance', { configurable: true, value: { now: () => now } });
const kept = new Map(); globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
globalThis.__vision = async () => ({
  FilesetResolver: { forVisionTasks: async () => ({}) },
  FaceLandmarker: { createFromOptions: async () => ({ detectForVideo: () => (on.shot ? { faceLandmarks: [on.shot.landmarks], faceBlendshapes: [{ categories: Object.entries(on.shot.blendshapes).map(([categoryName, score]) => ({ categoryName, score })) }], facialTransformationMatrixes: [{ data: on.shot.matrix }] } : { faceBlendshapes: [] }) }) },
  PoseLandmarker: { createFromOptions: async () => ({ detectForVideo: () => (on.body ? { landmarks: [B.pose.map(point)], worldLandmarks: [B.world.map(point)] } : { landmarks: [] }) }) },
  HandLandmarker: { createFromOptions: async (_, o) => { assert.equal(o.numHands, 2); if (!on.handsOk) throw new Error('offline'); return { detectForVideo: () => { on.hands++; return on.body ? { landmarks: B.hands.map((h) => h.l.map(point)), worldLandmarks: B.hands.map((h) => h.w.map(point)), handedness: B.hands.map((h) => [{ categoryName: h.c }]) } : { landmarks: [], worldLandmarks: [], handedness: [] }; } }; } },
  ImageSegmenter: { createFromOptions: async () => { if (!on.parts) throw new Error('offline'); return { segment: () => { on.cut++; return { categoryMask: { width: on.shot.width, height: on.shot.height, getAsUint8Array: () => on.shot.mask, close() {} } }; } }; } },
});
const out = await build({ entryPoints: [path.join(here, '../src/soft/app.js')], bundle: true, format: 'esm', write: false, loader: { '.glb': 'binary' }, target: 'chrome110', logLevel: 'error' });
let code = out.outputFiles[0].text; const call = /import\(\s*(?:\/\*.*?\*\/\s*)?LIBRARY\d? \+ "\/vision_bundle\.mjs"\s*\)/s; assert.match(code, call); code = code.replace(call, 'globalThis.__vision()');
const tmp = path.join(here, `.soft.${process.pid}.mjs`); fs.writeFileSync(tmp, code); console.warn = () => {};
const app = await import(pathToFileURL(tmp).href).finally(() => fs.rmSync(tmp)); for (let i = 0; i < 5; i++) { frames.splice(0).forEach((f) => f(now)); await new Promise((r) => setTimeout(r, 1)); }
const stage = await app.ready; assert.ok(stage, els.note.textContent);
const live = async (ms, step = 270) => { for (let t = 0; t < ms; t += step) { now += step; els.webcam.currentTime = now; frames.splice(0).forEach((f) => f(now)); await new Promise((r) => setTimeout(r, 0)); } };
const picture = (name) => { stage.redraw(); const px = new Uint8Array(WIDE * SIZE * 4); gl.readPixels(0, 0, WIDE, SIZE, gl.RGBA, gl.UNSIGNED_BYTE, px); if (process.env.SHOTS) fs.writeFileSync(path.join(process.env.SHOTS, `${name}.raw`), px); return px; };
const differ = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) n += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) > 30; return n; };
const use = (name) => { on.shot = shot(name); els.webcam.videoWidth = on.shot.width; els.webcam.videoHeight = on.shot.height; };

test('처음에는 병아리가 보이고, 카메라가 막히면 까닭을 말한다', async () => {
  await live(300); assert.equal(els.chick.attrs['aria-pressed'], 'true'); const px = picture('idle'); let yellow = 0; for (let i = 0; i < px.length; i += 4) yellow += px[i] > 200 && px[i + 2] < 110; assert.ok(yellow > SIZE * SIZE * 0.08, `${yellow}`);
  let dark = 0; for (let i = 0; i < px.length; i += 4) { const x = i / 4 % WIDE; if (x < WIDE * 0.2 || x > WIDE * 0.8) dark += px[i + 2] < 150; } assert.equal(dark, 0, '옆으로 긴 창에서도 배경이 끝까지 찬다');
  on.camera = 'NotAllowedError'; await els.cam.onclick(); await live(300); assert.match(els.hint.textContent, /막혀/); assert.equal(els.cam.textContent, '웹캠 켜기'); on.camera = 'ok';
});
test('웹캠을 켜면 표정과 든 손을 따라 한다', async () => {
  use('short'); const calm = on.shot; els.cam.onclick(); await live(4000); const before = picture('calm'); assert.equal(els.cam.textContent, '웹캠 끄기'); assert.ok(on.hands > 0);
  on.body = true; await live(1400); const raised = picture('hand'); assert.ok(differ(before, raised) > 150, `${differ(before, raised)}`);
  on.shot = { ...calm, blendshapes: { ...calm.blendshapes, eyeBlinkLeft: 0.9, mouthSmileLeft: 0.8, mouthSmileRight: 0.8 }, landmarks: calm.landmarks.map((p, i) => ([14, 86, 87, 316, 317, 178, 402].includes(i) ? { ...p, y: p.y + 0.03 } : p)) };
  els.whole.onclick(); await live(900); picture('smile'); els.whole.onclick(); on.shot = calm; on.body = false;
});
test('내 얼굴로: 열 번 재서 숫자만 남기고, 지우면 사라진다', async () => {
  els.mine.onclick(); assert.equal(els.read.hidden, false); assert.equal(els.read.textContent, '내 모습 읽기'); assert.equal(els.go_read.hidden, true, '파일로 연 판에는 방이 없어서 여기서 읽는다'); on.parts = false; await els.read.onclick(); assert.match(els.hint.textContent, /인터넷/); on.parts = true;
  await els.read.onclick(); await live(9500); assert.equal(on.cut, 10, els.hint.textContent); const text = kept.get('clay-me-look'); assert.ok(text.length < 1200); assert.doesNotMatch(text, /data:|landmarks|rgba/); assert.equal(els.knobs.hidden, false);
  els.k_hair.value = 'bob'; els.k_hair.onchange(); await live(300); picture('mine'); els.erase.onclick(); assert.equal(kept.size, 0); assert.equal(els.chick.attrs['aria-pressed'], 'true');
});
test('블렌더 얼굴로 바꾸면 파일이 열리고, 같은 표정을 따라 한다', async () => {
  use('short'); const calm = on.shot; await live(900); const code = picture('code-face'); await els.blend.onclick(); await live(900); assert.equal(els.blend.attrs['aria-pressed'], 'true', els.hint.textContent); assert.equal(els.chick.attrs['aria-pressed'], 'false');
  const before = picture('blend-calm'); assert.ok(differ(code, before) > 60, `${differ(code, before)}`);
  on.shot = { ...calm, blendshapes: { ...calm.blendshapes, eyeBlinkLeft: 0.95, eyeBlinkRight: 0.95 } }; await live(900); assert.ok(differ(before, picture('blend-shut')) > 20); on.shot = calm;
});
test('상태 글에는 얼굴 숫자가 없고, 끄면 쉬는 자세로 돌아간다', async () => {
  await els.copy.onclick(); assert.match(copied, /손가락: 켜짐/); assert.match(copied, /오류: 없음/); assert.doesNotMatch(copied, /skin|eyeHigh|0\.\d{4}/);
  els.cam.onclick(); assert.equal(els.webcam.hidden, true); await live(600); assert.equal(els.arms.hidden, true);
  setTimeout(() => process.exit(process.exitCode ?? 0), 50);
});
