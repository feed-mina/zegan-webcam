// "나" 서랍의 캐릭터 카드와 "내 모습 읽기": 단추 하나로 두 가지를 함께 재는지, 그만두거나 못 받았을 때 전에 읽은 것이 남는지, 만들기와 지우기,
// 3D 나의 겉모습(사진, 점토, 그물)이 옷과 머리카락까지 함께 바뀌는지, 얼굴을 모델보다 먼저 재어 두어도 되는지 본다. 가짜 화면과 가짜 카메라로 돈다
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { connectRead, WISHES } from '../src/room/read.js'; import { connectMe } from '../src/whole/panel.js'; import { COATS, createCoat, ownOf } from '../src/whole/coat.js'; import { createMyFace } from '../src/me3d/face.js'; import { SHOTS as FACES } from '../src/me3d/learn.js'; import { WISH } from '../src/me.js'; import { readLook, settle } from '../src/look.js'; import { shot } from './shot.mjs';
const html = fs.readFileSync(path.join(import.meta.dirname, '../src/room/index.html'), 'utf8'), look = settle([readLook(shot('wavy'))]), soon = async () => { for (let i = 0; i < 8; i++) await new Promise((ok) => setImmediate(ok)); };

/** 가짜 방 화면. 이름표와 고르는 칸은 진짜 화면 틀에서 읽는다. toonFile: 만화 캐릭터 파일이 있는 곳인지. arms: 몸도 따라 하는 중인지 */
function page({ toonFile = true, kept = null, camera = true, tool = true, server = true, made = true, arms = false } = {}) {
  const els = {}, said = [], log = [], state = { camera, tool, server, made }, store = new Map();
  for (const [tag, id] of html.matchAll(/<\w+\b[^>]*\sid="(\w+)"[^>]*>/g)) els[id] = { id, type: /type="(\w+)"/.exec(tag)?.[1], hidden: /\shidden(?=[\s>])/.test(tag), disabled: false, textContent: '', value: /\svalue="([^"]*)"/.exec(tag)?.[1] ?? '', min: /\smin="([^"]*)"/.exec(tag)?.[1], max: /\smax="([^"]*)"/.exec(tag)?.[1], attrs: { 'aria-pressed': /aria-pressed="(\w+)"/.exec(tag)?.[1] }, options: [], setAttribute(k, v) { this.attrs[k] = v; }, append(o) { this.options.push(o); } };
  for (const [, id, body] of html.matchAll(/<select id="(\w+)"[^>]*>(.*?)<\/select>/g)) { els[id].options = [...body.matchAll(/value="([^"]*)"/g)].map((m) => ({ value: m[1] })); els[id].value = els[id].options[0]?.value; }
  globalThis.document = { createElement: () => ({}) }; Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, configurable: true, writable: true });
  const $ = (id) => { assert.ok(els[id], '없는 이름표: ' + id); return els[id]; }, press = (id, on) => $(id).setAttribute('aria-pressed', String(on)), on = (id) => $(id).attrs['aria-pressed'] === 'true';
  // 생김새 숫자(me.js) 흉내
  let hear = null; const gate = { wait: null }, me = { look: kept, wish: { ...WISH }, on: false, reading: false, info: { state: '꺼짐', error: '' }, async ready() { log.push('도구'); await gate.wait; if (!state.tool) { this.info.error = 'offline'; throw new Error('offline'); } }, start() { this.reading = true; hear({ state: 'look', count: 0 }); }, cancel() { this.reading = false; }, set(c) { Object.assign(this.wish, c); }, turn(v) { this.on = v; log.push('고른 것 ' + v); }, forget() { this.look = null; this.reading = false; } };
  const numbers = { at: (count, why = 'look') => hear({ state: why, count }), done() { me.reading = false; me.look = look; me.on = true; hear({ state: 'done', count: 10 }); }, fail(why) { me.reading = false; hear({ state: why, count: 3 }); } };
  // 얼굴 하나(me3d/face.js)와 3D 나(whole.js) 흉내
  let then = () => {}, tell = () => {}, body = () => {}; const face = { learning: false, taken: false, fit: null, part: 0, wait: '', head: { obj: () => 'v 0 0 0\n' }, learn(t, f) { this.learning = true; this.part = 0; tell = t; then = f; t(); }, quit() { this.learning = false; }, forget() { this.taken = this.learning = false; this.fit = null; }, listen() {} };
  const shots = { at(part, wait = '') { face.part = part; face.wait = wait; tell(); }, done() { face.learning = false; face.taken = true; if (whole.model) face.fit = {}; tell(''); then(); } };
  const whole = { on: false, model: false, made: 0, look: 'photo', wish: { outfit: 'photo' }, lends: false, fitted: null, fitting: false, change() {}, polish() {}, get shown() { return this.on && !!face.fit; }, fitBody(_, after) { log.push(after ? '이어서 몸 비율' : '몸 비율'); this.fitting = true; return new Promise((ok) => { body = (found) => { this.fitting = false; if (found) this.fitted = {}; ok(found); }; }); }, unfit() { if (this.fitting) body(false); else this.fitted = null; }, async start(again = false, say = () => {}, then = () => {}) { log.push(again ? '3D 새로' : '3D 켜기'); const mine = this.turn = (this.turn || 0) + 1; await gate.model; if (mine !== this.turn) return; this.model = true; if (face.taken) face.fit = {}; this.on = true; const show = () => { this.made++; solid.show(); then(); }; if (!face.fit || again) face.learn(say, show); else show(); }, stop() { this.turn = (this.turn || 0) + 1; this.on = false; face.quit(); } };
  const follow = { on: false, tracker: { info: { arms } } }, toon = { ready: toonFile, own: false, async wear(own) { log.push(own ? '나 닮은 옷' : '기본 옷'); if (own && !state.made) return false; this.own = own; return true; } };
  $('cam').onclick = async () => { log.push('웹캠'); follow.on = true; await null; if (!state.camera) { follow.on = false; reader.stop(); } };      // 진짜처럼 조금 뒤에 안 된다고 알린다
  const sample = { on: false, start() { this.on = true; follow.on = true; }, stop() { this.on = false; }, async leave() { log.push('예시 내림'); this.on = false; face.forget(); follow.on = state.camera; return state.camera; } }, files = [];
  const say = (text, bad = false, ms = 0) => { said.push(text); if (bad) log.push('오류'); }, sent = []; let clock = 0;
  const solid = connectMe({ $, press, whole, face, follow, sample, onShow: () => reader.show(), saved: (t) => said.push(t), fail: (e) => say('실패 ' + e.message, true), save: (name, text) => files.push([name, text]) });
  const reader = connectRead({ $, press, video: {}, loadSegmenter() {}, face, whole, follow, toon, solid, sample, say, wrong: (w) => log.push('까닭 ' + w), sure: (() => { let until = -1; return () => { const ok = clock <= until; until = ok ? -1 : clock + 8000; return ok; }; })(), create: (o) => { hear = o.onRead; return me; }, send: async (at, o) => { sent.push([o.method, at, o.body]); return { ok: state.server, status: 500, text: async () => '만들지 못했어요' }; } }); reader.show();
  return { els, $, on, said, log, sent, files, me, numbers, face, shots, whole, toon, follow, sample, solid, reader, gate, state, body: async (found) => { body(found); await soon(); }, click: async (id) => { assert.ok(!$(id).hidden && !$(id).disabled, id + ' 를 누를 수 없다'); await $(id).onclick(); await soon(); }, pass: (ms) => { clock += ms; }, cards: () => ['toon', 'like', 'body3d'].filter(on), panels: () => ['like_panel', 'mePanel'].filter((id) => !$(id).hidden) };
}

