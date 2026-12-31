/*
 * 내 머리 길이와 앞머리에 맞춰 머리카락을 빚는다. 묶음을 놓는 방법은 make_hair.py(기본 단발)와 같고, 블렌더 없이 돈다.
 * 자리는 VRM 과 같다(미터): x 는 캐릭터의 왼쪽, y 는 위, z 는 앞. 머리뼈 크기는 표준 체형에서 쟀다.
 */
const C = [0, 1.468, 0.002], R = [0.0905, 0.0945, 0.0970], TAU = Math.PI * 2, mix = (a, b, k) => a + (b - a) * k, rad = (d) => d * Math.PI / 180;
/** turn: 앞이 0, 왼쪽이 +90도. drop: 정수리가 0, 옆이 90도. off: 머리뼈에서 뜬 거리 */
const on = (turn, drop, off = 0.008) => { const t = rad(turn), d = rad(drop); return [Math.sin(d) * Math.sin(t), Math.cos(d), Math.sin(d) * Math.cos(t)].map((n, i) => C[i] + n * (R[i] + off)); };
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function spline(path, t) {
  const x = Math.max(0, Math.min(1, t)) * (path.length - 1), i = Math.min(Math.floor(x), path.length - 2), f = x - i, [a, b, c, d] = [path[Math.max(0, i - 1)], path[i], path[i + 1], path[Math.min(path.length - 1, i + 2)]];
  return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3));
}
/** 씨앗이 같으면 늘 같은 머리가 나온다 */
const dice = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/**
 * style: { kind 'short|bob|long|tied', low 머리끝 높이, fringe 앞머리, part 가르마(-1~1, 캐릭터의 왼쪽이 +), wave }
 * wall(x, y, front): 그 높이에서 몸과 옷의 앞(또는 뒤) 겉면 z. 긴 머리가 몸을 뚫지 않게 한다
 */
