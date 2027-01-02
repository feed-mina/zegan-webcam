/* 화면: 3D 방에 사람 캐릭터를 세우고, 웹캠에서 읽은 표정, 고개, 팔, 손가락을 넘긴다. 테마를 고르면 방과 캐릭터가 받는 빛이 함께 바뀐다. 마법사 서재는 방 대신 한자리에서 앞을 보는 장면(seat.js)을, 내 방은 폰으로 찍은 점 묶음(scan.js)을 쓴다. 늘 보이는 단추는 "메뉴"와 아래의 웹캠, 나, 방, 방송뿐이고 나머지는 서랍(ui.js) 안에 있다. 5초 동안 손을 떼면 그 단추들도 숨고, 웹캠이 켜져 있다는 표시만 남는다. "방송"을 누르면 그 자리에서 방송 칸(src/live)이 열려 같은 방을 유튜브로 보낸다. */
import * as THREE from 'three'; import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createFollower, HINTS } from '../anime/follow.js'; import { loadPerson } from '../anime/stage.js'; import { pose } from '../anime/drive.js';
import { createMyFace } from '../me3d/face.js'; import { createWhole } from '../whole/whole.js'; import { connectMe } from '../whole/panel.js'; import { createRoom, SPOT } from './room.js'; import { createSeat, sight, TURN } from './seat.js'; import { createScan } from './scan.js'; import { createClean } from './clean.js'; import { connectPlan } from './plan.js'; import { sampleStream } from '../whole/sample.js'; import { PARTS, SCANS, SEATS, THEMES } from './themes.js'; import { createLive } from '../live/live.js'; import { placeFor } from '../live/shots.js'; import { FRAMES } from '../tracker.js'; import { connectPair, TOGETHER } from '../people/panel.js'; import { createMate } from './mate.js'; import { bubble, connectRest, connectUi, easeTurn, faceFar, faceWide, firstDay, onLeft, picture, raised, STEPS, STEPS_DONE, turnBy, turnName, twice, VIEWS } from './ui.js';

const $ = (id) => document.getElementById(id), press = (id, on) => $(id).setAttribute('aria-pressed', String(on));
/** 말풍선의 크기와 자리. w 가 0 이면 다음에 그릴 때 크기를 다시 잰다. head 는 화면에서 머리 꼭대기의 높이. begun: 화면을 다 차렸는지. 서랍과 가구 놓기 칸은 차리는 도중에도 "닫혔다"고 알려 오는데, 그때는 아직 안내 글을 만들 수 없다. 다 차린 뒤에는 열리고 닫힐 때마다 안내 글을 바로 고친다 (처음 온 날의 걸음이 열린 서랍 위에 남지 않게) */
let begun = false; const talk = { w: 0, h: 0, x: NaN, y: NaN, tail: NaN, head: NaN }, ui = connectUi({ $, onChange(open) { talk.w = 0; if (open) rest.show(); if (begun) showHint(); } });
/** 5초 동안 손을 떼면 단추를 숨긴다 (ui.js 의 connectRest). 서랍, 가구 놓기, 방송 칸이 열려 있거나 방을 짓는 중이면 숨기지 않는다. H 를 누르면 움직여도 숨긴 채로 둔다 */
let lone = false; const rest = connectRest({ busy: () => !!live || !!ui.open || planning || !$('msg').hidden, onChange(hidden, bare) { document.body.classList.toggle('rest', hidden); if (bare === lone) return; lone = bare; if (bare) tell('단추를 숨겼어요. H 를 누르면 돌아와요'); else untell(); } });
/** 핸드폰처럼 좁은 화면인지. index.html 의 640px 와 같은 기준이다. 방을 크게 보여 주는 배율: 핸드폰은 방의 양옆이 조금 잘려도 캐릭터가 크게 보이는 쪽을 고른다 */
const slim = () => innerWidth <= 640, grow = () => (slim() ? 1.55 : 1.2);
/** 가구 놓기 칸이 열려 있는지, 그리고 지금 그림을 옮겨 둔 만큼(px) */
let planning = false; const moved = { x: 0, y: 0 };
/** 열려 있는 서랍이나 가구 놓기 칸의 자리. 없으면 null */
const aside = () => { const el = ui.open ? $('drawer_' + ui.open) : planning ? $('planPanel') : null; return el ? el.getBoundingClientRect() : null; };
const ALL = { ...THEMES, ...SEATS, ...SCANS }, FPS = 24, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let status = 'off', person = null, solo = false, problem = '', view = 'far', angle = 0, facing = 0, move = null, picked = null, pickedUntil = 0, down = null, last = 0, cost = 0, count = 0, since = 0, rate = 0, theme = 'cozy', light = false, arrived = false, building = false, tall = () => 1;

/* ---------- 방과 카메라 ---------- */
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, alpha: true }), FOV = 34, camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60), home = createRoom(), seat = createSeat(), scan = createScan(), clean = createClean(scan), seated = () => theme in SEATS, scanned = () => theme in SCANS;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true;
/** 방송 칸(studio)은 처음 열 때 한 번 만든다. live 는 열려 있는 동안에만 있다. /live 주소로 들어오면 처음부터 열려 있다 */
let live = null, studio = null; const enter = () => { studio ||= createLive({ $, press, renderer, still }); studio.connect({ retake() { limit(); move = place(); }, person: () => !!person, close: closeLive }); studio.enter(); live = studio; };
if (globalThis.location?.pathname === '/live') enter();
// 가구는 움직이지 않으므로 그림자는 필요할 때 한 번만 계산한다
renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
const controls = new OrbitControls(camera, renderer.domElement); Object.assign(controls, { enableDamping: true, enablePan: false });
// 방은 바깥에서 돌려 보고, 앉은 자리에서는 바로 앞의 점을 돌아 고개만 돌린다
const ORBIT = { enableZoom: true, rotateSpeed: 1, minDistance: 1.2, maxDistance: 18, minPolarAngle: 0.35, maxPolarAngle: 1.5, minAzimuthAngle: -Infinity, maxAzimuthAngle: Infinity };
const close = () => (live ? live.shot !== 'room' : view !== 'far'), eye = () => sight(close(), camera.aspect), HEAD = () => ({ enableZoom: false, rotateSpeed: -0.25, minDistance: 0, maxDistance: 1, minPolarAngle: Math.PI / 2 - eye().down - TURN.down, maxPolarAngle: Math.PI / 2 - eye().down + TURN.up, minAzimuthAngle: -TURN.right, maxAzimuthAngle: TURN.left });
const limit = () => Object.assign(controls, seated() ? HEAD() : ORBIT, !seated() && view === 'face' && { minDistance: 0.45 }, live && live.reach(seated() ? TURN : null));      // 얼굴 보기는 방 전체 보기보다 바짝 다가간다
// stand 는 보는 사람 쪽으로 도는 자리, lead 는 거기 선 1번, pal 은 함께 온 2번이다
const stand = new THREE.Group(), lead = new THREE.Group(), pal = new THREE.Group(), mate = createMate({ lead, group: pal, quick: still }); stand.add(lead, pal); home.room.add(stand);

