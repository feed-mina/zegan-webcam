// 방 화면의 메뉴와 서랍: 서랍이 한 번에 하나만 열리는지, Esc 로 닫히고 열었던 단추로 돌아가는지, 말풍선이 서랍과 단추를 비켜 서는지,
// 5초 동안 손을 떼면 단추가 숨고 움직이면 돌아오는지, 처음 온 날에만 세 걸음을 알려 주는지,
// 화면 틀(src/room/index.html)에 늘 보이는 단추가 다섯 개뿐이고 옛 목록의 갈 곳이 모두 메뉴 안에 남아 있는지,
// 그리고 방 안의 물건 세 개(모니터, 창문, 캐릭터)로 여는 곳이 메뉴로 여는 곳과 같은지, 꾸미기 화면에서 다른 단추가 숨는지 본다 (진짜 브라우저는 아니다. 진짜 크롬으로 재는 것은 cover.test.mjs)
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { DRAWERS, GO, STEPS, STEPS_DONE, THINGS, bubble, connectRest, connectUi, easeTurn, firstDay, onLeft, picture, raised, turnBy, turnName, twice, typing } from '../src/room/ui.js'; import { SCANS, SEATS, THEMES } from '../src/room/themes.js'; import { WISHES } from '../src/room/read.js'; import { COATS } from '../src/whole/coat.js'; import { MOVED } from '../build.mjs';
/** 윈도우에서는 git 이 줄 끝을 \r\n 으로 바꿔 받을 수 있다. 어느 쪽이든 같은 글로 읽는다 */
const here = import.meta.dirname, read = (name) => fs.readFileSync(path.join(here, name), 'utf8').replaceAll('\r\n', '\n'), html = read('../src/room/index.html'), app = read('../src/room/app.js');

/* ---------- 서랍 ---------- */
/** 가짜 화면: 이름표마다 숨김, 속성, 누르기만 있는 조각 */
function page() {
  const made = {}, state = { focus: null, keys: [], seen: [] }, body = { dataset: {} };
  const $ = (id) => (made[id] ||= { id, hidden: false, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] ?? null; }, focus() { state.focus = id; } });
  const ui = connectUi({ $, body, listen: (f) => state.keys.push(f), onChange: (name) => state.seen.push(name) });
  const open = () => Object.keys(DRAWERS).filter((n) => !$('drawer_' + n).hidden), key = (k, target = { tagName: 'BODY' }) => { const e = { key: k, target, stopped: false, preventDefault() { this.stopped = true; } }; for (const f of state.keys) f(e); return e; };
  return { $, ui, body, state, open, key, click: (id) => $(id).onclick() };
}
test('서랍은 한 번에 하나만 열리고, 연 단추에 열렸다고 적는다', () => {
  const p = page(); assert.deepEqual(p.open(), []); assert.equal(p.body.dataset.open, undefined); for (const id of ['menu', 'open_me', 'open_room']) assert.equal(p.$(id).attrs['aria-expanded'], 'false', id);
  p.click('menu'); assert.deepEqual(p.open(), ['menu']); assert.equal(p.body.dataset.open, 'menu'); assert.equal(p.$('menu').attrs['aria-expanded'], 'true'); assert.equal(p.state.focus, 'drawer_menu', '열면 서랍으로 간다');
  p.$('drawer_set').scrollTop = 90;
  p.click('go_set'); assert.deepEqual(p.open(), ['set']); assert.equal(p.$('drawer_set').scrollTop, 0, '늘 맨 위부터 보인다'); assert.equal(p.$('menu').attrs['aria-expanded'], 'true', '설정은 메뉴에서 들어가므로 메뉴 단추가 맡는다'); p.click('back_set'); assert.deepEqual(p.open(), ['menu']);
  p.click('go_me'); assert.deepEqual(p.open(), ['me']); assert.deepEqual([p.$('menu').attrs['aria-expanded'], p.$('open_me').attrs['aria-expanded']], ['false', 'true']);
  p.click('x_me'); assert.deepEqual(p.open(), []); assert.equal(p.body.dataset.open, undefined); assert.equal(p.state.focus, 'menu', '처음 열었던 단추로 돌아간다');
  // 아무 단추나 여러 번 눌러도 둘이 함께 열리지 않는다
  const all = ['menu', 'open_me', 'open_room', 'go_room', 'go_me', 'go_set', 'back_set', 'x_menu', 'x_set', 'x_me', 'x_room']; let seed = 7;
  for (let i = 0; i < 400; i++) { seed = (seed * 16807) % 2147483647; p.click(all[seed % all.length]); assert.ok(p.open().length <= 1, p.open().join()); assert.equal(p.body.dataset.open, p.open()[0]); }
  assert.deepEqual(p.state.seen.slice(0, 4), ['', 'menu', 'set', 'menu'], '열리고 닫힐 때마다 알려 준다');
});
test('같은 단추를 다시 누르거나 Esc 를 누르면 닫히고, 글을 쓰는 칸 안에서는 Esc 를 가로채지 않는다', () => {
  const p = page(); p.click('open_room'); assert.deepEqual(p.open(), ['room']); p.click('open_room'); assert.deepEqual(p.open(), []); assert.equal(p.state.focus, 'open_room');
  p.click('open_me'); const typed = p.key('Escape', { tagName: 'INPUT', type: 'number' }); assert.deepEqual(p.open(), ['me'], '숫자를 쓰는 중'); assert.equal(typed.stopped, false);
  p.key('a'); assert.deepEqual(p.open(), ['me']); const esc = p.key('Escape'); assert.deepEqual(p.open(), []); assert.equal(esc.stopped, true); assert.equal(p.state.focus, 'open_me');
  assert.equal(p.key('Escape').stopped, false, '열린 서랍이 없으면 다른 곳의 Esc 를 막지 않는다');
  // 방을 눌러 닫을 때는 단추로 돌아가지 않는다. 열었던 단추가 숨었으면 메뉴로 간다
  p.click('open_room'); p.state.focus = null; p.ui.close(false); assert.deepEqual(p.open(), []); assert.equal(p.state.focus, null);
  p.click('open_me'); p.$('open_me').hidden = true; p.ui.close(); assert.equal(p.state.focus, 'menu'); p.ui.show('없는 서랍'); assert.deepEqual(p.open(), []); assert.equal(p.ui.open, '');
});
test('글을 쓰거나 고르는 칸을 알아본다', () => {
  for (const [el, yes] of [[{ tagName: 'INPUT' }, true], [{ tagName: 'INPUT', type: 'password' }, true], [{ tagName: 'INPUT', type: 'range' }, false], [{ tagName: 'INPUT', type: 'checkbox' }, false], [{ tagName: 'TEXTAREA' }, true], [{ tagName: 'SELECT' }, true], [{ tagName: 'BUTTON' }, false], [{ tagName: 'DIV', isContentEditable: true }, true], [{ tagName: 'CANVAS' }, false], [null, false], [{}, false]]) assert.equal(typing(el), yes, JSON.stringify(el));
});
test('되돌릴 수 없는 일은 정한 시간 안에 두 번 눌러야 한다', () => {
  let t = 0; const sure = twice(8000, () => t); assert.equal(sure(), false); t = 7999; assert.equal(sure(), true); assert.equal(sure(), false, '한 번 하고 나면 처음부터'); t += 8001; assert.equal(sure(), false, '늦게 누르면 처음부터'); t += 10; assert.equal(sure(), true);
});