export function comb({ kind, low, fringe, part = 0, wave = false }, wall = () => 0) {
  const points = [], triangles = [], uv = [], normals = [], rnd = dice(41);
  // 색 자리: 뿌리 0 → 끝 1, 그리고 정수리 아래 윤기 띠의 세기
  const add = (p, v, side) => { points.push(...p); uv.push(v, Math.exp(-(((p[1] - 1.523) / 0.009) ** 2)) * (0.35 + 0.65 * Math.max(0, side))); normals.push(0, 0, 0); return points.length / 3 - 1; };
  const at = (i) => points.slice(3 * i, 3 * i + 3), face = (a, b, c) => { triangles.push(a, b, c); };
  /** 납작한 머리 묶음 하나. 가운데가 넓고 끝이 뾰족하다 */
  function lock(path, width, { thick = 0.0075, tip = 0.72, steps = 13, around = 8, curl = wave ? 1 : 0, root = 0.62 } = {}) {
    const first = points.length / 3, phase = rnd() * TAU, mids = [];
    for (let j = 0; j <= steps; j++) {
      const v = j / steps, p = spline(path, v - 0.02), q = spline(path, v + 0.02), T = unit(q.map((x, k) => x - p[k])); let here = spline(path, v), N = [(here[0] - C[0]) / R[0], Math.max(-0.15, (here[1] - C[1]) / R[1]), (here[2] - C[2]) / R[2]];
      if (here[1] < 1.36) N[1] = 0; const d = dot(T, N); N = unit(N.map((n, k) => n - T[k] * d)); const B = cross(T, N), free = Math.max(0, Math.min(1, (1.47 - here[1]) / 0.05)) * curl, sway = 0.0065 * free * Math.sin((1.47 - here[1]) * 68 + phase); here = here.map((x, k) => x + B[k] * sway + N[k] * 0.003 * free * Math.cos((1.47 - here[1]) * 68 + phase)); mids.push(here);
      const w = Math.min(1, root + v * (root < 0.5 ? 3.2 : 1.2)) * (1 - Math.max(0, (v - tip) / (1 - tip)) ** 1.7) + 0.02;
      for (let i = 0; i < around; i++) { const a = i / around * TAU, c = Math.cos(a), s = Math.sin(a), ridge = 1 + 0.16 * Math.cos(3 * a); add(here.map((x, k) => x + B[k] * c * width * w + N[k] * s * thick * w * ridge), v, s); }
    }
    for (let j = 0; j < steps; j++) for (let i = 0; i < around; i++) { const a = first + j * around + i, b = first + j * around + (i + 1) % around, m = mids[j], out = at(a).map((x, k) => x - m[k]), n = cross(at(b).map((x, k) => x - at(a)[k]), at(b + around).map((x, k) => x - at(a)[k])); if (dot(n, out) > 0) { face(a, b, b + around); face(a, b + around, a + around); } else { face(a, b + around, b); face(a, a + around, b + around); } }
  }
  /** 머리뼈를 덮는 바탕. 앞은 이마 위에서 끝난다 */
  function cap(side, back) {
    const around = 40, rings = 14, first = add(on(0, 0, 0.0085), 0, 0), spot = (j, i) => first + 1 + (j - 1) * around + i % around;
    for (let j = 1; j <= rings; j++) for (let i = 0; i < around; i++) { const turn = i / around * 360, c = Math.cos(rad(turn)), front = Math.max(0, c) ** 0.8, drop = mix(mix(side, back, Math.max(0, -c)), 52, front) * j / rings; add(on(turn, drop, 0.0085 - 0.004 * front * (j / rings) ** 3), 0.2, 1); }
    for (let i = 0; i < around; i++) { face(first, spot(1, i), spot(1, i + 1)); for (let j = 1; j < rings; j++) { face(spot(j, i), spot(j + 1, i), spot(j + 1, i + 1)); face(spot(j, i), spot(j + 1, i + 1), spot(j, i + 1)); } }
  }
  const divide = part * 34;      // 가르마의 각도
  if (fringe) for (let i = 0; i < 9; i++) { const q = i / 4 - 1, turn = q * 47, end = 84 + 6 * Math.abs(q) + (i % 2 ? 3 : -2) - (kind === 'short' ? 5 : 0); lock([on(turn * 0.25, 14, 0.010), on(turn * 0.62, 38, 0.016), on(turn * 0.88, 60, 0.017), on(turn + 2.5 * Math.sin(i * 2.1), end, 0.013)], 0.0145, { curl: 0 }); }
  else if (kind !== 'tied') for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const from = divide + s * (1 + k * 2), side = s * (44 + 9 * k); lock([on(from, 12 + (4 - k) * 9, 0.010), on(mix(from, side, 0.42), 40 + (4 - k) * 3.5, 0.019), on(mix(from, side, 0.85), 58 + (4 - k) * 1.5, 0.019), on(side + s * 12, 84, 0.014), on(side + s * 22, 102, 0.010)], 0.0165, { steps: 15, curl: 0 }); }

  if (kind === 'short') {
    cap(104, 122);
    for (const s of [-1, 1]) for (const [turn, end, w] of [[58, 93, 0.0120], [70, 97, 0.0135], [84, 94, 0.0150], [98, 97, 0.0155]]) lock([on(s * turn * 0.4, 16, 0.012), on(s * turn * 0.82, 44, 0.020), on(s * turn, 70, 0.019), on(s * (turn + 3), end, 0.011)], w, { tip: 0.7 });
    for (const [count, start, end, off] of [[12, 62, 119, 0.012], [11, 40, 104, 0.019], [9, 20, 86, 0.022]]) for (let i = 0; i < count; i++) { const turn = mix(108, 252, (i + 0.5 * (count % 2)) / (count - 1 + 0.5 * (count % 2))) + (rnd() - 0.5) * 6; lock([on(turn, Math.max(8, start - 40), 0.010), on(turn, start, off), on(turn, mix(start, end, 0.6), off), on(turn, end + (rnd() - 0.5) * 5, 0.008)], 0.0180, { tip: 0.7, thick: 0.0085 }); }
  } else if (kind === 'tied') {
    cap(100, 122); const knot = on(180, 66, 0.012);
    for (const s of [-1, 1]) for (let k = 0; k < 15; k++) { const turn = s * mix(fringe ? 34 : 3, 174, k / 14), a = Math.abs(turn), edge = a < 90 ? mix(49, 97, (a / 90) ** 1.25) : mix(97, 121, (a - 90) / 90), half = s * mix(a, 180, 0.5); lock([on(turn, edge, 0.002), on(mix(turn, half, 0.6), mix(edge, 60, 0.35), 0.013), on(mix(half, s * 180, 0.45), mix(edge, 62, 0.75), 0.015), knot], 0.0165, { tip: 0.86, steps: 16, curl: 0, root: 0.12, thick: 0.0060 }); }
    for (let i = 0; i < 9; i++) { const q = i / 4 - 1, deep = i % 2 ? 0.012 : -0.006; lock([knot, [q * 0.012, knot[1] + 0.012, knot[2] - 0.026], [q * 0.030, knot[1] - 0.030, knot[2] - 0.050 - deep], [q * 0.036, mix(knot[1], low, 0.6), knot[2] - 0.040 - deep], [q * 0.016, low + 0.014 * Math.abs(q) + rnd() * 0.012, knot[2] - 0.022 - deep]], 0.0175, { thick: 0.0125, tip: 0.70, steps: 18 }); }
    if (!fringe) for (const s of [-1, 1]) lock([on(s * 30, 50, 0.006), on(s * 52, 66, 0.012), on(s * 63, 88, 0.012), [s * 0.083, 1.418, 0.050], [s * 0.077, 1.386, 0.052]], 0.0055, { thick: 0.004, steps: 16 });
  } else {
    cap(118, 118); const long = kind === 'long', bend = (y) => mix(1.498, y, 0.535), curve = long ? 1 : 0;
    // 몸을 따라 내려오는 자리들. 가장 튀어나온 곳을 지나면 그대로 아래로 떨어진다
    const fall = (x, front, gap, end, from = -9) => { const path = []; let z = front ? from : 9; const n = Math.max(2, Math.ceil((1.35 - end) / 0.045)); for (let i = 0; i <= n; i++) { const y = mix(1.345, end, i / n), w = wall(x, y, front) + (front ? gap : -gap); z = front ? Math.max(z, w) : Math.min(z, w); path.push([x * (1 - 0.10 * curve * i / n), y, z]); } return path; };
    for (const s of [-1, 1]) for (const [turn, dy, w] of [[60, 0.034, 0.0135], [73, 0.014, 0.0165], [90, 0.005, 0.0180]]) {
      const top = on(s * turn * 0.4, 18, 0.011), side = on(s * turn, 74, 0.017), [x, , z] = side, head = [top, on(s * turn * 0.82, 44, 0.017), side], end = low + dy;
      if (!long) lock([...head, [x * 1.03, bend(low + 0.005), z * 0.98], [x * 0.92, end, z * 0.98 + 0.006]], w, { thick: 0.0085, tip: 0.78, steps: 16 });
      else if (turn < 80) lock([...head, [x * 1.0, 1.405, z * 0.92], ...fall(s * (turn === 60 ? 0.058 : 0.074), true, turn === 60 ? 0.008 : 0.005, end + (turn === 60 ? 0.02 : 0), turn === 60 ? 0.046 : 0.024)], w, { thick: 0.0085, tip: 0.80, steps: 26 });
      else lock([...head, [x * 0.98, 1.405, -0.006], ...fall(s * 0.082, false, 0.014, end)], w, { thick: 0.0085, tip: 0.80, steps: 26 });
    }
    for (const [layer, up, count, off] of [[0, -0.006, 12, 0.012], [1, 0.008, 11, 0.020]]) for (let i = 0; i < count; i++) {
      const turn = mix(104, 256, (i + 0.5 * layer) / (count - 1 + 0.5 * layer)), side = on(turn, 78, off), [x, , z] = side, end = low + up + (rnd() - 0.5) * 0.012, head = [on(turn, 12, 0.010), on(turn, 44, off), side];
      if (!long) lock([...head, [x * 1.05, bend(low + 0.005), z * 1.04], [x * 0.90, end, z * 0.90]], 0.0190, { thick: 0.0090, tip: 0.80, steps: 16 });
      else lock([...head, [x * 0.98, 1.405, Math.min(z * 0.98, -0.030)], ...fall(x * 0.88, false, 0.012 + 0.009 * layer, end)], 0.0195, { thick: 0.0090, tip: 0.84, steps: 28 });
    }
  }
  for (let i = 0; i < triangles.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => triangles[i + k]), p = at(a), n = cross(at(b).map((x, k) => x - p[k]), at(c).map((x, k) => x - p[k])); for (const v of [a, b, c]) for (let k = 0; k < 3; k++) normals[3 * v + k] += n[k]; }
  for (let i = 0; i < normals.length; i += 3) { const n = unit(normals.slice(i, i + 3)); for (let k = 0; k < 3; k++) normals[i + k] = n[k]; }
  return { place: Float32Array.from(points), normals: Float32Array.from(normals), uv: Float32Array.from(uv), triangles: Uint32Array.from(triangles) };
}

