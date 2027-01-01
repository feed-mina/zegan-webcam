/*
 * 마법사 의상: 앞이 열린 긴 로브(안감과 금색 띠), 넓은 종 소매, 뒤로 젖힌 두건, 조끼와 단추, 줄무늬 목도리, 뾰족모자.
 * 직접 디자인한 모양이다. 특정 작품의 이름, 문양, 상징, 글자는 넣지 않는다.
 * 허리 위는 몸의 겉면에서 바로 떠서 팔을 들어도 살을 따라가고, 허리 아래는 몸의 둘레를 잰 통으로 만든다.
 * 통은 허리에서 윗부분의 바로 바깥에 맞춰 시작하고, 아래로는 두 다리와 무릎을 따라간다. 그래서 이음매가 허리에 실선 하나로만 남는다.
 */
import * as THREE from 'three'; import { cloth, fields, girth, limbs, sew } from './clothes.js'; import { finder } from './borrow.js';
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k, lin = (v) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4);
/** 처음 색 (sRGB 0~255). accent 는 안감과 목도리의 줄 하나, pale 은 목도리의 다른 줄 */
export const WIZARD = { robe: [50, 52, 80], accent: [102, 62, 136], vest: [86, 82, 98], trim: [202, 164, 92], pale: [224, 204, 156] };
/** 목도리의 두 번째 줄 색: 고른 색이 밝으면 짙은 색을, 어두우면 밝은 색을 짝짓는다 */
export const pairOf = (c) => (0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]) > 0.32 ? [58, 56, 70] : WIZARD.pale);

/** 격자 천: 가로 cols, 세로 rows 칸. spot(u, t) 는 { p: [x, y, z], w: [[뼈 이름, 몫], …], c: [r, g, b] (없어도 된다) }, u 와 t 는 0~1. closed 면 가로로 이어 붙인다 */
export function sheet(body, cols, rows, spot, closed = false) {
  const at = [], index = [], bones = [], weight = [], ink = [], wide = closed ? cols : cols + 1, rig = [...body.rigJoints], id = (name) => rig.indexOf(body.jointIndex.get(name));
  for (let r = 0; r <= rows; r++) for (let c = 0; c < wide; c++) {
    const o = spot(c / cols, r / rows), sum = new Map(); for (const [name, w] of o.w) if (w > 1e-4 && body.jointIndex.has(name)) sum.set(name, (sum.get(name) || 0) + w);
    const top = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4), all = top.reduce((s, x) => s + x[1], 0) || 1; at.push(...o.p); if (o.c) ink.push(...o.c); for (let k = 0; k < 4; k++) { bones.push(top[k] ? id(top[k][0]) : 0); weight.push(top[k] ? top[k][1] / all : 0); }
    if (r && (closed || c < cols)) { const a = (r - 1) * wide + c, b = (r - 1) * wide + (c + 1) % wide; index.push(a, a + wide, b, b, a + wide, b + wide); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); if (ink.length) g.setAttribute('color', new THREE.Float32BufferAttribute(ink, 3)); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(bones, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4)); g.setIndex(index); g.computeVertexNormals(); return g;
}
/** 몸통 둘레의 천이 따라갈 뼈: 높이에 맞는 등뼈 둘, 다리 관절 아래는 두 다리, 무릎 아래는 종아리 */
export function follow(J) {
  const back = ['hips', 'spine_1', 'spine_2', 'spine_3'].map((k) => [k, J(k)[1]]), joint = J('left_leg')[1], knee = J('left_knee')[1];
  return (x, y) => { const legs = 0.97 * ss(joint + 0.07, joint - 0.07, y), low = ss(knee + 0.1, knee - 0.1, y), left = ss(-0.11, 0.11, x), out = [['left_leg', legs * left * (1 - low)], ['right_leg', legs * (1 - left) * (1 - low)], ['left_knee', legs * left * low], ['right_knee', legs * (1 - left) * low]]; let k = 0; while (k < 2 && y > back[k + 1][1]) k++; const t = cl((y - back[k][1]) / (back[k + 1][1] - back[k][1]), 0, 1); out.push([back[k][0], (1 - t) * (1 - legs)], [back[k + 1][0], t * (1 - legs)]); return out; };
}
/** 둘레를 따라 잰 값의 빈 칸을 이웃 값으로 채우고 고르게 편다. empty 는 비었다는 표시 값 */
export function evenRing(list, empty, wide = 2) {
  const n = list.length, a = Float32Array.from(list); for (let pass = 0; pass < n && a.some((v) => v === empty); pass++) { const was = Float32Array.from(a); for (let i = 0; i < n; i++) if (was[i] === empty) { const l = was[(i + n - 1) % n], r = was[(i + 1) % n]; if (l !== empty || r !== empty) a[i] = l === empty ? r : r === empty ? l : (l + r) / 2; } }
  return a.map((_, i) => { let s = 0, w = 0; for (let d = -wide; d <= wide; d++) { const k = wide + 1 - Math.abs(d); s += a[(i + d + n) % n] * k; w += k; } return s / w; });
}
/** 한 줄로 늘어선 값의 빈 칸을 가까운 값으로 채우고 고르게 편다. 둘레와 달리 양 끝이 이어지지 않는다 */
export function evenLine(list, empty, wide = 2) {
  const n = list.length, a = Float32Array.from(list); let last = empty; for (let i = 0; i < n; i++) { if (a[i] === empty) a[i] = last; else last = a[i]; } last = empty; for (let i = n - 1; i >= 0; i--) { if (a[i] === empty) a[i] = last; else last = a[i]; }
  return a.map((_, i) => { let s = 0, w = 0; for (let d = -wide; d <= wide; d++) { const k = wide + 1 - Math.abs(d); s += a[cl(i + d, 0, n - 1)] * k; w += k; } return s / w; });
}
/**
 * 로브, 소매, 두건, 조끼, 단추, 목도리. parts 는 [모양, 재질] 목록, hidden 은 넓은 소매 속에 들어가 그리지 않을 살(점마다 1)이다.
 * color: 로브 색, accent: 안감과 목도리 색, scarf: 목도리를 두를지
 */
