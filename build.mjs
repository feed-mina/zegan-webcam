// node build.mjs         → 더블클릭으로 열리는 한 파일(clay-chick.html)을 만든다
// node build.mjs --serve → http://localhost:5173 에서 연다 (고치면 새로고침으로 바로 보인다)
import { build } from 'esbuild';
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'clay-chick.html');
export async function make() {
  const r = await build({ entryPoints: [path.join(here, 'src/app.js')], bundle: true, format: 'esm', minify: true, write: false, target: 'chrome110', charset: 'utf8', logLevel: 'error' });
  const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script').replaceAll('<!--', '<\\!--');
  return fs.readFileSync(path.join(here, 'src/index.html'), 'utf8').replace('<!--APP-->', () => `<!-- 들어 있는 오픈소스: claymation 1.6.0 (MIT, Copyright (c) 2026 Narinthon Yangngam), three.js r162 (MIT, Copyright (c) 2010-2024 three.js authors) -->\n<script type="module">\n${js}\n</script>`);
}
if (process.argv.includes('--serve')) {
  http.createServer(async (req, res) => {
    if (req.url.split('?')[0] !== '/') { res.writeHead(404); return res.end(); }
    try { const page = await make(); res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(page); }
    catch (e) { res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(String(e.message)); }
  }).listen(5173, 'localhost', () => console.log('크롬에서 여세요: http://localhost:5173'));
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const page = await make(); fs.writeFileSync(OUT, page); console.log(`clay-chick.html ${(page.length / 1024 / 1024).toFixed(2)} MB`);
}
