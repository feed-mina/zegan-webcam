/*
 * 방송 보내기: 방송 화면이 눌러 담은 영상 조각을 받아 ffmpeg 로 유튜브에 넘긴다. 브라우저는 유튜브에 바로 보낼 수 없어서 사이에 꼭 있어야 한다.
 * 도는 곳은 두 군데다. 내 컴퓨터(npm run live → http://localhost:5173/live)와, 비밀번호를 넣고 들어가는 내 서버(server.mjs).
 *
 * 영상은 브라우저가 이미 유튜브 규격(H.264)으로 눌러 담아 와서 그대로 넘기고, 소리만 유튜브가 받는 AAC 로 바꾼다. 그래서 느린 컴퓨터에서도 가볍다.
 * 스트림 키는 비밀번호와 같다. 파일에 적지 않고 이 프로그램의 메모리에만 두며, 밖으로 나가는 글에서는 가린다. 내 서버는 늘 켜져 있으므로 방송이 끝나면 바로 잊는다.
 */
import { spawn, spawnSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';

/** 유튜브가 방송을 받는 주소 (암호로 감싼 연결). 시험할 때만 LIVE_URL 로 바꾼다 */
export const HOME = 'rtmps://a.rtmps.youtube.com:443/live2/';
/** 유튜브 도움말의 설정값: 소리는 AAC, 1초에 128kbit, 44.1kHz, 양쪽 */
const AUDIO = ['-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2', '-af', 'aresample=async=1000'];
const MOST = 32e6;

/** 붙여 넣은 글에서 스트림 키만 꺼낸다. 주소째 붙여 넣어도 알아듣는다. 키가 아니면 null */
export function cleanKey(text) { const key = String(text ?? '').trim().replace(/^rtmps?:\/\/[^/\s]+\/live2\//i, ''); return /^[A-Za-z0-9_-]{16,80}$/.test(key) ? key : null; }

/** 밖으로 나가는 글에서 스트림 키를 가린다 */
export function scrub(text, key = '') { const t = String(text).replace(/(live2\/)[^\s'"]+/gi, '$1(가림)'); return key ? t.replaceAll(key, '(가림)') : t; }

/** ffmpeg 에 넘기는 말. file 을 주면 유튜브 대신 내 컴퓨터에 담는다 (연습) */
export const argsFor = ({ to, file }) => ['-hide_banner', '-loglevel', 'warning', '-nostats', '-progress', 'pipe:1', '-analyzeduration', '2000000', '-thread_queue_size', '512', '-f', 'matroska', '-i', 'pipe:0', '-map', '0:v:0', '-map', '0:a:0', '-c:v', 'copy', ...AUDIO,
  ...(file ? ['-movflags', '+faststart', '-y', file] : ['-f', 'flv', '-flvflags', 'no_duration_filesize', to])];

/** ffmpeg 를 찾는다: 정해 준 자리 → 늘 쓰는 자리 → 윈도우 설치 도구(winget)가 두는 자리. 막 설치해서 터미널을 다시 열지 않았어도 찾는다 */
export function findFfmpeg({ env = process.env, platform = process.platform, list = (d) => { try { return fs.readdirSync(d); } catch { return []; } }, works = (f) => spawnSync(f, ['-version'], { windowsHide: true, timeout: 10_000, stdio: 'ignore' }).status === 0 } = {}) {
  const spots = [env.FFMPEG, 'ffmpeg'];
  if (platform === 'win32' && env.LOCALAPPDATA) {
    const winget = path.win32.join(env.LOCALAPPDATA, 'Microsoft', 'WinGet'), packs = path.win32.join(winget, 'Packages'); spots.push(path.win32.join(winget, 'Links', 'ffmpeg.exe'));
    for (const p of list(packs).filter((n) => /ffmpeg/i.test(n))) for (const s of list(path.win32.join(packs, p))) spots.push(path.win32.join(packs, p, s, 'bin', 'ffmpeg.exe'));
  }
  return spots.find((f) => f && works(f)) || null;
}
/** ffmpeg 가 없을 때 알려 줄 한 줄 */
export const INSTALL = { win32: 'winget install --id Gyan.FFmpeg -e', darwin: 'brew install ffmpeg', linux: 'sudo apt install ffmpeg' };
export const howTo = (platform = process.platform) => INSTALL[platform] || INSTALL.linux;

/** ffmpeg 가 알려 주는 진행 상황을 숫자로. 영상을 그대로 넘길 때는 장수를 알려 주지 않아서, 장수는 화면이 센다 */
export function readProgress(text, was = {}) {
  const now = { ...was }; for (const line of String(text).split(/\r?\n/)) { const [k, v = ''] = line.split('='), n = parseFloat(v); if (k === 'bitrate' && n >= 0) now.kbps = Math.round(n); else if (k === 'total_size' && n >= 0) now.bytes = n; else if (k === 'out_time_us' && n >= 0) now.seconds = n / 1e6; } return now;
}

/** ffmpeg 가 멈춘 까닭을 사람 말로. early 면 한 번도 제대로 보내지 못한 것이다 */
export function why(text, early = false) {
  if (/Protocol not found|Unknown protocol/i.test(text)) return '이 ffmpeg 는 유튜브의 암호 연결을 쓸 수 없어요. ' + howTo() + ' 로 다시 설치해 주세요';
  if (/Failed to resolve|getaddrinfo|Name or service|No such host|nodename/i.test(text)) return '인터넷에 연결되어 있는지 확인해 주세요';
  if (/Could not find codec parameters|does not contain any stream|Invalid data found/i.test(text)) return '화면에서 온 영상을 읽지 못했어요. 크롬이나 엣지의 최신판에서 열어 주세요';
  if (early) return '유튜브가 영상을 받지 않았어요. 스트림 키를 다시 복사해 붙여 넣고, 유튜브에서 라이브 스트리밍이 켜져 있는지 봐 주세요';
  return '유튜브와 연결이 끊겼어요';
}

/**
 * from: 부탁을 들어줄 화면 주소들, 또는 부탁을 보고 들어줄지 정하는 함수. 다른 사이트가 시킨 부탁은 듣지 않는다.
 * server: 내 서버에서 돌 때. 키를 방송이 끝나면 잊고, 연습 영상은 keep(ms) 뒤에 지운다.
 * 부탁 네 가지: 켜기(/live/start), 영상 조각(/live/chunk), 끄기(/live/stop), 지금 상태(/live/status)
 */
export function createRelay({ from, folder, home = process.env.LIVE_URL || HOME, find = findFfmpeg, open = spawn, quiet = 25_000, patience = 30_000, linger = 8000, server = false, keep = 10 * 60_000, fresh = 10_000 } = {}) {
  const practice = path.join(folder, 'practice.mp4'), ours = typeof from === 'function' ? from : (req) => from.includes(req.headers.origin), clear = () => fs.rmSync(practice, { force: true }); let tool, job = null, kept = null, count = Math.floor(Math.random() * 1e6), looked = 0, sweep = null;
  if (server) clear();
  // 못 찾았으면 나중에 다시 찾아본다. 켜 둔 채로 설치해도 된다
  const ready = () => { if (!tool && Date.now() - looked > 2000) { looked = Date.now(); tool = find(); } return tool; };
  const status = () => ({ ready: !!ready(), where: server ? 'server' : 'home', install: howTo(), hasKey: !!kept, state: 'off', text: '', ...(job && { run: job.run, mode: job.mode, state: job.state, text: job.text, early: job.early, ...job.seen }) });

  /** page: 부탁한 창의 이름표. key: 유튜브로 보낼 때만 */
  function begin(mode, page, key = '') {
    fs.mkdirSync(folder, { recursive: true }); if (mode === 'practice') { clearTimeout(sweep); clear(); }
    const mine = { run: ++count, mode, page, key, state: 'starting', text: '', early: true, seen: {}, at: Date.now(), fed: Date.now(), wrong: '', next: 0, line: Promise.resolve() }; job = mine;
    const child = mine.child = open(tool, argsFor(mode === 'practice' ? { file: practice } : { to: home + key }), { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    child.stdin.on('error', () => { /* 끊긴 뒤에 쓴 조각은 버린다. 까닭은 close 에서 본다 */ });
    child.stdout.on('data', (d) => { mine.seen = readProgress(d, mine.seen); if (mine.state === 'starting' && mine.seen.seconds > 0) mine.state = 'on'; if (mine.seen.seconds > 8) mine.early = false; });
    child.stderr.on('data', (d) => { mine.wrong = (mine.wrong + d).slice(-4000); });
    child.on('error', (e) => { mine.wrong += e.message; finish(1); });
    const finish = (code) => {
      if (mine.over) return; mine.over = true; clearInterval(mine.watch); const asked = mine.state === 'ending';
      if (asked && (code === 0 || mode === 'live')) Object.assign(mine, { state: 'done', text: '' });      // 유튜브 쪽에서 먼저 닫아도, 내가 끝낸 것이면 잘 끝난 것이다
      else { const wrong = scrub(mine.wrong, key).trim(); if (wrong) console.error(wrong.split(/\r?\n/).slice(-3).join('\n')); Object.assign(mine, { state: 'failed', text: mine.text || (mode === 'practice' ? '연습 영상을 만들지 못했어요. 한 번 더 눌러 보고, 또 안 되면 "상태 복사"로 나온 글을 보여 주세요' : why(mine.wrong, mine.early)) }); }
      mine.key = ''; if (server && mode === 'practice') { sweep = setTimeout(clear, keep); sweep.unref?.(); }
      mine.letGo?.(); mine.closed?.();
    };
    child.on('close', finish);
    // 화면이 꺼졌거나, 유튜브가 대답이 없으면 붙들고 있지 않는다
    mine.watch = setInterval(() => { const t = Date.now(); if (mine.state === 'starting' && t - mine.at > patience) { mine.text = mode === 'practice' ? '영상이 만들어지지 않아서 멈췄어요. 화질을 "가볍게"로 바꿔 다시 해 주세요' : '유튜브가 대답하지 않아요. 잠시 뒤에 다시 해 주세요'; child.kill(); } else if (mine.state !== 'ending' && t - mine.fed > quiet) { mine.text = '방송 화면에서 영상이 오지 않아서 멈췄어요'; child.kill(); } }, 1000); mine.watch.unref?.();
    return mine;
  }
  /** 남은 조각까지 다 보낸 뒤에 끝낸다. 오래 걸리면 기다리지 않는다 */
  function end(mine = job) {
    if (!mine || mine.over) return Promise.resolve(); mine.state = 'ending';
    return new Promise((ok) => { const late = setTimeout(() => mine.child.kill(), linger), was = mine.closed; mine.closed = () => { clearTimeout(late); was?.(); ok(); }; mine.child.stdin.end(); });
  }
  /** 조각 하나를 넘긴다. ffmpeg 가 다 받아 갈 때까지 기다려서, 인터넷이 느리면 화면도 그만큼 천천히 보내게 한다 */
  const put = (mine, bytes) => (mine.over || mine.state === 'ending' ? null : new Promise((ok) => { mine.letGo = ok; mine.child.stdin.write(bytes, () => ok()); }));
  /** 다른 창이 지금 보내는 중인지. 그 창이 갑자기 꺼져서 조각이 한참 안 오면 자리를 내준다 */
  const taken = (page) => !!job && !job.over && job.state !== 'ending' && job.page !== page && Date.now() - job.fed < fresh;

  async function body(req) { const parts = []; let size = 0; for await (const d of req) { if ((size += d.length) > MOST) throw new Error('너무 커요'); parts.push(d); } return Buffer.concat(parts); }
  const json = (res, code, more = {}) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ ...status(), ...more })); };

  /** 이 묶음이 맡는 주소면 대답하고 true 를 돌려준다 */
  async function handle(req, res) {
    if (!req.url.startsWith('/live/')) return false; const url = new URL(req.url, 'http://x'), at = url.pathname, q = url.searchParams;
    try {
      if (req.method === 'GET' && at === '/live/status') { json(res, 200); return true; }
      if (req.method === 'GET' && at === '/live/practice.mp4' && fs.existsSync(practice) && !(job?.mode === 'practice' && !job.over)) { res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': fs.statSync(practice).size, 'Cache-Control': 'no-store' }); fs.createReadStream(practice).pipe(res); return true; }
      if (req.method !== 'POST') { json(res, 404, { text: '없는 주소예요' }); return true; }
      if (!ours(req)) { json(res, 403, { text: '방송 화면에서만 할 수 있어요' }); return true; }
      if (at === '/live/start') {
        const ask = JSON.parse((await body(req)).toString() || '{}'), mode = ask.mode === 'practice' ? 'practice' : 'live'; if (!ready()) { json(res, 409, { state: 'failed', text: '영상 보내는 도구(ffmpeg)가 없어요' }); return true; }
        let key = ''; if (mode === 'live') { key = ask.key ? cleanKey(ask.key) : kept; if (!key) { json(res, 400, { state: 'failed', text: ask.key ? '스트림 키 모양이 아니에요. 유튜브 스튜디오에서 다시 복사해 주세요' : '스트림 키를 붙여 넣어 주세요' }); return true; } }
        if (taken(ask.page)) { json(res, 409, { state: 'failed', text: '다른 창에서 보내는 중이에요. 그 창에서 끝낸 뒤에 다시 눌러 주세요' }); return true; }
        if (key && !server) kept = key; if (job && !job.over) await end(); begin(mode, ask.page, key); json(res, 200); return true;
      }
      if (at === '/live/chunk') {
        // 조각에는 번호가 있다. 인터넷이 끊겨 같은 조각이 두 번 오면 한 번만 쓰고, 빠진 번호가 있으면 영상이 깨지므로 새로 잇게 한다
        const bytes = await body(req), mine = job, n = q.has('n') ? Number(q.get('n')) : mine?.next; if (!mine || Number(q.get('run')) !== mine.run || mine.over || mine.state === 'ending') { json(res, 410); return true; }
        mine.fed = Date.now(); if (n > mine.next) { json(res, 409, { state: 'failed', text: '영상 조각이 빠졌어요' }); return true; }
        if (n === mine.next) { mine.next++; mine.line = mine.line.then(() => put(mine, bytes)); } await mine.line; mine.fed = Date.now(); json(res, mine.over ? 410 : 200); return true;
      }
      if (at === '/live/stop') { if (!q.has('page') || !job?.page || q.get('page') === job.page) await end(); json(res, 200); return true; }
      json(res, 404, { text: '없는 주소예요' });
    } catch (error) { if (!res.headersSent) json(res, 400, { text: scrub(error.message, job?.key || kept || '') }); else res.destroy(); }
    return true;
  }
  return { handle, status, end, ready, /** 프로그램을 끌 때 */ kill() { job?.child?.kill(); } };
}
