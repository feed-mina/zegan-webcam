import { WIZARD_PRESETS } from './wizard-controls.js';
import { connectStudioCameras } from '../studio/cameras-panel.js';
/* 화면: 3D 방에 사람 캐릭터를 세우고, 웹캠에서 읽은 표정, 고개, 팔, 손가락을 넘긴다. 테마를 고르면 방과 캐릭터가 받는 빛이 함께 바뀐다. 마법사 서재는 3D 방 전체와 방송용 정면 구도를 함께 가진 장면(seat.js)을, 내 방은 폰으로 찍은 점 묶음(scan.js)을 쓴다. 늘 보이는 단추는 "메뉴"와 아래의 웹캠, 나, 방, 방송뿐이고 나머지는 서랍(ui.js) 안에 있다. 따로 있던 애니메이션 캐릭터 화면과 내 3D 얼굴 화면은 "나" 서랍(read.js, whole/panel.js)으로 합쳤다. 5초 동안 손을 떼면 그 단추들도 숨고, 웹캠이 켜져 있다는 표시만 남는다. 방 안의 모니터, 창문, 캐릭터도 단추라서 누르면 방송, 방, 나가 열린다. "방송"을 누르면 그 자리에서 방송 칸(src/live)이 열려 같은 방을 유튜브로 보낸다. */
import * as THREE from 'three'; import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'; import { VRMUtils } from '@pixiv/three-vrm';
import { createGnm } from '../gnm.js'; import { createFollower, HINTS } from '../anime/follow.js'; import { loadPerson } from '../anime/stage.js'; import { pose } from '../anime/drive.js';
import { createMyFace } from '../me3d/face.js'; import { createWhole } from '../whole/whole.js'; import { connectMe } from '../whole/panel.js'; import { createRoom, SPOT } from './room.js'; import { createSeat, sight, TURN } from './seat.js'; import { STUDY } from './study.js'; import { overviewPlace, OVERVIEW_LIMITS } from './study-view.js'; import { createScan } from './scan.js'; import { createClean } from './clean.js'; import { connectPlan } from './plan.js'; import { sampleStream } from '../whole/sample.js'; import { PARTS, SCANS, SEATS, THEMES } from './themes.js'; import { createLive } from '../live/live.js'; import { FRAMES } from '../tracker.js'; import { connectPair, TOGETHER } from '../people/panel.js'; import { createMate } from './mate.js'; import { connectRead } from './read.js'; import { placeFor } from '../live/shots.js'; import { bubble, connectRest, connectUi, easeTurn, firstDay, onLeft, picture, raised, STEPS, STEPS_DONE, THINGS, turnBy, turnName, twice } from './ui.js';

const $ = (id) => document.getElementById(id), press = (id, on) => $(id).setAttribute('aria-pressed', String(on));
/** 말풍선의 크기와 자리. w 가 0 이면 다음에 그릴 때 크기를 다시 잰다. head 는 화면에서 머리 꼭대기의 높이. begun: 화면을 다 차렸는지. 서랍과 꾸미기 칸은 차리는 도중에도 "닫혔다"고 알려 오는데, 그때는 아직 안내 글을 만들 수 없다. 다 차린 뒤에는 열리고 닫힐 때마다 안내 글을 바로 고친다 (처음 온 날의 걸음이 열린 서랍 위에 남지 않게) */
let begun = false; const talk = { w: 0, h: 0, x: NaN, y: NaN, tail: NaN, head: NaN }, ui = connectUi({ $, onChange(open) { talk.w = 0; if (open) rest.show(); if (begun) { showHint(); lean(open); } } });
/** 5초 동안 손을 떼면 단추를 숨긴다 (ui.js 의 connectRest). 서랍, 꾸미기 화면, 방송 칸이 열려 있거나 방을 짓는 중이면 숨기지 않는다. H 를 누르면 움직여도 숨긴 채로 둔다 */
let lone = false; const rest = connectRest({ busy: () => !!live || !!ui.open || planning || !$('msg').hidden, onChange(hidden, bare) { document.body.classList.toggle('rest', hidden); if (bare === lone) return; lone = bare; if (bare) tell('단추를 숨겼어요. H 를 누르면 돌아와요'); else untell(); } });
/** 핸드폰처럼 좁은 화면인지. index.html 의 640px 와 같은 기준이다. 방을 크게 보여 주는 배율: 핸드폰은 방의 양옆이 조금 잘려도 캐릭터가 크게 보이는 쪽을 고른다 */
const slim = () => innerWidth <= 640, grow = () => (slim() ? 1.55 : 1.2);
/** 꾸미기 화면이 열려 있는지, 그리고 지금 그림을 옮겨 둔 만큼(px) */
let planning = false; const moved = { x: 0, y: 0 };
/** 열려 있는 서랍이나 꾸미기 칸의 자리. 없으면 null */
const aside = () => { const el = ui.open ? $('drawer_' + ui.open) : planning ? $('planPanel') : null; return el ? el.getBoundingClientRect() : null; };
const ALL = { ...THEMES, ...SEATS, ...SCANS }, FPS = 24, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let status = 'off', person = null, solo = false, problem = '', shot = 'room', before = null, move = null, picked = null, pickedUntil = 0, down = null, last = 0, cost = 0, count = 0, since = 0, rate = 0, theme = 'cozy', light = false, arrived = false, building = false, tall = () => 1;

/* ---------- 방과 카메라 ---------- */
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, alpha: true }), FOV = 34, camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60), home = createRoom(), seat = createSeat(), scan = createScan(), clean = createClean(scan), seated = () => theme in SEATS, scanned = () => theme in SCANS;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true;
/** 방송 칸(studio)은 처음 열 때 한 번 만든다. live 는 열려 있는 동안에만 있다. /live 주소로 들어오면 처음부터 열려 있다 */
let live = null, studio = null; const enter = () => { studio ||= createLive({ $, press, renderer, still }); studio.connect({ retake() { limit(); move = place(); }, person: () => !!person, close: closeLive, magicState: () => seat.wizardState() }); studio.enter(); live = studio; };
if (globalThis.location?.pathname === '/live') enter();
// 가구는 움직이지 않으므로 그림자는 필요할 때 한 번만 계산한다
renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
const controls = new OrbitControls(camera, renderer.domElement); Object.assign(controls, { enableDamping: true, enablePan: false });
// 방은 바깥에서 돌려 보고, 앉은 자리에서는 바로 앞의 점을 돌아 고개만 돌린다
const ORBIT = { enableZoom: true, rotateSpeed: 1, minDistance: 1.2, maxDistance: 18, minPolarAngle: 0.35, maxPolarAngle: 1.5, minAzimuthAngle: -Infinity, maxAzimuthAngle: Infinity };
/** 보는 거리(shot): room 방 전체(서재는 정면 스튜디오), overview 서재 둘러보기, near 가까이, face 얼굴. 방송 칸에서는 방송의 구도를 따른다 */
const overview = () => !live && seated() && shot === 'overview';
const close = () => live ? live.shot !== 'room' : !['room', 'overview'].includes(shot), eye = () => sight(close(), camera.aspect), HEAD = () => ({ enableZoom: false, rotateSpeed: -0.25, minDistance: 0, maxDistance: 1, minPolarAngle: Math.PI / 2 - eye().down - TURN.down, maxPolarAngle: Math.PI / 2 - eye().down + TURN.up, minAzimuthAngle: -TURN.right, maxAzimuthAngle: TURN.left });
const limit = () => Object.assign(controls, overview() ? { ...ORBIT, ...OVERVIEW_LIMITS } : seated() ? HEAD() : ORBIT, !live && !seated() && shot === 'face' && { minDistance: 0.5, maxPolarAngle: 2 }, live && live.reach(seated() ? TURN : null));      // 얼굴을 볼 때는 더 다가가고, 조금 아래에서 올려다볼 수도 있다
// stand 는 보는 사람 쪽으로 도는 자리, lead 는 거기 선 1번, pal 은 함께 온 2번이다
const stand = new THREE.Group(), lead = new THREE.Group(), pal = new THREE.Group(), mate = createMate({ lead, group: pal, quick: still }); stand.add(lead, pal); home.room.add(stand);
/** 1번이 올라선 돌림판. "돌려 보기"로 돌린 만큼(turned, 라디안) 옆이나 뒤를 보인다. 0 이면 늘 보는 사람을 향한다 */
const plate = new THREE.Group(); lead.add(plate); let turned = 0; const TURNS = ['front', 'side', 'back'], turnTo = (deg) => { turned = Math.abs(deg) < 8 ? 0 : deg * Math.PI / 180; $('turn').value = deg; for (const k of TURNS) press('turn_' + k, k === turnName(turned && deg)); };
$('turn').oninput = () => turnTo(Number($('turn').value)); for (const k of TURNS) $('turn_' + k).onclick = () => turnTo(turnBy(k, Number($('turn').value)));

