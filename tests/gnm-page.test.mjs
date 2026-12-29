// GNM 서버로 연 페이지: 표정은 GNM 이, 누구인지는 원래 도구가 맡는다
import test from 'node:test'; import assert from 'node:assert/strict';
process.env.GNM_PAGE = 'light';
const { on, els, wait, live, meter, server, S } = await import('./fake-page.mjs');
const { shot } = await import('./shot.mjs');
const face = (jawOpen) => ({ matrix: S.portrait.face.matrix, blendshapes: { jawOpen, mouthSmileLeft: 0, mouthSmileRight: 0 } });

test('GNM 답으로 표정을 움직이고, 원래 얼굴 읽기는 쉰다', async () => {
  assert.equal(els.gnm.hidden, false); server.face = face(0.5); els.cam.onclick(); await wait(12); await live(1500);
  assert.equal(server.sockets[0].url, 'ws://localhost:8000/ws'); assert.ok(server.frames > 5); const calls = on.faceCalls || 0; await live(1000);
  assert.ok((on.faceCalls || 0) - calls <= 1, `${on.faceCalls - calls}`); assert.equal(meter('jawOpen'), 90); assert.equal(meter('mouthSmile'), 0);
});
test('GNM 이 얼굴이 없다고 하면 자리를 비운 것으로 본다', async () => { server.face = null; await live(1500); assert.match(els.hint.textContent, /안 보여요/); server.face = face(0.05); await live(1500); assert.match(els.hint.textContent, /갸웃/); });
test('GNM 으로 움직이는 동안에도 내 모습은 원래 도구로 읽는다', async () => {
  on.shot = shot('short'); els.webcam.videoWidth = 128; els.webcam.videoHeight = 160; await els.read.onclick(); await live(6000);
  assert.equal(on.cut, 10); assert.equal(els.like.attrs['aria-pressed'], 'true'); els.like.onclick(); on.shot = null; els.webcam.videoWidth = 640; els.webcam.videoHeight = 480;
});
test('GNM 을 끄거나 서버가 끊기면 원래 방법으로 이어 간다', async () => {
  els.gnm.onclick(); await live(1000); assert.ok(meter('mouthSmile') > 80); els.gnm.onclick(); await live(1000); assert.equal(meter('mouthSmile'), 0);
  server.alive = false; server.sockets.at(-1).onclose({ code: 1006 }); await live(1500); assert.ok(meter('mouthSmile') > 80);
  await els.copy.onclick(); assert.match(on.copied, /GNM: light, 끊김/); assert.doesNotMatch(on.copied, /undefined|NaN/); els.cam.onclick();
});
