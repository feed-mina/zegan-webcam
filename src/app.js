/* 화면: 찰흙 병아리를 띄우고, 웹캠에서 읽은 연기 데이터를 넘긴다. */
import { mountStage } from 'claymation/mount';
import * as chick from './chick.js';
import { createTracker } from './tracker.js';
import { demoAt } from './demo.js';
import { createFaceId, SAMPLES } from './face-id.js';
import { createGnm } from './gnm.js';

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

const LEARN = {
  load: '얼굴을 비교하는 도구를 받는 중이에요. 처음에는 조금 걸려요',
  look: '얼굴을 익히는 중이에요. 정면을 보면서 고개를 아주 조금씩 움직여 주세요',
  far: '조금 더 가까이 와 주세요', turned: '정면을 봐 주세요',
};

let mode = 'idle', seen = null, status = 'off', goneAt = -1e9, helloUntil = 0, stage = null, stageError = '';
let hint = '', hintUntil = 0, hintSaid = '', learnText = '', words = '', puzzled = false, who = null, owed = false;   // owed: 돌아왔는데 아직 인사를 못 했다
const now = () => performance.now();
const meters = [...document.querySelectorAll('#side i')];
const press = (id, on) => $(id).setAttribute('aria-pressed', String(on));

// gnm/server.py 로 열었을 때만 켜진다. 파일로 열면 지금까지와 똑같이 움직인다
const gnmMode = document.documentElement?.dataset?.gnm || '';
const gnm = gnmMode ? createGnm({ url: `ws://${location.host}/ws` }) : null;

const tracker = createTracker({
  video: $('webcam'), gnm, wantsFace: () => faceId.learning || !!faceId.person,
  onAct(act) {
    // 자리에 없다가 다시 나타나면 손을 흔들며 반긴다
    if (act && !seen && now() - goneAt > 2000) { if (canKnow()) owed = true; else greet('안녕! 보여!'); }
    if (!act && seen) { goneAt = now(); faceId.left(); }
    seen = act;
    for (const el of meters) el.style.width = Math.round((act?.face?.[el.dataset.key] || 0) * 100) + '%';
  },
  onStatus(s) { status = s; hint = HINTS[s] || ''; showHint(); },
  onFace: (landmarks, stamp) => faceId.look($('webcam'), landmarks, stamp),
});

const faceId = createFaceId({
  onVerdict(verdict) {                       // 돌아온 뒤 처음 알아봤거나 사람이 바뀌었을 때만 말을 건다
    if (owed || verdict !== who) greet(verdict === 'me' ? `${faceId.person.name}, 안녕!` : '누구세요?', verdict);
    owed = false; who = verdict; showWho();
  },
  onLearn({ state, count, kept }) {
    learnText = LEARN[state] ? `${LEARN[state]} (${count}/${SAMPLES})` : '';
    if (state === 'done') { who = null; owed = true; say(kept ? '얼굴을 익혔어요. 이제 알아볼게요' : '얼굴을 익혔어요. 저장이 막혀 있어서 창을 닫으면 잊어요'); }
    if (state === 'mixed') say('다른 얼굴이 함께 보여서 멈췄어요. 혼자 있을 때 다시 해 주세요');
    showMe(); showHint();
  },
});
const canKnow = () => faceId.person && !faceId.learning && faceId.info.state !== '못 켬';
function greet(text, kind = 'me') { words = text; puzzled = kind === 'other'; helloUntil = now() + 2000; }
function showHint() { $('hint').textContent = (status === 'lost' ? '' : learnText) || (now() < hintUntil ? hintSaid : hint); }
function say(text) { hintSaid = text; hintUntil = now() + 4000; showHint(); }
function showWho() {
  $('who').hidden = !faceId.person;
  if (faceId.person) $('who').textContent = faceId.info.state === '못 켬' ? '얼굴 비교 도구를 못 켰어요' : faceId.verdict === 'me' ? `알아봤어요: ${faceId.person.name}` : faceId.verdict === 'other' ? '모르는 얼굴이에요' : '누구인지 보는 중';
}
function showMe() { $('me').textContent = faceId.learning || learnText ? '그만 익히기' : faceId.person ? `내 얼굴: ${faceId.person.name}` : '내 얼굴 알려 주기'; showWho(); }

function hello(act, t) {           // 반기는 동안에는 화면 오른쪽 팔을 흔들고 귀를 까딱인다. 모르는 사람이면 고개만 갸웃한다
  if (puzzled) return { ...act, head: { ...act.head, tilt: 0.3 }, ears: 0.05 };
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
      if (greeting) $('bubble').textContent = words;
    } };
  },
};

