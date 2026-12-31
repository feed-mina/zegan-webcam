/*
 * 화면: VRM 캐릭터를 띄우고, 웹캠에서 읽은 표정, 고개, 팔, 손가락을 넘긴다. 병아리 화면과 따로 돈다.
 * 읽는 방법은 3D 병아리와 같다: 얼굴은 GNM(서버를 켰을 때) 또는 MediaPipe, 팔과 손가락은 MediaPipe.
 */
import { createTracker } from '../tracker.js'; import { createGnm } from '../gnm.js'; import { createFace } from '../soft/face.js'; import { createGnmFace } from '../soft/gnm-face.js'; import { createBody, mirrorBody } from '../soft/body.js';
import { openStage } from './stage.js'; import { sure } from './drive.js'; import { createTorso } from './torso.js';

const $ = (id) => document.getElementById(id), press = (id, on) => $(id).setAttribute('aria-pressed', String(on)), now = () => performance.now(), MODEL = '/model/person.vrm';
const HINTS = {
  off: '그림을 옆으로 끌면 돌려 볼 수 있어요', asking: '브라우저가 카메라를 써도 되는지 물으면 "허용"을 눌러 주세요', loading: '얼굴 읽는 프로그램을 받는 중이에요. 처음에는 조금 걸려요', calibrating: '정면을 보고 1초만 가만히 있어 주세요',
  tracking: '웃고, 윙크하고, 손을 흔들어 보세요', lost: '얼굴이 안 보여요. 카메라 앞으로 와 주세요', denied: '카메라가 막혀 있어요. 주소창 왼쪽 아이콘을 눌러 카메라를 허용한 뒤 다시 눌러 주세요',
  nocamera: '카메라를 찾지 못했어요. 웹캠이 연결돼 있는지 봐 주세요', busy: '다른 프로그램이 카메라를 쓰고 있어요. 줌 같은 프로그램을 닫고 다시 눌러 주세요', offline: '얼굴 읽는 프로그램을 시작하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요', unsupported: '이 브라우저는 카메라를 쓸 수 없어요. 크롬이나 엣지로 열어 주세요',
};
const VIEWS = ['bust', 'face', 'full'], NEXT = { bust: '얼굴 보기', face: '온몸 보기', full: '윗몸 보기' };
let camOn = false, seen = null, acted = null, limbs = null, status = 'off', stage = null, stageError = '', clock = 0, calm = null, faced = false, lastPose = null, wait = 0, big = true;
const showHint = () => { $('hint').textContent = status === 'tracking' && stage?.view === 'full' && torso.step(0).legs.on < 0.5 ? '다리도 따라 하려면 머리부터 발끝까지 보이게 물러나 주세요' : HINTS[status] || HINTS.off; };

const gnmMode = document.documentElement?.dataset?.gnm || '', gnm = gnmMode ? createGnm({ url: `ws://${location.host}/ws` }) : null, byGnm = () => !!gnm && tracker.info.gnm && gnm.info.state === '켜짐';
const face = createFace(), gnmFace = createGnmFace(), body = createBody(), torso = createTorso(), ratio = () => $('webcam').videoWidth / $('webcam').videoHeight || 4 / 3;
const tracker = createTracker({
  video: $('webcam'), fingers: true, gnm, onStatus(s) { status = s; showHint(); }, bodyAlone: true, onAct(act, found) { seen = act; faced = found ?? !!act; if (!act) { acted = limbs = null; torso.lose(); } },
  onPoints(points, stamp) { acted = gnmFace.read(points, stamp) || acted; }, onFace(_, stamp, s) { if (!byGnm()) acted = face.read(s, ratio(), stamp) || acted; }, onBody(pose, hands, dt) { limbs = pose && sure(mirrorBody(pose, hands, ratio()), pose.landmarks); if (pose === lastPose) wait += dt; else { torso.see(pose, ratio(), Math.min(0.3, wait + dt)); wait = 0; lastPose = pose; } },
});

