/*
 * 마법사 의상: 앞이 열린 긴 로브(안감과 금색 테두리), 종 모양 소매, 어깨 덮개, 뒤로 젖힌 두건, 조끼와 단추, 뾰족모자.
 * 직접 디자인한 모양이다. 특정 작품의 문양, 상징, 기숙사 색은 넣지 않는다.
 * 옷감은 살이 아니라 몸의 둘레를 잰 통에서 만들고, 허리 위는 등뼈, 아래는 두 다리와 무릎을 따라간다.
 */
import * as THREE from 'three'; import { cloth, fields, girth, limbs, sew } from './clothes.js'; import { finder } from './borrow.js';
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k;
export const WIZARD = { robe: [44, 46, 74], lining: [116, 52, 84], vest: [72, 66, 84], trim: [202, 164, 92], hat: [44, 46, 74] };

/** 격자 천: 가로 cols, 세로 rows 칸. spot(u, t) 는 { p: [x, y, z], w: [[뼈 이름, 몫], …] }, u 와 t 는 0~1. closed 면 가로로 이어 붙인다 */
export function sheet(body, cols, rows, spot, closed = false) {
  const at = [], index = [], bones = [], weight = [], wide = closed ? cols : cols + 1, rig = [...body.rigJoints], id = (name) => rig.indexOf(body.jointIndex.get(name));
  for (let r = 0; r <= rows; r++) for (let c = 0; c < wide; c++) { const { p, w } = spot(c / cols, r / rows), top = w.filter((x) => x[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4), all = top.reduce((s, x) => s + x[1], 0); at.push(...p); for (let k = 0; k < 4; k++) { bones.push(top[k] ? id(top[k][0]) : 0); weight.push(top[k] ? top[k][1] / all : 0); } if (r && (closed || c < cols)) { const a = (r - 1) * wide + c, b = (r - 1) * wide + (c + 1) % wide; index.push(a, a + wide, b, b, a + wide, b + wide); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(bones, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4)); g.setIndex(index); g.computeVertexNormals(); return g;
}
/** 몸통 둘레의 천이 따라갈 뼈: 높이에 맞는 등뼈 둘, 다리 관절 아래는 두 다리, 무릎 아래는 종아리 */
export function follow(J) {
  const back = ['hips', 'spine_1', 'spine_2', 'spine_3'].map((k) => [k, J(k)[1]]), joint = J('left_leg')[1], knee = J('left_knee')[1];
  return (x, y) => { const legs = 0.97 * ss(joint + 0.07, joint - 0.07, y), low = ss(knee + 0.1, knee - 0.1, y), left = ss(-0.11, 0.11, x), out = [['left_leg', legs * left * (1 - low)], ['right_leg', legs * (1 - left) * (1 - low)], ['left_knee', legs * left * low], ['right_knee', legs * (1 - left) * low]]; let k = 0; while (k < 2 && y > back[k + 1][1]) k++; const t = cl((y - back[k][1]) / (back[k + 1][1] - back[k][1]), 0, 1); out.push([back[k][0], (1 - t) * (1 - legs)], [back[k + 1][0], t * (1 - legs)]); return out; };
}

/** 로브, 소매, 두건, 조끼, 단추. [모양, 재질] 목록을 돌려준다 */
export function robe(body, skin, { robe: color = WIZARD.robe, lining = WIZARD.lining, vest = WIZARD.vest, trim = WIZARD.trim } = {}) {
  const J = (name) => body.bindJoints.subarray(body.jointIndex.get(name) * 3, body.jointIndex.get(name) * 3 + 3), part = limbs(body), hips = J('hips'), neck = J('neck'), chest = J('spine_3')[1] + 0.055, hem = J('left_foot')[1] + 0.035, along = follow(J), parts = [], wool = cloth(color, { crease: 0.3, lining }), gold = cloth(trim, { knit: 0.12, crease: 0.1 }), n = body.vertexCount, P = body.identityVertices;
  // 긴 자락. 가슴에서 발목까지 퍼지며 내려오고 앞이 열려 있다
  const rows = 46, round = girth(body, skin, part, chest, hem, rows), A = round[0].length, pleats = 15; for (let r = 0; r <= rows; r++) for (let i = 0; i < A; i++) round[r][i] = Math.max(round[r][i] + 0.019, r ? round[r - 1][i] : 0);
  const fall = (turn, t, out = 0) => { const f = ((turn / Math.PI / 2) % 1 + 1) % 1 * A, k = Math.floor(f), r = Math.min(rows - 1, Math.floor(t * rows)), h = t * rows - r, ring = (q) => mix(round[q][k % A], round[q][(k + 1) % A], f - k), R = mix(ring(r), ring(r + 1), h) + 0.115 * ss(0.2, 1, t) * t + Math.cos(turn * pleats) * 0.012 * ss(0.25, 0.8, t) + out, y = mix(chest, hem, t), x = Math.sin(turn) * R; return { p: [x, y, hips[2] + Math.cos(turn) * R], w: along(x, y) }; };
  const open = (t) => 0.34 + 0.16 * ss(0.1, 1, t), swing = (u, t, out) => fall(mix(open(t), Math.PI * 2 - open(t), u), t, out);
  parts.push([sheet(body, 150, rows, (u, t) => swing(u, t)), wool]);
  parts.push([sheet(body, 150, 2, (u, t) => swing(u, 1 - 0.022 * (1 - t), 0.0022)), gold]); for (const side of [0, 1]) parts.push([sheet(body, 3, rows, (u, t) => swing(side ? 1 - 0.013 * (1 - u) : 0.013 * u, t, 0.0022)), gold]);
  // 어깨 덮개: 로브의 윗부분. 팔을 들어도 살을 따라가게 몸에서 바로 뜬다
  const base = fields(body, part, { sleeve: 0.17 }).shirt, cape = Float32Array.from(base), front = (v) => P[v * 3 + 2] > neck[2] - 0.01; for (let v = 0; v < n; v++) { if (part.arm[v] <= 0.5) cape[v] = Math.min(cape[v], P[v * 3 + 1] - (chest - 0.045)); if (front(v) && base[v] > -1) cape[v] = Math.min(cape[v], Math.abs(P[v * 3]) - 0.052); }
  const over = { gap: () => 0.025, loose: 40, hem: 0.006, skin }; parts.push([sew(body, cape, over), wool]);
  { const band = Float32Array.from(cape, (v, i) => (front(i) || part.arm[i] > 0.5 || P[i * 3 + 1] < chest + 0.05 ? Math.min(v + 0.001, 0.011 - v) : -1)); parts.push([sew(body, band, { ...over, gap: () => 0.0275, loose: 6 }), gold]); }
  // 종 모양 소매: 위는 팔에 붙고 손목 쪽으로 넓어지며 아래로 처진다
  for (const s of ['left', 'right']) {
    const a = J(s + '_arm'), e = J(s + '_elbow'), h = J(s + '_hand'), V = (p) => new THREE.Vector3(...p), up = V(e).sub(V(a)), low = V(h).sub(V(e)), U = up.length(), L = low.length(), dir = V(h).sub(V(a)).normalize(), sag = new THREE.Vector3(0, -1, 0).addScaledVector(dir, dir.y).normalize(), cross = new THREE.Vector3().crossVectors(dir, sag); up.normalize(); low.normalize();
    const line = (d) => (d < U ? V(a).addScaledVector(up, d) : V(e).addScaledVector(low, d - U)), full = U + L, steps = 24, thick = new Float32Array(steps + 1), from = 0.10, to = full + 0.015, mine = (v) => part.arm[v] > 0.5 && (P[v * 3] > 0) === (a[0] > 0);
    for (let v = 0; v < n; v++) if (mine(v)) { const q = new THREE.Vector3(skin[v * 3], skin[v * 3 + 1], skin[v * 3 + 2]), d = q.clone().sub(V(a)).dot(dir), k = Math.round((d - from) / (to - from) * steps); if (k < 0 || k > steps || d > full - 0.02) continue; const far = q.distanceTo(line(d)); for (let i = Math.max(0, k - 1); i <= Math.min(steps, k + 1); i++) thick[i] = Math.max(thick[i], far); } for (let i = 1; i <= steps; i++) thick[i] = Math.max(thick[i], thick[i - 1] * 0.97);
    const tube = (out) => (u, t) => { const phi = u * Math.PI * 2, d = mix(from, to, t), k = t * steps, i = Math.min(steps - 1, Math.floor(k)), fit = mix(thick[i], thick[i + 1], k - i) + 0.013, bell = 0.085 * ss(0.3, 1, t) * t, R = fit + bell + Math.cos(phi * 7) * 0.004 * ss(0.4, 1, t) + out, c = line(d).addScaledVector(sag, bell * 0.85 + Math.cos(phi) * R).addScaledVector(cross, Math.sin(phi) * R).addScaledVector(dir, 0.045 * ss(0.5, 1, t) * Math.cos(phi)), bend = ss(U - 0.06, U + 0.06, d); return { p: c.toArray(), w: [[s + '_arm', 1 - bend], [s + '_elbow', bend]] }; };
    parts.push([sheet(body, 48, 26, tube(0), true), wool], [sheet(body, 48, 2, (u, t) => tube(0.0022)(u, 1 - 0.035 * (1 - t)), true), gold]);
  }
  // 뒤로 젖힌 두건: 목 둘레에 얹은, 등 쪽이 두툼한 주머니
  const inner = new Uint8Array(n); for (const v of body.innerVertices) inner[v] = 1; const near = finder(skin, n, 0.02, (v) => !inner[v] && part.arm[v] < 0.3), N = body.bindNormals;
  const hood = (out) => (u, t) => { const turn = mix(-2.35, 2.35, u), phi = t * Math.PI * 2, rear = ((1 + Math.cos(turn)) / 2) ** 2, size = mix(0.011, 0.040, rear), q = [Math.sin(turn) * mix(0.092, 0.104, rear), neck[1] + mix(-0.035, 0.005, rear), neck[2] - Math.cos(turn) * mix(0.085, 0.10, rear)], [v] = near(...q, 8), lift = 0.026 + size * 0.7, c = v < 0 ? q : [0, 1, 2].map((i) => skin[v * 3 + i] + N[v * 3 + i] * lift), o = [Math.sin(turn), 0, -Math.cos(turn)], flat = Math.cos(phi) * (size + out), tall = Math.sin(phi) * (size * 1.25 + out) - Math.max(0, Math.cos(phi)) * size * rear; return { p: [c[0] + o[0] * flat, c[1] + tall, c[2] + o[2] * flat], w: [['spine_3', 0.7], ['neck', 0.3]] }; };
  parts.push([sheet(body, 56, 18, hood(0)), wool]);
  // 조끼: 목이 V 모양으로 파이고 앞에 단추가 있다
  const plain = fields(body, part, { sleeve: 0 }).shirt, wrap = Float32Array.from(plain, (f, v) => (part.arm[v] > 0.35 ? -Math.abs(part.arm[v] - 0.35) * 0.05 - 1e-4 : Math.min(f - 0.006, (0.35 - part.arm[v]) * 0.12, front(v) ? Math.abs(P[v * 3]) * 1.0 + (neck[1] - 0.115 - P[v * 3 + 1]) * 0.55 : 1))), body2 = sew(body, wrap, { gap: () => 0.0125, loose: 34, hem: 0.004, skin });
  parts.push([body2, cloth(vest, { crease: 0.25 })]);
  const q = body2.attributes.position, dots = [], places = [0.17, 0.235, 0.30, 0.365].map((d) => { const y = neck[1] - d; let z = -1; for (let i = 0; i < q.count; i++) if (Math.abs(q.getX(i)) < 0.02 && Math.abs(q.getY(i) - y) < 0.018) z = Math.max(z, q.getZ(i)); return [0, y, z]; }).filter((p) => p[2] > -1);
  for (const c of places) dots.push([sheet(body, 12, 6, (u, t) => { const a = u * Math.PI * 2, r = Math.sin(t * Math.PI / 2) * 0.0075, y = c[1] + Math.cos(a) * r; return { p: [c[0] + Math.sin(a) * r, y, c[2] + Math.cos(t * Math.PI / 2) * 0.004 + 0.001], w: along(0, y) }; }, true), gold]);
  return [...parts, ...dots];
}

/** 뾰족모자. 머리카락(hair: 점들)과 머리가 모두 안에 들어가게 둘레를 잰다 */
export function hat(body, skin, hair, { hat: color = WIZARD.hat, lining = WIZARD.lining, trim = WIZARD.trim } = {}) {
  const head = body.jointIndex.get('head') * 3, hy = body.bindJoints[head + 1]; let top = 0; for (let v = 0; v < body.vertexCount; v++) top = Math.max(top, skin[v * 3 + 1]); const brim = top - 0.068, tilt = 0.20, centre = body.bindJoints[head + 2] - 0.012, tall = 0.30, A = 24, wall = Array.from({ length: 12 }, () => new Float32Array(A).fill(0.06));
  const level = (y, z) => y - brim - (z - centre) * tilt;      // 앞이 조금 들린 모자의 높이
  const take = (p, pad) => { for (let i = 0; i < p.length; i += 3) { if (p[i + 1] < hy) continue; const h = level(p[i + 1], p[i + 2]); if (h < -0.01 || h > 0.12) continue; const k = Math.min(11, Math.max(0, Math.floor(h * 100))), a = Math.round((Math.atan2(p[i], p[i + 2] - centre) / Math.PI / 2 + 1) * A) % A, r = Math.hypot(p[i], p[i + 2] - centre) + pad; for (let d = -1; d < 2; d++) wall[k][(a + d + A) % A] = Math.max(wall[k][(a + d + A) % A], r); } }; take(skin, 0.009); take(hair, 0.004);
  for (let k = 10; k >= 0; k--) for (let a = 0; a < A; a++) wall[k][a] = Math.max(wall[k][a], wall[k + 1][a]); const smooth = wall.map((l) => l.map((_, i) => { let s = 0, w = 0; for (let d = -3; d <= 3; d++) { const g = 4 - Math.abs(d); s += l[(i + d + A) % A] * g; w += g; } return Math.max(s / w, l[i] * 0.985); }));
  const reach = (turn, h) => { const f = ((turn / Math.PI / 2) % 1 + 1) % 1 * A, i = Math.floor(f), k = cl(h * 100, 0, 11), j = Math.min(10, Math.floor(k)), at = (q) => mix(smooth[q][i % A], smooth[q][(i + 1) % A], f - i); return h > 0.11 ? 0 : mix(at(j), at(j + 1), k - j); }, w = [['head', 1]];
  const put = (turn, r, h) => { const x = Math.sin(turn) * r, z = Math.cos(turn) * r; return { p: [x, brim + h + z * tilt, centre + z], w }; }, wool = cloth(color, { crease: 0.3, lining }), gold = cloth(trim, { knit: 0.12, crease: 0.1 });
  const cone = (out) => (u, t) => { const turn = u * Math.PI * 2, h = tall * t, line = reach(turn, 0) * (1 - t) ** 0.92 * (1 - 0.10 * Math.sin(t * Math.PI)), r = Math.max(line, reach(turn, h) * ss(0.13, 0.10, h)) + out + Math.sin(t * 34 + Math.cos(turn) * 1.3) * 0.0035 * ss(0.3, 0.5, t) * (1 - t), o = put(turn, r, h), bend = ss(0.45, 1, t); o.p[0] += bend ** 2 * 0.055; o.p[2] -= bend ** 1.5 * 0.085; o.p[1] -= bend ** 2 * 0.045; return o; };
  const rim = (u, t) => { const turn = u * Math.PI * 2, R = reach(turn, 0), r = R + t * 0.085; return put(turn, r, -0.016 * t ** 2 + Math.cos(turn * 2 + 0.5) * 0.011 * t ** 2); };
  return [[sheet(body, 60, 34, (u, t) => cone(0)(u, 1 - t), true), wool], [sheet(body, 60, 8, rim, true), wool], [sheet(body, 60, 3, (u, t) => cone(0.003)(u, mix(0.115, 0.01, t)), true), gold], [sheet(body, 60, 2, (u, t) => { const o = rim(u, mix(0.95, 1, t)); o.p[1] += 0.0016; return o; }, true), gold]];
}
