/* 화면: 3D 방에 사람 캐릭터를 세우고, 웹캠에서 읽은 표정, 고개, 팔, 손가락을 넘긴다. 테마를 고르면 방과 캐릭터가 받는 빛이 함께 바뀐다. 마법사 서재는 방 대신 한자리에서 앞을 보는 장면(seat.js)을, 내 방은 폰으로 찍은 점 묶음(scan.js)을 쓴다. "방송"을 누르면 그 자리에서 방송 칸(src/live)이 열려 같은 방을 유튜브로 보낸다. 늘 보이는 단추는 메뉴와 아래 네 개뿐이고, 나머지는 서랍(drawers.js)에 있다. */
import * as THREE from 'three'; import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createFollower, HINTS } from '../anime/follow.js'; import { loadPerson } from '../anime/stage.js'; import { pose } from '../anime/drive.js';
import { createMyFace } from '../me3d/face.js'; import { createWhole } from '../whole/whole.js'; import { connectMe } from '../whole/panel.js'; import { createRoom, SPOT } from './room.js'; import { createSeat, sight, TURN } from './seat.js'; import { createScan } from './scan.js'; import { createClean } from './clean.js'; import { connectPlan } from './plan.js'; import { sampleStream } from '../whole/sample.js'; import { PARTS, SCANS, SEATS, THEMES } from './themes.js'; import { createLive } from '../live/live.js'; import { FRAMES } from '../tracker.js'; import { connectPair, noteFor } from '../people/panel.js'; import { createMate } from './mate.js'; import { createDrawers } from './drawers.js';
import cozy from './assets/card-cozy.jpg'; import neon from './assets/card-neon.jpg'; import forest from './assets/card-forest.jpg'; import wizard from './assets/card-wizard.jpg';

const $ = (id) => document.getElementById(id), press = (id, on) => $(id).setAttribute('aria-pressed', String(on));
const ALL = { ...THEMES, ...SEATS, ...SCANS }, FPS = 24, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let status = 'off', person = null, solo = false, problem = '', near = false, move = null, picked = null, pickedUntil = 0, down = null, last = 0, cost = 0, count = 0, since = 0, rate = 0, theme = 'cozy', light = false, arrived = false, building = false, tall = () => 1, drawers = null, plan = null;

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
const close = () => (live ? live.shot !== 'room' : near), eye = () => sight(close(), camera.aspect), HEAD = () => ({ enableZoom: false, rotateSpeed: -0.25, minDistance: 0, maxDistance: 1, minPolarAngle: Math.PI / 2 - eye().down - TURN.down, maxPolarAngle: Math.PI / 2 - eye().down + TURN.up, minAzimuthAngle: -TURN.right, maxAzimuthAngle: TURN.left });
const limit = () => Object.assign(controls, seated() ? HEAD() : ORBIT, live && live.reach(seated() ? TURN : null));
// stand 는 보는 사람 쪽으로 도는 자리, lead 는 거기 선 1번, pal 은 함께 온 2번이다
const stand = new THREE.Group(), lead = new THREE.Group(), pal = new THREE.Group(), mate = createMate({ lead, group: pal, quick: still }); stand.add(lead, pal); home.room.add(stand);