/** 사람을 담을 수 있는 그림의 비율(너비/높이). 옆에 서랍이 열려 있으면 남은 너비로 잰다. 핸드폰에서는 서랍이 아래에서 올라오므로 그대로다 */
const span = () => { const side = aside(); return side && side.width < innerWidth * 0.8 ? (innerWidth - side.width - 24) / innerHeight : camera.aspect; };
/** 가까이 볼 때의 거리. 둘이면 옆으로 벌어져 서므로(가운데에서 0.5m 까지), 오른쪽 위의 웹캠 그림(200px)에 얼굴이 가리지 않게 물러난다. 핸드폰에서는 그 아래의 안내와 단추까지 피한다. 옆에 서랍이 열려 있으면 남은 너비에 온몸이 들어오게 한다 */
const reach = () => { const open = span(), one = 2.5 / Math.min(1, open * 1.2), metre = Math.max(90, innerWidth / 2 - 200) / 0.5; return !mate.shown ? one : camera.aspect < 0.8 ? one * 1.4 : Math.max(one * 1.24, innerHeight / metre / (2 * Math.tan(FOV * Math.PI / 360))); };
/** 방 전체, 가까이, 얼굴 보기의 카메라 자리. 얼굴 보기는 방송의 얼굴 구도를 화면 비율에 맞춰 쓴다 */
function place() {
  const near = shot !== 'room'; if (!live && shot === 'face') return placeFor(seated() ? 'seat' : scanned() ? 'scan' : 'home', 'face', { info: scan.info, tall: tall(), two: mate.shown, aspect: span() });
  if (live) return live.place(seated() ? 'seat' : scanned() ? 'scan' : 'home', { info: scan.info, tall: tall(), two: mate.shown });
  if (overview()) return overviewPlace(camera.aspect, STUDY);
  if (seated()) { const position = new THREE.Vector3(0, eye().y, eye().z); return { position, target: position.clone().add(new THREE.Vector3(0, -Math.sin(eye().down), -Math.cos(eye().down)).multiplyScalar(0.1)) }; }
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
  if (before) { const current = shot; shot = before.shot; before = { ...place(), shot }; shot = current; } const to = place(); camera.fov = to.fov || FOV; if (live) camera.clearViewOffset(); else frame(aside(), true);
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
const VIEWS = { far: 'room', near: 'near', zoom: 'face', overview: 'overview' }, nameNear = () => { for (const id in VIEWS) press(id, VIEWS[id] === shot); $('far').textContent = seated() ? '스튜디오' : '방 전체'; $('overview_row').hidden = !seated() || !!live; }, look = (to) => { if (to === 'overview' && (!seated() || live)) return; before = null; if (shot === to) return; const wasOverview = overview(); shot = to; nameNear(); limit(); if (wasOverview !== overview()) { const at = place(); camera.position.copy(at.position); controls.target.copy(at.target); camera.fov = at.fov || FOV; camera.updateProjectionMatrix(); move = null; renderer.shadowMap.needsUpdate = true; } else move = place(); };
for (const id in VIEWS) $(id).onclick = () => look(VIEWS[id]);
/** "나" 서랍을 열면 고른 모습이 잘 보이게 가까이 다가가고, 닫으면 보던 자리(before)로 돌아간다. 이미 가까이 보고 있거나, 방송 중이거나, 아직 아무도 없으면 그대로 둔다 */
function lean(open) {
  // 얼굴을 볼 때는 서랍을 여닫을 때마다 남은 너비에 맞춰 물러나거나 다가간다. 둘의 얼굴이 서랍 뒤로 잘리지 않게 한다. 거리가 그대로면 끌어서 돌려 둔 각도를 건드리지 않는다
  if (!live && shot === 'face') { const to = place(), far = (a, b) => a.distanceTo(b); if (Math.abs(far(to.position, to.target) / far(camera.position, controls.target) - 1) > 0.05) move = to; }
  if (open !== 'me') { if (before) { const back = before; look(back.shot); if (back.shot === 'overview') { camera.position.copy(back.position); controls.target.copy(back.target); } else move = back; } return; }
  if (live || before || !['room', 'overview'].includes(shot) || !(person || whole.on)) return; const from = { position: camera.position.clone(), target: controls.target.clone(), shot, fov: camera.fov }; look('near'); before = from;
}
function setLight(on) { light = on; press('light', on); sharpen(); try { localStorage.setItem('room-light', on ? '1' : ''); } catch { /* 저장하지 못해도 화면은 그대로 쓴다 */ } }
$('light').onclick = () => setLight(!light);

/* ---------- 테마 ---------- */
/** 지금 테마가 쓰는 장면: 코드로 만든 방, 앉아서 보는 자리, 폰으로 찍은 방 */
const magicUi = () => { const s=seat.wizardState(); $('wizard_light').value=s.preset; for(const k of ['candles','books','orb'])press('wizard_'+k,s[k]); };
for(const [id,label] of Object.entries(WIZARD_PRESETS))$('wizard_light').add(new Option(label,id));
$('wizard_light').onchange=()=>{seat.setLighting($('wizard_light').value);renderer.shadowMap.needsUpdate=true;magicUi(); live?.resetPreflight();};
for(const k of ['candles','books','orb'])$('wizard_'+k).onclick=()=>{seat.toggleMagic(k);magicUi();live?.resetPreflight();};
$('wizard_reset').onclick=()=>{seat.resetMagic();renderer.shadowMap.needsUpdate=true;magicUi();};
magicUi();
const place3d = () => (seated() ? seat : scanned() ? scan : home), dressLive = () => live?.dress(seated() ? 'seat' : scanned() ? 'scan' : 'home', place3d().scene, ALL[theme].page);
/** 캐릭터를 불러오거나 서재를 짓는 동안 화면 가운데에 한 줄로 알린다. 짓는 동안에는 캐릭터를 어둠 속에 세워 두지 않는다 */
function showWait() { const wait = building && seated(); stand.visible = !wait; $('hint').hidden = wait; if (!arrived) return; $('msg').hidden = !wait; $('msg').textContent = wait ? '서재를 짓는 중이에요…' : ''; }
function setTheme(id, now) {
  const was = place3d(); theme = id; const is = place3d(); $('wizard_controls').hidden = !seated(); if (shot === 'overview' && !seated()) { shot = 'room'; before = null; } else if (was !== is && seated() && !live && shot === 'room' && !before) shot = 'overview'; if (is === seat && !seat.study) building = true; showWait();
  if (is === home) home.setTheme(id, now || still || was !== home); else is.load(scanned() ? FOV : undefined).then(() => scanned() && tidyRoom()).catch((error) => { console.warn(error); problem = '배경을 띄우지 못함: ' + String(error?.message || error); }).finally(() => { if (is === seat) { building = false; showWait(); renderer.shadowMap.needsUpdate = true; } });
  if (now || was !== is) { stand.position.set(...(seated() ? [0, 0, 0] : scanned() ? [scan.info.spot.x, 0.01, scan.info.spot.z] : SPOT)); (is === home ? home.room : is.scene).add(stand); renderer.shadowMap.needsUpdate = true; resize(); nameNear(); showHint(); }
  dressLive(); whole.self = ALL[id].self ?? 1;
  for (const k in ALL[id].page) document.documentElement.style.setProperty('--' + k, ALL[id].page[k]);
  if (!now) tell(`${ALL[id].name} · ${ALL[id].mood}`); $('spaces').hidden = !scanned() || $('space').options.length < 2; $('roomtools').hidden = !scanned(); if (!scanned() && plan.open_) plan.close(); for (const b of $('themes').children) b.setAttribute('aria-pressed', String(b.id === 'theme-' + id));
  chill(); hideTag(); try { localStorage.setItem('room-theme', id); } catch { /* 저장하지 못해도 화면은 그대로 쓴다 */ }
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

/* ---------- 방 안의 물건도 단추다 (ui.js 의 THINGS): 모니터를 누르면 방송, 창문을 누르면 방, 캐릭터를 누르면 나가 열린다. 아래 단추나 메뉴의 줄로 여는 것과 같은 곳이다. 마우스를 올리면 밝아지고 이름이 나온다. 그 밖의 물건은 누르면 그 부분의 이름만 보여 준다 ---------- */
/** solids: 코드로 만든 방의 물건들. posts: 캐릭터마다 세워 둔 투명한 기둥 (dress 가 채운다) */
const ray = new THREE.Raycaster(), posts = [], solids = []; home.room.traverse((o) => { if (o.isMesh && (o.userData.part || o.userData.thing)) solids.push(o); });
const inSight = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
/** 지금 단추 노릇을 하는 물건인지. 모니터는 방송을 할 수 있는 곳에서만, 캐릭터는 누군가 서 있을 때만 단추다 */
const works = (name) => (name === 'monitor' ? !$('golive').hidden : name === 'chara' ? stand.visible && (whole.shown || !!person) : name in THINGS);
/** 물건을 단추로 쓸 수 있는 때인지. 화면만 보기(H), 열린 서랍, 꾸미기, 방송 칸, 불러오는 중에는 쓰지 않는다 */
const handy = () => !rest.bare && !ui.open && !planning && !live && $('msg').hidden;
/** 화면의 그 자리에서 맨 앞에 보이는 것: { thing: 단추 노릇을 하는 물건의 이름(아니면 ''), part: 방의 부분 이름, post: 캐릭터의 기둥 }. 아무것도 없으면 null. 찍은 방을 깔끔하게 볼 때는 가구 모형이 캐릭터를 가릴 수 있다 */
function spot(x, y) {
  ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera); const is = place3d(), blocks = []; if (is === scan && clean.on) clean.group.traverse((o) => { if (o.isMesh) blocks.push(o); });
  const o = ray.intersectObjects([...(is === home ? solids : blocks), ...posts].filter(inSight), false)[0]?.object; if (!o) return null;
  const part = o.userData.part || '', thing = o.userData.thing || (part === 'chara' ? 'chara' : '');
  return { thing: thing && handy() && works(thing) ? thing : '', part: is === home && (part !== 'chara' || works('chara')) ? part : '', post: part === 'chara' ? o : null };
}
/** hot: 지금 밝혀 둔 물건 { thing, post }. over: 그림 위에 있는 마우스의 자리. swept: 누른 채로 끌었는지. many: 손가락 둘로 집었는지. linger: 손가락을 뗀 뒤에도 밝혀 둘 때까지 */
let hot = null, over = null, swept = false, many = false, tagged = '', linger = 0; const fingers = new Set(), nook = new THREE.Vector3();
/** 이름표를 그 자리 위에 띄운다 (단추가 아닌 물건의 이름). what: 글, 또는 색 점과 글 */
function showTag(x, y, ...what) { const tag = $('tag'), text = what.map((w) => w.textContent ?? w).join(); if (text !== tagged) { tagged = text; tag.replaceChildren(...what); } tag.style.left = Math.max(8, Math.min(innerWidth - tag.offsetWidth - 8, x - tag.offsetWidth / 2)) + 'px'; tag.style.top = Math.max(8, y - 54) + 'px'; tag.style.opacity = 1; }
function hideTag() { $('tag').style.opacity = 0; pickedUntil = 0; }
/** 물건들이 화면에서 차지하는 네모. 카메라 뒤로 넘어간 귀퉁이는 뺀다. 하나도 남지 않으면 null */
function frameOf(meshes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const m of meshes) {
    const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox(); const { min, max } = g.boundingBox;
    for (let i = 0; i < 8; i++) { nook.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(m.matrixWorld).project(camera); if (nook.z > 1) continue; const x = (nook.x + 1) / 2 * innerWidth, y = (1 - nook.y) / 2 * innerHeight; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  return x1 >= x0 ? { x0, y0, x1, y1 } : null;
}
/** 밝혀 둔 물건의 이름표를 물건 곁에 놓는다: 모니터와 창문은 바로 위(위가 모자라면 아래), 캐릭터는 발밑. 마우스를 따라다니면 얼굴이나 물건을 가리기 때문이다. 카메라가 움직여도 따라가도록 그릴 때마다 부른다. 캐릭터 등 뒤의 빛도 여기서 카메라 쪽으로 돌려, 어느 쪽에서 봐도 캐릭터 뒤에 있게 한다 */
function pin() {
  if (!hot) return; const tag = $('tag'), post = hot.post, [ring, halo] = post?.userData.glow || [];
  if (halo) { halo.parent.worldToLocal(nook.copy(camera.position)); const far = Math.hypot(nook.x, nook.z) || 1; halo.position.set(-nook.x / far * 0.25, 0.95, -nook.z / far * 0.25); halo.rotation.y = Math.atan2(nook.x, nook.z); }
  const f = frameOf(post ? [post, ring] : home.things[hot.thing]); if (!f) return; const w = tag.offsetWidth, h = tag.offsetHeight, dock = $('dock').getBoundingClientRect(), floor = (dock.height ? dock.top : innerHeight) - 8;
  let top = post ? f.y1 + 6 : f.y0 - h - 8; if (!post && top < 8) top = f.y1 + 8;
  const left = Math.round(Math.max(8, Math.min(innerWidth - w - 8, (f.x0 + f.x1) / 2 - w / 2))) + 'px'; top = Math.round(Math.max(8, Math.min(floor - h, top))) + 'px';
  if (tag.style.left !== left) tag.style.left = left; if (tag.style.top !== top) tag.style.top = top;
}
/** 물건을 밝히고 이름과 여는 곳을 띄운다. to: spot 의 답. 단추가 아니면 밝힌 것을 끈다. 캐릭터는 발밑의 고리와 등 뒤의 빛으로, 모니터와 창문은 방(room.js)이 밝힌다 */
function warm(to) {
  const next = to?.thing ? to : null;
  if (next?.thing !== hot?.thing || next?.post !== hot?.post) {
    for (const o of hot?.post?.userData.glow || []) o.visible = false; const was = hot; hot = next; home.glow(hot && !hot.post ? hot.thing : null); document.body.classList.toggle('hot', !!hot);
    for (const o of hot?.post?.userData.glow || []) { o.material.color.set(ALL[theme].page.accent); o.visible = true; }
    if (hot) { tagged = `${THINGS[hot.thing].name} · ${THINGS[hot.thing].goes}`; $('tag').replaceChildren(tagged); $('tag').style.opacity = 1; pickedUntil = 0; } else if (was) hideTag();
  }
  pin();
}
const chill = () => { linger = 0; warm(null); };
/** 마우스가 가리키는 물건을 찾아 밝힌다. 마우스가 움직였을 때 찾고, 방이나 카메라가 움직일 수 있으니 가만히 있어도 0.25초에 한 번 다시 찾는다. 단추가 숨어 있을 때와 방을 끌어 돌리는 중에는 밝히지 않는다. 누르고 있는 동안과, 숨은 단추를 깨운 누르기 뒤의 잠깐(linger)은 누른 것을 그대로 밝혀 둔다 */
function hover(now) {
  if ((down && !swept && !many) || (hot && now < linger && handy())) return pin(); if (!over || down || rest.hidden || !handy()) return chill();
  if (!over.fresh && now - over.at < 250) return pin(); over.fresh = false; over.at = now; warm(spot(over.x, over.y));
}
/** 물건을 누르면 아래 단추나 메뉴의 줄을 누른 것과 같은 곳이 열린다: 서랍은 같은 이름으로(ui.show), 방송 칸은 같은 함수(openLive)로 */
function go(name) { const to = THINGS[name]; chill(); hideTag(); if (to.drawer) ui.show(to.drawer, $(to.dock)); else openLive(); }
$('view').addEventListener('pointerdown', (e) => {
  if (e.isPrimary) { fingers.clear(); many = false; } fingers.add(e.pointerId); if (fingers.size > 1) many = true; down = [e.clientX, e.clientY]; swept = false; move = null;
  if (!many && e.button === 0) warm(spot(e.clientX, e.clientY)); else chill();      // 손가락으로 누를 때도 뗄 때까지 밝혀서 무엇을 눌렀는지 보여 준다. 두 손가락으로 집는 것은 크게 보려는 것이다
});
$('view').addEventListener('pointermove', (e) => {
  if (down && !swept && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) { swept = true; chill(); }      // 끌기 시작했다: 방을 돌리는 것이므로 밝힌 것을 끈다
  if (e.pointerType !== 'touch') { over ||= { at: 0 }; over.x = e.clientX; over.y = e.clientY; over.fresh = true; }
});
$('view').addEventListener('pointerleave', () => { over = null; }); $('view').addEventListener('pointercancel', (e) => { fingers.delete(e.pointerId); down = null; chill(); });
$('view').addEventListener('pointerup', (e) => {
  fingers.delete(e.pointerId); const from = down, dragged = swept || many; down = null; swept = false;
  if (!from || dragged || Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 6) return; if (ui.open) { ui.close(false); return; }      // 끌지 않고 방을 누르면 열린 서랍이 닫힌다
  if (rest.bare) tell('H 를 누르면 단추가 돌아와요');      // 화면만 보기에서는 움직여도 단추가 나오지 않으므로, 방을 누른 사람에게 돌아오는 법을 알려 준다
  if (live) return; const to = spot(e.clientX, e.clientY);
  if (to?.thing && e.button === 0) { if (!rest.guarded) return go(to.thing); warm(to); linger = performance.now() + 1800; return; }      // 숨어 있던 단추를 깨운 누르기에는 열지 않고, 무엇을 여는 단추인지만 잠깐 보여 준다. 한 번 더 누르면 열린다
  chill(); if (!to?.part) return hideTag();
  const dot = document.createElement('i'), color = THEMES[home.theme].parts[to.part]; dot.style.background = color; showTag(e.clientX, e.clientY, ...(color ? [dot] : []), PARTS[to.part]); picked = to.part; pickedUntil = performance.now() + 1800;
});

/* ---------- 꾸미기 화면 (내 방을 골랐을 때만): 방 서랍의 "꾸미기 시작"으로 들어가고 "다 했어요"나 Esc 로 나온다. 그동안 다른 단추는 모두 숨고 내 방에서만 쓰는 세 가지만 남는다: 공간 고르기, 깔끔한 방(찍은 방의 치수로 지은 벽과 바닥), 가구 놓기(plan.js) ---------- */
/** 나올 때 캐릭터가 알려 주는 말: 가구를 어디에 저장했는지 */
const KEPT = { server: '서버에 저장했어요', browser: '이 브라우저에만 저장했어요', none: '저장하지 못했어요. 이 브라우저가 저장을 막고 있어요', late: '서버가 늦게 답해요. 저장은 이어서 하고 있어요' };
const plan = connectPlan({ $, clean, scan, onOpen(on) { planning = on; if (on) ui.close(false); chill(); document.body.classList.toggle('planning', on); talk.w = 0; if (begun) showHint(); },
  onDone({ where, count, touched }) { if (count || touched) note(`${count ? `가구 ${count}개를` : '가구를 모두 뺀 방을'} ${KEPT[where] || KEPT.none}`, where === 'none' || where === 'late' ? 8000 : 5000); $('open_room').focus({ preventScroll: true }); } });      // 자판으로 쓰는 사람이 자리를 잃지 않게, 나오면 방 단추로 돌아간다
/** 방의 점을 다 읽은 뒤: 벽과 가구를 맞추고, 지난번에 고른 보기로 돌아간다. 꾸미는 중에 공간을 바꿨으면 위에서 본 그림도 새 방으로 바꾼다 */
async function tidyRoom() { if (!await clean.sync()) return; let was = false; try { was = localStorage.getItem('zegan-clean') === '1'; } catch { /* 기억하지 못해도 된다 */ } clean.set(was); press('clean', clean.on); $('clean').textContent = clean.on ? '찍은 점으로 보기' : '깔끔한 방으로 보기'; if (plan.open_) plan.renew(); }
$('clean').onclick = () => { clean.set(!clean.on); press('clean', clean.on); $('clean').textContent = clean.on ? '찍은 점으로 보기' : '깔끔한 방으로 보기'; try { localStorage.setItem('zegan-clean', clean.on ? '1' : '0'); } catch { /* 기억하지 못해도 된다 */ } };
$('plan').onclick = () => { if (scan.parts.length) plan.open(); else note('내 방을 불러오는 중이에요. 잠시 뒤에 다시 눌러 주세요', 4000); };

/* ---------- 웹캠 ---------- */
/* 안내 글은 캐릭터의 말풍선이다 (방송 칸에서는 그림 아래의 한 줄). 글이 바뀔 때만 크기를 다시 잰다 */
let faceText = '', faceAt = 0, failed = false, hold = 0, said = null, fresh = 0, kept = false; const crown = new THREE.Vector3();
function say(text) { if (text === said) return; said = text; fresh = performance.now() + 5000; $('hint').textContent = text; talk.w = 0; }
/** 단추가 숨어도 말풍선은 남겨야 할 때. grave: 카메라를 쓸 수 없다는 것 같은 오류 안내 (화면만 보기에서도 남긴다). loud: 거기에 더해 기다리라는 안내와 잠깐 붙들어 둔 글. 새로 바뀐 글도 5초는 보여 준다 */
const BAD = new Set(['denied', 'nocamera', 'busy', 'offline', 'unsupported']), WAIT = new Set(['asking', 'loading', 'calibrating']), RUN = new Set(['calibrating', 'tracking', 'lost']);
const grave = () => failed || BAD.has(status), loud = () => grave() || WAIT.has(status) || performance.now() < hold;
const showHint = () => { if (performance.now() < hold) return; say(stepText() || (solo && !whole.on && status === 'off' && !faceText ? '"나"를 누르면 3D 나를 만들거나 예시 인물을 볼 수 있어요' : (faceText && (!reader.busy || status === 'tracking' || status === 'calibrating') ? faceText : HINTS[status]) || (live ? '그림을 끌어서 돌리면 방송에도 돌린 대로 나가요' : '웹캠을 켜면 제가 따라 할게요'))); };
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
  const keep = rest.bare || planning ? grave() : loud() || now < fresh; if (keep !== kept) { kept = keep; el.classList.toggle('keep', keep); }      // 단추가 숨어도 오류 안내와 막 바뀐 글은 남긴다. 화면만 보기와 꾸미기 화면에서는 오류 안내만 남긴다
  if (!talk.w || now - blocksAt > 250) { blocksAt = now; blocks = [$('menu'), $('webcam'), $('pair')].map(seen).filter(Boolean); }      // 메뉴 단추, 웹캠 그림, 그 아래의 두 사람 안내와는 겹치지 않는다. 자리를 그릴 때마다 재면 느려서 가끔만 다시 잰다
  if (!talk.w) { talk.w = el.offsetWidth; talk.h = el.offsetHeight; talk.x = NaN; if (!talk.w) return; }
  const free = { left: 8, right: W - 8, top: 14, bottom: H - 104 };
  if (side) { if (side.width > W * 0.8) free.bottom = Math.min(free.bottom, side.top - 14); else if (onLeft(side, W)) free.left = side.right + 8; else free.right = side.left - 8; }      // 핸드폰에서는 서랍이 아래에서 올라오고, 넓은 화면에서는 옆에 선다
  crown.set(0, headTop || 1.62 * tall(), 0).applyMatrix4(stand.matrixWorld).project(camera); talk.head = crown.z > 1 ? NaN : (1 - crown.y) / 2 * H;
  const head = crown.z > 1 ? { x: W / 2, y: H * 0.3 } : { x: (crown.x + 1) / 2 * W, y: talk.head }, chin = crown.z > 1 ? NaN : (1 - crown.set(0, headTop ? headTop - 0.27 : 1.32, 0).applyMatrix4(stand.matrixWorld).project(camera).y) / 2 * H;
  const at = bubble({ head, chin, under: talk.under, w: talk.w, h: talk.h, free, blocks }); if (!!at.under !== !!talk.under) { talk.under = !!at.under; el.classList.toggle('under', talk.under); }
  if (at.x !== talk.x || at.y !== talk.y) { talk.x = at.x; talk.y = at.y; el.style.transform = `translate(${at.x}px,${at.y}px) translate(-50%,-100%)`; } if (at.tail !== talk.tail) { talk.tail = at.tail; el.style.setProperty('--tail', at.tail + 'px'); }
}
/** 3D 나와 내 모습 읽기가 하는 말. ms 를 주면 그만큼 뒤에 저절로 거둔다 */
let sampling = false, fading = 0; const onText = (text, bad = false, ms = 0) => { faceText = text; faceAt = performance.now(); failed = bad; clearTimeout(fading); if (ms) fading = setTimeout(() => onText(''), ms); showHint(); }, face = createMyFace({ video: $('webcam') }), whole = createWhole({ face, onText, onMade() { sizeUp(); solid.show(); if (ui.open === 'me') lean('me'); } });
/** 집에서 GNM 서버(gnm/server.py)로 열었을 때만 있다. 그때는 얼굴을 GNM 이 읽고, 몸과 손가락은 그대로 읽는다 */
const gnmMode = document.documentElement.dataset.gnm || '', gnm = gnmMode ? createGnm({ url: `ws://${location.host}/ws` }) : null;
const follow = createFollower({ video: $('webcam'), gnm, gnmMode, camera: { onPoseFrame: (p, stamp) => studioCameras.pushPrimary(p, stamp) }, wantsFace: () => reader.busy || whole.on, onStatus(s) { status = s; showHint(); }, onFace(points, stamp, s) { reader.see(s, stamp); if (whole.on || face.learning) face.see(points, stamp, s.blendshapes); }, onBody(pose) { whole.see(pose); } }), { tracker } = follow; if (live) tracker.move(live.camera); tall = () => (whole.shown ? (headTop || 1.74) / 1.596 : 1);      // 3D 나는 캐릭터보다 키가 크고, 고른 키에 따라 다르다. 보통 키(머리카락까지 1.74m)면 1.09 배다
const studioCameras = connectStudioCameras({ primary: $('webcam'), isSample: () => sampling });
const nameCam = () => { const show = sampling && follow.on; $('cam_name').textContent = !follow.on ? '웹캠 켜기' : sampling ? '예시 끄기' : '웹캠 끄기'; document.body.classList.toggle('sample', show); $('cam_mark').textContent = show ? '예시' : ''; };      // 예시 인물을 볼 때는 카메라가 켜진 것이 아니므로 빨간 점을 보이지 않는다
function setCam(on) { follow.set(on); nameCam(); if (!on || sampling) studioCameras.stop(); else studioCameras.refresh(); press('cam', on); $('webcam').hidden = $('center').hidden = $('arms').hidden = !on; if (!on) reader.stop(); talk.w = 0; showHint(); }
$('cam').onclick = () => { if (follow.on) { tracker.stop(); setCam(false); endSample(); return; } setCam(true); return tracker.start().catch((error) => { console.warn(error); setCam(false); }); };
$('center').onclick = () => { follow.recenter(); turnTo(0); };      // 돌려 세운 캐릭터도 다시 앞을 본다
$('arms').onclick = () => { const on = $('arms').getAttribute('aria-pressed') !== 'true'; press('arms', on); follow.setArms(on); };
// 크게 움직이기: 표정과 몸짓을 조금 키워서 따라 한다. 처음부터 켜져 있고, 끄면 움직인 만큼만 따라 한다. 끈 것은 이 브라우저가 기억한다
const setBig = (on) => { follow.big = on; press('big', on); }; $('big').onclick = () => { setBig(!follow.big); memo.write('room-big', follow.big ? '1' : '0'); }; if (memo.read('room-big') === '0') setBig(false);
if (gnm) { $('gnm').hidden = false; tracker.setGnm(true); } $('gnm').onclick = () => { const on = $('gnm').getAttribute('aria-pressed') !== 'true'; press('gnm', on); follow.setGnm(on); };
setInterval(() => { sizeUp(); if (coach.step === 0 && follow.on && RUN.has(status) && (!solo || whole.shown)) stepDone(0); showHint(); if (!tracker.info.arms && tracker.info.armsOff) { press('arms', false); follow.dropArms(); } if (ui.open === 'set') $('pace').textContent = `지금 1초에 ${rate.toFixed(0)}번 그려요${follow.on && tracker.info.fps ? `. 얼굴은 ${tracker.info.fps.toFixed(0)}번 읽어요` : ''}`; }, 1000);      // 웹캠이 켜져 캐릭터가 따라 하기 시작하면 첫 걸음을 마친 것이다
// 두 사람 보기: 옆에 한 사람이 더 오면 미리보기에 1번, 2번을 달고, 방에 2번 캐릭터를 세운다. 방송 칸이 열려 있어도 그대로 이어진다
const pair = connectPair({ $, press, follow, usual: true, friend: () => (mate.person ? '옴' : person ? '오는 중' : '') }); follow.onPeople((people) => { if (['준비 중', '켜짐'].includes(tracker.info.people)) mate.call(); mate.see(people, $('webcam').videoWidth); });
// 둘이 잘 나온 뒤에는 번호표만 봐도 안다. "함께 나왔어요"는 4초만 보여 주고 거둔다. 기다려 달라거나 못 켰다는 글은 그대로 둔다
let together = 0; setInterval(() => { together = !$('pair').hidden && $('pair_note').textContent === TOGETHER ? together + 1 : 0; $('pair').classList.toggle('calm', together > 4); }, 1000);

/* ---------- "나" 서랍: 만화 캐릭터, 나 닮은 캐릭터, 3D 나, 예시 인물, 내 모습 읽기 ---------- */
/** 웹캠 자리에 예시 얼굴을 꽂는다. 얼굴만 나온 사진이라 몸은 따라 하지 않게 한다 */
const nameSample = () => { $('sample').textContent = sampling ? '예시 끄기' : '예시 인물 보기'; nameCam(); };
async function useSample() { reader.stop(); if (follow.on) tracker.stop(); sampling = true; setCam(true); nameSample(); press('arms', false); follow.setArms(false); await tracker.start(await sampleStream()); }
/** 예시를 껐을 때: 예시 얼굴을 잊고, 꺼 두었던 몸 따라 하기를 되돌린다 */
function endSample() { if (!sampling) return; sampling = false; nameSample(); solid.endSample(); press('arms', true); follow.setArms(true); }
const stopSample = () => { tracker.stop(); setCam(false); endSample(); };
/** 예시에서 내 모습으로: 예시 사진을 내리고 진짜 웹캠을 켠다. 못 켜면 예시만 끄고 false 를 돌려준다 */
async function leaveSample() {
  tracker.stop(); endSample(); setCam(true);
  try { await tracker.start(); return true; } catch (error) { console.warn(error); setCam(false); onText('웹캠을 켤 수 없어서 내 모습을 읽지 못했어요', true, 10_000); return false; }
}
/** 만화 캐릭터 둘: 기본(basic)과, 나를 닮게 만든 것. person 은 지금 1번이 입은 쪽이다. 기본은 2번이 모양과 그림을 함께 쓰므로 벗어도 버리지 않는다 */
let basic = null, wearing = 0; const KEPT_OWN = 'room-own';
function put(next) {
  const old = person; if (next === old) return; if (old) { plate.remove(old.vrm.scene); if (old !== basic) VRMUtils.deepDispose(old.vrm.scene); }
  person = next; plate.add(next.vrm.scene); next.vrm.springBoneManager?.reset(); whole.lend(next.vrm);
}
const toon = {
  get ready() { return !!basic; }, get own() { return !!person && person !== basic; },
  /** 갈아입는다. 고른 것은 이 브라우저에 남아서, 다음에 열어도 같은 캐릭터로 시작한다. 파일을 읽는 사이에 다른 것을 고르면 뒤늦게 갈아입지 않는다 */
  async wear(own) {
    const mine = ++wearing; if (!own) { if (basic) put(basic); memo.write(KEPT_OWN, ''); return true; }
    const answer = await fetch('model/me.vrm').catch(() => null); if (!answer?.ok) return false;
    try { const next = await loadPerson(await answer.arrayBuffer()); if (mine !== wearing) { VRMUtils.deepDispose(next.vrm.scene); return true; } put(next); } catch (error) { console.warn(error); return false; } memo.write(KEPT_OWN, '1'); return true;
  },
};
const sample = { start: useSample, stop: stopSample, leave: leaveSample, get on() { return sampling; } }, wrong = (why) => { problem = why; };
const solid = connectMe({ $, press, whole, face, follow, sample, onShow: () => reader.show(), saved: (text) => note(text, 6000), fail(error) { wrong(String(error?.message || error)); onText('3D 모델을 받지 못했어요. 인터넷을 확인하고 다시 눌러 주세요', true); } });
const reader = connectRead({ $, press, video: $('webcam'), loadSegmenter: tracker.loadSegmenter, face, whole, follow, toon, solid, sample, say: onText, wrong }); reader.show();

const report = () => ['캐릭터 방 상태', `단계: ${status}, 테마: ${theme}, 가볍게: ${light ? '켬' : '끔'}, 그린 크기: ${renderer.domElement.width}x${renderer.domElement.height}`, `그림: 1초에 ${rate.toFixed(1)}번, 한 번 그리는 준비 ${cost.toFixed(1)}ms, 삼각형 ${renderer.info.render.triangles}`, ...follow.lines(), ...(tracker.info.people ? [`2번 캐릭터: ${mate.state}`] : []), `보기: ${shot}, 돌림 ${Math.round(turned * 180 / Math.PI)}도, 크게 움직이기 ${follow.big ? '켬' : '끔'}, 카메라 ${$('webcam').videoWidth || 0}x${$('webcam').videoHeight || 0}, 얼굴 읽는 곳: ${tracker.info.delegate || '아직'}`,
  `1번: ${whole.on ? `3D 나 (옷 ${whole.wish.outfit}, 겉모습 ${whole.look}, 인형 ${Math.round(whole.wish.doll * 100)}%)` : toon.own ? '나 닮은 캐릭터' : person ? '만화 캐릭터' : '없음'}, 내 모습 ${reader.making ? '만드는 중' : reader.busy ? '읽는 중' : reader.me.look ? '읽음' : '안 읽음'} (도구 ${reader.me.info.state}), 얼굴형 ${face.fit ? `맞춤 (어긋남 ${face.fit.before.toFixed(1)}mm → ${face.fit.after.toFixed(1)}mm)` : face.taken ? '쟀음' : '아직'}`, ...(studio ? [...studio.lines(), `인식 따로 돌리기: ${tracker.info.apart || '아직'}`] : []), `브라우저: ${navigator.userAgent}`, `오류: ${tracker.info.error || problem || '없음'}`].join('\n');
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(report()); $('copy').textContent = '복사했어요'; } catch { prompt('아래 글을 복사해 주세요', report()); } setTimeout(() => { $('copy').textContent = '상태 복사'; }, 1500); };

