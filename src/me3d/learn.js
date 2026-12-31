/* 얼굴형을 재는 1~2초: 정면이고 편안한 얼굴만 골라 모은다. 내 3D 얼굴 화면과, 캐릭터 몸에 얹는 화면이 함께 쓴다. */
import { facing } from './twin.js';
export const MODEL = 'https://raw.githubusercontent.com/xrblocks/assets-gnm/35ab2adcfd38ebc8741b89c8fa96b19e39076cf8/gnm_head_web.bin', SHOTS = 14;
const strain = (b) => (b.jawOpen || 0) * 2 + Math.max(b.mouthSmileLeft || 0, b.mouthSmileRight || 0) + Math.max(b.eyeBlinkLeft || 0, b.eyeBlinkRight || 0) + (b.mouthPucker || 0) * 0.5 + (b.browInnerUp || 0) * 0.5;

/** 지금 얼굴에 해 줄 말. 괜찮으면 빈 글. late 면 완벽하지 않아도 받는다 */
export function advice(landmarks, blend, aspect, late = false) {
  const f = facing(landmarks, aspect); return f.wide < 0.13 ? '조금 더 가까이 와 주세요' : late ? '' : f.side > 0.09 ? '카메라를 정면으로 봐 주세요' : f.tilt > 0.14 ? '고개를 똑바로 세워 주세요' : strain(blend) > 0.75 ? '입을 다물고 편안한 표정을 지어 주세요' : '';
}
export function createLearner(video) {
  let shots = [], best = null, since = 0, wait = '';
  return {
    reset() { shots = []; best = null; since = 0; wait = ''; },
    get text() { return wait || `그대로 정면을 봐 주세요 ${Math.min(100, Math.round(shots.length / SHOTS * 100))}%`; },
    /** 다 모으면 { shots, landmarks, canvas }(가장 편안한 한 장)를, 아직이면 null 을 돌려준다 */
    see(landmarks, stamp, blend, aspect) {
      since ||= stamp; wait = advice(landmarks, blend, aspect, stamp - since > 9000); if (wait) return null;
      const f = facing(landmarks, aspect), copy = landmarks.map(({ x, y, z }) => ({ x, y, z })), score = strain(blend) + f.side * 4 + f.tilt; shots.push(copy);
      if (!best || score < best.score) { const canvas = document.createElement('canvas'); canvas.width = video.videoWidth; canvas.height = video.videoHeight; canvas.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0); best = { score, landmarks: copy, canvas }; }
      if (shots.length < SHOTS) return null; const done = { shots, landmarks: best.landmarks, canvas: best.canvas }; this.reset(); return done;
    },
  };
}