/** 가까이 볼 때의 거리. 둘이면 옆으로 벌어져 서므로(가운데에서 0.5m 까지), 오른쪽 위의 웹캠 그림(130px)에 얼굴이 가리지 않게 물러난다 */
const reach = () => { const one = 2.5 / Math.min(1, camera.aspect * 1.2), metre = Math.max(90, innerWidth / 2 - 130) / 0.5; return !mate.shown ? one : camera.aspect < 0.8 ? one * 1.4 : Math.max(one * 1.24, innerHeight / metre / (2 * Math.tan(FOV * Math.PI / 360))); };
/** 방 전체를 볼 때: 세로로 긴 화면에서는 방의 양옆이 조금 잘려도 캐릭터가 작아지지 않게 덜 물러난다 */
const tallScreen = (more) => 1 + Math.max(0, 1.1 - camera.aspect) * more;
/** 방 전체 보기와 캐릭터 가까이 보기의 카메라 자리 */
function place() {
  if (live) return live.place(seated() ? 'seat' : scanned() ? 'scan' : 'home', { info: scan.info, tall: tall(), two: mate.shown });
  if (seated()) { const position = new THREE.Vector3(0, eye().y, eye().z); return { position, target: position.clone().add(new THREE.Vector3(0, -Math.sin(eye().down), -Math.cos(eye().down)).multiplyScalar(0.1)) }; }
  if (scanned()) {
    const { size, spot } = scan.info, far = near ? reach() : Math.min(17.5, Math.max(5, 1.55 * Math.hypot(size.w, size.d, size.h)) * tallScreen(0.64));
    const target = new THREE.Vector3(...(near ? [spot.x, 1.2, spot.z] : [0, size.h * 0.35, 0])); return { target, position: new THREE.Vector3(...(near ? [0.3, 0.1, 1] : [3.4, 4, 6])).setLength(far).add(target) };
  }
  const at = near ? [SPOT[0], 1.2, SPOT[2]] : [0, 0.85, 0], from = near ? [0.42, 0.1, 1] : [4.6, 3.25, 6.4], far = near ? reach() : 9 * tallScreen(0.4);
  const target = new THREE.Vector3(...at); return { target, position: new THREE.Vector3(...from).setLength(far).add(target) };
}
/** 화면을 얼마나 촘촘하게 그릴지. 가볍게를 켜면 배율은 1까지, 점은 모두 80만 개까지만 쓴다 */
function sharpen() { if (live) return; const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, light ? 1 : 1.5, Math.sqrt((light ? 0.8e6 : 1.3e6) / (w * h)))); renderer.setSize(w, h, false); }
/** 좁은 창에서 옆 서랍이 열리면 그만큼 방을 옆으로 민다. 그래야 둘이 나와 있어도 서랍에 가리지 않는다. 핸드폰은 서랍이 아래에서 나와서 밀지 않는다 */
let aside = 0, wantAside = 0; const frame = () => camera.setViewOffset(innerWidth, innerHeight, aside, innerHeight * 0.03, innerWidth, innerHeight);      // 아래쪽 단추 자리도 조금 비운다
const slide = (box) => { wantAside = !box || innerWidth <= 640 ? 0 : Math.max(0, $(box).offsetWidth + 174 - innerWidth / 2) * ($(box).classList.contains('left') ? -1 : 1); };
function resize() {
  const w = innerWidth, h = innerHeight, wide = live ? live.fit() : w / h; sharpen(); seat.fit(wide); camera.aspect = wide; limit();
  const to = place(); camera.fov = to.fov || FOV; if (live) camera.clearViewOffset(); else { slide(drawers?.now || (plan?.open_ && 'planPanel')); aside = wantAside; frame(); }
  camera.position.copy(to.position); controls.target.copy(to.target); move = null;
}
addEventListener('resize', () => (live ? live.fit() : resize())); resize();
const look = (close) => { near = close; press('near', near); press('far', !near); limit(); move = place(); }; $('near').onclick = () => look(true); $('far').onclick = () => look(false);
function setLight(on) { light = on; press('light', on); sharpen(); try { localStorage.setItem('room-light', on ? '1' : ''); } catch { /* 저장하지 못해도 화면은 그대로 쓴다 */ } }
$('light').onclick = () => setLight(!light);