const eye = (open) => ({ open, squint: 0 }), REST = { gap: 0, width: 0, shift: 0, pucker: 0, cornerL: 0, cornerR: 0, cL: [0, 0, 0], cR: [0, 0, 0], sl: 0.1, sr: 0.1, L: eye(1), R: eye(1), bL: { y: 0, tilt: 0 }, bR: { y: 0, tilt: 0 }, gx: 0, gy: 0, head: [0, 0, 0] };
/** 웹캠이 꺼져 있을 때: 숨 쉬듯 조금씩 움직이고 가끔 깜빡인다 */
const idle = (t) => { const k = eye(t % 3.7 < 0.14 ? 0 : 1); return { ...REST, L: k, R: k, head: [0.02 * Math.sin(t * 0.9), 0.07 * Math.sin(t * 0.6), 0.035 * Math.sin(t * 0.8)] }; };
// 새 값으로 조금씩 다가간다. 화면이 느려져도 같은 빠르기가 되게 지난 시간으로 계산한다
function soften(want, dt) {
  const mix = (a, b, k) => (typeof b === 'number' ? a + (b - a) * k : Array.isArray(b) ? b.map((v, i) => mix(a[i], v, k)) : Object.fromEntries(Object.keys(b).map((key) => [key, mix(a[key], b[key], k)])));
  const quick = 1 - Math.exp(-dt / 0.035), soft = 1 - Math.exp(-dt / 0.08); calm ||= want; calm = Object.fromEntries(Object.keys(REST).map((key) => [key, mix(calm[key], want[key], key === 'L' || key === 'R' || key === 'gap' ? quick : soft)])); return calm;
}
const turn = (v, most) => Math.max(-most, Math.min(most, v));
/** 크게 움직이기: 몸통과 표정을 잰 것보다 키운다. 팔과 다리는 방향이 틀어지지 않게 그대로 둔다 */
function boost(value) {
  if (!big) return value; const t = value.torso, up = (e) => ({ ...e, y: e.y * 1.35 });
  return { ...value, sl: value.sl * 1.25, sr: value.sr * 1.25, cornerL: value.cornerL * 1.4, cornerR: value.cornerR * 1.4, shift: value.shift * 1.4, width: value.width * 1.3, gap: value.gap * 1.15, bL: up(value.bL), bR: up(value.bR), torso: { ...t, lean: turn(t.lean * 1.35, 0.6), twist: turn(t.twist * 1.2, 0.8), bow: turn(t.bow * 1.35, 0.7) } };
}
function act(dt) {
  clock += dt; const on = camOn && seen, h = seen?.head || {}, limb = body.step(on ? limbs : null, dt), t = torso.step(dt), far = on && !faced && t.head;      // 얼굴이 작아 못 찾으면 코와 귀 자리로 고개를 짐작한다
  const head = far ? [far.nod, far.turn, far.tilt] : [h.nod || 0, h.turn || 0, h.tilt || 0], want = on ? { ...REST, ...((faced && acted) || {}), head } : idle(clock), sway = on ? 0 : 1;
  const { legs, ...trunk } = t, idleTrunk = { ...trunk, lean: trunk.lean + sway * 0.022 * Math.sin(clock * 0.55), twist: trunk.twist + sway * 0.05 * Math.sin(clock * 0.4) };
  return { value: boost({ ...soften(want, dt), ...limb, torso: idleTrunk, legs, breath: clock * 1.6 }), gaze: on && !byGnm() };
}

