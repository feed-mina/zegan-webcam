/*
 * 화면: 3D 병아리를 띄우고, 웹캠에서 읽은 표정, 팔, 손가락을 넘긴다. 찰흙 병아리(clay-chick.html)와 따로 도는 화면이다.
 * 얼굴 점은 face.js(GNM 얼굴 틀), 몸과 손은 body.js 가 연기 값으로 바꾼다. 영상은 저장하거나 보내지 않는다.
 */
import { mountStage } from 'claymation/mount';
import { build as makeHero } from './hero.js';
import { CHICK, mine, blender } from './looks.js';
import { loadFace } from './blend-face.js';
import { VIEWS, SMILE, light } from './studio.js';
import { createFace } from './face.js';
import { createBody, mirrorBody } from './body.js';
import { plan, NORMAL } from '../person.js';
import { createTracker } from '../tracker.js';
import { createMe, SHOTS } from '../me.js';
import { createGnm } from '../gnm.js';
import { createGnmFace } from './gnm-face.js';
import { wayBack } from '../door/back.js';

const $ = (id) => document.getElementById(id), press = (id, on) => $(id).setAttribute('aria-pressed', String(on)), now = () => performance.now();
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), LOOKS = ['chick', 'blend', 'mid', 'mine'];
const HINTS = {
  off: '', asking: '브라우저가 카메라를 써도 되는지 물으면 "허용"을 눌러 주세요', loading: '얼굴 읽는 프로그램을 받는 중이에요. 처음에는 조금 걸려요', calibrating: '정면을 보고 1초만 가만히 있어 주세요',
  tracking: '웃고, 윙크하고, 손을 흔들어 보세요', lost: '얼굴이 안 보여요. 카메라 앞으로 와 주세요', denied: '카메라가 막혀 있어요. 주소창 왼쪽 아이콘을 눌러 카메라를 허용한 뒤 다시 눌러 주세요',
  nocamera: '카메라를 찾지 못했어요. 웹캠이 연결돼 있는지 봐 주세요', busy: '다른 프로그램이 카메라를 쓰고 있어요. 줌 같은 프로그램을 닫고 다시 눌러 주세요',
  offline: '얼굴 읽는 프로그램을 시작하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요', unsupported: '이 브라우저는 카메라를 쓸 수 없어요. 크롬이나 엣지로 열어 주세요',
};
const READ = { load: '머리카락을 나눠 보는 도구를 받는 중이에요 (16MB, 처음 한 번)', look: '얼굴을 재는 중이에요. 정면을 보고 편안한 표정으로 있어 주세요', far: '조금 더 가까이 와 주세요', near: '머리끝까지 보이게 조금 뒤로 가 주세요', turned: '정면을 봐 주세요', moving: '입을 다물고 편안한 표정을 지어 주세요' };

