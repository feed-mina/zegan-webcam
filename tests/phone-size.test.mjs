// 핸드폰 크기에서 모든 화면을 진짜 크롬(또는 엣지)으로 열어 본다. 기준(UI·UX 가이드 4단계): 옆으로 밀어야 나오는 단추가 없고, 단추는 가로세로 44보다 작지 않다.
// 3D 방은 서랍마다, 방송 칸, 그리고 내 방의 꾸미기 화면(5단계)까지 본다.
// "내 방 찍기"는 컴퓨터, 크롬이 아닌 핸드폰, 찍을 수 있는 핸드폰인 척 열어서, 다음에 할 일이 화면 안에 보이는지도 본다. 브라우저를 찾지 못하면 건너뛴다 (tests/cover.test.mjs 와 같다)
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { browser, launch, nap, tinyRoom } from './browser.mjs'; import { make } from '../build.mjs';

// 한 번 읽은 생김새 숫자 (지어낸 사람이다). 이것이 있어야 병아리 화면에 고르는 칸이 모두 나온다
const LOOK = { long: 1.26, jaw: 0.78, chin: 0.41, eyeApart: 0.48, eyeWide: 0.22, eyeTall: 0.08, eyeTilt: 0.11, eyeHigh: 0.82, browHigh: 0.2, browThick: 0.04, browTilt: -0.13, noseWide: 0.31, noseLow: 0.35, mouthWide: 0.43, mouthLow: 0.5, lips: 0.14, skin: [214, 170, 142], iris: [70, 48, 36], lip: [188, 104, 96], hair: [42, 32, 28], cloth: null, hairDeep: [28, 25, 21], haze: 25, hairline: 0.61, part: 0, hairTop: 0.98, hairLow: -1.33, hairWide: 0.7 };
/* eslint-disable no-undef */
/** 손가락으로 쓰기 어려운 것을 모두 찾는다: 옆으로 미는 칸, 화면 밖으로 나간 단추, 44보다 작은 단추. 글 속의 링크(출처 주소)는 단추가 아니라서 뺀다. 브라우저 안에서 돈다 */
function hard() {
  const W = innerWidth, name = (e) => e.id || e.className || e.textContent.trim().slice(0, 12), out = [], shown = (e) => { for (let n = e; n && n !== document; n = n.parentElement) { const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden') return false; } const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && (!e.closest('details:not([open])') || e.tagName === 'SUMMARY'); };
  for (const e of [document.documentElement, ...document.body.querySelectorAll('*')]) if (shown(e) && e.clientWidth && e.scrollWidth > e.clientWidth + 1 && (e === document.documentElement || /auto|scroll/.test(getComputedStyle(e).overflowX))) out.push(`옆으로 밀린다: ${name(e) || '화면 전체'} ${e.scrollWidth}>${e.clientWidth}`);
  for (const e of document.querySelectorAll('a[href], button, input:not([type=hidden]), select, summary')) {
    if (!shown(e) || (e.tagName === 'A' && getComputedStyle(e).display === 'inline')) continue; const r = (/checkbox|radio|file/.test(e.type) && e.closest('label') || e).getBoundingClientRect();      // 켜고 끄는 칸은 글까지 눌러도 된다
    if (r.left < -1 || r.right > W + 1) out.push(`화면 밖: ${name(e)}`); if (r.width < 43.5 || r.height < 43.5) out.push(`작다: ${name(e)} ${Math.round(r.width)}×${Math.round(r.height)}`);
  }
  return out;
}
/* eslint-enable no-undef */

test('핸드폰 크기에서는 옆으로 밀어야 나오는 단추가 없고 단추가 모두 44 이상이다. "내 방 찍기"는 어디서 열어도 다음에 할 일이 보인다', { timeout: 480_000 }, async (t) => {
  const exe = browser(); if (!exe) return t.skip('크롬이나 엣지를 찾지 못해서 건너뛰어요. 다른 자리에 깔려 있으면 CHROME_PATH 로 알려 주세요');
  const SITE = 'https://myroom.example', folder = fs.mkdtempSync(path.join(os.tmpdir(), 'phone-')), chrome = launch(exe, folder, ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND']), wrong = [], rooms = { hold: 10, film: true, places: [{ id: 'room', name: '원룸' }, { id: 'home', name: '본가 거실의 아주 긴 이름' }], rooms: [1, 2].map((i) => ({ id: String(i), at: 1767312000000 + i, place: 'room', current: i === 1, sources: [i], size: { w: 3.6, d: 2.9, h: 2.4 } })) };
  // 꾸미기 화면을 볼 때만 내주는 것: 작은 가짜 방과, 공간이 둘인 목록 (공간 고르는 칸이 나오게)
  const tiny = tinyRoom(), two = { ...rooms, rooms: rooms.rooms.map((r, i) => ({ ...r, place: rooms.places[i].id })) }; let mine = false;
  const pages = Object.fromEntries(await Promise.all([['/phone', 'src/phone'], ['/3d', 'src/soft'], ['/clay', 'src'], ['/depth', 'src/depth'], ['/room', 'src/room']].map(async ([at, from]) => [at, await make(from)])));
  try {
    const first = await Promise.race([chrome.send('Target.createTarget', { url: 'about:blank' }), nap(30_000).then(() => { throw new Error('30초 동안 답이 없어요'); })]).catch((e) => e); if (first instanceof Error) return t.skip('브라우저를 창 없이 띄우지 못해서 건너뛰어요: ' + first.message);
    const { sessionId } = await chrome.send('Target.attachToTarget', { targetId: first.targetId, flatten: true }), say = (method, params) => chrome.send(method, params, sessionId);
    const run = async (code) => { const r = await say('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    // https 주소인 내 서버 흉내: 브라우저가 부르는 것을 가로채서 답한다. QR 그림은 https 주소에서만 나온다. 인터넷에서 받는 것은 모두 막는다
    chrome.hear((m) => {
      if (m.method === 'Runtime.exceptionThrown') wrong.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); if (m.method !== 'Fetch.requestPaused') return; const { requestId, request } = m.params, at = new URL(request.url), give = (code, type, body) => say('Fetch.fulfillRequest', { requestId, responseCode: code, responseHeaders: [{ name: 'Content-Type', value: type }], body: Buffer.from(body).toString('base64') }).catch(() => {});
      if (at.origin !== SITE) return say('Fetch.failRequest', { requestId, errorReason: 'Failed' }).catch(() => {}); if (pages[at.pathname]) return give(200, 'text/html; charset=utf-8', pages[at.pathname]);
      if (mine && at.pathname === '/scan/room.json') return give(200, 'application/json', JSON.stringify(tiny.info)); if (mine && at.pathname === '/scan/room.ply') return give(200, 'application/octet-stream', tiny.ply);
      const json = { '/live/status': { ready: false, where: 'server', hasKey: false, state: 'off' }, '/scan/rooms': mine ? two : rooms, '/scan/status': { state: 'idle', text: '' } }[at.pathname]; return json ? give(200, 'application/json', JSON.stringify(json)) : give(404, 'text/plain', '');
    });
    await say('Runtime.enable'); await say('Page.enable'); await say('Fetch.enable', { patterns: [{ urlPattern: 'http*' }] }); await say('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.getItem('room-first') || localStorage.setItem('room-first', '2000-01-01'); localStorage.getItem('clay-me-look') || localStorage.setItem('clay-me-look', ${JSON.stringify(JSON.stringify({ look: LOOK, wish: {}, on: false }))}); } catch {}` });
    const size = async (width, height, mobile = true) => { await say('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile }); await nap(600); }, press = (id) => run(`document.getElementById(${JSON.stringify(id)}).click()`);
    /** 화면을 열고, 그 말이 참이 될 때까지 기다린다 */
    const visit = async (at, ready) => { await say('Page.navigate', { url: 'about:blank' }); await say('Page.navigate', { url: SITE + at }); for (let i = 0; i < 480; i++) { await nap(250); if (await run(ready).catch(() => false)) return; if (wrong.some((w) => /WebGL/i.test(w))) break; } throw new Error(at + ' 가 열리지 않았다. ' + wrong.join(' / ')); };
    const easy = async (where) => assert.deepEqual(await run(`(${hard})()`), [], where);

    // 1. 내 방 찍기를 컴퓨터에서 열면: QR 그림과 한 줄 안내가 나온다. 눌리지 않는 단추와 빨간 글은 없다
    const as = (userAgent, brand, mobile) => say('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 ' + userAgent, userAgentMetadata: { brands: [{ brand, version: '143' }], fullVersion: '143.0.0.0', platform: mobile ? 'Android' : 'Windows', platformVersion: '15', architecture: '', model: '', mobile } }), KIT = 'AppleWebKit/537.36 (KHTML, like Gecko)';
    const seen = (id) => run(`(() => { const r = document.getElementById(${JSON.stringify(id)}).getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight; })()`), listed = `!document.getElementById('shelf').hidden`;
    await as(`(Windows NT 10.0; Win64; x64) ${KIT} Chrome/143.0.0.0 Safari/537.36`, 'Google Chrome', false); await size(1100, 760, false); await visit('/phone', `document.body.classList.contains('desk') && ${listed}`);
    for (const id of ['qr', 'toline', 'place']) assert.equal(await seen(id), true, id); for (const id of ['start', 'filmrow', 'no', 'chrome']) assert.equal(await seen(id), false, id); assert.equal(await run(`document.getElementById('qr').getAttribute('aria-label')`), `핸드폰으로 열 주소가 담긴 QR 그림: ${SITE}/phone`); assert.equal(await run(`[...document.querySelectorAll('button:disabled')].filter((e) => e.offsetHeight).length`), 0);
    // 2. 그림을 비췄는데 크롬이 아닌 브라우저로 열린 핸드폰: 크롬으로 여는 단추가 나온다
    await as(`(Linux; Android 15; SM-S928N) ${KIT} SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36`, 'Samsung Internet', true); await size(360, 640); await visit('/phone', `!document.getElementById('no').hidden && ${listed}`); for (const id of ['no', 'chrome']) assert.equal(await seen(id), true, id); await easy('크롬이 아닌 핸드폰');
    // 3. 찍을 수 있는 핸드폰 흉내: 둥근 찍기 단추가 맨 먼저 나온다. 시작하지 못하면 까닭이 바로 위에 보인다
    await as(`(Linux; Android 15; SM-S928N) ${KIT} Chrome/143.0.0.0 Mobile Safari/537.36`, 'Google Chrome', true); const xr = await say('Page.addScriptToEvaluateOnNewDocument', { source: `Object.defineProperty(navigator, 'xr', { value: { isSessionSupported: async () => true, requestSession: async () => { throw new DOMException('시험', 'NotAllowedError'); } }, configurable: true })` }); await visit('/phone', `!document.getElementById('start').disabled && !document.getElementById('filmrow').hidden`);
    assert.equal(await seen('start'), true); for (const id of ['tophone', 'no', 'chrome']) assert.equal(await seen(id), false, id); await press('start'); await nap(400); for (const id of ['no', 'start']) assert.equal(await seen(id), true, id); assert.match(await run(`document.getElementById('no').textContent`), /허용이 필요해요/); assert.equal(await seen('chrome'), false);
    for (const [w, h] of [[390, 844], [360, 640]]) { await size(w, h); await easy(`내 방 찍기 ${w}×${h}`); await run(`for (const id of ['live', 'left', 'right']) document.getElementById(id).hidden = false`); await easy(`찍는 동안 ${w}×${h}`); await run(`document.getElementById('live').hidden = true`); }
    await say('Page.removeScriptToEvaluateOnNewDocument', { identifier: xr.identifier });
    // 4. 병아리 둘과 실험실: 고르는 칸을 열어도 그림을 가리지 않는다
    for (const [at, pick, panel] of [['/3d', 'mine', 'knobs'], ['/clay', 'like', 'mold'], ['/depth']]) {
      await size(390, 844); await visit(at, pick ? `!document.getElementById('back').hidden && +getComputedStyle(document.getElementById('note')).opacity < 1` : `!document.getElementById('back').hidden`); await easy(at); if (pick) { await press(pick); await nap(1500); assert.equal(await run(`document.getElementById(${JSON.stringify(panel)}).hidden`), false, panel); }
      for (const [w, h] of [[390, 844], [360, 640]]) { await size(w, h); await easy(`${at} ${w}×${h}`); if (pick) assert.equal(await run(`document.getElementById(${JSON.stringify(panel)}).getBoundingClientRect().top >= document.getElementById('clay').getBoundingClientRect().bottom`), true, panel + ' 가 그림을 가린다'); }
    }
    // 5. 3D 방: 서랍마다, 그리고 방송 칸
    await size(390, 844); await visit('/room', `!!globalThis.__room && document.getElementById('msg').hidden`); await nap(800); await easy('방');
    for (const [id, drawer, close] of [['menu', 'drawer_menu', 'x_menu'], ['open_room', 'drawer_room', 'x_room'], ['open_me', 'drawer_me', 'x_me']]) { await press(id); await nap(500); for (const [w, h] of [[390, 844], [360, 640]]) { await size(w, h); await easy(`${drawer} ${w}×${h}`); assert.ok(await run(`document.getElementById(${JSON.stringify(drawer)}).getBoundingClientRect().top >= innerHeight / 2 - 9`), drawer + ' 가 절반보다 높이 올라온다'); } await press(close); await nap(300); }
    await press('golive'); await nap(1200); await run(`document.getElementById('live_late_row').hidden = false`); for (const [w, h] of [[390, 844], [360, 640]]) { await size(w, h); await easy(`방송 칸 ${w}×${h}`); }
    // 6. 꾸미기 화면 (가이드 5단계): 찍어 둔 방이 있으면 방 서랍에 "꾸미기 시작"이 나온다. 들어가면 공간 고르기와 가구 단추까지 옆으로 넘치지 않고, "다 했어요"는 칸을 끝까지 내려도 보인다. 칸은 화면의 70%까지만 올라온다
    mine = true; await size(390, 844); await visit('/room', `!!globalThis.__room && document.getElementById('msg').hidden`); await nap(800); await press('open_room'); await nap(400); await press('theme-myroom');
    for (let i = 0; i < 240 && !(await run(`__room.scan.parts.length > 0 && !document.getElementById('roomtools').hidden && document.getElementById('msg').hidden`)); i++) await nap(250);
    assert.equal(await run(`document.getElementById('roomtools').hidden`), false, '내 방이 열리지 않았다'); await nap(500); for (const [w, h] of [[390, 844], [360, 640]]) { await size(w, h); await easy(`내 방을 고른 방 서랍 ${w}×${h}`); }
    await press('plan'); await nap(800); assert.equal(await run(`document.body.classList.contains('planning')`), true, '꾸미기 화면이 열리지 않았다'); assert.equal(await run(`document.getElementById('spaces').hidden`), false, '공간이 둘인데 고르는 칸이 없다'); await press('plan_add'); await nap(500);
    for (const [w, h] of [[390, 844], [360, 640]]) {
      await size(w, h); await easy(`꾸미기 화면 ${w}×${h}`); assert.ok(await run(`document.getElementById('planPanel').getBoundingClientRect().top >= innerHeight * 0.3 - 9`), `꾸미기 칸이 화면의 70%보다 높이 올라온다 ${w}×${h}`);
      for (const to of [9999, 0]) { await run(`document.getElementById('planPanel').scrollTop = ${to}`); await nap(200); assert.equal(await seen('plan_done'), true, `칸을 ${to ? '끝까지 내리면' : '올리면'} "다 했어요"가 보이지 않는다 ${w}×${h}`); }
    }
    await press('plan_done'); for (let i = 0; i < 60 && await run(`document.body.classList.contains('planning')`); i++) await nap(250); assert.equal(await run(`document.body.classList.contains('planning')`), false, '"다 했어요"로 나가지 못했다');
    assert.deepEqual(wrong, [], '화면에서 오류가 났다');
  } finally { await chrome.close(); try { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* 브라우저가 늦게 닫혀 임시 폴더가 남아도 시험 결과와는 상관없다 */ } }
});
