/* 내 얼굴 하나: 모델을 받고, 얼굴형을 재고, 매 순간의 표정과 눈동자를 부드럽게 이어 준다. 몸에 얹는 화면들이 함께 쓴다. */
import { GNMHeadModel } from '../soft/gnm/GNMModel.js'; import { createHead } from './head.js'; import { createLearner, MODEL } from './learn.js'; import { createTwin } from './twin.js';

export function createMyFace({ video, onText = () => {} }) {
  const learner = createLearner(video), ratio = () => video.videoWidth / video.videoHeight || 4 / 3; let loading = null, model = null, twin = null, head = null, fit = null, photo = null, learning = false, goal = null, seenAt = 0, shown = null, calm = null, eyes = [0, 0], turned = [0, 0, 0], tell = onText, done = () => {};
  const load = async () => { model = await GNMHeadModel.load(MODEL, (p) => tell(`3D 얼굴 모델을 받는 중이에요 ${Math.round(p * 100)}% (35MB)`)); twin = createTwin(model); head = createHead(model); shown = new Float32Array(model.expressionDim); };
  return {
    get model() { return model; }, get head() { return head; }, get twin() { return twin; }, get fit() { return fit; }, get photo() { return photo; }, get learning() { return learning; }, get eyes() { return eyes; }, /** 고개(축과 각도). 얼굴만 따로 그리는 화면이 쓴다 */ get turned() { return turned; },
    ready() { return loading ||= load().catch((error) => { loading = null; throw error; }); },
    /** 얼굴형을 새로 잰다. 다 재면 then 을 부른다 */
    learn(text, then) { tell = text; done = then; learning = true; learner.reset(); tell(learner.text); },
    listen(text) { tell = text; }, quit() { learning = false; },
    /** 잰 얼굴을 잊는다. 다음에는 처음부터 다시 잰다 (예시 얼굴을 본 뒤 내 얼굴로 바꿀 때) */
    forget() { fit = photo = goal = null; learning = false; },
    see(landmarks, stamp, blend = {}) {
      if (!twin) return; const aspect = ratio();
      if (learning) { const got = learner.see(landmarks, stamp, blend, aspect); tell(learner.text); if (!got) return; fit = twin.learn(got.shots, aspect); photo = got; const still = twin.follow(got.landmarks, aspect); head.wear(got.canvas, got.landmarks, still, aspect); calm = Float32Array.from(still.expression); shown.set(calm); model.setExpressionVector(shown); learning = false; tell(''); done(); }
      if (fit) { const p = twin.follow(landmarks, aspect, blend); goal = { expression: Float32Array.from(p.expression), eyes: p.eyes, head: Array.from(p.head) }; seenAt = performance.now(); }
    },
    /** 표정을 지난 시간만큼 옮긴다. 얼굴이 안 보이면 사진 속 편안한 얼굴로 돌아간다. 모델의 기본 얼굴은 눈을 동그랗게 뜨고 있어서 쓰지 않는다. 표정이 바뀌었으면 true */
    step(dt) {
      if (!fit) return false; const live = goal && performance.now() - seenAt < 900 ? goal : null, k = 1 - Math.exp(-dt / 0.05), t = performance.now() / 1000; let far = 0;
      for (let i = 0; i < shown.length; i++) { const d = (live ? live.expression[i] : calm[i]) - shown[i]; if (d) { shown[i] += d * k; far = Math.max(far, Math.abs(d)); } }
      const look = live ? live.eyes : [0.03 * Math.sin(t * 0.7), 0]; eyes = eyes.map((v, i) => v + (look[i] - v) * k); turned = turned.map((v, i) => v + ((live ? live.head[i] : 0) - v) * k); if (far > 0.004) model.setExpressionVector(shown); return far > 0.004;
    },
  };
}
