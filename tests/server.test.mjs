// VPS 서버: 비밀번호 없이는 아무것도 볼 수 없는지, 여러 번 틀리면 잠그는지, 받은 방을 다듬은 뒤 처음 파일을 지우는지, 실패해도 지난 방이 남는지 본다
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { createServer } from '../server.mjs';
const password = ['test', 'only', 'door', 'word'].join('-'), box = fs.mkdtempSync(path.join(os.tmpdir(), 'serve-')); let seen = null, fail = false, clock = 1e12, gate = Promise.resolve();
const polish = async (file, out, o) => { seen = { file, o, body: fs.readFileSync(file, 'utf8') }; await gate; if (fail) throw new Error('점이 모자라요'); fs.mkdirSync(out); for (const n of ['room.ply', 'room.json', 'room.png']) fs.writeFileSync(path.join(out, n), n + seen.body); return '방 크기: 3m'; };
const server = createServer({ password, rooms: path.join(box, 'rooms'), models: path.join(box, 'models'), polish, most: 1000, hold: 2, page: async (f) => 'page ' + f, now: () => clock }); await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`; test.after(() => { server.close(); server.closeAllConnections(); fs.rmSync(box, { recursive: true, force: true }); });
const call = (at, o = {}) => fetch(base + at, { redirect: 'manual', ...o, headers: { Origin: base, ...o.headers } }), login = (word, ip = '1.1.1.1') => call('/login', { method: 'POST', body: new URLSearchParams({ password: word }), headers: { 'X-Forwarded-For': ip } });
const done = async (h) => { for (let i = 0; i < 100; i++) { const s = await (await call('/scan/status', h)).json(); if (s.state !== 'working') return s; await new Promise((ok) => setTimeout(ok, 10)); } };

test('짧은 비밀번호로는 켜지지 않는다', () => { assert.throws(() => createServer({ password: 'short' })); assert.throws(() => createServer({})); });
test('비밀번호 없이는 화면, 캐릭터, 방 파일, 보내기가 모두 막힌다', async () => {
  for (const at of ['/scan/room.json', '/scan/room.ply', '/scan/room.png', '/scan/status', '/model/person.vrm', '/model/me.vrm', '/x']) assert.equal((await call(at)).status, 401, at);
  for (const at of ['/', '/room', '/phone']) { const t = await (await call(at)).text(); assert.match(t, /type="password"/); assert.doesNotMatch(t, /page src|내 방 찍기/); }
  assert.equal((await call('/scan/upload?kind=ply', { method: 'POST', body: 'x' })).status, 401); assert.equal((await call('/scan/room', { method: 'DELETE' })).status, 401); assert.equal((await call('/scan/status', { headers: { Cookie: 'pass=abc' } })).status, 401);
});
test('다섯 번 틀리면 그 사람만 잠그고, 시간이 지나면 풀린다', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await login('wrong', '9.9.9.9')).status, 401); assert.equal((await login(password, '9.9.9.9')).status, 429); assert.equal((await login(password, '8.8.8.8')).status, 303); clock += 6 * 60_000; assert.equal((await login(password, '9.9.9.9')).status, 303);
});
test('로그인하면 열리고, 다른 사이트의 부탁은 막고, 나가면 다시 잠긴다', async () => {
  const r = await login(password), c = r.headers.get('set-cookie'); assert.match(c, /HttpOnly; Secure; SameSite=Strict/); const h = { headers: { Cookie: c.split(';')[0] } };
  assert.match(await (await call('/', h)).text(), /내 방 찍기/); assert.equal(await (await call('/room?x=1', h)).text(), 'page src/room'); assert.equal((await call('/model/person.vrm', h)).status, 404); assert.equal((await call('/../package.json', h)).status, 404);
  assert.equal((await call('/scan/room', { method: 'DELETE', headers: { ...h.headers, Origin: 'https://evil.example' } })).status, 403); assert.equal((await call('/logout', { ...h, method: 'POST' })).status, 303); assert.equal((await call('/scan/status', h)).status, 401);
});
test('받은 방을 다듬어 바꾸고, 처음 파일은 지우고, 실패하면 지난 방을 남긴다', async () => {
  const h = { headers: { Cookie: (await login(password)).headers.get('set-cookie').split(';')[0] } }, post = (q, body) => call('/scan/upload?' + q, { ...h, method: 'POST', body });
  assert.equal((await post('kind=exe', 'x')).status, 400); assert.equal((await post('kind=ply', 'x'.repeat(1001))).status, 413); let open; gate = new Promise((ok) => { open = ok; });
  assert.equal((await post('kind=ply&up=y&ceiling=2.4', 'AAA')).status, 202); assert.equal((await post('kind=ply', 'B')).status, 409); open(); assert.deepEqual(await done(h), { state: 'done', text: '방 크기: 3m' });
  assert.deepEqual(seen.o, { up: 'y', ceiling: 2.4 }); assert.equal(fs.existsSync(path.dirname(seen.file)), false); assert.equal(await (await call('/scan/room.json', h)).text(), 'room.jsonAAA');
  fail = true; assert.equal((await post('kind=spz&up=;rm&ceiling=99', 'C')).status, 202); assert.deepEqual(await done(h), { state: 'failed', text: '점이 모자라요' }); assert.deepEqual(seen.o, { up: undefined, ceiling: undefined }); assert.equal(fs.existsSync(path.dirname(seen.file)), false); assert.equal(await (await call('/scan/room.json', h)).text(), 'room.jsonAAA');
  assert.equal((await call('/scan/room', { ...h, method: 'DELETE' })).status, 200); assert.equal((await call('/scan/room.json', h)).status, 404); fail = false;
});
test('새로 찍으면 쓰던 방을 보관하고, 고르면 서로 바뀌고, 정한 개수가 넘으면 오래된 것부터 지운다', async () => {
  const h = { headers: { Cookie: (await login(password)).headers.get('set-cookie').split(';')[0] } }, now = async () => (await call('/scan/room.json', h)).text(), rooms = async () => (await (await call('/scan/rooms', h)).json()).rooms, shoot = async (body) => { assert.equal((await call('/scan/upload?kind=ply', { ...h, method: 'POST', body })).status, 202); assert.equal((await done(h)).state, 'done'); await new Promise((ok) => setTimeout(ok, 15)); };
  assert.deepEqual(await rooms(), []); await shoot('A'); assert.deepEqual((await rooms()).map((r) => r.current), [true]); await shoot('B'); let all = await rooms(); assert.equal(all.length, 2); assert.equal(await now(), 'room.jsonB'); const a = all[1]; assert.equal(await (await call(`/scan/rooms/${a.id}.png`, h)).text(), 'room.pngA');
  assert.equal((await call('/scan/rooms/' + a.id, { ...h, method: 'POST' })).status, 200); assert.equal(await now(), 'room.jsonA'); all = await rooms(); assert.equal(all.length, 2); assert.equal(all[0].at, a.at); assert.equal(await (await call(`/scan/rooms/${all[1].id}.png`, h)).text(), 'room.pngB');
  assert.equal((await call('/scan/rooms/' + all[1].id, { ...h, method: 'DELETE' })).status, 200); assert.equal((await rooms()).length, 1); await shoot('C'); await shoot('D'); await shoot('E'); all = await rooms(); assert.equal(all.length, 3); assert.equal((await call(`/scan/rooms/${a.id}.png`, h)).status, 404); assert.equal(await (await call(`/scan/rooms/${all[2].id}.png`, h)).text(), 'room.pngC');
  for (const at of ['/scan/rooms', `/scan/rooms/${all[1].id}.png`]) assert.equal((await call(at)).status, 401); assert.equal((await call('/scan/rooms/' + all[1].id, { method: 'DELETE' })).status, 401); assert.equal((await call('/scan/rooms/5', { ...h, method: 'POST' })).status, 404); assert.equal((await call('/scan/rooms/..%2f..', { ...h, method: 'DELETE' })).status, 405); assert.equal(await now(), 'room.jsonE');
  assert.equal((await call('/scan/room', { ...h, method: 'DELETE' })).status, 200); assert.deepEqual(await rooms(), []); assert.equal(fs.existsSync(path.join(box, 'rooms/old')), false);
});
