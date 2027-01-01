/*
 * 내 방에 놓는 가구 모형. 찍은 방에서 읽은 자리, 크기, 색으로 깔끔한 가구를 코드로 빚는다. 따로 받는 파일이 없다.
 * 가구 하나: { id, kind, x, z, w, d, h, turn, y, color, by }. 단위는 m, 좌표는 찍은 방과 같다(바닥 y=0, 방 가운데가 원점).
 * x, z 는 가구 가운데, w 는 가구의 왼쪽~오른쪽, d 는 앞~뒤, turn 은 위에서 볼 때 돌린 각(라디안). 돌리지 않으면 앞이 +z 를 본다.
 */
import * as THREE from 'three'; import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/** 고를 수 있는 가구와, 네모 없이 하나 놓을 때의 크기 */
export const KINDS = {
  bed: { name: '침대', w: 1.1, d: 2.0, h: 0.5 }, desk: { name: '책상', w: 1.2, d: 0.6, h: 0.73 }, table: { name: '탁자', w: 0.8, d: 0.8, h: 0.45 }, chair: { name: '의자', w: 0.45, d: 0.45, h: 0.85 },
  sofa: { name: '소파', w: 1.6, d: 0.8, h: 0.8 }, wardrobe: { name: '옷장', w: 1.0, d: 0.6, h: 2.0 }, drawer: { name: '서랍장', w: 0.8, d: 0.45, h: 0.8 }, nightstand: { name: '협탁', w: 0.45, d: 0.4, h: 0.5 },
  shelf: { name: '책장', w: 0.8, d: 0.3, h: 1.8 }, tv: { name: 'TV, 모니터', w: 1.0, d: 0.2, h: 0.65 }, laptop: { name: '노트북', w: 0.34, d: 0.24, h: 0.22, y: 0.73 }, books: { name: '책', w: 0.25, d: 0.18, h: 0.12, y: 0.73 },
  plant: { name: '화분', w: 0.4, d: 0.4, h: 0.9 }, lamp: { name: '스탠드', w: 0.3, d: 0.3, h: 1.4 }, rug: { name: '러그', w: 1.6, d: 1.1, h: 0.02 }, window: { name: '창문', w: 1.2, d: 0.08, h: 1.1, y: 0.9 },
  door: { name: '문', w: 0.9, d: 0.06, h: 2.0 }, fridge: { name: '냉장고', w: 0.6, d: 0.65, h: 1.7 }, clock: { name: '시계', w: 0.3, d: 0.05, h: 0.3, y: 1.6 }, mirror: { name: '거울', w: 0.5, d: 0.04, h: 1.4, y: 0.2 },
  picture: { name: '액자', w: 0.5, d: 0.03, h: 0.4, y: 1.3 }, other: { name: '그 밖의 것', w: 0.5, d: 0.5, h: 0.5 },
};
/** 예전 이름으로 저장된 종류 */
const OLD = { cabinet: 'drawer', box: 'other' };
const PLAIN = '#b9a58c', QUARTER = Math.PI / 2, MOST = 60;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v)), num = (v, or) => (Number.isFinite(v) ? v : or);

/** '#rrggbb' 를 밝게(k > 0) 또는 어둡게(k < 0) */
export function shade(hex, k) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), to = k > 0 ? 255 : 0, a = Math.abs(k);
  return '#' + c.map((v) => Math.round(v + (to - v) * a).toString(16).padStart(2, '0')).join('');
}
/** 0~1 세 값을 '#rrggbb' 로 */
export const hexOf = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('');

/** 찍은 점의 색은 빛 계산용 값(선형)으로 읽힌다. 화면 색(sRGB)으로 되돌린다 */
export const bright = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
/** 찍은 점의 색 세 값을 '#rrggbb' 로 */
export const hexOfPoint = (r, g, b) => hexOf(bright(r), bright(g), bright(b));