let which = 'chick', view = 'full', camOn = false, seen = null, acted = null, limbs = null, wave = -1e9, status = 'off', readText = '', note = '', noteUntil = 0, atRoom = false, cast = null, reframe = null, model = null, stage = null, stageError = '', turned = 0;
const say = (text) => { note = text; noteUntil = now() + 6000; showHint(); };
function showHint() {
  const quiet = which === 'mine' ? (me.look ? '왼쪽에서 머리 길이와 색을 바꿔 볼 수 있어요' : atRoom ? '아직 읽지 않아서 보통 얼굴이에요. 방의 "나"에서 한 번 읽으면 여기서도 써요' : '아직 읽지 않아서 보통 얼굴이에요. "내 모습 읽기"를 눌러 주세요') : '그림을 옆으로 끌면 돌려 볼 수 있어요';
  $('hint').textContent = (status !== 'lost' && readText) || (now() < noteUntil ? note : '') || HINTS[status] || quiet;
}
// gnm/server.py 로 열었을 때만 켜진다. 얼굴은 GNM 이, 팔과 손가락은 MediaPipe 가 맡는다
const gnmMode = document.documentElement?.dataset?.gnm || '', gnm = gnmMode ? createGnm({ url: `ws://${location.host}/ws` }) : null;
const byGnm = () => !!gnm && tracker.info.gnm && gnm.info.state === '켜짐';
const tracker = createTracker({
  video: $('webcam'), fingers: true, gnm, wantsFace: () => me.reading, onStatus(s) { status = s; showHint(); },
  onAct(act) { if (act && !seen) wave = now(); seen = act; if (!act) acted = limbs = null; },      // 다시 보이면 손을 흔든다
  onPoints(points, stamp) { acted = gnmFace.read(points, stamp) || acted; },
  onFace(_, stamp, s) { if (!byGnm()) acted = face.read(s, ratio(), stamp) || acted; if (me.reading) me.see(s, stamp); },
  onBody(pose, hands) { limbs = pose && mirrorBody(pose, hands, ratio()); },
});
const face = createFace(), gnmFace = createGnmFace(), body = createBody(), ratio = () => $('webcam').videoWidth / $('webcam').videoHeight || 4 / 3;
const me = createMe({
  video: $('webcam'), loadSegmenter: tracker.loadSegmenter,
  onRead({ state, count, kept }) {
    readText = READ[state] ? `${READ[state]} (${count}/${SHOTS})` : '';
    if (state === 'done') { show('mine'); say(kept ? '다 쟀어요. 이제 표정을 지으면 따라 해요' : '다 쟀어요. 저장이 막혀 있어서 창을 닫으면 잊어요'); }
    if (state === 'stuck') say('정면 얼굴을 다 재지 못했어요. 밝은 곳에서 정면을 보고 다시 눌러 주세요');
    if (state === 'broken') say('얼굴을 재지 못했어요. "상태 복사"를 눌러 알려 주세요');
    panel(); showHint();
  },
});

function show(k) { which = k; for (const n of LOOKS) press(n, n === k); try { cast?.(); stageError = ''; } catch (error) { console.warn(error); stageError = String(error?.message || error); } panel(); showHint(); }
function panel() {
  const busy = me.reading || !!readText; $('read').textContent = busy ? '그만 읽기' : me.look ? '내 모습 다시 읽기' : '내 모습 읽기';
  // 나를 읽는 단추는 방의 "나"에 하나만 둔다. 읽은 숫자는 같은 브라우저에서 함께 쓴다. 파일로 내려받아 연 판에는 방이 없어서 여기서 읽는다
  $('read').hidden = which !== 'mine' || atRoom; $('go_read').hidden = which !== 'mine' || !atRoom;
  $('knobs').hidden = which !== 'mine' || !me.look || busy;
  const w = me.wish; for (const k of ['hair', 'bangs', 'dye', 'amount', 'tone']) $('k_' + k).value = String(w[k]); $('k_glasses').value = w.glasses ? '1' : '';
}
for (const k of ['hair', 'bangs', 'dye', 'glasses', 'amount', 'tone']) $('k_' + k).onchange = () => { const v = $('k_' + k).value; me.set({ [k]: k === 'glasses' ? !!v : k === 'amount' || k === 'tone' ? Number(v) : v }); show('mine'); };
for (const k of LOOKS) $(k).onclick = () => show(k);
$('blend').onclick = async () => { try { model ||= await loadFace(); show('blend'); } catch (error) { console.warn(error); stageError = String(error?.message || error); say('블렌더 얼굴을 열지 못했어요. "상태 복사"를 눌러 알려 주세요'); } };
$('whole').onclick = () => { view = view === 'face' ? 'full' : 'face'; $('whole').textContent = view === 'face' ? '온몸 보기' : '얼굴 보기'; reframe?.(); };
$('center').onclick = () => { tracker.recenter(); face.recenter(); gnmFace.recenter(); say('편안한 표정으로 1초만 정면을 봐 주세요'); };
$('arms').onclick = () => { const on = $('arms').getAttribute('aria-pressed') !== 'true'; press('arms', on); tracker.setArms(on); };
if (gnm) { $('gnm').hidden = false; tracker.setGnm(true); }
$('gnm').onclick = () => { const on = $('gnm').getAttribute('aria-pressed') !== 'true'; press('gnm', on); tracker.setGnm(on); acted = null; say(on ? '얼굴을 GNM으로 읽어요' : '얼굴을 원래 방법(MediaPipe)으로 읽어요'); };
$('erase').onclick = () => { me.forget(); show('chick'); say('읽은 얼굴 숫자를 지웠어요'); };

