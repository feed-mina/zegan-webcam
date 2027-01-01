/*
 * 한 웹캠으로 두 가지 3D 를 나란히 본다. 왼쪽은 나를 따라 하는 3D 얼굴(src/me3d 를 그대로 쓴다), 오른쪽은 웹캠 영상을 앞뒤로 민 입체 화면.
 * 둘은 서로 기다리지 않는다. 한쪽을 못 받거나 느려도 다른 쪽은 그대로 돈다.
 */
import * as THREE from 'three';
import { createMyFace } from '../me3d/face.js'; import { createTracker } from '../tracker.js'; import { HINTS } from '../hints.js';
import { createEye } from './eye.js'; import { createRelief } from './relief.js'; import { spread } from './spread.js';

const $ = (id) => document.getElementById(id), press = (id, on) => $(id).setAttribute('aria-pressed', String(on)), pressed = (id) => $(id).getAttribute('aria-pressed') === 'true', cl = (v, a, b) => Math.max(a, Math.min(b, v)), video = $('webcam');
let camOn = false, status = 'off', trouble = '', faceText = '', faceWrong = '', last = 0;

// ---------- 끌어서 돌리기 (두 화면이 함께 쓴다) ----------
function spin(canvas, most, onGrab = () => {}) {
  const s = { yaw: 0, pitch: 0, toYaw: 0, toPitch: 0, step(dt) { const k = 1 - Math.exp(-dt / 0.12); s.yaw += (s.toYaw - s.yaw) * k; s.pitch += (s.toPitch - s.pitch) * k; } }; let from = null;
  canvas.onpointerdown = (e) => { from = [e.clientX, e.clientY, s.toYaw, s.toPitch]; canvas.setPointerCapture(e.pointerId); onGrab(); };
  canvas.onpointermove = (e) => { if (from) { s.toYaw = cl(from[2] - (e.clientX - from[0]) * 0.007, -most, most); s.toPitch = cl(from[3] + (e.clientY - from[1]) * 0.005, -0.7, 0.7); } };      // 화면이 거울이라 좌우를 바꾼다
  canvas.onpointerup = canvas.onpointercancel = () => { from = null; }; return s;
}