/* ---------- 그리기: 그래픽 카드가 약한 노트북을 생각해 1초에 24번까지만 그린다 ---------- */
const toCam = new THREE.Vector3(); let framed = 1;
function draw(dt, t) {
  rest.check(); const side = live ? null : aside(); if (!live) frame(side);
  const { scene } = place3d(); if (!still) { if (seated()) seat.float(t); else if (!scanned()) { home.step(dt); home.float(t); } }
  if (move) { const k = still ? 1 : 1 - Math.exp(-dt * 5); camera.position.lerp(move.position, k); controls.target.lerp(move.target, k); const wide = move.fov || FOV, zoom = Math.abs(wide - camera.fov); if (zoom) { camera.fov = zoom < 0.05 ? wide : camera.fov + (wide - camera.fov) * k; camera.updateProjectionMatrix(); } if (camera.position.distanceTo(move.position) < 0.01 && camera.fov === wide) move = null; }
  controls.update(); if (scanned()) { scan.hideNear(camera); clean.hideNear(camera); } else if (!seated()) { home.hideNear(camera); home.light(performance.now() < pickedUntil ? picked : null); } hover(performance.now()); if (!hot && performance.now() >= pickedUntil) $('tag').style.opacity = 0;
  // 카드나 키를 바꿔서 1번의 키가 달라지면, 가까이 보던 카메라를 새 얼굴 높이로 옮긴다
  const high = tall(); if (Math.abs(high - framed) > 0.015) { framed = high; if ((live ? live.shot : shot) === 'face' || (close() && !seated())) move = place(); }
  if (person || solo) {
    toCam.copy(camera.position).sub(stand.position); stand.rotation.y = Math.atan2(toCam.x, toCam.z); plate.rotation.y = easeTurn(plate.rotation.y, turned, dt, still);      // 거울처럼 늘 보는 사람을 향한다. 돌려 세운 만큼만 돌아선다
    const two = mate.shown; mate.step(dt, follow.friend, camera, toCam.length()); if (two !== mate.shown && (live ? live.shot === 'face' : shot === 'face' || (shot === 'near' && !seated()))) move = place();      // 거리가 달라지는 구도에서만 옮긴다. 끌어서 돌려 둔 각도를 괜히 되돌리지 않는다
    const { value, gaze } = follow.act(dt); if (person) person.vrm.scene.visible = !whole.shown; if (whole.shown) whole.step(value, dt); else if (person) { pose(person.vrm, value, { gaze, camera, extras: person.extras }); person.vrm.update(dt); }
    // 처음 온 날의 두 번째 걸음: 손을 들어 흔들면(아래팔이 위를 향하면) 마친 것으로 친다. 팔을 읽지 못하는 곳에서도 넘어가도록 8초가 지나면 마친다
    if (!live && status === 'tracking' && coach.step === 1 && (!solo || whole.shown)) { waved += dt; if (waved > 8 || (waved > 1.5 && raised(value))) stepDone(1); }
  }
  const shoot = () => { if (seated()) seat.paint(renderer, camera, close(), !move, overview()); renderer.render(scene, camera); }; if (live) live.show(shoot, camera, controls.target, t); else { shoot(); aim(side); }
}
let ticking = false; function spin() { if (!ticking) { ticking = true; requestAnimationFrame(tick); } }
function tick(t) { if (live) { ticking = false; return; } requestAnimationFrame(tick); if (t - last >= 1000 / FPS - 3) beat(t); }      // 방송 칸이 열려 있으면 방송의 시계가 대신 부른다
function beat(t) {
  const dt = Math.max(0, Math.min(0.2, (t - last) / 1000)); last = t;
  const a = performance.now(); draw(dt, t / 1000); cost = cost * 0.9 + (performance.now() - a) * 0.1; count++; if (t - since > 1000) { rate = count * 1000 / (t - since); count = 0; since = t; }
}

