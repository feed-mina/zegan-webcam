/*
 * 사진 한 장에서 "생김새"를 숫자로 읽는다. 사진은 남기지 않고 비율과 색만 돌려준다.
 *   얼굴 점(MediaPipe 478개) → 얼굴형, 눈, 눈썹, 코, 입의 비율
 *   머리카락·옷 자리(MediaPipe 사진 나누기) → 머리 길이, 앞머리, 머리색, 옷색
 * 모든 길이는 광대 너비를 1로 본 값이라, 카메라와의 거리는 상관없다.
 */
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const median = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : NaN; };
export const HAIR = 1, BODY = 2, FACE = 3, CLOTHES = 4;       // 사진 나누기 모델이 쓰는 번호

// 얼굴이 정면이고 무표정에 가까울 때만 재야 비율이 맞는다. easy 는 웃는 얼굴까지는 봐준다
export function isCalm({ matrix, blendshapes: b }, easy = false) {
  const turn = Math.atan2(matrix[8], matrix[10]), nod = Math.asin(clamp(-matrix[9], -1, 1)), top = (k) => Math.max(b[k] || 0, b[k + 'Left'] || 0, b[k + 'Right'] || 0);
  if (Math.abs(turn) > 0.22 || Math.abs(nod) > 0.32) return 'turned';
  if (top('eyeBlink') > 0.5 || top('jawOpen') > 0.15 || top('mouthPucker') > 0.6 || top('browInnerUp') > 0.6) return 'moving';
  return !easy && top('mouthSmile') > 0.5 ? 'moving' : '';
}

