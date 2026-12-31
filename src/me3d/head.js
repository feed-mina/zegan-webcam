/*
 * GNM 머리를 화면에 그린다. 얼굴 살결은 웹캠 사진 한 장을 3D 얼굴에 그대로 비춰 입힌다.
 * 사진에 안 보이는 옆과 뒤는 사진에서 잰 살색과 머리색으로 채운다. 사진은 이 화면의 메모리에만 있다.
 */
import * as THREE from 'three';
import { REQUIRED_LANDMARKS } from '../soft/gnm/FaceCorrespondence.js';

const cl = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const lin = (v) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const PLAIN = { skin: [205, 160, 135], hair: [52, 38, 32], iris: [70, 45, 30], lips: [176, 98, 92] };
const FIXED = { teeth: [196, 188, 174], gums: [112, 56, 56], tongue: [124, 62, 62], scleras: [206, 197, 190] };
const CLAY = [214, 206, 196];

export function createHead(model) {
  const n = model.numVertices, geometry = new THREE.BufferGeometry(), attr = (size) => new THREE.BufferAttribute(new Float32Array(n * size), size);
  const position = attr(3), normal = attr(3), color = attr(3), spot = attr(2), cover = attr(1), lift = attr(1), ball = attr(3), pull = attr(3);
  position.usage = normal.usage = THREE.DynamicDrawUsage;
  for (const [k, v] of Object.entries({ position, normal, color, spot, cover, lift, ball, pull })) geometry.setAttribute(k, v);
  geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(model.triangles), 1));
  const picture = { value: new THREE.DataTexture(new Uint8Array([200, 160, 140, 255]), 1, 1) }, amount = { value: 0 }, glow = { value: 0 }, iris = { value: new THREE.Vector3(0.06, 0.03, 0.02) }; picture.value.needsUpdate = true;
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
  skin.onBeforeCompile = (s) => {
    s.uniforms.picture = picture; s.uniforms.amount = amount; s.uniforms.iris = iris; s.uniforms.glow = glow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 spot; attribute float cover; attribute float lift; attribute vec3 ball; attribute vec3 pull; varying vec3 vBall; uniform float amount; varying vec2 vSpot; varying float vCover;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = spot; vCover = cover; vBall = ball; transformed += normal * lift * amount + pull;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D picture; uniform float amount; uniform vec3 iris; uniform float glow; varying vec3 vBall; varying vec2 vSpot; varying float vCover;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, texture2D(picture, vSpot).rgb, clamp(vCover, 0.0, 1.0) * amount);\nif (dot(vBall, vBall) > 0.5) { vec3 b = normalize(vBall); float d = b.z > 0.0 ? length(b.xy) : 1.0; vec3 white = diffuseColor.rgb * (1.0 - 0.5 * smoothstep(0.05, 0.5, b.y)) * (1.0 - 0.35 * smoothstep(0.35, 0.8, abs(b.x))); vec3 ring = iris * (0.55 + 0.75 * smoothstep(0.17, 0.4, d)) * (1.0 - 0.6 * smoothstep(0.42, 0.49, d)); vec3 eye = mix(ring, white, smoothstep(0.46, 0.51, d)); eye = mix(vec3(0.004), eye, smoothstep(0.17, 0.2, d)); eye += vec3(0.7) * (1.0 - smoothstep(0.03, 0.065, length(b.xy - vec2(0.12, 0.16)))); diffuseColor.rgb = eye; }').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * glow;');
  };
  const mesh = new THREE.Mesh(geometry, skin); mesh.frustumCulled = false;

  const part = Array.from(model.materialId, (id) => model.meta.materialNames[id]), region = Array.from(model.regionId, (id) => model.meta.regionNames[id] || '');
  let tone = PLAIN, look = 'photo';
  // 머리카락이 나는 자리: 이마 위와 뒤통수. 귀와 목은 뺀다
  const scalp = new Float32Array(n), t = model.template;
  for (let v = 0; v < n; v++) {
    if (part[v] !== 'skin' || region[v]) continue; const x = Math.abs(t[v * 3]), y = t[v * 3 + 1], z = t[v * 3 + 2];
    const line = z > 0.04 ? 0.318 + (z - 0.04) * 0.75 : z > 0 ? 0.300 + z * 0.45 : 0.300 + Math.max(-0.085, z * 2.6), ear = x > 0.068 && z > -0.024 && z < 0.036 && y < 0.313 ? 0 : 1; scalp[v] = ss(-0.008, 0.012, y - line) * ear;
  }

  for (let v = 0; v < n; v++) lift.array[v] = scalp[v] ** 2 * 0.008;
  // 눈알 점마다 눈 가운데에서 본 방향을 적어 둔다. 눈동자를 점 색 대신 둥글게 그린다
  for (let v = 0; v < n; v++) { const j = { left_eye: 2, right_eye: 3 }[model.meta.componentNames[model.componentId[v]]]; if (!j) continue; const d = [0, 1, 2].map((a) => t[v * 3 + a] - model.templateJoints[j * 3 + a]), r = Math.hypot(...d) || 1; ball.setXYZ(v, d[0] / r, d[1] / r, d[2] / r); }

  function paint() {
    for (let v = 0; v < n; v++) {
      const p = part[v]; let c;
      if (look === 'clay') c = p === 'skin' ? CLAY : [230, 226, 220];
      else if (p === 'skin') { const lips = /_lip/.test(region[v]) ? 0.8 : 0, h = scalp[v]; const right = tone.sides ? ss(-0.05, 0.05, t[v * 3]) : 0; c = (tone.sides ? tone.sides[0].map((s, i) => s * (1 - right) + tone.sides[1][i] * right) : tone.skin).map((s, i) => (s * (1 - lips) + tone.lips[i] * lips) * (1 - h) + tone.hair[i] * h); }
      else c = /irises|pupils/.test(p) ? FIXED.scleras : FIXED[p] || tone.skin;
      color.setXYZ(v, lin(c[0]), lin(c[1]), lin(c[2]));
    }
    iris.value.set(...(look === 'clay' ? [120, 112, 104] : tone.iris).map(lin)); color.needsUpdate = true; amount.value = look === 'photo' ? 1 : 0;
  }
  function update() { if (model.updateMesh(position.array, normal.array)) position.needsUpdate = normal.needsUpdate = true; }

  /** 사진을 얼굴에 비춘다. pose 는 그 사진에서 푼 고개와 자리(follow 의 결과) */
  function wear(canvas, landmarks, pose, aspect) {
    model.setExpressionVector(pose.expression); model.resetPose(); update();
    const { scale: s, rotation: r, translation: t } = pose.transform, q = position.array, m = normal.array, t0 = model.template;
    const reach = new Float32Array(n), side = (v, a) => (q[v * 3 + a] - t[a]) / s; tone = colors(canvas, landmarks);
    const { width, height } = canvas, seen = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, width, height).data, bright = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2], usual = bright(tone.skin), gate = cl(bright(tone.hair) / usual * 1.35, 0.1, 0.4);     // 그늘진 살보다 어둡고 머리카락만큼 어두운 곳만 거른다
    for (let v = 0; v < n; v++) {
      const a = side(v, 0), b = side(v, 1), c = side(v, 2), px = (r[0] * a + r[3] * b + r[6] * c) / aspect, py = -(r[1] * a + r[4] * b + r[7] * c); spot.setXY(v, px, 1 - py);
      if (part[v] !== 'skin' || px < 0.01 || px > 0.99 || py < 0.01 || py > 0.99) continue;
      const face = r[2] * m[v * 3] + r[5] * m[v * 3 + 1] + r[8] * m[v * 3 + 2], x = Math.abs(t0[v * 3]), y = t0[v * 3 + 1], z = t0[v * 3 + 2];
      let on = ss(0.25, 0.6, face) * ss(0.02, 0.055, z) * (region[v] || y > 0.3 ? 1 : ss(0.186, 0.200, y) * ss(0.075, 0.095, z));
      // 얼굴 가장자리에 흘러내린 머리카락은 얼굴에 묻히지 않는다. 눈썹, 눈, 입, 수염이 있는 안쪽은 어두워도 그대로 둔다
      const inner = Math.max(ss(0.060, 0.046, x) * ss(0.190, 0.205, y) * ss(0.345, 0.325, y), /orbital|_lip|nose|brow/.test(region[v]) ? ss(0.066, 0.052, x) : 0), i = (Math.floor(py * height) * width + Math.floor(px * width)) * 4, dark = ss(gate, gate * 1.5, bright([seen[i], seen[i + 1], seen[i + 2]]) / usual);
      if (!scalp[v]) on *= inner + (1 - inner) * dark; reach[v] = on;
    }
    cover.array.set(reach); cover.needsUpdate = true; spot.needsUpdate = true;
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8; picture.value.dispose(); picture.value = texture;
    paint();
  }
  paint(); update();
  return {
    mesh, update, wear, paint, model, part, region, pull, lift, scalp, skin, get tone() { return tone; },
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
  const skin = take([at(50), at(280), at(151), at(205), at(425)], size) || PLAIN.skin, sides = [[at(50), at(205), at(123)], [at(280), at(425), at(352)]].map((spots) => (take(spots, size) || skin).map((v, i) => (v * 0.7 + skin[i] * 0.3) * 0.93));
  return { sides, skin, hair: tops[Math.floor(tops.length * 0.35)] || PLAIN.hair, lips: take([at(17), at(0), at(314), at(84)], size * 0.4) || PLAIN.lips, iris: take([at(470), at(472), at(475), at(477)], Math.max(1, size * 0.25)) || PLAIN.iris };
}
