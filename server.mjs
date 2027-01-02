/*
 * 내 서버(VPS)에서 켜는 프로그램. 비밀번호를 넣은 사람만 화면과 방 파일을 볼 수 있고, 들어오면 목록 없이 바로 3D 방(/room)이 열린다. 다른 화면으로 가는 길은 방 화면의 "메뉴" 안에 있다. 핸드폰이 보낸 점을 scan/tidy.py 로 다듬는다. 방 화면이 만든 방송 영상은 live/relay.mjs 가 유튜브로 넘긴다.
 *
 *     SITE_PASSWORD='긴 비밀번호' node server.mjs      # http://localhost:8080
 *
 * https 는 앞에 선 Caddy 나 Traefik 이 맡는다 (deploy/private/README.md). 로그인은 메모리에만 있어서 프로그램을 다시 켜면 비밀번호를 한 번 더 묻는다.
 */
import { spawn } from 'node:child_process'; import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'; import fs from 'node:fs'; import { gzipSync } from 'node:zlib'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import { pipeline } from 'node:stream/promises'; import { fileURLToPath } from 'node:url';
import { icon, make, mine, MOVED, person } from './build.mjs'; import { createRelay } from './live/relay.mjs'; import { check, permit, readCloud } from './src/door/cloud.mjs'; import { createStore } from './src/door/store.mjs'; import { checkThings } from './src/door/things.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), DAY = 86400_000, STAY = 30 * DAY, KINDS = ['ply', 'spz', 'obj', 'glb'];
const PAGES = { '/clay': 'src', '/3d': 'src/soft', '/anime': 'src/anime', '/room': 'src/room', '/live': 'src/room', '/depth': 'src/depth', '/phone': 'src/phone' };
/** 비밀번호를 넣은 뒤에 보낼 수 있는 곳: 우리 화면의 주소와, 옮긴 화면이 이어지는 새 자리(MOVED 의 값) */
const GOALS = new Set([...Object.keys(PAGES), ...Object.values(MOVED)]);
const TYPES = { json: 'application/json; charset=utf-8', ply: 'application/octet-stream', png: 'image/png', vrm: 'model/gltf-binary' };

/** 파이썬으로 방을 다듬는다. 잘되면 마지막 안내 글을, 안 되면 까닭을 던진다 */
export const tidy = (file, out, { up, ceiling, floor } = {}, python, limit) => run(['tidy.py', file, '--out', out, ...(up ? ['--up', up, '--level', ...(Number.isFinite(floor) ? ['--floor=' + floor] : [])] : []), ...(ceiling ? ['--ceiling', String(ceiling)] : [])], python, limit);
/** 따로 찍은 두 방을 맞춰 하나로 합친다 */
export const join = (now, past, out, sources, python, limit) => run(['merge.py', now, past, '--out', out, '--sources=' + sources.join()], python, limit);
function run([script, ...args], python = process.env.PYTHON || 'python3', limit = 15 * 60_000) {
  return new Promise((ok, no) => {
    const job = spawn(python, [path.join(here, 'scan', script), ...args], { cwd: here, timeout: limit, killSignal: 'SIGKILL' }); let text = '', wrong = '';
    job.stdout.on('data', (d) => { text += d; }); job.stderr.on('data', (d) => { wrong += d; }); job.on('error', (e) => no(new Error('파이썬을 켜지 못했어요: ' + e.message)));
    job.on('close', (code, signal) => { if (code === 0) return ok(text.split(/\r?\n/).filter((l) => /^(합쳤어요|방 크기|캐릭터 자리|찾은 가구|확인해 주세요)/.test(l)).join(' · ')); const told = /멈췄어요: (.+)/.exec(wrong)?.[1]; if (!told) console.error(wrong.slice(-2000)); no(new Error(told || (signal ? '방이 너무 커서 시간 안에 다듬지 못했어요.' : '방을 다듬다가 멈췄어요. 더 밝은 곳에서 다시 찍어 주세요.'))); });
  });
}

