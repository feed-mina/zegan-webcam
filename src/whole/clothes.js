/*
 * 옷을 몸에서 바로 뜬다: 몸의 겉면을 필요한 만큼만 매끈하게 잘라 내고, 바깥으로 띄우고, 오목한 곳은 천처럼 편다.
 * 몸과 같은 뼈를 따라가므로 어떤 자세에서도 함께 움직인다. 색은 웹캠 사진 속 옷에서 잰다.
 */
import * as THREE from 'three'; import { SELF } from './self.js';
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

/** 점마다 정한 값(field)이 0보다 큰 쪽만 남긴다. 경계에서는 삼각형을 잘라 밑단이 톱니가 되지 않게 한다. 점은 [a, b, 섞는 몫] 으로 돌려준다 */
export function cut(triangles, field) {
  const points = [], index = new Map(), out = [], one = (v) => { const k = String(v); if (!index.has(k)) { index.set(k, points.length); points.push([v, v, 0]); } return index.get(k); };
  const edge = (a, b) => { if (a > b) [a, b] = [b, a]; const k = a + '_' + b; if (!index.has(k)) { index.set(k, points.length); points.push([a, b, cl(field[a] / (field[a] - field[b]), 0, 1)]); } return index.get(k); };
  for (let i = 0; i < triangles.length; i += 3) {
    const t = [triangles[i], triangles[i + 1], triangles[i + 2]], on = t.map((v) => field[v] > 0), count = on.filter(Boolean).length; if (!count) continue; if (count === 3) { out.push(...t.map(one)); continue; }
    const s = on.indexOf(count === 1), [a, b, c] = [t[s], t[(s + 1) % 3], t[(s + 2) % 3]]; if (count === 1) out.push(one(a), edge(a, b), edge(a, c)); else { const p = edge(a, b), q = edge(a, c); out.push(p, one(b), one(c), p, one(c), q); }
  }
  return { points, triangles: out };
}
const ARM = /^(left|right)_(arm|elbow|hand)/, FOOT = /^(left|right)_(foot|toe)/, LEG = /^(left|right)_(leg|knee|foot|toe)/;
/** 점마다 어느 뼈들을 주로 따라가는지 */
export function limbs(body) {
  const n = body.vertexCount, out = { arm: new Float32Array(n), foot: new Float32Array(n), left: new Uint8Array(n) }, names = Array.from({ length: body.deformationJointCount }, (_, d) => body.jointNames[body.rigJoints[d]]);
  for (let v = 0; v < n; v++) { for (let k = 0; k < 4; k++) { const w = body.skinWeights[v * 4 + k] / 65535, name = names[body.skinIndices[v * 4 + k]]; if (ARM.test(name)) out.arm[v] += w; if (FOOT.test(name)) out.foot[v] += w; } out.left[v] = body.templateVertices[v * 3] > 0 ? 1 : 0; } return out;
}
/** 고를 수 있는 소매: 어깨에서 팔을 따라 잰 길이(미터). long 은 손목 조금 위까지로, 팔 길이가 달라지면 따라간다 */
export const SLEEVES = { none: 0.0, short: 0.165, long: 'long' };
/** 고를 수 있는 옷 색 (sRGB 0~255) */
export const COLORS = { white: [236, 234, 228], black: [34, 34, 38], dark: [46, 50, 62], navy: [58, 72, 98], jeans: [74, 98, 140], sky: [126, 170, 214], green: [96, 150, 104], yellow: [236, 200, 92], beige: [214, 196, 166], brown: [110, 78, 58], red: [196, 62, 58], pink: [232, 160, 178], purple: [140, 112, 178], gray: [124, 126, 132] };
export const COLOR_NAMES = { white: '흰색', black: '검정', dark: '짙은 남색', navy: '남색', jeans: '청색', sky: '하늘색', green: '초록', yellow: '노랑', beige: '베이지', brown: '갈색', red: '빨강', pink: '분홍', purple: '보라', gray: '회색' };
/** 옷마다 어디까지 덮는지. 0보다 크면 옷 안이고, 값은 끝단까지의 거리(미터)다. sleeve: 소매 길이(미터) 또는 'long', leg: 바지 끝의 높이(미터, 0 이면 발목까지), tuck: 윗옷 끝을 허리 위로 올린다(치마를 입을 때), bare: [어깨에서 m, 팔꿈치 지나 m] 사이의 소매를 비운다 */
export function fields(body, part, { sleeve = SLEEVES.short, leg = 0, tuck = false, bare = null } = {}) {
  const n = body.vertexCount, P = body.identityVertices, J = (name) => body.bindJoints.subarray(body.jointIndex.get(name) * 3, body.jointIndex.get(name) * 3 + 3), neck = J('neck'), hips = J('hips'), foot = J('left_foot'), shirt = new Float32Array(n), pants = new Float32Array(n), socks = new Float32Array(n);
  const inner = new Uint8Array(n); for (const v of body.innerVertices) inner[v] = 1;
  const along = ['right', 'left'].map((s) => { const a = J(s + '_arm'), b = J(s + '_elbow'), d = [0, 1, 2].map((i) => b[i] - a[i]), l = Math.hypot(...d); return (x, y, z) => ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / l; });
  const reach = ['right', 'left'].map((s, i) => (sleeve === 'long' ? along[i](...J(s + '_hand')) - 0.047 : sleeve));
  const upper = ['right', 'left'].map((s, i) => along[i](...J(s + '_elbow'))), open = (d, i) => (bare ? Math.max(bare[0] - d, d - (upper[i] + bare[1])) : 1);      // bare: 팔의 이 구간에는 천을 두지 않는다 (넓은 겉소매 속)
  for (let v = 0; v < n; v++) {
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; if (inner[v]) { shirt[v] = pants[v] = socks[v] = -1; continue; }
    // 목둘레: 앞이 뒤보다 조금 파인 둥근 깃
    const ahead = z > neck[2], ring = ((ahead ? Math.hypot(x / 0.084, Math.max(0, neck[1] + 0.040 - y) / 0.078) : Math.hypot(x / 0.084, (z - neck[2]) / 0.074)) - 1) * 0.078, collar = ahead ? ring : Math.max(ring - Math.max(0, y - neck[1] - 0.045), neck[1] + 0.012 - y), high = neck[1] + 0.055 - y;
    shirt[v] = part.arm[v] > 0.5 ? Math.min(reach[part.left[v]] - along[part.left[v]](x, y, z), 0.3, open(along[part.left[v]](x, y, z), part.left[v])) : Math.min(collar, high, y - (hips[1] + (tuck ? 0.045 : -0.045)));
    pants[v] = part.arm[v] > 0.5 ? -1 : Math.min(hips[1] + 0.075 - y, y - (leg || foot[1] + 0.022)); socks[v] = part.arm[v] > 0.5 ? -1 : foot[1] + 0.06 - y;
  }
  return { shirt, pants, socks };
}

