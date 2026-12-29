/* 화면: 찰흙 병아리를 띄우고, 웹캠에서 읽은 연기 데이터를 넘긴다. */
import { mountStage } from 'claymation/mount';
import * as chick from './chick.js';
import { createTracker } from './tracker.js';
import { demoAt } from './demo.js';

const $ = (id) => document.getElementById(id);
const HINTS = {
  off: '"웹캠 켜기"를 누르면 내 표정과 고개를 따라 해요',
  asking: '브라우저가 카메라를 써도 되는지 물으면 "허용"을 눌러 주세요',
  loading: '얼굴 읽는 프로그램을 받는 중이에요. 처음에는 조금 걸려요',
  calibrating: '정면을 보고 1초만 가만히 있어 주세요',
  tracking: '고개를 갸웃하고, 눈을 깜빡이고, 입을 크게 벌려 보세요',
  lost: '얼굴이 안 보여요. 카메라 앞으로 와 주세요',
  denied: '카메라가 막혀 있어요. 주소창 왼쪽 아이콘을 눌러 카메라를 허용한 뒤 다시 켜 주세요',
  nocamera: '카메라를 찾지 못했어요. 웹캠이 연결돼 있는지 봐 주세요',
  busy: '다른 프로그램이 카메라를 쓰고 있어요. 줌 같은 프로그램을 닫고 다시 켜 주세요',
  offline: '얼굴 읽는 프로그램을 시작하지 못했어요. 인터넷을 확인하고 다시 켜 주세요. 계속 안 되면 "상태 복사"를 눌러 알려 주세요',
  unsupported: '이 브라우저는 카메라를 쓸 수 없어요. 크롬이나 엣지로 열어 주세요',
};

let mode = 'idle', seen = null, status = 'off', hereSince = 0, goneAt = -1e9, helloUntil = 0, stage = null, stageError = '';
const now = () => performance.now();
const meters = [...document.querySelectorAll('#side i')];
const press = (id, on) => $(id).setAttribute('aria-pressed', String(on));

const tracker = createTracker({
  video: $('webcam'),
  onAct(act) {
    // 자리에 없다가 다시 나타나면 손을 흔들며 반긴다
    if (act && !seen) { if (now() - goneAt > 2000) { helloUntil = now() + 1800; } hereSince = now(); }
    if (!act && seen) goneAt = now();
    seen = act;
    for (const el of meters) el.style.width = Math.round((act?.face?.[el.dataset.key] || 0) * 100) + '%';
  },
  onStatus(s) { status = s; $('hint').textContent = HINTS[s] || ''; },
});

function hello(act, t) {           // 반기는 동안에는 화면 오른쪽 팔을 흔들고 귀를 까딱인다
  const wave = Math.sin(t * 14);
  return { ...act, arms: { ...act.arms, L: [0.75 + 0.2 * wave, 0.75, 0.15] }, ears: 0.12 * wave };
}
function idle(t) {
  const blink = t % 3.5 < 0.17 ? 1 : 0;
  return { head: { nod: 0, turn: 0.08 * Math.sin(t * 0.5), tilt: 0.04 * Math.sin(t * 0.9) }, face: { eyeBlinkLeft: blink, eyeBlinkRight: blink }, ears: 0.03 * Math.sin(t * 1.7) };
}

const scene = {
  meta: chick.meta,
  build(ctx) {
    const live = chick.build(ctx);
    return { ...live, update(t) {
      const greeting = mode === 'cam' && seen && now() < helloUntil;
      const act = mode === 'demo' ? demoAt(t) : mode === 'cam' && seen ? (greeting ? hello(seen, t) : seen) : idle(t);
      live.pose(act, t);
      $('bubble').hidden = !greeting;
      if (greeting) $('bubble').textContent = '안녕! 보여!';
    } };
  },
};

function setCam(on) {
  mode = on ? 'cam' : 'idle';
  $('cam').textContent = on ? '웹캠 끄기' : '웹캠 켜기';
  press('cam', on); $('side').hidden = !on; $('center').hidden = !on;
  if (on) press('demo', false);
}
$('cam').onclick = () => {
  if (mode === 'cam') { tracker.stop(); setCam(false); return; }
  goneAt = -1e9; setCam(true);
  tracker.start().catch((error) => { console.warn(error); setCam(false); });
};
$('demo').onclick = () => {
  const on = mode !== 'demo';
  if (mode === 'cam') { tracker.stop(); setCam(false); }
  mode = on ? 'demo' : 'idle'; press('demo', on);
  $('hint').textContent = on ? '웹캠 없이 움직임만 보여 주는 중이에요' : HINTS.off;
};
$('center').onclick = () => tracker.recenter();
$('arms').onclick = () => { const on = $('arms').getAttribute('aria-pressed') !== 'true'; press('arms', on); tracker.setArms(on); };
$('green').onclick = () => { const on = document.body.classList.toggle('green'); press('green', on); };

// 문제가 생겼을 때 붙여 넣어 알려 줄 수 있는 짧은 상태 글. 영상이나 얼굴 정보는 들어가지 않는다
export const report = () => [
  '찰흙 병아리 상태', `단계: ${status}`, `얼굴 보임: ${seen ? '네' : '아니요'}`,
  `1초에 읽는 횟수: ${tracker.info.fps.toFixed(1)}`, `한 번 읽는 시간: ${tracker.info.cost.toFixed(0)}ms (${tracker.info.delegate || '아직'})`,
  `팔: ${tracker.info.arms ? '켜짐' : '꺼짐'} ${tracker.info.armsOff}`, `그림 품질: ${stage ? stage.quality().toFixed(2) : '못 띄움'}`,
  `오류: ${stageError || tracker.info.error || '없음'}`, `주소 방식: ${location.protocol}`, `브라우저: ${navigator.userAgent}`,
].join('\n');
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(report()); $('copy').textContent = '복사했어요'; }
  catch { prompt('아래 글을 복사해 주세요', report()); }
  setTimeout(() => { $('copy').textContent = '상태 복사'; }, 1500);
};
setInterval(() => {
  if (mode !== 'cam') return;
  $('speed').textContent = tracker.info.fps ? `1초에 ${tracker.info.fps.toFixed(0)}번 읽는 중` : '준비 중';
  if (!tracker.info.arms && tracker.info.armsOff) press('arms', false);
}, 500);

$('hint').textContent = HINTS.off;
export const ready = mountStage({ scene, canvas: $('clay'), note: $('note'), clear: true, pixelRatio: 1.5, maxPixels: 9e5 })
  .then((s) => { stage = s; s.play(); return s; })
  .catch((error) => { stageError = String(error?.message || error); $('note').textContent = '3D 화면을 띄우지 못했어요. 브라우저 설정의 "그래픽 가속 사용"을 켜고 다시 열어 주세요'; });
