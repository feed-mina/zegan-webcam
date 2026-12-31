/*
 * 내 얼굴을 GNM 3D 얼굴로 빚고, 그 얼굴이 웹캠 속 나를 실시간으로 따라 하는 화면.
 * 머리 모델(약 35MB)과 얼굴 읽는 프로그램만 인터넷에서 받는다. 웹캠 사진은 이 화면 밖으로 나가지 않고, 저장하지도 않는다.
 */
import * as THREE from 'three';
import { GNMHeadModel } from '../soft/gnm/GNMModel.js'; import { createTracker } from '../tracker.js'; import { HINTS } from '../hints.js';
import { createHead } from './head.js'; import { createTwin, facing } from './twin.js';

const MODEL = 'https://raw.githubusercontent.com/xrblocks/assets-gnm/35ab2adcfd38ebc8741b89c8fa96b19e39076cf8/gnm_head_web.bin';
const $ = (id) => document.getElementById(id), press = (id, on) => $(id).setAttribute('aria-pressed', String(on)), video = $('webcam'), ratio = () => video.videoWidth / video.videoHeight || 4 / 3;
const SHOTS = 14, cl = (v, a, b) => Math.max(a, Math.min(b, v));
let model = null, head = null, twin = null, status = 'off', camOn = false, learning = false, shots = [], best = null, since = 0, goal = null, fit = null, cost = 0, drawn = 0, trouble = '', wait = '';

// ---------- 그리기 ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('stage'), antialias: true, alpha: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.05, 5), turn = new THREE.Group(), HEART = new THREE.Vector3(0, 0.268, 0.03); scene.add(turn);
const sky = new THREE.HemisphereLight(0xffffff, 0xb9ab9c, 2.3), key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(-0.5, 0.8, 1); scene.add(sky, key);
let yaw = 0, pitch = 0, wantYaw = 0, wantPitch = 0;
const now = { expression: null, head: [0, 0, 0], eyes: [0, 0] };
function light() { const photo = head?.look === 'photo' && fit; sky.intensity = photo ? 2.7 : 1.5; key.intensity = photo ? 0.75 : 2.6; }

function draw(time) {
  requestAnimationFrame(draw); const dt = Math.min(0.1, (time - drawn) / 1000 || 0.016); drawn = time;
  const { clientWidth: w, clientHeight: h } = $('stage'); if (!w || !h) return;
  const size = renderer.getSize(new THREE.Vector2()); if (size.x !== w || size.y !== h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.position.set(0, 0, Math.max(0.86, 0.66 / camera.aspect)); camera.updateProjectionMatrix(); }
  const ease = 1 - Math.exp(-dt / 0.12); yaw += (wantYaw - yaw) * ease; pitch += (wantPitch - pitch) * ease; turn.rotation.set(pitch, yaw, 0);
  if (head) {
    // 새로 읽은 값으로 부드럽게 다가간다. 읽는 횟수보다 화면이 더 자주 바뀌어도 끊겨 보이지 않는다
    const quick = 1 - Math.exp(-dt / 0.045), to = goal || { expression: null, head: [0, 0, 0], eyes: [0, 0] }; let far = 0;
    for (let i = 0; i < now.expression.length; i++) { const d = (to.expression ? to.expression[i] : 0) - now.expression[i]; if (d) { now.expression[i] += d * quick; far = Math.max(far, Math.abs(d)); } }
    if (far > 0.004) model.setExpressionVector(now.expression);
    for (let i = 0; i < 3; i++) now.head[i] += (to.head[i] - now.head[i]) * quick; for (let i = 0; i < 2; i++) now.eyes[i] += (to.eyes[i] - now.eyes[i]) * quick;
    model.setJointRotation(1, ...now.head); for (const j of [2, 3]) model.setJointRotation(j, now.eyes[1], now.eyes[0], 0);
    head.update();
  }
  renderer.render(scene, camera);
}

// ---------- 읽기 ----------
const tracker = createTracker({ video, size: { width: { ideal: 1280 }, height: { ideal: 720 } }, every: 28, onAct(act) { if (!act) goal = null; }, onStatus(s) { status = s; hint(); }, onFace(landmarks, stamp, seen) {
  if (!twin) return; const start = performance.now(), blink = seen.blendshapes || {};
  if (learning) learn(landmarks, stamp, blink);
  else if (twin.ready) { const p = twin.follow(landmarks, ratio(), blink); goal = { expression: Float32Array.from(p.expression), head: Array.from(p.head), eyes: p.eyes }; }
  cost = cost * 0.9 + (performance.now() - start) * 0.1;
} });
tracker.info.arms = false;

const strain = (b) => (b.jawOpen || 0) * 2 + Math.max(b.mouthSmileLeft || 0, b.mouthSmileRight || 0) + Math.max(b.eyeBlinkLeft || 0, b.eyeBlinkRight || 0) + (b.mouthPucker || 0) * 0.5 + (b.browInnerUp || 0) * 0.5;
function learn(landmarks, stamp, blend) {
  since ||= stamp; const f = facing(landmarks, ratio()), late = stamp - since > 9000, tired = strain(blend);
  wait = f.wide < 0.13 ? '조금 더 가까이 와 주세요' : f.side > 0.09 && !late ? '카메라를 정면으로 봐 주세요' : f.tilt > 0.14 && !late ? '고개를 똑바로 세워 주세요' : tired > 0.75 && !late ? '입을 다물고 편안한 표정을 지어 주세요' : '';
  if (!wait) {
    const copy = landmarks.map(({ x, y, z }) => ({ x, y, z })), score = tired + f.side * 4 + f.tilt; shots.push(copy);
    if (!best || score < best.score) { const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight; c.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0); best = { score, landmarks: copy, canvas: c }; }
  }
  hint(); if (shots.length < SHOTS) return;
  fit = twin.learn(shots, ratio()); head.wear(best.canvas, best.landmarks, twin.follow(best.landmarks, ratio()), ratio());
  learning = false; shots = []; best = null; now.expression.fill(0); model.setExpressionVector(now.expression); light(); $('again').hidden = $('save').hidden = $('looks').hidden = false; hint();
}
function again() { learning = true; shots = []; best = null; since = 0; goal = null; wait = ''; hint(); }

