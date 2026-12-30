/*
 * 화면: VRM 캐릭터를 띄우고, 웹캠에서 읽은 표정, 고개, 팔, 손가락을 넘긴다. 병아리 화면과 따로 돈다.
 * 읽는 방법은 3D 병아리와 같다: 얼굴은 GNM(서버를 켰을 때) 또는 MediaPipe, 팔과 손가락은 MediaPipe.
 */
import { createTracker } from '../tracker.js'; import { createGnm } from '../gnm.js'; import { createFace } from '../soft/face.js'; import { createGnmFace } from '../soft/gnm-face.js'; import { createBody, mirrorBody } from '../soft/body.js';
import { openStage } from './stage.js'; import { sure } from './drive.js';

const $ = (id) => document.getElementById(id), press = (id, on) => $(id).setAttribute('aria-pressed', String(on)), now = () => performance.now(), MODEL = '/model/person.vrm';
const HINTS = {
  off: '그림을 옆으로 끌면 돌려 볼 수 있어요', asking: '브라우저가 카메라를 써도 되는지 물으면 "허용"을 눌러 주세요', loading: '얼굴 읽는 프로그램을 받는 중이에요. 처음에는 조금 걸려요', calibrating: '정면을 보고 1초만 가만히 있어 주세요',
  tracking: '웃고, 윙크하고, 손을 흔들어 보세요', lost: '얼굴이 안 보여요. 카메라 앞으로 와 주세요', denied: '카메라가 막혀 있어요. 주소창 왼쪽 아이콘을 눌러 카메라를 허용한 뒤 다시 눌러 주세요',
  nocamera: '카메라를 찾지 못했어요. 웹캠이 연결돼 있는지 봐 주세요', busy: '다른 프로그램이 카메라를 쓰고 있어요. 줌 같은 프로그램을 닫고 다시 눌러 주세요', offline: '얼굴 읽는 프로그램을 시작하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요', unsupported: '이 브라우저는 카메라를 쓸 수 없어요. 크롬이나 엣지로 열어 주세요',
};
const VIEWS = ['bust', 'face', 'full'], NEXT = { bust: '얼굴 보기', face: '온몸 보기', full: '윗몸 보기' };
let camOn = false, seen = null, acted = null, limbs = null, status = 'off', stage = null, stageError = '', clock = 0, calm = null;
const showHint = () => { $('hint').textContent = HINTS[status] || HINTS.off; };

const gnmMode = document.documentElement?.dataset?.gnm || '', gnm = gnmMode ? createGnm({ url: `ws://${location.host}/ws` }) : null, byGnm = () => !!gnm && tracker.info.gnm && gnm.info.state === '켜짐';
const face = createFace(), gnmFace = createGnmFace(), body = createBody(), ratio = () => $('webcam').videoWidth / $('webcam').videoHeight || 4 / 3;
const tracker = createTracker({
  video: $('webcam'), fingers: true, gnm, onStatus(s) { status = s; showHint(); }, onAct(act) { seen = act; if (!act) acted = limbs = null; },
  onPoints(points, stamp) { acted = gnmFace.read(points, stamp) || acted; }, onFace(_, stamp, s) { if (!byGnm()) acted = face.read(s, ratio(), stamp) || acted; }, onBody(pose, hands) { limbs = pose && sure(mirrorBody(pose, hands, ratio()), pose.landmarks); },
});

const eye = (open) => ({ open, squint: 0 }), REST = { gap: 0, width: 0, pucker: 0, sl: 0.1, sr: 0.1, L: eye(1), R: eye(1), bL: { y: 0, tilt: 0 }, bR: { y: 0, tilt: 0 }, gx: 0, gy: 0, head: [0, 0, 0] };
/** 웹캠이 꺼져 있을 때: 숨 쉬듯 조금씩 움직이고 가끔 깜빡인다 */
const idle = (t) => { const k = eye(t % 3.7 < 0.14 ? 0 : 1); return { ...REST, L: k, R: k, head: [0.02 * Math.sin(t * 0.9), 0.07 * Math.sin(t * 0.6), 0.035 * Math.sin(t * 0.8)] }; };
// 새 값으로 조금씩 다가간다. 화면이 느려져도 같은 빠르기가 되게 지난 시간으로 계산한다
function soften(want, dt) {
  const mix = (a, b, k) => (typeof b === 'number' ? a + (b - a) * k : Array.isArray(b) ? b.map((v, i) => mix(a[i], v, k)) : Object.fromEntries(Object.keys(b).map((key) => [key, mix(a[key], b[key], k)])));
  const quick = 1 - Math.exp(-dt / 0.035), soft = 1 - Math.exp(-dt / 0.08); calm ||= want; calm = Object.fromEntries(Object.keys(REST).map((key) => [key, mix(calm[key], want[key], key === 'L' || key === 'R' || key === 'gap' ? quick : soft)])); return calm;
}
function act(dt) {
  clock += dt; const on = camOn && seen, h = seen?.head || {}, limb = body.step(on ? limbs : null, dt), b = limb.body;
  const want = on ? { ...REST, ...(acted || {}), head: [(h.nod || 0) - b.bow * 0.5, (h.turn || 0) - b.twist * 0.75, (h.tilt || 0) + b.lean * 0.6] } : idle(clock);
  return { value: { ...soften(want, dt), ...limb }, gaze: on && !byGnm() };
}