/** 옷 한 벌. gap(v): 살에서 띄울 거리, loose: 천처럼 펴는 횟수, skin: 지금 화면에 그리는 살의 자리.
    pin(x, y, z): 가장자리의 점을 얼마나 제자리에 잡아 둘지 (0~1). 펴는 동안 가장자리의 모서리는 둥글게 말리는데, 곧게 남아야 하는 곳에 쓴다.
    목과 어깨의 살은 내 얼굴형을 따라 조금 옮겨지므로, 옷도 그 자리에서 떠야 살이 옷을 뚫고 나오지 않는다 */
export function sew(body, field, { gap, loose = 20, hem = 0.005, skin: P = body.identityVertices, pin = null }) {
  const { points, triangles } = cut(body.visibleTriangles, field), n = points.length, N = body.bindNormals, skin = new Float32Array(n * 3), out = new Float32Array(n * 3), up = new Float32Array(n * 3), space = new Float32Array(n);
  points.forEach(([a, b, k], i) => { let l = 0; for (let c = 0; c < 3; c++) { skin[i * 3 + c] = P[a * 3 + c] * (1 - k) + P[b * 3 + c] * k; up[i * 3 + c] = N[a * 3 + c] * (1 - k) + N[b * 3 + c] * k; l += up[i * 3 + c] ** 2; } l = Math.sqrt(l) || 1; for (let c = 0; c < 3; c++) up[i * 3 + c] /= l; space[i] = gap(skin[i * 3], skin[i * 3 + 1], skin[i * 3 + 2], a); });
  const near = Array.from({ length: n }, () => new Set()), rim = new Map(); for (let i = 0; i < triangles.length; i += 3) for (let e = 0; e < 3; e++) { const a = triangles[i + e], b = triangles[i + (e + 1) % 3]; near[a].add(b); near[b].add(a); const back = b + '_' + a; if (rim.has(back)) rim.delete(back); else rim.set(a + '_' + b, [a, b]); }
  const edge = new Uint8Array(n); for (const [a, b] of rim.values()) edge[a] = edge[b] = 1; const ring = Array.from({ length: n }, () => []); for (const [a, b] of rim.values()) { ring[a].push(b); ring[b].push(a); }
  for (let i = 0; i < n * 3; i++) out[i] = skin[i] + up[i] * space[Math.floor(i / 3)]; const next = new Float32Array(n * 3), held = new Float32Array(n); if (pin) for (let i = 0; i < n; i++) if (edge[i]) held[i] = pin(skin[i * 3], skin[i * 3 + 1], skin[i * 3 + 2]);
  for (let turn = 0; turn < loose; turn++) {
    // 이웃의 가운데로 당겨 편 다음, 살보다 안쪽으로 들어간 곳만 다시 밀어낸다
    for (let i = 0; i < n; i++) { const list = edge[i] ? ring[i] : [...near[i]], m = [0, 0, 0]; for (const j of list) for (let c = 0; c < 3; c++) m[c] += out[j * 3 + c] / list.length; const pull = 0.6 * (1 - held[i]); for (let c = 0; c < 3; c++) next[i * 3 + c] = list.length ? out[i * 3 + c] * (1 - pull) + m[c] * pull : out[i * 3 + c]; }
    for (let i = 0; i < n; i++) { let d = 0; for (let c = 0; c < 3; c++) d += (next[i * 3 + c] - skin[i * 3 + c]) * up[i * 3 + c]; const push = Math.max(0, space[i] - d); for (let c = 0; c < 3; c++) out[i * 3 + c] = next[i * 3 + c] + up[i * 3 + c] * push; }
  }
  // 밑단을 안으로 접어 두께를 준다
  const all = [...out], tri = [...triangles], weights = points.map(([a, b, k]) => mixWeights(body, a, b, k)), fold = new Map(); for (const [a, b] of rim.values()) for (const i of [a, b]) if (!fold.has(i)) { fold.set(i, all.length / 3); for (let c = 0; c < 3; c++) all.push(out[i * 3 + c] - up[i * 3 + c] * Math.min(hem, space[i] * 0.9)); weights.push(weights[i]); }
  for (const [a, b] of rim.values()) tri.push(b, a, fold.get(a), b, fold.get(a), fold.get(b));
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(all, 3)); geometry.setIndex(tri); geometry.computeVertexNormals();
  geometry.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(weights.flatMap((w) => w.map((p) => p[0])), 4)); geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights.flatMap((w) => w.map((p) => p[1])), 4)); return geometry;
}
export function mixWeights(body, a, b, k) { const sum = new Map(); for (const [v, w] of [[a, 1 - k], [b, k]]) if (w) for (let i = 0; i < 4; i++) { const g = body.skinWeights[v * 4 + i] / 65535 * w; if (g) sum.set(body.skinIndices[v * 4 + i], (sum.get(body.skinIndices[v * 4 + i]) || 0) + g); } const top = [...sum].sort((p, q) => q[1] - p[1]).slice(0, 4), all = top.reduce((s, p) => s + p[1], 0) || 1; while (top.length < 4) top.push([0, 0]); return top.map(([i, w]) => [i, w / all]); }