/* ---------- 테마 ---------- */
/** 지금 테마가 쓰는 장면: 코드로 만든 방, 앉아서 보는 자리, 폰으로 찍은 방 */
const place3d = () => (seated() ? seat : scanned() ? scan : home), dressLive = () => live?.dress(seated() ? 'seat' : scanned() ? 'scan' : 'home', place3d().scene, ALL[theme].page);
/** 캐릭터를 불러오거나 서재를 짓는 동안 화면 가운데에 한 줄로 알린다. 짓는 동안에는 캐릭터를 어둠 속에 세워 두지 않는다 */
function showWait() { const wait = building && seated(); stand.visible = !wait; if (!arrived) return; $('msg').hidden = !wait; $('msg').textContent = wait ? '서재를 짓는 중이에요…' : ''; }
function setTheme(id, now) {
  const was = place3d(); theme = id; const is = place3d(); if (is === seat && !seat.study) building = true; showWait();
  if (is === home) home.setTheme(id, now || still || was !== home); else is.load(scanned() ? FOV : undefined).then(() => scanned() && tidyRoom()).catch((error) => { console.warn(error); problem = '배경을 띄우지 못함: ' + String(error?.message || error); }).finally(() => { if (is === seat) { building = false; showWait(); renderer.shadowMap.needsUpdate = true; } });
  if (now || was !== is) { stand.position.set(...(seated() ? [0, 0, 0] : scanned() ? [scan.info.spot.x, 0.01, scan.info.spot.z] : SPOT)); (is === home ? home.room : is.scene).add(stand); renderer.shadowMap.needsUpdate = true; resize(); showHint(); }
  dressLive(); whole.self = ALL[id].self ?? 1;
  for (const k in ALL[id].page) document.documentElement.style.setProperty('--' + k, ALL[id].page[k]);
  $('mood').textContent = ALL[id].mood; $('spaces').hidden = !scanned() || $('space').options.length < 2; $('roomtools').hidden = !scanned(); if (!scanned() && plan.open_) plan.close(); for (const b of $('themes').children) b.setAttribute('aria-pressed', String(b.id === 'theme-' + id));
  hideTag(); try { localStorage.setItem('room-theme', id); } catch { /* 저장하지 못해도 화면은 그대로 쓴다 */ }
}
/** 안내 글을 잠깐(ms) 그대로 둔다 */
function note(text, ms) { $('hint').textContent = text; hold = performance.now() + ms; }
/** 테마 단추를 눌렀을 때. 방송 화면에서는 진짜 내 방이면 한 번 더 묻고, 아직 안 지은 서재면 다 지을 때까지 지금 방을 그대로 내보낸다. 바로 바꾸면 그동안 방송이 까맣게 나간다 */
let wanted = '';
async function choose(id) {
  if (live && id in SCANS && theme !== id && !live.sure((why) => note(why, 8000))) return; wanted = id;
  if (live && id in SEATS && !seat.scene.environment) {
    note('서재를 짓는 중이에요. 다 되면 저절로 바뀌어요', 60_000);
    try { await seat.load(); } catch (error) { console.warn(error); problem = '배경을 띄우지 못함: ' + String(error?.message || error); note('서재를 열지 못했어요. 다른 방을 골라 주세요', 8000); return; }
    hold = 0; showHint(); if (wanted !== id) return;
  }
  setTheme(id);
}
const PICTURE = { cozy, neon, forest, wizard };
/** 방 고르기 카드 한 장 */
function addTheme(id) {
  const b = document.createElement('button'), pic = document.createElement('span'), name = document.createElement('b'); b.type = 'button'; b.id = 'theme-' + id; b.onclick = () => choose(id); pic.className = 'pic'; name.textContent = ALL[id].name; b.append(pic, name); $('themes').append(b);
  if (!PICTURE[id]) { pic.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-room"/></svg>'; return drawMine(); }
  const img = new Image(); img.alt = ''; img.src = URL.createObjectURL(new Blob([PICTURE[id]], { type: 'image/jpeg' })); pic.append(img);
}
/** 내 방 카드의 그림. 서버가 만든 그림은 왼쪽이 위에서 본 방, 오른쪽이 앞에서 본 방이라 앞에서 본 쪽만 잘라 쓴다. 그림이 없으면 집 모양이 남는다 */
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
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return; if (drawers.now) return drawers.close(); if (live || place3d() !== home) return;
  ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
  const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; }, things = []; home.room.traverse((o) => { if (o.userData.part && shown(o)) things.push(o); });
  const part = ray.intersectObjects(things, false)[0]?.object.userData.part; if (!part) return hideTag();
  const tag = $('tag'), dot = document.createElement('i'), color = THEMES[home.theme].parts[part]; dot.style.background = color; tag.replaceChildren(...(color ? [dot] : []), PARTS[part]);
  tag.style.left = Math.max(8, Math.min(innerWidth - tag.offsetWidth - 8, e.clientX - tag.offsetWidth / 2)) + 'px'; tag.style.top = Math.max(8, e.clientY - 54) + 'px'; tag.style.opacity = 1; picked = part; pickedUntil = performance.now() + 1800;
});