// ---------- 왼쪽: 3D 얼굴 ----------
const face = createMyFace({ video, onText: (t) => { faceText = t; hint(); } }), faceTurn = spin($('face'), 3.2);
const renderer = new THREE.WebGLRenderer({ canvas: $('face'), antialias: true, alpha: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.05, 5), stand = new THREE.Group(), key = new THREE.DirectionalLight(0xffffff, 0.75); key.position.set(-0.5, 0.8, 1); scene.add(new THREE.HemisphereLight(0xffffff, 0xb9ab9c, 2.7), key, stand);
function drawFace(dt) {
  const { clientWidth: w, clientHeight: h } = $('face'); if (!w || !h) return;
  const size = renderer.getSize(new THREE.Vector2()); if (size.x !== w || size.y !== h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.position.z = Math.max(0.86, 0.66 / camera.aspect); camera.updateProjectionMatrix(); }
  faceTurn.step(dt); stand.rotation.set(faceTurn.pitch, faceTurn.yaw, 0); if (!face.fit) return;
  face.step(dt); face.model.setJointRotation(1, ...face.turned); for (const j of [2, 3]) face.model.setJointRotation(j, face.eyes[1], face.eyes[0], 0);
  face.head.update(); renderer.render(scene, camera);
}
function fitFace() { $('again').disabled = true; face.learn((t) => { faceText = t; hint(); }, () => { if (!face.head.mesh.parent) { face.head.mesh.position.set(0, -0.268, -0.03); stand.add(face.head.mesh); } $('again').disabled = false; hint(); }); }
async function openFace() {
  faceWrong = ''; try { await face.ready(); } catch (error) { faceWrong = '3D 얼굴 모델을 받지 못했어요. 인터넷을 확인하고 웹캠을 다시 켜 주세요.'; console.warn(error); hint(); return; }
  if (camOn && !face.fit) fitFace(); hint();
}
const tracker = createTracker({ video, size: { width: { ideal: 1280 }, height: { ideal: 720 } }, every: 28, onAct() {}, onStatus(s) { status = s; hint(); }, onFace(landmarks, stamp, seen) { face.see(landmarks, stamp, seen.blendshapes || {}); } }); tracker.info.arms = false;

// ---------- 오른쪽: 입체 화면 ----------
const relief = createRelief($('relief')), roomTurn = spin($('relief'), 1.1, () => setSway(false)), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pages = [0, 1].map(() => document.createElement('canvas')); let zoom = 1, page = 0, sent = 0, frame = -1, memory = {}, eyeText = '', turnSize = '';      // 그림 두 장을 번갈아 쓴다. 거리를 재는 동안 화면에 걸린 그림은 그대로 둔다
const eye = createEye({ onLoad: (part, size) => { eyeText = `거리를 짐작하는 모델을 받는 중이에요 ${Math.round(part * 100)}% (${Math.round(size / 1e6)}MB)`; hint(); }, onDepth({ depth, width, height }) {
  if (!camOn) return; const now = `${width}x${height}`; if (now !== turnSize) { memory = {}; turnSize = now; }
  relief.show(pages[page], spread(depth, memory), width, height); page = 1 - page; hint();
} });
function look(time) {
  if (!camOn || !eye.free || video.readyState < 2 || !video.videoWidth || video.currentTime === frame || time - sent < 60) return; sent = time; frame = video.currentTime;
  const c = pages[page], k = Math.min(1, 960 / video.videoWidth), w = Math.round(video.videoWidth * k), h = Math.round(video.videoHeight * k); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  c.getContext('2d').drawImage(video, 0, 0, w, h); eye.see(c, pressed('fine'));
}
async function openEye() { if (!eye.info.device) eyeText = '거리를 짐작하는 프로그램을 받는 중이에요'; hint(); try { await eye.open(); } catch (error) { console.warn(error); } hint(); }
function setSway(on) { press('sway', on); if (on) roomTurn.toPitch = 0; }

// ---------- 안내와 단추 ----------
function hint() {
  const seeing = status === 'tracking' || status === 'calibrating';
  $('me-note').textContent = faceWrong || (face.fit ? '' : camOn ? (face.model ? '' : faceText || '3D 얼굴 모델을 받는 중이에요') : '웹캠을 켜면 내 얼굴형으로 3D 얼굴을 빚어요. 처음에 35MB를 받아요.');
  $('me-hint').textContent = trouble || (!camOn ? '' : !seeing ? HINTS[status] || '' : face.learning ? faceText : face.fit ? '웃고, 윙크하고, 고개를 돌려 보세요' : '');
  const wrong = eye.info.error && !eye.info.device; $('room-note').textContent = relief.shown ? '' : wrong ? '거리를 짐작하는 프로그램을 시작하지 못했어요. 인터넷을 확인하고 웹캠을 다시 켜 주세요.' : camOn ? (eye.info.device ? '첫 장면의 거리를 재는 중이에요' : eyeText) : '웹캠을 켜면 가까운 것은 앞으로, 먼 것은 뒤로 밀어서 보여요. 처음에 27~99MB를 받아요.';
  $('room-hint').textContent = relief.shown ? '끌면 돌아가고, 휠을 굴리면 커져요. 카메라에 안 보이는 뒷면은 비어 있어요' : '';
}
async function cam(on) {
  camOn = on; press('cam', on); $('cam').textContent = on ? '웹캠 끄기' : '웹캠 켜기'; video.hidden = !on; trouble = ''; eye.rest(); memory = {}; frame = -1;
  if (!on) { tracker.stop(); face.quit(); relief.clear(); $('again').disabled = true; hint(); return; }
  if (face.fit) $('again').disabled = false; openFace(); openEye();
  try { await tracker.start(); } catch { if (camOn) { const why = HINTS[status] || HINTS.nocamera; await cam(false); trouble = why; hint(); } }
}
$('cam').onclick = () => cam(!camOn); $('again').onclick = fitFace;
$('me-front').onclick = () => { faceTurn.toYaw = faceTurn.toPitch = 0; }; $('me-side').onclick = () => { faceTurn.toYaw = faceTurn.toYaw > 0.5 ? -0.95 : 0.95; faceTurn.toPitch = 0; };
$('room-front').onclick = () => { setSway(false); roomTurn.toYaw = roomTurn.toPitch = 0; zoom = 1; }; $('relief').addEventListener('wheel', (e) => { e.preventDefault(); zoom = cl(zoom * Math.exp(e.deltaY * 0.001), 0.3, 1.6); }, { passive: false }); $('sway').onclick = () => setSway(!pressed('sway'));
for (const id of ['dots', 'paint']) $(id).onclick = () => { press(id, !pressed(id)); relief[id] = pressed(id); }; $('fine').onclick = () => press('fine', !pressed('fine'));
$('deep').oninput = () => { relief.deep = $('deep').value / 100; }; $('deep').oninput(); if (calm) setSway(false);
export const report = () => ['3D 얼굴과 입체 화면 상태', `단계: ${status}`, `얼굴 모델: ${face.model ? '받음' : '아직'}, 얼굴형: ${face.fit ? '맞춤' : '아직'}`, `얼굴: 1초에 ${tracker.info.fps.toFixed(1)}번, 한 번 ${tracker.info.cost.toFixed(0)}ms (${tracker.info.delegate || '아직'})`, `입체: 1초에 ${eye.info.fps.toFixed(1)}번, 한 번 ${eye.info.ms.toFixed(0)}ms (${eye.info.device || '아직'}, ${turnSize || '아직'})`, `그래픽 가속을 못 쓴 까닭: ${eye.info.note || '없음'}`, `카메라: ${video.videoWidth || 0}x${video.videoHeight || 0}`, `오류: ${trouble || faceWrong || eye.info.error || tracker.info.error || '없음'}`, `브라우저: ${navigator.userAgent}`].join('\n');
$('copy').onclick = async () => { const text = report(); try { await navigator.clipboard.writeText(text); $('copy').textContent = '복사했어요'; } catch { prompt('아래 글을 복사해 주세요', text); } setTimeout(() => { $('copy').textContent = '상태 복사'; }, 1500); };
const pace = (fps) => (fps >= 1 ? `1초에 ${fps.toFixed(0)}번` : fps ? `한 번에 ${(1 / fps).toFixed(1)}초` : '');
setInterval(() => { $('me-speed').textContent = camOn ? pace(tracker.info.fps) : ''; $('room-speed').textContent = camOn && relief.shown ? `${pace(eye.info.fps)}${eye.info.device === 'webgpu' ? ', 그래픽 가속' : ', 가속 없음'}` : ''; }, 500);

function draw(time) {
  requestAnimationFrame(draw); const dt = Math.min(0.1, (time - last) / 1000 || 0.016); last = time; look(time);
  if (pressed('sway')) roomTurn.toYaw = 0.3 * Math.sin(time / 1700); roomTurn.step(dt); drawFace(dt); relief.draw(roomTurn.yaw, roomTurn.pitch, zoom);
}
requestAnimationFrame(draw);