const lin = (v) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4);
/**
 * 천: 거칠고, 짜임과 잔주름이 조금 보인다.
 * lining: 안쪽 면의 색, sheen: 비스듬히 보이는 곳이 밝아지는 보풀 윤기(어두운 천의 주름이 보인다),
 * edge: 앞섶의 띠(아래 설명), tinted: 점마다 넣은 색을 쓴다(줄무늬)
 */
export function cloth(color, { knit = 0.05, crease = 0.35, print = null, lining = null, sheen = 0, edge = null, tinted = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.94, metalness: 0, side: THREE.DoubleSide, vertexColors: tinted }); m.color.setRGB(...(print || tinted ? [1, 1, 1] : color.map(lin)));
  // 사진에서 뜬 무늬: 앞과 등은 앞에서 본 그대로, 옆구리는 옆에서 본 대로 입힌다. 조각은 거울처럼 이어 붙어 끝없이 되풀이된다
  const sheet = print && new THREE.DataTexture(print.data, print.width, print.height, THREE.RGBAFormat); if (sheet) { sheet.colorSpace = THREE.SRGBColorSpace; sheet.wrapS = sheet.wrapT = THREE.MirroredRepeatWrapping; sheet.magFilter = THREE.LinearFilter; sheet.minFilter = THREE.LinearMipmapLinearFilter; sheet.generateMipmaps = true; sheet.needsUpdate = true; m.userData.sheet = sheet; }
  // 옷감마다 다른 값(짜임, 주름, 윤기, 안감, 앞섶 띠)은 모두 uniform 으로 넘긴다. 셰이더의 글이 같아서 모든 옷감이 셰이더 하나를 함께 쓰고,
  // 새 옷을 고를 때 셰이더를 다시 만드느라 화면이 멈추지 않는다. (three 는 onBeforeCompile 의 글이 같으면 같은 셰이더로 여긴다. 값을 글에 박아 넣으면 서로 섞인다)
  // edge: { color, front, above, from, span, wide } 는 앞(z > front), 위(y > above)에서 |x| 가 wide 보다 작은 곳을 color 로 칠한다. 좌표는 옷을 지은 자리(vRest)다.
  // wide 는 높이 from 에서 아래로 span 만큼을 15칸으로 나눈 16곳의 값이고, 그 사이는 곧게 잇는다
  m.onBeforeCompile = (s) => {
    s.uniforms.selfLight = SELF; s.uniforms.weave = { value: new THREE.Vector4(knit, crease, sheen, lining ? 1 : 0) }; s.uniforms.lining = { value: new THREE.Color().setRGB(...(lining || [0, 0, 0]).map(lin)) };
    s.uniforms.edgeColor = { value: new THREE.Color().setRGB(...(edge ? edge.color : [0, 0, 0]).map(lin)) }; s.uniforms.edgeWide = { value: Float32Array.from({ length: 16 }, (_, i) => (edge ? edge.wide[i] : 0)) }; s.uniforms.edgeFrom = { value: new THREE.Vector4(...(edge ? [edge.front, edge.above, edge.from, 1 / edge.span] : [0, 0, 0, 0])) };
    if (sheet) { s.uniforms.sheet = { value: sheet }; s.uniforms.sheetSize = { value: new THREE.Vector2(...print.metres) }; }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying vec3 vRestUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vRestUp = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float selfLight; uniform vec4 weave; uniform vec3 lining; uniform vec3 edgeColor; uniform float edgeWide[16]; uniform vec4 edgeFrom; varying vec3 vRest; varying vec3 vRestUp;${sheet ? ' uniform sampler2D sheet; uniform vec2 sheetSize;' : ''}
      float edgeLimit(float y) { float f = clamp((edgeFrom.z - y) * edgeFrom.w, 0.0, 1.0) * 15.0, v = edgeWide[0]; for (int i = 0; i < 15; i++) v += (edgeWide[i + 1] - edgeWide[i]) * clamp(f - float(i), 0.0, 1.0); return v; }
      float dot3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5); }
      float cloud(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(dot3(i), dot3(i + vec3(1,0,0)), f.x), mix(dot3(i + vec3(0,1,0)), dot3(i + vec3(1,1,0)), f.x), f.y), mix(mix(dot3(i + vec3(0,0,1)), dot3(i + vec3(1,0,1)), f.x), mix(dot3(i + vec3(0,1,1)), dot3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float folds(vec3 p) { return cloud(p * vec3(16.0, 7.0, 16.0)) * 0.7 + cloud(p * vec3(38.0, 17.0, 38.0)) * 0.3; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nvec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition); float h = folds(vRest) * 0.012 * weave.y; float hx = dFdx(h), hy = dFdy(h); vec3 r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1); normal = normalize(abs(det) * normal - sign(det) * (hx * r1 + hy * r2));`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nbool inside = weave.w > 0.5 && !gl_FrontFacing; if (inside) diffuseColor.rgb = lining; else if (edgeFrom.w > 0.0 && vRest.z > edgeFrom.x && vRest.y > edgeFrom.y && abs(vRest.x) < edgeLimit(vRest.y)) diffuseColor.rgb = edgeColor; ${sheet ? 'float side = smoothstep(0.6, 0.9, abs(normalize(vRestUp).x)); diffuseColor.rgb *= mix(texture2D(sheet, vec2(vRest.x, -vRest.y) / sheetSize + 0.5).rgb, texture2D(sheet, vec2(vRest.z, -vRest.y) / sheetSize + 0.5).rgb, side);' : ''} diffuseColor.rgb *= 1.0 - weave.x * dot3(floor(vRest * 900.0)) - 0.10 * (1.0 - folds(vRest));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\nfloat fuzz = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0); diffuseColor.rgb += (diffuseColor.rgb * 1.5 + 0.012) * fuzz * weave.z * (inside ? 0.3 : 1.0); totalEmissiveRadiance += diffuseColor.rgb * 0.22 * selfLight;`);      // 윤기: 비스듬히 보이는 가장자리가 밝아진다. 안감 쪽은 줄인다
  };
  m.customProgramCacheKey = () => (sheet ? 'cloth-print' : 'cloth');
  return m;
}
/** 사진에서 턱 아래, 가슴께의 옷 색을 잰다. 살색과 비슷하면(옷이 안 보이면) null */
export function wornColor(canvas, landmarks, skin) {
  const { width: w, height: h } = canvas, ink = canvas.getContext('2d', { willReadFrequently: true }), chin = landmarks[152], wide = Math.abs(landmarks[454].x - landmarks[234].x), all = [];
  for (const dx of [-0.7, -0.45, 0.45, 0.7]) for (const dy of [0.55, 0.7]) { const x = Math.round((chin.x + dx * wide) * w), y = Math.round(chin.y * h + dy * wide * w), k = Math.max(2, Math.round(wide * w * 0.05)); if (x < k || y < k || x + k > w || y + k > h) continue; const d = ink.getImageData(x - k, y - k, k * 2, k * 2).data; for (let i = 0; i < d.length; i += 4) all.push([d[i], d[i + 1], d[i + 2]]); }
  if (all.length < 40) return null; const c = [0, 1, 2].map((i) => all.map((p) => p[i]).sort((a, b) => a - b)[all.length >> 1]); return Math.hypot(...c.map((v, i) => v - skin[i])) < 38 ? null : c;
}

