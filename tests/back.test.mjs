// 방과 따로 도는 화면(병아리 둘, 입체 화면): 방이 함께 있는 곳에서만 "방으로" 단추가 나오는지, 나를 읽는 단추가 방의 "나"에만 있는지 본다.
// 여기서는 내 서버로 연 것처럼 꾸민다. 파일로 내려받아 연 판은 me.test.mjs 와 soft-page.test.mjs 가 본다
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { hasRoom, wayBack } from '../src/door/back.js'; import { readLook, settle } from '../src/look.js'; import { shot } from './shot.mjs';
const src = (name) => fs.readFileSync(path.join(import.meta.dirname, '../src', name), 'utf8');

test('방이 함께 있는지는 방송 프로그램이 답하거나 GNM 서버가 표시를 달아 주었을 때만 안다', async () => {
  const says = (ok, body) => async () => ({ ok, json: async () => body }); assert.equal(await hasRoom({ gnm: 'light', ask: () => assert.fail('묻지 않는다') }), true); for (const where of ['server', 'home']) assert.equal(await hasRoom({ gnm: '', ask: says(true, { where }) }), true);
  for (const ask of [says(false, { where: 'server' }), says(true, {}), says(true, null), async () => { throw new TypeError('주소가 없다'); }]) assert.equal(await hasRoom({ gnm: '', ask }), false, '파일로 연 판, 다른 사이트에 올린 판');
  const link = { hidden: true }; let told = 0; await wayBack(link, () => { told++; }, { gnm: '', ask: says(false) }); assert.deepEqual([link.hidden, told], [true, 0]); await wayBack(link, () => { told++; }, { gnm: '', ask: says(true, { where: 'server' }) }); assert.deepEqual([link.hidden, told], [false, 1]);
});
test('세 화면 모두 숨겨 둔 "방으로" 단추가 맨 앞에 있고, 병아리 둘은 방의 "나"로 읽으러 가는 길이 있다', () => {
  for (const name of ['index.html', 'soft/index.html', 'depth/index.html']) { const html = src(name); assert.match(html, /<body>\s*<header>\s*<a id="back" class="back" href="\/room" hidden>← 방으로<\/a>/, name); assert.match(html, /\.back \{[^}]*min-height: 44px/, name); }
  for (const name of ['index.html', 'soft/index.html']) assert.match(src(name), /<a id="go_read" class="back" href="\/room#me" hidden>방에서 내 모습 읽기<\/a>/, name);
});
test('입체 화면에는 웹캠 입체만 남고, 왼쪽에 있던 3D 얼굴은 없다', () => {
  const html = src('depth/index.html'), app = src('depth/app.js'); assert.deepEqual([...html.matchAll(/<button\b[^>]*\sid="(\w+)"/g)].map((m) => m[1]), ['cam', 'copy', 'dots', 'paint', 'fine', 'sway', 'front']); for (const id of ['relief', 'webcam', 'deep', 'note', 'speed']) assert.ok(html.includes(`id="${id}"`), id); assert.doesNotMatch(app, /me3d|whole|anime|tracker/, '얼굴 모델과 얼굴 읽는 도구를 부르지 않는다');
  const ids = new Set([...html.matchAll(/id="(\w+)"/g)].map((m) => m[1])); for (const [, id] of app.matchAll(/\$\('(\w+)'\)/g)) assert.ok(ids.has(id), id); assert.match(app, /srcObject = null/, '끄면 카메라를 놓는다');
});
test('내 서버에서 연 찰흙 병아리: 읽기 단추 대신 방으로 가는 길이 있고, 방에서 읽은 숫자로 나 닮은 캐릭터를 빚는다', async () => {
  globalThis.__kept = [['clay-me-look', JSON.stringify({ look: settle([readLook(shot('wavy'))]), wish: {}, on: false }) ]]; globalThis.fetch = async (at) => { assert.equal(at, '/live/status'); return { ok: true, json: async () => ({ where: 'server' }) }; };
  const { els, stage, run } = await import('./fake-page.mjs'); assert.ok(stage); assert.equal(els.back.hidden, false); assert.deepEqual([els.read.hidden, els.go_read.hidden], [true, false]); assert.equal(els.like.attrs['aria-pressed'], 'false', '카드를 눌러 들어오면 병아리가 먼저 나온다');
  els.like.onclick(); assert.equal(els.like.attrs['aria-pressed'], 'true'); assert.equal(els.knobs.hidden, false); run(300);
  // 표정 막대는 켤 때만 나온다
  assert.equal(els.bars.hidden, true); els.cam.onclick(); assert.equal(els.bars.hidden, false); assert.equal(els.bars_box.hidden, true); els.bars.onclick(); assert.deepEqual([els.bars_box.hidden, els.bars.attrs['aria-pressed']], [false, 'true']); els.bars.onclick(); assert.equal(els.bars_box.hidden, true); els.cam.onclick(); setTimeout(() => process.exit(process.exitCode ?? 0), 50);
});