/* ---------- 깔끔한 방: 찍은 방의 치수로 지은 벽과 바닥, 그리고 내가 자리를 알려 준 가구 ---------- */
plan = connectPlan({ $, clean, scan, onOpen(on) { document.body.classList.toggle('planning', on); if (on) { drawers.close(); hideTag(); slide('planPanel'); $('plan_map').focus({ preventScroll: true }); } else { slide(''); $('room').focus({ preventScroll: true }); } } });
/** 늘 보이는 단추와 서랍. set 은 방송 칸이 열려 있을 때만 보이는 설정 단추다 */
drawers = createDrawers({ $, doors: { menu: 'menuBox', me: 'meBox', room: 'roomBox', set: 'setBox' }, onChange: slide, onEscape() { if (plan.open_) plan.close(); } });
/** 방의 점을 다 읽은 뒤: 벽과 가구를 맞추고, 지난번에 고른 보기로 돌아간다 */
async function tidyRoom() { if (!await clean.sync()) return; let was = false; try { was = localStorage.getItem('zegan-clean') === '1'; } catch { /* 기억하지 못해도 된다 */ } clean.set(was); press('clean', clean.on); $('clean').textContent = clean.on ? '찍은 점으로 보기' : '깔끔한 방으로 보기'; }
$('clean').onclick = () => { clean.set(!clean.on); press('clean', clean.on); $('clean').textContent = clean.on ? '찍은 점으로 보기' : '깔끔한 방으로 보기'; try { localStorage.setItem('zegan-clean', clean.on ? '1' : '0'); } catch { /* 기억하지 못해도 된다 */ } };
$('plan').onclick = () => { if (plan.open_) plan.close(); else if (scan.parts.length) plan.open(); };