function setCam(on) { camOn = on; $('cam').textContent = on ? '웹캠 끄기' : '웹캠 켜기'; press('cam', on); $('webcam').hidden = !on; $('center').hidden = $('arms').hidden = !on; face.recenter(); gnmFace.recenter(); if (!on) { me.cancel(); readText = ''; seen = acted = limbs = null; } panel(); showHint(); }
function openCam() { setCam(true); return tracker.start().then(() => true, (error) => { console.warn(error); setCam(false); return false; }); }
$('cam').onclick = () => { if (camOn) { tracker.stop(); setCam(false); } else openCam(); };
$('read').onclick = async () => {
  if (me.reading || readText) { me.cancel(); readText = ''; panel(); showHint(); return; }
  if (!camOn && !(await openCam())) return;
  readText = READ.load; panel(); showHint();
  const ok = await me.ready().then(() => true, (error) => { console.warn(error); return false; });
  if (!readText || !camOn) return;           // 받는 동안 그만뒀다
  readText = ''; if (ok) me.start(); else { say('도구를 받지 못했어요. 인터넷을 확인하고 다시 눌러 주세요'); panel(); }
};

// 새로 온 값으로 조금씩 다가간다. 눈은 빠르게, 나머지는 부드럽게
let calm = null;
function soften(want, dt) {
  const mix = (a, b, k) => (typeof b === 'number' ? a + (b - a) * k : Array.isArray(b) ? b.map((v, i) => mix(a[i], v, k)) : Object.fromEntries(Object.keys(b).map((key) => [key, mix(a[key], b[key], k)])));
  const quick = 1 - Math.exp(-dt / 0.03), soft = 1 - Math.exp(-dt / 0.07); calm ||= want;
  calm = Object.fromEntries(Object.keys(want).map((key) => [key, mix(calm[key], want[key], key === 'L' || key === 'R' || key === 'gap' ? quick : soft)])); return calm;
}
const REST = { ...SMILE, gap: 0, shift: 0, pucker: 0, L: { open: 1, squint: 0 }, R: { open: 1, squint: 0 }, bL: { y: 0, tilt: 0 }, bR: { y: 0, tilt: 0 }, gx: 0, gy: 0 };
// 무표정은 살짝 웃는 얼굴로 보이게, 잰 값에 기본 표정을 조금 섞는다
const lively = (a) => ({ ...a, sl: a.sl + 0.25 * (1 - cl(a.pucker * 2, 0, 1)), sr: a.sr + 0.25 * (1 - cl(a.pucker * 2, 0, 1)), cornerL: a.cornerL + 1.2, cornerR: a.cornerR + 1.2 });
const HELLO = (t) => ({ armL: { up: [0.55, -0.70, 0.45], fore: [0.12 + 0.35 * Math.sin(t * 13), 0.95, 0.28], palm: [0, 0, 1], curl: [0.08, 0.04, 0.03, 0.04, 0.07], spread: 0.8 } });
const idle = (t) => { const k = t % 3.6 < 0.17 ? 0 : 1; return { ...REST, head: [0, 0.07 * Math.sin(t * 0.7), 0.045 * Math.sin(t * 1.1)], L: { open: k, squint: 0 }, R: { open: k, squint: 0 } }; };

