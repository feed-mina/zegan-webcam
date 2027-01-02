// 캐릭터가 사는 방: 테마 표에 빠진 칸이 없는지, 방의 물건이 모두 아는 이름표를 달고 있는지, 단추 노릇을 하는 창문과 모니터만 따로 밝혀지는지 본다
import test from 'node:test'; import vm from 'node:vm'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { build } from 'esbuild'; import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { ROOM, PARTS, SEATS, THEMES } from '../src/room/themes.js';

const pen = new Proxy({}, { get: (_, k) => (/Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
globalThis.document = { createElement: () => ({ getContext: () => pen }) };
const { createRoom } = await import('../src/room/room.js');

test('테마마다 모든 부분의 색과 빛, 화면 색이 있다', () => {
  for (const [id, t] of Object.entries(THEMES)) {
    for (const part in PARTS) if (part !== 'chara') assert.match(t.parts[part] || '', /^#[0-9a-f]{6}$/, `${id} ${part}`);
    for (const k of ['bg', 'ink', 'panel', 'accent', 'on']) assert.match(t.page[k] || '', /^#[0-9a-f]{6}$/, `${id} ${k}`);
    assert.equal(t.hemi.length, 3); assert.ok(t.self > 0 && t.self <= 1, `${id} self`); for (const k of ['key', 'lampLight', 'strip', 'patch']) assert.equal(t[k].length, 2, `${id} ${k}`);
  }
});
test('방의 물건은 모두 아는 이름표를 달고, 벽과 바닥은 적어 둔 크기에 맞는다', () => {
  const home = createRoom(), seen = new Set(); home.room.traverse((o) => { if (o.userData.part) seen.add(o.userData.part); });
  assert.deepEqual([...seen].sort(), Object.keys(PARTS).filter((p) => p !== 'chara').sort());
  let floor = null; home.room.traverse((o) => { if (o.userData.part === 'floor') floor = o; }); assert.ok(floor.geometry.parameters.width >= ROOM.w && floor.geometry.parameters.depth >= ROOM.d);
});
test('테마를 고르면 색이 목표 색까지 옮겨 간다', () => {
  const home = createRoom(), wall = () => { let c = ''; home.room.traverse((o) => { if (o.userData.part === 'wall') c = o.material.color.getHexString(); }); return '#' + c; };
  home.setTheme('cozy', true); assert.equal(wall(), THEMES.cozy.parts.wall); home.setTheme('neon'); assert.equal(wall(), THEMES.cozy.parts.wall);
  home.step(0.2); assert.notEqual(wall(), THEMES.cozy.parts.wall); for (let i = 0; i < 60; i++) home.step(0.1); assert.equal(wall(), THEMES.neon.parts.wall);
});

/* ---------- 단추 노릇을 하는 물건: 창문과 모니터 (누르면 방 서랍과 방송 칸이 열린다) ---------- */
/** 방 안에서 조건에 맞는 조각들 */
const pick = (home, yes) => { const l = []; home.room.traverse((o) => { if (o.isMesh && yes(o)) l.push(o); }); return l; };
const lit = (m) => (m.material.emissive.getHex() ? m.material.emissiveIntensity : 0), rimOf = (home, name) => pick(home, (o) => o.userData.rim === name)[0];
test('창문과 모니터는 이름표를 달고, 몸체는 같은 부분의 다른 물건과 재질을 나눠 쓰지 않는다', () => {
  const home = createRoom(); assert.deepEqual(Object.keys(home.things).sort(), ['monitor', 'window']);
  for (const [name, part] of [['window', 'trim'], ['monitor', 'metal']]) {
    const all = home.things[name], bodies = all.slice(0, -1), face = all.at(-1), rest = pick(home, (o) => o.userData.part === part && o.userData.thing !== name);
    assert.deepEqual(new Set(pick(home, (o) => o.userData.thing === name)), new Set(all), name); assert.ok(bodies.length > 0 && bodies.every((m) => m.userData.part === part), name + ' 의 몸체는 제 부분의 이름을 그대로 갖는다');
    assert.ok(rest.length > 0, part + ' 부분에 다른 물건도 있다'); assert.ok(bodies.every((m) => rest.every((o) => o.material !== m.material)), name); assert.ok(!face.userData.part && face.material.map, name + ' 의 그림');
    const rim = rimOf(home, name); assert.ok(rim && !rim.visible && !rim.userData.part && !rim.userData.thing, name + ' 의 테두리는 숨어 있고, 누를 때 찾는 물건이 아니다');
  }
});
test('물건 하나를 밝히면 그 물건만 빛나고 강조색 테두리가 생기며, 끄면 처음으로 돌아간다', () => {
  const home = createRoom(); home.setTheme('cozy', true); const bodies = (name) => home.things[name].slice(0, -1), face = (name) => home.things[name].at(-1).material.color.r, others = pick(home, (o) => o.userData.part && !o.userData.thing && o.userData.part !== 'lamp');
  const state = () => ({ window: [Math.max(...bodies('window').map(lit)), face('window'), rimOf(home, 'window').visible], monitor: [Math.max(...bodies('monitor').map(lit)), face('monitor'), rimOf(home, 'monitor').visible], others: Math.max(...others.map(lit)) }), calm = { window: [0, 1, false], monitor: [0, 1, false], others: 0 };
  assert.deepEqual(state(), calm);
  home.glow('window'); let s = state(); assert.ok(s.window[0] > 0 && s.window[1] > 1 && s.window[2] === true, JSON.stringify(s)); assert.deepEqual([s.monitor, s.others], [calm.monitor, 0], '창문만 밝아진다'); assert.equal('#' + rimOf(home, 'window').material.color.getHexString(), THEMES.cozy.page.accent);
  home.glow('monitor'); s = state(); assert.ok(s.monitor[0] > 0 && s.monitor[1] > 1 && s.monitor[2] === true, JSON.stringify(s)); assert.deepEqual([s.window, s.others], [calm.window, 0], '옮겨 가면 앞의 것은 꺼진다');
  home.glow('chara'); assert.deepEqual(state(), calm, '방이 모르는 이름이면 끈다 (캐릭터는 화면 쪽에서 밝힌다)'); home.glow('window'); home.glow(null); assert.deepEqual(state(), calm);
  // 테두리 색은 밝힐 때의 테마 강조색이다
  home.setTheme('neon', true); home.glow('monitor'); assert.equal('#' + rimOf(home, 'monitor').material.color.getHexString(), THEMES.neon.page.accent); home.glow(null);
});
test('부분을 살짝 밝힐 때와 테마를 바꿀 때, 창문과 모니터의 몸체도 제 부분을 그대로 따라간다', () => {
  const home = createRoom(); home.setTheme('cozy', true); const frame = home.things.window[0], stand = home.things.monitor[0], other = (part) => pick(home, (o) => o.userData.part === part && !o.userData.thing)[0];
  home.light('trim'); assert.deepEqual([lit(frame), lit(other('trim')), lit(stand), lit(other('metal'))], [0.28, 0.28, 0, 0]); home.light('metal'); assert.deepEqual([lit(frame), lit(stand), lit(other('metal'))], [0, 0.28, 0.28]);
  home.glow('window'); assert.ok(lit(frame) > 0 && lit(other('trim')) === 0, '물건을 밝혀도 같은 부분의 다른 물건은 그대로다'); assert.equal(lit(stand), 0.28, '살짝 밝힌 부분은 그대로 남는다'); home.light(null); home.glow(null); assert.deepEqual([lit(frame), lit(stand)], [0, 0]);
  home.setTheme('neon'); for (let i = 0; i < 5; i++) { home.step(0.1); for (const [m, part] of [[frame, 'trim'], [stand, 'metal']]) assert.equal(m.material.color.getHex(), other(part).material.color.getHex(), part + ' 색이 옮겨 가는 동안에도 같다'); }
  for (let i = 0; i < 60; i++) home.step(0.1); assert.equal('#' + frame.material.color.getHexString(), THEMES.neon.parts.trim); assert.equal('#' + stand.material.color.getHexString(), THEMES.neon.parts.metal);
});

/* ---------- 한자리에서 앞을 보는 테마 ---------- */
const jpg = { name: 'bytes', setup(b) { b.onLoad({ filter: /\.jpg$/ }, (a) => ({ contents: fs.readFileSync(a.path), loader: 'binary' })); } };
const built = await build({ entryPoints: [path.join(import.meta.dirname, '../src/room/seat.js')], bundle: true, format: 'esm', write: false, target: 'node20', plugins: [jpg], logLevel: 'error' });
const { createSeat, EYE, TURN, GOLD, PLACES } = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].contents).toString('base64'));

test('앉아서 보는 테마마다 화면 색과 빛이 있고, 이름이 방 테마와 겹치지 않는다', () => {
  for (const [id, t] of Object.entries(SEATS)) {
    assert.ok(!(id in THEMES), id); for (const k of ['bg', 'ink', 'panel', 'accent', 'on']) assert.match(t.page[k] || '', /^#[0-9a-f]{6}$/, `${id} ${k}`);
    assert.equal(t.hemi.length, 3); assert.ok(t.self > 0 && t.self <= 1, `${id} self`); for (const k of ['key', 'fire', 'moon', 'candle', 'rim']) assert.equal(t[k].length, 2, `${id} ${k}`);
  }
});
test('소품은 캐릭터보다 뒤에 있고, 금가루 30개도 앞을 가리지 않는다', () => {
  for (const [kind, x, y, z, long] of PLACES) { assert.ok(z + long / 2 < -0.2, `${kind} ${x} ${y}`); assert.ok(z < EYE.near.z); }
  const seat = createSeat(), p = seat.gold.geometry.attributes.position; assert.equal(GOLD, 30); assert.equal(p.count, GOLD);
  for (const t of [0, 7, 100]) { seat.float(t); for (let i = 0; i < GOLD; i++) assert.ok(p.getZ(i) < -0.4 && Number.isFinite(p.getX(i))); }
});
/* ---------- 마법사 서재 ---------- */
const { GRAINS, grains, HELPER } = await import('../src/room/grain.js'), { buildStudy, STUDY } = await import('../src/room/study.js'), { MOST, pixels, reach } = await import('../src/room/still.js');

test('돌, 나무, 가죽, 천의 높낮이는 이어 붙여도 이음매가 없고, 값이 모두 숫자다', () => {
  for (const [name, f] of Object.entries(GRAINS)) for (let i = 0; i < 40; i++) {
    const k = (i + 0.5) / 40; for (const v of f(k, 0.3)) assert.ok(Number.isFinite(v), name);
    for (const [a, b] of [[f(0, k), f(1 - 1e-7, k)], [f(k, 0), f(k, 1 - 1e-7)]]) assert.ok(Math.abs(a[0] - b[0]) < 0.02, `${name} ${k}`);
  }
});
test('무늬는 일꾼이 굽든 화면에서 굽든 똑같고, 일꾼에게 넘기는 글은 바깥의 것을 쓰지 않으며, 일꾼이 멈추면 화면에서 이어 굽는다', async () => {
  const jobs = [['stone', 48, 3.2], ['floor', 32, 2.2], ['oak', 32, 1.6], ['hide', 16, 0.9], ['cloth', 16, 1.2]], bytes = (list) => list.map((m) => [m.map, m.normalMap, m.roughnessMap].map((t) => [t.image.width, Buffer.from(t.image.data).toString('base64')])); let hired = 0, fired = 0, did = 0;
  // 가짜 일꾼: 넘겨받은 글을 아무것도 없는 곳에서 돌린다. 바깥의 것을 쓰면 여기서 오류가 난다
  const make = () => { hired++; const me = { terminate() { fired++; } }, room = vm.createContext({ postMessage: (data) => setTimeout(() => { did++; me.onmessage({ data }); }) }); vm.runInContext(HELPER, room); me.postMessage = (data) => room.onmessage({ data }); return me; };
  const plain = bytes(await grains(jobs, { make() { throw new Error('일꾼 없음'); } })), helped = bytes(await grains(jobs, { make })); assert.deepEqual(helped, plain); assert.deepEqual([hired, fired, did], [2, 2, 5]); assert.deepEqual(plain.map((m) => m[0][0]), [48, 32, 32, 16, 16]);
  const warn = console.warn; console.warn = () => {}; try { let gone = 0; const weak = () => ({ terminate() { gone++; }, postMessage() { setTimeout(() => this.onerror({ message: '멈춤' })); } }); assert.deepEqual(bytes(await grains(jobs, { make: weak })), plain); assert.equal(gone, 2); } finally { console.warn = warn; }
});
test('서재는 재료마다 한 덩어리이고, 방 안에 들어 있으며, 캐릭터가 설 자리는 비어 있다', async () => {
  const study = await buildStudy(), solid = study.group.children.filter((o) => study.mats[o.name]); let n = 0; assert.ok(solid.length > 10 && solid.length < 30);
  for (const o of solid) {
    const p = o.geometry.attributes.position, box = new Box3().setFromBufferAttribute(p); n += p.count / 3; for (const k of ['position', 'normal', 'uv']) assert.ok(o.geometry.attributes[k].array.every(Number.isFinite), `${o.name} ${k}`);
    assert.ok(box.min.x > STUDY.left - 0.05 && box.max.x < STUDY.right + 0.05 && box.min.y > -0.05 && box.max.y < STUDY.high + 0.05, o.name);
    const v = new Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (v.y > 0.05 && v.y < 2.1) assert.ok(Math.hypot(v.x, v.z) > 0.6, `${o.name} ${v.toArray()}`); }
  }
  assert.ok(n > 20000 && n < 150000, `삼각형 ${n}`); for (const t of [0, 3, 500]) study.step(t); assert.equal(study.veil.children.length, 3);
});
test('한 번 그려 두는 방은 고개를 끝까지 돌려도 화면을 다 덮고, 너무 커지지 않는다', () => {
  for (const { down } of Object.values(EYE)) for (const [w, h] of [[1440, 860], [412, 892], [1920, 1080]]) {
    const camera = new PerspectiveCamera(34, w / h, 0.1, 60), area = reach(camera.projectionMatrixInverse, TURN, down), [pw, ph] = pixels(area, h); assert.ok(pw * ph <= MOST * 1.01 && pw <= 8192 && ph <= 8192);
    camera.rotation.order = 'YXZ'; for (const yaw of [TURN.left, 0.1, -TURN.right]) for (const pitch of [-down - TURN.down, -down + TURN.up]) { camera.rotation.set(pitch, yaw, 0); camera.updateMatrixWorld(); for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) { const v = new Vector3(x, y, 0.5).unproject(camera), a = v.x / -v.z, b = v.y / -v.z; assert.ok(a >= area[0] && a <= area[1] && b >= area[2] && b <= area[3], `${w}x${h} ${yaw} ${pitch}`); } }
  }
});
