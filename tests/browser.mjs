// 진짜 브라우저로 보는 시험이 함께 쓰는 것: 컴퓨터에 깔린 크롬, 엣지, 크로미움을 찾아 창 없이 띄우고 말을 주고받는다. 깔아야 하는 것이 없다
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process';

/** 컴퓨터에 깔린 크롬, 엣지, 크로미움을 찾는다 */
export function browser() {
  const named = process.env.CHROME_PATH || process.env.CHROME_BIN; if (named) return fs.existsSync(named) ? named : null;
  const win = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean).flatMap((d) => ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe', 'Chromium/Application/chrome.exe'].map((f) => path.join(d, f)));
  const mac = ['Google Chrome.app/Contents/MacOS/Google Chrome', 'Microsoft Edge.app/Contents/MacOS/Microsoft Edge', 'Chromium.app/Contents/MacOS/Chromium'].map((f) => '/Applications/' + f);
  const linux = (process.env.PATH || '').split(path.delimiter).filter(Boolean).flatMap((d) => ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge'].map((n) => path.join(d, n)));
  return [...(process.platform === 'win32' ? win : process.platform === 'darwin' ? mac : linux)].find((f) => fs.existsSync(f)) || null;
}
/** 브라우저를 창 없이 띄우고, 브라우저가 열어 주는 통로(3번과 4번)로 말을 주고받는다. 깔아야 하는 것이 없다 */
export function launch(exe, folder, flags = []) {
  const root = typeof process.getuid === 'function' && process.getuid() === 0, more = [...flags, ...(process.env.CHROME_FLAGS || '').split(' ').filter(Boolean)];
  const child = spawn(exe, ['--headless=new', '--remote-debugging-pipe', '--user-data-dir=' + folder, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-component-update', '--disable-background-networking', '--disable-sync', '--disable-default-apps', '--no-pings', '--mute-audio', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=800,700', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', ...(root ? ['--no-sandbox'] : []), ...more, 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const waits = new Map(), heard = []; let id = 0, rest = '', dead = null;
  const fail = (why) => { dead ||= new Error(why); for (const w of waits.values()) w.no(dead); waits.clear(); };
  child.on('error', (e) => fail('브라우저를 켜지 못했어요: ' + e.message)); child.on('exit', (code) => fail('브라우저가 꺼졌어요 (' + code + ')')); for (const s of [child.stdio[3], child.stdio[4]]) s.on('error', () => {});
  child.stdio[4].setEncoding('utf8'); child.stdio[4].on('data', (d) => { rest += d; for (let i; (i = rest.indexOf('\0')) >= 0;) { const m = JSON.parse(rest.slice(0, i)); rest = rest.slice(i + 1); const w = m.id && waits.get(m.id); if (w) { waits.delete(m.id); if (m.error) w.no(new Error(m.error.message)); else w.ok(m.result); } else for (const f of heard) f(m); } });
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => { if (dead) return no(dead); waits.set(++id, { ok, no }); child.stdio[3].write(JSON.stringify({ id, method, params, ...(sessionId && { sessionId }) }) + '\0'); });
  const gone = () => child.exitCode !== null || child.signalCode !== null, left = (ms) => new Promise((ok) => { if (gone()) return ok(); const timer = setTimeout(ok, ms); child.once('exit', () => { clearTimeout(timer); ok(); }); });
  /** 브라우저에게 스스로 닫으라고 한 뒤 기다리고, 그래도 남아 있으면 끈다 */
  return { send, hear: (f) => heard.push(f), async close() { send('Browser.close').catch(() => {}); await left(5000); fail('닫음'); if (!gone()) { child.kill(); await left(3000); } } };
}
export const nap = (ms) => new Promise((ok) => setTimeout(ok, ms));
