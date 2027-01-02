// 나 닮은 캐릭터: 읽기, 바꾸기, 병아리로 돌아가기, 지우기
import test from 'node:test'; import assert from 'node:assert/strict';
import { on, els, wait, run, live, kept, stage, mean } from './fake-page.mjs'; import { shot } from './shot.mjs';
const saved = () => JSON.parse(kept.get('clay-me-look'));
const use = (name) => { on.shot = shot(name); els.webcam.videoWidth = on.shot.width; els.webcam.videoHeight = on.shot.height; };

test('처음에는 병아리이고, 도구를 못 받으면 까닭을 말해 준다', async () => {
  assert.equal(els.back.hidden, true, '파일로 연 판에는 돌아갈 방이 없다'); assert.equal(els.mold.hidden, true); els.like.onclick(); assert.deepEqual([els.read.hidden, els.go_read.hidden], [false, true], '방이 없으니 여기서 읽는다'); assert.equal(els.mold.hidden, false); assert.equal(els.knobs.hidden, true); assert.equal(els.like.attrs['aria-pressed'], 'false');
  use('short'); on.partsOk = false; await els.read.onclick(); assert.match(els.hint.textContent, /인터넷/); assert.equal(kept.size, 0); assert.equal(els.cam.textContent, '웹캠 끄기'); on.partsOk = true;
});
test('표정이 움직이면 기다리고, 편안해지면 열 번 재서 숫자만 저장한다', async () => {
  const calm = on.shot; on.shot = { ...calm, blendshapes: { ...calm.blendshapes, jawOpen: 0.8 } }; await wait(12);
  await els.read.onclick(); await live(1500); assert.match(els.hint.textContent, /편안한 표정/); assert.equal(on.cut, 0);
  on.shot = calm; await live(1200); assert.match(els.hint.textContent, /재는 중/); await live(3500);
  assert.equal(on.cut, 10); assert.equal(els.like.attrs['aria-pressed'], 'true'); assert.equal(els.knobs.hidden, false); assert.match(els.clay.attrs['aria-label'], /닮은/);
  const text = kept.get('clay-me-look'); assert.ok(text.length < 1200, `${text.length}`); assert.doesNotMatch(text, /data:|landmarks|rgba/); assert.equal(saved().on, true);
});
test('닮은 캐릭터도 따라 하고, 화면에 그려진다', () => { run(1500); assert.ok(mean() > 0.08 && mean() < 0.7, `${mean()}`); });
test('머리 모양과 안경을 바꾸면 다시 빚고 저장한다', () => {
  const before = stage.scene.children.length;
  els.k_hair.value = 'long'; els.k_hair.onchange(); els.k_glasses.value = '1'; els.k_glasses.onchange(); els.k_amount.value = '1.5'; els.k_amount.onchange();
  assert.deepEqual([saved().wish.hair, saved().wish.glasses, saved().wish.amount], ['long', true, 1.5]); assert.equal(stage.scene.children.length, before); run(300);
});
test('병아리로 갔다가 돌아오면 바꾼 모습 그대로다', () => {
  els.like.onclick(); assert.equal(els.like.attrs['aria-pressed'], 'false'); assert.equal(saved().on, false); assert.equal(els.mold.hidden, true); run(300);
  els.like.onclick(); assert.equal(els.like.attrs['aria-pressed'], 'true'); assert.equal(els.k_hair.value, 'long'); run(300);
});
test('읽는 중에 카메라를 끄면 멈추고, 저장한 모습은 그대로다', async () => {
  const text = kept.get('clay-me-look'); await els.read.onclick(); await live(800); els.cam.onclick(); assert.equal(els.read.textContent, '내 모습 다시 읽기'); await live(500); assert.equal(kept.get('clay-me-look'), text);
});
test('지우면 병아리로 돌아가고 저장한 숫자도 사라진다', () => { els.erase.onclick(); assert.equal(kept.has('clay-me-look'), false); assert.equal(els.like.attrs['aria-pressed'], 'false'); run(300); });
