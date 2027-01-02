/*
 * 화면: VRM 캐릭터를 띄우고, 웹캠에서 읽은 표정, 고개, 팔, 손가락을 넘긴다. 병아리 화면과 따로 돈다.
 * 읽은 값을 연기 값으로 바꾸는 일은 follow.js 가 한다.
 */
import { createGnm } from '../gnm.js'; import { createFollower, HINTS } from './follow.js'; import { openStage } from './stage.js'; import { connectPair } from '../people/panel.js';
import { createMyFace } from '../me3d/face.js'; import { createWhole } from '../whole/whole.js'; import { connectMe } from '../whole/panel.js'; import { createMe, SHOTS } from '../me.js'; import { recipe } from './mine.js'; import { showRoomLink } from '../to-room.js';

const $ = (id) => document.getElementById(id), press = (id, on) => $(id).setAttribute('aria-pressed', String(on)), MODEL = '/model/person.vrm', MINE = '/model/me.vrm';
const READ = { load: '모습 읽는 도구를 받는 중이에요', look: '정면을 보고 편안한 표정으로 있어 주세요', turned: '카메라를 똑바로 봐 주세요', moving: '입을 다물고 편안한 표정을 지어 주세요', far: '카메라에 조금 더 가까이 와 주세요', near: '머리 위까지 보이게 조금 뒤로 가 주세요' };
const VIEWS = ['bust', 'face', 'full'], NEXT = { bust: '얼굴 보기', face: '온몸 보기', full: '윗몸 보기' };
let status = 'off', stage = null, stageError = '', readText = '', faceText = '', said = '', making = false, mine = false;
const showHint = () => { $('hint').textContent = faceText ? (status === 'tracking' || status === 'calibrating' || !face.learning ? faceText : HINTS[status] || faceText) : readText ? (status === 'tracking' || status === 'calibrating' ? readText : HINTS[status] || readText) : said ? said : status === 'tracking' && stage?.view === 'full' && follow.legs < 0.5 ? '다리도 따라 하려면 머리부터 발끝까지 보이게 물러나 주세요' : HINTS[status] || '그림을 옆으로 끌면 돌려 볼 수 있어요'; };

const gnmMode = document.documentElement?.dataset?.gnm || '', gnm = gnmMode ? createGnm({ url: `ws://${location.host}/ws` }) : null;
const onText = (text) => { faceText = text; showHint(); }, face = createMyFace({ video: $('webcam') }), whole = createWhole({ face, onText });
const follow = createFollower({ video: $('webcam'), gnm, gnmMode, onStatus(s) { status = s; showHint(); }, wantsFace: () => me.reading || whole.on, onFace(points, stamp, s) { if (me.reading) me.see(s, stamp); if (whole.on) face.see(points, stamp, s.blendshapes); }, onBody(pose) { whole.see(pose); } }), { tracker, act } = follow;

