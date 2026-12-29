// GNM 서버와 주고받기: 한 장씩만 보내는지, 끊겨도 이어 가는지
import test from 'node:test'; import assert from 'node:assert/strict';
import { createGnm } from '../src/gnm.js';
const make = () => { const sockets = [], states = []; const g = createGnm({ url: 'ws://x', onChange: (s) => states.push(s), snap: async () => 'jpeg', open: () => { const s = { readyState: 0, sent: [], send(d) { this.sent.push(d); }, close() { this.readyState = 3; } }; sockets.push(s); return s; } }); return { g, sockets, states }; };
const up = (s) => { s.readyState = 1; s.onopen(); };

test('답이 오기 전에는 다음 사진을 보내지 않는다', async () => {
  const { g, sockets } = make(); g.start(); await g.send({}, 0); assert.equal(sockets[0].sent.length, 0);
  up(sockets[0]); await g.send({}, 10); await g.send({}, 60); await g.send({}, 900); assert.deepEqual(sockets[0].sent, ['jpeg']);
  sockets[0].onmessage({ data: '{"face":{"matrix":[1],"blendshapes":{"jawOpen":0.5}},"ms":30}' });
  assert.equal(g.take().face.blendshapes.jawOpen, 0.5); assert.equal(g.take(), null); await g.send({}, 950); assert.equal(sockets[0].sent.length, 2); assert.equal(g.info.ms, 30); g.stop();
});
test('얼굴이 없다는 답과 오류 답을 구별한다', () => { const { g, sockets } = make(); g.start(); up(sockets[0]); sockets[0].onmessage({ data: '{"face":null,"ms":5}' }); assert.equal(g.take().face, null); sockets[0].onmessage({ data: '{"error":"문제","ms":5}' }); assert.equal(g.info.error, '문제'); sockets[0].onmessage({ data: '깨진 글' }); g.stop(); });
test('서버가 꺼지면 다시 잇고, 끄면 다시 잇지 않는다', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const { g, sockets, states } = make(); g.start(); up(sockets[0]); sockets[0].onclose({ code: 1006 }); assert.equal(g.info.state, '끊김');
  t.mock.timers.tick(2100); assert.equal(sockets.length, 2); up(sockets[1]); assert.equal(g.info.state, '켜짐'); g.stop(); t.mock.timers.tick(9000); assert.equal(sockets.length, 2); assert.equal(states.at(-1), '꺼짐');
});