/** 가운데가 짙고 가장자리로 갈수록 옅어지는 둥근 그림. color: 'r,g,b' */
function blur(color, most) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, `rgba(${color},${most})`); r.addColorStop(1, `rgba(${color},0)`); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }
/** 캐릭터 발밑 그늘과, 눌렀을 때 찾는 투명한 기둥(post). 기둥에는 마우스를 올렸을 때 켜는 것 둘을 달아 둔다: 발밑의 고리와 등 뒤의 빛. 가까이 봐서 발이 안 보일 때도 등 뒤의 빛은 보인다 */
function dress(to) {
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.6), new THREE.MeshBasicMaterial({ map: blur('20,10,30', 0.55), transparent: true, depthWrite: false })); shade.rotation.x = -Math.PI / 2; shade.position.y = 0.02; shade.renderOrder = 2;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 1.6, 12), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); post.position.y = 0.8; post.userData.part = 'chara';
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.31, 0.38, 48), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.renderOrder = 3;
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.4), new THREE.MeshBasicMaterial({ map: blur('255,255,255', 0.6), transparent: true, depthWrite: false, toneMapped: false })); halo.position.set(0, 0.95, -0.25); halo.renderOrder = 5;      // 방과 캐릭터를 다 그린 뒤에 그려야 캐릭터의 테두리 밖에만 비친다
  ring.visible = halo.visible = false; post.userData.glow = [ring, halo]; posts.push(post); to.add(shade, post, ring, halo);
}

