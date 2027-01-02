// 단추와 글이 화면을 얼마나 덮는지 진짜 브라우저로 잰다. 웹캠을 켠 채로 15% 를 넘으면 안 된다.
// playwright(브라우저를 대신 눌러 주는 도구)가 깔린 곳에서만 돈다. 없으면 건너뛴다: npm i --no-save playwright && npx playwright install chromium
import test from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import { createRequire } from 'node:module'; import { make } from '../build.mjs';
let chromium = null; try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* 아래에서 건너뛴다 */ }

/** 브라우저 안에서 돈다. 화면을 4px 칸으로 나눠 단추, 글, 칸이 덮은 비율(%)과 보이는 단추 수를 센다. 3D 그림 위에 얹힌 것만 센다 */
function measure() {
  const step = 4, W = innerWidth, H = innerHeight, C = Math.ceil(W / step), R = Math.ceil(H / step), map = new Uint8Array(C * R), view = document.getElementById('view'); let buttons = 0;
  const fill = (r) => { for (let y = Math.max(0, Math.floor(r.top / step)); y < Math.min(R, Math.ceil(r.bottom / step)); y++) for (let x = Math.max(0, Math.floor(r.left / step)); x < Math.min(C, Math.ceil(r.right / step)); x++) map[y * C + x] = 1; };
  const shown = (e) => { for (; e && e !== document; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05) return false; } return true; };
  const painted = (e) => { const s = getComputedStyle(e), a = /(?:\/\s*|rgba\([^)]*,\s*)([\d.]+)(%?)\s*\)/.exec(s.backgroundColor); return s.backgroundImage !== 'none' || (s.backgroundColor !== 'transparent' && (!a || +a[1] / (a[2] ? 100 : 1) > 0.05)); };
  for (const e of document.body.querySelectorAll('*')) {
    if (e === view || /^(SCRIPT|STYLE|OPTION)$/.test(e.tagName) || !shown(e)) continue; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.right <= 0 || r.bottom <= 0 || r.left >= W || r.top >= H) continue;
    const press = e.matches('button, a, input, select, textarea'); if (press) buttons++; if (press || painted(e) || /^(IMG|VIDEO|CANVAS)$/.test(e.tagName)) fill(r);
    for (const n of e.childNodes) if (n.nodeType === 3 && n.data.trim()) { const q = document.createRange(); q.selectNodeContents(n); for (const b of q.getClientRects()) fill(b); }
  }
  return { buttons, cover: map.reduce((a, b) => a + b, 0) / map.length * 100 };
}

test('웹캠을 켜도 단추와 글이 화면의 15% 를 넘게 덮지 않는다', { skip: chromium ? false : 'playwright 가 없어서 재지 않는다', timeout: 240000 }, async (t) => {
  const page = await make('src/room'), server = http.createServer((q, r) => { const at = q.url.split('?')[0]; if (at === '/room') { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return r.end(page); } if (at === '/live/status') { r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end('{"where":"server","ready":true}'); } r.writeHead(404); r.end(); });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); const home = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  try {
    for (const [name, width, height, most] of [['작은 창', 658, 585, 15], ['핸드폰', 390, 844, 15], ['컴퓨터', 1440, 810, 6]]) {
      const ctx = await browser.newContext({ viewport: { width, height }, permissions: ['camera'], hasTouch: width < 400, isMobile: width < 400 }), pg = await ctx.newPage(), wrong = []; pg.on('pageerror', (e) => wrong.push(e.message));
      await pg.route((u) => u.origin !== home && u.protocol.startsWith('http'), () => {});      // 바깥에서 받는 얼굴 읽는 도구는 끝내 오지 않는다. 그동안 웹캠은 켜진 채로 있다
      await pg.goto(home + '/room'); await pg.waitForFunction(() => globalThis.__room?.solo && !document.getElementById('golive').hidden, null, { timeout: 60000 });
      const before = await pg.evaluate(measure); await pg.click('#cam'); await pg.waitForFunction(() => document.getElementById('webcam').videoWidth > 0 && !document.getElementById('webcam').hidden, null, { timeout: 30000 }); const on = await pg.evaluate(measure);
      t.diagnostic(`${name} ${width}x${height}: 처음 ${before.cover.toFixed(1)}%, 웹캠을 켜면 ${on.cover.toFixed(1)}%, 단추 ${on.buttons}개`);
      for (const m of [before, on]) { assert.ok(m.cover < most, `${name}: ${m.cover.toFixed(1)}% 를 덮는다 (${most}% 보다 작아야 한다)`); assert.equal(m.buttons, 5, `${name}: 늘 보이는 단추 수`); } assert.ok(on.cover > 1, '재는 일이 되고 있다');
      const open = () => pg.evaluate(() => [...document.querySelectorAll('.box')].filter((b) => b.offsetHeight).map((b) => b.id)); await pg.click('#room'); assert.deepEqual(await open(), ['roomBox']); await pg.click('#me'); assert.deepEqual(await open(), ['meBox'], name + ': 서랍은 하나만'); await pg.keyboard.press('Escape'); assert.deepEqual(await open(), []);
      await pg.click('#menu'); await pg.click('#menuBox [data-open=setBox]'); assert.deepEqual(await open(), ['setBox']); assert.ok(await pg.locator('#setBox #copy').isVisible()); await pg.click('#setBox .shut'); assert.deepEqual(await open(), []); assert.equal(await pg.evaluate(() => document.activeElement.id), 'menu');
      assert.deepEqual(wrong, []); await ctx.close();
    }
  } finally { await browser.close(); server.close(); server.closeAllConnections(); }
});