/** 가까이 볼 때의 거리. 둘이면 옆으로 벌어져 서므로(가운데에서 0.5m 까지), 오른쪽 위의 웹캠 그림(200px)에 얼굴이 가리지 않게 물러난다. 핸드폰에서는 그 아래의 안내와 단추까지 피한다 */
const reach = () => { const one = 2.5 / Math.min(1, camera.aspect * 1.2), metre = Math.max(90, innerWidth / 2 - 200) / 0.5; return !mate.shown ? one : camera.aspect < 0.8 ? one * 1.4 : Math.max(one * 1.24, innerHeight / metre / (2 * Math.tan(FOV * Math.PI / 360))); };
/** 방 전체 보기, 캐릭터 가까이 보기, 얼굴 보기의 카메라 자리. 얼굴 보기는 방송의 "얼굴" 구도와 같은 자리에서 보고, 좁은 창이나 둘이 나와 있을 때는 얼굴이 잘리지 않게 물러난다 */
function place() {
  if (live) return live.place(seated() ? 'seat' : scanned() ? 'scan' : 'home', { info: scan.info, tall: tall(), two: mate.shown });
  const near = view !== 'far', tight = view === 'face';
  // 서재는 눈 자리에서 본 방을 미리 그려 두고 쓰므로, 얼굴은 다가가는 대신 확대한다
  if (seated()) { const e = eye(), position = new THREE.Vector3(0, e.y, e.z), down = tight ? (e.y - 1.36 * tall()) / e.z : e.down; return { position, target: position.clone().add(new THREE.Vector3(0, -Math.sin(down), -Math.cos(down)).multiplyScalar(0.1)), ...(tight && { fov: Math.min(FOV, Math.max(20 * tall(), faceWide(e.z, camera.aspect, mate.shown))) }) }; }
  if (tight) { const to = placeFor(scanned() ? 'scan' : 'home', 'face', { info: scan.info, tall: tall() }), far = Math.max(to.position.distanceTo(to.target), faceFar(FOV, camera.aspect, mate.shown)); return { target: to.target, position: to.position.sub(to.target).setLength(far).add(to.target) }; }
  if (scanned()) {
    const { size, spot } = scan.info, far = near ? reach() : Math.min(17.5, Math.max(6, 1.85 * Math.hypot(size.w, size.d, size.h) / Math.min(1, camera.aspect * 0.95))) / 1.2;
    const target = new THREE.Vector3(...(near ? [spot.x, 1.2, spot.z] : [0, size.h * 0.35, 0])); return { target, position: new THREE.Vector3(...(near ? [0.3, 0.1, 1] : [3.4, 4, 6])).setLength(far).add(target) };
  }
  const thin = Math.min(1, camera.aspect * 0.95), at = near ? [SPOT[0], 1.2, SPOT[2]] : [0, 0.85, 0], from = near ? [0.42, 0.1, 1] : [4.6, 3.25, 6.4], far = near ? reach() : Math.min(17.5, Math.max(10.8, 9 / thin)) / grow();
  const target = new THREE.Vector3(...at); return { target, position: new THREE.Vector3(...from).setLength(far).add(target) };
}
/** 화면을 얼마나 촘촘하게 그릴지. 가볍게를 켜면 배율은 1까지, 점은 모두 80만 개까지만 쓴다 */
function sharpen() { if (live) return; const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, light ? 1 : 1.5, Math.sqrt((light ? 0.8e6 : 1.3e6) / (w * h)))); renderer.setSize(w, h, false); }
function resize() {
  const w = innerWidth, h = innerHeight, wide = live ? live.fit() : w / h; sharpen(); seat.fit(wide); camera.aspect = wide; limit();
  const to = place(); camera.fov = to.fov || FOV; if (live) camera.clearViewOffset(); else frame(aside(), true);
  camera.position.copy(to.position); controls.target.copy(to.target); move = null; talk.w = 0;
}
/**
 * 방이 가려지지 않은 곳의 가운데에 오게 그림을 옮긴다. 보통은 아래 단추 줄만큼만 조금 올린다.
 * 서랍이 열려 있으면, 핸드폰에서는 아래에서 올라온 서랍 위로 올리고 넓은 화면에서는 서랍의 반대쪽으로 민다. 옷을 고르는 동안 캐릭터가 서랍 뒤에 숨지 않는다.
 * side: 열린 서랍의 자리. now: 천천히 옮기지 않고 바로
 */
