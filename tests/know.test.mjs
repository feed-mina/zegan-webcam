// 얼굴 등록, 이름 부르기, 모르는 사람, 지우기
import test from 'node:test'; import assert from 'node:assert/strict';
import { on, els, wait, live, kept } from './fake-page.mjs';

test('얼굴을 알려 주기 전에는 비교 도구를 받지 않고, 못 받으면 까닭을 말해 준다', async () => {
  on.sample = 'portrait'; els.cam.onclick(); await wait(12); await live(1500); assert.equal(els.who.hidden, true); assert.equal(els.me.textContent, '내 얼굴 알려 주기');
  on.modelOk = false; els.me.onclick(); assert.equal(els.meet.open, true); els.name.value = '하루'; await els.learn.onclick(); assert.match(els.hint.textContent, /인터넷/); assert.equal(kept.size, 0); on.modelOk = true;
});
test('얼굴을 익히면 숫자만 저장하고 이름을 부른다', async () => {
  els.me.onclick(); els.name.value = ' 하루 '; await els.learn.onclick(); await live(1000); assert.match(els.hint.textContent, /익히는 중/); assert.equal(els.me.textContent, '그만 익히기');
  await live(3600); assert.equal(els.me.textContent, '내 얼굴: 하루'); assert.equal(els.bubble.textContent, '하루, 안녕!'); assert.match(els.who.textContent, /알아봤어요: 하루/);
  const saved = JSON.parse([...kept.values()][0]); assert.deepEqual(Object.keys(saved), ['name', 'samples']); assert.equal(saved.samples.length, 8);
});
test('다른 사람이 오면 모르는 얼굴이라 하고, 돌아오면 다시 이름을 부른다', async () => {
  on.sample = 'empty'; await live(3500); on.person = 1; on.sample = 'portrait'; await live(2000); assert.equal(els.bubble.textContent, '누구세요?'); assert.match(els.who.textContent, /모르는/);
  on.sample = 'empty'; await live(3500); on.person = 0; on.sample = 'portrait'; await live(1600); assert.equal(els.bubble.hidden, false); assert.equal(els.bubble.textContent, '하루, 안녕!');
  on.person = 2; await live(12000); assert.match(els.who.textContent, /모르는/); on.person = 0; await live(4000); assert.match(els.who.textContent, /하루/);
});
test('익히는 중에 다른 얼굴이 섞이면 멈추고 앞의 등록은 그대로 둔다', async () => {
  const before = [...kept.values()][0]; els.me.onclick(); await els.learn.onclick(); await live(1200); on.person = 1; await live(2400);
  assert.match(els.hint.textContent, /다른 얼굴/); assert.equal([...kept.values()][0], before); on.person = 0; await live(2000);
});
test('상태 복사에는 이름과 얼굴 숫자가 없다', async () => { await els.copy.onclick(); assert.match(on.copied, /등록함/); assert.doesNotMatch(on.copied, /하루|undefined|NaN/); });
test('등록 지우기를 누르면 저장한 것이 사라진다', async () => { els.me.onclick(); assert.equal(els.forget.hidden, false); els.forget.onclick(); assert.equal(kept.size, 0); assert.equal(els.me.textContent, '내 얼굴 알려 주기'); assert.equal(els.who.hidden, true); els.cam.onclick(); assert.equal(els.me.hidden, true); });
