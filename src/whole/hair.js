/*
 * 머리카락을 가닥으로 심는다. 가닥마다 두피의 한 점에서 나와, 머리뼈를 타고 넘어가 아래로 떨어진다.
 * 가닥은 가는 띠 하나(삼각형 스무 개 남짓)이고, 길이와 앞머리와 가르마를 고를 수 있다.
 */
import * as THREE from 'three'; import { DOLL, SELF } from './self.js';
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k, lin = (v) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4);
export const dice = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
export const KINDS = { short: 0.0, bob: 1.475, long: 1.27, tied: 1.30 };

/** 머리 가운데에서 본 방향마다 겉까지의 거리. 가닥이 머리뼈를 뚫지 않게 한다 */
export function skull(position, count, centre) {
  const A = 48, T = 28, table = new Float32Array(A * T), spot = (a, t) => (((a % A) + A) % A) + cl(t, 0, T - 1) * A;
  for (let v = 0; v < count; v++) { const x = position[v * 3] - centre[0], y = position[v * 3 + 1] - centre[1], z = position[v * 3 + 2] - centre[2], r = Math.hypot(x, y, z); if (r > 0.2) continue; const a = Math.round((Math.atan2(x, z) / Math.PI / 2 + 1) * A), t = Math.round(Math.acos(y / r) / Math.PI * (T - 1)); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) table[spot(a + i, t + j)] = Math.max(table[spot(a + i, t + j)], r - (i || j ? 0.0025 : 0)); }
  return (turn, drop) => { const a = (turn / Math.PI / 2 + 1) * A, t = drop / Math.PI * (T - 1), i = Math.floor(a), j = Math.floor(t), f = a - i, g = t - j; return mix(mix(table[spot(i, j)], table[spot(i + 1, j)], f), mix(table[spot(i, j + 1)], table[spot(i + 1, j + 1)], f), g) || 0.09; };
}

/**
 * 가닥 하나의 길. 모두 라디안: turn 은 앞이 0, drop 은 정수리가 0.
 * wall(x, y, front): 어깨와 옷의 겉면 z. 긴 머리가 몸을 뚫지 않게 한다
 */
