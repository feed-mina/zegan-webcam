// 브라우저 탭에 보이는 작은 그림: 모든 화면에 한 번씩 들어가는지, 그림이 바깥 것을 부르지 않는지, 올려 둔 화면 파일과 비밀번호 서버의 화면에도 같은 그림이 있는지 본다
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { icon, make, moved } from '../build.mjs'; import { createServer } from '../server.mjs';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), svg = fs.readFileSync(path.join(root, 'src/icon.svg'), 'utf8').replace(/\r\n/g, '\n').trim();      // 윈도우에서 받으면 줄 끝이 \r\n 이다. 화면에 넣을 때와 같이 \n 으로 맞춰 견준다
const links = (page) => page.match(/<link rel="icon"[^>]*>/g) || [], drawn = (page) => decodeURIComponent(/ href="data:image\/svg\+xml,([^"]+)"/.exec(links(page)[0])[1]);
/** 화면의 머리글 안에 그림이 꼭 하나 있고, 그 그림이 src/icon.svg 와 같다 */
const has = (page, name) => { const end = page.indexOf('</head>'), head = page.slice(0, end); assert.ok(end > 0, name); assert.equal(links(head).length, 1, name); assert.equal(drawn(head), svg, name); };

test('그림은 작고, 스스로 다 그리며 바깥 것을 부르지 않는다', () => {
  assert.ok(svg.length < 1000, String(svg.length)); assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 32 32">/); assert.match(svg, /<\/svg>$/);
  assert.doesNotMatch(svg, /href|url\(|<script|<image|<style|<use|<foreignObject|<text|@import|\son\w+=/i);
});
test('제목 앞에 한 번만 넣고, 글자를 바꾸지 않고, 제목이 없는 글은 그대로 둔다', () => {
  const page = icon('<head><meta charset="utf-8"><title>방</title></head><body><title>그림 속 제목</title></body>'); has(page, '보기');
  assert.equal(page.replace(links(page)[0] + '\n', ''), '<head><meta charset="utf-8"><title>방</title></head><body><title>그림 속 제목</title></body>'); assert.match(links(page)[0], /^<link rel="icon" type="image\/svg\+xml" href="data:image\/svg\+xml,%3Csvg[^"<> ]+">$/);
  assert.equal(icon('page src/room'), 'page src/room'); assert.doesNotMatch(page, /%0D/i, '줄 끝의 \\r 은 넣지 않는다');
});
test('화면 틀마다 그림이 들어간다', () => {
  const folders = fs.readdirSync(path.join(root, 'src'), { withFileTypes: true }).filter((d) => d.isDirectory() && fs.existsSync(path.join(root, 'src', d.name, 'index.html'))).map((d) => path.join('src', d.name, 'index.html'));
  const files = ['src/index.html', ...folders, ...['src/door', 'src/moved'].flatMap((dir) => fs.readdirSync(path.join(root, dir)).filter((n) => n.endsWith('.html')).map((n) => path.join(dir, n)))]; assert.ok(files.length >= 8, String(files.length));      // 화면 여섯, 들어가기 화면, 옮긴 화면의 안내
  for (const f of files) has(icon(fs.readFileSync(path.join(root, f), 'utf8')), f);
});
test('만든 화면과 올려 둔 화면 파일에 지금 그림이 들어 있다', async () => {
  const phone = await make('src/phone'); has(phone, 'src/phone'); assert.ok(phone.indexOf('<link rel="icon"') < phone.indexOf('<script type="module">'));
  for (const name of ['clay-chick.html', 'soft-chick.html', 'anime.html', 'my-face.html', 'depth.html', 'room.html']) has(fs.readFileSync(path.join(root, name), 'utf8'), name + ' (npm run build 로 다시 만들어 주세요)');
  has(moved(), '옛 my-face.html 자리의 안내 화면');
});
test('비밀번호 서버의 들어가기 화면에도 그림이 있고, 들어오면 첫 화면인 방이 열린다', async () => {
  const password = ['test', 'only', 'icon', 'word'].join('-'), box = fs.mkdtempSync(path.join(os.tmpdir(), 'icon-')), server = createServer({ password, rooms: path.join(box, 'rooms'), models: path.join(box, 'models'), page: async (f) => 'page ' + f });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${server.address().port}`, call = (at, o = {}) => fetch(base + at, { redirect: 'manual', ...o, headers: { Origin: base, ...o.headers } });
  try {
    const door = await (await call('/room')).text(); assert.match(door, /type="password"/); has(door, '들어가기'); const wrong = await call('/login', { method: 'POST', body: new URLSearchParams({ password: 'wrong' }) }); assert.equal(wrong.status, 401); has(await wrong.text(), '틀렸을 때');
    const r = await call('/login', { method: 'POST', body: new URLSearchParams({ password }) }), h = { headers: { Cookie: r.headers.get('set-cookie').split(';')[0] } }; assert.equal(r.headers.get('location'), '/room'); assert.equal((await call('/', h)).headers.get('location'), '/room'); assert.equal(await (await call('/room', h)).text(), 'page src/room');      // 방 화면의 그림은 위의 "화면 틀마다"가 본다
  } finally { server.close(); server.closeAllConnections(); fs.rmSync(box, { recursive: true, force: true }); }
});