/** 몸과 옷의 점들로 wall 을 만든다. 팔은 뺀다 */
export function surface(...tables) {
  const cell = 0.012, spots = new Map(), key = (x, y) => `${Math.round(x / cell)},${Math.round(y / cell)}`;
  for (const t of tables) for (let i = 0; i < t.length; i += 3) { if (Math.abs(t[i]) > 0.125 || t[i + 1] > 1.37 || t[i + 1] < 0.98) continue; const k = key(t[i], t[i + 1]), s = spots.get(k) || [9, -9]; s[0] = Math.min(s[0], t[i + 2]); s[1] = Math.max(s[1], t[i + 2]); spots.set(k, s); }
  // 같은 높이에서 먼저 찾는다. 가슴처럼 비스듬한 곳에서 아래쪽 점을 섞으면 머리카락이 몸에서 뜬다
  return (x, y, front) => { let z = front ? -9 : 9; for (const rows of [[0], [-1, 1], [-2, 2]]) { for (const dy of rows) for (const dx of [-1, 0, 1]) { const s = spots.get(key(x + dx * cell, y + dy * cell)); if (s) z = front ? Math.max(z, s[1]) : Math.min(z, s[0]); } if (Math.abs(z) < 8) break; } return Math.abs(z) > 8 ? (front ? 0.03 : -0.05) : z; };
}