function frame(side, now = false) {
  const w = innerWidth, h = innerHeight; let x = slim() ? w * -0.02 : 0, y = h * (slim() ? 0.02 : 0.03);
  if (side) { if (side.width > w * 0.8) y = Math.max(y, Math.min((h - side.top) / 2, talk.head + moved.y - talk.h - 74 || Infinity)); else x = onLeft(side, w) ? -side.right / 2 : (w - side.left) / 2; }      // 가까이 보는 장면에서는 머리 위에 메뉴 단추와 말풍선의 자리(74px + 말풍선 높이)가 남을 만큼만 올린다
  if (!now && Math.abs(x - moved.x) < 0.5 && Math.abs(y - moved.y) < 0.5) return; const k = now || still ? 1 : 0.3;
  moved.x += (x - moved.x) * k; moved.y += (y - moved.y) * k; camera.setViewOffset(w, h, moved.x, moved.y, w, h);
}
addEventListener('resize', () => (live ? live.fit() : resize())); resize();
const nameNear = () => { for (const v of VIEWS) press(v, view === v); $('far').textContent = seated() ? '조금 물러나서' : '방 전체'; }, look = (to) => { if (view === to) return; view = to; nameNear(); limit(); move = place(); };
for (const v of VIEWS) $(v).onclick = () => look(v);
function setLight(on) { light = on; press('light', on); sharpen(); try { localStorage.setItem('room-light', on ? '1' : ''); } catch { /* 저장하지 못해도 화면은 그대로 쓴다 */ } }
$('light').onclick = () => setLight(!light);

/* ---------- 테마 ---------- */
/** 지금 테마가 쓰는 장면: 코드로 만든 방, 앉아서 보는 자리, 폰으로 찍은 방 */
const place3d = () => (seated() ? seat : scanned() ? scan : home), dressLive = () => live?.dress(seated() ? 'seat' : scanned() ? 'scan' : 'home', place3d().scene, ALL[theme].page);
/** 캐릭터를 불러오거나 서재를 짓는 동안 화면 가운데에 한 줄로 알린다. 짓는 동안에는 캐릭터를 어둠 속에 세워 두지 않는다 */
function showWait() { const wait = building && seated(); stand.visible = !wait; $('hint').hidden = wait; if (!arrived) return; $('msg').hidden = !wait; $('msg').textContent = wait ? '서재를 짓는 중이에요…' : ''; }
function setTheme(id, now) {
  const was = place3d(); theme = id; const is = place3d(); if (is === seat && !seat.study) building = true; showWait();
  if (is === home) home.setTheme(id, now || still || was !== home); else is.load(scanned() ? FOV : undefined).then(() => scanned() && tidyRoom()).catch((error) => { console.warn(error); problem = '배경을 띄우지 못함: ' + String(error?.message || error); }).finally(() => { if (is === seat) { building = false; showWait(); renderer.shadowMap.needsUpdate = true; } });
  if (now || was !== is) { stand.position.set(...(seated() ? [0, 0, 0] : scanned() ? [scan.info.spot.x, 0.01, scan.info.spot.z] : SPOT)); (is === home ? home.room : is.scene).add(stand); renderer.shadowMap.needsUpdate = true; resize(); nameNear(); showHint(); }
  dressLive(); whole.self = ALL[id].self ?? 1;
  for (const k in ALL[id].page) document.documentElement.style.setProperty('--' + k, ALL[id].page[k]);
  if (!now) tell(`${ALL[id].name} · ${ALL[id].mood}`); $('spaces').hidden = !scanned() || $('space').options.length < 2; $('roomtools').hidden = !scanned(); if (!scanned() && plan.open_) plan.close(); for (const b of $('themes').children) b.setAttribute('aria-pressed', String(b.id === 'theme-' + id));
  hideTag(); try { localStorage.setItem('room-theme', id); } catch { /* 저장하지 못해도 화면은 그대로 쓴다 */ }
}
/** 방 이름을 2초만 보여 준다 */
let told = 0; function tell(text) { const m = $('mood'); m.textContent = text; m.classList.add('show'); clearTimeout(told); told = setTimeout(() => m.classList.remove('show'), 2000); }
/** 화면만 보기를 끝내면 그 안내도 바로 거둔다 */
function untell() { clearTimeout(told); $('mood').classList.remove('show'); }
/** 안내 글을 잠깐(ms) 그대로 둔다 */
function note(text, ms) { say(text); hold = performance.now() + ms; }
/** 테마 단추를 눌렀을 때. 방송 화면에서는 진짜 내 방이면 한 번 더 묻고, 아직 안 지은 서재면 다 지을 때까지 지금 방을 그대로 내보낸다. 바로 바꾸면 그동안 방송이 까맣게 나간다 */
let wanted = '';
async function choose(id) {
  if (live && id in SCANS && theme !== id && !live.sure((why) => note(why, 8000))) return; wanted = id;
  if (live && id in SEATS && !seat.scene.environment) {
    note('서재를 짓는 중이에요. 다 되면 저절로 바뀌어요', 60_000);
    try { await seat.load(); } catch (error) { console.warn(error); problem = '배경을 띄우지 못함: ' + String(error?.message || error); note('서재를 열지 못했어요. 다른 방을 골라 주세요', 8000); return; }
    hold = 0; showHint(); if (wanted !== id) return;
  }
  const old = theme; setTheme(id); if (old !== id) stepDone(2);
}
/** 방 고르는 카드: 테마의 색으로 그린 작은 방과 이름 */
function addTheme(id) { const b = document.createElement('button'), pic = document.createElement('i'), name = document.createElement('span'); b.type = 'button'; b.id = 'theme-' + id; b.className = 'card'; pic.className = 'pic'; pic.style.background = picture(id, ALL[id]); name.textContent = ALL[id].name; b.append(pic, name); b.onclick = () => choose(id); $('themes').append(b); if (id in SCANS) drawMine(); }
/** 내 방 카드의 그림. 서버가 만든 그림은 왼쪽이 위에서 본 방, 오른쪽이 앞에서 본 방이라 앞에서 본 쪽만 잘라 얹는다. 그림이 없으면 색으로 그린 빈 방이 남는다 */
function drawMine() {
  const pic = $('theme-myroom')?.firstChild, img = new Image(), W = 228, H = 138; if (!pic) return;
  img.onload = () => {
    const { w, h } = scan.info?.size || {}, wide = Math.min(img.width, img.height * (w + 0.2) / (h + 0.2) || img.width), k = Math.max(W / wide, H / img.height), c = document.createElement('canvas'); c.width = W; c.height = H;
    c.getContext('2d').drawImage(img, img.width - wide / 2 - W / k / 2, (img.height - H / k) / 2, W / k, H / k, 0, 0, W, H); pic.replaceChildren(c);
  };
  img.src = 'scan/room.png?' + Date.now();
}
for (const id in ALL) if (!(id in SCANS)) addTheme(id);

