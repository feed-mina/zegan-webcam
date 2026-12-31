// node build.mjs         → 더블클릭으로 열리는 파일 세 개(clay-chick.html, soft-chick.html, my-face.html)와, 서버로 여는 anime.html 을 만든다
// node build.mjs --serve → http://localhost:5173 은 찰흙 병아리, http://localhost:5173/3d 는 3D 병아리, /anime 은 애니메이션 캐릭터, /room 은 캐릭터가 사는 방, /me 는 내 3D 얼굴 (고치면 새로고침으로 바로 보인다)
// node build.mjs --room  → 캐릭터 파일이 없으면 먼저 만들고, 서버를 켠 뒤 방 주소를 알려 준다
import { build } from 'esbuild';
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const PAGES = { 'clay-chick.html': 'src', 'soft-chick.html': 'src/soft', 'anime.html': 'src/anime', 'my-face.html': 'src/me3d' };
export async function make(folder = 'src') {
  const r = await build({ entryPoints: [path.join(here, folder, 'app.js')], bundle: true, format: 'esm', minify: true, write: false, loader: { '.glb': 'binary' }, target: 'chrome110', charset: 'utf8', logLevel: 'error' });
  const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script').replaceAll('<!--', '<\\!--');
  return fs.readFileSync(path.join(here, folder, 'index.html'), 'utf8').replace('<!--APP-->', () => `<!-- 들어 있는 오픈소스: ${['src/anime', 'src/room'].includes(folder) ? '@pixiv/three-vrm 3.7.0 (MIT, Copyright (c) 2019-2026 pixiv Inc.)' : folder === 'src/me3d' ? 'GNMModel.js (Apache-2.0, google/xrblocks)' : 'claymation 1.6.0 (MIT, Copyright (c) 2026 Narinthon Yangngam)'}, three.js r162 (MIT, Copyright (c) 2010-2024 three.js authors)${folder !== 'src' ? ', GNM 얼굴 틀과 FaceFit.js, FaceCorrespondence.js (Apache-2.0, google/gnm, google/xrblocks)' : ''} -->\n<script type="module">\n${js}\n</script>`);
}
const toRoom = process.argv.includes('--room');
if (toRoom && !fs.existsSync(path.join(here, 'anime/model/person.vrm'))) {
  console.log('캐릭터를 처음 한 번 만들어요. 약 64MB를 받아서 조금 걸려요.');
  const { make: person } = await import('./anime/make.mjs'), file = await person(); fs.mkdirSync(path.join(here, 'anime/model'), { recursive: true }); fs.writeFileSync(path.join(here, 'anime/model/person.vrm'), file);
}
if (toRoom || process.argv.includes('--serve')) {
  http.createServer(async (req, res) => {
    const folder = { '/': 'src', '/3d': 'src/soft', '/anime': 'src/anime', '/room': 'src/room', '/me': 'src/me3d' }[req.url.split('?')[0]];
    if (req.url === '/model/person.vrm') { const file = path.join(here, 'anime/model/person.vrm'); if (fs.existsSync(file)) { res.writeHead(200, { 'Content-Type': 'model/gltf-binary', 'Cache-Control': 'no-store' }); return res.end(fs.readFileSync(file)); } }
    if (!folder) { res.writeHead(404); return res.end(); }
    try { const page = await make(folder); res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(page); }
    catch (e) { res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(String(e.message)); }
  }).listen(5173, 'localhost', () => console.log(`크롬에서 여세요: http://localhost:5173${toRoom ? '/room' : ''}`));
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [name, folder] of Object.entries(PAGES)) { const page = await make(folder); fs.writeFileSync(path.join(here, name), page); console.log(`${name} ${(page.length / 1024 / 1024).toFixed(2)} MB`); }
}