export function robe(body, skin, { robe: color = WIZARD.robe, accent = WIZARD.accent, vest = WIZARD.vest, trim = WIZARD.trim, scarf = true } = {}) {
  const J = (name) => body.bindJoints.subarray(body.jointIndex.get(name) * 3, body.jointIndex.get(name) * 3 + 3), part = limbs(body), hips = J('hips'), neck = J('neck'), waist = hips[1] + 0.10, hem = J('left_foot')[1] + 0.035, along = follow(J), parts = [], n = body.vertexCount, P = body.identityVertices, hidden = new Uint8Array(n);
  const inner = new Uint8Array(n); for (const v of body.innerVertices) inner[v] = 1;
  const names = Array.from({ length: body.deformationJointCount }, (_, d) => body.jointNames[body.rigJoints[d]]), near = finder(skin, n, 0.02, (v) => !inner[v] && part.arm[v] < 0.3), like = (x, y, z) => { const [v] = near(x, y, z, 8); return v < 0 ? [] : [0, 1, 2, 3].map((k) => [names[body.skinIndices[v * 4 + k]], body.skinWeights[v * 4 + k] / 65535]); }, blend = (a, b, k) => [...a.map(([name, w]) => [name, w * (1 - k)]), ...b.map(([name, w]) => [name, w * k])];
  const gold = cloth(trim, { knit: 0.12, crease: 0.1 }), felt = cloth(color, { crease: 0.45, sheen: 0.9 }), lined = cloth(color, { crease: 0.45, sheen: 0.9, lining: accent });

  // ---------- 윗부분: 어깨에서 허리까지 몸에서 바로 뜬다. 앞이 열려 있고 아래로 갈수록 몸에서 더 뜬다 ----------
  const base = fields(body, part, { sleeve: 0.17 }).shirt, front = (v) => P[v * 3 + 2] > neck[2] - 0.01, lapel = (y) => 0.050 + 0.045 * cl((neck[1] - y) / 0.5, 0, 1);
  // 밑단은 허리보다 tuck 만큼 아래에 두고 몸 쪽으로 좁혀서 긴 자락 속에 넣는다. 천의 모서리는 펴는 동안 둥글게 말리는데, 그 자리가 자락 속에 숨어서 허리에서는 앞섶이 곧게 이어진다
  const tuck = 0.073, cz = neck[2] - 0.012, coat = Float32Array.from(base, (f, v) => (f <= -1 || part.arm[v] > 0.5 ? f : Math.min(f, P[v * 3 + 1] - (waist - tuck), Math.max(Math.hypot(P[v * 3], P[v * 3 + 2] - cz) - 0.088, neck[1] - 0.05 - P[v * 3 + 1]), front(v) ? Math.abs(P[v * 3]) - lapel(P[v * 3 + 1]) - (P[v * 3 + 1] < waist - 0.018 ? 0.03 + 0.5 * (waist - 0.018 - P[v * 3 + 1]) : 0) : 1)));      // 목둘레는 넓게: 로브는 목에 올라붙지 않고 어깨에 얹힌다. 허리 아래는 앞을 더 잘라 자락의 띠 뒤에 숨긴다
  const top = sew(body, coat, { gap: (x, y, z, v) => (part.arm[v] > 0.5 ? 0.024 : (0.024 + 0.024 * ss(neck[1] - 0.16, waist, y)) * (1 - 0.72 * ss(waist - 0.014, waist - 0.058, y))), loose: 40, hem: 0.004, skin, pin: (x, y, z) => (z > neck[2] + 0.01 && Math.abs(Math.abs(x) - lapel(y)) < 0.012 ? ss(waist + 0.07, waist + 0.02, y) * ss(waist - 0.03, waist - 0.02, y) : 0) }), cp = top.attributes.position.array;      // 허리께의 앞섶은 곧게 남긴다
  // 앞섶의 가장자리가 실제로 놓인 자리(높이마다 가장 안쪽 x)를 잰다. 금색 띠와 아래 통의 가장자리가 이 선을 따른다.
  // 식 하나로 맞추면 곧게 남긴 허리께와 둥글게 펴진 가슴께를 함께 따라가지 못해서 띠의 너비가 달라진다. 그래서 잰 값을 그대로 표로 쓴다
  const from = neck[1] - 0.05, span = from - (waist - 0.015), bins = 24, inside = new Float32Array(bins).fill(9); for (let i = 0; i < cp.length; i += 3) { if (cp[i + 2] < neck[2] + 0.02) continue; const k = Math.floor((from - cp[i + 1]) / span * bins); if (k >= 0 && k < bins) inside[k] = Math.min(inside[k], Math.abs(cp[i])); }
  const lineX = inside.some((v) => v < 1) ? evenLine(inside, 9, 1) : Float32Array.from(inside, (_, k) => lapel(from - (k + 0.5) / bins * span)), edgeAt = (y) => { const f = cl((from - y) / span * bins - 0.5, 0, bins - 1.001), k = Math.floor(f); return mix(lineX[k], lineX[k + 1], f - k); };
  const band = 0.015, wool = cloth(color, { crease: 0.45, sheen: 0.9, lining: accent, edge: { color: trim, front: neck[2] + 0.02, above: waist - 0.03, from, span, wide: Array.from({ length: 16 }, (_, i) => edgeAt(from - span * i / 15) + band) } });
  parts.push([top, wool]);

  // ---------- 긴 자락: 허리에서 발목까지 퍼지며 내려오는 통. 맨 위는 윗부분의 바로 바깥에 맞춘다 ----------
  const A = 48, rows = 40, slot = (x, z) => ((Math.round((Math.atan2(x, z - hips[2]) / Math.PI / 2 + 1) * A) % A) + A) % A, rim = new Float32Array(A), count = new Float32Array(A);
  for (let i = 0; i < cp.length; i += 3) if (Math.abs(cp[i + 1] - waist) < 0.012) { const k = slot(cp[i], cp[i + 2]); rim[k] += Math.hypot(cp[i], cp[i + 2] - hips[2]); count[k]++; } for (let k = 0; k < A; k++) if (count[k]) rim[k] /= count[k];
  const round = girth(body, skin, part, waist, hem, rows), ring = [rim.some((v) => v > 0) ? evenRing(rim, 0, 0).map((r) => r + 0.006) : round[0].map((r) => r + 0.05)]; for (let r = 1; r <= rows; r++) ring.push(Float32Array.from(round[r], (g, i) => Math.max(g + 0.019, ring[r - 1][i])));
  const pleats = 15, radius = (turn, t) => { const f = ((turn / Math.PI / 2) % 1 + 1) % 1 * A, k = Math.floor(f), r = Math.min(rows - 1, Math.floor(t * rows)), h = t * rows - r, at = (q) => mix(ring[q][k % A], ring[q][(k + 1) % A], f - k); return mix(at(r), at(r + 1), h) + 0.105 * t ** 1.25 + Math.cos(turn * pleats) * 0.015 * ss(0.08, 0.7, t); };
  // 통의 앞 가장자리는 윗부분의 앞섶보다 3mm 바깥에서 시작한다. 금색 띠가 그 가장자리를 4mm 넘게 덮어서, 띠의 안쪽 끝이 윗부분의 띠와 한 줄로 이어지고 통의 가장자리는 띠 밑에 숨는다
  const turnOf = (x, t, out = 0, a = 0.5) => { for (let i = 0; i < 5; i++) a = Math.asin(cl(x / (radius(a, t) + out), 0, 0.95)); return a; }, gapX = (t) => edgeAt(waist) + 0.003 + 0.045 * t, memo = new Map(), open = (t) => { if (!memo.has(t)) memo.set(t, turnOf(gapX(t), t)); return memo.get(t); };
  const fall = (turn, t, out = 0) => { const R = radius(turn, t) + out, y = mix(waist, hem, t), x = Math.sin(turn) * R, z = hips[2] + Math.cos(turn) * R, k = ss(0, 0.16, waist - y); return { p: [x, y, z], w: k < 1 ? blend(like(x, y, z), along(x, y), k) : along(x, y) }; }, swing = (u, t, out) => { const a = open(t); return fall(mix(a, Math.PI * 2 - a, u), t, out); };
  const lip = 0.004, rise = 0.0022, trimTurn = (t, u) => turnOf(gapX(t) + mix(-lip, band - 0.003, u), t, rise, open(t));      // 띠는 x 로 잰 자리에 둔다: 앞에서 본 너비가 윗부분의 띠와 같다
  parts.push([sheet(body, 150, rows, (u, t) => swing(u, t)), lined], [sheet(body, 150, 2, (u, t) => { const low = 1 - 0.022 * (1 - t), a = trimTurn(low, 0); return fall(mix(a, Math.PI * 2 - a, u), low, rise); }), gold]);
  for (const side of [0, 1]) parts.push([sheet(body, 3, rows, (u, t) => fall(side ? Math.PI * 2 - trimTurn(t, 1 - u) : trimTurn(t, u), t, rise)), gold]);

  // ---------- 종 모양 소매: 위는 팔에 붙고 손목 쪽으로 넓어지며 아래로 처진다 ----------
  for (const s of ['left', 'right']) {
    const a = J(s + '_arm'), e = J(s + '_elbow'), h = J(s + '_hand'), V = (p) => new THREE.Vector3(...p), up = V(e).sub(V(a)), low = V(h).sub(V(e)), U = up.length(), L = low.length(), dir = V(h).sub(V(a)).normalize(), sag = new THREE.Vector3(0, -1, 0).addScaledVector(dir, dir.y).normalize(), cross = new THREE.Vector3().crossVectors(dir, sag); up.normalize(); low.normalize();
    const path = (d) => (d < U ? V(a).addScaledVector(up, d) : V(e).addScaledVector(low, d - U)), full = U + L, steps = 24, thick = new Float32Array(steps + 1), start = 0.085, to = full + 0.015, mine = (v) => part.arm[v] > 0.5 && (P[v * 3] > 0) === (a[0] > 0);
    for (let v = 0; v < n; v++) if (mine(v)) {
      const q = new THREE.Vector3(skin[v * 3], skin[v * 3 + 1], skin[v * 3 + 2]), d = q.clone().sub(V(a)).dot(dir), k = Math.round((d - start) / (to - start) * steps), reach = new THREE.Vector3(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]).sub(V(a)).dot(up);
      if (reach > 0.175 && reach < U + 0.085) hidden[v] = 1;      // 겉소매 속의 팔은 그리지 않는다: 팔을 굽혀도 팔꿈치가 소매를 뚫고 나오지 않는다
      if (k < 0 || k > steps || d > full - 0.02) continue; const far = q.distanceTo(path(d)); for (let i = Math.max(0, k - 1); i <= Math.min(steps, k + 1); i++) thick[i] = Math.max(thick[i], far);
    }
    for (let i = 1; i <= steps; i++) thick[i] = Math.max(thick[i], thick[i - 1] * 0.97);
    const tube = (out) => (u, t) => { const phi = -u * Math.PI * 2, d = mix(start, to, t), k = t * steps, i = Math.min(steps - 1, Math.floor(k)), fit = mix(thick[i], thick[i + 1], k - i) + 0.015, bell = 0.09 * ss(0.25, 1, t) * t, R = fit + bell + Math.cos(phi * 7) * 0.004 * ss(0.4, 1, t) + out, c = path(d).addScaledVector(sag, bell * 0.85 + Math.cos(phi) * R).addScaledVector(cross, Math.sin(phi) * R).addScaledVector(dir, 0.045 * ss(0.5, 1, t) * Math.cos(phi)), bend = ss(U - 0.06, U + 0.06, d); return { p: c.toArray(), w: [[s + '_arm', 1 - bend], [s + '_elbow', bend]] }; };
    const spot = (d) => (d - start) / (to - start);      // 어깨에서 d 만큼 내려온 자리
    parts.push([sheet(body, 48, 26, tube(0), true), lined], [sheet(body, 48, 2, (u, t) => tube(0.0022)(u, 1 - 0.035 * (1 - t)), true), gold], [sheet(body, 48, 2, (u, t) => tube(0.0025)(u, mix(spot(0.181), spot(0.194), t)), true), gold]);      // 소매 끝의 띠와, 윗부분의 짧은 소매 바로 아래에 두른 띠
  }

  // ---------- 뒤로 젖힌 두건: 목둘레에 얹힌 두툼한 깃과, 등에 늘어진 자루 ----------
  // 옷(윗부분)의 높이를 목둘레의 방향과 거리마다 재고 고르게 편 다음, 그 면 위에 납작한 둔덕으로 얹는다. 점마다 가까운 살을 찾으면 울퉁불퉁해진다
  const S = 64, near0 = 0.075, step = 0.018, bands = 4, high = Array.from({ length: bands }, () => new Float32Array(S).fill(-9));
  for (let i = 0; i < cp.length; i += 3) { const x = cp[i], y = cp[i + 1], z = cp[i + 2] - cz; if (y > neck[1] + 0.07 || y < neck[1] - 0.12) continue; const j = Math.floor((Math.hypot(x, z) - near0) / step); if (j < 0 || j >= bands) continue; const k = ((Math.round((Math.atan2(x, -z) / Math.PI / 2 + 0.5) * S) % S) + S) % S; high[j][k] = Math.max(high[j][k], y); }
  const lift = high.map((l) => (l.some((v) => v > -9) ? evenRing(l, -9, 3) : null)); for (let j = 0; j < bands; j++) if (!lift[j]) lift[j] = lift.find(Boolean) || new Float32Array(S).fill(neck[1]);
  const lie = (a, r) => { const f = ((a / Math.PI / 2 + 0.5) % 1 + 1) % 1 * S, k = Math.floor(f), g = cl((r - near0) / step - 0.5, 0, bands - 1.001), j = Math.floor(g), at = (q) => mix(lift[q][k % S], lift[q][(k + 1) % S], f - k); return mix(at(j), at(j + 1), g - j); };
  const collar = (u, t) => { const a = mix(-2.2, 2.2, t), phi = u * Math.PI * 2, rear = ((1 + Math.cos(a)) / 2) ** 2, fade = ss(2.2, 1.1, Math.abs(a)), wide = mix(0.022, 0.036, rear) * (0.3 + 0.7 * fade), tall = mix(0.014, 0.032, rear) * fade, r = mix(0.100, 0.110, rear) + Math.cos(phi) * wide, bump = Math.sin(phi) * tall * (Math.sin(phi) > 0 ? 1 : 0.2); return { p: [Math.sin(a) * r, lie(a, r) + 0.002 - 0.008 * (1 - fade) + bump, cz - Math.cos(a) * r], w: [['spine_3', 0.8], ['neck', 0.2]] }; };
  parts.push([sheet(body, 14, 64, collar, true), felt]);
  // 등의 모양: 가운데의 z 를 높이마다 재고, 옆으로 갈수록 앞으로 굽는 정도를 함께 잰다
  const B = 16, topY = neck[1] + 0.03, lowY = neck[1] - 0.29, mid = new Float32Array(B).fill(9), wing = new Float32Array(B).fill(9);
  for (let i = 0; i < cp.length; i += 3) { if (cp[i + 2] > neck[2]) continue; const k = Math.floor((topY - cp[i + 1]) / (topY - lowY) * B), x = Math.abs(cp[i]); if (k < 0 || k >= B) continue; if (x < 0.03) mid[k] = Math.min(mid[k], cp[i + 2]); else if (x > 0.05 && x < 0.08) wing[k] = Math.min(wing[k], cp[i + 2]); }
  const spineZ = evenRing(mid, 9, 2), sideZ = evenRing(wing, 9, 2), backZ = (x, y) => { const f = cl((topY - y) / (topY - lowY) * B - 0.5, 0, B - 1.001), k = Math.floor(f), z0 = mix(spineZ[k], spineZ[k + 1], f - k), z1 = mix(sideZ[k], sideZ[k + 1], f - k); return z0 + Math.max(0, z1 - z0) * (x / 0.065) ** 2; };
  const bag = (u, t) => { const phi = u * Math.PI * 2, y = mix(neck[1] + 0.02, neck[1] - 0.25, t), w = 0.088 * ss(-0.25, 0.22, t) * Math.max(0, 1 - t ** 1.7) ** 0.75 + 0.002, thick = 0.036 * ss(0, 0.2, t) * Math.max(0, 1 - t ** 3) ** 0.6 + 0.002, x = Math.cos(phi) * w; return { p: [x, y, backZ(x, y) - 0.002 - thick * (0.5 + 0.5 * Math.sin(phi))], w: along(x, y) }; };
  parts.push([sheet(body, 22, 20, bag, true), felt]);

  // ---------- 조끼: 목이 V 모양으로 파이고 앞에 단추가 있다 ----------
  const plain = fields(body, part, { sleeve: 0 }).shirt, wrap = Float32Array.from(plain, (f, v) => (part.arm[v] > 0.35 ? -Math.abs(part.arm[v] - 0.35) * 0.05 - 1e-4 : Math.min(P[v * 3 + 1] < hips[1] + 0.05 ? P[v * 3 + 1] - (hips[1] - 0.057) : f - 0.006, (0.35 - part.arm[v]) * 0.12, front(v) ? Math.abs(P[v * 3]) * 1.0 + (neck[1] - 0.115 - P[v * 3 + 1]) * 0.55 : 1))), body2 = sew(body, wrap, { gap: () => 0.0125, loose: 34, hem: 0.004, skin });
  parts.push([body2, cloth(vest, { crease: 0.25, sheen: 0.5 })]);
  const q = body2.attributes.position, places = [0.17, 0.235, 0.30, 0.365].map((d) => { const y = neck[1] - d; let z = -1; for (let i = 0; i < q.count; i++) if (Math.abs(q.getX(i)) < 0.02 && Math.abs(q.getY(i) - y) < 0.018) z = Math.max(z, q.getZ(i)); return [0, y, z]; }).filter((p) => p[2] > -1);
  for (const c of places) parts.push([sheet(body, 12, 6, (u, t) => { const a = u * Math.PI * 2, r = Math.sin(t * Math.PI / 2) * 0.0075, y = c[1] + Math.cos(a) * r; return { p: [c[0] + Math.sin(a) * r, y, c[2] + Math.cos(t * Math.PI / 2) * 0.004 + 0.001], w: along(0, y) }; }, true), gold]);

  // ---------- 줄무늬 목도리: 목에 한 번 두르고 두 끝을 앞으로 늘어뜨린다 ----------
  if (scarf) {
    const ink = [accent, pairOf(accent)].map((c) => c.map(lin)), knit = cloth([255, 255, 255], { knit: 0.16, crease: 0.3, sheen: 0.5, tinted: true }), ys = neck[1] + 0.036, R = 28, reach = new Float32Array(R);
    for (let v = 0; v < n; v++) { if (inner[v] || part.arm[v] > 0.3 || Math.abs(skin[v * 3 + 1] - ys) > 0.022) continue; const x = skin[v * 3], z = skin[v * 3 + 2] - neck[2], r = Math.hypot(x, z); if (r > 0.082) continue; const k = ((Math.round((Math.atan2(x, z) / Math.PI / 2 + 1) * R) % R) + R) % R; reach[k] = Math.max(reach[k], r); }
    const throat = evenRing(reach, 0, 2).map((r) => cl(r, 0.045, 0.075)), around = (a) => { const f = ((a / Math.PI / 2) % 1 + 1) % 1 * R, k = Math.floor(f); return mix(throat[k % R], throat[(k + 1) % R], f - k); };
    const loop = (u, t) => { const a = (t + 0.5) * Math.PI * 2, phi = u * Math.PI * 2, knot = Math.exp(-((Math.atan2(Math.sin(a), Math.cos(a)) / 0.45) ** 2)), rc = around(a) + 0.017 + 0.005 * knot + Math.cos(phi) * (0.0155 + 0.002 * Math.sin(a * 5)), y = ys - 0.011 * Math.cos(a) + Math.sin(phi) * (0.026 + 0.003 * Math.cos(a * 3) + 0.004 * knot) + 0.003 * Math.sin(a * 2 + 0.7); return { p: [Math.sin(a) * rc, y, neck[2] + Math.cos(a) * rc], w: [['spine_3', 0.75], ['neck', 0.25]], c: ink[Math.floor(t * 16 - 1e-6) % 2] }; };
    parts.push([sheet(body, 12, 128, loop, true), knit]);
    // 가슴의 앞면(살)이 어디 있는지 재서 그 위에 끝자락을 놓는다. 위쪽은 고리 속에서 시작해 가슴으로 내려온다
    // 로브의 앞섶과 겹치는 곳에서는 앞섶 위에 얹는다: 앞섶의 앞면을 가로 1cm, 세로 1.5cm 칸마다 재 둔다
    const y0 = ys - 0.016, rowsN = 34, X = 21, lap = Array.from({ length: rowsN }, () => new Float32Array(X).fill(-9)); for (let i = 0; i < cp.length; i += 3) { if (cp[i + 2] < neck[2]) continue; const k = Math.round((y0 - cp[i + 1]) / 0.015), c = Math.round(cp[i] / 0.01) + 10; if (k >= 0 && k < rowsN && c >= 0 && c < X) lap[k][c] = Math.max(lap[k][c], cp[i + 2]); }
    const over = (x, y) => { const k = cl(Math.round((y0 - y) / 0.015), 0, rowsN - 1), c = cl(Math.round(x / 0.01) + 10, 0, X - 1); let z = -9; for (let i = Math.max(0, k - 1); i <= Math.min(rowsN - 1, k + 1); i++) for (let j = Math.max(0, c - 1); j <= Math.min(X - 1, c + 1); j++) z = Math.max(z, lap[i][j]); return z; };
    for (const [cx, long] of [[0.043, 0.40], [-0.043, 0.27]]) {
      const cols = [-0.04, 0, 0.04].map((dx) => { const z = new Float32Array(rowsN).fill(-9); for (let v = 0; v < n; v++) { if (inner[v] || part.arm[v] > 0.3 || skin[v * 3 + 2] < neck[2]) continue; const k = Math.round((y0 - skin[v * 3 + 1]) / 0.015); if (k < 0 || k >= rowsN || Math.abs(skin[v * 3] - cx - dx) > 0.022) continue; z[k] = Math.max(z[k], skin[v * 3 + 2]); } return evenLine(z, -9, 2); });
      const chest = (x, y) => { const f = cl((y0 - y) / 0.015, 0, rowsN - 1.001), k = Math.floor(f), g = cl((x - cx) / 0.04, -1, 1), a = g < 0 ? cols[0] : cols[2], zc = mix(cols[1][k], cols[1][k + 1], f - k), zs = mix(a[k], a[k + 1], f - k); return mix(zc, zs, Math.abs(g)); };
      const start = neck[2] + around(Math.atan2(cx, 0.07)) + 0.015, bands = Math.round(long / 0.045), tail = (u, t) => { const phi = u * Math.PI * 2, y = y0 - long * t, w = mix(0.015, 0.036, ss(0.03, 0.2, t)) * (1 - 0.25 * ss(0.985, 1, t)), x = cx + Math.cos(phi) * w + 0.004 * Math.sin(t * 9 + cx * 40) * ss(0.1, 0.3, t), z = mix(start, Math.max(chest(x, y) + 0.027, over(x, y) + 0.009), ss(0.04, 0.24, t)); return { p: [x, y, z + Math.sin(phi) * 0.0055 + 0.003 * Math.sin(t * 13 + cx * 30) * ss(0.1, 0.3, t)], w: along(x, y), c: ink[Math.floor(t * bands - 1e-6) % 2] }; };
      parts.push([sheet(body, 14, bands * 8, tail, true), knit]);
    }
  }
  return { parts, hidden };
}