test('내 모습 읽기를 한 번 누르면 웹캠을 켜고 두 가지를 함께 재서, 나 닮은 캐릭터를 만들어 입는다', async () => {
  const p = page(); assert.deepEqual(p.cards(), ['toon']); assert.deepEqual(p.panels(), []); assert.equal(p.$('read').textContent, '내 모습 읽기'); assert.equal(p.$('read_tip').hidden, false); assert.ok(html.includes(`<p id="read_tip" class="tip">${p.$('read_tip').textContent}</p>`), '화면 틀의 글과 같다'); assert.equal(p.$('erase').hidden, true); assert.equal(p.$('like').hidden, false);
  await p.click('read'); assert.deepEqual(p.log, ['웹캠', '도구']); assert.equal(p.me.reading, true); assert.equal(p.face.learning, true, '얼굴 점과 사진은 3D 나에 쓰려고 함께 모은다'); assert.equal(p.$('read').textContent, '그만 읽기'); assert.equal(p.$('read_tip').hidden, true);
  // 안내는 한 줄이다: 둘을 합친 %, 또는 지금 고쳐야 할 것
  p.shots.at(0.5); assert.match(p.said.at(-1), /정면을 보고 .* 25%$/); p.numbers.at(4); assert.match(p.said.at(-1), / 45%$/); p.numbers.at(4, 'far'); assert.match(p.said.at(-1), /가까이/); p.numbers.at(4); p.shots.at(0.5, '잠깐만 가만히 있어 주세요'); assert.match(p.said.at(-1), /가만히/);
  p.shots.done(); assert.match(p.said.at(-1), / 70%$/, '얼굴 쪽은 다 쟀고 숫자는 10번 가운데 4번'); assert.equal(p.$('read').textContent, '그만 읽기', '하나가 남았다'); assert.deepEqual(p.sent, []);
  p.numbers.done(); assert.equal(p.$('read').disabled, true, '만드는 동안에는 다시 읽지 않는다'); assert.match(p.said.at(-1), /만드는 중/); await soon();
  const [[how, where, body]] = p.sent; assert.deepEqual([how, where], ['POST', 'model/me']); assert.deepEqual(Object.keys(JSON.parse(body)).sort(), ['color', 'hair', 'values'], '숫자만 보낸다'); assert.doesNotMatch(body, /data:|landmarks/);
  assert.match(p.said.at(-1), /다 만들었어요/); assert.deepEqual(p.cards(), ['like']); assert.deepEqual(p.panels(), ['like_panel']); assert.equal(p.$('read').textContent, '내 모습 다시 읽기'); assert.equal(p.$('erase').hidden, false); assert.equal(p.me.on, false, '찰흙 병아리 화면에서 골라 둔 것은 바꾸지 않는다');
  // 한 번 읽었으면 3D 나는 얼굴을 다시 보지 않고 만든다
  p.follow.on = false; p.log.length = 0; await p.click('body3d'); assert.deepEqual(p.log, ['3D 켜기'], '웹캠을 다시 켜지 않는다'); assert.equal(p.whole.made, 1); assert.equal(p.face.learning, false); assert.deepEqual(p.cards(), ['body3d']); assert.deepEqual(p.panels(), ['mePanel']);
  await p.click('like'); assert.deepEqual(p.cards(), ['like']); await p.click('toon'); assert.deepEqual(p.cards(), ['toon']); assert.deepEqual(p.panels(), []); assert.equal(p.toon.own, false); p.log.length = 0; await p.click('like'); assert.deepEqual(p.log, ['나 닮은 옷'], '만들어 둔 파일이 있으면 다시 만들지 않는다'); assert.equal(p.sent.length, 1);
});
test('3D 나를 보고 있을 때 읽으면 3D 나를 새로 만들고, 만화 캐릭터는 만들지 않는다. 다음에 카드를 누를 때 쓰게 숫자만 남긴다', async () => {
  const p = page(); await p.click('body3d'); assert.deepEqual(p.log, ['웹캠', '3D 켜기']); assert.equal(p.$('read').textContent, '그만 읽기', '카드가 시작한 재기도 같은 단추로 그만둔다'); p.shots.done(); assert.equal(p.whole.made, 1); assert.equal(p.$('read').textContent, '내 모습 다시 읽기'); assert.equal(p.$('me_save').disabled, false);
  p.log.length = 0; await p.click('read'); assert.deepEqual(p.log, ['3D 새로', '도구']); p.shots.done(); assert.equal(p.whole.made, 2); assert.equal(p.$('read').textContent, '그만 읽기'); p.numbers.done(); await soon(); assert.deepEqual(p.sent, []); assert.match(p.said.at(-1), /다 읽었어요/); assert.deepEqual(p.cards(), ['body3d']);
  await p.click('like'); assert.equal(p.sent.length, 0, '파일이 있으면 입고'); p.state.made = false; p.toon.own = false; await p.click('like'); assert.equal(p.sent.length, 1, '없으면 남긴 숫자로 만든다'); assert.equal(p.me.reading, false);
});
test('그만 읽기: 도구를 받는 중이어도 멈추고, 전에 읽은 것은 그대로 둔다', async () => {
  const p = page({ kept: look }); let open; p.gate.wait = new Promise((ok) => { open = ok; }); assert.equal(p.$('read').textContent, '내 모습 다시 읽기'); const first = p.$('read').onclick(); await soon(); assert.equal(p.$('read').textContent, '그만 읽기'); p.shots.done(); assert.match(p.said.at(-1), /도구를 받는 중/, '얼굴 쪽이 먼저 끝나면 도구를 기다린다고 알려 준다');
  await p.click('read'); assert.equal(p.$('read').textContent, '내 모습 다시 읽기'); assert.equal(p.said.at(-1), ''); open(); await first; await soon(); assert.equal(p.me.reading, false, '늦게 온 도구가 읽기를 다시 시작하지 않는다'); assert.equal(p.me.look, look); assert.deepEqual(p.sent, []);
  // 멈췄다 바로 다시 눌러도 한 번만 읽는다. 읽는 중에 다른 카드를 누르면 읽기를 그만둔다
  await p.click('read'); assert.equal(p.me.reading, true); await p.click('toon'); assert.equal(p.me.reading, false); assert.equal(p.face.learning, false); assert.deepEqual(p.cards(), ['toon']);
  // 3D 나를 처음 만드는 중에 그만두면 빈자리로 남지 않고 만화 캐릭터로 돌아간다
  for (const id of ['read', 'body3d']) { const q = page(); await q.click('body3d'); assert.deepEqual(q.cards(), ['body3d']); await q.click(id); assert.equal(q.whole.on, false, '같은 카드를 다시 누르면 꺼진다'); assert.deepEqual(q.cards(), ['toon']); }
});
test('웹캠을 못 켜거나, 도구를 못 받거나, 만들지 못하면 까닭을 알리고 다시 누를 수 있다', async () => {
  const blind = page({ camera: false }); await blind.click('read'); assert.equal(blind.reader.busy, false); assert.equal(blind.$('read').textContent, '내 모습 읽기'); assert.equal(blind.me.reading, false);
  // 3D 나의 모델을 받는 사이에 웹캠이 안 켜지면, 다 받은 뒤에 꺼진 웹캠 앞에서 기다리지 않는다. 카드를 눌러도, 읽기 단추를 눌러도 같다
  for (const [toonFile, id] of [[true, 'body3d'], [false, 'body3d'], [false, 'read']]) { const p = page({ camera: false, toonFile }); let open; p.gate.model = new Promise((ok) => { open = ok; }); p.$(id).onclick(); await soon(); open(); await soon(); assert.deepEqual([p.whole.on, p.face.learning, p.reader.busy, p.solid.busy, p.$('read').textContent, p.on('body3d')], [false, false, false, false, '내 모습 읽기', false], id); }
  const far = page({ tool: false }); await far.click('read'); assert.match(far.said.at(-1), /도구를 받지 못했어요/); assert.ok(far.log.includes('까닭 모습 읽는 도구를 받지 못함: offline')); assert.equal(far.face.learning, false); assert.equal(far.$('read').textContent, '내 모습 읽기');
  for (const why of ['stuck', 'broken']) { const p = page(); await p.click('read'); p.numbers.fail(why); assert.match(p.said.at(-1), /못했어요/); assert.equal(p.$('read').textContent, '내 모습 읽기'); assert.equal(p.reader.busy, false); }
  const down = page({ server: false }); await down.click('read'); down.shots.done(); down.numbers.done(); await soon(); assert.match(down.said.at(-1), /캐릭터를 만들지 못했어요/); assert.deepEqual(down.cards(), ['toon']); assert.equal(down.$('read').textContent, '내 모습 다시 읽기', '숫자는 남았다'); down.state.server = true; await down.click('like'); assert.ok(down.toon.own);
  // 3D 나를 새로 잴 때는 숫자 쪽이 안 돼도 3D 나는 나온다
  const only = page({ tool: false }); await only.click('body3d'); only.shots.done(); await only.click('read'); only.shots.done(); assert.equal(only.whole.made, 2); assert.ok(!only.said.some((t) => /도구를 받지 못했어요/.test(t)));
});
test('만화 캐릭터 파일이 없는 곳(내려받은 파일, 누구나 보는 판)에서는 3D 나만 읽고, 16MB 도구를 받지 않는다', async () => {
  const p = page({ toonFile: false }); assert.equal(p.$('like').hidden, true); assert.match(p.$('read_tip').textContent, /^정면 얼굴을 잠깐 보여 주면 3D 나를 만들어요\./); assert.deepEqual([p.$('turn_row').hidden, p.$('turns').hidden], [true, true], '아무도 없으면 돌려 볼 것도 없다'); await p.click('read'); assert.deepEqual(p.log, ['웹캠', '3D 새로']); assert.equal(p.me.reading, false); p.shots.at(0.5); assert.match(p.said.at(-1), / 50%$/); p.shots.done(); assert.equal(p.said.at(-1), '', '다 쟀으면 마지막 %를 거둔다'); assert.equal(p.whole.made, 1); assert.deepEqual([p.$('turn_row').hidden, p.$('big').hidden], [false, false]); assert.equal(p.$('read').textContent, '내 모습 다시 읽기');
});
test('예시 인물을 보다가 읽으면 예시를 내리고 진짜 웹캠으로 읽는다. 예시 얼굴은 내 모습으로 치지 않는다', async () => {
  const p = page(); await p.click('sample'); p.shots.done(); assert.equal(p.sample.on, true); assert.equal(p.whole.made, 1); assert.equal(p.$('read').textContent, '내 모습 읽기'); assert.equal(p.$('erase').hidden, true);
  p.log.length = 0; await p.click('read'); assert.equal(p.log[0], '예시 내림'); assert.ok(p.log.includes('3D 새로')); assert.equal(p.sample.on, false); p.shots.done(); assert.equal(p.$('read').textContent, '그만 읽기'); p.numbers.done(); assert.equal(p.$('read').textContent, '내 모습 다시 읽기'); assert.deepEqual(p.cards(), ['body3d']);
  const q = page({ camera: false }); await q.click('sample'); q.shots.done(); await q.click('read'); assert.equal(q.reader.busy, false); assert.equal(q.me.reading, false); const r = page(); await r.click('sample'); r.shots.done(); await r.click('sample'); assert.equal(r.sample.on, false, '같은 단추로 끈다');
});
test('지우기는 두 번 눌러야 하고, 숫자와 재어 둔 얼굴과 만든 파일을 함께 지운다', async () => {
  const p = page(); await p.click('read'); p.shots.done(); p.numbers.done(); await soon(); await p.click('erase'); assert.equal(p.$('erase').textContent, '한 번 더'); assert.ok(p.me.look); assert.match(p.said.at(-1), /한 번 더 누르면/); p.pass(8001); await p.click('erase'); assert.ok(p.me.look, '늦게 누르면 처음부터');
  await p.click('erase'); assert.equal(p.me.look, null); assert.equal(p.face.taken, false); assert.equal(p.toon.own, false); assert.deepEqual(p.sent.at(-1).slice(0, 2), ['DELETE', 'model/me']); assert.deepEqual(p.cards(), ['toon']); assert.equal(p.$('read').textContent, '내 모습 읽기'); assert.equal(p.$('erase').hidden, true); assert.equal(p.$('erase').textContent, '지우기'); assert.match(p.said.at(-1), /지웠어요/);
});
test('머리와 색: 고른 것을 남겼다가 "이대로 만들기"를 누르면 그대로 만든다. 찰흙 병아리의 막대로 고른 값은 가까운 칸으로 보인다', async () => {
  const p = page({ kept: look }); p.me.wish.amount = 1.4; p.me.wish.tone = -0.3; p.me.wish.wave = true; await p.click('like'); assert.deepEqual([p.$('w_amount').value, p.$('w_tone').value, p.$('w_wave').value, p.$('w_hair').value, p.$('w_eye').value], ['1.6', '-0.4', '1', 'auto', 'auto']);
  const pick = (k, v) => { p.$('w_' + k).value = v; p.$('w_' + k).onchange(); }; pick('hair', 'long'); pick('wave', ''); pick('tone', '0.4'); pick('dye', 'blond'); pick('eye', 'blue'); assert.deepEqual([p.me.wish.hair, p.me.wish.wave, p.me.wish.tone, p.me.wish.dye, p.me.wish.eye], ['long', false, 0.4, 'blond', 'blue']); assert.deepEqual(WISHES.map((k) => typeof p.$('w_' + k).onchange), WISHES.map(() => 'function'));
  assert.deepEqual(p.sent, [], '고르는 것만으로는 만들지 않는다'); await p.click('make'); const r = JSON.parse(p.sent.at(-1)[2]); assert.deepEqual([r.hair.kind, r.hair.wave, r.values.iris_left_hue_deg], ['long', false, 208]); assert.ok(p.toon.own);
});

