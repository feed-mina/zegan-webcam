// 컴퓨터에서 "내 방 찍기"를 열었을 때(src/phone/desk.js): 빨간 오류 글 대신 핸드폰으로 넘어갈 QR 그림과 안내 한 줄을 보이는지,
// 그림에는 이 화면의 주소만 담기는지, 핸드폰에서는 전처럼 까닭을 보이는지, 파일 올리기와 지난 방 목록은 남는지 본다
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { handOver, isPhone, showDesk, toChrome } from '../src/phone/desk.js'; import { qrSvg } from '../src/qr.js'; import { make } from '../build.mjs';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replaceAll('\r\n', '\n');
const NO_AR = '이 브라우저에서는 AR 촬영이 안 돼요. 갤럭시의 크롬으로 열어 주세요.', NO_HTTPS = 'https 주소로 열어야 카메라를 쓸 수 있어요.';
/** 화면의 칸을 흉내 낸 것. 무엇이 바뀌었는지만 적어 둔다 */
const fake = () => { const el = () => ({ hidden: true, textContent: '', innerHTML: '', label: null, setAttribute(k, v) { if (k === 'aria-label') this.label = v; } }), classes = []; return { body: { classList: { add: (c) => classes.push(c) } }, box: el(), picture: el(), line: el(), classes }; };