/** 뾰족모자. 머리카락(hair: 점들)과 머리가 모두 안에 들어가게 둘레를 잰다 */
export function hat(body, skin, hair, { robe: color = WIZARD.robe, accent: lining = WIZARD.accent, trim = WIZARD.trim } = {}) {
  const head = body.jointIndex.get('head') * 3, hy = body.bindJoints[head + 1]; let top = 0; for (let v = 0; v < body.vertexCount; v++) top = Math.max(top, skin[v * 3 + 1]); const brim = top - 0.068, tilt = 0.20, centre = body.bindJoints[head + 2] - 0.012, tall = 0.30, A = 24, wall = Array.from({ length: 12 }, () => new Float32Array(A).fill(0.06));
  const level = (y, z) => y - brim - (z - centre) * tilt;      // 앞이 조금 들린 모자의 높이
  const take = (p, pad) => { for (let i = 0; i < p.length; i += 3) { if (p[i + 1] < hy) continue; const h = level(p[i + 1], p[i + 2]); if (h < -0.01 || h > 0.12) continue; const k = Math.min(11, Math.max(0, Math.floor(h * 100))), a = Math.round((Math.atan2(p[i], p[i + 2] - centre) / Math.PI / 2 + 1) * A) % A, r = Math.hypot(p[i], p[i + 2] - centre) + pad; for (let d = -1; d < 2; d++) wall[k][(a + d + A) % A] = Math.max(wall[k][(a + d + A) % A], r); } }; take(skin, 0.009); take(hair, 0.004);
  for (let k = 10; k >= 0; k--) for (let a = 0; a < A; a++) wall[k][a] = Math.max(wall[k][a], wall[k + 1][a]); const smooth = wall.map((l) => l.map((_, i) => { let s = 0, w = 0; for (let d = -3; d <= 3; d++) { const g = 4 - Math.abs(d); s += l[(i + d + A) % A] * g; w += g; } return Math.max(s / w, l[i] * 0.985); }));
  const reach = (turn, h) => { const f = ((turn / Math.PI / 2) % 1 + 1) % 1 * A, i = Math.floor(f), k = cl(h * 100, 0, 11), j = Math.min(10, Math.floor(k)), at = (q) => mix(smooth[q][i % A], smooth[q][(i + 1) % A], f - i); return h > 0.11 ? 0 : mix(at(j), at(j + 1), k - j); }, w = [['head', 1]];
  const put = (turn, r, h) => { const x = Math.sin(turn) * r, z = Math.cos(turn) * r; return { p: [x, brim + h + z * tilt, centre + z], w }; }, wool = cloth(color, { crease: 0.3, sheen: 0.9, lining: lining.map((v) => v * 0.6) }), gold = cloth(trim, { knit: 0.12, crease: 0.1 });      // 챙 아래는 그늘이 지는 곳이라 안감을 어둡게 쓴다
  const cone = (out) => (u, t) => { const turn = u * Math.PI * 2, h = tall * t, line = reach(turn, 0) * (1 - t) ** 0.92 * (1 - 0.10 * Math.sin(t * Math.PI)), r = Math.max(line, reach(turn, h) * ss(0.13, 0.10, h)) + out + Math.sin(t * 34 + Math.cos(turn) * 1.3) * 0.0035 * ss(0.3, 0.5, t) * (1 - t), o = put(turn, r, h), bend = ss(0.45, 1, t); o.p[0] += bend ** 2 * 0.055; o.p[2] -= bend ** 1.5 * 0.085; o.p[1] -= bend ** 2 * 0.045; return o; };
  const rim = (u, t) => { const turn = u * Math.PI * 2, R = reach(turn, 0), r = R + t * 0.085; return put(turn, r, -0.016 * t ** 2 + Math.cos(turn * 2 + 0.5) * 0.011 * t ** 2); };
  return [[sheet(body, 60, 34, (u, t) => cone(0)(u, 1 - t), true), wool], [sheet(body, 60, 8, rim, true), wool], [sheet(body, 60, 3, (u, t) => cone(0.003)(u, mix(0.115, 0.01, t)), true), gold], [sheet(body, 60, 2, (u, t) => { const o = rim(u, mix(0.95, 1, t)); o.p[1] += 0.0016; return o; }, true), gold]];
}