/* ---------- 물건을 누르면 이름 보기 ---------- */
const ray = new THREE.Raycaster(); function hideTag() { $('tag').style.opacity = 0; pickedUntil = 0; }
$('view').addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; move = null; });
$('view').addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return; if (ui.open) { ui.close(false); return; }      // 끌지 않고 방을 누르면 열린 서랍이 닫힌다
  if (rest.bare) tell('H 를 누르면 단추가 돌아와요');      // 화면만 보기에서는 움직여도 단추가 나오지 않으므로, 방을 누른 사람에게 돌아오는 법을 알려 준다
  if (live || place3d() !== home) return;
  ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
  const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; }, things = []; home.room.traverse((o) => { if (o.userData.part && shown(o)) things.push(o); });
  const part = ray.intersectObjects(things, false)[0]?.object.userData.part; if (!part) return hideTag();
  const tag = $('tag'), dot = document.createElement('i'), color = THEMES[home.theme].parts[part]; dot.style.background = color; tag.replaceChildren(...(color ? [dot] : []), PARTS[part]);
  tag.style.left = Math.max(8, Math.min(innerWidth - tag.offsetWidth - 8, e.clientX - tag.offsetWidth / 2)) + 'px'; tag.style.top = Math.max(8, e.clientY - 54) + 'px'; tag.style.opacity = 1; picked = part; pickedUntil = performance.now() + 1800;
});

/* ---------- 깔끔한 방: 찍은 방의 치수로 지은 벽과 바닥, 그리고 내가 자리를 알려 준 가구 ---------- */
const plan = connectPlan({ $, clean, scan, onOpen(on) { planning = on; if (on) ui.close(false); document.body.classList.toggle('planning', on); talk.w = 0; if (begun) showHint(); } });
/** 방의 점을 다 읽은 뒤: 벽과 가구를 맞추고, 지난번에 고른 보기로 돌아간다 */
async function tidyRoom() { if (!await clean.sync()) return; let was = false; try { was = localStorage.getItem('zegan-clean') === '1'; } catch { /* 기억하지 못해도 된다 */ } clean.set(was); press('clean', clean.on); $('clean').textContent = clean.on ? '찍은 점으로 보기' : '깔끔한 방으로 보기'; }
$('clean').onclick = () => { clean.set(!clean.on); press('clean', clean.on); $('clean').textContent = clean.on ? '찍은 점으로 보기' : '깔끔한 방으로 보기'; try { localStorage.setItem('zegan-clean', clean.on ? '1' : '0'); } catch { /* 기억하지 못해도 된다 */ } };
$('plan').onclick = () => { if (plan.open_) plan.close(); else if (scan.parts.length) plan.open(); };
for (const id of ['plan', 'plan_done']) $(id).addEventListener('click', () => $(plan.open_ ? 'plan_map' : 'open_room').focus({ preventScroll: true }));      // 자판으로 쓰는 사람이 자리를 잃지 않게, 누른 단추가 사라지면 다음 자리로 옮긴다