function setCam(on) { camOn = on; $('cam').textContent = on ? '웹캠 끄기' : '웹캠 켜기'; press('cam', on); $('webcam').hidden = !on; $('center').hidden = $('arms').hidden = !on; face.recenter(); gnmFace.recenter(); torso.recenter(); if (!on) { seen = acted = limbs = lastPose = null; torso.lose(); } showHint(); }
$('cam').onclick = () => { if (camOn) { tracker.stop(); setCam(false); return; } setCam(true); return tracker.start().catch((error) => { console.warn(error); setCam(false); }); };
$('center').onclick = () => { tracker.recenter(); face.recenter(); gnmFace.recenter(); torso.recenter(); };
$('big').onclick = () => { big = !big; press('big', big); };
$('arms').onclick = () => { const on = $('arms').getAttribute('aria-pressed') !== 'true'; press('arms', on); tracker.setArms(on); if (!on) { limbs = lastPose = null; torso.lose(); } };
if (gnm) { $('gnm').hidden = false; tracker.setGnm(true); }
$('gnm').onclick = () => { const on = $('gnm').getAttribute('aria-pressed') !== 'true'; press('gnm', on); tracker.setGnm(on); acted = null; };
$('whole').onclick = () => { if (!stage) return; stage.view = VIEWS[(VIEWS.indexOf(stage.view) + 1) % 3]; $('whole').textContent = NEXT[stage.view]; showHint(); };
let drag = null; const canvas = $('stage');
canvas.addEventListener('pointerdown', (e) => { if (stage) drag = [e.clientX, stage.turned]; canvas.setPointerCapture?.(e.pointerId); });
canvas.addEventListener('pointermove', (e) => { if (drag) stage.turned = drag[1] + (e.clientX - drag[0]) * 0.008; });
for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, () => { drag = null; });

export const report = () => { const g = stage?.info(); return ['애니메이션 캐릭터 상태', `단계: ${status}`, `그림: 1초에 ${g?.fps.toFixed(1) ?? '-'}번, 한 번 그리는 준비 ${g?.cost.toFixed(1) ?? '-'}ms, 삼각형 ${g?.triangles ?? '-'}`, `1초에 읽는 횟수: ${tracker.info.fps.toFixed(1)}, 한 번에 ${tracker.info.cost.toFixed(0)}ms`, ...(gnm ? [`GNM: ${gnmMode}, ${tracker.info.gnm ? gnm.info.state : '안 씀'}, 한 장에 ${gnm.info.ms.toFixed(0)}ms ${gnm.info.error}`] : []), `몸: ${['lean', 'bow', 'twist', 'shrug'].map((k) => torso.step(0)[k].toFixed(2)).join(' ')}, 다리 ${torso.step(0).legs.on > 0.5 ? '보임' : '안 보임'}, 얼굴 ${faced ? '찾음' : '못 찾음'}`, `팔: ${tracker.info.arms ? '켜짐' : tracker.info.armsOff || '꺼짐'}, 손가락: ${tracker.info.fingers ? '켜짐' : tracker.info.fingersOff || '꺼짐'}`, `브라우저: ${navigator.userAgent}`, `오류: ${tracker.info.error || stageError || '없음'}`].join('\n'); };
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(report()); $('copy').textContent = '복사했어요'; } catch { prompt('아래 글을 복사해 주세요', report()); } setTimeout(() => { $('copy').textContent = '상태 복사'; }, 1500); };
setInterval(() => { showHint(); if (!tracker.info.arms && tracker.info.armsOff) { press('arms', false); limbs = lastPose = null; torso.lose(); } }, 1000);

export const ready = (async () => {
  const answer = await fetch(MODEL).catch(() => null); if (!answer?.ok) { stageError = '캐릭터 파일 없음'; $('note').textContent = '캐릭터 파일이 아직 없어요. 터미널에서 node anime/make.mjs 를 한 번 돌린 뒤 새로고침해 주세요'; return null; }
  try { stage = await openStage({ canvas, bytes: await answer.arrayBuffer(), act }); $('note').hidden = true; stage.start(); return stage; }
  catch (error) { console.warn(error); stageError = String(error?.message || error); $('note').textContent = '3D 화면을 띄우지 못했어요. "상태 복사"를 눌러 알려 주세요'; return null; }
})();
globalThis.__anime = { get stage() { return stage; } };
