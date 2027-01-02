/*
 * 웹캠이 읽은 몸 점 33개 → 몸통, 다리, (얼굴을 못 찾을 때의) 고개. 애니메이션 캐릭터만 쓴다.
 * 책상 앞에서는 골반이 안 보인다. 그래서 어깨가 옆으로 간 거리, 커진 정도, 귀와의 사이를 처음 1초와 견줘 기울기, 숙이기, 으쓱을 짐작한다.
 * 다리는 골반과 무릎이 화면 안에 보일 때만 읽는다. 안 보이는 다리는 지어내지 않고 서 있는 자세로 둔다.
 * 돌려주는 값은 모두 거울이다: 내 오른쪽 → 캐릭터의 왼쪽(L, +x). 각은 라디안, x 는 캐릭터의 왼쪽, y 는 위, z 는 앞.
 */
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), len = (v) => Math.hypot(...v) || 1e-6, nm = (v) => { const l = len(v); return v.map((x) => x / l); };
const still = (v, d) => Math.sign(v) * Math.max(0, Math.abs(v) - d);          // 가만히 있을 때의 떨림은 0으로
const SHOULDERS = 0.36, BACK = 0.48, FOCAL = 1.15;                             // 어깨너비, 골반~어깨 길이(미터), 흔한 웹캠의 화각
const LEGS = { L: [24, 26, 28, 30, 32], R: [23, 25, 27, 29, 31] };
export const STAND = { L: { up: [0.035, -1, 0.02], low: [0.01, -1, -0.03], toe: [0.12, 0, 1] }, R: { up: [-0.035, -1, 0.02], low: [-0.01, -1, -0.03], toe: [-0.12, 0, 1] } };

/** 한 장면에서 재는 값. 기준과 견주기 전이다 */
export function measure(pose, aspect = 4 / 3) {
  const P = pose?.landmarks, W = pose?.worldLandmarks; if (!P || !W) return null;
  const sure = (i, v = 0.5) => (P[i].visibility ?? 1) > v, inside = (i, v) => sure(i, v) && P[i].y < 1 && P[i].y > -0.05 && P[i].x > -0.05 && P[i].x < 1.05;
  if (!sure(11) || !sure(12)) return null;
  const go = (a, b, deep = 1) => [-(W[b].x - W[a].x), -(W[b].y - W[a].y), -(W[b].z - W[a].z) * deep], mid = (a, b) => ({ x: (P[a].x + P[b].x) / 2 * aspect, y: (P[a].y + P[b].y) / 2 });
  const line = go(11, 12), twist = cl(Math.atan2(-line[2], line[0]), -0.9, 0.9), centre = mid(11, 12);
  // 몸을 돌리면 어깨가 좁아 보인다. 그만큼 되돌려야 멀어진 것으로 잘못 읽지 않는다
  const width = Math.hypot((P[11].x - P[12].x) * aspect, P[11].y - P[12].y) / Math.max(0.5, Math.cos(twist)), metre = SHOULDERS / Math.max(0.02, width);
  const out = { twist, tilt: Math.atan2(P[12].y - P[11].y, Math.max(0.02, Math.abs(P[11].x - P[12].x) * aspect)), side: -(centre.x - aspect / 2) * metre, far: FOCAL * metre, neck: sure(7) && sure(8) ? (centre.y - mid(7, 8).y) / Math.max(0.02, width) : null, hips: null, legs: null, head: null };
  if (inside(23, 0.6) && inside(24, 0.6)) {
    const hip = go(23, 24), up = [0, 1, 2].map((a) => (go(23, 11)[a] + go(24, 12)[a]) / 2);
    out.hips = { lean: Math.atan2(up[0], up[1]), bow: Math.atan2(up[2], up[1]), twist: cl(Math.atan2(-hip[2], hip[0]), -0.9, 0.9) };
    const legs = {};
    for (const side of ['L', 'R']) { const [h, k, a, heel, toe] = LEGS[side]; if (!inside(k, 0.6)) continue; legs[side] = { up: nm(go(h, k, 0.85)), low: null, toe: null }; if (inside(a, 0.6)) { legs[side].low = nm(go(k, a, 0.85)); const f = go(heel, toe); if (Math.hypot(f[0], f[2]) > 0.05) legs[side].toe = nm([f[0], 0, Math.max(0.02, f[2])]); } }
    if (legs.L || legs.R) out.legs = legs;
  }
  if (sure(0) && sure(7) && sure(8)) {
    const ears = go(7, 8), nose = [0, 1, 2].map((a) => (go(7, 0)[a] + go(8, 0)[a]) / 2), flat = Math.hypot(ears[0], ears[2]);
    out.head = { turn: cl(Math.atan2(-ears[2], ears[0]), -0.85, 0.85), nod: Math.atan2(-nose[1], Math.max(0.02, Math.hypot(nose[0], nose[2]))), tilt: cl(-Math.atan2(ears[1], flat), -0.6, 0.6) };
  }
  return out;
}

