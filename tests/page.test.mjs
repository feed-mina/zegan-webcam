// 단추, 카메라 오류, 표정 전달
import test from 'node:test'; import assert from 'node:assert/strict';
import { on, els, wait, run, mean, meter, stage } from './fake-page.mjs';

test('3D 화면이 뜨고, 움직임 줄이기 설정에서도 움직인다', () => { assert.ok(stage, els.note.textContent); const f = stage.clock.frame; run(1000); assert.ok(stage.clock.frame - f >= 11); assert.ok(mean() > 0.12 && mean() < 0.7, `${mean()}`); });
test('시범 보기 12초가 오류 없이 돈다', () => { els.demo.onclick(); run(12500); assert.equal(els.demo.attrs['aria-pressed'], 'true'); els.demo.onclick(); });
test('카메라를 막으면 할 일을 알려 주고 원래대로 돌아온다', async () => { on.camera = 'NotAllowedError'; els.cam.onclick(); await wait(); assert.match(els.hint.textContent, /허용/); assert.equal(els.cam.textContent, '웹캠 켜기'); on.camera = 'NotReadableError'; els.cam.onclick(); await wait(); assert.match(els.hint.textContent, /다른 프로그램/); on.camera = 'ok'; });
test('그래픽 칩이 안 되면 보통 칩으로 켜고, 표정을 읽어 따라 하고 반긴다', async () => { on.gpu = false; els.cam.onclick(); await wait(12); run(300); assert.equal(els.bubble.hidden, false); run(1500); await wait(); run(1500); assert.match(els.hint.textContent, /갸웃/); assert.ok(meter('mouthSmile') > 80); assert.ok(on.poseCalls > 5); assert.equal(els.bubble.hidden, true); });
test('자리를 비우면 알려 주고, 돌아오면 다시 반긴다', () => { on.sample = 'empty'; run(3500); assert.match(els.hint.textContent, /안 보여요/); on.sample = 'hands'; run(400); assert.equal(els.bubble.hidden, false); run(2500); assert.match(els.hint.textContent, /갸웃/); });
test('팔 끄기를 누르면 몸 인식을 쉬고, 다시 켜면 이어 간다', () => { els.arms.onclick(); run(200); const n = on.poseCalls; run(1000); assert.equal(on.poseCalls, n); els.arms.onclick(); run(1000); assert.ok(on.poseCalls > n); });
test('표정 막대는 웹캠을 켠 동안에만 단추가 있고, 그 단추를 켤 때만 나온다', () => { assert.equal(els.bars.hidden, false); assert.notEqual(els.side.dataset.bars, '1'); els.bars.onclick(); assert.deepEqual([els.bars.attrs['aria-pressed'], els.side.dataset.bars], ['true', '1']); run(200); assert.ok(meter('mouthSmile') >= 0, '숨겨도 값은 이어 받는다'); els.bars.onclick(); assert.deepEqual([els.bars.attrs['aria-pressed'], els.side.dataset.bars], ['false', '0']); });
test('상태 복사에는 얼굴 숫자가 없고 필요한 것만 있다', async () => { await els.copy.onclick(); assert.match(on.copied, /보통|CPU/); assert.doesNotMatch(on.copied, /matrix|blendshape|undefined|NaN/); });
test('끄면 카메라도 꺼진다', () => { const n = on.stopped; els.cam.onclick(); assert.ok(on.stopped > n); assert.equal(els.webcam.srcObject, null); assert.equal(els.cam.textContent, '웹캠 켜기'); assert.equal(els.bars.hidden, true, '표정 막대 단추도 함께 숨는다'); run(500); });
test('켜는 도중에 꺼도 카메라가 남지 않는다', async () => { const n = on.stopped; els.cam.onclick(); els.cam.onclick(); await wait(12); assert.ok(on.stopped > n); assert.equal(els.webcam.srcObject, null); assert.equal(els.cam.textContent, '웹캠 켜기'); });
