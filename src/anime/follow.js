/*
 * 웹캠에서 읽은 표정, 고개, 몸통, 팔, 손가락, 다리를 캐릭터의 연기 값으로 바꾼다. 캐릭터 화면(/anime)과 방 화면(/room)이 함께 쓴다.
 * 읽는 방법은 3D 병아리와 같다: 얼굴은 GNM(서버를 켰을 때) 또는 MediaPipe, 몸과 손가락은 MediaPipe.
 */
import { createTracker } from '../tracker.js'; import { createFace } from '../soft/face.js'; import { createGnmFace } from '../soft/gnm-face.js'; import { createBody, mirrorBody } from '../soft/body.js';
import { sure } from './drive.js'; import { createTorso } from './torso.js';

export { HINTS } from '../hints.js';

/** 두 사람 보기를 켰을 때만 상태 복사에 넣는 줄: 사람마다 1초에 몇 번 읽는지 */
function crowdLine({ info, crowd }) {
  if (!info.people) return []; const n = (v) => (v || 0).toFixed(1);
  return [`두 사람 보기: ${info.people}${crowd ? `, 지금 ${crowd.people.filter((p) => p.id).length}명${crowd.people.filter((p) => p.id).map((p) => ` (${p.id}번 얼굴 ${n(p.rate?.face)}번, 몸 ${n(p.rate?.body)}번/초)`).join('')}, 찾기 ${crowd.info.find.toFixed(0)}ms, 겹침 ${crowd.badges.info.mixed}번, 번호 되돌리기 ${crowd.badges.info.traded}번, 얼굴과 몸 짝 안 맞음 ${crowd.info.parted}번` : ''}`];
}

const eye = (open) => ({ open, squint: 0 }), REST = { gap: 0, width: 0, shift: 0, pucker: 0, cornerL: 0, cornerR: 0, cL: [0, 0, 0], cR: [0, 0, 0], sl: 0.1, sr: 0.1, L: eye(1), R: eye(1), bL: { y: 0, tilt: 0 }, bR: { y: 0, tilt: 0 }, gx: 0, gy: 0, head: [0, 0, 0] };
/** 웹캠이 꺼져 있을 때: 숨 쉬듯 조금씩 움직이고 가끔 깜빡인다 */
const idle = (t) => { const k = eye(t % 3.7 < 0.14 ? 0 : 1); return { ...REST, L: k, R: k, head: [0.02 * Math.sin(t * 0.9), 0.07 * Math.sin(t * 0.6), 0.035 * Math.sin(t * 0.8)] }; };

/** camera: 웹캠 크기(size)와 읽는 간격(every)을 바꿀 때 넣는다. onFace(얼굴 점, 시각, 읽은 것 전부): 얼굴을 읽을 때마다 불린다. 내 모습 읽기와 내 3D 얼굴이 쓴다 */
export function createFollower({ video, gnm = null, gnmMode = '', onStatus = () => {}, wantsFace = () => false, onFace = () => {}, onBody: seeBody = null, camera = {} }) {
  let on = false, seen = null, acted = null, limbs = null, clock = 0, calm = null, faced = false, lastPose = null, wait = 0, big = true, seePeople = () => {};
  const byGnm = () => !!gnm && tracker.info.gnm && gnm.info.state === '켜짐', ratio = () => video.videoWidth / video.videoHeight || 4 / 3;
  const face = createFace(), gnmFace = createGnmFace(), body = createBody(), torso = createTorso();
  const tracker = createTracker({
    ...camera, video, fingers: true, gnm, wantsFace, onStatus, bodyAlone: true, onAct(act, found) { seen = act; faced = found ?? !!act; if (!act) { acted = limbs = null; torso.lose(); } },
    onPeople: (people) => seePeople(people), onFirst() { acted = limbs = null; face.recenter(); gnmFace.recenter(); torso.recenter(); },
    onPoints(points, stamp) { acted = gnmFace.read(points, stamp) || acted; }, onFace(points, stamp, s) { onFace(points, stamp, s); if (!byGnm()) acted = face.read(s, ratio(), stamp) || acted; },
    onBody(pose, hands, dt) { seeBody?.(pose); limbs = pose && sure(mirrorBody(pose, hands, ratio()), pose.landmarks); if (pose === lastPose) wait += dt; else { torso.see(pose, ratio(), Math.min(0.3, wait + dt)); wait = 0; lastPose = pose; } },
  });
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
  return {
    tracker, get on() { return on; }, get big() { return big; }, set big(v) { big = v; }, get faced() { return !!(on && seen && faced); }, get legs() { return torso.step(0).legs.on; },
    /** 지난 시간만큼 움직인 연기 값 */
    act(dt) {
      clock += dt; const live = on && seen, h = seen?.head || {}, limb = body.step(live ? limbs : null, dt), t = torso.step(dt), far = live && !faced && t.head;      // 얼굴이 작아 못 찾으면 코와 귀 자리로 고개를 짐작한다
      const head = far ? [far.nod, far.turn, far.tilt] : [h.nod || 0, h.turn || 0, h.tilt || 0], want = live ? { ...REST, ...((faced && acted) || {}), head } : idle(clock), sway = live ? 0 : 1;
      const { legs, ...trunk } = t, idleTrunk = { ...trunk, lean: trunk.lean + sway * 0.022 * Math.sin(clock * 0.55), twist: trunk.twist + sway * 0.05 * Math.sin(clock * 0.4) };
      return { value: boost({ ...soften(want, dt), ...limb, torso: idleTrunk, legs, breath: clock * 1.6 }), gaze: live && !byGnm() };
    },
    set(value) { on = value; face.recenter(); gnmFace.recenter(); torso.recenter(); if (!on) { seen = acted = limbs = lastPose = null; torso.lose(); } },
    recenter() { tracker.recenter(); face.recenter(); gnmFace.recenter(); torso.recenter(); },
    setArms(value) { tracker.setArms(value); if (!value) this.dropArms(); },
    setGnm(value) { tracker.setGnm(value); acted = null; },
    /** 두 사람 보기를 켰을 때, 누가 어디 있는지 바뀔 때마다 부를 것을 정한다 */
    onPeople(tell) { seePeople = tell; },
    dropArms() { limbs = lastPose = null; torso.lose(); },
    /** 상태 복사에 넣는 줄 */
    lines: () => [`1초에 읽는 횟수: ${tracker.info.fps.toFixed(1)}, 한 번에 ${tracker.info.cost.toFixed(0)}ms`, ...(gnm ? [`GNM: ${gnmMode}, ${tracker.info.gnm ? gnm.info.state : '안 씀'}, 한 장에 ${gnm.info.ms.toFixed(0)}ms ${gnm.info.error}`] : []), `몸: ${['lean', 'bow', 'twist', 'shrug'].map((k) => torso.step(0)[k].toFixed(2)).join(' ')}, 다리 ${torso.step(0).legs.on > 0.5 ? '보임' : '안 보임'}, 얼굴 ${faced ? '찾음' : '못 찾음'}`, `팔: ${tracker.info.arms ? '켜짐' : tracker.info.armsOff || '꺼짐'}, 손가락: ${tracker.info.fingers ? '켜짐' : tracker.info.fingersOff || '꺼짐'}`, ...crowdLine(tracker)],
  };
}