let saved = null; try { saved = localStorage.getItem('room-theme'); if (localStorage.getItem('room-light')) setLight(true); } catch { /* 기본 테마로 시작한다 */ }
// 핸드폰은 처음부터 가볍게 그린다. 단추로 언제든 되돌릴 수 있다
if (!light && globalThis.matchMedia?.('(pointer: coarse) and (max-width: 640px)').matches) setLight(true);
home.float(0); setTheme(ALL[saved] && !(saved in SCANS) ? saved : 'cozy', true); begun = true; showHint(); if (live) live.run(beat); else spin();
// 내 컴퓨터에 다듬어 둔 방이 있을 때만 "내 방"을 보여 준다. 지난번에 골라 두었으면 바로 연다
export const scanReady = scan.find().then(async (ok) => { if (ok) { await spaces(); addTheme('myroom'); if (saved === 'myroom' && !live) setTheme('myroom'); } return ok; });
/** 찍은 공간이 둘이 넘으면 고르는 칸을 보여준다 */
async function spaces() { const l = await scan.spaces(); $('space').replaceChildren(...l.map((p) => new Option(p.name, p.id, p.current, p.current))); }
/** 공간 고르는 칸은 꾸미기 화면 안에 있다. 바꾸는 동안에는 옛 방의 그림을 내려 두고(plan.hold), 옛 방의 가구가 다 저장된 뒤에 바꾼다. 새 방을 다 읽으면 tidyRoom 이 그림을 다시 올린다. 바꾸지 못했으면 옛 방 그대로 이어서 꾸민다 */
$('space').onchange = async () => {
  const s = $('space'); s.disabled = true; if (plan.open_) plan.hold(); await clean.settle().catch(() => {});
  try { const r = s.value === 'now' ? { ok: true } : await fetch('scan/rooms/' + s.value, { method: 'POST' }); if (!r.ok) throw new Error(await r.text()); if (!await scan.renew()) throw new Error('방을 찾지 못함'); drawMine(); setTheme('myroom', true); }
  catch (error) { console.warn(error); problem = '공간을 바꾸지 못함: ' + String(error?.message || error); if (plan.open_) { if (scan.info && scan.parts.length) plan.renew(); else plan.close(); } } await spaces(); s.disabled = false; s.focus();
};
/** 만화 캐릭터 파일이 없는 곳(인터넷에 올린 판): 캐릭터 없이 3D 나와 예시 인물만 선다. 캐릭터 파일은 공개할 수 없어서 올리지 않는다 */
function standAlone(why) { solo = true; problem = why; plate.add(whole.group); dress(lead); arrived = true; showWait(); reader.show(); $('toon').hidden = true; $('me_try').append($('sample')); showHint(); arriveAt(); }      // 캐릭터가 없으면 예시 인물이 처음 볼 것이라서, 설정에서 "나" 서랍으로 옮겨 둔다
export const ready = (async () => {
  const answer = await fetch('model/person.vrm').catch(() => null);
  if (!answer?.ok) { standAlone(''); return; }
  try { const bytes = await answer.arrayBuffer(); basic = await loadPerson(bytes); put(basic); plate.add(whole.group); dress(lead); dress(pal); mate.lend(bytes, basic); }
  catch (error) { console.warn(error); standAlone('캐릭터 파일을 읽지 못함'); return; }
  // 지난번에 나 닮은 캐릭터를 입고 있었으면 처음부터 그 모습으로 나온다. 파일이 없어졌으면 기본 캐릭터로 둔다
  const own = memo.read(KEPT_OWN); if (own === null ? reader.me.on : own) if (!await toon.wear(true)) memo.write(KEPT_OWN, '');
  arrived = true; showWait(); reader.show(); showHint(); arriveAt();
})();

