/* 내 얼굴 하나: 얼굴형을 재고, 모델을 받고, 매 순간의 표정과 눈동자를 부드럽게 이어 준다. "3D 나"(src/whole)가 이 얼굴을 몸에 얹는다. */
import { GNMHeadModel } from '../soft/gnm/GNMModel.js'; import { createHead } from './head.js'; import { createLearner, MODEL } from './learn.js'; import { createTwin } from './twin.js';

export function createMyFace({ video, onText = () => {} }) {
  const learner = createLearner(video), ratio = () => video.videoWidth / video.videoHeight || 4 / 3; let loading = null, model = null, twin = null, head = null, fit = null, photo = null, got = null, learning = false, goal = null, seenAt = 0, shown = null, calm = null, eyes = [0, 0], tell = onText, done = () => {};
  const load = async () => { model = await GNMHeadModel.load(MODEL, (p) => tell(`3D 얼굴 모델을 받는 중이에요 ${Math.round(p * 100)}% (35MB)`)); twin = createTwin(model); head = createHead(model); shown = new Float32Array(model.expressionDim); if (got) settle(); };
  /** 재어 둔 얼굴 점으로 얼굴형을 맞추고 사진을 입힌다. 재는 데에는 모델이 필요 없어서, 모델을 받기 전에 쟀으면 받은 뒤에 맞춘다 */
  function settle() { fit = twin.learn(got.shots, got.aspect); photo = got; const still = twin.follow(got.landmarks, got.aspect); head.wear(got.canvas, got.landmarks, still, got.aspect); calm = Float32Array.from(still.expression); shown.set(calm); model.setExpressionVector(shown); }
  return {
    get model() { return model; }, get head() { return head; }, get twin() { return twin; }, get fit() { return fit; }, get photo() { return photo; }, get learning() { return learning; }, get eyes() { return eyes; },
    /** 얼굴을 재어 두었는지. 모델을 아직 안 받았어도 true 일 수 있다 */ get taken() { return !!got; }, /** 재는 중일 때 얼마나 모았나 (0~1), 그리고 해 줄 말 */ get part() { return learner.part; }, get wait() { return learner.wait; },
    ready() { return loading ||= load().catch((error) => { loading = null; throw error; }); },
    /** 얼굴형을 새로 잰다. 다 재면 then 을 부른다 */
    learn(text, then) { tell = text; done = then; learning = true; learner.reset(); tell(learner.text); },
    listen(text) { tell = text; }, quit() { learning = false; },
    /** 잰 얼굴을 잊는다. 다음에는 처음부터 다시 잰다 (읽은 모습 지우기, 예시 얼굴을 본 뒤 내 얼굴로 바꿀 때) */
    forget() { fit = photo = goal = got = null; learning = false; },
    see(landmarks, stamp, blend = {}) {
      const aspect = ratio();
      if (learning) { const next = learner.see(landmarks, stamp, blend, aspect); if (!next) { tell(learner.text); return; } got = { ...next, aspect }; learning = false; if (twin) settle(); tell(''); done(); }
      if (fit) { const p = twin.follow(landmarks, aspect, blend); goal = { expression: Float32Array.from(p.expression), eyes: p.eyes }; seenAt = performance.now(); }
    },
    /** 표정을 지난 시간만큼 옮긴다. 얼굴이 안 보이면 사진 속 편안한 얼굴로 돌아간다. 모델의 기본 얼굴은 눈을 동그랗게 뜨고 있어서 쓰지 않는다. 표정이 바뀌었으면 true */
    step(dt) {
      if (!fit) return false; const live = goal && performance.now() - seenAt < 900 ? goal : null, k = 1 - Math.exp(-dt / 0.05), t = performance.now() / 1000; let far = 0;
      for (let i = 0; i < shown.length; i++) { const d = (live ? live.expression[i] : calm[i]) - shown[i]; if (d) { shown[i] += d * k; far = Math.max(far, Math.abs(d)); } }
      const look = live ? live.eyes : [0.03 * Math.sin(t * 0.7), 0]; eyes = eyes.map((v, i) => v + (look[i] - v) * k); if (far > 0.004) model.setExpressionVector(shown); return far > 0.004;
    },
  };
}