function setCam(on) {
  mode = on ? 'cam' : 'idle';
  $('cam').textContent = on ? '웹캠 끄기' : '웹캠 켜기';
  press('cam', on); $('side').hidden = !on; $('center').hidden = !on; $('me').hidden = !on;
  if (on) showMe(); else { faceId.cancel(); faceId.left(); learnText = ''; hintUntil = helloUntil = 0; who = null; owed = false; showHint(); }
  if (on) press('demo', false);
}
$('cam').onclick = () => {
  if (mode === 'cam') { tracker.stop(); setCam(false); return; }
  goneAt = -1e9; setCam(true);
  tracker.start().then(() => { if (mode === 'cam' && faceId.person) wake(); }, (error) => { console.warn(error); setCam(false); });
};
// 얼굴 비교 도구는 등록했거나 등록하려 할 때만 받는다
function wake() {
  return faceId.ready().then(() => { showWho(); return true; }, (error) => {
    console.warn(error); showWho();
    if (owed) { owed = false; greet('안녕! 보여!'); }
    return false;
  });
}
$('me').onclick = () => {
  if (faceId.learning || learnText) { faceId.cancel(); learnText = ''; showMe(); showHint(); return; }
  $('name').value = faceId.person?.name || ''; $('forget').hidden = !faceId.person; $('meet').showModal();
};
$('name').onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) $('learn').onclick(); };
$('close').onclick = () => $('meet').close();
$('forget').onclick = () => { faceId.forget(); who = null; owed = false; $('meet').close(); showMe(); say('등록한 얼굴을 지웠어요'); };
$('learn').onclick = async () => {
  const name = $('name').value.trim() || '친구';
  $('meet').close(); learnText = LEARN.load; showMe(); showHint();
  const ok = await wake();
  if (!learnText || mode !== 'cam') return;                // 받는 동안 그만뒀다
  learnText = '';
  if (ok) faceId.learn(name); else say('얼굴 비교 도구를 받지 못했어요. 인터넷을 확인하고 다시 눌러 주세요');
  showMe();
};
$('demo').onclick = () => {
  const on = mode !== 'demo';
  if (mode === 'cam') { tracker.stop(); setCam(false); }
  mode = on ? 'demo' : 'idle'; press('demo', on);
  hint = on ? '웹캠 없이 움직임만 보여 주는 중이에요' : HINTS.off; showHint();
};
$('center').onclick = () => tracker.recenter();
$('arms').onclick = () => { const on = $('arms').getAttribute('aria-pressed') !== 'true'; press('arms', on); tracker.setArms(on); };
if (gnm) { $('gnm').hidden = false; tracker.setGnm(true); }
$('gnm').onclick = () => { const on = $('gnm').getAttribute('aria-pressed') !== 'true'; press('gnm', on); tracker.setGnm(on); };
$('green').onclick = () => { const on = document.body.classList.toggle('green'); press('green', on); };

// 문제가 생겼을 때 붙여 넣어 알려 줄 수 있는 짧은 상태 글. 영상이나 얼굴 정보는 들어가지 않는다
export const report = () => [
  '찰흙 병아리 상태', `단계: ${status}`, `얼굴 보임: ${seen ? '네' : '아니요'}`,
  `1초에 읽는 횟수: ${tracker.info.fps.toFixed(1)}`, `한 번 읽는 시간: ${tracker.info.cost.toFixed(0)}ms (${tracker.info.delegate || '아직'})`,
  `팔: ${tracker.info.arms ? '켜짐' : '꺼짐'} ${tracker.info.armsOff}`, `그림 품질: ${stage ? stage.quality().toFixed(2) : '못 띄움'}`,
  `얼굴 알아보기: ${faceId.info.state}, ${faceId.person ? '등록함' : '등록 안 함'}, 거리 ${Number.isFinite(faceId.info.close) ? faceId.info.close.toFixed(2) : '아직'}`,
  ...(gnm ? [`GNM: ${gnmMode}, ${tracker.info.gnm ? gnm.info.state : '안 씀'}, 한 장에 ${gnm.info.ms.toFixed(0)}ms ${gnm.info.error}`] : []),
  `오류: ${stageError || tracker.info.error || faceId.info.error || '없음'}`, `주소 방식: ${location.protocol}`, `브라우저: ${navigator.userAgent}`,
].join('\n');
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(report()); $('copy').textContent = '복사했어요'; }
  catch { prompt('아래 글을 복사해 주세요', report()); }
  setTimeout(() => { $('copy').textContent = '상태 복사'; }, 1500);
};
function speedText() {
  if (!tracker.info.fps) return '준비 중';
  if (!tracker.info.gnm) return `1초에 ${tracker.info.fps.toFixed(0)}번 읽는 중`;
  return gnm.info.state === '켜짐' ? `GNM${gnmMode === 'precise' ? ' 정밀' : ''}: 한 장에 ${gnm.info.ms.toFixed(0)}ms` : 'GNM 서버를 기다리며 원래 방법으로 읽는 중';
}
setInterval(() => {
  if (mode !== 'cam') return;
  $('speed').textContent = speedText();
  showHint();
  if (!tracker.info.arms && tracker.info.armsOff) press('arms', false);
}, 500);

hint = HINTS.off; showHint();
export const ready = mountStage({ scene, canvas: $('clay'), note: $('note'), clear: true, pixelRatio: 1.5, maxPixels: 9e5 })
  .then((s) => { stage = s; s.play(); return s; })
  .catch((error) => { stageError = String(error?.message || error); $('note').textContent = '3D 화면을 띄우지 못했어요. 브라우저 설정의 "그래픽 가속 사용"을 켜고 다시 열어 주세요'; });