/* ---------- 웹캠 ---------- */
/* 안내 글은 캐릭터의 말풍선이다 (방송 칸에서는 그림 아래의 한 줄). 글이 바뀔 때만 크기를 다시 잰다 */
let faceText = '', faceAt = 0, failed = false, hold = 0, said = null, fresh = 0, kept = false; const crown = new THREE.Vector3();
function say(text) { if (text === said) return; said = text; fresh = performance.now() + 5000; $('hint').textContent = text; talk.w = 0; }
/** 단추가 숨어도 말풍선은 남겨야 할 때. grave: 카메라를 쓸 수 없다는 것 같은 오류 안내 (화면만 보기에서도 남긴다). loud: 거기에 더해 기다리라는 안내와 잠깐 붙들어 둔 글. 새로 바뀐 글도 5초는 보여 준다 */
const BAD = new Set(['denied', 'nocamera', 'busy', 'offline', 'unsupported']), WAIT = new Set(['asking', 'loading', 'calibrating']), RUN = new Set(['calibrating', 'tracking', 'lost']);
const grave = () => failed || BAD.has(status), loud = () => grave() || WAIT.has(status) || performance.now() < hold;
const showHint = () => { if (performance.now() < hold) return; say(stepText() || (solo && !whole.on && status === 'off' && !faceText ? '"나"를 누르면 3D 나를 만들거나 예시 인물을 볼 수 있어요' : (faceText && (!face.learning || status === 'tracking' || status === 'calibrating') ? faceText : HINTS[status]) || (live ? '그림을 끌어서 돌리면 방송에도 돌린 대로 나가요' : '웹캠을 켜면 제가 따라 할게요'))); };
/* 처음 온 날의 세 걸음 (ui.js 의 firstDay): 웹캠 켜기, 손 흔들기, 방 바꾸기. 말풍선이 걸음을 알려 주고, 눌러야 할 단추에는 테두리가 깜박인다 */
const memo = { read(name) { try { return localStorage.getItem(name); } catch { return null; } }, write(name, value) { try { localStorage.setItem(name, value); } catch { /* 적지 못해도 화면은 그대로 쓴다 */ } } };
const coach = firstDay({ today: new Date().toLocaleDateString('sv'), ...memo }); let nudged = '', waved = 0;
/** 눌러야 할 단추(id)를 가리킨다. 단추가 숨어 있었으면 다시 보여 준다 */
function nudge(id) { if (id === nudged) return; if (nudged) $(nudged).classList.remove('nudge'); nudged = id; if (id) { $(id).classList.add('nudge'); rest.stir(); } }
/** 지금 알려 줄 걸음의 글. 없으면 ''. 서랍이나 방송 칸이 열려 있을 때, 3D 나를 만드는 중이라 다른 글이 막 나왔을 때는 끼어들지 않는다. 캐릭터 파일이 없는 곳(solo)에서는 3D 나를 만들어야 따라 할 사람이 생긴다 */
function stepText() {
  const n = live || ui.open || planning || !arrived ? -1 : coach.step, talking = faceText && (failed || performance.now() - faceAt < 8000), made = !solo || whole.shown; let step = null;
  if (talking) step = null; else if (n === 0 && (status === 'off' || (!made && status === 'tracking'))) step = STEPS[0]; else if (n === 1 && status === 'tracking' && made) step = STEPS[1]; else if (n === 2 && (status === 'off' || status === 'tracking')) step = STEPS[2];
  nudge(step ? (solo && step.soloAt) || step.at : ''); return step ? (solo && step.solo) || step.text : '';
}
/** 걸음 하나를 마쳤다. 셋을 다 마치면 손을 떼면 단추가 숨는다는 것을 알려 준다 */
function stepDone(n) { const r = coach.pass(n); if (!r) return; waved = 0; if (r === 'done') { nudge(''); note(STEPS_DONE, 6000); } else showHint(); }
/** 화면에 보이는 것의 자리. 숨어 있으면 null */
const seen = (el) => { if (el.hidden) return null; const r = el.getBoundingClientRect(); return r.width && getComputedStyle(el).visibility !== 'hidden' ? r : null; };
/** 말풍선을 1번 캐릭터의 머리 위에 둔다. 화면 밖, 열린 서랍, 아래 단추 줄로는 나가지 않고, 꼬리는 머리 쪽을 가리킨다 */
/** 3D 나의 머리 꼭대기 높이(m). 사람마다 키가 달라서, 만들어진 몸에서 가장 높은 점을 찾고 머리카락만큼 더한다. 3D 나가 없으면 0 이고 캐릭터의 키를 쓴다 */
let headTop = 0; function sizeUp() { const v = whole.shown ? whole.body?.bindVertices : null; let top = 0; if (v) for (let i = 1; i < v.length; i += 3) if (v[i] > top) top = v[i]; headTop = top ? top + 0.04 : 0; }
let blocks = [], blocksAt = -1e9;
function aim(side) {
  if (!said) return; const el = $('hint'), W = innerWidth, H = innerHeight, now = performance.now();
  const keep = rest.bare ? grave() : loud() || now < fresh; if (keep !== kept) { kept = keep; el.classList.toggle('keep', keep); }      // 단추가 숨어도 오류 안내와 막 바뀐 글은 남긴다
  if (!talk.w || now - blocksAt > 250) { blocksAt = now; blocks = [$('menu'), $('webcam'), $('pair')].map(seen).filter(Boolean); }      // 메뉴 단추, 웹캠 그림, 그 아래의 두 사람 안내와는 겹치지 않는다. 자리를 그릴 때마다 재면 느려서 가끔만 다시 잰다
  if (!talk.w) { talk.w = el.offsetWidth; talk.h = el.offsetHeight; talk.x = NaN; if (!talk.w) return; }
  const free = { left: 8, right: W - 8, top: 14, bottom: H - 104 };
  if (side) { if (side.width > W * 0.8) free.bottom = Math.min(free.bottom, side.top - 14); else if (onLeft(side, W)) free.left = side.right + 8; else free.right = side.left - 8; }      // 핸드폰에서는 서랍이 아래에서 올라오고, 넓은 화면에서는 옆에 선다
  crown.set(0, headTop || 1.62 * tall(), 0).applyMatrix4(stand.matrixWorld).project(camera); talk.head = crown.z > 1 ? NaN : (1 - crown.y) / 2 * H;
  const at = bubble({ head: crown.z > 1 ? { x: W / 2, y: H * 0.3 } : { x: (crown.x + 1) / 2 * W, y: talk.head }, w: talk.w, h: talk.h, free, blocks });
  if (at.x !== talk.x || at.y !== talk.y) { talk.x = at.x; talk.y = at.y; el.style.transform = `translate(${at.x}px,${at.y}px) translate(-50%,-100%)`; } if (at.tail !== talk.tail) { talk.tail = at.tail; el.style.setProperty('--tail', at.tail + 'px'); }
}
let sampling = false; const onText = (text, bad = false) => { faceText = text; faceAt = performance.now(); failed = bad; showHint(); }, face = createMyFace({ video: $('webcam') }), whole = createWhole({ face, onText });
const follow = createFollower({ video: $('webcam'), onStatus(s) { status = s; showHint(); }, onFace(points, stamp, s) { if (whole.on) face.see(points, stamp, s.blendshapes); }, onBody(pose) { whole.see(pose); } }), { tracker } = follow; if (live) tracker.move(live.camera); tall = () => (whole.shown ? 1.09 : 1);      // 3D 나는 캐릭터보다 키가 크다
const nameCam = () => { const show = sampling && follow.on; $('cam_name').textContent = !follow.on ? '웹캠 켜기' : sampling ? '예시 끄기' : '웹캠 끄기'; document.body.classList.toggle('sample', show); $('cam_mark').textContent = show ? '예시' : ''; };      // 예시 인물을 볼 때는 카메라가 켜진 것이 아니므로 빨간 점을 보이지 않는다
function setCam(on) { follow.set(on); nameCam(); press('cam', on); $('webcam').hidden = $('center').hidden = $('arms').hidden = !on; talk.w = 0; showHint(); }
$('cam').onclick = () => { if (follow.on) { tracker.stop(); setCam(false); endSample(); return; } setCam(true); return tracker.start().catch((error) => { console.warn(error); setCam(false); }); };
$('center').onclick = () => follow.recenter();
$('arms').onclick = () => { const on = $('arms').getAttribute('aria-pressed') !== 'true'; press('arms', on); follow.setArms(on); };
// 크게 움직이기: 몸통과 표정을 잰 것보다 키운다 (옛 캐릭터 화면에서 왔다). 끈 것은 이 브라우저가 기억한다
const setBig = (on) => { follow.big = on; press('big', on); }; $('big').onclick = () => { setBig(!follow.big); memo.write('room-big', follow.big ? '1' : '0'); }; if (memo.read('room-big') === '0') setBig(false);
// 돌려 보기: 캐릭터는 거울처럼 늘 보는 사람을 향하므로, 옆모습과 뒷모습은 여기서 돌려서 본다 (옛 화면들의 앞모습, 옆모습, 끌어서 돌리기가 왔다). 방송에는 돌리지 않은 모습이 나간다
function setTurn(deg) { angle = deg; $('turn').value = String(deg); const name = turnName(deg); for (const k of ['front', 'side', 'back']) press('turn_' + k, k === name); }
for (const k of ['front', 'side', 'back']) $('turn_' + k).onclick = () => setTurn(turnBy(k, angle)); $('turn').oninput = () => setTurn(Number($('turn').value));
setInterval(() => { sizeUp(); if (coach.step === 0 && follow.on && RUN.has(status) && (!solo || whole.shown)) stepDone(0); showHint(); if (!tracker.info.arms && tracker.info.armsOff) { press('arms', false); follow.dropArms(); } }, 1000);      // 웹캠이 켜져 캐릭터가 따라 하기 시작하면 첫 걸음을 마친 것이다
// 두 사람 보기: 옆에 한 사람이 더 오면 미리보기에 1번, 2번을 달고, 방에 2번 캐릭터를 세운다. 방송 칸이 열려 있어도 그대로 이어진다
const pair = connectPair({ $, press, follow, usual: true, friend: () => (mate.person ? '옴' : person ? '오는 중' : '') }); follow.onPeople((people) => { if (['준비 중', '켜짐'].includes(tracker.info.people)) mate.call(); mate.see(people, $('webcam').videoWidth); });
// 둘이 잘 나온 뒤에는 번호표만 봐도 안다. "함께 나왔어요"는 4초만 보여 주고 거둔다. 기다려 달라거나 못 켰다는 글은 그대로 둔다
let together = 0; setInterval(() => { together = !$('pair').hidden && $('pair_note').textContent === TOGETHER ? together + 1 : 0; $('pair').classList.toggle('calm', together > 4); }, 1000);

