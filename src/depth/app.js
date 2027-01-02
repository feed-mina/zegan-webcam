/*
 * 실험실: 웹캠 영상에서 가까운 것은 앞으로, 먼 것은 뒤로 밀어 입체로 보여 준다. 방과는 따로 도는 화면이다.
 * 예전에는 왼쪽에 나를 따라 하는 3D 얼굴도 있었다. 그것은 방의 "나" 서랍에 있는 "3D 나"와 같아서 그쪽으로 합쳤다.
 */
import { HINTS, whyNot } from '../hints.js'; import { wayBack } from '../door/back.js';
import { createEye } from './eye.js'; import { createRelief } from './relief.js'; import { spread } from './spread.js';

const $ = (id) => document.getElementById(id), press = (id, on) => $(id).setAttribute('aria-pressed', String(on)), pressed = (id) => $(id).getAttribute('aria-pressed') === 'true', cl = (v, a, b) => Math.max(a, Math.min(b, v)), video = $('webcam');
let camOn = false, stream = null, turn = 0, trouble = '', last = 0;

// ---------- 끌어서 돌리기 ----------
function spin(canvas, most, onGrab) {
  const s = { yaw: 0, pitch: 0, toYaw: 0, toPitch: 0, step(dt) { const k = 1 - Math.exp(-dt / 0.12); s.yaw += (s.toYaw - s.yaw) * k; s.pitch += (s.toPitch - s.pitch) * k; } }; let from = null;
  canvas.onpointerdown = (e) => { from = [e.clientX, e.clientY, s.toYaw, s.toPitch]; canvas.setPointerCapture(e.pointerId); onGrab(); };
  canvas.onpointermove = (e) => { if (from) { s.toYaw = cl(from[2] - (e.clientX - from[0]) * 0.007, -most, most); s.toPitch = cl(from[3] + (e.clientY - from[1]) * 0.005, -0.7, 0.7); } };      // 화면이 거울이라 좌우를 바꾼다
  canvas.onpointerup = canvas.onpointercancel = () => { from = null; }; return s;
}

// ---------- 입체로 밀기 ----------
const relief = createRelief($('relief')), view = spin($('relief'), 1.1, () => setSway(false)), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pages = [0, 1].map(() => document.createElement('canvas')); let zoom = 1, page = 0, sent = 0, frame = -1, memory = {}, eyeText = '', size = '';      // 그림 두 장을 번갈아 쓴다. 거리를 재는 동안 화면에 걸린 그림은 그대로 둔다
const eye = createEye({ onLoad: (part, bytes) => { eyeText = `거리를 짐작하는 모델을 받는 중이에요 ${Math.round(part * 100)}% (${Math.round(bytes / 1e6)}MB)`; hint(); }, onDepth({ depth, width, height }) {
  if (!camOn) return; const now = `${width}x${height}`; if (now !== size) { memory = {}; size = now; }
  relief.show(pages[page], spread(depth, memory), width, height); page = 1 - page; hint();
} });
function look(time) {
  if (!camOn || !eye.free || video.readyState < 2 || !video.videoWidth || video.currentTime === frame || time - sent < 60) return; sent = time; frame = video.currentTime;
  const c = pages[page], k = Math.min(1, 960 / video.videoWidth), w = Math.round(video.videoWidth * k), h = Math.round(video.videoHeight * k); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  c.getContext('2d').drawImage(video, 0, 0, w, h); eye.see(c, pressed('fine'));
}
async function openEye() { if (!eye.info.device) eyeText = '거리를 짐작하는 프로그램을 받는 중이에요'; hint(); try { await eye.open(); } catch (error) { console.warn(error); } hint(); }
function setSway(on) { press('sway', on); if (on) view.toPitch = 0; }