// ---------- 안내와 단추 ----------
function hint() {
  $('hint').textContent = trouble || (!camOn ? (fit ? '손가락이나 마우스로 끌면 얼굴을 돌려 볼 수 있어요' : model ? '웹캠을 켜면 이 얼굴이 내 얼굴로 바뀌어요' : '') : status !== 'tracking' && status !== 'calibrating' ? HINTS[status] || '' : learning ? wait || `그대로 정면을 봐 주세요 ${Math.min(100, Math.round(shots.length / SHOTS * 100))}%` : '내 3D 얼굴이 따라 하고 있어요. 끌면 옆모습도 보여요');
}
async function cam(on) {
  camOn = on; press('cam', on); $('cam').textContent = on ? '웹캠 끄기' : '웹캠 켜기'; video.hidden = !on; trouble = '';
  if (!on) { tracker.stop(); learning = false; goal = null; hint(); return; }
  if (!fit) again();
  try { await tracker.start(); } catch { camOn = false; press('cam', false); $('cam').textContent = '웹캠 켜기'; video.hidden = true; trouble = HINTS[status] || HINTS.nocamera; hint(); }
}
$('cam').onclick = () => cam(!camOn);
$('again').onclick = () => { if (camOn) again(); else { fit = null; cam(true); } };
for (const b of $('looks').querySelectorAll('button')) b.onclick = () => { for (const o of $('looks').querySelectorAll('button')) o.setAttribute('aria-pressed', String(o === b)); head.look = b.dataset.look === 'photo' ? 'photo' : 'clay'; head.wire = b.dataset.look === 'wire'; light(); };
$('front').onclick = () => { wantYaw = wantPitch = 0; }; $('side').onclick = () => { wantYaw = wantYaw > 0.5 ? -0.95 : 0.95; wantPitch = 0; };
$('save').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([head.obj()], { type: 'text/plain' })); a.download = 'my-face.obj'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
$('copy').onclick = async () => { const text = report(); try { await navigator.clipboard.writeText(text); $('copy').textContent = '복사했어요'; } catch { prompt('아래 글을 복사해 주세요', text); } setTimeout(() => { $('copy').textContent = '상태 복사'; }, 1500); };
export const report = () => ['내 3D 얼굴 상태', `단계: ${status}`, `모델: ${model ? '받음' : '아직'}`, `얼굴형: ${fit ? `맞춤 (어긋남 ${fit.before.toFixed(1)}mm → ${fit.after.toFixed(1)}mm)` : '아직'}`, `1초에 읽는 횟수: ${tracker.info.fps.toFixed(1)}, 한 번 읽는 시간 ${tracker.info.cost.toFixed(0)}ms (${tracker.info.delegate || '아직'}), 3D 계산 ${cost.toFixed(1)}ms`, `카메라: ${video.videoWidth || 0}x${video.videoHeight || 0}`, `오류: ${trouble || tracker.info.error || '없음'}`, `브라우저: ${navigator.userAgent}`].join('\n');
setInterval(() => { $('speed').textContent = camOn && tracker.info.fps ? `1초에 ${tracker.info.fps.toFixed(0)}번 읽는 중` : ''; }, 500);

let grab = null; const stage = $('stage');
stage.onpointerdown = (e) => { grab = [e.clientX, e.clientY, wantYaw, wantPitch]; stage.setPointerCapture(e.pointerId); };
stage.onpointermove = (e) => { if (grab) { wantYaw = cl(grab[2] - (e.clientX - grab[0]) * 0.008, -3.2, 3.2); wantPitch = cl(grab[3] + (e.clientY - grab[1]) * 0.006, -0.9, 0.9); } };   // 화면이 거울이라 좌우를 바꾼다
stage.onpointerup = stage.onpointercancel = () => { grab = null; };

async function open() {
  trouble = ''; $('retry').hidden = true;
  try { model = await GNMHeadModel.load(MODEL, (p) => { $('note').firstChild.textContent = `구글의 3D 얼굴 모델을 받는 중이에요 ${Math.round(p * 100)}% (35MB)`; }); }
  catch (error) { $('note').firstChild.textContent = '3D 얼굴 모델을 받지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.'; $('retry').hidden = false; tracker.info.error = String(error?.message || error); return; }
  now.expression = new Float32Array(model.expressionDim); twin = createTwin(model); head = createHead(model); head.look = 'clay'; head.mesh.position.copy(HEART).negate(); turn.add(head.mesh); light();
  $('note').hidden = true; $('cam').disabled = false; hint();
  const look = head.wear; head.wear = (...a) => { const chosen = $('looks').querySelector('[aria-pressed="true"]').dataset.look; look(...a); head.look = chosen === 'photo' ? 'photo' : 'clay'; };
}
$('retry').onclick = open; requestAnimationFrame(draw); export const ready = open();
