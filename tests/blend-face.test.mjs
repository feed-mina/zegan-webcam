// 블렌더 얼굴 파일과, 연기 값 → 표정 모양 섞는 양
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url'; import { build } from 'esbuild';
const here = import.meta.dirname, tmp = path.join(here, `.blend.${process.pid}.mjs`);
fs.writeFileSync(tmp, (await build({ entryPoints: [path.join(here, '../src/soft/blend-face.js')], bundle: true, format: 'esm', write: false, loader: { '.glb': 'binary' }, target: 'chrome110', logLevel: 'error' })).outputFiles[0].text);
const { loadFace, weigh } = await import(pathToFileURL(tmp).href).finally(() => fs.rmSync(tmp));      // 윈도우에서는 C:\ 로 시작하는 경로를 그대로 넘기면 열리지 않아 file:// 주소로 바꾼다
const eye = (open, squint = 0) => ({ open, squint }), act = (o) => ({ gap: 0, width: 0, shift: 0, pucker: 0, sl: 0, sr: 0, cornerL: 0, cornerR: 0, L: eye(1), R: eye(1), bL: { y: 0, tilt: 0 }, bR: { y: 0, tilt: 0 }, cL: [0, 0, 0], cR: [0, 0, 0], gx: 0, gy: 0, ...o });

test('무표정이면 아무 모양도 섞지 않는다', () => { for (const [k, v] of Object.entries(weigh(act({})))) assert.ok(Math.abs(v) < 1e-6, `${k} ${v}`); });
test('한쪽 눈만 감으면 그쪽만, 웃으며 감으면 웃는 눈', () => {
  const wink = weigh(act({ R: eye(0.05) })); assert.ok(wink.blinkR > 0.95 && wink.blinkL === 0 && wink.happyR === 0);
  const grin = weigh(act({ sl: 1, sr: 1, L: eye(0.05), R: eye(0.05) })); assert.ok(grin.happyL > 0.95 && grin.blinkL < 0.05 && grin.smileR >= 1);
});
test('파일에 표정 모양이 다 들어 있고, 화면이 부르는 이름과 같다', async () => {
  const names = new Set(), meshes = []; (await loadFace()).traverse((o) => { if (o.isMesh) { meshes.push(o.name); Object.keys(o.morphTargetDictionary || {}).forEach((k) => names.add(k)); } });
  assert.deepEqual([...names].sort(), Object.keys(weigh(act({}))).sort());
  for (const n of ['skin', 'eyeL', 'eyeR', 'browL', 'browR', 'beakUp', 'beakLow', 'mouth', 'tongue']) assert.ok(meshes.includes(n), n);
  assert.ok(fs.statSync(path.join(here, '../src/soft/chick-face.glb')).size < 1.2e6);
});