function setCam(on) { follow.set(on); $('cam').textContent = on ? '웹캠 끄기' : '웹캠 켜기'; press('cam', on); $('webcam').hidden = !on; $('center').hidden = $('arms').hidden = !on; if (!on && (me.reading || readText)) stopReading(); showHint(); }
$('cam').onclick = () => { if (follow.on) { tracker.stop(); setCam(false); return; } setCam(true); return tracker.start().catch((error) => { console.warn(error); setCam(false); }); };
$('center').onclick = () => follow.recenter();
$('big').onclick = () => { follow.big = !follow.big; press('big', follow.big); };
$('arms').onclick = () => { const on = $('arms').getAttribute('aria-pressed') !== 'true'; press('arms', on); follow.setArms(on); };
connectPair({ $, press, follow });      // 두 사람 보기: 미리보기에 1번, 2번을 달고, 캐릭터는 1번을 따라 한다
if (gnm) { $('gnm').hidden = false; tracker.setGnm(true); }
$('gnm').onclick = () => { const on = $('gnm').getAttribute('aria-pressed') !== 'true'; press('gnm', on); follow.setGnm(on); };
$('whole').onclick = () => { if (!stage) return; stage.view = VIEWS[(VIEWS.indexOf(stage.view) + 1) % 3]; $('whole').textContent = NEXT[stage.view]; showHint(); };
// ── 내 3D 얼굴을 쓰는 두 가지: 캐릭터에 얼굴만 얹기, 온몸을 3D 나로 바꾸기. 한 번에 하나만 켠다 ──
connectMe({ $, press, whole, face, follow, fail(error) { stageError = String(error?.message || error); say('3D 모델을 받지 못했어요. 인터넷을 확인하고 다시 눌러 주세요'); } });
// ── 나 닮은 캐릭터: 열 번 재서 숫자만 이 컴퓨터의 서버로 보내고, 서버가 만든 캐릭터로 갈아입는다 ──
const me = createMe({
  video: $('webcam'), loadSegmenter: tracker.loadSegmenter,
  onRead({ state, count }) {
    readText = READ[state] ? `${READ[state]} (${count}/${SHOTS})` : '';
    if (state === 'stuck') say('정면 얼굴을 다 재지 못했어요. 밝은 곳에서 정면을 보고 다시 눌러 주세요');
    if (state === 'broken') say('모습을 재지 못했어요. "상태 복사"를 눌러 알려 주세요');
    showMold(); showHint(); if (state === 'done') build();
  },
});
let quiet = 0; function say(text, ms = 6000) { said = text; showHint(); clearTimeout(quiet); if (ms) quiet = setTimeout(() => { said = ''; showHint(); }, ms); }
const WISHES = ['hair', 'bangs', 'wave', 'dye', 'eye', 'tone', 'amount'];
function showMold() {
  const busy = me.reading || !!readText; $('read').textContent = busy ? '그만 읽기' : me.look ? '다시 읽기' : '내 모습 읽기'; $('read').disabled = making;
  $('wishes').hidden = !me.look; for (const id of ['make', 'swap', 'erase']) { $(id).hidden = !me.look; $(id).disabled = making || busy; }
  $('make').textContent = making ? '만드는 중…' : '이대로 만들기'; $('swap').textContent = mine ? '기본 캐릭터로' : '내 캐릭터로';
  $('moldText').textContent = me.look ? '고른 뒤 "이대로 만들기"를 누르면 10~20초쯤 걸려요.' : '정면 얼굴을 10번 재서 얼굴형, 눈, 입, 머리 길이, 색을 숫자로 바꿔요. 사진은 남기지 않아요. 안경과 모자는 벗어 주세요.';
  for (const k of WISHES) $('w_' + k).value = String(k === 'wave' ? (me.wish[k] ? 1 : '') : me.wish[k] ?? 'auto');
}
async function wear(url) { const answer = await fetch(url).catch(() => null); if (!answer?.ok) return false; await stage.wear(await answer.arrayBuffer()); mine = url === MINE; me.turn(mine); showMold(); return true; }
async function build() {
  if (making || !me.look || !stage) return; making = true; showMold(); say('나를 닮은 캐릭터를 만드는 중이에요. 10~20초쯤 걸려요', 0);
  try {
    const answer = await fetch('/model/me', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(recipe(me.look, me.wish)) }); if (!answer.ok) throw new Error(await answer.text() || `서버 답 ${answer.status}`);
    if (!await wear(MINE)) throw new Error('만든 파일을 읽지 못함'); say('다 만들었어요. 머리 모양이나 색이 다르면 옆에서 바꿔 보세요');
  } catch (error) { console.warn(error); stageError = String(error?.message || error); say('캐릭터를 만들지 못했어요. "상태 복사"를 눌러 알려 주세요'); }
  making = false; showMold();
}
function stopReading() { me.cancel(); readText = ''; showMold(); showHint(); }
$('like').onclick = () => { $('mold').hidden = !$('mold').hidden; press('like', !$('mold').hidden); if ($('mold').hidden) stopReading(); else showMold(); };
$('read').onclick = async () => {
  if (me.reading || readText) { stopReading(); return; }
  if (!follow.on) $('cam').onclick();
  readText = READ.load; showMold(); showHint(); const ok = await me.ready().then(() => true, (error) => { console.warn(error); return false; });
  if (!readText || !follow.on) { stopReading(); return; }      // 받는 동안 그만뒀거나 카메라가 꺼졌다
  readText = ''; if (ok) me.start(); else { say('도구를 받지 못했어요. 인터넷을 확인하고 다시 눌러 주세요'); showMold(); }
};
for (const k of WISHES) $('w_' + k).onchange = () => { const v = $('w_' + k).value; me.set({ [k]: k === 'wave' ? !!v : k === 'tone' || k === 'amount' ? Number(v) : v }); };
$('make').onclick = build;
$('swap').onclick = async () => { if (!stage) return; if (mine) await wear(MODEL); else if (!await wear(MINE)) build(); };
$('erase').onclick = async () => { me.forget(); await fetch('/model/me', { method: 'DELETE' }).catch(() => null); if (mine) await wear(MODEL); say('읽은 숫자와 내 캐릭터를 지웠어요'); showMold(); };