function setCam(on) { camOn = on; $('cam').textContent = on ? '웹캠 끄기' : '웹캠 켜기'; press('cam', on); $('webcam').hidden = !on; $('center').hidden = $('arms').hidden = !on; face.recenter(); gnmFace.recenter(); if (!on) { seen = acted = limbs = null; } showHint(); }
$('cam').onclick = () => { if (camOn) { tracker.stop(); setCam(false); return; } setCam(true); return tracker.start().catch((error) => { console.warn(error); setCam(false); }); };
$('center').onclick = () => { tracker.recenter(); face.recenter(); gnmFace.recenter(); };
$('arms').onclick = () => { const on = $('arms').getAttribute('aria-pressed') !== 'true'; press('arms', on); tracker.setArms(on); if (!on) limbs = null; };
if (gnm) { $('gnm').hidden = false; tracker.setGnm(true); }
$('gnm').onclick = () => { const on = $('gnm').getAttribute('aria-pressed') !== 'true'; press('gnm', on); tracker.setGnm(on); acted = null; };
$('whole').onclick = () => { if (!stage) return; stage.view = VIEWS[(VIEWS.indexOf(stage.view) + 1) % 3]; $('whole').textContent = NEXT[stage.view]; };
let drag = null; const canvas = $('stage');
canvas.addEventListener('pointerdown', (e) => { if (stage) drag = [e.clientX, stage.turned]; canvas.setPointerCapture?.(e.pointerId); });
canvas.addEventListener('pointermove', (e) => { if (drag) stage.turned = drag[1] + (e.clientX - drag[0]) * 0.008; });
for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, () => { drag = null; });

export const report = () => { const g = stage?.info(); return ['애니메이션 캐릭터 상태', `단계: ${status}`, `그림: 1초에 ${g?.fps.toFixed(1) ?? '-'}번, 한 번 그리는 준비 ${g?.cost.toFixed(1) ?? '-'}ms, 삼각형 ${g?.triangles ?? '-'}`, `1초에 읽는 횟수: ${tracker.info.fps.toFixed(1)}, 한 번에 ${tracker.info.cost.toFixed(0)}ms`, ...(gnm ? [`GNM: ${gnmMode}, ${tracker.info.gnm ? gnm.info.state : '안 씀'}, 한 장에 ${gnm.info.ms.toFixed(0)}ms ${gnm.info.error}`] : []), `팔: ${tracker.info.arms ? '켜짐' : tracker.info.armsOff || '꺼짐'}, 손가락: ${tracker.info.fingers ? '켜짐' : tracker.info.fingersOff || '꺼짐'}`, `브라우저: ${navigator.userAgent}`, `오류: ${tracker.info.error || stageError || '없음'}`].join('\n'); };
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(report()); $('copy').textContent = '복사했어요'; } catch { prompt('아래 글을 복사해 주세요', report()); } setTimeout(() => { $('copy').textContent = '상태 복사'; }, 1500); };
setInterval(() => { showHint(); if (!tracker.info.arms && tracker.info.armsOff) { press('arms', false); limbs = null; } }, 1000);

export const ready = (async () => {
  const answer = await fetch(MODEL).catch(() => null); if (!answer?.ok) { stageError = '캐릭터 파일 없음'; $('note').textContent = '캐릭터 파일이 아직 없어요. 터미널에서 node anime/make.mjs 를 한 번 돌린 뒤 새로고침해 주세요'; return null; }
  try { stage = await openStage({ canvas, bytes: await answer.arrayBuffer(), act }); $('note').hidden = true; stage.start(); return stage; }
  catch (error) { console.warn(error); stageError = String(error?.message || error); $('note').textContent = '3D 화면을 띄우지 못했어요. "상태 복사"를 눌러 알려 주세요'; return null; }
})();
globalThis.__anime = { get stage() { return stage; } };