/** 고를 수 있는 옷. sleeve: 어깨에서 소매 끝까지(m) 또는 'long'(손목 조금 위까지), leg: 바지 끝이 무릎보다 얼마나 위인지(m), skirt: 치마 끝이 무릎보다 얼마나 위인지(m), colors: [위, 아래] */
export const OUTFITS = { photo: {}, knit: { sleeve: SLEEVES.long, loose: 1.6, colors: [[214, 200, 178], [62, 66, 78]] }, summer: { sleeve: 0.13, leg: 0.11, colors: [[240, 238, 232], [104, 122, 148]] }, sleeveless: { sleeve: SLEEVES.none, leg: 0.11, colors: [[232, 160, 178], [214, 196, 166]] }, skirt: { sleeve: SLEEVES.long, skirt: 0.06, colors: [[238, 234, 228], [96, 44, 54]] }, dress: { sleeve: 0.12, skirt: -0.05, colors: [[92, 118, 150], [92, 118, 150]] }, wizard: { sleeve: SLEEVES.long, bare: [0.19, 0.07], robe: true, feet: [62, 46, 38], colors: [[232, 226, 212], [52, 50, 60]] } };

/** 높이(top → low)를 rows 칸으로 나눠, 칸마다 몸이 어느 쪽으로 얼마나 나와 있는지 잰다. 팔은 뺀다 */
export function girth(body, skin, part, top, low, rows) {
  const back = body.bindJoints[body.jointIndex.get('hips') * 3 + 2];
  // 높이마다 몸이 어느 쪽으로 얼마나 나와 있는지 잰다
  const A = 48, reach = Array.from({ length: rows + 1 }, () => new Float32Array(A)), inner = new Uint8Array(body.vertexCount); for (const v of body.innerVertices) inner[v] = 1; const row = (y) => (top - y) / (top - low) * rows;
  for (let v = 0; v < body.vertexCount; v++) { if (inner[v] || part.arm[v] > 0.3) continue; const x = skin[v * 3], y = skin[v * 3 + 1], z = skin[v * 3 + 2] - back, r = Math.round(row(y)); if (r < -1 || r > rows + 1) continue; const a = Math.round((Math.atan2(x, z) / Math.PI / 2 + 1) * A); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const k = r + i; if (k >= 0 && k <= rows) { const c = (a + j + A * 2) % A; reach[k][c] = Math.max(reach[k][c], Math.hypot(x, z)); } } }
  const even = (list) => list.map((_, i) => { let s = 0, w = 0; for (let d = -4; d <= 4; d++) { const k = 5 - Math.abs(d); s += Math.max(list[(i + d + A) % A], 0.05) * k; w += k; } return s / w; }), round = reach.map((l) => even(Float32Array.from(l))); return round;
}