export function readLook({ landmarks, matrix, rgba, width, height, mask, maskWidth = width, maskHeight = height }) {
  // 고개를 돌린 만큼 되돌려 정면에서 본 자리로 옮긴다
  const col = (i) => { const v = [matrix[i * 4], matrix[i * 4 + 1], matrix[i * 4 + 2]], n = Math.hypot(...v); return v.map((x) => x / n); };
  const [X, Y] = [col(0), col(1)], raw = landmarks.map((p) => [p.x * width, -p.y * height, -(p.z || 0) * width]);
  const flat = raw.map((p) => [p[0] * X[0] + p[1] * X[1] + p[2] * X[2], p[0] * Y[0] + p[1] * Y[1] + p[2] * Y[2]]);
  const W = Math.abs(flat[454][0] - flat[234][0]), gap = (a, b) => Math.hypot(flat[a][0] - flat[b][0], flat[a][1] - flat[b][1]) / W;
  const mid = (...ids) => [0, 1].map((k) => ids.reduce((s, i) => s + flat[i][k], 0) / ids.length);
  const both = (f) => (f(0) + f(1)) / 2, pick = (pair) => (s) => pair[s];
  const eyeR = mid(33, 133), eyeL = mid(263, 362), chin = flat[152];
  const slope = (outer, inner, s) => ((flat[outer][1] - flat[inner][1]) / Math.abs(flat[outer][0] - flat[inner][0]));

  const look = {
    long: gap(10, 152), jaw: gap(172, 397), chin: gap(149, 378),
    eyeApart: (eyeL[0] - eyeR[0]) / W, eyeWide: both((s) => gap(...[[33, 133], [263, 362]][s])),
    eyeTall: both((s) => (gap(...[[159, 145], [386, 374]][s]) + gap(...[[158, 153], [385, 380]][s])) / 2),
    eyeTilt: both((s) => slope(...[[33, 133], [263, 362]][s])),
    eyeHigh: ((eyeR[1] + eyeL[1]) / 2 - chin[1]) / W,
    browHigh: both((s) => ([mid(105, 52), mid(334, 282)][s][1] - [eyeR, eyeL][s][1]) / W),
    browThick: both((s) => gap(...[[105, 52], [334, 282]][s])),
    browTilt: both((s) => slope(...[[70, 107], [300, 336]][s])),
    noseWide: gap(129, 358), noseLow: ((eyeR[1] + eyeL[1]) / 2 - flat[2][1]) / W,
    mouthWide: gap(61, 291), mouthLow: ((eyeR[1] + eyeL[1]) / 2 - mid(13, 14)[1]) / W,
    lips: gap(0, 13) + gap(14, 17),
  };

  // ── 색과 머리 모양: 화면에서 얼굴 기준 자리(오른쪽 u, 위 v)를 찍어 본다 ──
  const px = (i) => [landmarks[i].x * width, landmarks[i].y * height], [r, l] = [33, 263].map(px);
  const len = Math.hypot(l[0] - r[0], l[1] - r[1]) || 1, ax = [(l[0] - r[0]) / len, (l[1] - r[1]) / len];
  const face = Math.hypot(px(454)[0] - px(234)[0], px(454)[1] - px(234)[1]) / Math.max(0.6, Math.abs(X[0]));
  const center = [(r[0] + l[0]) / 2, (r[1] + l[1]) / 2];
  const spot = (u, v) => [center[0] + (ax[0] * u + ax[1] * v) * face, center[1] + (ax[1] * u - ax[0] * v) * face];
  const kind = (u, v) => { const [x, y] = spot(u, v), i = Math.floor(x / width * maskWidth), j = Math.floor(y / height * maskHeight); return i < 0 || j < 0 || i >= maskWidth || j >= maskHeight ? -1 : mask[j * maskWidth + i]; };
  const color = (u, v) => { const [x, y] = spot(u, v).map(Math.floor); return x < 0 || y < 0 || x >= width || y >= height ? null : [0, 1, 2].map((k) => rgba[(y * width + x) * 4 + k]); };
  const middle = (list) => (list.length > 8 ? [0, 1, 2].map((k) => median(list.map((c) => c[k]))) : null);
  const gather = (want, u0, u1, v0, v1) => { const got = []; for (let u = u0; u <= u1; u += 0.03) for (let v = v0; v <= v1; v += 0.03) if (kind(u, v) === want) { const c = color(u, v); if (c) got.push(c); } return got; };

  const around = (i) => { const [x, y] = px(i).map(Math.floor), got = []; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const k = ((y + b) * width + x + a) * 4; if (rgba[k + 3] !== undefined) got.push([rgba[k], rgba[k + 1], rgba[k + 2]]); } return got; };
  look.skin = middle([50, 280, 101, 330, 151, 4].flatMap(around));
  // 눈동자 색: 눈동자 가운데(468, 473)와 둘레(469~472, 474~477) 사이. 한가운데 까만 곳과 비친 빛은 뺀다
  if (landmarks.length > 477) look.iris = middle([[468, [469, 471]], [473, [474, 476]]].flatMap(([c, rim]) => rim.flatMap((i) => [0.55, 0.65, 0.75].flatMap((k) => [-0.35, 0, 0.35].map((up) => { const [a, b] = [px(c), px(i)], x = Math.floor(a[0] + (b[0] - a[0]) * k), y = Math.floor(a[1] + (b[1] - a[1]) * k + Math.hypot(b[0] - a[0], b[1] - a[1]) * up), j = (y * width + x) * 4; return rgba[j] === undefined ? null : [rgba[j], rgba[j + 1], rgba[j + 2]]; })))).filter((c) => c && Math.max(...c) < 200)) || undefined;
  look.lip = middle([0, 17, 37, 267, 84, 314].flatMap(around));
  look.hair = middle(gather(HAIR, -0.9, 0.9, -0.6, 1.2)); look.cloth = middle(gather(CLOTHES, -1, 1, -2.4, -0.9));
  // 머리카락 색은 벽 색이 섞이는 가장자리를 빼고, 빛이 비쳐 하얗게 뜬 곳도 빼고 한 번 더 잰다
  const inner = []; for (let u = -0.9; u <= 0.9; u += 0.02) for (let v = -0.8; v <= 1.2; v += 0.02) if ([[0, 0], [0.035, 0], [-0.035, 0], [0, 0.035], [0, -0.035]].every(([a, b]) => kind(u + a, v + b) === HAIR)) { const c = color(u, v); if (c) inner.push(c); }
  inner.sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]); look.hairDeep = middle(inner.slice(0, Math.ceil(inner.length * 0.5)));
  // 화면이 뿌연 정도: 화면에서 가장 어두운 1%가 얼마나 밝은가. 뿌연 웹캠에서는 까만 머리도 회색으로 찍힌다
  const all = []; for (let k = 0; k < width * height; k += 23) all.push(0.3 * rgba[k * 4] + 0.59 * rgba[k * 4 + 1] + 0.11 * rgba[k * 4 + 2]);
  look.haze = all.sort((a, b) => a - b)[Math.floor(all.length * 0.01)] || 0;

  // 이마에서 위로 올라가며 머리카락이 시작되는 높이. 눈썹 가까이에서 시작하면 앞머리가 있는 것이다
  const starts = [-0.24, -0.16, -0.08, 0, 0.08, 0.16, 0.24].map((u) => { for (let v = 0.1; v < 1.1; v += 0.01) if (kind(u, v) === HAIR) return [v, u]; return null; }).filter(Boolean);
  look.hairline = starts.length ? median(starts.map((s) => s[0])) : 0.75;
  const peak = starts.length ? Math.max(...starts.map((s) => s[0])) : 0, high = starts.filter((s) => s[0] > peak - 0.03);
  look.part = high.length ? high.reduce((s, h) => s + h[1], 0) / high.length : 0;     // 이마가 가장 많이 드러난 자리 = 가르마
  let top = 0; for (let v = 0.3; v < 1.8; v += 0.02) if ([-0.2, 0, 0.2].some((u) => kind(u, v) === HAIR)) top = v;
  look.hairTop = top || 0.8;
  // 양옆에서 머리카락이 어디까지 내려오나. 묶은 머리는 옆이 비어서 짧게 나온다
  const down = (s) => { let low = 0.3, miss = 0; for (let v = 0.3; v > -2.6; v -= 0.03) { let n = 0; for (let u = 0.42; u < 1.05; u += 0.04) n += kind(s * u, v) === HAIR; if (n >= 2) { low = v; miss = 0; } else if (++miss > 6) break; } return low; };
  const [a, b] = [down(-1), down(1)]; look.hairLow = (a + b) / 2 - Math.abs(a - b) * 0.15;
  const cut = spot(0, -2.6)[1] > height && look.hairLow < 0 && kind(0.6, look.hairLow - 0.12) === -1 && kind(-0.6, look.hairLow - 0.12) === -1;
  if (cut) look.hairLow -= 0.3;                       // 화면 아래에서 잘렸으면 조금 더 긴 것으로 본다
  let wide = 0; for (const s of [-1, 1]) for (let u = 0.4; u < 1.3; u += 0.02) if (kind(s * u, 0.1) === HAIR) wide = Math.max(wide, u);
  look.hairWide = wide || 0.5;
  return look;
}

// 여러 장을 읽어 가운데 값을 고른다. 한 장이 흔들려도 괜찮다
export function settle(looks) {
  const out = {};
  for (const key of Object.keys(looks[0])) {
    const all = looks.map((l) => l[key]).filter((v) => (Array.isArray(v) ? v.every(Number.isFinite) : Number.isFinite(v)));
    out[key] = !all.length ? null : Array.isArray(all[0]) ? [0, 1, 2].map((k) => Math.round(median(all.map((c) => c[k])))) : Math.round(median(all) * 1e4) / 1e4;
  }
  return out;
}
