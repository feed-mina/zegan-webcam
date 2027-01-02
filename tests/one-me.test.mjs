// "나" 서랍 하나로 모으기 (UI·UX 가이드 3단계): 옛 캐릭터 화면과 내 3D 얼굴 화면에만 있던 것이 방 화면으로 왔는지 본다.
// 얼굴 보기, 돌려 보기, 크게 움직이기, 3D 나의 겉모습(사진, 점토, 그물), 얼굴 3D 파일 저장. 35MB 모델 없이 도는 것만 여기서 보고, 진짜 화면은 cover.test.mjs 처럼 브라우저로 본다.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { easeTurn, faceFar, faceWide, turnBy, turnName, VIEWS } from '../src/room/ui.js'; import { createLook, LOOKS } from '../src/whole/look.js'; import { connectMe } from '../src/whole/panel.js'; import { CLAY } from '../src/me3d/head.js';

const here = import.meta.dirname, read = (name) => fs.readFileSync(path.join(here, name), 'utf8').replaceAll('\r\n', '\n'), html = read('../src/room/index.html'), app = read('../src/room/app.js');
const FOV = 34, WIDE = 16 / 9, PHONE = 390 / 844;

test('보는 거리는 방 전체, 가까이, 얼굴 셋이고, 단추가 모두 방 서랍에 있다', () => {
  assert.deepEqual(VIEWS, ['far', 'near', 'face']); const looks = /<div id="looks"[^>]*>(.*?)<\/div>/.exec(html)[1];
  assert.deepEqual([...looks.matchAll(/<button id="(\w+)"[^>]*>([^<]+)</g)].map((m) => [m[1], m[2]]), [['far', '방 전체'], ['near', '가까이'], ['face', '얼굴']]);
  assert.match(app, /for \(const v of VIEWS\) \$\(v\)\.onclick = \(\) => look\(v\);/); assert.match(app, /nameNear = \(\) => \{ for \(const v of VIEWS\) press\(v, view === v\);/);
  assert.match(app, /!seated\(\) && view === 'face' && \{ minDistance: 0\.45 \}/, '얼굴 보기는 방 전체 보기의 가장 가까운 거리(1.2m)보다 다가간다');
});

test('얼굴 보기: 넓은 창에서는 방송의 얼굴 구도 그대로이고, 좁은 창이나 둘이 나와 있을 때는 얼굴이 잘리지 않게 물러난다', () => {
  // 방송의 얼굴 구도는 0.91m 에서 본다. 넓은 창에서 한 사람이면 그보다 덜 물러나도 되므로 그 자리를 그대로 쓴다
  assert.ok(faceFar(FOV, WIDE) < 0.91, String(faceFar(FOV, WIDE))); assert.ok(faceFar(FOV, 658 / 585) < 0.91);
  // 핸드폰처럼 좁으면 물러난다. 그래도 가까이 보기(2.5m 넘게)보다는 훨씬 가깝다
  const phone = faceFar(FOV, PHONE); assert.ok(phone > 1.3 && phone < 1.7, String(phone));
  // 물러난 자리에서 화면의 가로에 들어오는 폭: 한 사람은 얼굴 폭의 두 배(0.42m), 둘은 나란히 선 두 사람(1.4m)
  const across = (far, aspect) => 2 * far * Math.tan(FOV * Math.PI / 360) * aspect; assert.ok(Math.abs(across(phone, PHONE) - 0.42) < 1e-9); assert.ok(Math.abs(across(faceFar(FOV, WIDE, true), WIDE) - 1.4) < 1e-9);
  assert.ok(faceFar(FOV, WIDE, true) > 1.2 && faceFar(FOV, WIDE, true) < 1.4, '둘일 때 넓은 창에서는 방송의 구도(1.32m)와 비슷하다');
  // 서재에서는 제자리에서 확대한다. 넓은 창의 한 사람은 방송과 같은 20도면 되고, 둘이면 더 넓게, 좁은 창이면 조금 더 넓게 본다
  assert.ok(faceWide(1.6, WIDE) < 20); const two = faceWide(1.6, WIDE, true); assert.ok(two > 20 && two < FOV, String(two)); const tall = faceWide(2.5, PHONE); assert.ok(tall > 20 && tall < 22, String(tall));
  assert.match(app, /fov: Math\.min\(FOV, Math\.max\(20 \* tall\(\), faceWide\(e\.z, camera\.aspect, mate\.shown\)\)\)/, '확대는 방 전체를 볼 때의 시야보다 넓어지지 않는다');
  assert.match(app, /far = Math\.max\(to\.position\.distanceTo\(to\.target\), faceFar\(FOV, camera\.aspect, mate\.shown\)\)/);
});

test('돌려 보기: 앞모습, 옆모습, 뒷모습 단추와 막대. 옆모습은 누를 때마다 왼쪽과 오른쪽이 바뀐다', () => {
  assert.equal(turnBy('front', 135), 0); assert.equal(turnBy('back', 0), 180); assert.equal(turnBy('side', 0), 90); assert.equal(turnBy('side', 90), -90); assert.equal(turnBy('side', -90), 90); assert.equal(turnBy('side', 35), 90);
  assert.deepEqual([0, 90, -90, 180, -180, 35, -5].map(turnName), ['front', 'side', 'side', 'back', 'back', '', '']);
  // 천천히 돌아서 바라는 각도에 닿는다. 지나치지 않는다. 움직임 줄이기에서는 바로 간다
  let a = 0; const seen = []; for (let i = 0; i < 80; i++) { a = easeTurn(a, Math.PI / 2, 1 / 24); seen.push(a); } assert.ok(seen.every((v, i) => v <= Math.PI / 2 && (i === 0 || v >= seen[i - 1]))); assert.equal(a, Math.PI / 2); assert.ok(seen[0] > 0.2 && seen[0] < 0.6, '첫 장에 다 돌지 않는다');
  // 느린 PC(1초에 15번)에서 뒷모습으로 돌 때도 한 그림에 24도를 넘지 않고, 1초 남짓이면 다 돈다. 빠른 PC(1초에 60번)에서는 0.8초 안에 거의 다 돈다
  for (const [rate, frames] of [[15, 20], [60, 48]]) { let at = 0, most = 0; for (let i = 0; i < frames; i++) { const next = easeTurn(at, Math.PI, 1 / rate); most = Math.max(most, next - at); at = next; } assert.ok(most <= 2 * Math.PI / rate + 1e-9, `1초에 ${rate}번: 한 그림에 ${(most * 180 / Math.PI).toFixed(1)}도`); assert.ok(Math.PI - at < 0.1, `1초에 ${rate}번: ${frames}장 뒤 ${(at * 180 / Math.PI).toFixed(1)}도`); }
  assert.ok(Math.abs(easeTurn(0, -Math.PI, 1 / 15) + 2 * Math.PI / 15) < 1e-9, '반대쪽으로도 같은 빠르기로 돈다');
  assert.equal(easeTurn(0, -Math.PI, 1 / 24, true), -Math.PI); assert.equal(easeTurn(1, 1, 0.1), 1);
  // 막대는 −180도에서 180도까지, 단추는 44px 이상 (단추의 기본 높이)
  assert.match(html, /<input id="turn" type="range" min="-180" max="180" step="5" value="0" aria-label="캐릭터를 돌리는 각도">/); for (const k of ['front', 'side', 'back']) assert.match(html, new RegExp(`<button id="turn_${k}" type="button" aria-pressed="${k === 'front'}">`));
  assert.match(html, /#turns input\{width:100%;min-height:44px/);
  // 캐릭터는 늘 보는 사람을 향하므로, 돌린 만큼을 저마다 제자리에서 더한다. 2번이 안 보일 때는 2번에 쌓지 않는다. 방송에는 돌리지 않은 모습이 나간다
  assert.match(app, /facing = easeTurn\(facing, live \? 0 : angle \* Math\.PI \/ 180, dt, still\); if \(!mate\.person\) lead\.rotation\.y = facing; else \{ lead\.rotation\.y \+= facing; if \(mate\.shown\) pal\.rotation\.y \+= facing; \}/);
  assert.match(html, /body\.live #looks,body\.live #turns,/, '방송 칸에서는 듣지 않는 단추를 감춘다');
});

test('크게 움직이기: "나" 서랍의 스위치이고, 처음에는 켜져 있고, 끈 것을 기억한다', () => {
  assert.match(html, /<button id="big" class="sw" type="button" aria-pressed="true"><span>크게 움직이기<small>[^<]+<\/small><\/span><i><\/i><\/button>/);
  assert.match(app, /const setBig = \(on\) => \{ follow\.big = on; press\('big', on\); \}; \$\('big'\)\.onclick = \(\) => \{ setBig\(!follow\.big\); memo\.write\('room-big', follow\.big \? '1' : '0'\); \}; if \(memo\.read\('room-big'\) === '0'\) setBig\(false\);/);
  const me = /<section id="drawer_me"[\s\S]*?\n<\/section>/.exec(html)[0]; for (const id of ['big', 'turn', 'me_looks', 'me_save', 'arms', 'two', 'center']) assert.match(me, new RegExp(`id="${id}"`), id + ' 가 "나" 서랍에 없다');
});

/** 가짜 머리, 온몸, 옷: 무엇을 받았는지만 적는다 */
function dressed() { const head = { look: 'photo', wire: false }, figure = { painted: 0, paint() { this.painted++; } }, own = [{ name: '윗옷' }, { name: '머리카락' }], worn = own.map((material) => ({ material, userData: {} })); return { head, figure, worn, own }; }
test('겉모습: 점토와 그물에서는 살, 머리카락, 옷이 모두 찰흙 재질 하나를 쓰고, 사진으로 돌아오면 제 재질을 되찾는다', () => {
  assert.deepEqual(LOOKS, ['photo', 'clay', 'wire']); const look = createLook(), d = dressed(); assert.equal(look.value, 'photo');
  look.value = 'clay'; look.dress(d); assert.equal(d.head.look, 'clay'); assert.equal(d.head.wire, false); assert.equal(d.figure.painted, 1, '머리의 색을 몸으로 다시 옮긴다'); assert.ok(d.worn.every((m) => m.material === look.clay)); assert.equal(look.clay.wireframe, false);
  look.value = 'wire'; look.dress(d); assert.equal(d.head.look, 'clay'); assert.equal(d.head.wire, true); assert.equal(look.clay.wireframe, true); assert.ok(d.worn.every((m, i) => m.material === look.clay && m.userData.own === d.own[i]), '제 재질을 잃지 않는다');
  look.value = 'photo'; look.dress(d); assert.equal(d.head.look, 'photo'); assert.equal(d.head.wire, false); assert.deepEqual(d.worn.map((m) => m.material), d.own); assert.ok(d.worn.every((m) => !m.userData.own));
  // 옷을 새로 짓기 전에는 제 재질로 되돌린다. 그래야 함께 쓰는 찰흙 재질이 아니라 옷의 재질이 버려진다
  look.value = 'clay'; look.dress(d); look.undress(d.worn); assert.deepEqual(d.worn.map((m) => m.material), d.own); look.undress(d.worn); assert.deepEqual(d.worn.map((m) => m.material), d.own, '두 번 불러도 같다');
  look.value = '모르는 값'; assert.equal(look.value, 'photo');
  // 찰흙 색은 머리 모델의 점토 색과 같다
  const lin = (v) => ((v / 255 + 0.055) / 1.055) ** 2.4; for (const [i, k] of ['r', 'g', 'b'].entries()) assert.ok(Math.abs(look.clay.color[k] - lin(CLAY[i])) < 1e-6);
});

test('겉모습: 온몸을 다시 지을 때도 이어지고, 점토에서는 인형처럼 다듬은 색(볼의 붉은 기, 윤기)을 빼고 모양만 남긴다', () => {
  const whole = read('../src/whole/whole.js'), head = read('../src/me3d/head.js'), figure = read('../src/whole/figure.js');
  assert.match(whole, /surface\.undress\(worn\); for \(const m of worn\) \{ group\.remove\(m\);/); assert.match(whole, /if \(surface\.value !== 'photo'\) surface\.dress\(\{ head, figure, worn \}\);/);
  assert.match(whole, /set look\(v\) \{ surface\.value = v; if \(made && face\.fit\) surface\.dress\(\{ head: face\.head, figure, worn \}\); \}, get look\(\) \{ return surface\.value; \}/);
  assert.match(head, /set doll\(k\) \{ shaped = k; doll\.value = look === 'photo' \? k : 0;/); assert.match(head, /get doll\(\) \{ return shaped; \}/, '눈과 턱의 모양은 점토에서도 그대로다'); assert.match(head, /set look\(value\) \{ look = value; doll\.value = look === 'photo' \? shaped : 0; paint\(\); \}/);
  assert.match(figure, /const skin = head\.look === 'clay' \? CLAY : head\.tone\.skin;/, '목 아래도 점토 색이 된다');
});

/** 가짜 화면: 겉모습 단추 셋이 있는 3D 나 칸 */
function panel(ids = ['me_look_photo', 'me_look_clay', 'me_look_wire']) {
  const els = {}, pressed = {}; for (const id of ['mePanel', 'body3d', 'me_again', ...ids]) els[id] = { id, hidden: false, setAttribute() {}, classList: { toggle() {}, contains: () => false } };
  const whole = { on: true, look: 'photo', wish: { outfit: 'photo' }, change() {}, polish() {} };
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null, setItem() {} }, configurable: true, writable: true }); globalThis.document = { createElement: () => ({}) };
  connectMe({ $: (id) => els[id], press(id, on) { pressed[id] = on; }, whole, face: {}, follow: { on: false }, fail() {} }); return { els, pressed, whole };
}
test('겉모습 단추: 누른 것이 3D 나에 가고 그 단추에만 불이 들어온다. 단추가 없는 화면에서는 건너뛴다', () => {
  const { els, pressed, whole } = panel(); els.me_look_clay.onclick(); assert.equal(whole.look, 'clay'); assert.deepEqual([pressed.me_look_photo, pressed.me_look_clay, pressed.me_look_wire], [false, true, false]);
  els.me_look_wire.onclick(); assert.equal(whole.look, 'wire'); assert.deepEqual([pressed.me_look_photo, pressed.me_look_clay, pressed.me_look_wire], [false, false, true]);
  els.me_look_photo.onclick(); assert.equal(whole.look, 'photo'); assert.deepEqual([pressed.me_look_photo, pressed.me_look_clay, pressed.me_look_wire], [true, false, false]);
  assert.doesNotThrow(() => panel([]), '옛 캐릭터 화면에는 이 단추가 없다');
  const looks = /<div id="me_looks"[^>]*>(.*?)<\/div>/.exec(html)[1]; assert.deepEqual([...looks.matchAll(/<button id="me_look_(\w+)"[^>]*aria-pressed="(\w+)">([^<]+)</g)].map((m) => m.slice(1)), [['photo', 'true', '사진'], ['clay', 'false', '점토'], ['wire', 'false', '그물']]);
});

test('얼굴 3D 파일 저장: 얼굴을 다 잰 뒤에만 my-face.obj 로 내려받고, 상태 복사에 보기와 얼굴형이 들어간다', () => {
  assert.match(html, /<button id="me_save" class="btn" type="button">얼굴 3D 파일 저장<\/button>/);
  assert.match(app, /\$\('me_save'\)\.onclick = \(\) => \{\n  if \(!face\.fit\) return note\('얼굴을 다 잰 뒤에 저장할 수 있어요', 4000\);\n  const a = document\.createElement\('a'\); a\.href = URL\.createObjectURL\(new Blob\(\[face\.head\.obj\(\)\], \{ type: 'text\/plain' \}\)\); a\.download = 'my-face\.obj'; a\.click\(\);/);
  assert.match(app, /`보기: \$\{view\}, 돌림 \$\{angle\}도, 크게 움직이기 \$\{follow\.big \? '켬' : '끔'\}, 카메라 /); assert.match(app, /얼굴형: \$\{face\.fit \? `맞춤 \(어긋남 \$\{face\.fit\.before\.toFixed\(1\)\}mm → \$\{face\.fit\.after\.toFixed\(1\)\}mm\)` : '아직'\}/);
});
