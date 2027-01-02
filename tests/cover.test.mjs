// 방 화면에서 단추와 글이 방을 얼마나 덮는지 진짜 크롬(또는 엣지)으로 잰다. 가짜 브라우저로는 크기와 자리를 알 수 없어서, 컴퓨터에 깔린 브라우저를 창 없이 띄워 쓴다.
// 기준: 658×585 창에서 웹캠을 켰을 때 늘 보이는 단추는 다섯 개(메뉴, 웹캠, 나, 방, 방송)이고, 단추와 글이 덮는 넓이는 15% 아래다.
// 손을 떼고 5초가 지나면 단추는 하나도 남지 않고, 웹캠이 켜져 있다는 표시만 남아 덮는 넓이가 1% 안팎이 된다. 움직이면 바로 돌아온다.
// 방 안의 물건(창문, 모니터)을 누르면 아래 단추와 같은 곳이 열리는지, 꾸미기 화면에서 다른 단추가 모두 숨는지도 여기서 진짜로 눌러 본다.
// 브라우저를 찾지 못하면 이 시험은 건너뛴다 (서버처럼 브라우저가 없는 곳). 다른 자리에 깔려 있으면 CHROME_PATH 로 알려 준다: CHROME_PATH="C:\...\chrome.exe" npm test
// 웹캠은 켜지 않는다. 웹캠을 켰을 때의 겉모습(오른쪽 위 그림, 빨간 점, 단추 이름)만 화면이 내놓은 손잡이(__room.setCam)로 만든다.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path';
import { browser, launch, nap, tinyRoom } from './browser.mjs'; import { make } from '../build.mjs'; import { HINTS } from '../src/hints.js'; import { TOGETHER } from '../src/people/panel.js'; import { STEPS, THINGS } from '../src/room/ui.js'; import { PARTS } from '../src/room/themes.js'; import { inWay } from '../src/room/plan.js';

/**
 * 덮는 넓이를 재는 함수. "3D 방 UI·UX 고도화 가이드"의 기술 메모에 있는 것 그대로라서, 가이드의 숫자(고치기 전 13개 41.4%)와 바로 견줄 수 있다.
 * 화면을 4px 칸으로 나눠, 누를 수 있는 것과 바탕색이 있는 것, 그림, 글자가 차지한 칸을 센다. 3D 그림판(#view)은 세지 않는다. 브라우저 안에서 돈다.
 */