/* ---------- 웹캠 ---------- */
/** 옆 사람을 함께 읽을 준비를 하거나 못 켰을 때는, "나" 서랍을 열지 않아도 알 수 있게 아래 안내에도 적는다 */
let faceText = '', hold = 0, duo = () => ''; const showHint = () => { if (performance.now() < hold) return; $('hint').textContent = solo && !whole.on && status === 'off' && !faceText ? '아래 "나"에서 내 모습이나 예시 인물을 골라 주세요' : duo() || (faceText && (!face.learning || status === 'tracking' || status === 'calibrating') ? faceText : HINTS[status]) || (live ? '그림을 끌어서 돌리면 방송에도 돌린 대로 나가요' : seated() ? '끌어서 고개를 조금 돌리기' : scanned() ? '끌어서 돌리기, 휠로 확대' : '끌어서 돌리기, 휠로 확대, 물건을 누르면 이름 보기'); };
const onText = (text) => { faceText = text; showHint(); }, face = createMyFace({ video: $('webcam') }), whole = createWhole({ face, onText });
const follow = createFollower({ video: $('webcam'), onStatus(s) { status = s; showHint(); }, onFace(points, stamp, s) { if (whole.on) face.see(points, stamp, s.blendshapes); }, onBody(pose) { whole.see(pose); } }), { tracker } = follow; if (live) tracker.move(live.camera); tall = () => (whole.shown ? 1.09 : 1);      // 3D 나는 캐릭터보다 키가 크다
function setCam(on) { follow.set(on); $('cam_name').textContent = on ? '웹캠 끄기' : '웹캠 켜기'; press('cam', on); $('webcam').hidden = $('center').hidden = !on; showHint(); }
$('cam').onclick = () => { if (follow.on) { tracker.stop(); setCam(false); endSample(); return; } setCam(true); return tracker.start().catch((error) => { console.warn(error); setCam(false); }); };
$('center').onclick = () => follow.recenter();
$('arms').onclick = () => { const on = $('arms').getAttribute('aria-pressed') !== 'true'; press('arms', on); follow.setArms(on); };
setInterval(() => { showHint(); if (!tracker.info.arms && tracker.info.armsOff) { press('arms', false); follow.dropArms(); } }, 1000);
// 두 사람 보기: 옆에 한 사람이 더 오면 미리보기에 1번, 2번을 달고, 방에 2번 캐릭터를 세운다. 방송 칸이 열려 있어도 그대로 이어진다
const pair = connectPair({ $, press, follow, usual: true, friend: () => (mate.person ? '옴' : person ? '오는 중' : '') }); follow.onPeople((people) => { if (['준비 중', '켜짐'].includes(tracker.info.people)) mate.call(); mate.see(people, $('webcam').videoWidth); });
duo = () => (!live && ['준비 중', '못 켬'].includes(tracker.info.people) ? noteFor(tracker.info.people, []) : '');

// ── 내 3D 얼굴을 쓰는 두 가지: 캐릭터에 얼굴만 얹기, 온몸을 3D 나로 바꾸기. 한 번에 하나만 켠다 ──
/** 웹캠 자리에 예시 얼굴을 꽂는다. 얼굴만 나온 사진이라 몸은 따라 하지 않게 한다 */
let sampling = false;
const nameSample = () => { $('sample').textContent = sampling ? '내 모습으로 바꾸기' : '예시 인물 보기'; };
async function useSample() { if (follow.on) tracker.stop(); sampling = true; nameSample(); setCam(true); $('cam_name').textContent = '예시 끄기'; press('arms', false); follow.setArms(false); await tracker.start(await sampleStream()); }
/** 예시를 껐을 때: 예시 얼굴을 잊고, 꺼 두었던 몸 따라 하기를 되돌린다 */
function endSample() { if (!sampling) return; sampling = false; nameSample(); me.endSample(); press('arms', true); follow.setArms(true); }
/** 예시에서 내 모습으로: 예시 사진을 내리고 진짜 웹캠을 켠 뒤 3D 나를 내 얼굴로 새로 만든다. 웹캠을 못 켜면 예시만 끈다 */
async function toMe() {
  sampling = false; nameSample(); tracker.stop(); whole.stop(); face.forget(); press('arms', true); follow.setArms(true); setCam(true);
  try { await tracker.start(); } catch (error) { console.warn(error); setCam(false); me.show(); onText('웹캠을 켤 수 없어서 내 모습으로 바꾸지 못했어요'); return; }
  await whole.start(true);
}
const me = connectMe({ $, press, whole, face, follow, sample: { start: useSample, get on() { return sampling; }, toMe }, fail(error) { problem = String(error?.message || error); onText('3D 모델을 받지 못했어요. 인터넷을 확인하고 다시 눌러 주세요'); } });

const report = () => ['캐릭터 방 상태', `단계: ${status}, 테마: ${theme}, 가볍게: ${light ? '켬' : '끔'}, 그린 크기: ${renderer.domElement.width}x${renderer.domElement.height}`, `그림: 1초에 ${rate.toFixed(1)}번, 한 번 그리는 준비 ${cost.toFixed(1)}ms, 삼각형 ${renderer.info.render.triangles}`, ...follow.lines(), ...(tracker.info.people ? [`2번 캐릭터: ${mate.state}`] : []), ...(studio ? [...studio.lines(), `인식 따로 돌리기: ${tracker.info.apart || '아직'}`] : []), `브라우저: ${navigator.userAgent}`, `오류: ${tracker.info.error || problem || '없음'}`].join('\n');
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(report()); $('copy').textContent = '복사했어요'; } catch { prompt('아래 글을 복사해 주세요', report()); } setTimeout(() => { $('copy').textContent = '상태 복사'; }, 1500); };