const scene = {
  meta: { size: [720, 720], fps: 12, seconds: 600, loop: true, still: 0, light: 'studio', set: { backdrop: 0x9cc4d0, size: 16 }, lens: { blur: 0, vignette: 0, grain: 0 } },
  build(ctx) {
    const { THREE, scene: world } = ctx; light(ctx); let who = null, aspect = ctx.aspect; const spin = new THREE.Group(); world.add(spin);
    reframe = () => ctx.kit.frame(ctx.camera, aspect, VIEWS[view]);
    cast = () => {
      restful = false; settled = 0;
      const look = which === 'chick' ? CHICK : which === 'blend' ? blender(model) : which === 'mine' ? mine(me.look || {}, me.wish, { plan, NORMAL }) : {}, next = makeHero({ THREE, kit: ctx.kit, look, fine: 0.65 });
      next.root.scale.setScalar(4); next.root.position.y = -next.FLOOR * 4; next.update(SMILE);
      if (who) { spin.remove(who.root); who.root.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); }
      who = next; spin.add(who.root);
    };
    cast(); reframe();
    return { resize(a) { aspect = a; reframe(); }, update(t) {
      const dt = 1 / 12, on = camOn && seen, h = seen?.head || {}; spin.rotation.y = turned;
      const want = on ? limbs || (now() - wave < 1600 ? HELLO(t) : null) : null, still = !want && restful; restful = !want && (restful || ++settled > 12); if (want) settled = 0;
      const limb = body.step(want, dt), b = limb.body; b.lift = on ? (seen.lift || 0) * 0.12 : 0;
      // 웹캠이 잰 고개는 화면 기준이라, 몸이 돌고 기운 만큼은 뺀다
      const A = soften(on ? { ...REST, ...(acted ? lively(acted) : {}), head: [(h.nod || 0) - b.bow * 0.5, (h.turn || 0) - b.twist * 0.75, (h.tilt || 0) + b.lean * 0.6] } : idle(t), dt);
      who.update({ ...A, ...limb }, dt, still);      // 팔이 쉬고 있으면 소매를 다시 놓지 않는다
    } };
  },
};
let drag = null, settled = 0, restful = false; const canvas = $('clay');
canvas.addEventListener('pointerdown', (e) => { drag = [e.clientX, turned]; canvas.setPointerCapture?.(e.pointerId); });
canvas.addEventListener('pointermove', (e) => { if (drag) turned = cl(drag[1] + (e.clientX - drag[0]) * 0.008, -3.2, 3.2); });
for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, () => { drag = null; });

export const report = () => ['3D 병아리 상태', `단계: ${status}`, `모습: ${which}`, `얼굴 읽기: ${me.info.state}, ${me.look ? '읽음' : '안 읽음'}`, `1초에 읽는 횟수: ${tracker.info.fps.toFixed(1)}`, ...(gnm ? [`GNM: ${gnmMode}, ${tracker.info.gnm ? gnm.info.state : '안 씀'}, 한 장에 ${gnm.info.ms.toFixed(0)}ms ${gnm.info.error}`] : []), `한 번 읽는 시간: ${tracker.info.cost.toFixed(0)}ms (${tracker.info.delegate || '아직'})`, `팔: ${tracker.info.arms ? '켜짐' : '꺼짐'} ${tracker.info.armsOff}`, `손가락: ${tracker.info.fingers ? '켜짐' : '꺼짐'} ${tracker.info.fingersOff}`, `손: ${limbs ? ['armR', 'armL'].map((k) => (limbs[k]?.touch ? '보임' : limbs[k] ? '팔만 보임' : '안 보임')).join(', ') : '아직'}`, `머리색: ${!me.look ? '안 읽음' : me.wish.dye !== 'auto' ? '직접 고름' : me.look.hairDeep ? '새로 읽음' : '예전에 읽은 값'}`, `그림 품질: ${stage ? stage.quality().toFixed(2) : '못 띄움'}`, `오류: ${stageError || tracker.info.error || me.info.error || '없음'}`, `주소 방식: ${location.protocol}`, `브라우저: ${navigator.userAgent}`].join('\n');
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(report()); $('copy').textContent = '복사했어요'; } catch { prompt('아래 글을 복사해 주세요', report()); } setTimeout(() => { $('copy').textContent = '상태 복사'; }, 1500); };
setInterval(() => { showHint(); if (!tracker.info.arms && tracker.info.armsOff) press('arms', false); }, 1000);
show('chick'); wayBack($('back'), () => { atRoom = true; panel(); showHint(); });
export const ready = mountStage({ scene, canvas, note: $('note'), pixelRatio: 1.5, maxPixels: 9e5 }).then((s) => { stage = s; s.play(); return s; })
  .catch((error) => { console.warn(error); stageError = String(error?.message || error); $('note').textContent = '3D 화면을 띄우지 못했어요. 브라우저 설정의 "그래픽 가속 사용"을 켜고 다시 열어 주세요'; });
