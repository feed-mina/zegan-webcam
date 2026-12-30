/*
 * 웹캠에서 읽은 몸 점(33개)과 손 점(손마다 21개)을 병아리의 어깨, 팔꿈치, 손목, 손가락 값으로 바꾼다.
 * mirrorBody 가 웹캠 점을 읽어 거울로 바꾸고, createBody 가 떨림을 줄인다.
 * 길이는 버리고 방향과 굽힘만 쓴다. 그래서 몸 크기가 달라도 같은 동작이 된다.
 */
const REST = { body: { lean: 0, twist: 0, bow: 0, shrugL: 0, shrugR: 0, lift: 0, crouch: 0 }, armL: { up: [0.30, -0.95, 0.06], fore: [0.10, -0.97, 0.22], palm: [-0.95, 0, -0.2], curl: [0.25, 0.22, 0.27, 0.32, 0.36], spread: 0.15 } }; REST.armR = { ...REST.armL, up: [-0.30, -0.95, 0.06], fore: [-0.10, -0.97, 0.22], palm: [0.95, 0, -0.2] };
const sub = (a, b) => [a[0] - b[0], -(a[1] - b[1]), -(a[2] - b[2])], len = (v) => Math.hypot(...v) || 1e-6, nm = (v) => { const l = len(v); return v.map((x) => x / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], cl = (v, a, b) => Math.max(a, Math.min(b, v));
const ang = (a, b) => Math.acos(cl(dot(nm(a), nm(b)), -1, 1));

export function readHand(w, s) {
  const d = nm(sub(w[9], w[0])), ac = sub(w[17], w[5]).map((v) => v * s), palm = nm(cross(ac, d)), F = [[5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
  const curl = [cl((ang(sub(w[2], w[1]), sub(w[3], w[2])) + ang(sub(w[3], w[2]), sub(w[4], w[3])) - 0.25) / 1.5, 0, 1)];
  { const reach = len(sub(w[4], w[13])) / len(sub(w[5], w[17])); curl[0] = Math.max(curl[0], cl((1.35 - reach) / 0.6, 0, 1)); }   // 엄지가 손바닥을 가로지르면 접힌 것
  for (const [a, b, c, e] of F) curl.push(cl((ang(sub(w[a], w[0]), sub(w[b], w[a])) + ang(sub(w[b], w[a]), sub(w[c], w[b])) + ang(sub(w[c], w[b]), sub(w[e], w[c])) - 0.45) / 3.1, 0, 1));
  const spread = cl((ang(sub(w[8], w[5]), sub(w[20], w[17])) - 0.1) / 0.7, 0, 1);
  return { hand: d, palm, curl, spread };
}

export function readBody(world, pose, hands = [], asp = 1, seen = 0.5) {
  const out = { body: { ...REST.body }, armL: { ...REST.armL }, armR: { ...REST.armR } };
  if (world) {
    const S = sub(world[11], world[12]), hip = pose[23][3] > seen && pose[24][3] > seen && pose[23][1] < 1;
    out.body.twist = cl(Math.atan2(-S[2], S[0]), -0.7, 0.7); let lean = -Math.atan2(S[1], Math.hypot(S[0], S[2]));
    if (hip) { const m = (i, j) => world[i].map((v, k) => (v + world[j][k]) / 2), up = sub(m(11, 12), m(23, 24)); lean = (lean + Math.atan2(up[0], up[1])) / 2; out.body.bow = cl(Math.atan2(up[2], up[1]) * 0.4, -0.2, 0.3); } else lean *= 0.6;
    out.body.lean = cl(lean, -0.32, 0.32);
    // 몸이 기울고 돈 만큼 빼서, 팔 방향을 몸 기준으로 바꾼다
    const t = out.body.twist * 0.9, l = out.body.lean * 0.9, local = (v) => { const x = v[0] * Math.cos(l) - v[1] * Math.sin(l), y = v[0] * Math.sin(l) + v[1] * Math.cos(l); return [x * Math.cos(t) - v[2] * Math.sin(t), y, x * Math.sin(t) + v[2] * Math.cos(t)]; };
    out.local = local;
    // 다리: 발목이 보일 때만
    if (pose[27][3] > 0.6 && pose[28][3] > 0.6 && pose[27][1] < 1 && pose[28][1] < 1) { const f = [27, 28].map((i, n) => sub(world[i], world[23 + n])), L = Math.max(len(f[0]), len(f[1]), 0.5), lo = Math.min(f[0][1], f[1][1]); [['legL', 0], ['legR', 1]].forEach(([k, n]) => { out[k] = [cl((f[n][0]) / L * 0.42, -0.4, 0.4), cl((f[n][1] - lo) / L * 0.55, 0, 0.45), cl(f[n][2] / L * 0.3, -0.25, 0.3)]; }); out.body.crouch = cl(1 - Math.abs(lo) / 0.8, 0, 0.6); }
    for (const [k, a, b, c] of [['armL', 11, 13, 15], ['armR', 12, 14, 16]]) if (pose[b][3] > seen * 0.6 && pose[b][1] < 1.25 && (pose[c][1] < 1.02 || pose[b][1] < 1)) { out[k].up = nm(local(sub(world[b], world[a]))); if (pose[c][3] > seen * 0.6) { out[k].fore = nm(local(sub(world[c], world[b]))); } }
  }
  // 손은 가장 가까운 손목에 붙인다. 이름표(왼손/오른손)보다 이 쪽이 덜 헷갈린다
  const used = {}; for (const h of hands) { let k = h.c === 'Left' ? 'armL' : 'armR'; if (pose) { const d = (i) => Math.hypot(pose[i][0] - h.l[0][0], pose[i][1] - h.l[0][1]); const near = d(15) < d(16) ? 'armL' : 'armR'; if (near !== k && Math.min(d(15), d(16)) < 0.4 * Math.max(d(15), d(16))) k = near; } if (used[k]) k = k === 'armL' ? 'armR' : 'armL'; used[k] = 1; if (pose && world) { const w = k === 'armL' ? 15 : 16, el = w - 2, sh = Math.hypot(pose[11][0] - pose[12][0], pose[11][1] - pose[12][1]), off = Math.hypot(pose[w][0] - h.l[0][0], pose[w][1] - h.l[0][1]);
      // 얼굴에서 본 손바닥 자리: 두 귀 사이의 절반을 1 로 잰다. 팔꿈치가 화면 밖이어도 이 자리로 팔을 짐작한다
      const unitX = asp, ear = [(pose[7][0] + pose[8][0]) / 2, (pose[7][1] + pose[8][1]) / 2], hw = Math.max(0.17 * sh * unitX, Math.hypot((pose[7][0] - pose[8][0]) * unitX, pose[7][1] - pose[8][1]) / 2, 0.02);
      const mx = (h.l[0][0] + h.l[9][0]) / 2, my = (h.l[0][1] + h.l[9][1]) / 2, at = [(mx - ear[0]) * unitX / hw, -(my - ear[1]) / hw], close = cl((3.0 - Math.hypot(at[0], at[1] + 0.5)) / 0.9, 0, 1), hidden = pose[el][3] < 0.5 || pose[el][1] > 1;
      out[k].touch = [at[0], at[1], close, hidden ? 1 : close];
      if (off > 0.3 * sh) { const dx = (h.l[0][0] - pose[el][0]) * unitX, dy = -(h.l[0][1] - pose[el][1]); if (Math.hypot(dx, dy) > 0.02) out[k].fore = (out.local || ((v) => v))(nm([dx, dy, 0.3 * Math.hypot(dx, dy)])); } }
    const r = readHand(h.w, k === 'armL' ? 1 : -1), f = out.local || ((v) => v); Object.assign(out[k], r, { hand: f(r.hand), palm: f(r.palm) }); }
  delete out.local; return out;
}

/** 웹캠(tracker.js)에서 온 점을 읽어 거울처럼 바꾼다: 내 오른팔이 화면 오른쪽 팔(armL)을 움직인다 */
export function mirrorBody(pose, hands, aspect) {
  if (!pose) return { armL: null, armR: null, body: { ...REST.body }, legL: [0, 0, 0], legR: [0, 0, 0] };
  const list = (points) => points.map((p) => [p.x, p.y, p.z, p.visibility ?? 1]), seen = (a, b) => pose.landmarks[a].visibility > 0.5 && pose.landmarks[b].visibility > 0.3 && pose.landmarks[b].y < 1.25;
  const o = readBody(list(pose.worldLandmarks), list(pose.landmarks), hands.map((h) => ({ l: list(h.landmarks), w: list(h.worldLandmarks), c: h.side })), aspect);
  const x = (v) => v && [-v[0], v[1], v[2]], x4 = (v) => v && [-v[0], v[1], v[2], v[3]], arm = (a) => ({ ...a, up: x(a.up), fore: x(a.fore), palm: x(a.palm), hand: x(a.hand), touch: x4(a.touch) }), leg = (l) => (l ? x(l) : [0, 0, 0]), b = o.body;
  return { armL: seen(12, 14) || o.armR.touch ? arm(o.armR) : null, armR: seen(11, 13) || o.armL.touch ? arm(o.armL) : null, body: { ...b, lean: -b.lean, twist: -b.twist }, legL: leg(o.legR), legR: leg(o.legL) };
}

// 인식값의 떨림을 줄인다. 안 보이는 팔은 천천히 내린다
const DOWN = (s) => ({ up: [s * 0.30, -0.95, 0.06], fore: [s * 0.10, -0.97, 0.22], palm: [-s * 0.95, 0, -0.2], hand: [s * 0.10, -0.97, 0.22], curl: [0.62, 0.40, 0.44, 0.48, 0.52], spread: 0, touch: [s * 1.2, -2.2, 0, 0] });
export function createBody() {
  let now = null; const kept = { armL: null, armR: null }, gone = { armL: 9, armR: 9 };
  // 손이 한두 장면 안 잡혀도 팔이 툭 떨어지지 않게 잠깐 기다린다
  const hold = (side, want, dt) => { if (want?.touch || (want && !(kept[side]?.touch))) { kept[side] = want; gone[side] = 0; return want; } gone[side] += dt; if (gone[side] < 0.35 && kept[side]) return kept[side]; kept[side] = want || null; return want; };
  const ease = (a, b, k) => (Array.isArray(b) ? b.map((v, i) => a[i] + (v - a[i]) * k) : a + (b - a) * k);
  const arm = (was, want, s, dt) => { const to = { ...DOWN(s), ...want }; to.hand = want?.hand || to.fore; to.touch = want?.touch || [was.touch[0], was.touch[1], was.touch[2], 0]; const k = 1 - Math.exp(-dt / (want ? 0.10 : 0.35)), out = {}; for (const key of ['up', 'fore', 'palm', 'hand', 'curl', 'spread', 'touch']) out[key] = ease(was[key], to[key], k); return out; };
  return {
    reset() { now = null; kept.armL = kept.armR = null; },
    /** want: mirrorBody 의 결과 또는 null(쉬는 자세) */
    step(want, dt) {
      now ||= { armL: DOWN(1), armR: DOWN(-1), body: { ...REST.body }, legL: [0, 0, 0], legR: [0, 0, 0] };
      const k = 1 - Math.exp(-dt / 0.14), body = {}; for (const key in REST.body) body[key] = ease(now.body[key], want?.body?.[key] ?? 0, k);
      now = { armL: arm(now.armL, hold('armL', want?.armL, dt), 1, dt), armR: arm(now.armR, hold('armR', want?.armR, dt), -1, dt), body, legL: ease(now.legL, want?.legL || [0, 0, 0], k), legR: ease(now.legR, want?.legR || [0, 0, 0], k) };
      return now;
    },
  };
}