/** 가구 하나를 쓸 수 있는 꼴로 다듬는다. 모르는 종류는 '그 밖의 것'으로, 이상한 값은 보통 값으로 바꾼다 */
export function tidyThing(t, i = 0) {
  const named = OLD[t?.kind] || t?.kind, kind = Object.hasOwn(KINDS, named) ? named : 'other', k = KINDS[kind], turn = Math.round(num(t?.turn, 0) / QUARTER) % 4;
  return {
    id: typeof t?.id === 'string' && /^[\w-]{1,24}$/.test(t.id) ? t.id : 't' + (i + 1), kind,
    x: clamp(num(t?.x, 0), -20, 20), z: clamp(num(t?.z, 0), -20, 20), y: clamp(num(t?.y, k.y || 0), 0, 3),
    w: clamp(num(t?.w, k.w), 0.05, 6), d: clamp(num(t?.d, k.d), 0.02, 6), h: clamp(num(t?.h, k.h), 0.02, 3),
    turn: ((turn + 4) % 4) * QUARTER, color: /^#[0-9a-f]{6}$/i.test(t?.color) ? t.color.toLowerCase() : PLAIN, by: t?.by === 'guess' ? 'guess' : 'hand',
  };
}
/** 저장된 가구 목록을 읽는다. { version, things } 와 옛 배열 꼴을 모두 받고, 이름표가 겹치면 새로 붙인다 */
export function tidyList(json) {
  const list = Array.isArray(json) ? json : Array.isArray(json?.things) ? json.things : [], seen = new Set();
  return list.slice(0, MOST).map((t, i) => { const one = tidyThing(t, i); while (seen.has(one.id)) one.id += 'b'; seen.add(one.id); return one; });
}
/** 저장할 꼴 */
export const pack = (things) => ({ version: 1, things: things.map((t) => ({ ...t, x: +t.x.toFixed(3), z: +t.z.toFixed(3), y: +t.y.toFixed(3), w: +t.w.toFixed(3), d: +t.d.toFixed(3), h: +t.h.toFixed(3), turn: +t.turn.toFixed(4) })) });

/** 위에서 본 가구의 자리: 90도나 270도 돌린 가구는 가로와 세로가 바뀐다. { x0, x1, z0, z1 } */
export function footprint(t) { const side = Math.round(t.turn / QUARTER) % 2 === 1, a = (side ? t.d : t.w) / 2, b = (side ? t.w : t.d) / 2; return { x0: t.x - a, x1: t.x + a, z0: t.z - b, z1: t.z + b }; }
/**
 * 네모로 그린 가구가 어느 쪽을 볼지 짐작한다: 가장 가까운 벽을 등지고 방 안쪽을 본다. 구석에서는 긴 면을 벽에 붙인다. 침대는 긴 쪽으로만 눕히고, 머리를 벽에 가까운 쪽에 둔다.
 * 돌린 횟수(0: +z, 1: +x, 2: -z, 3: -x)를 준다
 */
export function facing(rect, size, kind) {
  const gap = [size.d / 2 + rect.z0, size.w / 2 + rect.x0, size.d / 2 - rect.z1, size.w / 2 - rect.x1];      // 등이 닿을 벽까지: 뒤(-z), 왼쪽(-x), 앞(+z), 오른쪽(+x)
  const long = rect.x1 - rect.x0 > rect.z1 - rect.z0 ? [1, 3] : [0, 2], ok = kind === 'bed' ? long : [0, 1, 2, 3];
  const cost = (q) => gap[q] + (kind !== 'bed' && long.includes(q) ? 0.2 : 0);      // 구석에서는 긴 면을 벽에 붙인다
  return ok.reduce((best, q) => (cost(q) < cost(best) - 1e-9 ? q : best), ok[0]);
}

/**
 * 찍은 점에서 네모 안의 물건 높이와 색을 잰다. parts 는 [{ position, color }] (세 개씩 이어진 숫자들), rect 는 { x0, x1, z0, z1 }.
 * 바닥 근처와 top 보다 높은 점(천장, 전등)은 빼고, 가장 높은 쪽 5%는 튄 점으로 보고 버린다. 점이 모자라면 null
 */