// ── 내 3D 얼굴을 쓰는 두 가지: 캐릭터에 얼굴만 얹기, 온몸을 3D 나로 바꾸기. 한 번에 하나만 켠다 ──
/** 웹캠 자리에 예시 얼굴을 꽂는다. 얼굴만 나온 사진이라 몸은 따라 하지 않게 한다 */
const nameSample = () => { $('sample').textContent = sampling ? '내 모습으로 바꾸기' : '예시 인물 보기'; nameCam(); };
async function useSample() { if (follow.on) tracker.stop(); sampling = true; setCam(true); nameSample(); press('arms', false); follow.setArms(false); await tracker.start(await sampleStream()); }
/** 예시를 껐을 때: 예시 얼굴을 잊고, 꺼 두었던 몸 따라 하기를 되돌린다 */
function endSample() { if (!sampling) return; sampling = false; nameSample(); me.endSample(); press('arms', true); follow.setArms(true); }
/** 예시에서 내 모습으로: 예시 사진을 내리고 진짜 웹캠을 켠 뒤 3D 나를 내 얼굴로 새로 만든다. 웹캠을 못 켜면 예시만 끈다. read: 웹캠이 켜진 뒤 나를 읽는 방법 ("내 모습 읽기"로 들어오면 몸 비율까지 잰다) */
async function toMe(read = () => whole.start(true)) {
  sampling = false; nameSample(); tracker.stop(); whole.stop(); face.forget(); press('arms', true); follow.setArms(true); setCam(true);
  try { await tracker.start(); } catch (error) { console.warn(error); setCam(false); me.show(); onText('웹캠을 켤 수 없어서 내 모습으로 바꾸지 못했어요', true); return; }
  await read();
}
const me = connectMe({ $, press, whole, face, follow, sample: { start: useSample, get on() { return sampling; }, toMe }, fail(error) { problem = String(error?.message || error); onText('3D 모델을 받지 못했어요. 인터넷을 확인하고 다시 눌러 주세요', true); } });
// 얼굴 3D 파일 저장: 다른 3D 프로그램에서 열 수 있는 OBJ 파일 (옛 "내 3D 얼굴" 화면에서 왔다). 지금 표정 그대로 담고, 얼굴을 다 잰 뒤에만 된다
$('me_save').onclick = () => {
  if (!face.fit) return note('얼굴을 다 잰 뒤에 저장할 수 있어요', 4000);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([face.head.obj()], { type: 'text/plain' })); a.download = 'my-face.obj'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); note('my-face.obj 로 저장했어요. 블렌더 같은 3D 프로그램에서 열 수 있어요', 6000);
};
// 캐릭터 카드 둘 가운데 지금 쓰는 쪽에 테두리가 간다. "만화 캐릭터"를 누르면 3D 나를 끈다
$('toon').onclick = () => { if (whole.on) $('body3d').onclick(); }; new MutationObserver(() => press('toon', $('body3d').getAttribute('aria-pressed') !== 'true')).observe($('body3d'), { attributes: true, attributeFilter: ['aria-pressed'] });