export function strand(root, style, reach, centre, wall, rnd, steps = 13) {
  const { kind, fringe, part } = style, [turn, drop, layer] = root, side = Math.sign(turn - part * 0.35) || 1, away = Math.abs(turn), path = [], off = 0.002 + 0.009 * layer;
  const on = (a, d, o) => { const r = reach(a, d) + o; return [centre[0] + Math.sin(d) * Math.sin(a) * r, centre[1] + Math.cos(d) * r, centre[2] + Math.sin(d) * Math.cos(a) * r]; };
  const bangs = !!fringe && away < 0.80 && drop > 0.45 && drop < 1.35, wild = (rnd() - 0.5);
  if (kind === 'short' && !bangs) {
    // 짧은 머리: 정수리는 길게 한쪽으로 넘기고, 옆과 뒤는 짧게 붙인다
    const over = part < 0 ? -1 : 1, top = 1 - ss(0.72, 1.0, drop) * ss(0.45, 0.85, away), long = mix(0.13, 0.85, top) * (0.8 + 0.4 * rnd()), front = ss(0.55, 0.9, drop) * (1 - ss(0.6, 1.05, away)), to = turn + top * over * 0.8 * (1 - 0.7 * ss(1.5, 2.6, away)) + wild * 0.12;
    for (let i = 0; i <= steps; i++) { const k = i / steps, goal = drop + long * k * mix(1, 0.25 + 0.75 * ss(0.8, 2.2, away), top), p = on(mix(turn, to, k), Math.min(goal, Math.max(drop + 0.13 * k, away > 0.7 ? mix(1.34, 1.62, ss(1.9, 2.4, away)) : 1.12)) - 0.34 * front * Math.sin(k * Math.PI * 0.6), 0.002 + mix(0.004 * layer, off * Math.sin(Math.min(1, k * 1.6) * Math.PI / 2) * (1 - 0.5 * k) + 0.010 * Math.sin(Math.min(1, k * 1.3) * Math.PI / 2) * (1 - 0.6 * k), top)); path.push(p); } return path;
  }
  if (bangs) { const end = 1.56 + 0.07 * wild + 0.10 * (away / 0.8) ** 2, to = turn * 1.06 + part * 0.12 + wild * 0.05; for (let i = 0; i <= steps; i++) { const k = i / steps; path.push(on(mix(turn, to, k), mix(drop, end, k), 0.003 + off * Math.sin(Math.min(1, k * 2.2) * Math.PI / 2) + 0.004 * Math.sin(k * Math.PI))); } return path; }
  if (kind === 'tied') {
    const knot = on(Math.PI, 1.18, 0.016), n = Math.round(steps * 0.55); for (let i = 0; i <= n; i++) { const k = i / n, e = ss(0, 1, k), a = mix(turn, side * Math.PI, e), d = mix(drop, 1.18, e) + 0.10 * Math.sin(k * Math.PI) * (away < 1.6 ? 1 : 0); path.push(on(a, d, 0.002 + off * 0.45 * Math.sin(k * Math.PI) + 0.012 * e * e)); }
    const spread = [wild * 0.055, 0, (rnd() - 0.5) * 0.034]; for (let i = 1; i <= steps - n; i++) { const k = i / (steps - n), y = mix(knot[1], style.low + 0.05 * rnd(), k); path.push([knot[0] + spread[0] * Math.sin(k * 2.4), y, Math.min(knot[2] - 0.030 * Math.sin(Math.min(1, k * 2) * Math.PI / 2) + spread[2] * k, wall(knot[0], y, false) - 0.008)]); } return path;
  }
  // 내려오는 머리: 가르마에서 양옆으로 갈라져 머리뼈를 타고 내려오다가, 귀 높이부터는 곧게 떨어진다. 얼굴 앞은 가리지 않는다
  const edge = 0.76, rise = 0.11 * ss(0.62, 0.9, drop) * (1 - ss(0.75, 1.15, away)), to = side * Math.max(away, edge + 0.42 * layer * rnd()), last = 1.62, n = Math.round(steps * 0.55); let p = null;
  for (let i = 0; i <= n; i++) { const k = i / n, d = mix(drop, Math.max(last, drop + 0.02), k) - rise * Math.sin(Math.min(1, k * 1.7) * Math.PI); const cheek = Math.abs(mix(turn, to, ss(0, 0.75, k))); p = on(mix(turn, to, ss(0, 0.75, k)), d, 0.002 + 0.011 * ss(0.95, 1.2, d) * ss(1.0, 1.25, cheek) * (1 - ss(2.0, 2.3, cheek)) + off * mix(0.35 * (1 - ss(0.62, 0.9, drop)), 1, ss(0, 0.45, k))); path.push(p); }
  const low = style.low + 0.018 * wild + (Math.abs(to) < 1.35 ? 0.012 : 0), rest = steps - n, x0 = p[0], z0 = p[2], y0 = p[1], back = Math.abs(to) > (kind === 'long' ? 1.95 : 1.52), lean = kind === 'long' ? 0.10 : 0.16;
  for (let i = 1; i <= rest; i++) { const k = i / rest, y = mix(y0, low, k), tuck = 1 - lean * ss(0.25, 1, k); let x = centre[0] + (x0 - centre[0]) * tuck + wild * (kind === 'long' ? 0.022 : 0.010) * k, z = centre[2] + (z0 - centre[2]) * mix(1, back ? 0.86 : 1, k); if (kind === 'long') { const w = wall(x, y, !back); z = back ? Math.min(z, w - 0.006 - 0.010 * layer) : Math.max(z, w + 0.006 + 0.010 * layer); } path.push([x, y, z]); }
  // 어깨에 닿기 전부터 완만하게 비켜 내려온다. 어깨에서 꺾여 날개처럼 뻗지 않게 한다
  if (kind === 'long') for (let i = path.length - 2; i > n; i--) { const slack = (back ? 0.62 : 0.42) * Math.abs(path[i][1] - path[i + 1][1]); path[i][2] = back ? Math.min(path[i][2], path[i + 1][2] + slack) : Math.max(path[i][2], path[i + 1][2] - slack); }
  return path;
}

/** 어깨 아래에서 몸(옷 포함)의 앞뒤 겉면 */
export function bodyWall(body, arm, thick = 0.016) {
  const K = 0.02, front = new Map(), back = new Map(), key = (x, y) => Math.round(x / K) + '_' + Math.round(y / K), P = body.identityVertices, top = body.bindJoints[body.jointIndex.get('neck') * 3 + 1] + 0.055;      // 턱은 벽이 아니다
  for (let v = 0; v < body.vertexCount; v++) { const y = P[v * 3 + 1]; if (y > top || y < 1.0 || arm[v] > 0.9) continue; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const k = key(P[v * 3] + i * K, y + j * K), z = P[v * 3 + 2]; front.set(k, Math.max(front.get(k) ?? -9, z)); back.set(k, Math.min(back.get(k) ?? 9, z)); } }
  return (x, y, ahead) => { const z = (ahead ? front : back).get(key(x, y)); return z === undefined ? (ahead ? -9 : 9) : z + (ahead ? thick : -thick); };
}

