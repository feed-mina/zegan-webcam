/*
 * 한 사람의 연기: 웹캠에서 읽은 표정, 고개, 몸통, 팔, 손가락, 다리를 떨림 없이 이어지는 연기 값으로 바꾼다. 캐릭터 하나에 하나씩 쓴다.
 * 누구를 읽을지, 언제 읽을지는 follow.js 가 정한다.
 */
import { createFace } from '../soft/face.js'; import { createGnmFace } from '../soft/gnm-face.js'; import { createBody, mirrorBody } from '../soft/body.js'; import { sure } from './drive.js'; import { createTorso } from './torso.js';

const eye = (open) => ({ open, squint: 0 }), REST = { gap: 0, width: 0, shift: 0, pucker: 0, cornerL: 0, cornerR: 0, cL: [0, 0, 0], cR: [0, 0, 0], sl: 0.1, sr: 0.1, L: eye(1), R: eye(1), bL: { y: 0, tilt: 0 }, bR: { y: 0, tilt: 0 }, gx: 0, gy: 0, head: [0, 0, 0] };
/** 웹캠이 꺼져 있을 때: 숨 쉬듯 조금씩 움직이고 가끔 깜빡인다 */
const idle = (t) => { const k = eye(t % 3.7 < 0.14 ? 0 : 1); return { ...REST, L: k, R: k, head: [0.02 * Math.sin(t * 0.9), 0.07 * Math.sin(t * 0.6), 0.035 * Math.sin(t * 0.8)] }; };

/** ratio(): 웹캠 그림의 가로세로 비. on(): 지금 읽는 중인지. byGnm(): 얼굴을 GNM 서버가 읽는지 (눈동자를 못 잰다). big(): 크게 움직일지 */
export function createActor({ ratio, on = () => true, byGnm = () => false, big = () => true }) {
  let seen = null, acted = null, limbs = null, clock = 0, calm = null, faced = false, lastPose = null, wait = 0;
  const face = createFace(), gnmFace = createGnmFace(), body = createBody(), torso = createTorso();
  // 새 값으로 조금씩 다가간다. 화면이 느려져도 같은 빠르기가 되게 지난 시간으로 계산한다
  function soften(want, dt) {
    const mix = (a, b, k) => (typeof b === 'number' ? a + (b - a) * k : Array.isArray(b) ? b.map((v, i) => mix(a[i], v, k)) : Object.fromEntries(Object.keys(b).map((key) => [key, mix(a[key], b[key], k)])));
    const quick = 1 - Math.exp(-dt / 0.035), soft = 1 - Math.exp(-dt / 0.08); calm ||= want; calm = Object.fromEntries(Object.keys(REST).map((key) => [key, mix(calm[key], want[key], key === 'L' || key === 'R' || key === 'gap' ? quick : soft)])); return calm;
  }
  const turn = (v, most) => Math.max(-most, Math.min(most, v));
  /** 크게 움직이기: 몸통과 표정을 잰 것보다 키운다. 팔과 다리는 방향이 틀어지지 않게 그대로 둔다 */
  function boost(value) {
    if (!big()) return value; const t = value.torso, up = (e) => ({ ...e, y: e.y * 1.35 });
    return { ...value, sl: value.sl * 1.25, sr: value.sr * 1.25, cornerL: value.cornerL * 1.4, cornerR: value.cornerR * 1.4, shift: value.shift * 1.4, width: value.width * 1.3, gap: value.gap * 1.15, bL: up(value.bL), bR: up(value.bR), torso: { ...t, lean: turn(t.lean * 1.35, 0.6), twist: turn(t.twist * 1.2, 0.8), bow: turn(t.bow * 1.35, 0.7) } };
  }
  return {
    torso, get faced() { return faced; }, get seen() { return seen; },
    /** 고개와 몸을 읽을 때마다 (tracker 의 onAct). null 이면 놓쳤다 */
    see(act, found) { seen = act; faced = found ?? !!act; if (!act) { acted = limbs = null; torso.lose(); } },
    /** 얼굴을 읽을 때마다: GNM 이 읽은 점, MediaPipe 가 읽은 것 */
    points(points, stamp) { acted = gnmFace.read(points, stamp) || acted; }, face(s, stamp) { acted = face.read(s, ratio(), stamp) || acted; },
    body(pose, hands, dt) { limbs = pose && sure(mirrorBody(pose, hands, ratio()), pose.landmarks); if (pose === lastPose) wait += dt; else { torso.see(pose, ratio(), Math.min(0.3, wait + dt)); wait = 0; lastPose = pose; } },
    /** 지금 얼굴과 몸을 새 기준으로 삼는다 */
    recenter() { face.recenter(); gnmFace.recenter(); torso.recenter(); },
    /** 표정만 잊는다 (얼굴을 읽는 쪽이 바뀔 때), 팔만 내린다, 사람이 바뀌었으니 처음부터 */
    forget() { acted = null; }, dropArms() { limbs = lastPose = null; torso.lose(); }, renew() { acted = limbs = null; this.recenter(); },
    leave() { seen = acted = limbs = lastPose = null; torso.lose(); },
    /** 지난 시간만큼 움직인 연기 값 */
    act(dt) {
      clock += dt; const live = on() && seen, h = seen?.head || {}, limb = body.step(live ? limbs : null, dt), t = torso.step(dt), far = live && !faced && t.head;      // 얼굴이 작아 못 찾으면 코와 귀 자리로 고개를 짐작한다
      const head = far ? [far.nod, far.turn, far.tilt] : [h.nod || 0, h.turn || 0, h.tilt || 0], want = live ? { ...REST, ...((faced && acted) || {}), head } : idle(clock), sway = live ? 0 : 1;
      const { legs, ...trunk } = t, idleTrunk = { ...trunk, lean: trunk.lean + sway * 0.022 * Math.sin(clock * 0.55), twist: trunk.twist + sway * 0.05 * Math.sin(clock * 0.4) };
      return { value: boost({ ...soften(want, dt), ...limb, torso: idleTrunk, legs, breath: clock * 1.6 }), gaze: !!live && !byGnm() };
    },
  };
}
