// UI·UX 가이드 3단계 둘째 묶음: 나를 읽는 단추는 "내 모습 읽기" 하나, 병아리 카드와 "방으로" 단추, 웹캠 입체만 남긴 입체 화면, 옛 주소(/me, my-face.html)를 방의 "나" 서랍으로 잇기
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { connectMe } from '../src/whole/panel.js'; import { showRoomLink } from '../src/to-room.js'; import { createCamera, why } from '../src/depth/camera.js'; import { HINTS } from '../src/hints.js';
import { inside, MOVED, moved } from '../build.mjs'; import { createServer } from '../server.mjs';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replaceAll('\r\n', '\n');
/** 화면 틀에 있는 단추들의 [id, 이름]. 이름 아래의 작은 설명 글(small)은 이름이 아니다 */
const buttons = (html) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => [/\sid="([\w-]+)"/.exec(m[1])?.[1] || '', m[2].replace(/<small>[\s\S]*?<\/small>/g, '').replace(/<[^>]+>/g, '').trim()]);

/* ---------- 내 모습 읽기 ---------- */
/** 가짜 화면: "나" 서랍의 읽기 단추와 3D 나 칸 */
function panel({ camOn = false, arms = false, sampling = false, broken = false } = {}) {
  const els = {}, calls = [], pressed = {}, failed = []; for (const id of ['mePanel', 'body3d', 'me_read', 'me_unfit', 'cam']) els[id] = { id, hidden: id === 'me_unfit', setAttribute() {}, classList: { toggle() {}, contains: () => false } };
  const follow = { on: camOn, tracker: { info: { arms } } }; els.cam.onclick = () => { calls.push('cam'); follow.on = true; };
  const whole = { on: false, fitted: null, told: null, wish: { outfit: 'photo' }, change() {}, polish() {}, stop() { this.on = false; }, unfit() { calls.push('unfit'); this.fitted = null; },
    async read(body, told) { calls.push(['read', body]); if (broken) throw new Error('못 받음'); this.on = true; this.told = told; } };
  const sample = { on: sampling, async start() {}, async toMe(then) { calls.push('toMe'); this.on = false; follow.on = true; await then(); } };
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null, setItem() {} }, configurable: true, writable: true }); globalThis.document = { createElement: () => ({}) };
  connectMe({ $: (id) => els[id], press(id, on) { pressed[id] = on; }, whole, face: {}, follow, sample, fail: (e) => failed.push(e.message) }); return { els, calls, pressed, failed, whole, follow, sample };
}
test('내 모습 읽기: 웹캠이 꺼져 있으면 켜고, 3D 나로 바꾸면서 얼굴을 새로 읽는다. 몸도 따라 하는 중이면 몸 비율까지 재게 한다', async () => {
  const a = panel(); assert.equal(a.els.mePanel.hidden, false, '처음에는 화면 틀에 적힌 대로 둔다'); await a.els.me_read.onclick();
  assert.deepEqual(a.calls, ['cam', ['read', false]]); assert.equal(a.pressed.body3d, true); assert.equal(a.els.mePanel.hidden, false, '3D 나 칸이 열린다'); assert.deepEqual(a.failed, []);
  // 웹캠이 이미 켜져 있으면 다시 누르지 않는다(누르면 꺼진다). 몸을 읽는 중이면 몸 비율도 잰다
  const b = panel({ camOn: true, arms: true }); await b.els.me_read.onclick(); assert.deepEqual(b.calls, [['read', true]]);
  // 읽는 동안 한 번 더 눌러도 두 번 읽지 않는다
  const c = panel({ camOn: true }); const first = c.els.me_read.onclick(), second = c.els.me_read.onclick(); await Promise.all([first, second]); assert.deepEqual(c.calls, [['read', false]]);
  await c.els.me_read.onclick(); assert.equal(c.calls.length, 2, '끝난 뒤에는 다시 읽을 수 있다');
});
test('내 모습 읽기: 예시 인물을 보던 중이면 진짜 웹캠으로 바꿔서 읽고, 모델을 못 받으면 까닭을 알린다', async () => {
  const a = panel({ camOn: true, sampling: true }); await a.els.me_read.onclick(); assert.deepEqual(a.calls, ['toMe', ['read', false]], '웹캠 단추는 누르지 않는다(예시를 끄는 일은 toMe 가 한다)'); assert.equal(a.sample.on, false);
  const warn = console.warn; console.warn = () => {}; try { const b = panel({ camOn: true, broken: true }); await b.els.me_read.onclick(); assert.deepEqual(b.failed, ['못 받음']); assert.equal(b.els.mePanel.hidden, true); await b.els.me_read.onclick(); assert.equal(b.failed.length, 2, '실패한 뒤에도 다시 누를 수 있다'); } finally { console.warn = warn; }
});
test('몸 비율 되돌리기: 몸 비율을 맞춘 뒤에만 보이고, 누르면 처음 비율로 되돌리고 숨는다', async () => {
  const a = panel({ camOn: true, arms: true }); assert.equal(a.els.me_unfit.hidden, true); await a.els.me_read.onclick(); assert.equal(a.els.me_unfit.hidden, true, '아직 맞추지 않았다');
  a.whole.fitted = { 3: 0.4 }; a.whole.told(true); assert.equal(a.els.me_unfit.hidden, false); a.els.me_unfit.onclick(); assert.deepEqual(a.calls.at(-1), 'unfit'); assert.equal(a.els.me_unfit.hidden, true);
  // 몸이 안 보여서 못 맞췄으면 그대로 숨어 있다
  const b = panel({ camOn: true, arms: true }); await b.els.me_read.onclick(); b.whole.told(false); assert.equal(b.els.me_unfit.hidden, true);
});
test('읽는 차례: 얼굴을 새로 잰 뒤에 몸 비율을 재고, 몸이 안 보이면 얼굴만 읽었다고 알린다', () => {
  const whole = read('src/whole/whole.js'), app = read('src/room/app.js');
  assert.match(whole, /read\(body = true, told = \(\) => \{\}\) \{ return this\.start\(true, \(\) => \{ if \(body\) this\.fitBody\(6000, true\)\.then\(told\); else told\(false\); \}\); \}/);
  assert.match(whole, /async start\(again = false, then = null\) \{[\s\S]{0,260}const show = \(\) => \{ if \(!on\) return; make\(\); group\.visible = true; then\?\.\(\); \}; if \(!face\.fit \|\| again\) face\.learn\(onText, show\);/, '얼굴을 다 잰 뒤에 이어서 한다');
  assert.match(whole, /fitBody\(wait = 6000, after = false\) \{ if \(gauge\) return Promise\.resolve\(false\); onText\(after \? '이어서 몸 비율을 재요\. 어깨와 골반이 보이게 서 주세요\.' : /);
  assert.match(whole, /onText\(after \? '얼굴은 읽었어요\. 몸이 잘 안 보여서 몸 비율은 그대로 뒀어요\.' : /);
  assert.match(whole, /stop\(\) \{ on = false; face\.quit\(\); if \(gauge\) \{ const \{ done, timer \} = gauge; gauge = null; clearTimeout\(timer\); done\(false\); \} onText\(''\);/, '3D 나를 끄면 몸 비율 재기도 조용히 그만둔다 (끈 뒤에 안내 글이 뒤늦게 뜨지 않는다)');
  // 예시 인물에서 넘어올 때도 같은 길로 읽는다. 설정의 "내 모습으로 바꾸기"는 전처럼 얼굴만 새로 읽는다
  assert.match(app, /async function toMe\(read = \(\) => whole\.start\(true\)\) \{/); assert.match(app, /onText\('웹캠을 켤 수 없어서 내 모습으로 바꾸지 못했어요', true\); return; \}\n  await read\(\);\n\}/);
  assert.match(read('src/whole/panel.js'), /if \(sample\?\.on\) await sample\.toMe\(mine\); else \{ if \(!follow\.on\) \$\('cam'\)\.onclick\(\); await mine\(\); \}/);
});
test('방 화면에서 나를 읽는 단추는 "내 모습 읽기" 하나이고, 카드 바로 아래에 늘 보인다. 옛 이름은 어느 화면에도 없다', () => {
  const room = read('src/room/index.html'), reads = buttons(room).filter(([, name]) => /읽기|다시 재기|비율 재기|다시 빚기/.test(name)); assert.deepEqual(reads, [['me_read', '내 모습 읽기']]);
  const cards = room.indexOf('aria-label="캐릭터 고르기"'), at = room.indexOf('id="me_read"'), box = room.indexOf('id="mePanel"'); assert.ok(cards > 0 && cards < at && at < box, '카드 아래, 3D 나 칸 밖'); assert.doesNotMatch(/<button id="me_read"[^>]*>/.exec(room)[0], /hidden/);
  assert.deepEqual(buttons(room).find(([id]) => id === 'me_unfit'), ['me_unfit', '몸 비율 되돌리기']); assert.match(room, /<button id="me_unfit"[^>]* hidden>/);
  // 다른 화면의 읽는 단추도 같은 이름으로 부른다: 처음에는 "내 모습 읽기", 읽는 동안 "그만 읽기", 읽은 뒤 "다시 읽기"
  for (const page of ['src/index.html', 'src/soft/index.html', 'src/anime/index.html']) assert.ok(buttons(read(page)).some(([id, name]) => id === 'read' && name === '내 모습 읽기'), page);
  for (const code of ['src/app.js', 'src/soft/app.js', 'src/anime/app.js']) assert.ok(read(code).includes("busy ? '그만 읽기' : me.look ? '다시 읽기' : '내 모습 읽기'"), code);
  const all = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? all(path.join(dir, d.name)) : /\.(js|html)$/.test(d.name) ? [path.join(dir, d.name)] : []));
  for (const file of all('src')) assert.doesNotMatch(read(file), /내 얼굴 읽기|내 얼굴 다시 읽기|얼굴 다시 재기|내 몸 비율 재기|얼굴 다시 빚기/, file);
});

/* ---------- 병아리 카드와 "방으로" ---------- */
test('"방으로" 단추는 3D 방이 함께 있는 곳에서만 보인다', async () => {
  const link = () => ({ hidden: true }), ok = (body) => async () => ({ ok: true, json: async () => body });
  for (const where of ['home', 'server']) { const l = link(); assert.equal(await showRoomLink(l, ok({ where })), true); assert.equal(l.hidden, false, where); }
  // 파이썬 GNM 서버나 파일 하나로 연 곳: 답이 없거나, 없는 주소이거나, 물을 수 없다
  for (const ask of [ok({}), ok(null), async () => ({ ok: false, json: async () => ({ where: 'home' }) }), async () => { throw new Error('없는 주소'); }, () => { throw new TypeError('file: 에서는 못 묻는다'); }]) { const l = link(); assert.equal(await showRoomLink(l, ask), false); assert.equal(l.hidden, true); }
  assert.equal(await showRoomLink(null, ok({ where: 'home' })), false, '단추가 없는 화면');
});
test('병아리, 캐릭터 크게 보기, 입체 화면에 "방으로"가 있고, 방의 "나" 서랍에는 병아리 카드가, 실험실에는 남은 두 화면이 있다', () => {
  for (const [page, code] of [['src/index.html', 'src/app.js'], ['src/soft/index.html', 'src/soft/app.js'], ['src/anime/index.html', 'src/anime/app.js'], ['src/depth/index.html', 'src/depth/app.js']]) {
    const html = read(page); assert.equal(html.split('<a id="toroom" class="back" href="/room" hidden>방으로</a>').length, 2, page); assert.ok(html.indexOf('id="toroom"') > html.indexOf('<header>') && html.indexOf('id="toroom"') < html.indexOf('</header>'), page + ': 머리글 안');
    assert.match(html, /\.back \{[^}]*min-height: 44px;/, page + ': 손가락으로 누를 만큼 크다'); assert.match(read(code), /showRoomLink\(\$\('toroom'\)\);/, code);
  }
  const room = read('src/room/index.html'), app = read('src/room/app.js'), build = read('build.mjs');
  for (const [id, at, name] of [['link_soft', '/3d', '3D 병아리'], ['link_clay', '/clay', '찰흙 병아리']]) assert.match(room, new RegExp(`<a id="${id}" class="card" href="${at}" hidden>[\\s\\S]{0,140}<span>${name}</span></a>`));
  assert.match(app, /for \(const id of \['go_lab', 'link_soft', 'link_clay'\]\) \$\(id\)\.hidden = false;/, '내 컴퓨터에서 켠 서버에서도 보인다');
  assert.match(build, /const folder = \{ '\/': 'src', '\/clay': 'src', '\/3d': 'src\/soft',/, '내 컴퓨터의 서버에도 /clay 가 있다');
});
test('찰흙 병아리의 표정 막대는 단추를 켤 때만 나온다', () => {
  const html = read('src/index.html'); assert.deepEqual(buttons(html).find(([id]) => id === 'bars'), ['bars', '표정 막대']); assert.match(html, /<button id="bars" aria-pressed="false" hidden>/);
  assert.match(html, /#side:not\(\[data-bars="1"\]\) \.m \{ display: none; \}/); assert.doesNotMatch(html, /<div id="side"[^>]*data-bars/, '처음에는 꺼져 있다'); assert.equal(html.split('<div class="m">').length - 1, 5);
});

/* ---------- 입체 화면: 웹캠 입체만 ---------- */
test('입체 화면에는 웹캠 입체만 남고, 3D 얼굴 모델과 얼굴 읽는 프로그램을 쓰지 않는다', () => {
  const html = read('src/depth/index.html'), app = read('src/depth/app.js');
  assert.deepEqual(buttons(html).map(([id]) => id), ['cam', 'copy', 'dots', 'paint', 'fine', 'sway', 'room-front']); assert.match(html, /<title>입체 화면<\/title>/); assert.match(html, /<input id="deep" type="range"/); assert.equal(html.split('<canvas').length, 2, '그림은 하나');
  for (const gone of ['id="face"', 'id="me"', 'id="body"', 'id="again"', 'id="ratio"', 'id="hair"', 'GNM Head']) assert.ok(!html.includes(gone), gone); assert.match(html, /3D 나로 옮겼어요/, '어디로 갔는지 적어 둔다');
  assert.doesNotMatch(app, /me3d|whole\/|anime\/|tracker|GNM(?!\w)/i); for (const id of [...app.matchAll(/\$\('([\w-]+)'\)/g)].map((m) => m[1])) assert.ok(html.includes(`id="${id}"`), id + ' 가 화면 틀에 있다');
  assert.match(html, /\n  button \{[^}]*min-height: 44px;/, '단추는 44px 보다 작지 않다');
  assert.equal(inside('src/depth'), 'three.js r162 (MIT, Copyright (c) 2010-2024 three.js authors)', '묶여 들어가는 것은 three.js 뿐이다');
  assert.equal(inside('src/room'), '@pixiv/three-vrm 3.7.0 (MIT, Copyright (c) 2019-2026 pixiv Inc.), GNMModel.js, GNMBodyModel.js (Apache-2.0, google/xrblocks), three.js r162 (MIT, Copyright (c) 2010-2024 three.js authors), GNM 얼굴 틀과 FaceFit.js, FaceCorrespondence.js (Apache-2.0, google/gnm, google/xrblocks)');
  assert.equal(inside('src'), 'claymation 1.6.0 (MIT, Copyright (c) 2026 Narinthon Yangngam), three.js r162 (MIT, Copyright (c) 2010-2024 three.js authors)'); assert.equal(inside('src/soft'), inside('src') + ', GNM 얼굴 틀과 FaceFit.js, FaceCorrespondence.js (Apache-2.0, google/gnm, google/xrblocks)');
  const built = read('depth.html'); assert.ok(built.includes(`<!-- 들어 있는 오픈소스: ${inside('src/depth')} -->`), 'npm run build 로 다시 만들어 주세요'); for (const gone of ['assets-gnm', 'tasks-vision']) assert.ok(!built.includes(gone), gone + ' (3D 얼굴 모델과 얼굴 읽는 프로그램의 주소)'); assert.ok(read('room.html').includes('assets-gnm'), '3D 얼굴은 방 화면에 있다');
});
test('입체 화면의 카메라: 켜고 끄기, 기다리는 동안 끄기, 못 켰을 때의 까닭', async () => {
  const stopped = [], stream = (name) => ({ name, getTracks: () => [{ stop: () => stopped.push(name) }] }), video = { srcObject: null, played: 0, async play() { this.played++; } }; let asked = null, give = async () => stream('a');
  const cam = createCamera({ video, media: () => ({ getUserMedia: (want) => { asked = want; return give(); } }) });
  assert.equal(cam.on, false); assert.equal(await cam.start(), true); assert.equal(cam.on, true); assert.equal(video.srcObject.name, 'a'); assert.equal(video.played, 1); assert.deepEqual(asked, { video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }, audio: false }, '소리는 받지 않는다');
  cam.stop(); assert.deepEqual(stopped, ['a']); assert.equal(video.srcObject, null); assert.equal(cam.on, false);
  // 허락을 기다리는 동안 끄면, 뒤늦게 온 카메라는 바로 닫는다
  let open; give = () => new Promise((ok) => { open = ok; }); const late = cam.start(); cam.stop(); open(stream('b')); assert.equal(await late, false); assert.deepEqual(stopped, ['a', 'b']); assert.equal(video.srcObject, null);
  // 못 켠 까닭은 얼굴 읽는 쪽과 같은 이름이고, 이름마다 안내 글이 있다
  for (const [name, told] of [['NotAllowedError', 'denied'], ['SecurityError', 'denied'], ['NotFoundError', 'nocamera'], ['NotReadableError', 'busy'], ['OverconstrainedError', 'nocamera']]) { assert.equal(why({ name }), told); give = async () => { throw Object.assign(new Error('x'), { name }); }; await assert.rejects(cam.start(), (e) => e.message === told && e.cause.name === name); assert.ok(HINTS[told]); assert.equal(cam.on, false); }
  await assert.rejects(createCamera({ video, media: () => undefined }).start(), /unsupported/); assert.ok(HINTS.unsupported);
  assert.match(read('src/tracker.js'), /\{ NotAllowedError: 'denied', SecurityError: 'denied', NotFoundError: 'nocamera', NotReadableError: 'busy' \}\[error\?\.name\] \|\| 'nocamera'/, '얼굴 읽는 쪽과 같은 표');
});

/* ---------- 옛 주소 잇기 ---------- */
test('옛 "내 3D 얼굴" 주소는 방의 "나" 서랍으로 이어지고, 방은 그 서랍을 열되 웹캠은 스스로 켜지 않는다', () => {
  assert.deepEqual(MOVED, { '/me': '/room#me' }); const build = read('build.mjs'), app = read('src/room/app.js'), room = read('src/room/index.html');
  assert.match(build, /if \(Object\.hasOwn\(MOVED, req\.url\.split\('\?'\)\[0\]\)\) \{ res\.writeHead\(302, \{ Location: MOVED\[req\.url\.split\('\?'\)\[0\]\]/, '내 컴퓨터의 서버'); assert.doesNotMatch(build, /'\/me': 'src\/me3d'|'my-face\.html': 'src\/me3d'/);
  assert.ok(!fs.existsSync(path.join(root, 'src/me3d/app.js')) && !fs.existsSync(path.join(root, 'src/me3d/index.html')), '옛 화면의 틀과 코드는 없다'); for (const kept of ['face.js', 'head.js', 'twin.js', 'learn.js']) assert.ok(fs.existsSync(path.join(root, 'src/me3d', kept)), kept + ' 는 3D 나가 쓴다');
  const open = /const openMe = \(\) => \{([^\n]*)\}; openMe\(\); addEventListener\('hashchange', openMe\);/.exec(app); assert.ok(open, '들어올 때와 주소 끝이 바뀔 때 본다');
  assert.equal(open[1].trim(), "if (globalThis.location?.hash !== '#me' || live) return; $('me_moved').hidden = false; ui.show('me', $('open_me'));", '서랍만 연다. 웹캠 단추나 읽기 단추를 누르지 않는다');
  assert.match(room, /<p id="me_moved" class="tip" hidden>내 3D 얼굴 화면은 여기로 옮겼어요\./); assert.ok(room.indexOf('id="me_moved"') > room.indexOf('id="drawer_me"') && room.indexOf('id="me_moved"') < room.indexOf('aria-label="캐릭터 고르기"'));
});
test('옛 파일 my-face.html 은 3D 방으로 잇는 작은 안내 화면이다', () => {
  const page = moved().replaceAll('\r\n', '\n'), file = read('my-face.html'); assert.equal(file, page, 'npm run build 로 다시 만들어 주세요'); assert.ok(page.length < 6000, String(page.length));
  assert.match(page, /<title>내 3D 얼굴은 3D 방으로 옮겼어요<\/title>/); assert.match(page, /<a class="go" href="room\.html#me">3D 방 열기<\/a>/); assert.match(page, /\.go \{[^}]*min-height: 44px;/);
  // 서버에 함께 올려 둔 곳에서만 저절로 넘어간다. 더블클릭으로 연 파일은 곁에 room.html 이 있는지 알 수 없어서 단추로 간다
  assert.match(page, /if \(location\.protocol !== 'file:'\) fetch\('room\.html', \{ method: 'HEAD' \}\)\.then\(\(r\) => \{ if \(r\.ok\) location\.replace\('room\.html#me'\); \}\)\.catch\(\(\) => \{\}\);/);
  assert.doesNotMatch(page, /<!--APP-->|들어 있는 오픈소스|https?:\/\/(?!www\.w3\.org)/, '묶어 넣은 프로그램도, 바깥에서 받는 것도 없다'); assert.equal((page.match(/<script/g) || []).length, 1);
});
test('비밀번호 서버: /me 로 들어오면 방의 "나" 서랍으로 보내고, 비밀번호를 먼저 물었을 때도 들어온 뒤에 그 자리가 열린다', async () => {
  const password = ['test', 'only', 'moved', 'word'].join('-'), box = fs.mkdtempSync(path.join(os.tmpdir(), 'moved-')), server = createServer({ password, rooms: path.join(box, 'rooms'), models: path.join(box, 'models'), page: async (f) => 'page ' + f });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${server.address().port}`, call = (at, o = {}) => fetch(base + at, { redirect: 'manual', ...o, headers: { Origin: base, ...o.headers } });
  try {
    // 비밀번호 전: 들어가기 화면이 나오고, 갈 곳으로 새 자리가 적혀 있다
    const door = await call('/me'); assert.equal(door.status, 200); const text = await door.text(); assert.match(text, /type="password"/); assert.match(text, /<input type="hidden" name="next" value="\/room#me">/);
    const r = await call('/login', { method: 'POST', body: new URLSearchParams({ password, next: '/room#me' }) }); assert.equal(r.status, 303); assert.equal(r.headers.get('location'), '/room#me'); const h = { headers: { Cookie: r.headers.get('set-cookie').split(';')[0] } };
    // 비밀번호 뒤: 옛 주소는 새 자리로 넘기고, 다른 화면은 그대로 열린다
    const moved = await call('/me', h); assert.equal(moved.status, 302); assert.equal(moved.headers.get('location'), '/room#me'); assert.equal((await call('/me?x=1', h)).headers.get('location'), '/room#me');
    for (const [at, from] of [['/room', 'src/room'], ['/depth', 'src/depth'], ['/clay', 'src'], ['/3d', 'src/soft'], ['/anime', 'src/anime']]) assert.equal(await (await call(at, h)).text(), 'page ' + from, at);
    assert.equal((await call('/me', { ...h, method: 'POST' })).status, 405);
    // 우리 화면이 아닌 곳으로는 보내지 않는다 (남의 주소, 없는 화면, 옮긴 자리를 흉내 낸 주소)
    for (const next of ['https://example.com/', '//example.com', '/room#other', '/nowhere', '/room#me/../x', '']) { const again = await call('/login', { method: 'POST', body: new URLSearchParams({ password, next }) }); assert.equal(again.headers.get('location'), '/room', next); }
    const wrong = await call('/login', { method: 'POST', body: new URLSearchParams({ password: 'wrong', next: '/me' }) }); assert.equal(wrong.status, 401); assert.match(await wrong.text(), /name="next" value="\/room#me"/, '틀린 뒤에도 갈 곳을 기억한다');
  } finally { server.close(); server.closeAllConnections(); fs.rmSync(box, { recursive: true, force: true }); }
});
