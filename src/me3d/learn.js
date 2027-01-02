/* 얼굴형을 재는 1~2초: 정면이고 편안한 얼굴만 골라 모은다. 방 화면의 "내 모습 읽기"가 쓴다. */
import { facing } from './twin.js';
export const MODEL = 'https://raw.githubusercontent.com/xrblocks/assets-gnm/35ab2adcfd38ebc8741b89c8fa96b19e39076cf8/gnm_head_web.bin', SHOTS = 14;
const strain = (b) => (b.jawOpen || 0) * 2 + Math.max(b.mouthSmileLeft || 0, b.mouthSmileRight || 0) + Math.max(b.eyeBlinkLeft || 0, b.eyeBlinkRight || 0) + (b.mouthPucker || 0) * 0.5 + (b.browInnerUp || 0) * 0.5;

const FIRM = [1, 6, 33, 263, 61, 291, 152, 10, 234, 454, 105, 334];
/** 바로 앞 장면에서 얼굴이 움직인 정도(얼굴 너비를 1로). 움직이는 동안 찍으면 얼굴 점과 사진이 어긋나서 눈썹이나 입이 딴 데 붙는다 */
export const moved = (a, b) => (!a ? 1 : FIRM.reduce((s, i) => s + Math.hypot(a[i].x - b[i].x, a[i].y - b[i].y), 0) / FIRM.length / (Math.abs(b[454].x - b[234].x) || 1));

/** 지금 얼굴에 해 줄 말. 괜찮으면 빈 글. late 면 완벽하지 않아도 받는다 */
export function advice(landmarks, blend, aspect, late = false) {
  const f = facing(landmarks, aspect); return f.wide < 0.13 ? '조금 더 가까이 와 주세요' : late ? '' : f.side > 0.09 ? '카메라를 정면으로 봐 주세요' : f.tilt > 0.14 ? '고개를 똑바로 세워 주세요' : strain(blend) > 0.6 ? '입을 다물고 편안한 표정을 지어 주세요' : '';
}
export function createLearner(video) {
  let shots = [], best = null, since = 0, wait = '', last = null;
  return {
    reset() { shots = []; best = null; since = 0; wait = ''; last = null; },
    get text() { return wait || `그대로 정면을 봐 주세요 ${Math.min(100, Math.round(shots.length / SHOTS * 100))}%`; },
    /** 얼마나 모았나 (0~1), 그리고 지금 해 줄 말(없으면 ''). 다른 것과 함께 잴 때 하나로 합쳐 알려 준다 */
    get part() { return Math.min(1, shots.length / SHOTS); }, get wait() { return wait; },
    /** 다 모으면 { shots, landmarks, canvas }(가장 편안한 한 장)를, 아직이면 null 을 돌려준다 */
    see(landmarks, stamp, blend, aspect) {
      since ||= stamp; wait = advice(landmarks, blend, aspect, stamp - since > 9000); const shake = moved(last, landmarks); last = landmarks.map(({ x, y }) => ({ x, y })); if (!wait && shake > (stamp - since > 9000 ? 0.05 : 0.02)) wait = '잠깐만 가만히 있어 주세요'; if (wait) return null;
      const f = facing(landmarks, aspect), copy = landmarks.map(({ x, y, z }) => ({ x, y, z })), score = strain(blend) + f.side * 4 + f.tilt + shake * 20; shots.push({ copy, score });
      if (!best || score < best.score) { const canvas = document.createElement('canvas'); canvas.width = video.videoWidth; canvas.height = video.videoHeight; canvas.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0); best = { score, landmarks: copy, canvas }; }
      if (shots.length < SHOTS) return null; const done = { shots: shots.sort((a, b) => a.score - b.score).slice(0, Math.ceil(SHOTS * 0.6)).map((s) => s.copy), landmarks: best.landmarks, canvas: best.canvas }; this.reset(); return done;
    },
  };
}