/**
 * 옛 주소나 병아리 화면에서 넘어왔을 때 주소 끝의 이름대로 새 자리를 연다. near: 가까이 (옛 애니메이션 캐릭터 화면), face: 얼굴 가까이와 "나" 서랍 (옛 내 3D 얼굴 화면), me: "나" 서랍.
 * 한 번 쓴 이름은 주소에서 지운다. 새로고침할 때마다 다시 열리지 않게 한다
 */
const MOVED = { near: '"애니메이션 캐릭터" 화면은 이 방으로 합쳤어요. 바꾸는 것은 모두 "나"에 있어요', face: '"내 3D 얼굴" 화면은 여기 "3D 나"로 합쳤어요' };
function arriveAt() {
  const at = location.hash.slice(1); if (live || !['near', 'face', 'me'].includes(at)) return; history.replaceState(null, '', location.pathname + location.search);
  if (at !== 'me' && !solo) look(at); if (at !== 'near') ui.show('me', $('open_me')); if (MOVED[at]) note(MOVED[at], 9000);
}

/* ---------- 유튜브로 방송하기: 이 자리에서 칸을 열고 닫는다. 켜 둔 웹캠, 3D 나, 고른 방이 그대로 이어진다 ---------- */
function openLive() {
  if (live) return; ui.close(false); if (plan.open_) plan.close(); hideTag(); rest.show(); turnTo(0); enter();      // 돌려 둔 뒷모습이 그대로 방송에 나가지 않게 앞을 보고 시작한다
  dressLive(); resize(); nameNear(); pair.again(); live.run(beat); showHint(); $('live_close').focus({ preventScroll: true });
  // 얼굴 읽기를 뒤에서 따로 돌려, 읽는 동안에도 방송 그림이 멈추지 않게 한다. 느려서 저절로 꺼졌던 몸 따라 하기도 다시 켜 본다
  tracker.move(live.camera).then(() => { if (follow.on && tracker.info.armsOff && tracker.info.apart === '켜짐') { press('arms', true); follow.setArms(true); } });
}
function closeLive() { live.leave(); live = null; ui.close(false); tracker.move({ frames: FRAMES }); resize(); pair.again(); nameNear(); renderer.shadowMap.needsUpdate = true; showHint(); spin(); $('golive').focus({ preventScroll: true }); }
// 방송 칸에서는 안내 글과 단추 줄이 그림 바로 아래에 붙는다. 그림의 높이는 방송 칸(live.fit)이 정하므로, 그 아래 끝을 CSS 에 알려 준다
new ResizeObserver(() => document.body.style.setProperty('--under', Math.round(renderer.domElement.getBoundingClientRect().bottom) + 'px')).observe(renderer.domElement);
// 보내는 프로그램이 있는 곳(내 컴퓨터, 비밀번호로 들어온 내 서버)에서만 방송 단추와 다른 화면(병아리 둘, 실험실)으로 가는 길을 보여 준다. 방 안의 모니터도 그런 곳에서만 방송을 여는 단추가 된다. 내 방 찍기, 나가기, 내 방 지우기는 내 서버에만 있다. 파일 하나로 올린 누구나 보는 판에는 모두 없다
const reveal = (...ids) => { for (const id of ids) $(id).hidden = false; }; if (gnm) reveal('link_soft', 'link_clay');
fetch('/live/status').then((r) => (r.ok ? r.json() : null)).then((s) => { if (!s?.where) return; for (const id of ['golive', 'go_live']) $(id).onclick = openLive; reveal('tip_live'); $('view').setAttribute('aria-label', $('view').getAttribute('aria-label') + ' 모니터를 누르면 방송이 열려요.'); reveal('golive', 'go_live', 'link_soft', 'link_clay', 'go_lab'); if (s.where === 'server') reveal('link_phone', 'leave', 'danger'); }).catch(() => {});
/* ---------- 설정: 서버에 있는 내 방 모두 지우기. 되돌릴 수 없어서 두 번 눌러야 지운다 ---------- */
const WIPE = '서버에 있는 내 방 모두 지우기', sure = twice(8000); let asked = 0;
$('wipe').onclick = async () => {
  const told = $('wipe_say'); clearTimeout(asked); if (!sure()) { $('wipe').textContent = '한 번 더 누르면 모두 지워요'; told.textContent = '지난 방까지 모두 지워져요. 되돌릴 수 없어요.'; asked = setTimeout(() => { $('wipe').textContent = WIPE; told.textContent = ''; }, 8000); return; }
  $('wipe').textContent = WIPE; try { const r = await fetch('/scan/room', { method: 'DELETE' }); told.textContent = r.ok ? '지웠어요.' : await r.text(); if (r.ok) { if (scanned()) setTheme('cozy'); document.getElementById('theme-myroom')?.remove(); } } catch { told.textContent = '지우지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.'; }
};
globalThis.__room = { get live() { return live; }, get shot() { return shot; }, get hot() { return hot?.thing || ''; }, spot, ui, rest, coach, setCam, note, reader, solid, toon, plate, home, seat, scan, clean, plan, renderer, controls, report, camera, follow, pair, mate, face, whole, get person() { return person; }, get solo() { return solo; } };