test('핸드폰인지 컴퓨터인지 가른다', () => {
  assert.equal(isPhone({ userAgentData: { mobile: true }, userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' }), true); assert.equal(isPhone({ userAgentData: { mobile: false }, userAgent: 'Mozilla/5.0 (Linux; Android 15; SM-S938N) Mobile Safari/537.36' }), false);      // 브라우저가 스스로 알려 주면 그 말을 따른다
  for (const phone of ['Mozilla/5.0 (Linux; Android 15; SM-S938N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', 'Mozilla/5.0 (Android 15; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0']) assert.equal(isPhone({ userAgent: phone }), true, phone);
  for (const desk of ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15', 'Mozilla/5.0 (Linux; Android 15; SM-X910) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', '', undefined]) assert.equal(isPhone({ userAgent: desk }), false, String(desk));      // 태블릿은 컴퓨터로 친다
});
test('찍을 수 있는 기기에서는 아무것도 더하지 않고, 못 찍는 핸드폰에서는 까닭을 그대로 보인다', () => {
  for (const mobile of [true, false]) assert.equal(handOver({ why: '', mobile, url: 'https://myroom.example.com/phone' }), null);
  for (const why of [NO_AR, NO_HTTPS]) assert.deepEqual(handOver({ why, mobile: true, url: 'https://myroom.example.com/phone' }), { kind: 'phone', text: why });
});
test('안드로이드에서 크롬이 아닌 브라우저로 열렸으면 크롬으로 바로 여는 주소를 준다', () => {
  const galaxy = 'Mozilla/5.0 (Linux; Android 15; SM-S928N) AppleWebKit/537.36 (KHTML, like Gecko)', as = (userAgent, brand) => ({ userAgent, ...(brand && { userAgentData: { mobile: true, brands: [{ brand: 'Chromium' }, { brand }] } }) }), url = 'https://myroom.example.com/phone?a=1#b', to = 'intent://myroom.example.com/phone#Intent;scheme=https;package=com.android.chrome;end';
  // 삼성 인터넷, 카카오톡 안의 화면, 파이어폭스. 앞의 둘은 이름표에 Chrome 이라고 적혀 있다
  for (const nav of [as(`${galaxy} SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36`, 'Samsung Internet'), as(`${galaxy} Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 KAKAOTALK 25.1.0`, 'Android WebView'), as('Mozilla/5.0 (Android 15; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0')]) assert.equal(toChrome(nav, url), to, nav.userAgent);
  // 이미 크롬이거나, 크롬으로 옮겨도 소용없는 곳(아이폰, 컴퓨터, https 가 아닌 주소)에는 주지 않는다
  const chrome = as(`${galaxy} Chrome/143.0.0.0 Mobile Safari/537.36`, 'Google Chrome'), samsung = as(`${galaxy} SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36`, 'Samsung Internet'); assert.equal(toChrome(chrome, url), ''); assert.equal(toChrome(samsung, 'http://192.168.0.7:8080/phone'), ''); for (const ua of ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)']) assert.equal(toChrome({ userAgent: ua }, url), '');
});
test('컴퓨터에서는 이 화면의 주소만 담은 그림을 준비한다', () => {
  const to = handOver({ why: NO_AR, mobile: false, url: 'https://myroom.example.com/phone' }); assert.deepEqual(to, { kind: 'desk', address: 'https://myroom.example.com/phone', text: '핸드폰 카메라로 이 그림을 비추면 핸드폰에서 열려요.' });
  // 주소 뒤에 붙은 것과 로그인 정보는 그림에 넣지 않는다
  for (const url of ['https://myroom.example.com/phone?ticket=abc&next=%2Froom', 'https://myroom.example.com/phone#me', 'https://name:secret@myroom.example.com/phone?x=1#y']) { const { address } = handOver({ why: NO_AR, mobile: false, url }); assert.equal(address, 'https://myroom.example.com/phone', url); assert.doesNotMatch(address, /ticket|secret|name|[?#@]/); }
  assert.equal(handOver({ why: NO_AR, mobile: false, url: 'https://192.168.0.7:8443/phone' }).address, 'https://192.168.0.7:8443/phone');      // 같은 와이파이의 https 주소는 핸드폰에서 열린다
});
test('핸드폰에서 열 수 없는 주소면 그림 없이 까닭을 알린다', () => {
  for (const url of ['http://localhost:8080/phone', 'https://localhost/phone', 'http://127.0.0.1:5173/phone', 'http://[::1]:8080/phone', 'http://room.localhost:8080/phone', '주소가 아님', '']) { const to = handOver({ why: NO_AR, mobile: false, url }); assert.equal(to.kind, 'desk'); assert.equal(to.address, null, url); assert.match(to.text, /이 컴퓨터에서만 열리니/); assert.match(to.text, /^방은 핸드폰으로 찍어요\./); }
  for (const url of ['http://192.168.0.7:8080/phone', 'http://myroom.example.com/phone']) { const to = handOver({ why: NO_HTTPS, mobile: false, url }); assert.equal(to.address, null, url); assert.match(to.text, /https 로 시작하는 주소/); }
  assert.equal(handOver({ why: NO_AR, mobile: false, url: 'https://notlocalhost.example.com/phone' }).address, 'https://notlocalhost.example.com/phone');      // 이름에 localhost 가 들어 있을 뿐인 주소는 막지 않는다
});
test('화면에 그림과 안내 한 줄을 보이고, 핸드폰에서만 쓰는 것은 감추게 표시한다', () => {
  const a = fake(), to = handOver({ why: NO_AR, mobile: false, url: 'https://myroom.example.com/phone' });
  assert.equal(showDesk(a, to), true); assert.deepEqual(a.classes, ['desk']); assert.equal(a.box.hidden, false); assert.equal(a.picture.hidden, false); assert.equal(a.line.textContent, to.text);
  assert.equal(a.picture.innerHTML, qrSvg('https://myroom.example.com/phone')); assert.equal(a.picture.label, '핸드폰으로 열 주소가 담긴 QR 그림: https://myroom.example.com/phone');
  const b = fake(), local = handOver({ why: NO_AR, mobile: false, url: 'http://localhost:8080/phone' }); assert.equal(showDesk(b, local), false); assert.deepEqual(b.classes, ['desk']); assert.equal(b.box.hidden, false); assert.equal(b.picture.hidden, true); assert.equal(b.picture.innerHTML, ''); assert.equal(b.line.textContent, local.text);
  // 주소가 너무 길어 그림에 담지 못하면 글로 알린다
  const c = fake(), long = handOver({ why: NO_AR, mobile: false, url: 'https://myroom.example.com/' + 'a'.repeat(220) }); assert.equal(showDesk(c, long), false); assert.equal(c.picture.hidden, true); assert.equal(c.picture.innerHTML, ''); assert.ok(c.line.textContent.includes(long.address)); assert.equal(c.box.hidden, false);
});
test('촬영 화면의 틀: 그림 자리는 제목 바로 아래에 있고, 컴퓨터에서도 파일 올리기와 지난 방 목록은 남는다', async () => {
  const html = read('src/phone/index.html'), app = read('src/phone/app.js'), at = (text) => { const i = html.indexOf(text); assert.ok(i > 0, text); return i; };
  assert.ok(at('<h1>') < at('<section id="tophone" hidden>') && at('<section id="tophone" hidden>') < at('<p id="no" hidden>') && at('<p id="no" hidden>') < at('<section id="ready">'));
  assert.match(html, /<section id="tophone" hidden><div id="qr" role="img" hidden><\/div><p id="toline"><\/p><\/section>/);
  assert.ok(html.includes('.desk #ready>:not(.row):not(.button){display:none}'));      // 컴퓨터에서 감추는 것: 찍는 법과 찍기 단추. 아래 둘은 남는다
  const ready = html.slice(at('<section id="ready">'), at('<section id="check"')); assert.match(ready, /<div class="row"><label>찍을 공간/); assert.match(ready, /<label class="button"><input id="pick" type="file"/); assert.match(ready, /<button id="start"/);
  assert.ok(at('<section id="shelf"') > at('<section id="check"') && at('<button id="copy"') > at('<section id="shelf"'));      // 지난 방 목록과 상태 복사는 #ready 밖이라 그대로 보인다
  assert.match(app, /const to = handOver\(\{ why, mobile: isPhone\(navigator\), url: location\.href \}\)/); assert.match(app, /\$\('no'\)\.textContent = why; \$\('no'\)\.hidden = !why \|\| desk; \$\('start'\)\.disabled = !!why;/);      // 까닭은 "상태 복사"에 남기고, 컴퓨터에서는 빨간 글로 보이지 않는다
  const page = await make('src/phone'); assert.ok(page.includes('id="tophone"')); assert.doesNotMatch(page, /qrserver|chart\.googleapis|quickchart/);      // 그림은 이 화면 안에서 만든다. 주소를 바깥 서비스로 보내지 않는다
});