export function growHair({ body, scalp, ears, to, position, arm, style, count = 4200, color }) {
  const headAt = body.jointIndex.get('head'), crown = [0, 1.632, 0.022], shift = body.bindJoints[headAt * 3 + 1] - body.templateJoints[headAt * 3 + 1], centre = [0, crown[1] + shift, crown[2]], rnd = dice(77), roots = [], n = body.vertexCount, ys = shift;
  const cropped = style.kind === 'short' || style.kind === 'tied', heads = [];      // 짧은 머리와 묶은 머리는 귀 뒤로 지나간다
   for (let v = 0; v < n; v++) if (to[v] >= 0 && position[v * 3 + 1] > 1.47 + ys && !(cropped && Math.abs(position[v * 3]) > 0.066 && ears[to[v]])) heads.push(position[v * 3], position[v * 3 + 1], position[v * 3 + 2]); const reach = skull(heads, heads.length / 3, centre), wall0 = bodyWall(body, arm), wall = (x, y, f) => wall0(x, y, f);
  // 두피의 삼각형에서 넓이에 맞게 뿌리를 고른다
  const all = body.visibleTriangles, patch = [], area = []; let sum = 0; const P = (v) => [position[v * 3], position[v * 3 + 1], position[v * 3 + 2]];
  for (let i = 0; i < all.length; i += 3) { const t = [all[i], all[i + 1], all[i + 2]]; if (!t.every((v) => to[v] >= 0 && scalp[to[v]] > 0.45)) continue; const [a, b, c] = t.map(P), u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]); sum += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; patch.push([a, b, c]); area.push(sum); }
  for (let i = 0; i < count && patch.length; i++) { const r = rnd() * sum; let lo = 0, hi = area.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (area[m] < r) lo = m + 1; else hi = m; } let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const [a, b, c] = patch[lo], p = a.map((x, k) => x + (b[k] - x) * u + (c[k] - x) * v - centre[k]), l = Math.hypot(...p); const root = [Math.atan2(p[0], p[2]), Math.acos(p[1] / l), rnd()]; if (root[1] < (style.kind === 'long' || style.kind === 'bob' ? 1.52 : style.kind === 'short' && Math.abs(root[0]) < 1.8 ? 1.24 : 1.98)) roots.push(root); }      // 목덜미 아래에는 심지 않는다. 내려오는 머리는 바깥 가닥이 덮으니 아래쪽 뿌리를 뺀다
  const steps = 13, paths = roots.map((r) => strand(r, { ...style, low: (style.low ?? KINDS[style.kind]) + (style.kind === 'short' ? 0 : ys) }, reach, centre, wall, rnd, steps));
  const front = (r) => style.fringe && Math.abs(r[0]) < 0.80 && r[1] > 0.45 && r[1] < 1.35, half = (r) => Math.sign(r[0] - style.part * 0.35) || 1;
  // 가까이 난 가닥끼리 끝으로 갈수록 모인다. 한 올씩 흩어진 가발처럼 보이지 않게 한다
  const lead = Array.from({ length: Math.max(1, Math.round(count / 30)) }, () => Math.floor(rnd() * roots.length)), pick = roots.map((r, i) => { let best = 9, who = i; for (const j of lead) { const s = roots[j]; if (half(s) !== half(r) || front(s) !== front(r)) continue; const d = Math.hypot((r[0] - s[0]) * Math.sin(r[1]), r[1] - s[1]) + Math.abs(r[2] - s[2]) * 0.10; if (d < best) { best = d; who = j; } } return best < 0.35 ? who : i; });
  const at = [], normal = [], along = [], shade = [], index = [], bones = [], weight = [], chest = body.jointIndex.get('spine_3');
  const r1 = (i) => roots[i][1];
  paths.forEach((path, i) => {
    const guide = paths[pick[i]], first = at.length / 3, tint = 0.84 + 0.32 * rnd(), seed = rnd(), wide = 0.0016 + 0.0013 * rnd(), line = path.map((p, k) => { const g = (style.kind === 'short' ? 0.35 * (r1(i) < 1.0 ? 1 : 0.3) : 0.62) * ss(0.15, 1, k / steps); return p.map((x, a) => mix(x, guide[k][a], pick[i] === i ? 0 : g)); });
    line.forEach((p, k) => {
      const q = line[Math.min(steps, k + 1)], o = line[Math.max(0, k - 1)], t = new THREE.Vector3(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize(), out = new THREE.Vector3(p[0] - centre[0], Math.max(-0.02, p[1] - centre[1]), p[2] - centre[2]); if (p[1] < centre[1]) out.y *= 0.2; out.normalize().addScaledVector(t, -out.dot(t)); if (!(out.lengthSq() > 1e-3)) out.set(0, 1, 0.3); out.normalize(); if (!(t.lengthSq() > 0.5)) t.set(0, -1, 0); const b = new THREE.Vector3().crossVectors(t, out), w = wide * (0.55 + 0.9 * Math.sin(Math.min(1, k / steps * 1.25 + 0.12) * Math.PI * 0.78)) * (k === steps ? 0.15 : 1), round = 0.5 * (1 + 0);
      const y = p[1] - ys, h = Math.round(ss(1.36, 1.47, y) * 100) / 100; for (const s of [-1, 1]) { at.push(p[0] + b.x * w * s, p[1] + b.y * w * s, p[2] + b.z * w * s); normal.push(out.x + b.x * s * round, out.y + b.y * s * round, out.z + b.z * s * round); along.push(t.x, t.y, t.z); shade.push(tint, k / steps, s, seed); bones.push(headAt, chest, 0, 0); weight.push(h, 1 - h, 0, 0); }
      if (k) { const a = first + (k - 1) * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
  });
  const g = new THREE.BufferGeometry(); for (const [k, v, s] of [['position', at, 3], ['normal', normal, 3], ['along', along, 3], ['shade', shade, 4], ['skinWeight', weight, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(bones, 4)); g.setIndex(index); return { geometry: g, material: hairMaterial(color), paths };
}

/** 머리카락의 윤기는 가닥을 가로질러 띠처럼 생긴다 */
export function hairMaterial(color) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0, side: THREE.DoubleSide }); m.color.setRGB(...color.map((v) => lin(cl(v * 0.95 + 2, 0, 255))));
  m.onBeforeCompile = (s) => {
    s.uniforms.selfLight = SELF; s.uniforms.doll = DOLL;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 along; attribute vec4 shade; varying vec3 vAlong; varying vec4 vShade;').replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nvec3 way = along;\n#ifdef USE_SKINNING\nway = vec4(skinMatrix * vec4(way, 0.0)).xyz;\n#endif\nvAlong = normalMatrix * way; vShade = shade;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float selfLight; uniform float doll; varying vec3 vAlong; varying vec4 vShade;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat fine = 0.5 + 0.5 * sin(vShade.z * 9.0 + vShade.w * 40.0), finer = 0.5 + 0.5 * sin(vShade.z * 17.0 + vShade.w * 90.0); if (fine * 0.6 + finer * 0.4 < smoothstep(0.86, 1.02, vShade.y) * 0.9) discard; if (fine < 0.3 * (1.0 - smoothstep(0.0, 0.10, vShade.y))) discard;\ndiffuseColor.rgb *= 0.72 + 0.36 * fine + 0.14 * finer;\ndiffuseColor.rgb *= vShade.x * mix(0.62, 1.08, smoothstep(0.0, 0.5, vShade.y));')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\nnormal *= faceDirection;\n#endif').replace('#include <opaque_fragment>', 'vec3 T = normalize(vAlong + vec3(0.0, 1e-4, 0.0)), H = normalize(normalize(vec3(-0.25, 0.75, 0.75)) + normalize(vViewPosition)); float sheen = sqrt(max(0.0, 1.0 - dot(T, H) * dot(T, H))); outgoingLight += (diffuseColor.rgb * 1.6 + 0.02) * pow(sheen, mix(60.0, 26.0, doll)) * mix(0.45, 0.95, doll) * mix(0.35, 1.0, selfLight) * vShade.x * smoothstep(0.0, 0.4, normal.y + 0.5); outgoingLight += diffuseColor.rgb * 0.10 * selfLight; outgoingLight = clamp(outgoingLight, vec3(0.0), diffuseColor.rgb * 4.0 + 0.05);\n#include <opaque_fragment>');
  };
  return m;
}
