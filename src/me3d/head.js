/*
 * GNM 머리를 화면에 그린다. 얼굴 살결은 웹캠 사진 한 장을 3D 얼굴에 그대로 비춰 입힌다.
 * 사진에 안 보이는 옆과 뒤는 사진에서 잰 살색과 머리색으로 채운다. 사진은 이 화면의 메모리에만 있다.
 */
import * as THREE from 'three';
import { REQUIRED_LANDMARKS } from '../soft/gnm/FaceCorrespondence.js';
import { even } from './even.js'; import { dollSheets } from './doll.js'; import { DOLL } from '../whole/self.js';

const cl = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const lin = (v) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const PLAIN = { skin: [205, 160, 135], hair: [52, 38, 32], iris: [70, 45, 30], lips: [176, 98, 92] };
const FIXED = { teeth: [198, 186, 168], gums: [92, 44, 44], tongue: [112, 54, 54], scleras: [190, 181, 174] };
const CLAY = [214, 206, 196];

export function createHead(model) {
  const n = model.numVertices, geometry = new THREE.BufferGeometry(), attr = (size) => new THREE.BufferAttribute(new Float32Array(n * size), size);
  const position = attr(3), normal = attr(3), color = attr(3), spot = attr(4), cover = attr(2), lift = attr(1), ball = attr(3), pull = attr(3);
  position.usage = normal.usage = THREE.DynamicDrawUsage;
  for (const [k, v] of Object.entries({ position, normal, color, spot, cover, lift, ball, pull })) geometry.setAttribute(k, v);
  geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(model.triangles), 1));
  const picture = { value: new THREE.DataTexture(new Uint8Array([200, 160, 140, 255]), 1, 1) }, amount = { value: 0 }, glow = { value: 0 }, iris = { value: new THREE.Vector3(0.06, 0.03, 0.02) }; picture.value.needsUpdate = true;
  // 인형 느낌에 쓰는 두 장: 살빛만 남긴 흐린 사본과, 어두운 무늬를 남길 곳·볼·입술 표시. 사진을 입힐 때 만든다.
  // 얼굴 점이 모자라 못 만들면 표시의 네 번째 값이 0인 빈 장을 둔다. 그러면 살갗은 사진 그대로 두고 눈과 윤기만 바뀐다
  const one = (r, g, b, a) => { const x = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); x.needsUpdate = true; return x; }, softPic = { value: one(200, 160, 140, 255) }, marks = { value: one(0, 0, 0, 0) }, fair = { value: new THREE.Vector3(0.58, 0.35, 0.26) };
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
  skin.onBeforeCompile = (s) => {
    s.uniforms.picture = picture; s.uniforms.amount = amount; s.uniforms.iris = iris; s.uniforms.glow = glow; s.uniforms.doll = DOLL; s.uniforms.softPic = softPic; s.uniforms.marks = marks; s.uniforms.fair = fair;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 spot; attribute vec2 cover; attribute float lift; attribute vec3 ball; attribute vec3 pull; varying vec3 vBall; uniform float amount; varying vec4 vSpot; varying vec2 vCover;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = spot; vCover = cover; vBall = ball; transformed += normal * lift * amount + pull;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D picture; uniform float amount; uniform vec3 iris; uniform float glow; uniform float doll; uniform sampler2D softPic; uniform sampler2D marks; uniform vec3 fair; float dollLips = 0.0; varying vec3 vBall; varying vec4 vSpot; varying vec2 vCover;').replace('#include <color_fragment>', '#include <color_fragment>\nvec3 plain = diffuseColor.rgb; float other = clamp(vCover.y, 0.0, 1.0), shown = clamp(vCover.x, 0.0, 1.0) * amount;\nvec3 sharp = mix(texture2D(picture, vSpot.xy).rgb, texture2D(picture, vSpot.zw).rgb, other);\ndiffuseColor.rgb = mix(plain, sharp, shown);\nif (doll > 0.0) { vec3 soft = mix(texture2D(softPic, vSpot.xy).rgb, texture2D(softPic, vSpot.zw).rgb, other); vec4 note = mix(texture2D(marks, vSpot.xy), texture2D(marks, vSpot.zw), other); vec3 mark = note.rgb * shown; vec3 gap = soft - fair; vec3 tidy = mix(plain, fair + gap * mix(0.45, 0.2, step(dot(gap, vec3(0.3, 0.59, 0.11)), 0.0)) + (sharp - soft) * 0.06, shown); tidy = mix(tidy, min(sharp, tidy), mark.r); tidy = mix(tidy, sharp, mark.b * 0.85); tidy *= mix(vec3(1.0), vec3(1.08, 0.86, 0.88), mark.g); tidy = mix(tidy, mix(vec3(dot(tidy, vec3(0.3, 0.59, 0.11))), tidy, 1.22) * vec3(1.03, 0.95, 0.96), mark.b * 0.8); dollLips = mark.b * doll; diffuseColor.rgb = mix(diffuseColor.rgb, max(vec3(0.0), tidy), doll * note.a); }\ndiffuseColor.rgb = max(vec3(0.0), mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 1.0 + 0.08 * amount)) * mix(vec3(1.0), vec3(1.05, 1.0, 0.97), amount);\nif (dot(vBall, vBall) > 0.5) { vec3 b = normalize(vBall); float d = (b.z > 0.0 ? length(b.xy) : 1.0) / (1.0 + 0.2 * doll); vec3 white = diffuseColor.rgb * (1.0 - 0.6 * smoothstep(-0.05, 0.4, b.y)) * (1.0 - 0.35 * smoothstep(0.35, 0.8, abs(b.x))); vec3 ring = iris * (0.6 + 0.7 * smoothstep(0.17, 0.4, d)) * (1.0 - 0.6 * smoothstep(0.43, 0.52, d)); vec3 eye = mix(ring, white, smoothstep(0.48, 0.54, d)); eye = mix(vec3(0.004), eye, smoothstep(0.17, 0.2, d)); eye += vec3(0.7) * (1.0 - smoothstep(0.03, 0.065, length(b.xy - vec2(0.12, 0.16)))); eye += vec3(0.55) * doll * (1.0 - smoothstep(0.015, 0.04, length(b.xy - vec2(-0.13, -0.10)))); eye = mix(eye, eye * 1.25 + iris * 0.25 * smoothstep(0.17, 0.5, d) * (1.0 - smoothstep(0.5, 0.56, d)), doll); diffuseColor.rgb = eye * (1.0 - 0.45 * smoothstep(0.05, 0.42, b.y)); }').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * glow;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= mix(1.0, 0.86, doll) * mix(1.0, 0.5, dollLips);').replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * vec3(1.0, 0.9, 0.85) * pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.5) * glow * 0.8 * doll;\n#include <opaque_fragment>');
  };
  const mesh = new THREE.Mesh(geometry, skin); mesh.frustumCulled = false;

  const part = Array.from(model.materialId, (id) => model.meta.materialNames[id]), region = Array.from(model.regionId, (id) => model.meta.regionNames[id] || '');
  let tone = PLAIN, look = 'photo';
  // 머리카락이 나는 자리: 이마 위와 뒤통수. 귀와 목은 뺀다
  const scalp = new Float32Array(n), t = model.template;
  for (let v = 0; v < n; v++) {
    if (part[v] !== 'skin' || region[v]) continue; const x = Math.abs(t[v * 3]), y = t[v * 3 + 1], z = t[v * 3 + 2];
    const line = z > 0.036 ? 0.272 + (0.318 + (z - 0.04) * 0.75 - 0.272) * ss(0.046, 0.066, z) : z > 0 ? 0.300 + z * 0.45 : 0.300 + Math.max(-0.085, z * 2.6), ear = x > 0.068 && z > -0.024 && z < 0.036 && y < 0.313 ? 0 : 1; scalp[v] = ss(-0.008, 0.012, y - line) * ear;
  }

  // 귀: 머리 옆으로 튀어나온 곳. 짧은 머리가 귀 위로 올라타지 않게 한다
  const ears = Float32Array.from({ length: n }, (_, v) => (Math.abs(t[v * 3]) > 0.068 && t[v * 3 + 2] > -0.034 && t[v * 3 + 2] < 0.036 && t[v * 3 + 1] < 0.318 ? 1 : 0));
  // 얼굴 반대쪽의 같은 자리. 한쪽이 그늘이면 여기 살결을 빌린다
  const other = new Int32Array(n), K = 0.004, grid = new Map(), cell = (x, y, z) => `${Math.floor(x / K)},${Math.floor(y / K)},${Math.floor(z / K)}`; for (let v = 0; v < n; v++) { other[v] = v; if (part[v] !== 'skin') continue; const k = cell(t[v * 3], t[v * 3 + 1], t[v * 3 + 2]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(v); }
  for (let v = 0; v < n; v++) { if (part[v] !== 'skin') continue; const x = -t[v * 3], y = t[v * 3 + 1], z = t[v * 3 + 2]; let best = K * K; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const j of grid.get(cell(x + a * K, y + b * K, z + c * K)) || []) { const d = (t[j * 3] - x) ** 2 + (t[j * 3 + 1] - y) ** 2 + (t[j * 3 + 2] - z) ** 2; if (d < best) { best = d; other[v] = j; } } }

  for (let v = 0; v < n; v++) lift.array[v] = scalp[v] ** 2 * 0.008;
  // 눈알 점마다 눈 가운데에서 본 방향을 적어 둔다. 눈동자를 점 색 대신 둥글게 그린다
  for (let v = 0; v < n; v++) { const j = { left_eye: 2, right_eye: 3 }[model.meta.componentNames[model.componentId[v]]]; if (!j) continue; const d = [0, 1, 2].map((a) => t[v * 3 + a] - model.templateJoints[j * 3 + a]), r = Math.hypot(...d) || 1; ball.setXYZ(v, d[0] / r, d[1] / r, d[2] / r); }

  function paint() {
    for (let v = 0; v < n; v++) {
      const p = part[v]; let c;
      if (look === 'clay') c = p === 'skin' ? CLAY : [230, 226, 220];
      else if (p === 'skin') { const lips = /_lip/.test(region[v]) ? 0.8 : 0, h = scalp[v]; c = tone.skin.map((s, i) => (s * (1 - lips) + tone.lips[i] * lips) * (1 - h) + tone.hair[i] * h); }
      else c = /irises|pupils/.test(p) ? FIXED.scleras : FIXED[p] || tone.skin;
      color.setXYZ(v, lin(c[0]), lin(c[1]), lin(c[2]));
    }
    iris.value.set(...(look === 'clay' ? [120, 112, 104] : tone.iris).map(lin)); fair.value.set(...tone.skin.map(lin)); color.needsUpdate = true; amount.value = look === 'photo' ? 1 : 0;
  }
  function update() { if (model.updateMesh(position.array, normal.array)) position.needsUpdate = normal.needsUpdate = true; }

  /** 사진을 얼굴에 비춘다. pose 는 그 사진에서 푼 고개와 자리(follow 의 결과) */
  function wear(canvas, landmarks, pose, aspect) {
    model.setExpressionVector(pose.expression); model.resetPose(); update();
    const { scale: s, rotation: r, translation: t } = pose.transform, q = position.array, m = normal.array, t0 = model.template;
    const reach = new Float32Array(n), side = (v, a) => (q[v * 3 + a] - t[a]) / s; tone = colors(canvas, landmarks);
    // 사진의 빛과 그늘을 걷어낸 사본을 입힌다. 가장자리는 고른 살색이라 옆얼굴, 목과 이어진다
    const clean = document.createElement('canvas'); clean.width = canvas.width; clean.height = canvas.height; const ink = clean.getContext('2d', { willReadFrequently: true }); ink.drawImage(canvas, 0, 0);
    const sheet = ink.getImageData(0, 0, clean.width, clean.height), flat = landmarks.length < REQUIRED_LANDMARKS ? null : even(sheet.data, clean.width, clean.height, landmarks); if (flat) { ink.putImageData(sheet, 0, 0); tone = { ...tone, skin: flat.tone }; }
    const shot = new Float32Array(n * 2), dark = flat ? flat.dark : 0; let right = 0;
    for (let v = 0; v < n; v++) {
      const a = side(v, 0), b = side(v, 1), c = side(v, 2), px = (r[0] * a + r[3] * b + r[6] * c) / aspect, py = -(r[1] * a + r[4] * b + r[7] * c); shot[v * 2] = px; shot[v * 2 + 1] = 1 - py; if (part[v] === 'skin') right += (t0[v * 3] - 0) * (px - 0.5);
      if (part[v] !== 'skin' || px < 0.01 || px > 0.99 || py < 0.01 || py > 0.99) continue;
      const face = r[2] * m[v * 3] + r[5] * m[v * 3 + 1] + r[8] * m[v * 3 + 2], y = t0[v * 3 + 1], z = t0[v * 3 + 2];
      reach[v] = ss(0.12, 0.5, face) * ss(0.02, 0.055, z) * (region[v] || y > 0.3 ? 1 : ss(0.186, 0.200, y) * ss(0.075, 0.095, z)) * (1 - scalp[v]);
    }
    // 사진의 왼쪽이 모델의 어느 쪽인지는 비춘 자리로 안다
    for (let v = 0; v < n; v++) { const o = other[v], x = t0[v * 3] * Math.sign(right) * -Math.sign(dark), k = part[v] === 'skin' && o !== v ? ss(0.004, 0.022, x) * Math.abs(dark) : 0; spot.setXYZW(v, shot[v * 2], shot[v * 2 + 1], shot[o * 2], shot[o * 2 + 1]); cover.setXY(v, reach[v] * (1 - k) + reach[o] * k, k); }
    cover.needsUpdate = true; spot.needsUpdate = true;
    const texture = new THREE.CanvasTexture(clean); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8; picture.value.dispose(); picture.value = texture;
    const sheets = dollSheets(sheet.data, clean.width, clean.height, landmarks, tone.skin);
    for (const [slot, key, space, none] of [[softPic, 'soft', THREE.SRGBColorSpace, [200, 160, 140, 255]], [marks, 'marks', THREE.NoColorSpace, [0, 0, 0, 0]]]) {
      let x = one(...none); if (sheets) { const c = document.createElement('canvas'); c.width = sheets.width; c.height = sheets.height; c.getContext('2d').putImageData(new ImageData(sheets[key], sheets.width, sheets.height), 0, 0); x = new THREE.CanvasTexture(c); x.colorSpace = space; }
      slot.value.dispose(); slot.value = x;
    }
    paint();
  }
  paint(); update();
  return {
    mesh, update, wear, paint, model, part, region, pull, lift, scalp, ears, skin, get tone() { return tone; },
    /** 인형 느낌에 쓰는 두 장 (살빛만 남긴 사본, 표시). 확인용 */
    get sheets() { return { soft: softPic.value.image, marks: marks.value.image }; },
    /** 사진에는 이미 빛이 담겨 있다. 어두운 무대에서는 그만큼 스스로 밝게 한다 */
    set glow(value) { glow.value = value; },
    set look(value) { look = value; paint(); }, get look() { return look; },
    set wire(value) { skin.wireframe = value; },
    /** 다른 3D 프로그램에서 열 수 있는 OBJ 글. 지금 표정 그대로 담는다 */
    obj() {
      const q = position.array, lines = ['# GNM Head 3.0 (Apache-2.0, https://github.com/google/gnm)']; for (let v = 0; v < n; v++) lines.push(`v ${(q[v * 3] * 100).toFixed(4)} ${(q[v * 3 + 1] * 100).toFixed(4)} ${(q[v * 3 + 2] * 100).toFixed(4)} ${[0, 1, 2].map((i) => (color.array[v * 3 + i] ** (1 / 2.2)).toFixed(3)).join(' ')}`);
      const f = model.triangles; for (let i = 0; i < f.length; i += 3) lines.push(`f ${f[i] + 1} ${f[i + 1] + 1} ${f[i + 2] + 1}`); return lines.join('\n') + '\n';
    },
  };
}

