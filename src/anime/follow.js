/*
 * 웹캠에서 읽은 표정, 고개, 몸통, 팔, 손가락, 다리를 캐릭터의 연기 값으로 바꾼다. 캐릭터 화면(/anime)과 방 화면(/room)이 함께 쓴다.
 * 읽는 방법은 3D 병아리와 같다: 얼굴은 GNM(서버를 켰을 때) 또는 MediaPipe, 몸과 손가락은 MediaPipe. 한 사람 몫의 셈은 actor.js 에 있고, 두 사람 보기에서는 그것을 한 벌 더 쓴다.
 */
import { createTracker } from '../tracker.js'; import { smooth, solve } from '../solve.js'; import { createActor } from './actor.js';

export { HINTS } from '../hints.js';

/** 두 사람 보기를 켰을 때만 상태 복사에 넣는 줄: 사람마다 1초에 몇 번 읽는지 */
function crowdLine({ info, crowd }) {
  if (!info.people) return []; const n = (v) => (v || 0).toFixed(1);
  return [`두 사람 보기: ${info.people}${crowd ? `, 지금 ${crowd.people.filter((p) => p.id).length}명${crowd.people.filter((p) => p.id).map((p) => ` (${p.id}번 얼굴 ${n(p.rate?.face)}번, 몸 ${n(p.rate?.body)}번/초)`).join('')}, 찾기 ${crowd.info.find.toFixed(0)}ms, 겹침 ${crowd.badges.info.mixed}번, 번호 되돌리기 ${crowd.badges.info.traded}번, 얼굴과 몸 짝 안 맞음 ${crowd.info.parted}번` : ''}`];
}

/** camera: 웹캠 크기(size)와 읽는 간격(every)을 바꿀 때 넣는다. onFace(얼굴 점, 시각, 읽은 것 전부): 얼굴을 읽을 때마다 불린다. 내 모습 읽기와 내 3D 얼굴이 쓴다 */
export function createFollower({ video, gnm = null, gnmMode = '', onStatus = () => {}, wantsFace = () => false, onFace = () => {}, onBody: seeBody = null, camera = {} }) {
  let on = false, big = true; const tells = [], byGnm = () => !!gnm && tracker.info.gnm && gnm.info.state === '켜짐', ratio = () => video.videoWidth / video.videoHeight || 4 / 3;
  const me = createActor({ ratio, on: () => on, byGnm, big: () => big }), friend = createActor({ ratio, big: () => big });
  const tracker = createTracker({
    ...camera, video, fingers: true, gnm, wantsFace, onStatus, bodyAlone: true, onAct: me.see,
    onPeople(people) { for (const tell of tells) tell(people); }, onFirst() { me.renew(); }, onSecond: meet,
    onPoints: me.points, onFace(points, stamp, s) { onFace(points, stamp, s); if (!byGnm()) me.face(s, stamp); },
    onBody(pose, hands, dt) { seeBody?.(pose); me.body(pose, hands, dt); },
  });
  /** 2번을 읽을 때마다 1번과 똑같은 셈을 한 벌 더 돌린다. 손가락은 읽지 않는다. got 이 null 이면 2번이 나갔다 */
  let memory = {}, act = null, pose = null, misses = 0;
  function meet(got, stamp) {
    if (!got || got.fresh) { memory = {}; act = pose = null; misses = 0; if (got) friend.renew(); else { friend.leave(); return; } }
    if (!tracker.info.arms) pose = null; else if (got.pose !== undefined) pose = got.pose;
    const next = solve(got.face, pose, memory, got.dt, ratio()); if (next.found || pose) { act = smooth(act, next, got.dt); misses = 0; } else if (++misses > 3) act = null;
    friend.see(act, next.found); if (!act) return; if (got.face) friend.face(got.face, stamp); friend.body(pose, [], got.dt);
  }
  return {
    tracker, get on() { return on; }, get big() { return big; }, set big(v) { big = v; }, get faced() { return !!(on && me.seen && me.faced); }, get legs() { return me.torso.step(0).legs.on; },
    /** 지난 시간만큼 움직인 연기 값. friend 는 2번의 것 */
    act: me.act, friend: friend.act,
    set(value) { on = value; me.recenter(); if (!on) me.leave(); },
    recenter() { tracker.recenter(); me.recenter(); },
    setArms(value) { tracker.setArms(value); if (!value) this.dropArms(); },
    setGnm(value) { tracker.setGnm(value); me.forget(); },
    /** 두 사람 보기를 켰을 때, 누가 어디 있는지 바뀔 때마다 부를 것을 더한다 */
    onPeople(tell) { tells.push(tell); },
    dropArms: me.dropArms,
    /** 상태 복사에 넣는 줄 */
    lines() { const t = me.torso.step(0); return [`1초에 읽는 횟수: ${tracker.info.fps.toFixed(1)}, 한 번에 ${tracker.info.cost.toFixed(0)}ms`, ...(gnm ? [`GNM: ${gnmMode}, ${tracker.info.gnm ? gnm.info.state : '안 씀'}, 한 장에 ${gnm.info.ms.toFixed(0)}ms ${gnm.info.error}`] : []), `몸: ${['lean', 'bow', 'twist', 'shrug'].map((k) => t[k].toFixed(2)).join(' ')}, 다리 ${t.legs.on > 0.5 ? '보임' : '안 보임'}, 얼굴 ${me.faced ? '찾음' : '못 찾음'}`, `팔: ${tracker.info.arms ? '켜짐' : tracker.info.armsOff || '꺼짐'}, 손가락: ${tracker.info.fingers ? '켜짐' : tracker.info.fingersOff || '꺼짐'}`, ...crowdLine(tracker)]; },
  };
}