test('3D 나의 칸: 겉모습은 하나만 눌려 있고, 파일 저장은 얼굴을 잰 뒤에만 되고, 내 몸 비율로는 켜고 끄는 스위치다', async () => {
  const p = page(); await p.click('body3d'); assert.equal(p.$('me_save').disabled, true, '아직 저장할 얼굴이 없다'); p.shots.done(); for (const k of ['clay', 'wire', 'photo']) { await p.click('coat_' + k); assert.equal(p.whole.look, k); assert.deepEqual(COATS.filter((c) => p.on('coat_' + c)), [k]); }
  await p.click('me_save'); assert.deepEqual(p.files, [['my-face.obj', 'v 0 0 0\n']]); assert.match(p.said.at(-1), /저장했어요/);
  const first = p.$('me_body').onclick(); await soon(); assert.equal(p.on('me_body'), true, '재는 동안에도 켜진 것으로 보인다'); await p.body(true); await first; assert.equal(p.on('me_body'), true); await p.click('me_body'); assert.equal(p.on('me_body'), false); assert.equal(p.whole.fitted, null);
});
test('내 모습 읽기로 3D 나를 새로 만들면, 몸도 따라 하는 중일 때 이어서 몸 비율까지 잰다', async () => {
  const fits = (p) => p.log.filter((l) => /몸 비율/.test(l));
  // 얼굴이 먼저 끝나도, 숫자가 먼저 끝나도 둘 다 끝난 뒤에 한 번만 잰다
  for (const [first, second] of [['shots', 'numbers'], ['numbers', 'shots']]) {
    const p = page({ arms: true }); await p.click('body3d'); p.shots.done(); await soon(); assert.deepEqual(fits(p), [], '카드만 누르면 재지 않는다'); await p.click('read'); p[first].done(); await soon(); assert.deepEqual(fits(p), []); p[second].done(); await soon(); assert.deepEqual(fits(p), ['이어서 몸 비율']);
    assert.equal(p.$('read').textContent, '그만 읽기'); assert.equal(p.on('me_body'), true, '스위치도 함께 켜진다'); await p.body(true); assert.equal(p.$('read').textContent, '내 모습 다시 읽기'); assert.equal(p.on('me_body'), true); await p.click('me_body'); assert.equal(p.whole.fitted, null, '스위치를 끄면 처음 비율로 돌아간다');
  }
  // 재는 중에 그만두면 만든 3D 나는 그대로 둔다. 몸이 안 보여도 얼굴은 읽은 것이다
  const q = page({ arms: true, toonFile: false }); await q.click('read'); q.shots.done(); await soon(); assert.equal(q.whole.fitting, true); await q.click('read'); assert.deepEqual([q.whole.fitting, q.on('me_body'), q.whole.on, q.$('read').textContent], [false, false, true, '내 모습 다시 읽기']); await q.click('read'); q.shots.done(); await soon(); await q.body(false); assert.deepEqual([q.on('me_body'), q.whole.on, fits(q).length], [false, true, 2]);
  // 16MB 도구를 못 받아도 재고, 몸을 안 따라 하거나 나 닮은 캐릭터를 만들 때는 재지 않는다
  const r = page({ arms: true, tool: false }); await r.click('body3d'); r.shots.done(); await r.click('read'); r.shots.done(); await soon(); assert.equal(fits(r).length, 1); const s = page(); await s.click('body3d'); s.shots.done(); await s.click('read'); s.shots.done(); s.numbers.done(); await soon(); assert.deepEqual(fits(s), []); const t = page({ arms: true }); await t.click('read'); t.shots.done(); t.numbers.done(); await soon(); assert.deepEqual([fits(t), t.cards()], [[], ['like']]);
});
test('모델을 받는 사이에 다른 카드를 누르면 3D 나가 뒤늦게 나타나지 않는다', async () => {
  const p = page(); let open; p.gate.model = new Promise((ok) => { open = ok; }); const first = p.$('body3d').onclick(); await soon(); assert.deepEqual(p.cards(), ['body3d'], '받는 중에도 고른 카드에 테두리가 있다'); await p.click('toon'); assert.deepEqual(p.cards(), ['toon']); open(); await first; await soon(); assert.equal(p.whole.on, false); assert.equal(p.whole.made, 0); assert.deepEqual(p.cards(), ['toon']);
});
test('겉모습을 바꾸면 몸과 옷과 머리카락이 함께 바뀌고, 사진으로 돌아오면 제 재질로 돌아온다', () => {
  const coat = createCoat(), cloth = { name: '옷' }, hair = { name: '머리' }, worn = [{ material: cloth, userData: {} }, { material: hair, userData: {} }], head = { look: 'photo', wire: false }; let painted = 0; const figure = { paint() { painted++; } }, wear = (k) => { coat.kind = k; coat.wear({ head, figure, worn }); };
  assert.equal(coat.glow(0.24), 0.24); wear('clay'); assert.deepEqual([head.look, head.wire], ['clay', false]); assert.ok(worn.every((m) => m.material === coat.putty)); assert.equal(coat.putty.wireframe, false); assert.equal(coat.glow(0.24), 0, '점토는 방의 빛만 받는다'); assert.deepEqual(worn.map(ownOf), [cloth, hair], '버릴 때 쓸 제 재질을 잊지 않는다');
  wear('wire'); assert.deepEqual([head.look, head.wire, coat.putty.wireframe], ['clay', true, true]); wear('wire'); wear('photo'); assert.deepEqual([head.look, head.wire], ['photo', false]); assert.deepEqual(worn.map((m) => m.material), [cloth, hair]); assert.equal(painted, 4); coat.kind = '없는 것'; assert.equal(coat.kind, 'photo');
});
test('얼굴은 35MB 모델을 받기 전에도 재어 둘 수 있고, 잊으라고 하면 잊는다', () => {
  globalThis.document = { createElement: () => ({ getContext: () => ({ drawImage() {} }) }) }; const points = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 })); Object.assign(points, { 234: { x: 0.35, y: 0.5, z: 0 }, 454: { x: 0.65, y: 0.5, z: 0 }, 33: { x: 0.42, y: 0.4, z: 0 }, 263: { x: 0.58, y: 0.4, z: 0 } });
  const face = createMyFace({ video: { videoWidth: 640, videoHeight: 480 } }), texts = []; let done = 0; face.see(points, 0); assert.equal(face.taken, false, '재라고 하기 전에는 모으지 않는다'); face.learn((t) => texts.push(t), () => { done++; });
  for (let i = 0; i < FACES + 1; i++) { assert.equal(face.taken, done === 1); face.see(points, 100 + i * 40); } assert.equal(done, 1); assert.deepEqual([face.taken, face.learning, face.fit], [true, false, null], '모델이 없으니 얼굴형은 아직이다'); assert.ok(texts.some((t) => /%/.test(t)) && texts.at(-1) === ''); assert.doesNotMatch(texts.at(-2), / 0%$/, '끝나기 바로 앞에 0% 로 돌아가지 않는다'); assert.equal(face.step(0.1), false);
  face.forget(); assert.equal(face.taken, false); face.learn(() => {}, () => {}); face.see(points, 9000); face.quit(); for (let i = 0; i < 40; i++) face.see(points, 9100 + i * 40); assert.equal(face.taken, false, '그만두면 더 모으지 않는다');
});