const report = () => ['캐릭터 방 상태', `단계: ${status}, 테마: ${theme}, 가볍게: ${light ? '켬' : '끔'}, 그린 크기: ${renderer.domElement.width}x${renderer.domElement.height}`, `그림: 1초에 ${rate.toFixed(1)}번, 한 번 그리는 준비 ${cost.toFixed(1)}ms, 삼각형 ${renderer.info.render.triangles}`, ...follow.lines(), `보기: ${view}, 돌림 ${angle}도, 크게 움직이기 ${follow.big ? '켬' : '끔'}, 카메라 ${$('webcam').videoWidth || 0}x${$('webcam').videoHeight || 0}`, `3D 나: ${whole.on ? `온몸 (옷 ${whole.wish.outfit}, 인형 ${Math.round(whole.wish.doll * 100)}%, 겉모습 ${whole.look})` : '안 씀'}${face.learning ? ', 재는 중' : ''}, 얼굴형: ${face.fit ? `맞춤 (어긋남 ${face.fit.before.toFixed(1)}mm → ${face.fit.after.toFixed(1)}mm)` : '아직'}`, ...(tracker.info.people ? [`2번 캐릭터: ${mate.state}`] : []), ...(studio ? [...studio.lines(), `인식 따로 돌리기: ${tracker.info.apart || '아직'}`] : []), `브라우저: ${navigator.userAgent}`, `오류: ${tracker.info.error || problem || '없음'}`].join('\n');
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(report()); $('copy').textContent = '복사했어요'; } catch { prompt('아래 글을 복사해 주세요', report()); } setTimeout(() => { $('copy').textContent = '상태 복사'; }, 1500); };

/* ---------- 그리기: 그래픽 카드가 약한 노트북을 생각해 1초에 24번까지만 그린다 ---------- */
const toCam = new THREE.Vector3();
function draw(dt, t) {
  rest.check(); const side = live ? null : aside(); if (!live) frame(side);
  const { scene } = place3d(); if (!still) { if (seated()) seat.float(t); else if (!scanned()) { home.step(dt); home.float(t); } }
  if (move) { const k = still ? 1 : 1 - Math.exp(-dt * 5); camera.position.lerp(move.position, k); controls.target.lerp(move.target, k); const wide = move.fov || FOV, zoom = Math.abs(wide - camera.fov); if (zoom) { camera.fov = zoom < 0.05 ? wide : camera.fov + (wide - camera.fov) * k; camera.updateProjectionMatrix(); } if (camera.position.distanceTo(move.position) < 0.01 && camera.fov === wide) move = null; }
  controls.update(); if (scanned()) { scan.hideNear(camera); clean.hideNear(camera); } else if (!seated()) { home.hideNear(camera); home.light(performance.now() < pickedUntil ? picked : null); } if (performance.now() >= pickedUntil) $('tag').style.opacity = 0;
  if (person || solo) {
    toCam.copy(camera.position).sub(stand.position); stand.rotation.y = Math.atan2(toCam.x, toCam.z);      // 거울처럼 늘 보는 사람을 향한다
    const two = mate.shown; mate.step(dt, follow.friend, camera, toCam.length()); facing = easeTurn(facing, live ? 0 : angle * Math.PI / 180, dt, still); if (!mate.person) lead.rotation.y = facing; else { lead.rotation.y += facing; if (mate.shown) pal.rotation.y += facing; }      // 돌려 보기: 둘이 서 있을 때도 저마다 제자리에서 돈다
    if (two !== mate.shown && (live ? live.shot === 'face' : view === 'face' || (view === 'near' && !seated()))) move = place();      // 거리가 달라지는 구도에서만 옮긴다. 끌어서 돌려 둔 각도를 괜히 되돌리지 않는다
    const { value, gaze } = follow.act(dt); if (person) person.vrm.scene.visible = !whole.shown; if (whole.shown) whole.step(value, dt); else if (person) { pose(person.vrm, value, { gaze, camera, extras: person.extras }); person.vrm.update(dt); }
    // 처음 온 날의 두 번째 걸음: 손을 들어 흔들면(아래팔이 위를 향하면) 마친 것으로 친다. 팔을 읽지 못하는 곳에서도 넘어가도록 8초가 지나면 마친다
    if (!live && status === 'tracking' && coach.step === 1 && (!solo || whole.shown)) { waved += dt; if (waved > 8 || (waved > 1.5 && raised(value))) stepDone(1); }
  }
  const shoot = () => { if (seated()) seat.paint(renderer, camera, close(), !move); renderer.render(scene, camera); }; if (live) live.show(shoot, camera, controls.target, t); else { shoot(); aim(side); }
}
let ticking = false; function spin() { if (!ticking) { ticking = true; requestAnimationFrame(tick); } }
function tick(t) { if (live) { ticking = false; return; } requestAnimationFrame(tick); if (t - last >= 1000 / FPS - 3) beat(t); }      // 방송 칸이 열려 있으면 방송의 시계가 대신 부른다
function beat(t) {
  const dt = Math.max(0, Math.min(0.2, (t - last) / 1000)); last = t;
  const a = performance.now(); draw(dt, t / 1000); cost = cost * 0.9 + (performance.now() - a) * 0.1; count++; if (t - since > 1000) { rate = count * 1000 / (t - since); count = 0; since = t; }
}

/** 캐릭터 발밑 그늘과, 눌렀을 때 이름을 찾는 투명한 기둥 */
function dress(to) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(20,10,30,.55)'); r.addColorStop(1, 'rgba(20,10,30,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); shade.rotation.x = -Math.PI / 2; shade.position.y = 0.02; shade.renderOrder = 2;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 1.6, 12), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); post.position.y = 0.8; post.userData.part = 'chara'; to.add(shade, post);
}

