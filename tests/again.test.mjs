// 창을 닫았다 다시 열었을 때: 저장한 모습으로 바로 시작한다
import test from 'node:test'; import assert from 'node:assert/strict';
import { readLook, settle } from '../src/look.js'; import { shot } from './shot.mjs';
globalThis.__kept = [['clay-me-look', JSON.stringify({ look: settle([readLook(shot('wavy'))]), wish: { glasses: true }, on: true })]];
const { els, run, mean, stage, on, pixels } = await import('./fake-page.mjs');

test('다시 열면 웹캠을 켜지 않아도 닮은 캐릭터가 먼저 나온다', async () => {
  assert.ok(stage, els.note.textContent); assert.equal(els.like.attrs['aria-pressed'], 'true'); assert.equal(els.k_glasses.value, '1'); assert.equal(els.side.hidden, true);
  run(600); assert.ok(mean() > 0.08); if (process.env.SHOT) (await import('node:fs')).writeFileSync(process.env.SHOT, pixels());
  await els.copy.onclick(); assert.match(on.copied, /나 닮은 캐릭터/); assert.doesNotMatch(on.copied, /eyeHigh|skin/);
});