const NONE = { lean: 0, twist: 0, bow: 0, shrug: 0, hipTwist: 0 };
/** 기준과 견준 몸통 값 */
export function compare(now, base) {
  const twist = cl(still(now.twist - base.twist, 0.03), -0.8, 0.8);
  if (now.hips) {
    const lean = still(now.hips.lean - (base.hips?.lean ?? 0), 0.015), bow = still((now.hips.bow - (base.hips?.bow ?? now.hips.bow)) * 0.8, 0.04);
    return { twist, lean: cl(lean, -0.6, 0.6), bow: cl(bow, -0.25, 0.7), shrug: shrug(now, base, bow), hipTwist: cl(still(now.hips.twist, 0.05), -0.8, 0.8) };
  }
  // 기울이면 어깨선도 기울고 어깨 가운데도 옆으로 간다. 한쪽만 보고 정하면 팔을 들거나 의자를 옮긴 것과 헷갈린다
  const lean = still(((now.tilt - base.tilt) + Math.asin(cl((now.side - base.side) / BACK, -0.8, 0.8))) / 2, 0.015), bow = Math.asin(cl(still(base.far - now.far, 0.02) / BACK, -0.25, 0.6));
  return { twist, lean: cl(lean, -0.5, 0.5), bow, shrug: shrug(now, base, bow), hipTwist: twist * 0.15 };
}
// 숙이면 고개가 어깨 쪽으로 내려와 보인다. 그만큼은 으쓱이 아니다
function shrug(now, base, bow) { return now.neck == null || base.neck == null ? 0 : cl((base.neck - now.neck - 0.035 - 0.4 * Math.abs(bow)) / 0.13, 0, 1); }

const START = 1, SLOW = 45;      // 처음 1초를 기준으로 삼고, 고쳐 앉으면 45초쯤에 걸쳐 새 자리에 맞춘다
const KEYS = ['twist', 'tilt', 'side', 'far', 'neck'], MOVED = 1.5;      // 옆으로 옮겨 앉은 채 이만큼(초) 지나면 새 자리를 기준으로 삼는다
/** 기운 것이 아니라 옆으로 옮겨 앉은 것인가: 어깨는 10cm 넘게 옆으로 갔는데 어깨선은 거의 그대로다 */
export const slid = (now, base) => { if (now.hips || base?.side == null) return false; const go = now.side - base.side; return Math.abs(go) > 0.1 && Math.abs(now.tilt - base.tilt) < 0.25 * Math.asin(cl(Math.abs(go) / BACK, 0, 0.8)); };
export function createTorso() {
  const copy = (l) => ({ up: nm(l.up), low: nm(l.low), toe: nm(l.toe) });
  let base = null, age = 0, want = null, head0 = null, stood = 0, beside = 0; const now = { ...NONE, legs: { on: 0, L: copy(STAND.L), R: copy(STAND.R) }, head: null };
  // 조금 움직이면 천천히(떨림 줄이기), 크게 움직이면 바로 따라간다
  const chase = (a, b, dt, size, tau = 0.16) => { const gap = Array.isArray(b) ? len(b.map((v, i) => v - a[i])) : Math.abs(b - a), k = 1 - Math.exp(-dt / (tau / (1 + 3 * gap / size))); return Array.isArray(b) ? nm(b.map((v, i) => a[i] + (v - a[i]) * k)) : a + (b - a) * k; };
  const learn = (m, k) => { for (const key of m.hips ? ['twist'] : KEYS) if (m[key] != null) base[key] = base[key] == null ? m[key] : base[key] + (m[key] - base[key]) * k; if (m.hips) { base.hips ||= { ...m.hips }; for (const key of ['lean', 'bow']) base.hips[key] += (m.hips[key] - base.hips[key]) * k; } if (m.head) head0 = head0 == null ? m.head.nod : head0 + (m.head.nod - head0) * k; };
  return {
    recenter() { base = null; age = stood = beside = 0; want = null; head0 = null; },
    /** 웹캠이 몸을 읽을 때마다. pose 가 없으면 천천히 바로 선다 */
    see(pose, aspect, dt) {
      const m = measure(pose, aspect); if (!m) { want = null; return; }
      // 온몸을 보이다가 책상으로 돌아왔거나, 친구가 와서 옆으로 옮겨 앉았으면 앉은 기준을 처음부터 다시 잡는다
      beside = slid(m, base) ? beside + dt : 0; if ((!m.hips && stood > 2 && base) || beside > MOVED) { for (const key of KEYS) delete base[key]; age = beside = 0; } stood = m.hips ? stood + dt : 0;
      if (!base) { base = {}; learn(m, 1); } else learn(m, age < START ? Math.min(1, dt / (age + dt)) : Math.min(1, dt / SLOW));
      age += dt; want = age < START ? { ...NONE, legs: m.legs } : { ...compare(m, base), legs: m.legs };
      want.head = m.head && { ...m.head, nod: cl(m.head.nod - head0, -0.5, 0.5) };
    },
    lose() { want = null; },
    step(dt) {
      const to = want || NONE, legs = want?.legs; for (const key in NONE) now[key] = chase(now[key], to[key], dt, 0.12, key === 'shrug' ? 0.10 : 0.16);
      now.legs.on = chase(now.legs.on, legs ? 1 : 0, dt, 10, 0.25);
      for (const side of ['L', 'R']) { const l = legs?.[side], rest = STAND[side], hang = l && !l.low ? [l.up[0] * 0.1, -1, -0.03] : null; for (const [key, v] of [['up', l?.up || rest.up], ['low', l?.low || hang || rest.low], ['toe', l?.toe || rest.toe]]) now.legs[side][key] = chase(now.legs[side][key], nm(v), dt, 0.5, l ? 0.14 : 0.4); }
      now.head = want?.head || null; return now;
    },
  };
}