/* eslint-disable no-undef */
function cover(main = '#view', step = 4) {
  const W = innerWidth, H = innerHeight, C = Math.ceil(W / step), R = Math.ceil(H / step), map = new Uint8Array(C * R), view = document.querySelector(main);
  const fill = (r) => { for (let y = Math.max(0, Math.floor(r.top / step)); y < Math.min(R, Math.ceil(r.bottom / step)); y++) for (let x = Math.max(0, Math.floor(r.left / step)); x < Math.min(C, Math.ceil(r.right / step)); x++) map[y * C + x] = 1; };
  const shown = (e) => { for (; e && e !== document; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05) return false; } return true; };
  const painted = (s) => { const a = /(?:\/\s*|rgba\([^)]*,\s*)([\d.]+)(%?)\s*\)/.exec(s.backgroundColor); return s.backgroundImage !== 'none' || (s.backgroundColor !== 'transparent' && (!a || +a[1] / (a[2] ? 100 : 1) > 0.05)); };
  let buttons = 0;
  for (const e of document.body.querySelectorAll('*')) {
    if (e === view || e.contains(view) || /^(SCRIPT|STYLE|OPTION)$/.test(e.tagName) || !shown(e)) continue;
    const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.right <= 0 || r.bottom <= 0 || r.left >= W || r.top >= H) continue;
    const press = e.matches('button, input:not([type=hidden]), select, textarea, summary'); if (press) buttons++;
    if (press || (r.width * r.height < W * H * 0.85 && (painted(getComputedStyle(e)) || /^(IMG|VIDEO|CANVAS|METER|PROGRESS)$/.test(e.tagName)))) fill(r);
    for (const n of e.childNodes) if (n.nodeType === 3 && n.data.trim()) { const q = document.createRange(); q.selectNodeContents(n); for (const b of q.getClientRects()) fill(b); }
  }
  return { buttons, cover: +(map.reduce((a, b) => a + b, 0) / map.length * 100).toFixed(1) };
}
/** 지금 보이는, 누를 수 있는 것들: 이름표와 크기. 글 속의 작은 링크(출처 주소)는 단추가 아니라서 뺀다 */
function pressable() {
  const shown = (e) => { for (let n = e; n && n !== document; n = n.parentElement) { const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden') return false; } return !e.closest('details:not([open])') || e.tagName === 'SUMMARY'; };
  return [...document.querySelectorAll('button, summary, select, input, a.item, a.card')].filter(shown).map((e) => { const r = e.getBoundingClientRect(); return { id: e.id || e.textContent.trim().slice(0, 12), w: Math.round(r.width), h: Math.round(r.height) }; }).filter((x) => x.w > 0 && x.h > 0);
}
/** 화면의 그 자리에서 맨 위에 있는 것이 이 이름표의 것인가 (다른 것에 가려지지 않았나). 눌리지 않게 해 둔 것(말풍선, 빨간 점)도 찾도록 재는 동안만 눌리게 한다 */
function onTop(id) { const e = document.getElementById(id), r = e.getBoundingClientRect(), was = e.style.pointerEvents; e.style.pointerEvents = 'auto'; const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); e.style.pointerEvents = was; return r.width > 0 && !!top && (top === e || e.contains(top)); }
/* eslint-enable no-undef */

test('방 화면: 늘 보이는 단추는 다섯 개이고, 658×585 창에서 웹캠을 켜도 단추와 글이 방의 15%를 넘게 덮지 않는다. 손을 떼면 5초 뒤 단추가 숨는다. 방 안의 창문과 모니터도 단추이고, 꾸미기 화면에서는 가구 도구만 남는다', { timeout: 600_000 }, async (t) => {
  const exe = browser(); if (!exe) return t.skip('크롬이나 엣지를 찾지 못해서 건너뛰어요. 다른 자리에 깔려 있으면 CHROME_PATH 로 알려 주세요');
  // 화면을 내주는 작은 서버: 내 컴퓨터에서 켰을 때처럼 방송 프로그램은 있다고 답하고(방송 단추가 보인다), 캐릭터 파일은 없다. 찍어 둔 방은 맨 끝의 꾸미기 화면을 볼 때만 내준다(mine)
  const tiny = tinyRoom(), kept = { mine: false, things: null, puts: 0 }, json = (res, body) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(typeof body === 'string' ? body : JSON.stringify(body)); };
  const page = await make('src/room'), server = http.createServer((req, res) => {
    const at = req.url.split('?')[0]; if (at === '/room') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(page); } if (at === '/live/status') return json(res, { ready: false, where: 'home', hasKey: false, state: 'off' });
    if (kept.mine && at === '/scan/room.json') return json(res, tiny.info); if (kept.mine && at === '/scan/room.ply') { res.writeHead(200, { 'Content-Type': 'application/octet-stream' }); return res.end(tiny.ply); }
    if (kept.mine && at === '/scan/things' && req.method === 'PUT') { let body = ''; req.setEncoding('utf8'); req.on('data', (d) => { body += d; }); return req.on('end', () => { kept.things = body; kept.puts++; json(res, {}); }); }
    if (kept.mine && at === '/scan/things' && kept.things) return json(res, kept.things); res.writeHead(404); res.end();
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'cover-')), chrome = launch(exe, folder), wrong = [];
  try {
    // 브라우저가 창 없이 뜨지 않거나 말을 받지 않는 곳에서는 잴 수 없으므로 건너뛴다
    const first = await Promise.race([chrome.send('Target.createTarget', { url: 'about:blank' }), nap(30_000).then(() => { throw new Error('30초 동안 답이 없어요'); })]).catch((e) => e); if (first instanceof Error) return t.skip('브라우저를 창 없이 띄우지 못해서 건너뛰어요: ' + first.message);
    const { sessionId } = await chrome.send('Target.attachToTarget', { targetId: first.targetId, flatten: true }), say = (method, params) => chrome.send(method, params, sessionId);
    chrome.hear((m) => { if (m.method === 'Runtime.exceptionThrown') wrong.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); });
    const run = async (code) => { const r = await say('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    const size = async (width, height) => { await say('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await nap(1200); };
    const measure = () => run(`(${cover})()`), shown = () => run(`(${pressable})()`), open = () => run(`[...document.querySelectorAll('.drawer')].filter((e) => !e.hidden).map((e) => e.id)`), top = (id) => run(`(${onTop})(${JSON.stringify(id)})`);
    /** 진짜로 누른다: 그 자리에 다른 것이 덮여 있으면 눌리지 않는다 */
    const tapAt = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await say('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); await nap(350); };
    const tap = async (id) => { const r = await run(`(() => { const r = document.getElementById(${JSON.stringify(id)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; })()`); assert.ok(r.w > 0, id + ' 가 보이지 않는다'); await tapAt(r.x, r.y); };
    const key = async (name, code, at = name) => { for (const type of ['keyDown', 'keyUp']) await say('Input.dispatchKeyEvent', { type, key: name, code: at, windowsVirtualKeyCode: code }); await nap(350); };
    /** 마우스를 움직인다: 단추가 숨어 있었으면 돌아오고, 5초를 처음부터 다시 센다. 부를 때마다 자리를 조금 바꾼다 */
    let moved = 0; const stir = async (x = 300, y = 240) => { moved++; await say('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + moved % 5, y }); await nap(120); };
    const resting = () => run(`document.body.classList.contains('rest')`), look = (id) => run(`(() => { const s = getComputedStyle(document.getElementById(${JSON.stringify(id)})); return { opacity: +s.opacity, visibility: s.visibility, display: s.display, time: s.transitionDuration }; })()`);
    /** 단추가 숨고 스르르가 끝날 때까지 기다린 뒤 잰다 */
    const settle = async (most) => { let m = null; for (let i = 0; i < 80; i++) { await nap(250); if (await resting()) { m = await measure(); if (m.buttons === 0 && m.cover <= most) break; } } return m; };
    // 처음 온 날에만 나오는 세 걸음 안내는 맨 끝에서 따로 본다. 그 앞에서는 다녀간 적이 있는 브라우저로 잰다
    await say('Runtime.enable'); await say('Page.enable'); const old = await say('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.getItem('room-first') || localStorage.setItem('room-first', '2000-01-01'); } catch {}` });
    const arrive = async () => { let ok = false; for (let i = 0; i < 480 && !ok; i++) { await nap(250); ok = await run(`!!globalThis.__room && !!document.getElementById('msg') && document.getElementById('msg').hidden`).catch(() => false); } return ok; };
    await size(658, 585); await say('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/room` });
    // 방이 다 열릴 때까지 기다린다. 이 브라우저가 3D 를 그리지 못하면(그래픽 기능이 꺼진 곳) 잴 수 없으므로 건너뛴다
    let ready = false; for (let i = 0; i < 480 && !ready; i++) { await nap(250); ready = await run(`!!globalThis.__room && !!document.getElementById('msg') && document.getElementById('msg').hidden`).catch(() => false); if (!ready && wrong.some((w) => /WebGL/i.test(w))) return t.skip('이 브라우저는 3D 를 그리지 못해서 건너뛰어요: ' + wrong[0].split('\n')[0]); }
    assert.ok(ready, '방 화면이 열리지 않았다. ' + wrong.join(' / ')); await nap(800);

    // 1. 웹캠을 켜기 전: 늘 보이는 것은 메뉴와 아래 네 개뿐이다
    const names = async () => (await shown()).map((b) => b.id); assert.deepEqual(await names(), ['menu', 'cam', 'open_me', 'open_room', 'golive']); const off = await measure(); assert.equal(off.buttons, 5); assert.ok(off.cover < 15, JSON.stringify(off));
    assert.equal(await run(`document.getElementById('menu').textContent.trim()`), '메뉴'); assert.equal(await run(`document.getElementById('cam_name').textContent`), '웹캠 켜기');
    // 2. 웹캠을 켰을 때 (가이드의 기준): 오른쪽 위에 웹캠 그림과 빨간 점이 생기고, 캐릭터가 하는 말이 바뀐다
    await run(`(globalThis.__room.setCam(true), globalThis.__room.note(${JSON.stringify(HINTS.tracking)}, 600000))`); await nap(800);
    const on = await measure(); assert.deepEqual(await names(), ['menu', 'cam', 'open_me', 'open_room', 'golive']); assert.equal(on.buttons, 5); assert.ok(on.cover < 15, '658×585, 웹캠 켬: ' + JSON.stringify(on)); assert.equal(await run(`document.getElementById('cam_name').textContent`), '웹캠 끄기');
    for (const id of ['webcam', 'camdot', 'menu', 'hint']) assert.ok(await top(id), id + ' 가 보이지 않거나 가려졌다');
    // 둘이 나와 있을 때의 안내는 4초 뒤에 거둔다. 그동안에도 15%를 넘지 않는다
    await run(`(document.getElementById('pair_note').textContent = ${JSON.stringify(TOGETHER)}, document.getElementById('pair').hidden = false)`); await nap(500); const both = await measure(); assert.ok(both.cover < 15, '둘이 나옴: ' + JSON.stringify(both)); const told = () => run(`getComputedStyle(document.getElementById('pair')).visibility`);
    assert.equal(await told(), 'visible'); for (let i = 0; i < 40 && await told() !== 'hidden'; i++) await nap(250); assert.equal(await told(), 'hidden', '"함께 나왔어요"가 사라지지 않는다'); await stir(); await run(`document.getElementById('pair').hidden = true`);
    // 가장 긴 알림이 떠도 크게 늘지 않는다 (글꼴에 따라 조금 다르므로 여유를 둔다)
    const longest = [...Object.values(HINTS), '몸이 잘 안 보여서 비율을 못 쟀어요. "몸도 따라 하기"를 켜고 어깨와 골반이 보이게 서 주세요.'].sort((a, b) => b.length - a.length)[0]; await run(`globalThis.__room.note(${JSON.stringify(longest)}, 600000)`); await nap(600);
    const long = await measure(); assert.equal(long.buttons, 5); assert.ok(long.cover < 16.5, '긴 알림: ' + JSON.stringify(long)); assert.ok(await top('hint'), '알림이 가려졌다'); await run(`globalThis.__room.note(${JSON.stringify(HINTS.tracking)}, 600000)`);
    // 3. 단추는 44×44 보다 작지 않다: 늘 보이는 것과 서랍 안의 것 모두
    const small = async (where) => { const bad = (await shown()).filter((b) => b.w < 44 || b.h < 44); assert.deepEqual(bad, [], where + ' 에 작은 단추가 있다'); }; await small('처음 화면');
    // 4. 서랍은 한 번에 하나만 열린다. 열려 있는 동안 아래 단추 줄은 비켜 주고, 웹캠이 켜져 있다는 표시는 가려지지 않는다
    await tap('menu'); assert.deepEqual(await open(), ['drawer_menu']); await small('메뉴'); assert.equal(await run(`getComputedStyle(document.getElementById('dock')).display`), 'none'); assert.ok(await top('webcam'));
    await tap('go_set'); assert.deepEqual(await open(), ['drawer_set']); await small('설정'); assert.ok(await run(`document.getElementById('drawer_set').textContent.includes('3D model: anime-body (Model Data Terms 1.1) https://github.com/aigamedev916/anime-body')`), '출처 글은 설정 안에 있다');
    const fits = await run(`(() => { const d = document.getElementById('drawer_set').getBoundingClientRect(); return [...document.querySelectorAll('#drawer_set a')].every((a) => [...a.getClientRects()].every((r) => r.left >= d.left && r.right <= d.right)); })()`); assert.ok(fits, '출처 주소가 서랍 밖으로 넘친다');
    await key('Escape', 27); assert.deepEqual(await open(), []); assert.equal(await run(`document.activeElement.id`), 'menu', 'Esc 로 닫으면 열었던 단추로 돌아간다'); assert.equal(await run(`getComputedStyle(document.getElementById('dock')).display`), 'flex');
    await tap('open_me'); assert.deepEqual(await open(), ['drawer_me']); await small('나'); for (const id of ['webcam', 'camdot']) assert.ok(await top(id), '서랍이 ' + id + ' 를 가렸다');
    await tapAt(60, 300); assert.deepEqual(await open(), [], '방을 누르면 서랍이 닫힌다');
    await tap('open_room'); assert.deepEqual(await open(), ['drawer_room']); await small('방'); assert.deepEqual(await run(`[...document.getElementById('themes').children].map((b) => b.id)`), ['theme-cozy', 'theme-neon', 'theme-forest', 'theme-wizard']);
    await tap('theme-neon'); assert.equal(await run(`document.getElementById('theme-neon').getAttribute('aria-pressed')`), 'true'); assert.match(await run(`document.getElementById('mood').textContent`), /^네온 밤 · /, '방을 바꾸면 이름을 잠깐 보여 준다'); await tap('theme-cozy'); await tap('x_room'); assert.deepEqual(await open(), []);
    // 방 이름은 2초 뒤에 사라진다. 사라진 뒤에 다음 것을 잰다
    for (let i = 0; i < 40 && await run(`getComputedStyle(document.getElementById('mood')).visibility`) !== 'hidden'; i++) await nap(250); assert.equal(await run(`getComputedStyle(document.getElementById('mood')).visibility`), 'hidden', '방 이름이 사라지지 않는다');
    // 5. 핸드폰 크기: 서랍은 아래에서 화면 반까지만 올라오고, 웹캠 표시는 그대로 보인다. 넓은 화면에서는 훨씬 덜 덮는다
    await size(390, 844); await stir(200, 300); const phone = await measure(); assert.equal(phone.buttons, 5); assert.ok(phone.cover < 17, '390×844: ' + JSON.stringify(phone)); await small('핸드폰 크기');
    await tap('open_room'); const sheet = await run(`(() => { const r = document.getElementById('drawer_room').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; })()`); assert.ok(sheet.top >= 844 / 2 - 1 && sheet.bottom <= 844 && sheet.left >= 0 && sheet.right <= 390, JSON.stringify(sheet)); for (const id of ['webcam', 'menu']) assert.ok(await top(id), id); await tap('x_room');
    await size(1440, 810); await stir(); const wide = await measure(); assert.equal(wide.buttons, 5); assert.ok(wide.cover < 6, '1440×810: ' + JSON.stringify(wide));
    // 방송 칸: 서랍을 열어도 방송에 나가는 그림을 가리지 않는다. 둘이 나와 있을 때 한 사람이 서랍 뒤에 숨지 않게 한다. 넓은 창에서는 방송 시작과 잠깐 가리기도 가리지 않는다
    for (const [width, height, other] of [[1440, 810, ['live_go', 'live_cover']], [658, 585, []], [390, 844, []]]) {
      await size(width, height); await stir(200, 300); await tap('golive'); await nap(1500); assert.ok(await run(`document.body.classList.contains('live')`), '방송 칸이 열리지 않았다');
      for (const id of ['menu', 'open_me', 'open_room']) {
        await tap(id); const [name] = await open(); assert.ok(name, id); const over = await run(`(() => { const box = (i) => document.getElementById(i).getBoundingClientRect(), d = box(${JSON.stringify(name)}); return ${JSON.stringify(['view', ...other])}.filter((i) => { const r = box(i); return Math.min(r.right, d.right) - Math.max(r.left, d.left) > 1 && Math.min(r.bottom, d.bottom) - Math.max(r.top, d.top) > 1; }); })()`);
        assert.deepEqual(over, [], `${width}×${height} 방송 칸에서 ${name} 이 가린 것`); await key('Escape', 27); assert.deepEqual(await open(), []);
      }
      await tap('live_close'); await nap(800);
    }
    // 6. 손을 떼고 5초 뒤 (가이드 2단계의 기준): 단추는 하나도 남지 않고, 웹캠이 켜져 있다는 표시만 남는다. 움직이면 바로 돌아온다
    await size(658, 585); await run(`globalThis.__room.note('', 0)`); await stir(); assert.equal(await resting(), false); const began = Date.now(), calm = await settle(1.5);
    assert.ok(calm && calm.buttons === 0 && calm.cover <= 1.5, '658×585, 손을 뗀 뒤: ' + JSON.stringify(calm)); assert.ok(Date.now() - began >= 4500, '5초가 되기 전에 숨었다');
    const mark = await look('camrest'); assert.deepEqual([mark.opacity, mark.visibility, mark.display], [1, 'visible', 'flex'], '웹캠이 켜져 있다는 표시는 남는다'); assert.equal(await run(`document.getElementById('camrest').textContent`), '웹캠 켜짐'); assert.ok(await top('camrest'), '웹캠 켜짐 표시가 가려졌다');
    for (const id of ['menu', 'dock', 'webcam', 'camdot']) { const l = await look(id); assert.equal(l.opacity, 0, id + ' 가 숨지 않았다'); assert.equal(l.time, '0.45s', id + ' 는 스르르 숨는다'); assert.notEqual(l.display, 'none', id); }
    await stir(); const back = await measure(); assert.equal(back.buttons, 5, '움직이면 바로 돌아온다'); assert.equal((await look('menu')).opacity, 1); assert.equal((await look('camrest')).opacity, 0);
    // 숨은 단추는 눌리지 않는다: 마우스를 "방" 단추 위에 둔 채 숨은 뒤 제자리에서 누르면 단추만 돌아오고, 한 번 더 눌러야 서랍이 열린다
    const spot = await run(`(() => { const r = document.getElementById('open_room').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`); await say('Input.dispatchMouseEvent', { type: 'mouseMoved', x: spot.x, y: spot.y });
    assert.ok(await settle(1.5), '단추 위에 마우스를 두어도 5초 뒤에는 숨는다'); await tapAt(spot.x, spot.y); assert.deepEqual(await open(), [], '보이지 않던 단추가 눌렸다'); assert.equal(await resting(), false);
    await tapAt(spot.x, spot.y); assert.deepEqual(await open(), ['drawer_room']);
    // 서랍이 열려 있는 동안에는 숨기지 않는다
    await nap(5600); assert.equal(await resting(), false, '서랍이 열려 있는데 숨었다'); assert.equal((await measure()).buttons > 0, true); await key('Escape', 27); assert.deepEqual(await open(), []);
    // 자판: Tab 을 누르면 돌아오고 다음 단추로 간다. H 는 움직여도 숨긴 채로 두고(화면만 보기), 다시 H 를 누르면 돌아온다
    assert.ok(await settle(1.5)); await key('Tab', 9); assert.equal(await resting(), false, 'Tab 으로 돌아오지 않는다'); assert.equal(await run(`document.activeElement.id`), 'golive');
    await key('h', 72, 'KeyH'); assert.deepEqual(await run(`[document.body.classList.contains('rest'), globalThis.__room.rest.bare]`), [true, true]); assert.match(await run(`document.getElementById('mood').textContent`), /H 를 누르면/, '돌아오는 법을 알려 준다');
    await stir(); await stir(); assert.equal(await resting(), true, '화면만 보기에서는 움직여도 나오지 않는다');
    // 움직임 줄이기를 켠 사람에게는 스르르 없이 바로 바뀐다
    await say('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); for (const id of ['menu', 'dock', 'webcam', 'camrest']) assert.equal((await look(id)).time, '0s', id); await say('Emulation.setEmulatedMedia', { features: [] });
    // 핸드폰 크기와 넓은 화면에서도 남는 것은 표시 하나뿐이다 (방 이름 자리에 뜬 안내가 사라진 뒤에 잰다)
    await size(390, 844); await nap(1400); const calmPhone = await measure(); await size(1440, 810); const calmWide = await measure(); assert.ok(calmPhone.buttons === 0 && calmPhone.cover <= 1.5, '390×844, 손을 뗀 뒤: ' + JSON.stringify(calmPhone)); assert.ok(calmWide.buttons === 0 && calmWide.cover <= 0.6, '1440×810, 손을 뗀 뒤: ' + JSON.stringify(calmWide));
    await size(658, 585); await key('h', 72, 'KeyH'); assert.deepEqual(await run(`[document.body.classList.contains('rest'), globalThis.__room.rest.bare]`), [false, false], 'H 를 다시 누르면 돌아온다'); assert.equal((await measure()).buttons, 5);
    // 웹캠을 끄면 표시도 남지 않는다
    await run(`globalThis.__room.setCam(false)`); await key('h', 72, 'KeyH');
    // 타이머와 CSS 전환이 끝날 때까지 실제 화면을 기다린다. 느린 CI에서 고정 대기 시간만으로 재면 안내가 사라지는 중에 잴 수 있다.
    const dark = await settle(0); assert.ok(dark, '화면만 보기 상태에 들어가지 못했다'); assert.deepEqual([dark.buttons, dark.cover], [0, 0], '웹캠을 껐는데 남은 것이 있다: ' + JSON.stringify(dark)); await key('h', 72, 'KeyH');
    // 7. 처음 온 날: 세 걸음을 말풍선으로 알려 주고, 눌러야 할 단추를 가리킨다. 캐릭터 파일이 없는 곳이라 첫 걸음은 "나"이다. 다음 날부터는 알려 주지 않는다
    await say('Page.removeScriptToEvaluateOnNewDocument', { identifier: old.identifier }); await run(`localStorage.clear()`); await say('Page.reload'); await nap(500); assert.ok(await arrive(), '다시 열리지 않았다'); await nap(1500);
    assert.equal(await run(`document.getElementById('hint').textContent`), STEPS[0].solo); assert.deepEqual(await run(`[...document.querySelectorAll('.nudge')].map((e) => e.id)`), [STEPS[0].soloAt]); assert.match(await run(`localStorage.getItem('room-first')`), /^\d{4}-\d{2}-\d{2}$/); assert.equal((await measure()).buttons, 5);
    assert.notEqual(await run(`getComputedStyle(document.getElementById('open_me')).animationName`), 'none', '가리키는 단추는 깜박인다');
    await tap('open_room'); assert.equal(await run(`document.querySelectorAll('.nudge').length`), 0, '서랍을 열면 끼어들지 않는다'); await tap('theme-forest'); assert.equal(await run(`localStorage.getItem('room-steps')`), '001', '방을 바꾸면 세 번째 걸음을 마친 것이다'); await key('Escape', 27);
    await run(`localStorage.setItem('room-first', '2000-01-01')`); await say('Page.reload'); await nap(500); assert.ok(await arrive()); await nap(1500); assert.notEqual(await run(`document.getElementById('hint').textContent`), STEPS[0].solo, '다음 날에는 알려 주지 않는다'); assert.equal(await run(`document.querySelectorAll('.nudge').length`), 0);
    // 8. 방으로 합친 옛 화면에서 넘어오면 새 자리가 열리고, 주소 끝의 이름은 지운다 (새로고침할 때마다 서랍이 열리지 않게). 나를 읽는 단추는 "나" 안에 하나뿐이다
    for (const [name, drawers, word] of [['near', [], /"애니메이션 캐릭터" 화면은/], ['face', ['drawer_me'], /"내 3D 얼굴" 화면은/], ['me', ['drawer_me'], null]]) {
      await say('Page.navigate', { url: 'about:blank' }); await nap(300); await say('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/room#${name}` }); assert.ok(await arrive(), name + ' 로 열리지 않았다'); await nap(1000);
      assert.deepEqual(await open(), drawers, name); assert.equal(await run('location.pathname + location.hash'), '/room', name); const told = await run(`document.getElementById('hint').textContent`); if (word) assert.match(told, word); else assert.doesNotMatch(told, /합쳤어요/);
    }
    const mine = (await shown()).map((b) => b.id); for (const id of ['body3d', 'link_soft', 'link_clay', 'read']) assert.ok(mine.includes(id), id); for (const id of ['toon', 'like', 'big', 'turn', 'turn_side']) assert.ok(!mine.includes(id), id + ' 는 캐릭터 파일이 없고 방에 아무도 없으면 나오지 않는다');
    assert.deepEqual(await run(`[...document.querySelectorAll('button, a')].filter((e) => /읽기/.test(e.textContent)).map((e) => e.id)`), ['go_me', 'read', 'gnm'], '나를 읽는 단추는 하나다 (메뉴의 설명 글과 GNM 으로 읽기 스위치는 읽는 방법일 뿐이다)'); assert.deepEqual(await run(`['link_soft', 'link_clay', 'go_lab'].map((id) => new URL(document.getElementById(id).href).pathname)`), ['/3d', '/clay', '/depth']);
    // 9. 방 안의 물건도 단추다 (가이드 5단계): 창문을 누르면 "방" 서랍, 모니터를 누르면 방송 칸이 열린다. 아래 단추나 메뉴로 여는 곳과 같다. 마우스를 올리면 이름이 나온다
    await say('Page.navigate', { url: 'about:blank' }); await nap(300); await size(658, 585); await say('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/room` }); assert.ok(await arrive(), '다시 열리지 않았다'); await nap(1200);
    /** 그 물건의 그림(창밖 풍경, 모니터 화면) 한가운데가 화면의 어디인지 */
    const where = (name) => run(`(() => { const m = __room.home.things[${JSON.stringify(name)}].at(-1), v = m.getWorldPosition(m.position.clone()).project(__room.camera); return { x: Math.round((v.x + 1) / 2 * innerWidth), y: Math.round((1 - v.y) / 2 * innerHeight) }; })()`);
    const hot = () => run(`__room.hot`), tag = () => run(`(() => { const e = document.getElementById('tag'), r = e.getBoundingClientRect(); return { text: e.textContent, shown: +getComputedStyle(e).opacity > 0.9, top: r.top, bottom: r.bottom, left: r.left, right: r.right }; })()`), until = async (f, most = 40) => { for (let i = 0; i < most; i++) { if (await f()) return true; await nap(150); } return false; };
    // 이름표는 0.2초에 걸쳐 나타나고 사라진다 (느린 컴퓨터에서는 더 걸린다). 그래서 바로 읽지 않고 그렇게 될 때까지 기다려서 본다
    const tagIs = (on) => until(async () => (await tag()).shown === on);
    const away = async () => { await say('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 12 + (++moved % 5), y: 120 }); await until(async () => !(await hot())); };
    for (const name of ['window', 'monitor']) {
      const at = await where(name), found = await run(`__room.spot(${at.x}, ${at.y})?.thing`); assert.equal(found, name, name + ' 가 그 자리에 보이지 않는다'); await away(); assert.ok(await tagIs(false), name + ': 마우스가 떠나 있는데 이름표가 남아 있다');
      await say('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y }); assert.ok(await until(async () => await hot() === name), name + ' 에 마우스를 올려도 밝아지지 않는다'); assert.ok(await tagIs(true), name + ' 의 이름이 보이지 않는다'); const label = await tag();
      assert.equal(label.text, `${THINGS[name].name} · ${THINGS[name].goes}`); assert.ok(label.shown, name + ' 의 이름이 보이지 않는다'); assert.ok(label.bottom <= at.y || label.top >= at.y, name + ' 의 이름표가 그 물건의 가운데를 가린다: ' + JSON.stringify(label)); assert.ok(label.left >= 0 && label.right <= 658 && label.top >= 0);
      assert.deepEqual(await run(`[document.body.classList.contains('hot'), getComputedStyle(document.getElementById('view')).cursor]`), [true, 'pointer']); await away(); assert.equal(await hot(), '', '마우스를 떼면 꺼진다'); assert.ok(await tagIs(false), name + ': 마우스를 뗐는데 이름표가 남아 있다');
    }
    // 창문: 누르면 "방" 단추로 연 것과 똑같이 열린다 (닫으면 그 단추로 돌아가는 것까지)
    let win = await where('window'); await stir(win.x - 3, win.y); await tapAt(win.x, win.y); assert.deepEqual(await open(), ['drawer_room'], '창문을 눌러도 방 서랍이 열리지 않는다'); assert.equal(await run(`document.getElementById('open_room').getAttribute('aria-expanded')`), 'true'); assert.equal(await hot(), '');
    await key('Escape', 27); assert.deepEqual(await open(), []); assert.equal(await run(`document.activeElement.id`), 'open_room');
    // 모니터: 누르면 "방송" 단추로 연 것과 같은 방송 칸이 열린다
    const screen = await where('monitor'); await stir(screen.x - 3, screen.y); await tapAt(screen.x, screen.y); await nap(1500); assert.ok(await run(`document.body.classList.contains('live') && !document.getElementById('livePanel').hidden`), '모니터를 눌러도 방송 칸이 열리지 않는다'); await tap('live_close'); await nap(800); assert.equal(await run(`document.body.classList.contains('live')`), false);
    // 다른 물건은 누르면 이름만 나온다. 서랍은 열리지 않는다
    const plain = await run(`(() => { for (let y = 200; y < 520; y += 24) for (let x = 120; x < 560; x += 24) { const s = __room.spot(x, y); if (s && !s.thing && s.part) return { x, y, part: s.part }; } return null; })()`); assert.ok(plain, '이름 있는 물건을 찾지 못했다');
    await stir(plain.x - 3, plain.y); await tapAt(plain.x, plain.y); assert.deepEqual(await open(), []); assert.equal((await tag()).text, PARTS[plain.part], plain.part); assert.ok(await tagIs(true), '이름 있는 물건을 눌러도 이름이 보이지 않는다');
    // 손을 떼어 단추가 숨으면 밝힌 것도 꺼진다. 그때 창문을 누르면 단추만 돌아오고 이름을 알려 주며, 한 번 더 눌러야 열린다
    win = await where('window'); await say('Input.dispatchMouseEvent', { type: 'mouseMoved', x: win.x, y: win.y }); assert.ok(await until(async () => await hot() === 'window')); const quiet = await settle(0.1); assert.ok(quiet && quiet.buttons === 0 && quiet.cover <= 0.1, '쉬는 동안 남은 것: ' + JSON.stringify(quiet)); assert.equal(await hot(), '');
    await tapAt(win.x, win.y); assert.deepEqual(await open(), [], '숨어 있던 단추를 깨운 누르기에 서랍이 열렸다'); assert.equal(await resting(), false); assert.equal(await hot(), 'window'); assert.equal((await tag()).text, '창문 · 방 바꾸기');
    await tapAt(win.x, win.y); assert.deepEqual(await open(), ['drawer_room']); await key('Escape', 27);
    // 화면만 보기(H)에서는 물건도 단추가 아니다. 돌아오는 법만 알려 준다
    await key('h', 72, 'KeyH'); await tapAt(win.x, win.y); assert.deepEqual(await open(), []); assert.equal(await hot(), ''); assert.match(await run(`document.getElementById('mood').textContent`), /H 를 누르면/); await key('h', 72, 'KeyH');
    // 창문 위에서 시작해 끌면 방이 돌 뿐, 서랍은 열리지 않는다
    await stir(win.x - 3, win.y); await say('Input.dispatchMouseEvent', { type: 'mousePressed', x: win.x, y: win.y, button: 'left', clickCount: 1 }); for (const d of [12, 30, 48]) await say('Input.dispatchMouseEvent', { type: 'mouseMoved', x: win.x + d, y: win.y + 6, button: 'left', buttons: 1 }); await say('Input.dispatchMouseEvent', { type: 'mouseReleased', x: win.x + 48, y: win.y + 6, button: 'left', clickCount: 1 }); await nap(350); assert.deepEqual(await open(), [], '끌었는데 서랍이 열렸다');

    // 10. 꾸미기 화면 (가이드 5단계): 내 방을 고르면 방 서랍에 "꾸미기 시작"이 나온다. 들어가면 다른 단추는 모두 숨고 가구 도구만 남으며, "다 했어요"나 Esc 로 저장하고 돌아온다
    kept.mine = true; await size(1280, 800); await say('Page.reload'); await nap(500); assert.ok(await arrive(), '다시 열리지 않았다'); await nap(800); await stir(); await tap('open_room'); assert.equal(await run(`document.getElementById('roomtools').hidden`), true, '내 방이 아닐 때는 꾸미기가 없다');
    await tap('theme-myroom'); assert.ok(await until(async () => await run(`__room.scan.parts.length > 0 && !document.getElementById('roomtools').hidden && document.getElementById('msg').hidden`), 200), '내 방이 열리지 않았다'); await nap(600);
    assert.equal(await run(`document.getElementById('plan').textContent`), '꾸미기 시작'); await run(`document.getElementById('plan').scrollIntoView({ block: 'center' })`); await tap('plan'); await nap(600);
    const tools = ['plan_done', 'clean', 'plan_kind', 'plan_h', 'plan_add', 'plan_turn', 'plan_del']; assert.equal(await run(`document.body.classList.contains('planning')`), true); assert.deepEqual(await open(), [], '꾸미기 화면에 들어가면 서랍은 닫힌다'); assert.deepEqual(await names(), tools, '꾸미기 화면에 남은 단추'); await small('꾸미기 화면');
    assert.equal(await run(`document.activeElement.id`), 'planPanel'); assert.ok(await top('plan_done'), '"다 했어요"가 보이지 않는다'); assert.deepEqual([(await look('menu')).visibility, (await look('dock')).display], ['hidden', 'none']);
    await key('Tab', 9); assert.equal(await run(`document.activeElement.id`), 'plan_done', '숨은 메뉴 단추로 가지 않고 "다 했어요"로 간다');
    // "깔끔한 방으로 보기"는 꾸미는 동안에도 누르면 바로 바뀐다: 찍은 점이 꺼지고 지은 방이 나온다. 다시 누르면 돌아온다
    assert.equal(await run(`__room.scan.shown`), true); await tap('clean'); assert.ok(await until(async () => await run(`__room.clean.on && !__room.scan.shown && document.getElementById('clean').getAttribute('aria-pressed') === 'true' && document.getElementById('clean').textContent === '찍은 점으로 보기'`)), '꾸미는 동안 깔끔한 방으로 바뀌지 않는다'); await tap('clean'); assert.ok(await until(async () => await run(`!__room.clean.on && __room.scan.shown && document.getElementById('clean').textContent === '깔끔한 방으로 보기'`)));
    // 웹캠이 켜져 있으면 그 표시는 남는다: 웹캠 그림은 숨고 "웹캠 켜짐"이 왼쪽 위에 보인다
    await run(`globalThis.__room.setCam(true)`); await nap(500); const lamp = await look('camrest'); assert.deepEqual([lamp.opacity, lamp.visibility, lamp.display], [1, 'visible', 'flex'], '꾸미는 동안 웹캠 표시가 사라졌다'); assert.ok(await top('camrest'), '웹캠 켜짐 표시가 가려졌다'); assert.equal((await look('webcam')).opacity, 0); await run(`globalThis.__room.setCam(false)`);
    // 가구를 하나 놓고 "다 했어요": 가구는 캐릭터가 서는 자리를 비켜서 놓인다. 서버에 저장한 뒤 단추가 돌아오고, 어디에 두었는지 캐릭터가 말해 준다
    await tap('plan_add'); assert.ok(await until(() => kept.puts === 1), '가구를 서버에 보내지 않았다'); assert.equal(JSON.parse(kept.things).things.length, 1); assert.equal(inWay(JSON.parse(kept.things).things[0], tiny.info.spot), false, '"가운데에 하나 놓기"로 놓은 가구가 캐릭터가 서는 자리를 덮었다: ' + kept.things); assert.doesNotMatch(await run(`document.getElementById('plan_note').textContent`), /겹쳐요/); assert.ok(await until(async () => /서버에 저장했어요\.$/.test(await run(`document.getElementById('plan_note').textContent`))), '어디에 저장했는지 알림 글에 나오지 않는다');
    await tap('plan_done'); assert.ok(await until(async () => !(await run(`document.body.classList.contains('planning')`))), '"다 했어요"로 나가지 못했다'); await nap(400); assert.deepEqual(await names(), ['menu', 'cam', 'open_me', 'open_room', 'golive']); assert.equal(await run(`document.activeElement.id`), 'open_room');
    assert.equal(await run(`document.getElementById('hint').textContent`), '가구 1개를 서버에 저장했어요'); assert.equal(kept.puts, 1, '다 넣은 목록을 또 보냈다'); assert.equal(await run(`document.getElementById('planPanel').hidden`), true);
    // 방송 칸이 열려 있을 때 꾸미기: 꾸미기 칸이 방송 칸 위로 올라와 "다 했어요"가 보이고, 방송 시작과 가리기 단추는 가리지 않는다. 방송 칸의 안내 글은 그대로 보이고, 켜지 않은 웹캠을 켜졌다고 하지 않는다. 좁은 창과 핸드폰 크기에서도 같다
    await stir(); await tap('golive'); await nap(1500); assert.ok(await run(`document.body.classList.contains('live')`), '방송 칸이 열리지 않았다'); await tap('open_room'); await run(`document.getElementById('plan').scrollIntoView({ block: 'center' })`); await tap('plan'); await nap(600);
    const onAir = async (at) => { assert.ok(await run(`document.body.classList.contains('live') && document.body.classList.contains('planning')`), at); for (const id of ['plan_done', 'live_go', 'live_cover']) assert.ok(await top(id), `${at}: 방송 칸이 열려 있을 때 ${id} 가 가려졌다`); assert.equal((await look('menu')).visibility, 'hidden', at); assert.equal((await look('hint')).opacity, 1, at); assert.equal((await look('camrest')).visibility, 'hidden', at + ': 웹캠을 켜지 않았는데 켜졌다고 한다'); };
    await onAir('1280×800'); await size(658, 585); await onAir('658×585'); await size(390, 844); await onAir('390×844'); assert.ok(await run(`document.getElementById('planPanel').getBoundingClientRect().top >= document.getElementById('view').getBoundingClientRect().bottom - 1`), '핸드폰에서 꾸미기 칸이 방송에 나가는 그림을 가린다');
    await size(1280, 800); await tap('plan_done'); assert.ok(await until(async () => !(await run(`document.body.classList.contains('planning')`))), '방송 칸이 열려 있을 때 "다 했어요"로 나가지 못했다'); assert.equal(await run(`document.activeElement.id`), 'open_room'); await tap('live_close'); await nap(800); assert.equal(await run(`document.body.classList.contains('live')`), false); assert.deepEqual(await names(), ['menu', 'cam', 'open_me', 'open_room', 'golive']);
    // 다시 들어가서 Esc: "다 했어요"와 같다. 핸드폰 크기에서도 가구 단추까지 한 화면에 들어오고 옆으로 넘치지 않는다
    const enter = async () => { await stir(); await tap('open_room'); await run(`document.getElementById('plan').scrollIntoView({ block: 'center' })`); await tap('plan'); await nap(600); assert.equal(await run(`document.body.classList.contains('planning')`), true); };
    await enter(); await key('Escape', 27); assert.ok(await until(async () => !(await run(`document.body.classList.contains('planning')`))), 'Esc 로 나가지 못했다'); assert.deepEqual(await open(), []);
    await size(390, 844); await enter(); const sheet2 = await run(`(() => { const r = document.getElementById('planPanel').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; })()`); assert.ok(sheet2.top >= 844 * 0.3 - 9 && sheet2.bottom <= 844 && sheet2.left >= 0 && sheet2.right <= 390, JSON.stringify(sheet2));
    assert.deepEqual(await names(), tools); await small('핸드폰 크기의 꾸미기 화면'); for (const id of ['plan_done', 'clean', 'plan_map', 'plan_kind', 'plan_add', 'plan_del']) assert.ok(await top(id), id + ' 가 한 화면에 들어오지 않는다');
    assert.ok(await run(`[...document.querySelectorAll('#planPanel button, #planPanel select, #planPanel input, #plan_map')].every((e) => { const r = e.getBoundingClientRect(); return r.width === 0 || (r.left >= 0 && r.right <= innerWidth); })`), '옆으로 넘치는 것이 있다'); await key('Escape', 27); await until(async () => !(await run(`document.body.classList.contains('planning')`)));
    assert.deepEqual(wrong, [], '화면에서 오류가 났다');
    t.diagnostic(`덮는 넓이: 658×585 웹캠 끔 ${off.cover}%, 웹캠 켬 ${on.cover}%, 가장 긴 알림 ${long.cover}% / 390×844 ${phone.cover}% / 1440×810 ${wide.cover}% (늘 보이는 단추 ${on.buttons}개)`);
    t.diagnostic(`손을 떼고 5초 뒤: 658×585 ${calm.cover}% / 390×844 ${calmPhone.cover}% / 1440×810 ${calmWide.cover}% (단추 ${calm.buttons}개, 웹캠 켜짐 표시만 남음)`);
  } finally { await chrome.close(); server.close(); server.closeAllConnections?.(); try { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* 브라우저가 늦게 닫혀 임시 폴더가 남아도 시험 결과와는 상관없다 */ } }
});
