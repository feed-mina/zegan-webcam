/*
 * 누구인지 알아보기. MediaPipe 가 찾아 준 얼굴 점으로 얼굴만 반듯하게 잘라,
 * face-api 의 얼굴 비교 모델로 "숫자 128개"를 만든다. 같은 사람이면 숫자끼리 가깝다.
 * 사진은 저장하지 않고 숫자만, 이 브라우저 안에만 둔다.
 */
export const SAME = 0.5;        // 이보다 가까우면 같은 사람
export const DIFFERENT = 0.58;  // 이보다 멀면 다른 사람. 그 사이는 판단을 미룬다
export const SAMPLES = 8;       // 등록할 때 모으는 얼굴 숫자 묶음 수

const RIGHT_EYE = [33, 160, 158, 133, 153, 144], LEFT_EYE = [362, 385, 387, 263, 373, 380];
const MOUTH = [61, 39, 37, 0, 267, 269, 291, 405, 314, 17, 84, 181, 78, 82, 13, 312, 308, 317, 14, 87];

// 얼굴 점 → 눈이 수평이 되도록 돌려 자를 네모. 비율은 비교 모델이 배운 그대로다
export function faceBox(landmarks, width, height) {
  const mid = (ids) => ids.reduce((s, i) => [s[0] + landmarks[i].x * width / ids.length, s[1] + landmarks[i].y * height / ids.length], [0, 0]);
  const a = mid(RIGHT_EYE), b = mid(LEFT_EYE), m = mid(MOUTH);
  const reach = (Math.hypot(m[0] - a[0], m[1] - a[1]) + Math.hypot(m[0] - b[0], m[1] - b[1])) / 2;
  const size = reach / 0.45, angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const x = (a[0] + b[0] + m[0]) / 3, y = (a[1] + b[1] + m[1]) / 3, down = 0.07 * size;   // 기준점은 네모의 43% 높이
  return { x: x - Math.sin(angle) * down, y: y + Math.cos(angle) * down, size, angle, eyes: Math.hypot(b[0] - a[0], b[1] - a[1]) };
}

export const distance = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s); };
// 등록한 숫자 묶음 가운데 가까운 세 개의 평균 거리. 하나만 우연히 가까운 경우를 거른다
export function closeness(face, samples) {
  const near = samples.map((s) => distance(face, s)).sort((p, q) => p - q).slice(0, 3);
  return near.length ? near.reduce((s, v) => s + v, 0) / near.length : Infinity;
}

// 옆을 많이 보면 숫자가 흔들린다. 코끝이 두 볼 사이 가운데쯤에 있을 때만 쓴다 (등록할 때는 더 까다롭게)
export function isFacing(landmarks, width, height, limit = 0.33) {
  const at = (i) => [landmarks[i].x * width, landmarks[i].y * height], [a, b, nose] = [at(234), at(454), at(1)];
  const dx = b[0] - a[0], dy = b[1] - a[1], along = ((nose[0] - a[0]) * dx + (nose[1] - a[1]) * dy) / (dx * dx + dy * dy || 1);
  return Math.abs(along - 0.5) < limit;
}

// 한 번 보고 정하지 않는다. 연달아 같은 답이 나와야 정하고, 이미 나로 정했으면 더 여러 번 달라야 바꾼다
export function createJudge() {
  let verdict = null, me = 0, other = 0;
  return {
    get verdict() { return verdict; },
    add(close) {
      me = close < SAME ? me + 1 : 0; other = close > DIFFERENT ? other + 1 : 0;
      if (me >= 2) verdict = 'me'; else if (other >= (verdict === 'me' ? 6 : 3)) verdict = 'other';
      return verdict;
    },
    reset() { verdict = null; me = other = 0; },
  };
}

const LIBRARY = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15';
const KEY = 'clay-chick-me';