export function createServer({ password, rooms = path.join(here, 'scan/out'), models = path.join(here, 'anime/model'), polish = tidy, blend = join, most = 200e6, hold = 10, cloud = null, page = make, now = Date.now, live = {} } = {}) {
  if (!password || password.length < 12) throw new Error('SITE_PASSWORD 를 12자 이상으로 정해 주세요');
  const hash = (t) => createHash('sha256').update(t).digest(), right = hash(password), inside = new Map(), misses = new Map(), pages = new Map(); let work = { state: 'idle', text: '' };
  const door = (name) => icon(fs.readFileSync(path.join(here, 'src/door', name), 'utf8'));
  /** 들어가기 화면. 들어가려던 화면을 적어 두었다가 비밀번호가 맞으면 그 화면으로 보낸다. 옮긴 화면의 옛 주소(MOVED)는 새 자리로 바꿔 적고, 우리 화면의 주소가 아니면 첫 화면인 3D 방으로 보낸다 */
  const goal = (at) => (Object.hasOwn(MOVED, at) ? MOVED[at] : GOALS.has(at) ? at : '/room'), ask = (at, why = '') => door('login.html').replace('<!--WHY-->', why).replace('action="/login">', `action="/login"><input type="hidden" name="next" value="${goal(at)}">`);
  const safe = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin', 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' };
  const send = (res, code, type, body, more = {}) => { res.writeHead(code, { 'Content-Type': type, ...safe, ...more }); res.end(body); };
  const text = (res, code, body, more) => send(res, code, 'text/plain; charset=utf-8', body, more), html = (res, code, body, more) => send(res, code, 'text/html; charset=utf-8', body, more);
  const ticket = (req) => /(?:^|;\s*)pass=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
  const known = (req) => { const t = ticket(req), until = t && inside.get(t); if (until && until > now()) return true; if (t) inside.delete(t); return false; };
  /** 다른 사이트가 시킨 부탁은 듣지 않는다 */
  const ours = (req) => { try { return new URL(req.headers.origin).host === req.headers.host; } catch { return false; } };
  /** 방송 보내기. 아래에서 비밀번호와 보낸 곳을 먼저 본 뒤에만 부른다 */
  const relay = createRelay({ server: true, from: ours, folder: path.join(here, 'live/out'), ...live });
  const who = (req) => (req.headers['x-forwarded-for'] || '').split(',').pop().trim() || req.socket.remoteAddress;

  async function login(req, res) {
    const ip = who(req), t = now(), m = misses.get(ip); if (m && m.until > t) return html(res, 429, ask('', `여러 번 틀려서 잠시 잠갔어요. ${Math.ceil((m.until - t) / 60_000)}분 뒤에 다시 해 주세요.`));
    let body = ''; for await (const d of req) { body += d; if (body.length > 2000) return text(res, 413, '너무 길어요'); }
    const form = new URLSearchParams(body), next = goal(form.get('next'));
    if (!timingSafeEqual(hash(form.get('password') || ''), right)) {
      if (misses.size > 5000) misses.clear(); const n = (m && t - m.at < DAY ? m.n : 0) + 1; misses.set(ip, { n, at: t, until: n % 5 === 0 ? t + Math.min(60, n) * 60_000 : 0 }); return html(res, 401, ask(next, '비밀번호가 달라요.'));
    }
    misses.delete(ip); for (const [k, v] of inside) if (v < t) inside.delete(k); const key = randomBytes(32).toString('base64url'); inside.set(key, t + STAY);
    text(res, 303, '', { Location: next, 'Set-Cookie': `pass=${key}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${STAY / 1000}` });
  }

  const store = createStore(rooms, hold), read = async (req, long = 2000) => { let t = ''; for await (const d of req) { t += d; if (t.length > long) throw new Error('너무 길어요'); } return JSON.parse(t || '{}'); }, json = (res, body) => send(res, 200, TYPES.json, JSON.stringify(body));

  /** 받은 점을 잠깐 저장하고 다듬는다. 잘됐을 때만 새 방을 쓰고 쓰던 방은 지난 방으로 옮긴다. 받은 파일은 잘되든 아니든 지운다 */
  async function upload(req, res, q) {
    const kind = q.get('kind'), up = q.get('up'), tall = Number(q.get('ceiling')), low = parseFloat(q.get('floor')); if (!KINDS.includes(kind)) return text(res, 400, 'PLY, SPZ, OBJ, GLB 파일만 읽을 수 있어요.');
    if (work.state === 'working') return text(res, 409, '다른 방을 다듬는 중이에요. 끝나면 다시 보내 주세요.'); if (Number(req.headers['content-length']) > most) return text(res, 413, `파일이 너무 커요. ${most / 1e6}MB 까지 보낼 수 있어요.`);
    work = { state: 'working', text: '' }; const box = fs.mkdtempSync(path.join(os.tmpdir(), 'room-')), file = path.join(box, 'raw.' + kind), out = path.join(box, 'out'); let size = 0; const clear = () => fs.rmSync(box, { recursive: true, force: true });
    try { await pipeline(req, async function* (from) { for await (const d of from) { if ((size += d.length) > most) throw new Error('too big'); yield d; } }, fs.createWriteStream(file)); }
    catch { clear(); work = { state: 'failed', text: '파일을 끝까지 받지 못했어요. 다시 보내 주세요.' }; return res.headersSent || res.destroyed ? undefined : text(res, 400, work.text); }
    text(res, 202, 'ok');
    try {
      const said = await polish(file, out, { up: up === 'y' ? 'y' : undefined, ceiling: tall >= 1.8 && tall <= 5 ? tall : undefined, ...(Math.abs(low) < 5 && { floor: low }) }); store.put(out, store.has(q.get('place')) ? q.get('place') : undefined); work = { state: 'done', text: said || '다듬었어요' };
    } catch (error) { work = { state: 'failed', text: error.message }; } finally { clear(); }
  }

  return Object.assign(http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x'), at = url.pathname, get = req.method === 'GET';
      if (at === '/health') return text(res, 200, 'ok'); if (at === '/robots.txt') return text(res, 200, 'User-agent: *\nDisallow: /\n');
      if (!get && !ours(req)) return text(res, 403, '이 화면에서만 할 수 있어요'); if (at === '/login' && req.method === 'POST') return await login(req, res);
      if (!known(req)) return at === '/' || Object.hasOwn(PAGES, at) || Object.hasOwn(MOVED, at) ? html(res, get ? 200 : 401, ask(at)) : text(res, 401, '비밀번호를 먼저 넣어 주세요');
      if (at === '/logout' && req.method === 'POST') { inside.delete(ticket(req)); return text(res, 303, '', { Location: '/', 'Set-Cookie': 'pass=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0' }); }
      if (at.startsWith('/live/')) { for (const k in safe) res.setHeader(k, safe[k]); return await relay.handle(req, res); }
      if (at === '/scan/upload' && req.method === 'POST') return await upload(req, res, url.searchParams);
      if (at === '/scan/room' && req.method === 'DELETE') { if (work.state === 'working') return text(res, 409, '다듬는 중에는 지울 수 없어요'); store.empty(); work = { state: 'idle', text: '' }; return text(res, 200, 'ok'); }
      const one = /^\/scan\/rooms\/(\d{1,16})(\.png)?$/.exec(at); if (at === '/scan/rooms' && get) return json(res, { ...store.list(), film: !!cloud });
      if (one && !get && !one[2]) {
        if (work.state === 'working') return text(res, 409, '다듬는 중에는 바꿀 수 없어요'); if (['POST', 'DELETE'].includes(req.method)) return (req.method === 'POST' ? store.use : store.drop)(one[1]) ? text(res, 200, 'ok') : text(res, 404, '그 방이 없어요');
      }
      if (at === '/scan/things') {      // 쓰는 방의 가구 목록
        if (get) return json(res, store.things() || { version: 1, things: [] }); if (!['PUT', 'POST'].includes(req.method)) return text(res, 405, '할 수 없는 일이에요'); let list; try { list = checkThings(await read(req, 30000)); } catch (error) { return text(res, 400, error instanceof SyntaxError ? '잘못된 부탁이에요' : error.message); }
        if (work.state === 'working') return text(res, 409, '다듬는 중에는 바꿀 수 없어요'); return store.things(list) ? json(res, list) : text(res, 404, '아직 찍은 방이 없어요');
      }
      if (at === '/scan/merge' && req.method === 'POST') {      // 지금 방과 지난 방을 합친다. 합치기 전의 두 방은 지난 방에 남는다
        if (work.state === 'working') return text(res, 409, '다른 방을 다듬는 중이에요. 끝나면 다시 눌러 주세요.'); let two; try { const { id } = await read(req); two = store.pair(/^\d{1,16}$/.test(id) ? id : '0'); } catch (error) { return text(res, 400, error instanceof SyntaxError ? '잘못된 부탁이에요' : error.message); }
        if (work.state === 'working') return text(res, 409, '다른 방을 다듬는 중이에요. 끝나면 다시 눌러 주세요.'); work = { state: 'working', text: '' }; text(res, 202, 'ok'); const box = fs.mkdtempSync(path.join(os.tmpdir(), 'room-')), out = path.join(box, 'out');
        try { const said = await blend(two.now, two.past, out, two.sources); store.put(out, two.place); work = { state: 'done', text: said || '합쳤어요' }; } catch (error) { work = { state: 'failed', text: error.message }; } finally { fs.rmSync(box, { recursive: true, force: true }); } return;
      }
      // 공간: POST /scan/places {name} 만들기, POST /scan/places/<id> {name} 이름 바꾸기, DELETE 방까지 지우기
      const spot = /^\/scan\/places(?:\/(\w{1,20}))?$/.exec(at); if (spot && !get) {
        if (work.state === 'working') return text(res, 409, '다듬는 중에는 바꿀 수 없어요');
        try { if (req.method === 'POST') return json(res, store.name((await read(req)).name, spot[1])); if (req.method === 'DELETE' && spot[1]) { store.close(spot[1]); return text(res, 200, 'ok'); } } catch (error) { return text(res, 400, error instanceof SyntaxError ? '잘못된 부탁이에요' : error.message); }
      }
      // 영상: 핸드폰이 Cloudinary 로 바로 올릴 수 있게 파일마다 한 시간짜리 서명을 준다
      if (at === '/scan/film' && req.method === 'POST') {
        if (!cloud) return text(res, 404, '영상 저장이 꺼져 있어요'); const q = await read(req).catch(() => ({})), place = store.places().find((p) => p.id === q.place), t = place && permit(cloud, { place, when: String(q.when), name: String(q.name), time: now() }); return t ? json(res, t) : text(res, 400, '잘못된 부탁이에요');
      }
      if (at === '/model/me' && ['POST', 'DELETE'].includes(req.method)) return mine(req, res, [req.headers.origin]);
      if (!get) return text(res, 405, '할 수 없는 일이에요'); if (at === '/') return text(res, 302, '', { Location: '/room' }); if (Object.hasOwn(MOVED, at)) return text(res, 302, '', { Location: MOVED[at] }); if (at === '/scan/status') return send(res, 200, TYPES.json, JSON.stringify(work));      // 첫 화면은 3D 방이다. 목록은 방 화면의 "메뉴" 안에 있다. 옮긴 화면의 옛 주소는 새 자리로 잇는다
      const file = { '/scan/room.json': [rooms, 'room.json'], '/scan/room.ply': [rooms, 'room.ply'], '/scan/room.png': [rooms, 'room.png'], '/model/person.vrm': [models, 'person.vrm'], '/model/me.vrm': [models, 'me.vrm'] }[at] || (one?.[2] && [store.picture(one[1])]);
      if (file) { const full = path.join(...file); if (!fs.existsSync(full)) return text(res, 404, '아직 없어요'); res.writeHead(200, { 'Content-Type': TYPES[full.split('.').pop()], 'Content-Length': fs.statSync(full).size, ...safe }); return await pipeline(fs.createReadStream(full), res).catch(() => {}); }
      const from = PAGES[at]; if (!from) return text(res, 404, '없는 주소예요'); if (!pages.has(from)) pages.set(from, page(from).then((t) => [Buffer.from(t), gzipSync(t)]).catch((e) => { pages.delete(from); throw e; })); const [plain, small] = await pages.get(from), zip = /\bgzip\b/.test(req.headers['accept-encoding'] || ''); html(res, 200, zip ? small : plain, { Vary: 'Accept-Encoding', ...(zip && { 'Content-Encoding': 'gzip' }) });
    } catch (error) { console.error(error); if (!res.headersSent) text(res, 500, '서버에서 문제가 생겼어요'); else res.destroy(); }
  }), { relay });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 8080, line = process.env.CLOUDINARY_URL, cloud = readCloud(line), server = createServer({ password: process.env.SITE_PASSWORD, cloud }); server.requestTimeout = 20 * 60_000;
  server.keepAliveTimeout = 150_000; server.headersTimeout = 160_000;      // Caddy 는 연결을 2분까지 다시 쓴다. 먼저 끊으면 가끔 502 가 난다
  if (cloud) check(cloud).then((why) => console.log(why ? `Cloudinary 에 영상을 저장할 수 없어요: ${why}` : 'Cloudinary 에 영상을 저장할 수 있어요')); else if (line) console.log('CLOUDINARY_URL 을 읽지 못했어요. cloudinary://열쇠:비밀@이름 꼴이어야 해요');
  server.listen(port, process.env.HOST || 'localhost', () => console.log(`켰어요: http://localhost:${port}`)); person().then(() => console.log('캐릭터 파일이 준비됐어요'), (e) => console.error('캐릭터를 만들지 못했어요:', e.message)); process.on('exit', server.relay.kill); process.on('SIGTERM', () => process.exit(0));
  console.log(server.relay.ready() ? '이 주소에서 유튜브로 방송할 수 있어요' : '영상 보내는 도구(ffmpeg)가 없어서 유튜브 방송은 꺼져 있어요');
}