/* ---------- 손을 떼면 단추 숨기기 ---------- */
/** 가짜 창과 가짜 시계. pass(ms): 시간을 보낸다. fire(이름, 값): 창에서 일이 일어난다. move(): 마우스를 새 자리로 옮긴다 */
function idle({ ms = 5000, busy = () => false } = {}) {
  const heard = {}, seen = []; let t = 0, timers = [], id = 0, n = 0;
  const rest = connectRest({ ms, busy, onChange: (hidden, bare) => seen.push([hidden, bare]), listen: (name, f) => (heard[name] ||= []).push(f), set: (f, d) => { timers.push({ id: ++id, at: t + d, f }); return id; }, clear: (x) => { timers = timers.filter((w) => w.id !== x); }, now: () => t });
  const pass = (d) => { const end = t + d; for (let next; (next = timers.filter((w) => w.at <= end).sort((a, b) => a.at - b.at)[0]);) { t = next.at; timers = timers.filter((w) => w !== next); next.f(); } t = end; };
  const fire = (name, e = {}) => { const ev = { target: { tagName: 'BODY' }, stopped: false, kept: false, preventDefault() { this.stopped = true; }, stopPropagation() { this.kept = true; }, ...e }; for (const f of heard[name] || []) f(ev); return ev; };
  return { rest, seen, pass, fire, heard, move: () => fire('pointermove', { screenX: ++n, screenY: 7 }), same: () => fire('pointermove', { screenX: n, screenY: 7 }), key: (key, code = '', more = {}) => fire('keydown', { key, code, ...more }) };
}
test('5초 동안 손을 떼면 단추가 숨고, 움직이거나 누르면 바로 돌아온다. 처음 건드리기 전에는 숨기지 않는다', () => {
  const w = idle(); w.pass(600_000); assert.equal(w.rest.hidden, false, '막 들어온 사람의 단추는 숨기지 않는다'); assert.deepEqual(w.seen, []);
  w.move(); w.pass(4999); assert.equal(w.rest.hidden, false); w.pass(1); assert.equal(w.rest.hidden, true); assert.deepEqual(w.seen, [[true, false]]);
  w.move(); assert.equal(w.rest.hidden, false, '움직이면 바로'); assert.deepEqual(w.seen.at(-1), [false, false]);
  // 움직일 때마다 처음부터 다시 센다
  w.pass(3000); w.move(); w.pass(4999); assert.equal(w.rest.hidden, false); w.pass(1); assert.equal(w.rest.hidden, true);
  // 단추가 사라지면서 브라우저가 알리는 "제자리 움직임"은 움직인 것이 아니다. 자리가 바뀌어야 돌아온다
  w.same(); assert.equal(w.rest.hidden, true); w.move(); assert.equal(w.rest.hidden, false);
  // 화면에서의 자리를 늘 0 으로만 알려 주는 브라우저에서도, 창 안의 자리가 바뀌면 움직인 것이다
  const zero = idle(); zero.fire('pointermove', { screenX: 0, screenY: 0, clientX: 10, clientY: 10 }); zero.pass(5000); assert.equal(zero.rest.hidden, true); zero.fire('pointermove', { screenX: 0, screenY: 0, clientX: 10, clientY: 10 }); assert.equal(zero.rest.hidden, true); zero.fire('pointermove', { screenX: 0, screenY: 0, clientX: 11, clientY: 10 }); assert.equal(zero.rest.hidden, false);
  // 누르기, 휠, 자판, 초점 옮기기도 모두 "건드린 것"이다
  for (const [name, e] of [['pointerdown', {}], ['wheel', {}], ['keydown', { key: 'a', code: 'KeyA' }], ['keydown', { key: 'Tab', code: 'Tab' }], ['focusin', {}], ['click', {}]]) { w.pass(5000); assert.equal(w.rest.hidden, true, name); w.fire(name, e); assert.equal(w.rest.hidden, false, name + ' 로 돌아온다'); w.fire('pointerup'); w.pass(1000); }
  assert.ok(['pointermove', 'pointerdown', 'pointerup', 'pointercancel', 'click', 'wheel', 'focusin', 'keydown'].every((name) => w.heard[name]?.length === 1), Object.keys(w.heard).join());
  assert.equal(idle({ ms: 1200 }).rest.bare, false); const quick = idle({ ms: 1200 }); quick.move(); quick.pass(1200); assert.equal(quick.rest.hidden, true, '기다리는 시간을 바꿀 수 있다');
});
test('서랍이나 방송 칸이 열려 있으면 숨기지 않고, 닫히면 그때부터 다시 센다', () => {
  let open = true; const w = idle({ busy: () => open }); w.move(); w.pass(60_000); assert.equal(w.rest.check(), false, '열려 있는 동안'); assert.deepEqual(w.seen, []);
  open = false; assert.equal(w.rest.check(), false, '닫히자마자 숨기지 않는다'); w.pass(4999); assert.equal(w.rest.hidden, false); w.pass(1); assert.equal(w.rest.hidden, true);
  // 숨어 있는데 무언가 열리면 바로 보여 준다
  open = true; assert.equal(w.rest.check(), false); assert.deepEqual(w.seen.at(-1), [false, false]); w.key('h', 'KeyH'); assert.equal(w.rest.bare, false, '열려 있을 때는 H 로 숨기지 않는다'); open = false; w.rest.check(); w.pass(5000); assert.equal(w.rest.hidden, true);
  // 한 번도 건드리지 않았으면, 방을 다 불러온 뒤에도 세지 않는다
  let loading = true; const fresh = idle({ busy: () => loading }); fresh.rest.check(); loading = false; fresh.rest.check(); fresh.pass(60_000); assert.equal(fresh.rest.hidden, false);
});
test('숨어 있을 때 시작한 누르기는 단추를 보여 주기만 하고, 보이지 않던 단추를 누르지 않는다', () => {
  const w = idle(); w.move(); w.pass(5000); assert.equal(w.rest.hidden, true);
  w.fire('pointerdown'); assert.equal(w.rest.hidden, false); w.pass(150); w.fire('pointerup'); let click = w.fire('click'); assert.deepEqual([click.stopped, click.kept], [true, true], '그 누르기가 만든 click 은 버린다');
  w.fire('pointerdown'); w.fire('pointerup'); click = w.fire('click'); assert.deepEqual([click.stopped, click.kept], [false, false], '보이는 단추는 평소처럼 눌린다');
  // 숨어 있을 때 방을 끌어 돌렸다면(click 이 없다), 잠시 뒤 자판으로 누르는 것은 막지 않는다
  w.pass(5000); w.fire('pointerdown'); w.pass(2000); w.fire('pointerup'); w.pass(401); click = w.fire('click'); assert.equal(click.kept, false);
  // 손가락을 오래 대고 있다 떼도 버린다
  w.pass(5000); assert.equal(w.rest.hidden, true); w.fire('pointerdown'); w.pass(3000); w.fire('pointercancel'); w.fire('pointerup'); click = w.fire('click'); assert.equal(click.kept, true);
  // 자판: 숨어 있을 때의 Enter 와 스페이스는 보여 주기만 한다. 다른 글쇠는 막지 않는다
  for (const key of ['Enter', ' ']) { w.pass(5000); assert.equal(w.rest.hidden, true); const e = w.key(key); assert.equal(e.stopped, true, key); assert.equal(w.rest.hidden, false); assert.equal(w.key(key).stopped, false, '보일 때는 막지 않는다'); }
  w.pass(5000); assert.equal(w.key('Tab', 'Tab').stopped, false, 'Tab 은 단추를 보여 주고 다음 단추로 간다'); assert.equal(w.rest.hidden, false);
});
test('H 를 누르면 움직여도 단추를 숨긴 채로 두고, 다시 H 나 Esc, Tab, Enter, 스페이스를 누르면 돌아온다', () => {
  const w = idle(); w.key('h', 'KeyH'); assert.deepEqual([w.rest.hidden, w.rest.bare], [true, true]); assert.deepEqual(w.seen, [[true, true]]);
  w.move(); w.fire('pointerdown'); w.fire('wheel'); w.key('a', 'KeyA'); w.key('Shift', 'ShiftLeft'); w.pass(60_000); assert.equal(w.rest.bare, true, '움직이거나 다른 글쇠를 눌러도 그대로');
  w.key('ㅗ', 'KeyH'); assert.deepEqual([w.rest.hidden, w.rest.bare], [false, false], '한글 자판이어도 같은 글쇠다'); assert.deepEqual(w.seen.at(-1), [false, false]);
  for (const [key, stopped] of [['Escape', false], ['Tab', false], ['Enter', true], [' ', true]]) { w.key('H', 'KeyH'); assert.equal(w.rest.bare, true, key); const e = w.key(key); assert.equal(w.rest.hidden, false, key + ' 로 돌아온다'); assert.equal(e.stopped, stopped, key); }
  // 다른 일에 쓰는 글쇠와 함께 누르거나, 누르고 있어 되풀이되는 것, 글을 쓰거나 고르는 칸 안에서는 가로채지 않는다
  for (const more of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { repeat: true }, { target: { tagName: 'INPUT', type: 'text' } }, { target: { tagName: 'SELECT' } }, { target: { tagName: 'TEXTAREA' } }]) { w.key('h', 'KeyH', more); assert.equal(w.rest.bare, false, JSON.stringify(more)); }
  // 저절로 숨은 뒤에 H 를 누르면 화면만 보기로 바뀐다. 서랍을 열 때(show)는 화면만 보기를 끝낸다
  w.move(); w.pass(5000); assert.deepEqual([w.rest.hidden, w.rest.bare], [true, false]); w.key('h', 'KeyH'); assert.deepEqual([w.rest.hidden, w.rest.bare], [true, true]); assert.deepEqual(w.seen.slice(-2), [[true, false], [true, true]]);
  w.rest.show(); assert.deepEqual([w.rest.hidden, w.rest.bare], [false, false]); w.pass(5000); assert.deepEqual([w.rest.hidden, w.rest.bare], [true, false], '그 뒤로는 다시 5초를 센다');
});
test('새 안내가 단추를 가리키면 숨은 단추를 다시 보여 주고, 그때부터 다시 센다', () => {
  const w = idle(); w.rest.stir(); w.pass(60_000); assert.equal(w.rest.hidden, false, '한 번도 건드리지 않았으면 세지 않는다');
  w.move(); w.pass(5000); assert.equal(w.rest.hidden, true); w.rest.stir(); assert.equal(w.rest.hidden, false); w.pass(4999); assert.equal(w.rest.hidden, false); w.pass(1); assert.equal(w.rest.hidden, true);
  w.move(); w.pass(4900); w.rest.stir(); w.pass(4900); assert.equal(w.rest.hidden, false, '보이는 중에 안내가 나오면 그때부터 5초'); w.pass(100); assert.equal(w.rest.hidden, true);
  w.key('h', 'KeyH'); w.rest.stir(); assert.equal(w.rest.bare, true, '화면만 보기에서는 나오지 않는다');
});

