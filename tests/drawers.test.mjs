// 첫 화면의 단추 정리: 서랍이 한 번에 하나만 열리는지, 늘 보이는 단추가 다섯 개뿐이고 나머지는 모두 서랍 안에 있는지 본다
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { createDrawers } from '../src/room/drawers.js';
const html = fs.readFileSync(new URL('../src/room/index.html', import.meta.url), 'utf8'), css = html.slice(html.indexOf('<style>'), html.indexOf('</style>')), body = html.slice(html.indexOf('<body>')), all = (text, re) => [...text.matchAll(re)].map((m) => m[1]);
/** id 가 붙은 칸 하나를 닫는 자리까지 잘라 낸다 */
function part(id) { const at = body.search(new RegExp(`<(section|footer|div)\\b[^>]*id="${id}"`)), tag = /^<(\w+)/.exec(body.slice(at))[1]; let deep = 0; for (const m of body.slice(at).matchAll(new RegExp(`<(/?)${tag}\\b`, 'g'))) if (!(deep += m[1] ? -1 : 1)) return body.slice(at, at + m.index); }

/** 화면 대신 쓰는 가짜 단추와 서랍 */
function stage() {
  const seen = [], rest = [], names = {}, keys = []; let focus = ''; const el = (id, data = {}) => (names[id] = { id, hidden: true, scrollTop: 9, dataset: data, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, focus() { focus = id; } });
  for (const id of ['menu', 'me', 'room', 'menuBox', 'meBox', 'roomBox', 'setBox', 'x1', 'x2']) el(id); const go = el('go', { open: 'setBox' }), back = el('back', { open: 'menuBox' });
  const page = { querySelectorAll: (q) => (q === '[data-open]' ? [go, back] : [names.x1, names.x2]), addEventListener: (_, f) => keys.push(f) };
  const drawers = createDrawers({ $: (id) => names[id], doors: { menu: 'menuBox', me: 'meBox', room: 'roomBox' }, page, onChange: (id) => seen.push(id), onEscape: () => rest.push(1) });
  return { drawers, names, seen, rest, press: (id) => names[id].onclick(), key: (e) => keys.forEach((f) => f({ key: 'Escape', ...e })), get focus() { return focus; }, get open() { return ['menuBox', 'meBox', 'roomBox', 'setBox'].filter((id) => !names[id].hidden); }, get told() { return ['menu', 'me', 'room'].filter((id) => names[id].attrs['aria-expanded'] === 'true'); } };
}

test('서랍은 한 번에 하나만 열리고, 연 단추에 열렸다고 적힌다', () => {
  const s = stage(); s.press('me'); assert.deepEqual([s.open, s.told, s.focus], [['meBox'], ['me'], 'meBox']); assert.equal(s.names.meBox.scrollTop, 0, '늘 맨 위부터 보인다');
  s.press('room'); assert.deepEqual([s.open, s.told, s.drawers.now], [['roomBox'], ['room'], 'roomBox']); s.press('menu'); assert.deepEqual([s.open, s.told], [['menuBox'], ['menu']]);
  s.press('menu'); assert.deepEqual([s.open, s.told, s.focus, s.drawers.now], [[], [], 'menu', ''], '같은 단추를 다시 누르면 닫히고, 누른 단추로 돌아온다'); assert.deepEqual(s.seen, ['meBox', 'roomBox', 'menuBox', '']);
});
test('메뉴 안에서 설정으로 갔다가 닫아도 처음 누른 메뉴 단추로 돌아온다', () => {
  const s = stage(); s.press('menu'); s.press('go'); assert.deepEqual([s.open, s.told], [['setBox'], []]); s.press('back'); assert.deepEqual(s.open, ['menuBox']); s.press('go'); s.press('x1'); assert.deepEqual([s.open, s.focus], [[], 'menu']);
});
test('Esc 를 누르면 열린 서랍부터 닫는다. 열린 것이 없을 때만 다른 일을 한다', () => {
  const s = stage(); s.press('room'); s.key({ defaultPrevented: true }); assert.deepEqual(s.open, ['roomBox']); s.key({ key: 'a' }); assert.deepEqual(s.open, ['roomBox']); s.key(); assert.deepEqual([s.open, s.focus, s.rest.length], [[], 'room', 0]); s.key(); assert.equal(s.rest.length, 1); s.drawers.close(); assert.equal(s.seen.length, 2, '닫힌 것을 또 닫아도 아무 일이 없다');
});

test('늘 보이는 단추는 메뉴, 웹캠, 나, 방, 방송뿐이다. 나머지는 모두 눌러야 열리는 칸 안에 있다', () => {
  assert.deepEqual(all(part('dock'), /<button id="(\w+)"/g), ['cam', 'me', 'room', 'golive', 'set']); assert.match(css, /#dock #set\{display:none\}/, '설정은 메뉴가 없는 방송 칸에서만 아래에 나온다'); assert.match(css, /body\.live #dock #set\{display:flex\}/);
  let rest = body.replace(part('dock'), '').replace(/<button id="menu"[\s\S]*?<\/button>/, ''); for (const id of ['menuBox', 'linkBox', 'setBox', 'meBox', 'roomBox', 'planPanel', 'livePanel']) { const box = part(id); assert.match(box, /^<section[^>]*\bhidden\b/, id + ' 는 닫힌 채로 시작한다'); rest = rest.replace(box, ''); }
  assert.doesNotMatch(rest, /<(button|select|input|a|form)\b/, '칸 밖에 남은 단추가 있다');
});
test('단추마다 제자리에 있다: 나, 방, 설정', () => {
  const has = (box, ids) => { for (const id of ids) assert.ok(part(box).includes(`id="${id}"`), `${id} 는 ${box} 안에 있어야 한다`); };
  has('meBox', ['arms', 'two', 'pair', 'pair_swap', 'center', 'body3d', 'mePanel']); has('roomBox', ['far', 'near', 'themes', 'space', 'clean', 'plan']); has('setBox', ['light', 'sample', 'copy', 'wipe']);
  const credit = '3D model: anime-body (Model Data Terms 1.1)'; assert.equal(body.split(credit).length, 2); assert.ok(part('setBox').includes(credit)); assert.match(part('setBox'), /github\.com\/aigamedev916\/anime-body[\s\S]*저장하거나 보내지 않아요/); assert.match(part('setBox'), /github\.com\/google\/gnm/);
  for (const at of ['/phone', '/anime', '/me', '/depth', '/3d', '/clay']) assert.ok((part('menuBox') + part('linkBox')).includes(`href="${at}"`), at + ' 로 가는 길'); assert.match(part('menuBox'), /action="\/logout"/);
  for (const id of [...all(body, /aria-controls="(\w+)"/g), ...all(body, /data-open="(\w+)"/g)]) assert.ok(body.includes(`id="${id}"`), id);
});