export function measure(parts, rect, { floor = 0.08, top = 2.3, least = 30 } = {}) {
  const ys = [], at = [];
  for (const p of parts) for (let i = 0; i < p.position.length; i += 3) {
    const x = p.position[i], y = p.position[i + 1], z = p.position[i + 2];
    if (x < rect.x0 || x > rect.x1 || z < rect.z0 || z > rect.z1 || y < floor || y > top) continue;
    ys.push(y); at.push(p, i);
  }
  if (ys.length < least) return null;
  const sorted = Float32Array.from(ys).sort(), h = sorted[Math.floor((sorted.length - 1) * 0.95)], from = h * 0.55; let r = 0, g = 0, b = 0, n = 0;
  for (let k = 0; k < ys.length; k++) { const p = at[k * 2], i = at[k * 2 + 1]; if (!p.color || ys[k] < from || ys[k] > h) continue; r += p.color[i]; g += p.color[i + 1]; b += p.color[i + 2]; n++; }
  return { h: Math.round(h * 100) / 100, color: n ? hexOfPoint(r / n, g / n, b / n) : PLAIN, count: ys.length };
}

/* ---------- 모형 빚기. 모두 가운데가 원점, 바닥이 y=0, 앞이 +z ---------- */
const paints = new Map();
const paint = (color) => { if (!paints.has(color)) paints.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.85 })); return paints.get(color); };
function slab(g, w, h, d, color, x = 0, y = 0, z = 0, r = 0.02) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.max(0.001, Math.min(r, w / 2.01, h / 2.01, d / 2.01))), paint(color)); m.position.set(x, y + h / 2, z); g.add(m); return m;
}
function legs(g, w, d, h, color, t = 0.05) { for (const sx of [-1, 1]) for (const sz of [-1, 1]) slab(g, t, h, t, color, sx * (w / 2 - t * 0.7), 0, sz * (d / 2 - t * 0.7), 0.008); }