/** 치마: 허리에서 퍼져 내려오는 주름 통. 위는 골반을, 다리 관절 아래는 살과 똑같이 두 다리를 따라간다. 그래야 앉을 때 허벅지가 치마를 뚫지 않는다 */
export function skirt(body, skin, { up = 0.06, flare = 0.085, pleats = 18, around = 144, rows = 22 } = {}) {
  const J = (name) => body.bindJoints.subarray(body.jointIndex.get(name) * 3, body.jointIndex.get(name) * 3 + 3), hips = J('hips'), top = hips[1] + 0.085, low = J('left_knee')[1] + up, joint = J('left_leg')[1], part = limbs(body), at = [], index = [], bones = [], weight = [], ids = ['hips', 'spine_1', 'left_leg', 'right_leg'].map((k) => [...body.rigJoints].indexOf(body.jointIndex.get(k)));
  const round = girth(body, skin, part, top, low, rows), A = round[0].length; let last = null;
  for (let r = 0; r <= rows; r++) { const t = r / rows, y = top + (low - top) * t, ring = new Float32Array(A); for (let i = 0; i < A; i++) ring[i] = Math.max(round[r][i] + 0.010, last ? last[i] : 0); last = ring;      // 아래로는 좁아지지 않는다
    for (let i = 0; i < around; i++) { const turn = i / around * Math.PI * 2, f = i / around * A, k = Math.floor(f), wave = Math.cos(turn * pleats), R = ring[k % A] * (1 - f + k) + ring[(k + 1) % A] * (f - k) + flare * t ** 1.25 + wave * 0.011 * ss(0.05, 0.7, t); at.push(Math.sin(turn) * R, y, hips[2] + Math.cos(turn) * R); const legs = 0.97 * ss(joint + 0.07, joint - 0.07, y), left = ss(-0.11, 0.11, Math.sin(turn) * R), spine = 0.4 * (1 - ss(0, 0.2, t)); bones.push(...ids); weight.push(1 - legs - spine * (1 - legs), spine * (1 - legs), legs * left, legs * (1 - left)); if (r) { const a = (r - 1) * around + i, b = (r - 1) * around + (i + 1) % around; index.push(a, a + around, b, b, a + around, b + around); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(bones, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4)); g.setIndex(index); g.computeVertexNormals(); return g;
}

/** 양말만 */
export function sockets(body, skin, color) { const f = fields(body, limbs(body)).socks; return [sew(body, f, { gap: () => 0.0035, loose: 30, hem: 0.003, skin }), cloth(color, { crease: 0.1 })]; }

export function dress(body, { top, bottom, feet, skin = body.identityVertices, print = null, outfit = OUTFITS.photo }) {
  const knee = body.bindJoints[body.jointIndex.get('left_knee') * 3 + 1], roomy = outfit.loose || 1, part = limbs(body), f = fields(body, part, { sleeve: outfit.sleeve, bare: outfit.bare, tuck: outfit.skirt !== undefined, leg: outfit.skirt !== undefined ? knee + 0.24 : outfit.leg === undefined ? 0 : knee + outfit.leg }), hips = body.bindJoints[body.jointIndex.get('hips') * 3 + 1], covered = new Uint8Array(body.vertexCount); for (let v = 0; v < covered.length; v++) covered[v] = f.shirt[v] > 0.012 || f.pants[v] > 0.018 || f.socks[v] > 0.012 ? 1 : 0;
  const shirt = sew(body, f.shirt, { gap: (x, y, z, v) => roomy * (part.arm[v] > 0.5 ? 0.007 : 0.0065 + 0.005 * ss(hips + 0.42, hips + 0.1, y)), loose: 34, hem: 0.006 , skin }), pants = sew(body, f.pants, { gap: (x, y) => 0.006 + 0.008 * ss(hips - 0.1, hips - 0.55, y), loose: 18, hem: 0.006 , skin }), socks = sew(body, f.socks, { gap: () => 0.0035, loose: 30, hem: 0.003 , skin });
  return { covered, parts: [[shirt, cloth(top, { print })], [pants, cloth(bottom, { crease: 0.45 })], ...(outfit.skirt === undefined ? [] : [[skirt(body, skin, { up: outfit.skirt }), cloth(bottom, { crease: 0.2 })]]), [socks, cloth(feet, { crease: 0.1 })]] };
}
