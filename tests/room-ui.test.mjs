// 방 화면의 메뉴와 서랍: 서랍이 한 번에 하나만 열리는지, Esc 로 닫히고 열었던 단추로 돌아가는지, 말풍선이 서랍과 단추를 비켜 서는지,
// 그리고 화면 틀(src/room/index.html)에 늘 보이는 단추가 다섯 개뿐이고 옛 목록의 갈 곳이 모두 메뉴 안에 남아 있는지 본다 (진짜 브라우저는 아니다. 진짜 크롬으로 재는 것은 cover.test.mjs)
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { DRAWERS, bubble, connectUi, onLeft, picture, twice, typing } from '../src/room/ui.js'; import { SCANS, SEATS, THEMES } from '../src/room/themes.js';
const here = import.meta.dirname, html = fs.readFileSync(path.join(here, '../src/room/index.html'), 'utf8'), app = fs.readFileSync(path.join(here, '../src/room/app.js'), 'utf8');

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
  p.click('go_lab'); assert.deepEqual(p.open(), ['lab']); p.click('back_lab'); p.click('go_me'); assert.deepEqual(p.open(), ['me']); assert.deepEqual([p.$('menu').attrs['aria-expanded'], p.$('open_me').attrs['aria-expanded']], ['false', 'true']);
  p.click('x_me'); assert.deepEqual(p.open(), []); assert.equal(p.body.dataset.open, undefined); assert.equal(p.state.focus, 'menu', '처음 열었던 단추로 돌아간다');
  // 아무 단추나 여러 번 눌러도 둘이 함께 열리지 않는다
  const all = ['menu', 'open_me', 'open_room', 'go_room', 'go_me', 'go_set', 'go_lab', 'back_set', 'back_lab', 'x_menu', 'x_set', 'x_lab', 'x_me', 'x_room']; let seed = 7;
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
  // 서랍과 칸 밖에 있는 단추가 없다: 전체 단추 수 = 늘 보이는 다섯 + 서랍 다섯 칸 + 두 사람 안내의 맞바꾸기 + 가구 놓기 칸 + 방송 칸
  const inside = [...Object.keys(DRAWERS).map((n) => 'drawer_' + n), 'pair', 'planPanel', 'livePanel'].reduce((n, id) => n + buttons(block(id)).length, 0); assert.equal(buttons(html).length, 5 + inside);
  for (const name in DRAWERS) { const t = opening('drawer_' + name); assert.match(t, /\shidden>$/, name + ' 서랍은 닫힌 채로 시작한다'); assert.match(t, /aria-label="[^"]+"/); assert.ok(buttons(block('drawer_' + name)).includes('x_' + name), name + ' 닫기 단추'); assert.ok(html.includes(`id="${DRAWERS[name]}"`)); }
  for (const id of ['menu', 'open_me', 'open_room']) assert.match(opening(id), /aria-expanded="false" aria-controls="drawer_\w+"/, id);
  assert.match(html, /\nbutton\{[^}]*min-height:44px/, '단추는 44px 보다 작지 않다'); assert.match(html, /#dock button\{[^}]*width:68px;height:56px/);
});
test('옛 목록의 갈 곳과 옮겨 온 단추가 모두 메뉴와 서랍 안에 남아 있다', () => {
  const menu = block('drawer_menu'), set = block('drawer_set'), lab = block('drawer_lab'), me = block('drawer_me'), room = block('drawer_room');
  // 메뉴: 방, 나, 방송, 내 방 찍기, 실험실, 설정, 나가기
  assert.deepEqual(buttons(menu), ['x_menu', 'go_room', 'go_me', 'go_live', 'go_lab', 'go_set', '']); assert.match(menu, /<a id="link_phone"[^>]* href="\/phone" hidden>/); assert.match(menu, /<form id="leave" method="post" action="\/logout" hidden><button class="item">/);
  for (const at of ['/depth', '/me', '/anime']) assert.ok(lab.includes(`href="${at}"`), at); for (const [id, at] of [['link_soft', '/3d'], ['link_clay', '/clay']]) assert.match(me, new RegExp(`<a id="${id}"[^>]* href="${at}" hidden>`));
  // 다른 화면으로 가는 길, 나가기, 지우기, 방송은 숨긴 채로 시작한다. 서버가 있다고 답한 곳에서만 app.js 가 드러낸다 (파일 하나로 올린 누구나 보는 판에는 없다)
  for (const id of ['golive', 'go_live', 'link_phone', 'go_lab', 'link_soft', 'link_clay', 'leave', 'danger']) { assert.match(opening(id), /\shidden>$/, id); assert.ok(app.includes(`'${id}'`), id + ' 를 드러내는 곳'); }
  assert.match(app, /fetch\('\/live\/status'\)[^\n]*if \(!s\?\.where\) return;[^\n]*\['golive', 'go_live'\][^\n]*if \(s\.where === 'server'\) for \(const id of \['link_phone', 'go_lab', 'link_soft', 'link_clay', 'leave', 'danger'\]\)/);
  // 설정: 가볍게, 예시 인물, 상태 복사, 쓰인 자료, 개인정보, 내 방 모두 지우기
  assert.deepEqual(buttons(set), ['back_set', 'x_set', 'light', 'sample', 'copy', 'wipe']); assert.ok(set.includes('3D model: anime-body (Model Data Terms 1.1) <a href="https://github.com/aigamedev916/anime-body"'), '캐릭터 모델의 출처 글'); assert.ok(set.includes('<a href="https://github.com/google/gnm" target="_blank" rel="noopener">Google GNM</a> (Apache-2.0)')); assert.ok(set.includes('저장하거나 보내지 않아요'));
  assert.ok(block('danger').includes('id="wipe"')); assert.doesNotMatch(app, /confirm\(/, '지우기는 창을 띄워 묻지 않고 두 번 누르게 한다'); assert.match(app, /fetch\('\/scan\/room', \{ method: 'DELETE' \}\)/);
  // 나: 캐릭터 카드, 옷과 머리, 몸도 따라 하기, 두 사람 보기, 지금을 정면으로. 방: 보는 거리, 방 카드, 내 방 꾸미기
  for (const id of ['toon', 'body3d', 'me_again', 'me_body', 'arms', 'two', 'center']) assert.ok(buttons(me).includes(id), id); assert.ok(me.includes('<details id="me_more"><summary>옷과 머리 고르기</summary>')); for (const id of ['me_try', 'mePanel', 'me_outfit', 'me_doll']) assert.ok(me.includes(`id="${id}"`), id);
  assert.deepEqual(buttons(room), ['x_room', 'far', 'near', 'clean', 'plan']); for (const id of ['themes', 'roomtools', 'space']) assert.ok(room.includes(`id="${id}"`), id);
});
test('방송 칸이 옮겨 가는 것들은 서랍 밖의 제자리에 있고, 화면 아래에는 footer 가 하나 있다', () => {
  // 방송 칸(src/live/live.js)은 #cam, #center, #webcam, #tags, #pair 를 칸 안으로 옮겼다가 제자리에 돌려놓고, footer 의 높이로 그림 크기를 정한다
  assert.equal(html.split('<footer>').length, 2); for (const id of ['cam', 'center', 'webcam', 'tags', 'pair', 'hint', 'live_cam', 'live_eye']) assert.equal(html.split(`id="${id}"`).length, 2, id);
  assert.match(html, /<video id="webcam"[^>]*hidden><\/video><i id="camdot"/, '빨간 점은 웹캠 그림 바로 뒤에 있어야 함께 보이고 함께 숨는다'); assert.match(html, /#webcam\[hidden\]\+#camdot\{display:none\}/);
  // 예시 인물은 카메라가 아니다. 빨간 점을 끄고 "예시"라고 적는다
  assert.match(html, /body\.sample #camdot::before\{display:none\}/); assert.match(app, /classList\.toggle\('sample', show\); \$\('cam_mark'\)\.textContent = show \? '예시' : ''/);
});
