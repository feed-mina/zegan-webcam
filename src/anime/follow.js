/*
 * 웹캠에서 읽은 표정, 고개, 팔, 손가락을 캐릭터의 연기 값으로 바꾼다. 캐릭터 화면(/anime)과 방 화면(/room)이 함께 쓴다.
 * 읽는 방법은 3D 병아리와 같다: 얼굴은 GNM(서버를 켰을 때) 또는 MediaPipe, 팔과 손가락은 MediaPipe.
 */
import { createTracker } from '../tracker.js'; import { createFace } from '../soft/face.js'; import { createGnmFace } from '../soft/gnm-face.js'; import { createBody, mirrorBody } from '../soft/body.js';
import { sure } from './drive.js';

/** 카메라 상태마다 보여 줄 안내 */
export const HINTS = {
  asking: '브라우저가 카메라를 써도 되는지 물으면 "허용"을 눌러 주세요', loading: '얼굴 읽는 프로그램을 받는 중이에요. 처음에는 조금 걸려요', calibrating: '정면을 보고 1초만 가만히 있어 주세요',
  tracking: '웃고, 윙크하고, 손을 흔들어 보세요', lost: '얼굴이 안 보여요. 카메라 앞으로 와 주세요', denied: '카메라가 막혀 있어요. 주소창 왼쪽 아이콘을 눌러 카메라를 허용한 뒤 다시 눌러 주세요',
  nocamera: '카메라를 찾지 못했어요. 웹캠이 연결돼 있는지 봐 주세요', busy: '다른 프로그램이 카메라를 쓰고 있어요. 줌 같은 프로그램을 닫고 다시 눌러 주세요', offline: '얼굴 읽는 프로그램을 시작하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요', unsupported: '이 브라우저는 카메라를 쓸 수 없어요. 크롬이나 엣지로 열어 주세요',
};

const eye = (open) => ({ open, squint: 0 }), REST = { gap: 0, width: 0, pucker: 0, sl: 0.1, sr: 0.1, L: eye(1), R: eye(1), bL: { y: 0, tilt: 0 }, bR: { y: 0, tilt: 0 }, gx: 0, gy: 0, head: [0, 0, 0] };
/** 웹캠이 꺼져 있을 때: 숨 쉬듯 조금씩 움직이고 가끔 깜빡인다 */
const idle = (t) => { const k = eye(t % 3.7 < 0.14 ? 0 : 1); return { ...REST, L: k, R: k, head: [0.02 * Math.sin(t * 0.9), 0.07 * Math.sin(t * 0.6), 0.035 * Math.sin(t * 0.8)] }; };

export function createFollower({ video, gnm = null, gnmMode = '', onStatus = () => {} }) {
  let on = false, seen = null, acted = null, limbs = null, clock = 0, calm = null;
  const byGnm = () => !!gnm && tracker.info.gnm && gnm.info.state === '켜짐', ratio = () => video.videoWidth / video.videoHeight || 4 / 3;
  const face = createFace(), gnmFace = createGnmFace(), body = createBody();
  const tracker = createTracker({
    video, fingers: true, gnm, onStatus, onAct(act) { seen = act; if (!act) acted = limbs = null; },
    onPoints(points, stamp) { acted = gnmFace.read(points, stamp) || acted; }, onFace(_, stamp, s) { if (!byGnm()) acted = face.read(s, ratio(), stamp) || acted; }, onBody(pose, hands) { limbs = pose && sure(mirrorBody(pose, hands, ratio()), pose.landmarks); },
  });
  // 새 값으로 조금씩 다가간다. 화면이 느려져도 같은 빠르기가 되게 지난 시간으로 계산한다
  function soften(want, dt) {
    const mix = (a, b, k) => (typeof b === 'number' ? a + (b - a) * k : Array.isArray(b) ? b.map((v, i) => mix(a[i], v, k)) : Object.fromEntries(Object.keys(b).map((key) => [key, mix(a[key], b[key], k)])));
    const quick = 1 - Math.exp(-dt / 0.035), soft = 1 - Math.exp(-dt / 0.08); calm ||= want; calm = Object.fromEntries(Object.keys(REST).map((key) => [key, mix(calm[key], want[key], key === 'L' || key === 'R' || key === 'gap' ? quick : soft)])); return calm;
  }
  return {
    tracker, get on() { return on; },
    /** 지난 시간만큼 움직인 연기 값 */
    act(dt) {
      clock += dt; const live = on && seen, h = seen?.head || {}, limb = body.step(live ? limbs : null, dt), b = limb.body;
      const want = live ? { ...REST, ...(acted || {}), head: [(h.nod || 0) - b.bow * 0.5, (h.turn || 0) - b.twist * 0.75, (h.tilt || 0) + b.lean * 0.6] } : idle(clock);
      return { value: { ...soften(want, dt), ...limb }, gaze: live && !byGnm() };
    },
    set(value) { on = value; face.recenter(); gnmFace.recenter(); if (!on) seen = acted = limbs = null; },
    recenter() { tracker.recenter(); face.recenter(); gnmFace.recenter(); },
    setArms(value) { tracker.setArms(value); if (!value) limbs = null; },
    setGnm(value) { tracker.setGnm(value); acted = null; },
    dropArms() { limbs = null; },
    /** 상태 복사에 넣는 줄 */
    lines: () => [`1초에 읽는 횟수: ${tracker.info.fps.toFixed(1)}, 한 번에 ${tracker.info.cost.toFixed(0)}ms`, ...(gnm ? [`GNM: ${gnmMode}, ${tracker.info.gnm ? gnm.info.state : '안 씀'}, 한 장에 ${gnm.info.ms.toFixed(0)}ms ${gnm.info.error}`] : []), `팔: ${tracker.info.arms ? '켜짐' : tracker.info.armsOff || '꺼짐'}, 손가락: ${tracker.info.fingers ? '켜짐' : tracker.info.fingersOff || '꺼짐'}`],
  };
}