async function loadModel() {
  const api = await import(/* @vite-ignore */ LIBRARY + '/dist/face-api.esm.js');
  if (!await api.tf.setBackend('webgl')) throw new Error('webgl 을 쓸 수 없음');
  await api.tf.ready();
  await api.nets.faceRecognitionNet.loadFromUri(LIBRARY + '/model');
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 150;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.fillRect(0, 0, 150, 150);
  await api.nets.faceRecognitionNet.computeFaceDescriptor(canvas);     // 첫 번째는 느려서 미리 한 번 돌려 둔다
  return async (video, box) => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillRect(0, 0, 150, 150);
    g.translate(75, 75); g.scale(150 / box.size, 150 / box.size); g.rotate(-box.angle); g.translate(-box.x, -box.y);
    g.drawImage(video, 0, 0, video.videoWidth, video.videoHeight);
    return api.nets.faceRecognitionNet.computeFaceDescriptor(canvas);
  };
}

/* onVerdict('me' | 'other') 는 답이 바뀔 때, onLearn({state, count}) 은 등록하는 동안 불린다. */
export function createFaceId({ onVerdict, onLearn, load = loadModel, storage = () => localStorage }) {
  const judge = createJudge(), info = { state: '꺼짐', close: NaN, error: '' };
  let describe = null, loading = null, busy = false, last = -1e9, round = 0, learning = null, person = null;
  try {
    const kept = JSON.parse(storage().getItem(KEY));
    if (typeof kept?.name === 'string' && kept.samples?.length && kept.samples.every((s) => Array.isArray(s) && s.length === 128 && s.every(Number.isFinite))) person = kept;
  } catch { /* 저장된 것이 없거나 읽을 수 없으면 처음부터 */ }
  const fresh = () => { round++; judge.reset(); info.close = NaN; last = -1e9; };

  return {
    info,
    get person() { return person; },
    get learning() { return !!learning; },
    get verdict() { return judge.verdict; },
    ready() {
      return loading ||= (info.state = '받는 중', load().then((f) => { describe = f; info.state = '켜짐'; info.error = ''; }, (error) => {
        loading = null; info.state = '못 켬'; info.error = String(error?.message || error); throw error;
      }));
    },
    learn(name) { fresh(); learning = { name, samples: [], odd: 0 }; onLearn({ state: 'look', count: 0 }); },
    cancel() { if (learning) { learning = null; fresh(); } },
    forget() { learning = null; person = null; fresh(); try { storage().removeItem(KEY); } catch { /* 저장소가 막혀 있으면 남은 것도 없다 */ } },
    left() { fresh(); },                    // 얼굴이 사라지면 처음부터 다시 본다
    async look(video, landmarks, stamp) {
      if (!describe || busy || !(learning || person) || stamp - last < (learning || !judge.verdict ? 350 : 1500)) return;
      const w = video.videoWidth, h = video.videoHeight, box = faceBox(landmarks, w, h), mine = round;
      const trouble = box.eyes < 28 ? 'far' : isFacing(landmarks, w, h, learning ? 0.25 : 0.33) ? '' : 'turned';
      if (trouble) { if (learning) onLearn({ state: trouble, count: learning.samples.length }); return; }
      busy = true; last = stamp;
      let face;
      try { face = Array.from(await describe(video, box), (v) => Math.round(v * 1e4) / 1e4); }
      catch (error) { info.error = String(error?.message || error); return; }
      finally { busy = false; }
      if (mine !== round) return;            // 기다리는 동안 사람이 바뀌었거나 껐다
      if (!learning) {
        const before = judge.verdict, after = judge.add(info.close = closeness(face, person.samples));
        if (after !== before) onVerdict(after);
        return;
      }
      const { samples, name } = learning;
      if (samples.length && Math.min(...samples.map((s) => distance(face, s))) > SAME) {   // 등록 중에 다른 사람이 끼어들었다
        if (++learning.odd >= 4) { learning = null; fresh(); onLearn({ state: 'mixed', count: 0 }); }
        return;
      }
      samples.push(face);
      if (samples.length < SAMPLES) { onLearn({ state: 'look', count: samples.length }); return; }
      learning = null; person = { name, samples }; fresh();
      let kept = true; try { storage().setItem(KEY, JSON.stringify(person)); } catch { kept = false; }
      onLearn({ state: 'done', count: SAMPLES, kept });
    },
  };
}