const SHAPES = {
  bed(g, { w, d, h, color }) {
    const wood = '#8a6a4f', base = h * 0.45, soft = h * 0.42;
    slab(g, w, base, d, wood); slab(g, w * 0.96, soft, d * 0.97, '#f3efe6', 0, base, 0.01, 0.05);
    slab(g, w * 0.99, soft * 0.5, d * 0.62, color, 0, base + soft * 0.62, d * 0.17, 0.04);                       // 이불은 발치 쪽
    slab(g, w * 0.5, soft * 0.45, d * 0.16, '#ffffff', 0, base + soft * 0.95, -d * 0.36, 0.05);                  // 베개는 머리 쪽
    slab(g, w, Math.min(h + 0.4, h * 1.8), 0.05, wood, 0, 0, -d / 2 + 0.025);                                    // 머리판
  },
  desk(g, { w, d, h, color }) { const t = Math.min(0.04, h * 0.2); slab(g, w, t, d, color, 0, h - t); legs(g, w, d, h - t, shade(color, -0.3)); slab(g, w * 0.92, (h - t) * 0.35, 0.02, shade(color, -0.15), 0, (h - t) * 0.6, -d / 2 + 0.04, 0.005); },
  table(g, { w, d, h, color }) { const t = Math.min(0.04, h * 0.2); slab(g, w, t, d, color, 0, h - t); legs(g, w, d, h - t, shade(color, -0.3)); },
  chair(g, { w, d, h, color }) {
    const seat = Math.min(0.47, h * 0.55), dark = shade(color, -0.3); slab(g, w, 0.06, d, color, 0, seat - 0.06, 0, 0.025); legs(g, w, d, seat - 0.06, dark, 0.04);
    slab(g, w, Math.max(0.05, h - seat), 0.05, color, 0, seat, -d / 2 + 0.025, 0.02);
  },
  sofa(g, { w, d, h, color }) {
    const seat = h * 0.5, arm = Math.min(0.16, w * 0.12), dark = shade(color, -0.18);
    slab(g, w, seat, d, dark, 0, 0, 0, 0.05); slab(g, w - arm * 2, h * 0.14, d * 0.72, color, 0, seat, d * 0.12, 0.05); slab(g, w, h, d * 0.26, color, 0, 0, -d * 0.37, 0.06);
    for (const s of [-1, 1]) slab(g, arm, h * 0.72, d, color, s * (w / 2 - arm / 2), 0, 0, 0.05);
  },
  shelf(g, { w, d, h, color }) {
    const t = 0.025, rows = Math.max(1, Math.round(h / 0.36)), gap = (h - t) / rows, books = ['#c8553d', '#2b5f8f', '#e0b04a', '#5a8f6a', '#8a6fb0'];
    for (const s of [-1, 1]) slab(g, t, h, d, color, s * (w / 2 - t / 2), 0, 0, 0.005); slab(g, w, h, 0.012, shade(color, -0.2), 0, 0, -d / 2 + 0.006, 0.003);
    for (let i = 0; i <= rows; i++) slab(g, w - t * 2, t, d * 0.96, color, 0, Math.min(h - t, i * gap), 0, 0.005);
    for (let i = 0; i < rows; i++) { const span = (w - t * 2) * (0.45 + ((i * 37) % 40) / 100), tall = Math.min(gap - t - 0.03, 0.24); if (tall > 0.05) slab(g, span, tall, d * 0.6, books[i % books.length], -(w - t * 2 - span) / 2 * (i % 2 ? -1 : 1), i * gap + t, 0, 0.008); }
  },
  wardrobe(g, { w, d, h, color }) {
    const light = shade(color, 0.12); slab(g, w, h, d, color, 0, 0, 0, 0.015);
    for (const s of [-1, 1]) { slab(g, w / 2 - 0.015, h - 0.06, 0.02, light, s * w / 4, 0.03, d / 2, 0.006); slab(g, 0.02, 0.14, 0.03, shade(color, -0.5), s * 0.04, h * 0.48, d / 2 + 0.015, 0.006); }
  },
  drawer(g, { w, d, h, color }) {
    const rows = Math.max(1, Math.round(h / 0.22)), each = (h - 0.04) / rows, light = shade(color, 0.12); slab(g, w, h, d, color, 0, 0, 0, 0.015);
    for (let i = 0; i < rows; i++) { slab(g, w - 0.05, each - 0.02, 0.02, light, 0, 0.03 + i * each, d / 2, 0.006); slab(g, Math.min(0.12, w * 0.3), 0.02, 0.025, shade(color, -0.5), 0, 0.03 + i * each + each * 0.55, d / 2 + 0.014, 0.006); }
  },
  tv(g, { w, d, h }) { slab(g, w * 0.4, 0.02, Math.min(d, 0.22), '#2a2f38', 0, 0, 0, 0.008); slab(g, 0.06, h * 0.18, 0.04, '#2a2f38', 0, 0.02, 0, 0.008); slab(g, w, h * 0.82, 0.04, '#15181e', 0, h * 0.18, 0, 0.012); slab(g, w * 0.95, h * 0.74, 0.006, '#3d6f9e', 0, h * 0.22, 0.02, 0.002); },
  plant(g, { w, d, h, color }) {
    const r = Math.min(w, d) * 0.3, pot = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.75, h * 0.3, 20), paint(color)); pot.position.y = h * 0.15; g.add(pot);
    for (const [x, y, z, s] of [[0, 0.62, 0, 1], [0.28, 0.5, 0.1, 0.7], [-0.25, 0.55, -0.12, 0.75], [0.05, 0.82, -0.05, 0.6]]) { const leaf = new THREE.Mesh(new THREE.SphereGeometry(Math.min(w, d) * 0.42 * s, 14, 10), paint('#4f8f5a')); leaf.position.set(x * w, y * h, z * d); leaf.scale.y = 1.15; g.add(leaf); }
  },
  rug(g, { w, d, color }) { slab(g, w, 0.012, d, color, 0, 0, 0, 0.005); slab(g, w * 0.86, 0.004, d * 0.82, shade(color, 0.2), 0, 0.012, 0, 0.002); },
  laptop(g, { w, d, h }) { slab(g, w, 0.015, d, '#9aa3ad', 0, 0, 0, 0.004); slab(g, w, h - 0.015, 0.012, '#6f7882', 0, 0.015, -d / 2 + 0.006, 0.004); slab(g, w * 0.92, (h - 0.015) * 0.86, 0.003, '#3d6f9e', 0, 0.015 + (h - 0.015) * 0.07, -d / 2 + 0.014, 0.001); },
  books(g, { w, d, h, color }) { const n = Math.max(1, Math.min(5, Math.round(h / 0.035))), each = h / n, paints_ = [color, '#c8553d', '#2b5f8f', '#e0b04a', '#5a8f6a']; for (let i = 0; i < n; i++) slab(g, w * (1 - (i % 3) * 0.06), each * 0.94, d * (1 - ((i + 1) % 3) * 0.05), paints_[i % paints_.length], 0, i * each, 0, 0.004); },
  lamp(g, { w, d, h, color }) {
    const r = Math.min(w, d) / 2, add = (geo, c, y) => { const m = new THREE.Mesh(geo, paint(c)); m.position.y = y; g.add(m); };
    add(new THREE.CylinderGeometry(r * 0.6, r * 0.7, 0.03, 20), '#4a4f57', 0.015); add(new THREE.CylinderGeometry(0.012, 0.012, h * 0.8, 10), '#4a4f57', h * 0.4); add(new THREE.CylinderGeometry(r * 0.6, r, h * 0.22, 20, 1, true), shade(color, 0.5), h * 0.89);
  },
  fridge(g, { w, d, h, color }) { const light = shade(color, 0.15), cut = h * 0.62; slab(g, w, h, d, color, 0, 0, 0, 0.02); slab(g, w - 0.03, cut - 0.03, 0.02, light, 0, 0.02, d / 2, 0.008); slab(g, w - 0.03, h - cut - 0.03, 0.02, light, 0, cut + 0.01, d / 2, 0.008); for (const y of [cut - 0.3, cut + 0.06]) slab(g, 0.025, 0.22, 0.03, shade(color, -0.45), -w / 2 + 0.07, y, d / 2 + 0.018, 0.008); },
  clock(g, { w, d, h }) { const r = Math.min(w, h) / 2, face = (rad, deep, c, z) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, deep, 28), paint(c)); m.rotation.x = Math.PI / 2; m.position.set(0, h / 2, z); g.add(m); }; face(r, d, '#3a3f47', 0); face(r * 0.86, d * 0.2, '#f6f3ec', d / 2); slab(g, 0.012, r * 0.55, 0.006, '#3a3f47', 0, h / 2, d / 2 + d * 0.12, 0.002); slab(g, r * 0.4, 0.012, 0.006, '#3a3f47', r * 0.2, h / 2 - 0.006, d / 2 + d * 0.12, 0.002); },
  mirror(g, { w, d, h, color }) { slab(g, w, h, d, shade(color, -0.25), 0, 0, 0, 0.01); slab(g, w * 0.88, h - w * 0.12, d * 0.3, '#cfe0ea', 0, w * 0.06, d / 2, 0.003); },
  picture(g, { w, d, h, color }) { slab(g, w, h, d, '#5a4636', 0, 0, 0, 0.006); slab(g, w * 0.84, h * 0.8, d * 0.3, color, 0, h * 0.1, d / 2, 0.002); },
  window(g, { w, d, h }) { slab(g, w, h, d, '#f4f1ea', 0, 0, 0, 0.01); slab(g, w * 0.9, h * 0.88, d * 0.5, '#bfe0f5', 0, h * 0.06, 0, 0.003); slab(g, 0.03, h * 0.9, d * 1.05, '#f4f1ea', 0, h * 0.05, 0, 0.004); slab(g, w * 0.92, 0.03, d * 1.05, '#f4f1ea', 0, h * 0.5, 0, 0.004); },
  door(g, { w, d, h, color }) { slab(g, w, h, d, color, 0, 0, 0, 0.008); slab(g, w * 0.7, h * 0.36, d * 0.2, shade(color, 0.1), 0, h * 0.55, d / 2, 0.004); slab(g, w * 0.7, h * 0.36, d * 0.2, shade(color, 0.1), 0, h * 0.1, d / 2, 0.004); slab(g, 0.03, 0.1, 0.05, '#c9b27a', w / 2 - 0.09, h * 0.48, d / 2 + 0.02, 0.01); },
  other(g, { w, d, h, color }) { slab(g, w, h, d, color, 0, 0, 0, 0.03); },
};
SHAPES.nightstand = SHAPES.drawer;

/** 가구 하나의 모형. 자리와 방향까지 맞춰서 준다 */
export function build(thing) {
  const t = tidyThing(thing), g = new THREE.Group(); SHAPES[t.kind](g, t); g.position.set(t.x, t.y, t.z); g.rotation.y = t.turn; g.name = t.id; g.userData.kind = t.kind; return g;
}
/** 모형을 치운다. 색은 여러 가구가 함께 쓰므로 모양만 버린다 */
export function scrap(group) { group.traverse((o) => o.geometry?.dispose()); group.removeFromParent(); }