/* ---------- 처음 온 날의 세 걸음 ---------- */
test('처음 온 날에만 세 걸음을 알려 주고, 순서를 바꿔 해도 마친 것으로 친다', () => {
  const store = {}, memo = { read: (k) => store[k] ?? null, write: (k, v) => { store[k] = v; } };
  const first = firstDay({ today: '2027-01-02', ...memo }); assert.equal(first.step, 0); assert.equal(store['room-first'], '2027-01-02', '처음 온 날을 적어 둔다');
  assert.equal(first.pass(2), true, '방부터 바꿔도 된다'); assert.equal(first.step, 0); assert.equal(store['room-steps'], '001'); assert.equal(first.pass(2), false, '이미 마친 걸음');
  assert.equal(first.pass(0), true); assert.equal(first.step, 1);
  // 같은 날 다시 열면 남은 걸음부터 이어진다
  const again = firstDay({ today: '2027-01-02', ...memo }); assert.equal(again.step, 1); assert.equal(again.pass(1), 'done', '셋을 다 마쳤다'); assert.equal(again.step, -1); assert.equal(store['room-steps'], '111'); assert.equal(again.pass(0), false);
  assert.equal(firstDay({ today: '2027-01-02', ...memo }).step, -1, '다 마친 날에는 다시 알려 주지 않는다');
  // 다음 날부터는 마치지 않았어도 알려 주지 않는다
  const half = { 'room-first': '2027-01-02', 'room-steps': '100' }, next = firstDay({ today: '2027-01-03', read: (k) => half[k] ?? null, write: (k, v) => { half[k] = v; } }); assert.equal(next.step, -1); assert.equal(next.pass(1), false); assert.deepEqual(half, { 'room-first': '2027-01-02', 'room-steps': '100' });
  // 적어 둘 수 없는 브라우저에서도 그대로 쓴다
  const blind = firstDay({ today: '2027-01-02' }); assert.equal(blind.step, 0); assert.equal(blind.pass(0), true); assert.equal(blind.pass(1), true); assert.equal(blind.pass(2), 'done'); assert.equal(blind.step, -1);
});
test('손 흔들기 걸음: 아래팔이 위를 향하면 손을 든 것이고, 팔을 못 읽어도 8초 뒤에는 넘어간다', () => {
  const down = { up: [0.30, -0.95, 0.06], fore: [0.10, -0.97, 0.22] }, wave = { up: [0.55, -0.70, 0.45], fore: [0.12, 0.95, 0.28] };
  assert.equal(raised({ armL: down, armR: down }), false, '두 팔을 내리고 있다'); assert.equal(raised({ armL: wave, armR: down }), true); assert.equal(raised({ armL: down, armR: wave }), true, '어느 팔이든');
  assert.equal(raised({ armL: { up: [1, 0, 0], fore: [0.98, 0.2, 0] }, armR: down }), false, '옆으로 뻗은 팔은 든 것이 아니다');
  assert.equal(raised({}), false, '팔을 읽지 못했다'); assert.equal(raised(null), false); assert.equal(raised({ armL: {} }), false);
  assert.match(app, /waved > 8 \|\| \(waved > 1\.5 && raised\(value\)\)/);
});
test('세 걸음은 웹캠 켜기, 손 흔들기, 방 바꾸기이고, 가리키는 단추가 화면에 있다', () => {
  assert.equal(STEPS.length, 3); assert.match(STEPS[0].text, /웹캠 켜기/); assert.match(STEPS[1].text, /손을 흔들어/); assert.match(STEPS[2].text, /방/); assert.match(STEPS_DONE, /5초/);
  assert.deepEqual(STEPS.map((s) => s.at), ['cam', '', 'open_room']); assert.equal(STEPS[0].soloAt, 'open_me'); for (const id of ['cam', 'open_me', 'open_room']) assert.ok(buttons(block('dock')).includes(id), id);
  for (const text of [...STEPS.flatMap((s) => [s.text, s.solo].filter(Boolean)), STEPS_DONE]) assert.ok(text.length <= 36, '말풍선 두세 줄 안에 들어가는 길이: ' + text);
  assert.match(html, /#dock button\.nudge\{[^}]*animation:nudge/); assert.match(app, /const coach = firstDay\(\{ today: new Date\(\)\.toLocaleDateString\('sv'\), \.\.\.memo \}\)/);
});

/* ---------- 돌려 보기와 크게 움직이기 ---------- */
test('돌려 보기: 앞모습, 옆모습, 뒷모습 단추와 막대가 같은 각도를 쓰고, 방송을 열면 앞모습으로 돌아온다', () => {
  assert.deepEqual([turnBy('front', 135), turnBy('back', 0), turnBy('side', 0), turnBy('side', 90), turnBy('side', -90), turnBy('side', 35)], [0, 180, 90, -90, 90, 90], '옆모습은 누를 때마다 왼쪽과 오른쪽이 바뀐다');
  assert.deepEqual([0, 90, -90, 180, -180, 35, -10].map(turnName), ['front', 'side', 'side', 'back', 'back', '', '']);
  // 천천히 돌아서 바라는 각도에 닿고, 지나치지 않는다. 1초에 15번만 그리는 PC 에서도 한 그림에 24도를 넘게 건너뛰지 않는다. 움직임 줄이기에서는 바로 간다
  for (const fps of [15, 24, 60]) { let a = 0, far = 0; for (let i = 0; i < fps * 3; i++) { const next = easeTurn(a, Math.PI, 1 / fps); assert.ok(next >= a && next <= Math.PI); far = Math.max(far, next - a); a = next; } assert.equal(a, Math.PI); assert.ok(far * 180 / Math.PI <= 24.1, `${fps}: ${far * 180 / Math.PI}`); } assert.equal(easeTurn(0, -Math.PI, 1 / 24, true), -Math.PI);
  assert.match(app, /turned = Math\.abs\(deg\) < 8 \? 0 : deg \* Math\.PI \/ 180; \$\('turn'\)\.value = deg; for \(const k of TURNS\) press\('turn_' \+ k, k === turnName\(turned && deg\)\);/); assert.match(app, /\$\('turn_' \+ k\)\.onclick = \(\) => turnTo\(turnBy\(k, Number\(\$\('turn'\)\.value\)\)\);/);
  assert.match(/function openLive\(\) \{[\s\S]*?\n\}/.exec(app)[0], /turnTo\(0\); enter\(\);/, '돌려 둔 뒷모습이 그대로 방송에 나가지 않는다');
});
test('크게 움직이기는 처음부터 켜져 있고, 끈 것을 이 브라우저가 기억한다', () => { assert.match(app, /\$\('big'\)\.onclick = \(\) => \{ setBig\(!follow\.big\); memo\.write\('room-big', follow\.big \? '1' : '0'\); \}; if \(memo\.read\('room-big'\) === '0'\) setBig\(false\);/); });

/* ---------- 말풍선 ---------- */
test('말풍선은 머리 위에 서고, 열린 서랍과 단추를 비켜 서고, 자리가 모자라도 사라지지 않는다', () => {
  const w = 211, h = 36, free = { left: 8, right: 650, top: 14, bottom: 481 }, head = { x: 329, y: 200 };
  assert.deepEqual(bubble({ head, w, h, free }), { x: 329, y: 190, tail: 0 });
  // 오른쪽에 서랍이 열리면 왼쪽으로 비켜 서고, 꼬리는 머리를 가리킨다
  const aside = bubble({ head, w, h, free: { ...free, right: 384 } }); assert.ok(aside.x + w / 2 <= 384.5, String(aside.x)); assert.equal(aside.tail, head.x - aside.x);
  const far = bubble({ head: { x: 640, y: 200 }, w, h, free: { ...free, right: 384 } }); assert.ok(Math.abs(far.tail) <= w / 2 - 19, '꼬리는 말풍선 밖으로 나가지 않는다');
  // 왼쪽 서랍, 화면 아래와 위
  const left = bubble({ head: { x: 100, y: 200 }, w, h, free: { ...free, left: 274 } }); assert.ok(left.x - w / 2 >= 273.5); assert.equal(bubble({ head: { x: 329, y: 560 }, w, h, free }).y, 481, '아래 단추 줄 위로 내려가지 않는다'); assert.equal(bubble({ head: { x: 329, y: 20 }, w, h, free }).y, 14 + h, '화면 위로 나가지 않는다');
  // 메뉴 단추나 웹캠 그림과 겹치면 그 아래로 내려간다. 겹치지 않으면 그대로다
  const menu = { left: 14, right: 106, top: 14, bottom: 58 }, cam = { left: 532, right: 644, top: 14, bottom: 98 };
  assert.equal(bubble({ head: { x: 60, y: 40 }, w, h, free, blocks: [menu, cam] }).y, 58 + 6 + h); assert.equal(bubble({ head: { x: 600, y: 60 }, w, h, free, blocks: [menu, cam] }).y, 98 + 6 + h); assert.deepEqual(bubble({ head, w, h, free, blocks: [menu, cam] }), { x: 329, y: 190, tail: 0 });
  for (const b of [menu, cam]) for (let x = 0; x <= 660; x += 20) for (let y = 0; y <= 300; y += 10) { const at = bubble({ head: { x, y }, w, h, free, blocks: [menu, cam] }), apart = at.x + w / 2 <= b.left || at.x - w / 2 >= b.right || at.y <= b.top || at.y - h >= b.bottom; assert.ok(apart, `${x},${y} → ${JSON.stringify(at)}`); }
  // 눕힌 핸드폰에서 서랍을 열면 웹캠 그림과 두 사람 안내가 머리 바로 위까지 온다. 아래로 내려가면 얼굴을 가리므로 옆으로 비킨다
  const face = { x: 395, y: 130 }, room = { left: 8, right: 574, top: 14, bottom: 286 }, near = [menu, { left: 454, right: 566, top: 14, bottom: 98 }, { left: 382, right: 566, top: 104, bottom: 130 }], by = bubble({ head: face, w, h, free: room, blocks: near });
  assert.ok(by.y <= face.y, '얼굴을 가린다: ' + JSON.stringify(by)); assert.ok(by.x + w / 2 <= 382 - 5 && by.x - w / 2 >= room.left, JSON.stringify(by)); assert.equal(by.tail, Math.round(w / 2 - 20), '꼬리는 머리 쪽 끝에 있다');
  // 얼굴을 크게 보면 머리가 화면 위에 닿아 말풍선이 눈을 가린다. 그때는 턱 밑으로 옮기고, 꼬리는 위의 얼굴을 가리킨다
  const big = { head: { x: 200, y: 60 }, chin: 290, w, h, free: { ...free, right: 384 }, blocks: [menu, { left: 268, right: 380, top: 14, bottom: 98 }] }, low = bubble(big); assert.deepEqual(low, { x: 200, y: 290 + 14 + h, tail: 0, under: true }); assert.equal(bubble({ ...big, chin: undefined }).y, 98 + 6 + h, '턱을 모르면 전처럼 둔다');
  assert.equal(bubble({ ...big, chin: 460 }).under, undefined, '턱 밑에 자리가 없으면 그대로 둔다'); assert.equal(bubble({ head, chin: 260, w, h, free }).under, undefined, '머리 위에 자리가 있으면 머리 위다'); assert.equal(bubble({ ...big, blocks: [...big.blocks, { left: 150, right: 300, top: 300, bottom: 360 }] }).under, undefined, '턱 밑이 막혀 있으면 그대로 둔다');
  const edge = { head: { x: 329, y: 5 }, chin: 205, w, h, free }; assert.equal(bubble(edge).under, undefined); assert.equal(bubble({ ...edge, under: true }).under, true, '한번 내려가면 조금 움직여도 오가지 않는다');
  // 자리가 말풍선보다 좁아도 자리를 돌려준다. 카메라를 쓸 수 없다는 알림도 이 말풍선으로 나오기 때문이다
  const tight = bubble({ head, w, h, free: { left: 300, right: 400, top: 14, bottom: 30 } }); assert.ok(Number.isFinite(tight.x) && Number.isFinite(tight.y) && Number.isFinite(tight.tail), JSON.stringify(tight));
});

/* ---------- 방 카드의 작은 그림 ---------- */
test('방 카드의 그림은 테마의 색으로만 그리고, 바깥 그림을 부르지 않는다', () => {
  const all = { ...THEMES, ...SEATS, ...SCANS }; assert.deepEqual(Object.keys(all), ['cozy', 'neon', 'forest', 'wizard', 'myroom']); const seen = new Set();
  for (const [id, t] of Object.entries(all)) {
    const css = picture(id, t); assert.ok(css.split('no-repeat').length > 4, id); assert.equal(css.split('(').length, css.split(')').length, id + ' 괄호'); assert.doesNotMatch(css, /undefined|NaN|https?:|data:/, id); assert.ok(!seen.has(css), id + ' 그림이 다른 방과 같다'); seen.add(css);
    assert.doesNotMatch(css, /url\(/, id);
  }
});
test('열린 칸이 어느 쪽에 붙어 있는지는 남은 자리로 가른다. 좁은 창의 가구 놓기 칸은 절반을 넘게 차지해도 오른쪽 칸이다', () => {
  for (const [left, right, W, yes] of [[12, 266, 658, true], [392, 646, 658, false], [262, 642, 658, false], [12, 266, 844, true], [1174, 1428, 1440, false], [1044, 1424, 1440, false]]) assert.equal(onLeft({ left, right }, W), yes, `${left}~${right} / ${W}`);
});

/* ---------- 화면 틀 ---------- */
/** 이름표가 id 인 조각을 통째로 꺼낸다 (같은 종류의 꼬리표가 겹쳐 있어도 짝을 맞춘다) */
function block(id) {
  const start = new RegExp(`<(\\w+)[^>]*\\sid="${id}"[^>]*>`).exec(html); assert.ok(start, id); const tag = start[1], walk = new RegExp(`<${tag}\\b[^>]*>|</${tag}>`, 'g'); walk.lastIndex = start.index; let deep = 0;
  for (let m; (m = walk.exec(html));) { deep += m[0][1] === '/' ? -1 : 1; if (!deep) return html.slice(start.index, m.index + m[0].length); } assert.fail(id + ' 가 닫히지 않았다');
}
const buttons = (t) => [...t.matchAll(/<button\b[^>]*>/g)].map((m) => /\sid="(\w+)"/.exec(m[0])?.[1] || ''), opening = (id) => new RegExp(`<\\w+[^>]*\\sid="${id}"[^>]*>`).exec(html)[0];
test('늘 보이는 단추는 메뉴와 아래 네 개뿐이고, 나머지 단추는 모두 서랍이나 칸 안에 있다', () => {
  assert.deepEqual(buttons(block('dock')), ['cam', 'open_me', 'open_room', 'golive']); assert.deepEqual(buttons(html.slice(html.indexOf('<footer>'), html.indexOf('</footer>'))), ['menu', 'cam', 'open_me', 'open_room', 'golive']);
  assert.match(block('menu'), />메뉴<\/button>$/, '그림만 있는 단추가 아니라 "메뉴"라고 적는다'); for (const [id, name] of [['cam', '웹캠 켜기'], ['open_me', '나'], ['open_room', '방'], ['golive', '방송']]) assert.ok(block(id).includes(`>${name}</span>`), id);
  // 서랍과 칸 밖에 있는 단추가 없다: 전체 단추 수 = 늘 보이는 다섯 + 서랍 네 칸 + 두 사람 안내의 맞바꾸기 + 가구 놓기 칸 + 방송 칸
  const inside = [...Object.keys(DRAWERS).map((n) => 'drawer_' + n), 'pair', 'planPanel', 'livePanel'].reduce((n, id) => n + buttons(block(id)).length, 0); assert.equal(buttons(html).length, 5 + inside);
  for (const name in DRAWERS) { const t = opening('drawer_' + name); assert.match(t, /\shidden>$/, name + ' 서랍은 닫힌 채로 시작한다'); assert.match(t, /aria-label="[^"]+"/); assert.ok(buttons(block('drawer_' + name)).includes('x_' + name), name + ' 닫기 단추'); assert.ok(html.includes(`id="${DRAWERS[name]}"`)); }
  for (const id of ['menu', 'open_me', 'open_room']) assert.match(opening(id), /aria-expanded="false" aria-controls="drawer_\w+"/, id);
  assert.match(html, /\nbutton\{[^}]*min-height:44px/, '단추는 44px 보다 작지 않다'); assert.match(html, /#dock button\{[^}]*width:68px;height:56px/);
});
test('옛 목록의 갈 곳과 옮겨 온 단추가 모두 메뉴와 서랍 안에 남아 있다', () => {
  const menu = block('drawer_menu'), set = block('drawer_set'), me = block('drawer_me'), room = block('drawer_room');
  // 메뉴: 방, 나, 방송, 내 방 찍기, 실험실, 설정, 나가기
  assert.deepEqual(buttons(menu), ['x_menu', 'go_room', 'go_me', 'go_live', 'go_set', '']); assert.match(menu, /<a id="go_lab"[^>]* href="\/depth" hidden>/, '실험실은 입체 화면 하나라서 바로 간다'); assert.match(menu, /<a id="link_phone"[^>]* href="\/phone" hidden>/); assert.match(menu, /<form id="leave" method="post" action="\/logout" hidden><button class="item">/);
  for (const at of ['/me', '/anime']) assert.ok(!html.includes(`href="${at}"`), at + ' 는 방으로 합쳐서 따로 가는 길이 없다'); for (const [id, at] of [['link_soft', '/3d'], ['link_clay', '/clay']]) assert.match(me, new RegExp(`<a id="${id}"[^>]* href="${at}" hidden>`));
  // 다른 화면으로 가는 길, 나가기, 지우기, 방송은 숨긴 채로 시작한다. 서버가 있다고 답한 곳에서만 app.js 가 드러낸다 (파일 하나로 올린 누구나 보는 판에는 없다)
  for (const id of ['golive', 'go_live', 'link_phone', 'go_lab', 'link_soft', 'link_clay', 'leave', 'danger']) { assert.match(opening(id), /\shidden>$/, id); assert.ok(app.includes(`'${id}'`), id + ' 를 드러내는 곳'); }
  // 병아리 둘과 실험실은 내 컴퓨터에서 켠 판에도 있다. 내 방 찍기, 나가기, 지우기는 비밀번호로 들어온 내 서버에만 있다
  assert.match(app, /fetch\('\/live\/status'\)[^\n]*if \(!s\?\.where\) return;[^\n]*reveal\('golive', 'go_live', 'link_soft', 'link_clay', 'go_lab'\); if \(s\.where === 'server'\) reveal\('link_phone', 'leave', 'danger'\); \}\)/); assert.match(app, /if \(gnm\) reveal\('link_soft', 'link_clay'\);/);
  // 설정: 가볍게, 예시 인물, 상태 복사, 쓰인 자료, 개인정보, 내 방 모두 지우기
  assert.deepEqual(buttons(set), ['back_set', 'x_set', 'light', 'sample', 'copy', 'studio_camera_refresh', 'studio_camera_start', 'studio_pose_start', 'studio_camera_stop', 'studio_cal_capture', 'studio_cal_add', 'studio_cal_undo', 'studio_cal_make', 'studio_cal_delete', 'studio_calibration_apply', 'studio_calibration_clear', 'studio_physics_apply', 'studio_physics_clear', 'wipe']); assert.ok(set.includes('3D model: anime-body (Model Data Terms 1.1) <a href="https://github.com/aigamedev916/anime-body"'), '캐릭터 모델의 출처 글'); assert.ok(set.includes('<a href="https://github.com/google/gnm" target="_blank" rel="noopener">Google GNM</a> (Apache-2.0)')); assert.ok(set.includes('저장하거나 보내지 않아요'));
  assert.ok(block('danger').includes('id="wipe"')); assert.match(set, /<details class="more" id="studio_cameras">/); assert.match(opening('wizard_controls'), /\shidden\s/); assert.doesNotMatch(app, /confirm\(/, '지우기는 창을 띄워 묻지 않고 두 번 누르게 한다'); assert.match(app, /fetch\('\/scan\/room', \{ method: 'DELETE' \}\)/);
  // 나: 캐릭터 카드, 옷과 머리, 몸도 따라 하기, 두 사람 보기, 지금을 정면으로. 방: 보는 거리, 방 카드, 꾸미기 시작 (공간, 깔끔한 방으로 보기, 가구 놓기는 꾸미기 화면 안에 있다)
  for (const id of ['toon', 'body3d', 'me_body', 'arms', 'two', 'center']) assert.ok(buttons(me).includes(id), id); assert.ok(me.includes('<details id="me_more" class="more"><summary>옷과 머리 고르기</summary>')); for (const id of ['me_try', 'mePanel', 'me_outfit', 'me_doll']) assert.ok(me.includes(`id="${id}"`), id);
  assert.deepEqual(buttons(room), ['x_room', 'far', 'near', 'zoom', 'overview', 'wizard_candles', 'wizard_books', 'wizard_orb', 'wizard_reset', 'plan']); for (const id of ['themes', 'roomtools']) assert.ok(room.includes(`id="${id}"`), id); for (const id of ['space', 'clean', 'plan_map']) assert.ok(block('planPanel').includes(`id="${id}"`), id);
});
test('방으로 합친 두 화면(애니메이션 캐릭터, 내 3D 얼굴)에서 하던 일이 나, 방, 설정 안에 빠짐없이 있다', () => {
  const me = block('drawer_me'), room = block('drawer_room'), set = block('drawer_set'), dock = block('dock'), value = (id) => [...block(id).matchAll(/value="([^"]*)"/g)].map((m) => m[1]);
  // 애니메이션 캐릭터 화면: 크게 움직이기, 나 닮은 캐릭터(고르는 칸 일곱, 만들기, 지우기), 얼굴/윗몸/온몸 보기, 끌어서 돌려 보기, GNM 으로 읽기
  assert.match(opening('big'), /aria-pressed="true"/, '크게 움직이기는 처음부터 켜져 있다'); for (const id of ['like', 'read', 'erase', 'make', 'gnm']) assert.ok(buttons(me).includes(id), id); for (const id of ['like', 'gnm', 'erase']) assert.match(opening(id), /\shidden>$/, id + ' 는 쓸 수 있을 때만 나온다');
  for (const [k, list] of Object.entries({ hair: ['auto', 'short', 'bob', 'long', 'tied'], bangs: ['auto', 'yes', 'no'], wave: ['', '1'], dye: ['auto', 'black', 'dark', 'brown', 'light', 'blond', 'gray'], eye: ['auto', 'dark', 'brown', 'hazel', 'green', 'blue', 'gray'], tone: ['-0.8', '-0.4', '0', '0.4', '0.8'], amount: ['0.5', '1', '1.6'] })) { assert.ok(me.includes(`id="w_${k}"`), k); assert.deepEqual(value('w_' + k), list, k); } assert.deepEqual(WISHES, ['hair', 'bangs', 'wave', 'dye', 'eye', 'tone', 'amount']);
  for (const id of ['far', 'near', 'zoom']) assert.ok(buttons(room).includes(id), id); assert.match(opening('turn'), /type="range" min="-180" max="180"/, '옆모습과 뒷모습까지 돌려 본다'); assert.ok(me.includes('id="turn"')); assert.deepEqual([...block('turns').matchAll(/<button id="(\w+)"[^>]*aria-pressed="(\w+)">([^<]+)</g)].map((m) => m.slice(1)), [['turn_front', 'true', '앞모습'], ['turn_side', 'false', '옆모습'], ['turn_back', 'false', '뒷모습']]);
  // 내 3D 얼굴 화면: 사진, 점토, 그물, 3D 파일 저장, 읽는 빠르기, 모델 다시 받기(카드를 다시 누르면 된다)
  for (const k of COATS) assert.ok(buttons(block('mePanel')).includes('coat_' + k), k); assert.ok(buttons(block('mePanel')).includes('me_save')); assert.ok(set.includes('id="pace"')); assert.ok(buttons(set).includes('copy')); assert.ok(buttons(dock).includes('cam'));
  // 나를 읽는 단추는 "내 모습 읽기" 하나뿐이다. 재기, 빚기, 다시 읽기 같은 다른 이름의 단추가 없다
  const named = [...html.matchAll(/<button\b[^>]*?(?:\sid="(\w+)")?[^>]*>([\s\S]*?)<\/button>/g)].filter((m) => /(읽기|재기|빚기)/.test(m[2])).map((m) => m[1]); assert.deepEqual(named, ['go_me', 'read', 'gnm'], '메뉴의 "나" 줄(설명), 내 모습 읽기, 얼굴 읽는 방법을 고르는 스위치'); assert.match(block('read'), />내 모습 읽기<\/button>$/);
});
test('옛 주소로 들어오면 새 자리가 열린다: 애니메이션 캐릭터는 가까이 보기, 내 3D 얼굴은 얼굴 보기와 "나" 서랍', () => {
  assert.deepEqual(MOVED, { '/anime': '/room#near', '/me': '/room#face' }); const known = /!\[('[a-z', ]+)\]\.includes\(at\)\) return; history\.replaceState/.exec(app)[1].replaceAll("'", '').split(', '); for (const to of Object.values(MOVED)) assert.ok(known.includes(to.split('#')[1]), to);
  assert.match(app, /if \(at !== 'near'\) ui\.show\('me', \$\('open_me'\)\)/); assert.equal((app.match(/arriveAt\(\);/g) || []).length, 2, '캐릭터가 있을 때와 없을 때 모두');
  // 내려받은 옛 파일로 와도 어디로 갈지 알려 준다
  for (const [name, at] of [['anime.html', 'room.html#near'], ['my-face.html', 'room.html#face']]) { const page = fs.readFileSync(path.join(here, '..', name), 'utf8'); assert.ok(page.includes(`class="go" href="${at}"`), name); assert.ok(page.length < 6000, name + ' 는 옛 화면이 아니라 새 자리를 알려 주는 쪽지다'); assert.doesNotMatch(page, /\{이름\}|\{자리\}/); }
});
test('방송 칸이 옮겨 가는 것들은 서랍 밖의 제자리에 있고, 화면 아래에는 footer 가 하나 있다', () => {
  // 방송 칸(src/live/live.js)은 #cam, #center, #webcam, #tags, #pair 를 칸 안으로 옮겼다가 제자리에 돌려놓고, footer 의 높이로 그림 크기를 정한다
  assert.equal(html.split('<footer>').length, 2); for (const id of ['cam', 'center', 'webcam', 'tags', 'pair', 'hint', 'live_cam', 'live_eye']) assert.equal(html.split(`id="${id}"`).length, 2, id);
  assert.match(html, /<video id="webcam"[^>]*hidden><\/video><i id="camdot"/, '빨간 점은 웹캠 그림 바로 뒤에 있어야 함께 보이고 함께 숨는다'); assert.match(html, /#webcam\[hidden\]\+#camdot\{display:none\}/);
  // 예시 인물은 카메라가 아니다. 빨간 점을 끄고 "예시"라고 적는다
  assert.match(html, /body\.sample #camdot::before\{display:none\}/); assert.match(app, /classList\.toggle\('sample', show\); \$\('cam_mark'\)\.textContent = show \? '예시' : ''/);
});
test('손을 떼면 숨는 것과 남는 것: 단추와 웹캠 그림은 숨고, 웹캠이 켜져 있다는 표시와 오류 안내는 남는다', () => {
  const rule = /\nbody\.rest ([^{]*)\{opacity:0;pointer-events:none;transition:opacity \.45s\}/.exec(html); assert.ok(rule, '숨기는 규칙'); const hidden = rule[1].split(',body.rest ');
  assert.deepEqual(hidden, ['#menu', '#dock', '#webcam', '#camdot', '#tags', '#pair', '#hint:not(.keep)']);      // 방 이름(#mood), 불러오는 중(#msg), 물건 이름(#tag), 서랍, 방송 칸은 숨기지 않는다
  assert.doesNotMatch(html, /body\.rest[^{]*\{[^}]*(visibility:hidden|display:none)/, '자리는 남겨 둔다. 그래야 Tab 으로 다음 단추에 갈 수 있고, 웹캠 그림이 숨어도 얼굴 읽기가 이어진다');
  // 웹캠 그림이 숨으면 "웹캠 켜짐" 표시가 대신 남는다. 웹캠이 꺼져 있거나 예시 인물일 때는 없다
  assert.match(html, /<video id="webcam"[^>]*hidden><\/video><i id="camdot" aria-hidden="true"><b id="cam_mark"><\/b><\/i><i id="camrest" aria-hidden="true">웹캠 켜짐<\/i>/);
  assert.match(html, /\n#camrest\{[^}]*opacity:0;visibility:hidden\}/); assert.match(html, /body\.rest #camrest\{opacity:1;visibility:visible;transition:opacity \.45s\}/); assert.match(html, /#webcam\[hidden\]~#camrest,body\.sample #camrest\{display:none\}/);
  // 움직임 줄이기: 스르르 없이 바로 바꾸고, 깜박이지 않는다
  const still = /@media\(prefers-reduced-motion:reduce\)\{([^{]*)\{transition:none\}#dock button\.nudge\{animation:none\}\}/.exec(html); assert.ok(still, '움직임 줄이기 규칙'); for (const what of [...hidden, '#camrest']) assert.ok(still[1].includes('body.rest ' + what), what);
  // 숨기지 않을 때: 서랍, 가구 놓기, 방송 칸이 열려 있거나 방을 불러오는 중. 오류 안내와 막 바뀐 글은 말풍선을 남긴다
  assert.match(app, /connectRest\(\{ busy: \(\) => !!live \|\| !!ui\.open \|\| planning \|\| !\$\('msg'\)\.hidden,/); assert.match(app, /function draw\(dt, t\) \{\n  rest\.check\(\);/);
  assert.match(app, /onChange\(open\) \{ talk\.w = 0; if \(open\) rest\.show\(\); if \(begun\) \{ showHint\(\); lean\(open\); \} \}/, '서랍을 열고 닫을 때 안내 글을 바로 고친다. 1초마다 도는 시계를 기다리면 첫날 안내가 열린 서랍 위에 남는다');
  assert.match(app, /onOpen\(on\) \{ planning = on; if \(on\) ui\.close\(false\);[^}]*if \(begun\) showHint\(\); \}/); assert.match(app, /setTheme\([^;]*\); begun = true; showHint\(\);/);
  assert.match(app, /stand\.visible = !wait; \$\('hint'\)\.hidden = wait;/, '서재를 짓는 동안에는 캐릭터가 안 보이므로 말풍선도 거둔다');
  assert.match(html, /body\[data-open=me\]:not\(\.live\) #msg,body\[data-open=room\]:not\(\.live\) #msg\{padding-right:302px\}/, '짓는 중이라는 글이 열린 서랍에 가리지 않는다');
  assert.match(app, /const keep = rest\.bare \|\| planning \? grave\(\) : loud\(\) \|\| now < fresh;/, '화면만 보기와 꾸미기 화면에서는 오류 안내만 남긴다'); assert.match(app, /const BAD = new Set\(\['denied', 'nocamera', 'busy', 'offline', 'unsupported'\]\)/);
  assert.match(block('drawer_menu'), /5초 동안 건드리지 않으면 단추가 숨고, 움직이면 돌아와요\.<span class="keys"> 자판의 H 를 누르면/);
});

/* ---------- 방 안의 물건도 단추다: 모니터는 방송, 창문은 방, 캐릭터는 나 (가이드 5단계) ---------- */
test('방 안의 물건 세 개로 여는 곳은 아래 단추나 메뉴의 줄로 여는 곳과 같다', () => {
  assert.deepEqual(Object.keys(THINGS), ['monitor', 'window', 'chara']); const dock = block('dock'), menu = block('drawer_menu');
  for (const [name, t] of Object.entries(THINGS)) {
    assert.ok(t.name && t.goes, name + ' 의 이름과 여는 곳'); assert.ok(buttons(dock).includes(t.dock), name + ' 과 같은 곳을 여는 아래 단추'); assert.ok(buttons(menu).includes(t.menu), name + ' 과 같은 곳을 여는 메뉴의 줄');
    if (t.drawer) { assert.equal(DRAWERS[t.drawer], t.dock, name); assert.equal(GO[t.menu], t.drawer, name); } else assert.ok(!(t.menu in GO), name + ' 는 서랍이 아니라 방송 칸을 연다');
  }
  // 서랍을 여는 물건(창문, 캐릭터): 어느 길로 열어도 같은 서랍이 같은 단추의 것으로 열린다. 물건으로 열었다가 닫으면 아래 단추로 열었을 때와 같은 자리로 돌아간다
  for (const name of ['window', 'chara']) {
    const t = THINGS[name], ways = { dock: (p) => p.click(t.dock), menu: (p) => { p.click('menu'); p.click(t.menu); }, thing: (p) => p.ui.show(t.drawer, p.$(t.dock)) }, seen = {};
    for (const [way, go] of Object.entries(ways)) { const p = page(); go(p); seen[way] = { open: p.open(), body: p.body.dataset.open, expanded: p.$(t.dock).attrs['aria-expanded'], focus: p.state.focus }; p.ui.close(); seen[way].back = p.state.focus; }
    assert.deepEqual(seen.thing, seen.dock, name); assert.deepEqual(seen.thing.open, [t.drawer], name); for (const k of ['open', 'body', 'expanded', 'focus']) assert.deepEqual(seen.menu[k], seen.thing[k], name + ' ' + k);
  }
  // 방송 칸을 여는 물건(모니터): 아래 단추, 메뉴의 줄, 모니터가 모두 같은 함수를 부른다
  assert.deepEqual([THINGS.monitor.dock, THINGS.monitor.menu], ['golive', 'go_live']); assert.match(app, /for \(const id of \['golive', 'go_live'\]\) \$\(id\)\.onclick = openLive;/);
  assert.match(app, /function go\(name\) \{ const to = THINGS\[name\]; chill\(\); hideTag\(\); if \(to\.drawer\) ui\.show\(to\.drawer, \$\(to\.dock\)\); else openLive\(\); \}/);
});
test('물건은 단추가 있는 곳에서, 쓸 수 있을 때만 단추 노릇을 한다', () => {
  // 모니터는 방송 단추가 나오는 곳(내 컴퓨터, 내 서버)에서만, 캐릭터는 누군가 서 있을 때만 단추다. 화면만 보기(H), 열린 서랍, 꾸미기, 방송 칸, 불러오는 중에는 쓰지 않는다
  assert.match(app, /const works = \(name\) => \(name === 'monitor' \? !\$\('golive'\)\.hidden : name === 'chara' \? stand\.visible && \(whole\.shown \|\| !!person\) : name in THINGS\);/);
  assert.match(app, /const handy = \(\) => !rest\.bare && !ui\.open && !planning && !live && \$\('msg'\)\.hidden;/); assert.match(app, /return \{ thing: thing && handy\(\) && works\(thing\) \? thing : '',/);
  // 끌어서 방을 돌린 것, 두 손가락으로 집은 것, 숨어 있던 단추를 깨운 누르기에는 열지 않는다
  assert.match(app, /const from = down, dragged = swept \|\| many;/); assert.match(app, /if \(to\?\.thing && e\.button === 0\) \{ if \(!rest\.guarded\) return go\(to\.thing\); warm\(to\); linger = performance\.now\(\) \+ 1800; return; \}/);
  // 마우스를 올리면 손가락 모양이 되고, 메뉴에 이 단추들이 적혀 있다. 모니터 이야기는 방송 단추와 함께 나온다
  assert.match(html, /\nbody\.hot #view,body\.hot #view:active\{cursor:pointer\}/); assert.match(app, /document\.body\.classList\.toggle\('hot', !!hot\);/);
  assert.ok(block('drawer_menu').includes('방 안의 <span id="tip_live" hidden>모니터는 방송, </span>창문은 방, 캐릭터는 나를 여는 단추예요. 다른 물건을 누르면 이름이 나와요.')); assert.match(app, /reveal\('tip_live'\);/);
  assert.match(opening('view'), /aria-label="3D 방과 캐릭터\. 끌어서 돌려요\. 방 안의 창문을 누르면 방, 캐릭터를 누르면 나가 열려요\.">$/); assert.match(opening('tag'), /role="status"/);
});
test('숨어 있을 때 시작한 누르기인지 알려 준다. 방 안의 물건도 그 누르기에는 열리지 않는다', () => {
  const w = idle(); w.move(); assert.equal(w.rest.guarded, false); w.fire('pointerdown'); assert.equal(w.rest.guarded, false, '단추가 보일 때 시작한 누르기'); w.fire('pointerup'); w.fire('click'); assert.equal(w.rest.guarded, false);
  w.pass(5000); assert.equal(w.rest.hidden, true); w.fire('pointerdown'); assert.equal(w.rest.hidden, false, '누르면 단추는 돌아온다'); assert.equal(w.rest.guarded, true); w.pass(3000); assert.equal(w.rest.guarded, true, '누르고 있는 동안');
  w.fire('pointerup'); assert.equal(w.rest.guarded, true, '손을 뗀 바로 그때 물건이 열리면 안 된다'); w.pass(399); assert.equal(w.rest.guarded, true); w.pass(1); assert.equal(w.rest.guarded, false);
  w.pass(5000); w.fire('pointerdown'); w.fire('pointerup'); assert.equal(w.fire('click').stopped, true); assert.equal(w.rest.guarded, false, '그 누르기의 click 을 버리고 나면 풀린다'); w.fire('pointerdown'); assert.equal(w.rest.guarded, false, '다음 누르기는 보통 누르기다');
});

/* ---------- 꾸미기 화면: "꾸미기 시작"으로 들어가 "다 했어요"로 나온다 (가이드 5단계) ---------- */
test('꾸미기 화면에서는 다른 단추가 모두 숨고 가구 도구만 남는다. 웹캠이 켜져 있다는 표시와 오류 안내는 남는다', () => {
  const panel = block('planPanel'); assert.match(block('roomtools'), /<button id="plan" class="btn" type="button">꾸미기 시작<\/button>/); assert.match(opening('roomtools'), /\shidden>$/, '내 방을 골랐을 때만 나온다');
  // 내 방에서만 쓰는 세 가지가 모여 있다: 공간, 깔끔한 방으로 보기, 가구 놓기. "다 했어요"는 맨 위에 붙어 있어서 칸을 내려도 보인다
  assert.deepEqual(buttons(panel), ['plan_done', 'clean', 'plan_add', 'plan_turn', 'plan_ok', 'plan_del']); for (const id of ['spaces', 'space', 'plan_map', 'plan_kind', 'plan_h', 'plan_note']) assert.ok(panel.includes(`id="${id}"`), id);
  assert.match(opening('planPanel'), /tabindex="-1" hidden aria-label="내 방 꾸미기">$/); assert.match(block('plan_top'), /^<div id="plan_top"><h2>내 방 꾸미기<\/h2><button id="plan_done" type="button">다 했어요<\/button><button id="clean"/); assert.match(html, /\n#plan_top\{position:sticky;top:-12px;/);
  // 숨는 것: 메뉴(Tab 으로도 가지 않게), 아래 단추 줄, 웹캠 그림과 빨간 점, 얼굴 표시, 두 사람 안내, 말풍선
  assert.match(html, /\nbody\[data-open\]:not\(\.live\) #dock,body\.planning #dock\{display:none\}/);
  assert.match(html, /\nbody\.planning #menu,body\.live\.planning #menu\{visibility:hidden\}body\.planning:not\(\.live\) #webcam,body\.planning:not\(\.live\) #camdot,body\.planning:not\(\.live\) #tags,body\.planning:not\(\.live\) #pair,body\.planning:not\(\.live\) #hint:not\(\.keep\)\{opacity:0;pointer-events:none\}/);
  // 남는 것: 웹캠이 켜져 있다는 표시(칸에 가리지 않게 왼쪽 위로 온다), 오류 안내(.keep), 불러오는 중, 방 이름
  assert.match(html, /\nbody\.planning:not\(\.live\) #camrest\{left:14px;right:auto;opacity:1;visibility:visible\}/); assert.doesNotMatch(html, /body\.planning[^{]*#(msg|mood|camrest)[^{]*\{[^}]*(opacity:0|display:none|visibility:hidden)/);
  // 방송 칸이 열려 있을 때: 방송 칸에 옮겨 둔 웹캠 그림과 이름표, 안내 글은 숨기지 않고, 켜지 않은 웹캠을 켜졌다고 하지도 않는다 (숨기거나 드러내는 줄은 모두 :not(.live) 로 묶여 있다). 메뉴 단추만 함께 숨긴다
  for (const rule of html.match(/body\.planning[^{]*\{[^}]*\}/g)) if (/opacity:0|visibility:visible/.test(rule)) assert.ok(rule.split('{')[0].split(',').every((s) => s.includes(':not(.live)')), rule);
  // 꾸미기 칸은 서랍과 같은 자리에서 방송 칸(z 4) 위로 올라오고, 맨 아래의 방송 시작과 가리기 줄은 가리지 않는다. 좁은 창과 핸드폰에서도 그 줄 위에서 끝난다
  assert.match(html, /\nbody\.live \.drawer\.left,body\.live \.drawer\.right,body\.live #planPanel\{left:auto;right:16px;top:16px;width:340px;max-height:calc\(100dvh - 118px\);[^}]*\}body\.live #planPanel\{z-index:6\}/); assert.match(html, /#livePanel\{position:fixed;[^}]*z-index:4\}/);
  assert.match(html, /\}body\.live #planPanel\{top:12px;width:min\(380px,calc\(100vw - 32px\)\);max-height:calc\(100dvh - 110px\)\}/);
  assert.match(html, /\n@media\(max-width:640px\)\{body\.live #planPanel\{left:8px;right:8px;top:auto;bottom:86px;width:auto;max-height:calc\(100dvh - var\(--under,30dvh\) - 98px\)\}\}/);
  // 들어가고 나오기: 방을 다 읽기 전에는 들어가지 않고, 나오면 어디에 저장했는지 말해 주고 "방" 단추로 돌아간다
  assert.match(app, /\$\('plan'\)\.onclick = \(\) => \{ if \(scan\.parts\.length\) plan\.open\(\); else note\(/); assert.match(app, /onDone\(\{ where, count, touched \}\) \{ if \(count \|\| touched\) note\(/); assert.match(app, /\$\('open_room'\)\.focus\(\{ preventScroll: true \}\); \} \}\);/);
  for (const where of ['server', 'browser', 'none', 'late']) assert.match(app, new RegExp(`const KEPT = \\{[^}]*\\b${where}: '[^']+'`), where);
  // 공간은 옛 방의 가구를 다 저장한 뒤에 바꾸고, 새 방을 다 읽으면 그림을 다시 올린다
  assert.match(app, /if \(plan\.open_\) plan\.hold\(\); await clean\.settle\(\)\.catch\(\(\) => \{\}\);\n  try \{ const r = s\.value === 'now'/); assert.match(app, /if \(plan\.open_\) plan\.renew\(\); \}\n\$\('clean'\)\.onclick/);
  // 핸드폰: 제목을 빼고 "깔끔한 방으로 보기"와 "다 했어요"를 한 줄에 놓는다
  assert.match(html, /#planPanel\{left:8px;right:8px;top:auto;bottom:8px;width:auto;max-height:70vh;max-height:70dvh\}#planPanel h2,#planPanel h3\{display:none\}#clean\{grid-area:1\/1\}#plan_done\{grid-area:1\/2\}/);
});