/** 사진에서 살색, 머리색, 입술색, 눈동자색을 잰다. 밝기 순으로 늘어놓은 가운데 값이라 그늘이나 반짝임에 덜 흔들린다 */
export function colors(canvas, landmarks) {
  if (landmarks.length < REQUIRED_LANDMARKS) return PLAIN;
  const { width: w, height: h } = canvas, ink = canvas.getContext('2d', { willReadFrequently: true });
  const take = (spots, size) => { const all = []; for (const [x, y] of spots) { const a = Math.round(x * w - size), b = Math.round(y * h - size), k = Math.max(1, Math.round(size * 2)); if (a < 0 || b < 0 || a + k > w || b + k > h) continue; const d = ink.getImageData(a, b, k, k).data; for (let i = 0; i < d.length; i += 4) all.push([d[i], d[i + 1], d[i + 2]]); } if (!all.length) return null; const mid = (i) => all.map((c) => c[i]).sort((p, q) => p - q)[all.length >> 1]; return [mid(0), mid(1), mid(2)]; };
  const at = (l) => [landmarks[l].x, landmarks[l].y], up = (l, k) => [landmarks[l].x + (landmarks[l].x - landmarks[168].x) * k, landmarks[l].y + (landmarks[l].y - landmarks[168].y) * k];
  const size = Math.abs(landmarks[454].x - landmarks[234].x) * w * 0.03;
  const tops = [10, 338, 297, 109, 67].flatMap((l) => [0.28, 0.4, 0.52].map((k) => take([up(l, k)], size * 0.6))).filter(Boolean).sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]);
  const skin = take([at(50), at(280), at(151), at(205), at(425)], size) || PLAIN.skin, L = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
  // 눈동자색은 테두리가 아니라 가운데와 테두리 사이에서 잰다. 눈꺼풀이나 흰자가 섞인 밝은 값은 버린다
  const rings = [[468, [469, 471, 472, 470]], [473, [474, 476, 477, 475]]].flatMap(([c, ring]) => ring.map((k) => take([[landmarks[c].x * 0.42 + landmarks[k].x * 0.58, landmarks[c].y * 0.42 + landmarks[k].y * 0.58]], Math.max(1, size * 0.15)))).filter(Boolean).sort((p, q) => L(p) - L(q)), found = rings[Math.floor(rings.length * 0.4)] || PLAIN.iris, most = Math.min(1, 0.52 * L(skin) / Math.max(1, L(found))), iris = found.map((v) => v * most);
  return { skin, hair: tops[Math.floor(tops.length * 0.35)] || PLAIN.hair, lips: take([at(17), at(0), at(314), at(84)], size * 0.4) || PLAIN.lips, iris };
}