let saved = null; try { saved = localStorage.getItem('room-theme'); if (localStorage.getItem('room-light')) setLight(true); } catch { /* 기본 테마로 시작한다 */ }
// 핸드폰은 처음부터 가볍게 그린다. 단추로 언제든 되돌릴 수 있다
if (!light && globalThis.matchMedia?.('(pointer: coarse) and (max-width: 640px)').matches) setLight(true);
home.float(0); setTheme(ALL[saved] && !(saved in SCANS) ? saved : 'cozy', true); begun = true; showHint(); if (live) live.run(beat); else spin();
// 옛 "내 3D 얼굴" 주소(/me, my-face.html)로 들어오면 주소 끝에 #me 가 붙어 온다. 그 화면이 옮겨 간 "나" 서랍을 열고, 옮겼다는 글을 보여 준다. 웹캠은 스스로 켜지 않는다
const openMe = () => { if (globalThis.location?.hash !== '#me' || live) return; $('me_moved').hidden = false; ui.show('me', $('open_me')); }; openMe(); addEventListener('hashchange', openMe);
// 내 컴퓨터에 다듬어 둔 방이 있을 때만 "내 방"을 보여 준다. 지난번에 골라 두었으면 바로 연다
export const scanReady = scan.find().then(async (ok) => { if (ok) { await spaces(); addTheme('myroom'); if (saved === 'myroom' && !live) setTheme('myroom'); } return ok; });
/** 찍은 공간이 둘이 넘으면 고르는 칸을 보여준다 */
async function spaces() { const l = await scan.spaces(); $('space').replaceChildren(...l.map((p) => new Option(p.name, p.id, p.current, p.current))); }
$('space').onchange = async () => {
  const s = $('space'); s.disabled = true; if (plan.open_) plan.close(); try { const r = s.value === 'now' ? { ok: true } : await fetch('scan/rooms/' + s.value, { method: 'POST' }); if (!r.ok) throw new Error(await r.text()); if (!await scan.renew()) throw new Error('방을 찾지 못함'); drawMine(); setTheme('myroom', true); }
  catch (error) { console.warn(error); problem = '공간을 바꾸지 못함: ' + String(error?.message || error); } await spaces(); s.disabled = false; s.focus();
};
/** 만화 캐릭터 파일이 없는 곳(인터넷에 올린 판): 캐릭터 없이 3D 나와 예시 인물만 선다. 캐릭터 파일은 공개할 수 없어서 올리지 않는다 */
function standAlone(why) { solo = true; problem = why; lead.add(whole.group); dress(lead); arrived = true; showWait(); $('body3d_name').textContent = '3D 나 만들기'; $('toon').hidden = true; $('me_try').append($('sample')); showHint(); }      // 캐릭터가 없으면 예시 인물이 처음 볼 것이라서, 설정에서 "나" 서랍으로 옮겨 둔다
export const ready = (async () => {
  const answer = await fetch('model/person.vrm').catch(() => null);
  if (!answer?.ok) { standAlone(''); return; }
  try { const bytes = await answer.arrayBuffer(); person = await loadPerson(bytes); lead.add(person.vrm.scene); whole.lend(person.vrm); lead.add(whole.group); dress(lead); dress(pal); mate.lend(bytes, person); arrived = true; showWait(); showHint(); }
  catch (error) { console.warn(error); standAlone('캐릭터 파일을 읽지 못함'); }
})();

/* ---------- 유튜브로 방송하기: 이 자리에서 칸을 열고 닫는다. 켜 둔 웹캠, 3D 나, 고른 방이 그대로 이어진다 ---------- */
function openLive() {
  if (live) return; ui.close(false); if (plan.open_) plan.close(); hideTag(); rest.show(); enter(); dressLive(); resize(); pair.again(); live.run(beat); showHint(); $('live_close').focus({ preventScroll: true });
  // 얼굴 읽기를 뒤에서 따로 돌려, 읽는 동안에도 방송 그림이 멈추지 않게 한다. 느려서 저절로 꺼졌던 몸 따라 하기도 다시 켜 본다
  tracker.move(live.camera).then(() => { if (follow.on && tracker.info.armsOff && tracker.info.apart === '켜짐') { press('arms', true); follow.setArms(true); } });
}
function closeLive() { live.leave(); live = null; ui.close(false); tracker.move({ frames: FRAMES }); resize(); pair.again(); nameNear(); renderer.shadowMap.needsUpdate = true; showHint(); spin(); $('golive').focus({ preventScroll: true }); }
// 방송 칸에서는 안내 글과 단추 줄이 그림 바로 아래에 붙는다. 그림의 높이는 방송 칸(live.fit)이 정하므로, 그 아래 끝을 CSS 에 알려 준다
new ResizeObserver(() => document.body.style.setProperty('--under', Math.round(renderer.domElement.getBoundingClientRect().bottom) + 'px')).observe(renderer.domElement);
// 보내는 프로그램과 다른 화면이 함께 있는 곳(내 컴퓨터, 비밀번호로 들어온 내 서버)에서만 방송 단추, 실험실, 병아리 카드를 보여 준다. 핸드폰으로 내 방 찍기, 나가기, 내 방 지우기는 내 서버에서만 보여 준다. 파일 하나로 올린 누구나 보는 판에는 모두 없다
fetch('/live/status').then((r) => (r.ok ? r.json() : null)).then((s) => { if (!s?.where) return; for (const id of ['golive', 'go_live']) { $(id).hidden = false; $(id).onclick = openLive; } for (const id of ['go_lab', 'link_soft', 'link_clay']) $(id).hidden = false; if (s.where === 'server') for (const id of ['link_phone', 'leave', 'danger']) $(id).hidden = false; }).catch(() => {});
/* ---------- 설정: 서버에 있는 내 방 모두 지우기. 되돌릴 수 없어서 두 번 눌러야 지운다 ---------- */
const WIPE = '서버에 있는 내 방 모두 지우기', sure = twice(8000); let asked = 0;
$('wipe').onclick = async () => {
  const told = $('wipe_say'); clearTimeout(asked); if (!sure()) { $('wipe').textContent = '한 번 더 누르면 모두 지워요'; told.textContent = '지난 방까지 모두 지워져요. 되돌릴 수 없어요.'; asked = setTimeout(() => { $('wipe').textContent = WIPE; told.textContent = ''; }, 8000); return; }
  $('wipe').textContent = WIPE; try { const r = await fetch('/scan/room', { method: 'DELETE' }); told.textContent = r.ok ? '지웠어요.' : await r.text(); if (r.ok) { if (scanned()) setTheme('cozy'); document.getElementById('theme-myroom')?.remove(); } } catch { told.textContent = '지우지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.'; }
};
globalThis.__room = { get live() { return live; }, ui, rest, coach, setCam, note, home, seat, scan, clean, plan, renderer, controls, report, camera, follow, pair, mate, face, whole, get person() { return person; }, get solo() { return solo; } };