// ---------- 안내와 단추 ----------
function hint() {
  const wrong = eye.info.error && !eye.info.device; $('note').textContent = trouble || (relief.shown ? '' : wrong ? '거리를 짐작하는 프로그램을 시작하지 못했어요. 인터넷을 확인하고 웹캠을 다시 켜 주세요.' : camOn ? (!video.videoWidth ? HINTS.asking : eye.info.device ? '첫 장면의 거리를 재는 중이에요' : eyeText) : '웹캠을 켜면 가까운 것은 앞으로, 먼 것은 뒤로 밀어서 보여요. 처음에 27~99MB를 받아요.');
  $('hint').textContent = relief.shown ? '끌면 돌아가고, 휠을 굴리면 커져요. 카메라에 안 보이는 뒷면은 비어 있어요' : '';
}
/** 웹캠을 연다. 못 열면 까닭(HINTS 의 이름)을 돌려준다 */
async function openCamera() {
  if (!navigator.mediaDevices?.getUserMedia) return { why: 'unsupported' };
  try { return { opened: await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }, audio: false }) }; } catch (error) { return { why: whyNot(error) }; }
}
/** 웹캠을 켜고 끈다. mine: 켜는 사이에 끄거나 다시 켠 것과 섞이지 않게 하는 번호 */
async function cam(on) {
  const mine = ++turn; camOn = on; press('cam', on); $('cam').textContent = on ? '웹캠 끄기' : '웹캠 켜기'; video.hidden = !on; trouble = ''; eye.rest(); memory = {}; frame = -1;
  if (!on) { for (const t of stream?.getTracks() || []) t.stop(); stream = video.srcObject = null; relief.clear(); hint(); return; }
  openEye(); const { opened, why } = await openCamera();
  if (mine !== turn) { for (const t of opened?.getTracks() || []) t.stop(); return; } if (why) { await cam(false); trouble = HINTS[why]; hint(); return; } stream = video.srcObject = opened; await video.play().catch(() => {}); hint();
}
$('cam').onclick = () => cam(!camOn);
$('front').onclick = () => { setSway(false); view.toYaw = view.toPitch = 0; zoom = 1; }; $('relief').addEventListener('wheel', (e) => { e.preventDefault(); zoom = cl(zoom * Math.exp(e.deltaY * 0.001), 0.3, 1.6); }, { passive: false }); $('sway').onclick = () => setSway(!pressed('sway'));
for (const id of ['dots', 'paint']) $(id).onclick = () => { press(id, !pressed(id)); relief[id] = pressed(id); }; $('fine').onclick = () => press('fine', !pressed('fine'));
$('deep').oninput = () => { relief.deep = $('deep').value / 100; }; $('deep').oninput(); if (calm) setSway(false);
export const report = () => ['입체 화면 상태', `입체: 1초에 ${eye.info.fps.toFixed(1)}번, 한 번 ${eye.info.ms.toFixed(0)}ms (${eye.info.device || '아직'}, ${size || '아직'})`, `그래픽 가속을 못 쓴 까닭: ${eye.info.note || '없음'}`, `카메라: ${video.videoWidth || 0}x${video.videoHeight || 0}`, `오류: ${trouble || eye.info.error || '없음'}`, `브라우저: ${navigator.userAgent}`].join('\n');
$('copy').onclick = async () => { const text = report(); try { await navigator.clipboard.writeText(text); $('copy').textContent = '복사했어요'; } catch { prompt('아래 글을 복사해 주세요', text); } setTimeout(() => { $('copy').textContent = '상태 복사'; }, 1500); };
const pace = (fps) => (fps >= 1 ? `1초에 ${fps.toFixed(0)}번` : fps ? `한 번에 ${(1 / fps).toFixed(1)}초` : '');
setInterval(() => { $('speed').textContent = camOn && relief.shown ? `${pace(eye.info.fps)}${eye.info.device === 'webgpu' ? ', 그래픽 가속' : ', 가속 없음'}` : ''; }, 500);
wayBack($('back'));

function draw(time) {
  requestAnimationFrame(draw); const dt = Math.min(0.1, (time - last) / 1000 || 0.016); last = time; look(time);
  if (pressed('sway')) view.toYaw = 0.3 * Math.sin(time / 1700); view.step(dt); relief.draw(view.yaw, view.pitch, zoom);
}
requestAnimationFrame(draw);
globalThis.__depth = { eye, relief, cam };
