// node build.mjs         → 더블클릭으로 열리는 파일 네 개(clay-chick.html, soft-chick.html, my-face.html, depth.html)와, 서버로 여는 anime.html 을 만든다
// node build.mjs --serve → http://localhost:5173 은 찰흙 병아리, http://localhost:5173/3d 는 3D 병아리, /anime 은 애니메이션 캐릭터, /room 은 캐릭터가 사는 방, /me 는 내 3D 얼굴, /depth 는 3D 얼굴과 입체 화면 (고치면 새로고침으로 바로 보인다)
// node build.mjs --room  → 캐릭터 파일이 없으면 먼저 만들고, 서버를 켠 뒤 방 주소를 알려 준다
// node build.mjs --live  → --room 과 같고, 방을 유튜브로 보내는 방송 화면(/live) 주소를 알려 준다
import { build } from 'esbuild';
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRelay, howTo } from './live/relay.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const PAGES = { 'clay-chick.html': 'src', 'soft-chick.html': 'src/soft', 'anime.html': 'src/anime', 'my-face.html': 'src/me3d', 'depth.html': 'src/depth', 'room.html': 'src/room' };
/** 브라우저 탭에 보이는 작은 그림(src/icon.svg)을 화면의 제목 앞에 넣는다. 그림이 화면 안에 들어 있어서 서버에 길을 따로 내지 않아도 되고, 파일 하나만 내주는 사이트에서도 보인다 */
export const icon = (page) => page.replace('<title>', () => `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${encodeURIComponent(fs.readFileSync(path.join(here, 'src/icon.svg'), 'utf8').trim())}">\n<title>`);
export async function make(folder = 'src') {
  const r = await build({ entryPoints: [path.join(here, folder, 'app.js')], bundle: true, format: 'esm', minify: true, write: false, loader: { '.glb': 'binary', '.jpg': 'binary' }, target: 'chrome110', charset: 'utf8', logLevel: 'error' });
  const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script').replaceAll('<!--', '<\\!--');
  return icon(fs.readFileSync(path.join(here, folder, 'index.html'), 'utf8')).replace('<!--APP-->', () => `<!-- 들어 있는 오픈소스: ${['src/anime', 'src/room'].includes(folder) ? '@pixiv/three-vrm 3.7.0 (MIT, Copyright (c) 2019-2026 pixiv Inc.)' : ['src/me3d', 'src/depth'].includes(folder) ? 'GNMModel.js (Apache-2.0, google/xrblocks)' : 'claymation 1.6.0 (MIT, Copyright (c) 2026 Narinthon Yangngam)'}, ${['src/anime', 'src/room'].includes(folder) ? 'GNMModel.js, GNMBodyModel.js (Apache-2.0, google/xrblocks), ' : ''}three.js r162 (MIT, Copyright (c) 2010-2024 three.js authors)${folder !== 'src' ? ', GNM 얼굴 틀과 FaceFit.js, FaceCorrespondence.js (Apache-2.0, google/gnm, google/xrblocks)' : ''} -->\n<script type="module">\n${js}\n</script>`);
}
const HERE = ['http://localhost:5173', 'http://127.0.0.1:5173'], ME = path.join(here, 'anime/model/me.vrm'); let making = false;
/** 내 모습 숫자를 받아 me.vrm 을 만든다. 사진은 오지 않는다. 이 화면에서 온 부탁만 듣고, 한 번에 하나만 만든다 */
export function mine(req, res, from = HERE) {
  const say = (code, text) => { res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(text); };
  if (!from.includes(req.headers.origin)) return say(403, '이 화면에서만 만들 수 있어요');
  if (req.method === 'DELETE') { fs.rmSync(ME, { force: true }); return say(200, 'ok'); }
  let body = ''; req.on('data', (d) => { body += d; if (body.length > 5000) req.destroy(); }); req.on('end', () => {
    if (making) return say(409, '이미 만드는 중이에요'); making = true;
    const job = spawn(process.execPath, [path.join(here, 'anime/make.mjs'), '--mine'], { cwd: here }); let wrong = ''; job.stderr.on('data', (d) => { wrong += d; }); job.on('error', (e) => { wrong += e.message; });
    job.on('close', (code) => { making = false; if (code) say(500, wrong.trim().slice(-300) || '만들지 못했어요'); else say(200, 'ok'); }); job.stdin.on('error', () => {}); job.stdin.end(body);
  });
}
const toLive = process.argv.includes('--live'), toRoom = toLive || process.argv.includes('--room');
/** 캐릭터 파일이 없으면 만든다 */
export async function person() {
  if (fs.existsSync(path.join(here, 'anime/model/person.vrm'))) return;
  console.log('캐릭터를 처음 한 번 만들어요. 약 64MB를 받아서 조금 걸려요.');
  const { make: body } = await import('./anime/make.mjs'), file = await body(); fs.mkdirSync(path.join(here, 'anime/model'), { recursive: true }); fs.writeFileSync(path.join(here, 'anime/model/person.vrm'), file);
}
if (toRoom) await person();
if (toRoom || process.argv.includes('--serve')) {
  const relay = createRelay({ from: HERE, folder: path.join(here, 'live/out') }); process.on('exit', relay.kill); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit());
  http.createServer(async (req, res) => {
    if (await relay.handle(req, res)) return;
    const folder = { '/': 'src', '/3d': 'src/soft', '/anime': 'src/anime', '/room': 'src/room', '/live': 'src/room', '/me': 'src/me3d', '/depth': 'src/depth' }[req.url.split('?')[0]];
    if (req.url === '/model/me' && ['POST', 'DELETE'].includes(req.method)) return mine(req, res);
    if (req.url === '/model/person.vrm' || req.url === '/model/me.vrm') { const file = path.join(here, 'anime', req.url); if (fs.existsSync(file)) { res.writeHead(200, { 'Content-Type': 'model/gltf-binary', 'Cache-Control': 'no-store' }); return res.end(fs.readFileSync(file)); } }
    if (['/scan/room.json', '/scan/room.ply', '/scan/room.png'].includes(req.url)) { const file = path.join(here, 'scan/out', path.basename(req.url)); if (fs.existsSync(file)) { res.writeHead(200, { 'Content-Type': req.url.endsWith('json') ? 'application/json; charset=utf-8' : req.url.endsWith('png') ? 'image/png' : 'application/octet-stream', 'Cache-Control': 'no-store' }); return res.end(fs.readFileSync(file)); } }
    if (!folder) { res.writeHead(404); return res.end(); }
    try { const page = await make(folder); res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(page); }
    catch (e) { res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(String(e.message)); }
  }).on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? '5173번을 다른 창이 이미 쓰고 있어요. 전에 켜 둔 창(npm run room 같은 것)을 끄고 다시 해 주세요.' : e.message); process.exit(1); }).listen(5173, 'localhost', () => { console.log(`크롬에서 여세요: http://localhost:5173${toLive ? '/live' : toRoom ? '/room' : ''}`); if (toLive && !relay.ready()) console.log(`영상 보내는 도구(ffmpeg)가 아직 없어요. 다른 터미널에서 이 줄을 한 번 실행해 주세요:\n  ${howTo()}`); });
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [name, folder] of Object.entries(PAGES)) { const page = await make(folder); fs.writeFileSync(path.join(here, name), page); console.log(`${name} ${(page.length / 1024 / 1024).toFixed(2)} MB`); }
}