let drag = null; const canvas = $('stage');
canvas.addEventListener('pointerdown', (e) => { if (stage) drag = [e.clientX, stage.turned]; canvas.setPointerCapture?.(e.pointerId); });
canvas.addEventListener('pointermove', (e) => { if (drag) stage.turned = drag[1] + (e.clientX - drag[0]) * 0.008; });
for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, () => { drag = null; });

export const report = () => { const g = stage?.info(); return ['애니메이션 캐릭터 상태', `단계: ${status}`, `그림: 1초에 ${g?.fps.toFixed(1) ?? '-'}번, 한 번 그리는 준비 ${g?.cost.toFixed(1) ?? '-'}ms, 삼각형 ${g?.triangles ?? '-'}`, ...follow.lines(), `3D 나: ${whole.on ? `온몸 (옷 ${whole.wish.outfit}, 인형 ${Math.round(whole.wish.doll * 100)}%)` : '안 씀'}${face.learning ? ', 재는 중' : ''}`, `브라우저: ${navigator.userAgent}`, `나 닮은 캐릭터: ${mine ? '켜짐' : '꺼짐'}, 모습 읽기 ${me.info.state}, ${me.look ? '읽음' : '안 읽음'} ${me.info.error}`, `오류: ${tracker.info.error || stageError || '없음'}`].join('\n'); };
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(report()); $('copy').textContent = '복사했어요'; } catch { prompt('아래 글을 복사해 주세요', report()); } setTimeout(() => { $('copy').textContent = '상태 복사'; }, 1500); };
setInterval(() => { showHint(); if (!tracker.info.arms && tracker.info.armsOff) { press('arms', false); follow.dropArms(); } }, 1000);

export const ready = (async () => {
  const answer = await fetch(MODEL).catch(() => null); if (!answer?.ok) { stageError = '캐릭터 파일 없음'; $('note').textContent = '캐릭터 파일이 아직 없어요. 터미널에서 node anime/make.mjs 를 한 번 돌린 뒤 새로고침해 주세요'; return null; }
  try { stage = await openStage({ canvas, bytes: await answer.arrayBuffer(), act, whole }); if (me.on && !await wear(MINE)) me.turn(false); $('note').hidden = true; showMold(); stage.start(); return stage; }
  catch (error) { console.warn(error); stageError = String(error?.message || error); $('note').textContent = '3D 화면을 띄우지 못했어요. "상태 복사"를 눌러 알려 주세요'; return null; }
})();
globalThis.__anime = { face, whole, get stage() { return stage; } };
// 3D 방이 함께 있는 곳에서는 "방으로" 단추를 보여 준다 (방의 실험실에서 들어온 길을 되돌아간다)
showRoomLink($('toroom'));