/* ---------- 그리기: 그래픽 카드가 약한 노트북을 생각해 1초에 24번까지만 그린다 ---------- */
const toCam = new THREE.Vector3();
function draw(dt, t) {
  const { scene } = place3d(); if (!still) { if (seated()) seat.float(t); else if (!scanned()) { home.step(dt); home.float(t); } }
  if (move) { const k = still ? 1 : 1 - Math.exp(-dt * 5); camera.position.lerp(move.position, k); controls.target.lerp(move.target, k); const wide = move.fov || FOV, zoom = Math.abs(wide - camera.fov); if (zoom) { camera.fov = zoom < 0.05 ? wide : camera.fov + (wide - camera.fov) * k; camera.updateProjectionMatrix(); } if (camera.position.distanceTo(move.position) < 0.01 && camera.fov === wide) move = null; }
  if (!live && Math.abs(wantAside - aside) > 0.5) { aside = still ? wantAside : aside + (wantAside - aside) * (1 - Math.exp(-dt * 9)); frame(); }
  controls.update(); if (scanned()) { scan.hideNear(camera); clean.hideNear(camera); } else if (!seated()) { home.hideNear(camera); home.light(performance.now() < pickedUntil ? picked : null); } if (performance.now() >= pickedUntil) $('tag').style.opacity = 0;
  if (person || solo) {
    toCam.copy(camera.position).sub(stand.position); stand.rotation.y = Math.atan2(toCam.x, toCam.z);      // 거울처럼 늘 보는 사람을 향한다
    const two = mate.shown; mate.step(dt, follow.friend, camera, toCam.length()); if (two !== mate.shown && (live ? live.shot === 'face' : near && !seated())) move = place();      // 거리가 달라지는 구도에서만 옮긴다. 끌어서 돌려 둔 각도를 괜히 되돌리지 않는다
    const { value, gaze } = follow.act(dt); if (person) person.vrm.scene.visible = !whole.shown; if (whole.shown) whole.step(value, dt); else if (person) { pose(person.vrm, value, { gaze, camera, extras: person.extras }); person.vrm.update(dt); }
  }
  const shoot = () => { if (seated()) seat.paint(renderer, camera, close(), !move); renderer.render(scene, camera); }; if (live) live.show(shoot, camera, controls.target, t); else shoot();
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
home.float(0); setTheme(ALL[saved] && !(saved in SCANS) ? saved : 'cozy', true); showHint(); if (live) live.run(beat); else spin();
// 내 컴퓨터에 다듬어 둔 방이 있을 때만 "내 방"을 보여 준다. 지난번에 골라 두었으면 바로 연다
export const scanReady = scan.find().then(async (ok) => { if (ok) { await spaces(); addTheme('myroom'); if (saved === 'myroom' && !live) setTheme('myroom'); } return ok; });
/** 찍은 공간이 둘이 넘으면 고르는 칸을 보여준다 */
async function spaces() { const l = await scan.spaces(); $('space').replaceChildren(...l.map((p) => new Option(p.name, p.id, p.current, p.current))); }
$('space').onchange = async () => {
  const s = $('space'); s.disabled = true; if (plan.open_) plan.close(); try { const r = s.value === 'now' ? { ok: true } : await fetch('scan/rooms/' + s.value, { method: 'POST' }); if (!r.ok) throw new Error(await r.text()); if (!await scan.renew()) throw new Error('방을 찾지 못함'); drawMine(); setTheme('myroom', true); }
  catch (error) { console.warn(error); problem = '공간을 바꾸지 못함: ' + String(error?.message || error); } await spaces(); s.disabled = false; s.focus();
};
/** 만화 캐릭터 파일이 없는 곳(인터넷에 올린 판): 캐릭터 없이 3D 나와 예시 인물만 선다. 캐릭터 파일은 공개할 수 없어서 올리지 않는다 */
function standAlone(why) { solo = true; problem = why; lead.add(whole.group); dress(lead); arrived = true; showWait(); $('body3d').textContent = '3D 나 만들기'; $('body3d').before($('sample')); $('two').querySelector('small').textContent = '미리보기에 1번, 2번으로 나눠 보여요'; showHint(); }
export const ready = (async () => {
  const answer = await fetch('model/person.vrm').catch(() => null);
  if (!answer?.ok) { standAlone(''); return; }
  try { const bytes = await answer.arrayBuffer(); person = await loadPerson(bytes); lead.add(person.vrm.scene); whole.lend(person.vrm); lead.add(whole.group); dress(lead); dress(pal); mate.lend(bytes, person); arrived = true; showWait(); }
  catch (error) { console.warn(error); standAlone('캐릭터 파일을 읽지 못함'); }
})();

/* ---------- 유튜브로 방송하기: 이 자리에서 칸을 열고 닫는다. 켜 둔 웹캠, 3D 나, 고른 방이 그대로 이어진다 ---------- */
function openLive() {
  if (live) return; if (plan.open_) plan.close(); drawers.close(); hideTag(); enter(); dressLive(); resize(); pair.again(); live.run(beat); showHint(); $('live_close').focus({ preventScroll: true });
  // 얼굴 읽기를 뒤에서 따로 돌려, 읽는 동안에도 방송 그림이 멈추지 않게 한다. 느려서 저절로 꺼졌던 몸 따라 하기도 다시 켜 본다
  tracker.move(live.camera).then(() => { if (follow.on && tracker.info.armsOff && tracker.info.apart === '켜짐') { press('arms', true); follow.setArms(true); } });
}
function closeLive() { drawers.close(); live.leave(); live = null; tracker.move({ frames: FRAMES }); resize(); pair.again(); renderer.shadowMap.needsUpdate = true; showHint(); spin(); $('golive').focus({ preventScroll: true }); }
// 서버가 있어야 되는 것은 서버가 대답할 때만 보여 준다. data-for 는 보여 줄 곳이다: server 는 비밀번호로 들어온 내 서버, home 은 내 컴퓨터. 파일만 열었거나 누구나 보는 판에는 나오지 않는다
fetch('/live/status').then((r) => (r.ok ? r.json() : null)).then((s) => {
  if (!s?.where) return; $('golive').hidden = $('menu_live').hidden = false; for (const e of document.querySelectorAll('[data-for]')) e.hidden = !e.dataset.for.split(' ').includes(s.where);
  if (s.where === 'home') $('link_clay').href = '/';      // 내 컴퓨터에서는 찰흙 병아리가 첫 주소에 있다
}).catch(() => {});
$('golive').onclick = $('menu_live').onclick = openLive;
$('wipe').onclick = async () => {
  if (!confirm('서버에 있는 내 방을 지난 방까지 모두 지울까요? 되돌릴 수 없어요.')) return; const r = await fetch('/scan/room', { method: 'DELETE' }).catch(() => null), said = $('wipe_note');
  said.textContent = r?.ok ? '모두 지웠어요.' : (r && await r.text()) || '지우지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.'; said.hidden = false; if (!r?.ok) return;
  if (scanned()) setTheme('cozy'); document.getElementById('theme-myroom')?.remove(); await scan.renew();
};
globalThis.__room = { get live() { return live; }, drawers, home, seat, scan, clean, plan, renderer, controls, report, camera, follow, pair, mate, face, whole, get person() { return person; }, get solo() { return solo; } };
