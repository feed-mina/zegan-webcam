/*
 * 3D 방: 벽, 바닥, 가구, 소품, 빛을 만들고 테마 표(themes.js)대로 색을 바꾼다. 모두 코드로 빚어서 따로 받는 파일이 없다.
 * 같은 부분은 재질 하나를 함께 쓴다. 그래서 재질의 색만 바꾸면 그 부분의 물건이 한꺼번에 바뀐다.
 * 모니터와 창문은 누르면 서랍이 열리는 단추이기도 해서(app.js), 다른 물건과 따로 밝힐 수 있게 이름표(userData.thing)와 제 재질을 갖는다.
 */
import * as THREE from 'three'; import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ROOM, PARTS, THEMES } from './themes.js';

/** 캐릭터가 서는 자리 */
export const SPOT = [0.35, 0.022, 0.6];
/** 물건을 밝힐 때: 몸체가 내는 빛의 세기와, 그림(창밖 풍경, 모니터 화면)을 밝게 하는 배율 */
const GLOW = 0.3, BRIGHT = 1.25;

export function createRoom() {
  const scene = new THREE.Scene(), room = new THREE.Group(); scene.add(room);

  /* ---------- 재질: 부분마다 하나씩 공유하므로 색 하나로 전체가 바뀐다 ---------- */
  function canvasTexture(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }
  const planks = canvasTexture(512, 512, (g, w, h) => {
    const n = 8, ph = h / n;
    for (let i = 0; i < n; i++) {
      const split = (i * 197) % w;
      for (const [x, len, k] of [[split - w, w, i], [split, w, i + 3]]) {
        const v = 222 + (k * 37) % 30;
        g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, i * ph, len, ph);
        g.fillStyle = 'rgba(60,60,60,.45)'; g.fillRect(x, i * ph, 2, ph);
      }
      g.strokeStyle = 'rgba(90,90,90,.13)';
      for (let j = 1; j < 6; j++) { g.beginPath(); g.moveTo(0, i * ph + j * ph / 6); g.bezierCurveTo(w / 3, i * ph + j * ph / 6 + 5, w / 1.5, i * ph + j * ph / 6 - 5, w, i * ph + j * ph / 6); g.stroke(); }
      g.fillStyle = 'rgba(60,60,60,.45)'; g.fillRect(0, i * ph, w, 2);
    }
  });
  planks.wrapS = planks.wrapT = THREE.RepeatWrapping; planks.repeat.set(2, 1.7);

  const M = {};
  for (const k in PARTS) if (k !== 'chara') M[k] = new THREE.MeshStandardMaterial({ roughness: k === 'metal' ? 0.45 : 0.85, metalness: k === 'metal' ? 0.3 : 0 });
  M.floor.map = planks; M.floor.roughness = 0.6;

  function add(geo, part, x, y, z, parent = room) {
    const m = new THREE.Mesh(geo, M[part]);
    m.position.set(x, y, z); m.castShadow = part !== 'wall' && part !== 'floor'; m.receiveShadow = true;
    m.userData.part = part; parent.add(m);
    return m;
  }
  const box = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
  const cyl = (a, b, h, s = 28) => new THREE.CylinderGeometry(a, b, h, s);
  const ball = r => new THREE.SphereGeometry(r, 28, 20);

  /* ---------- 바닥과 벽. 카메라를 가리는 벽은 자동으로 숨긴다 ---------- */
  const { w: W, d: D, h: H } = ROOM, T = 0.1;
  add(new THREE.BoxGeometry(W + T * 2, 0.12, D + T * 2), 'floor', 0, -0.06, 0);

  const walls = [];
  function wall(len, x, z, rotY, hole) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rotY; room.add(g);
    const s = new THREE.Shape([[-len / 2, 0], [len / 2, 0], [len / 2, H], [-len / 2, H]].map(p => new THREE.Vector2(...p)));
    if (hole) s.holes.push(new THREE.Path([[hole.x, hole.y], [hole.x, hole.y + hole.h], [hole.x + hole.w, hole.y + hole.h], [hole.x + hole.w, hole.y]].map(p => new THREE.Vector2(...p))));
    add(new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false }), 'wall', 0, 0, -T, g);
    add(box(len, 0.09, 0.03, 0.008), 'trim', 0, 0.045, 0.015, g);
    walls.push({ g, n: new THREE.Vector3(Math.sin(rotY), 0, Math.cos(rotY)) });
    return g;
  }
  const WIN = { x: -0.75, y: 0.95, w: 1.5, h: 1.1 };
  const back = wall(W, 0, -D / 2, 0);
  const left = wall(D, -W / 2, 0, Math.PI / 2, WIN);
  wall(W, 0, D / 2, Math.PI);
  wall(D, W / 2, 0, -Math.PI / 2);

  /* 창문, 창밖 풍경, 커튼 */
  const skyCanvas = document.createElement('canvas'); skyCanvas.width = 512; skyCanvas.height = 376;
  const skyTex = new THREE.CanvasTexture(skyCanvas); skyTex.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(WIN.w, WIN.h), new THREE.MeshBasicMaterial({ map: skyTex, toneMapped: false }));
  sky.position.set(0, WIN.y + WIN.h / 2, -T + 0.01); left.add(sky);
  const frame = [[WIN.w + 0.12, 0.07, 0, WIN.y], [WIN.w + 0.12, 0.07, 0, WIN.y + WIN.h], [0.07, WIN.h, -WIN.w / 2, WIN.y + WIN.h / 2], [0.07, WIN.h, WIN.w / 2, WIN.y + WIN.h / 2], [0.04, WIN.h, 0, WIN.y + WIN.h / 2], [WIN.w, 0.04, 0, WIN.y + WIN.h * 0.62]]
    .map(([w, h, x, y]) => add(box(w, h, 0.07, 0.01), 'trim', x, y, 0.01, left));
  add(cyl(0.015, 0.015, 2.3), 'metal', 0, 2.2, 0.1, left).rotation.z = Math.PI / 2;
  for (const side of [-1, 1]) for (let i = 0; i < 5; i++)
    add(cyl(0.05, 0.06, 1.55, 14), 'soft', side * (0.83 + i * 0.062), 1.42, 0.1 + (i % 2) * 0.025, left);

  /* 창으로 들어온 빛 자국 */
  const patchTex = canvasTexture(128, 128, (g, w, h) => {
    g.filter = 'blur(3px)'; g.fillStyle = '#fff';
    for (const x of [8, 67]) { g.fillRect(x, 8, 53, 66); g.fillRect(x, 80, 53, 40); }
  });
  const patchGeo = new THREE.BufferGeometry();
  patchGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1.2, 0.034, -0.35, -1.2, 0.034, 1.05, 0.7, 0.034, 0.1, 0.7, 0.034, 1.5], 3));
  patchGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  patchGeo.setIndex([0, 1, 2, 2, 1, 3]);
  const patch = new THREE.Mesh(patchGeo, new THREE.MeshBasicMaterial({ map: patchTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  room.add(patch);

  /* ---------- 가구 ---------- */
  // 침대: 뒤쪽 왼편
  const bed = new THREE.Group(); bed.position.set(-1.28, 0, -0.72); room.add(bed);
  add(box(1.25, 0.26, 2.05, 0.03), 'wood', 0, 0.2, 0, bed);
  add(box(1.3, 0.95, 0.08, 0.04), 'wood', 0, 0.5, -1.02, bed);
  add(box(1.18, 0.2, 1.95, 0.08), 'trim', 0, 0.42, 0.02, bed);
  add(box(1.28, 0.16, 1.4, 0.07), 'soft', 0, 0.49, 0.32, bed);
  add(box(1.29, 0.07, 0.3, 0.03), 'cushion', 0, 0.565, 0.62, bed);
  for (const x of [-0.3, 0.3]) add(box(0.5, 0.15, 0.34, 0.07), 'trim', x, 0.58, -0.72, bed).rotation.x = -0.25;
  add(box(0.34, 0.32, 0.14, 0.07), 'cushion', 0.12, 0.69, -0.5, bed).rotation.x = -0.4;

  // 협탁과 조명
  add(box(0.42, 0.45, 0.4), 'wood', -0.36, 0.225, -1.56);
  add(ball(0.018), 'metal', -0.36, 0.3, -1.35);
  add(cyl(0.07, 0.09, 0.03), 'metal', -0.36, 0.465, -1.56);
  add(cyl(0.012, 0.012, 0.22), 'metal', -0.36, 0.58, -1.56);
  add(cyl(0.09, 0.15, 0.2), 'lamp', -0.36, 0.76, -1.56).castShadow = false;

  // 책상, 모니터, 의자: 뒤쪽 오른편
  const desk = new THREE.Group(); desk.position.set(1.25, 0, -1.44); room.add(desk);
  add(box(1.45, 0.05, 0.62), 'wood', 0, 0.73, 0, desk);
  for (const x of [-0.68, 0.68]) add(box(0.05, 0.72, 0.56), 'wood', x, 0.36, 0, desk);
  add(box(0.4, 0.3, 0.5), 'wood', 0.45, 0.55, 0, desk);
  const monitor = [add(box(0.72, 0.42, 0.035, 0.015), 'metal', -0.1, 1.06, -0.14, desk), add(cyl(0.025, 0.025, 0.14), 'metal', -0.1, 0.82, -0.15, desk), add(cyl(0.12, 0.12, 0.015), 'metal', -0.1, 0.765, -0.14, desk)];
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.38), new THREE.MeshBasicMaterial({ map: skyTex, toneMapped: false }));
  screen.position.set(-0.1, 1.06, -0.12); desk.add(screen);
  add(box(0.46, 0.02, 0.15, 0.008), 'trim', -0.1, 0.766, 0.1, desk);
  add(box(0.07, 0.025, 0.1, 0.012), 'trim', 0.24, 0.768, 0.1, desk);
  add(cyl(0.04, 0.035, 0.09), 'cushion', -0.56, 0.8, 0.05, desk);
  const chair = new THREE.Group(); chair.position.set(1.1, 0, -0.72); chair.rotation.y = 0.35; room.add(chair);
  add(box(0.46, 0.09, 0.44, 0.04), 'cushion', 0, 0.46, 0, chair);
  add(box(0.44, 0.48, 0.07, 0.035), 'cushion', 0, 0.78, 0.21, chair);
  for (const x of [-0.18, 0.18]) for (const z of [-0.17, 0.17]) add(cyl(0.018, 0.014, 0.42, 12), 'metal', x, 0.21, z, chair);

  // 벽 선반과 책, 액자
  add(box(1.3, 0.04, 0.22, 0.01), 'wood', 1.25, 1.62, 0.12, back);
  const bookParts = ['cushion', 'trim', 'rug', 'wood', 'soft', 'cushion', 'plant', 'trim', 'rug', 'cushion'];
  bookParts.forEach((p, i) => { const h = 0.2 + (i * 7 % 5) * 0.022; add(box(0.042, h, 0.15, 0.005), p, 0.7 + i * 0.049, 1.64 + h / 2, 0.12, back); });
  add(cyl(0.06, 0.045, 0.1), 'trim', 1.68, 1.69, 0.12, back);
  for (let i = 0; i < 9; i++) { const a = i * 2.4; add(ball(0.045), 'plant', 1.68 + Math.cos(a) * 0.055, 1.78 + (i % 3) * 0.035, 0.12 + Math.sin(a) * 0.055, back); }
  add(box(0.66, 0.86, 0.035, 0.01), 'wood', -1.28, 1.62, 0.02, back);
  const art = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.78), new THREE.MeshBasicMaterial({ map: skyTex }));
  art.position.set(-1.28, 1.62, 0.04); back.add(art);
  skyTex.anisotropy = 4;

  // 러그, 화분, 낮은 수납장
  add(cyl(0.88, 0.88, 0.018, 56), 'rug', 0.35, 0.009, 0.6);
  add(cyl(0.62, 0.62, 0.004, 56), 'soft', 0.35, 0.02, 0.6);
  add(cyl(0.17, 0.13, 0.28), 'trim', 1.78, 0.14, 0.05);
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, s = 0.35 + (i % 4) * 0.13;
    const leaf = add(new THREE.SphereGeometry(0.1, 14, 10), 'plant', 1.78 + Math.cos(a) * 0.16, 0.42 + s, 0.05 + Math.sin(a) * 0.16);
    leaf.scale.set(0.55, 1.5, 0.22); leaf.rotation.set(Math.sin(a) * 0.6, -a, -Math.cos(a) * 0.6);
  }
  add(cyl(0.02, 0.025, 0.55, 10), 'wood', 1.78, 0.5, 0.05);
  add(box(0.4, 0.5, 1.0), 'wood', 1.87, 0.25, 1.1);
  for (const z of [0.87, 1.33]) { add(box(0.02, 0.4, 0.43, 0.008), 'trim', 1.665, 0.26, z); add(ball(0.016), 'metal', 1.648, 0.3, z); }

  /* ---------- 단추 노릇을 하는 물건: 창문과 모니터 (누르면 app.js 가 방 서랍과 방송 칸을 연다) ----------
   * 몸체(bodies)는 같은 부분의 다른 물건과 따로 밝힐 수 있게 제 재질을 하나씩 갖고, 색은 그 부분의 색을 그대로 따라간다. 그림(face)은 창밖 풍경과 모니터 화면이다.
   * 밝힐 때는 몸체가 빛을 내고 그림이 밝아지며, 둘레에 테마의 강조색 테두리(rim)가 생긴다. 흰 창틀처럼 더 밝아질 수 없는 것도 테두리로 알아볼 수 있다. */
  const things = {}, twins = [], edge = () => new THREE.MeshBasicMaterial({ toneMapped: false });
  function thing(name, bodies, face, rim, parent) {
    for (const m of bodies) { const part = m.userData.part; m.material = M[part].clone(); twins.push({ mat: m.material, part, name }); }
    rim.visible = false; rim.userData.rim = name; parent.add(rim); things[name] = { meshes: [...bodies, face], face: face.material, rim }; for (const m of things[name].meshes) m.userData.thing = name;
  }
  { // 창문의 테두리: 창틀보다 조금 큰 네모 띠를 벽에 붙인다. 가운데는 뚫려 있어서 창밖 풍경을 가리지 않는다
    const around = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map((p) => new THREE.Vector2(...p)), band = new THREE.Shape(around(WIN.w + 0.19, WIN.h + 0.15)); band.holes.push(new THREE.Path(around(WIN.w, WIN.h).reverse()));
    const rim = new THREE.Mesh(new THREE.ShapeGeometry(band), edge()); rim.position.set(0, WIN.y + WIN.h / 2, 0.004); thing('window', frame, sky, rim, left);
  }
  { // 모니터의 테두리: 조금 큰 상자의 안쪽 면만 그린다. 어느 쪽에서 봐도 모니터 둘레로 삐져나온 곳만 보인다
    const rim = new THREE.Mesh(box(0.78, 0.48, 0.075, 0.03), edge()); rim.material.side = THREE.BackSide; rim.position.set(-0.1, 1.06, -0.14); thing('monitor', monitor, screen, rim, desk);
  }

  /* ---------- 테마마다 나타나는 소품 ---------- */
  const props = { cozy: [], neon: [], forest: [] };
  function prop(theme, parent = room) { const g = new THREE.Group(); parent.add(g); props[theme].push(g); return g; }
  const glowMat = c => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
  { // 포근한 낮: 벽의 꼬마전구
    const g = prop('cozy', back), bulb = glowMat('#ffd37a');
    for (let i = 0; i <= 14; i++) {
      const t = i / 14, m = new THREE.Mesh(ball(0.022), bulb);
      m.position.set(-1.95 + t * 3.9, 2.25 - Math.abs(Math.sin(t * Math.PI * 3)) * 0.14, 0.05); g.add(m);
    }
  }
  { // 네온 밤: LED 띠와 초승달 네온사인
    const g = prop('neon', back), cyan = glowMat('#5fe6ff'), pink = glowMat('#ff7ac0');
    const strip = new THREE.Mesh(box(W - 0.1, 0.03, 0.03, 0.01), cyan); strip.position.set(0, H - 0.05, 0.03); g.add(strip);
    const under = new THREE.Mesh(box(1.25, 0.02, 0.02, 0.008), pink); under.position.set(1.25, 1.59, 0.2); g.add(under);
    const moon = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.018, 10, 40, Math.PI * 1.35), pink); moon.position.set(0.05, 1.72, 0.05); moon.rotation.z = 0.9; g.add(moon);
    const g2 = prop('neon', left), s2 = new THREE.Mesh(box(D - 0.1, 0.03, 0.03, 0.01), cyan); s2.position.set(0, H - 0.05, 0.03); g2.add(s2);
  }
  { // 숲속 아침: 벽을 타고 내려온 덩굴과 버섯
    const g = prop('forest', back);
    for (let v = 0; v < 9; v++) {
      const x = -1.95 + v * 0.48, len = 3 + (v * 5) % 6;
      for (let i = 0; i < len; i++) {
        const l = add(new THREE.SphereGeometry(0.06, 10, 8), 'plant', x + Math.sin(i * 1.7 + v) * 0.05, H - 0.04 - i * 0.085, 0.05, g);
        l.scale.set(1, 0.75, 0.4); l.rotation.z = Math.sin(i * 2 + v);
      }
    }
    const g2 = prop('forest');
    for (const [x, z, s] of [[-0.45, 1.45, 1], [-0.27, 1.55, 0.7], [-0.62, 1.58, 0.55]]) {
      add(cyl(0.035 * s, 0.05 * s, 0.17 * s), 'trim', x, 0.085 * s, z, g2);
      add(new THREE.SphereGeometry(0.12 * s, 22, 12, 0, 6.3, 0, 1.6), 'cushion', x, 0.15 * s, z, g2);
    }
  }

  /* 공기 중 알갱이: 먼지, 불빛, 반딧불 */
  const N = 60, seeds = Array.from({ length: N }, (_, i) => [(i * 0.618) % 1, (i * 0.383) % 1, (i * 0.271) % 1]);
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  const dustMat = new THREE.PointsMaterial({ size: 0.035, transparent: true, opacity: 0.75, depthWrite: false, map: canvasTexture(32, 32, g => { const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); }) });
  const dust = new THREE.Points(dustGeo, dustMat); room.add(dust);
  function moveDust(t) {
    const p = dustGeo.attributes.position;
    seeds.forEach(([a, b, c], i) => p.setXYZ(i, (a - 0.5) * W * 0.92 + Math.sin(t * 0.3 + i) * 0.12, 0.2 + ((b + t * 0.012) % 1) * (H - 0.4), (c - 0.5) * D * 0.92 + Math.cos(t * 0.25 + i * 2) * 0.12));
    p.needsUpdate = true;
  }

  /* ---------- 빛 ---------- */
  const hemi = new THREE.HemisphereLight(); scene.add(hemi);
  const key = new THREE.DirectionalLight(); key.position.set(2.6, 5, 4); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 4; key.shadow.normalBias = 0.014;
  Object.assign(key.shadow.camera, { left: -3.2, right: 3.2, top: 3.2, bottom: -3.2, near: 1, far: 12 }); scene.add(key);
  const lampLight = new THREE.PointLight('#fff', 1, 5); lampLight.position.set(-0.36, 0.95, -1.35); scene.add(lampLight);
  const stripLight = new THREE.PointLight('#fff', 1, 6); stripLight.position.set(0.5, 2.15, -1.1); scene.add(stripLight);

  /* ---------- 창밖 풍경 그리기 ---------- */
  function paintSky(id) {
    const g = skyCanvas.getContext('2d'), w = 512, h = 376;
    const fill = (...c) => { const r = g.createLinearGradient(0, 0, 0, h); c.forEach((x, i) => r.addColorStop(i / (c.length - 1), x)); g.fillStyle = r; g.fillRect(0, 0, w, h); };
    const disc = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    if (id === 'cozy') {
      fill('#8fd0ec', '#ffe9c4'); disc(385, 95, 42, '#fff3bd');
      for (const [x, y] of [[90, 100], [230, 150]]) for (const [a, b, r] of [[0, 0, 26], [30, -12, 32], [64, 0, 24]]) disc(x + a, y + b, r, '#ffffff');
      disc(110, 520, 250, '#a9c46c'); disc(400, 560, 270, '#86ab55');
    } else if (id === 'neon') {
      fill('#140b3a', '#5b2a8c', '#ff5f9e'); disc(395, 80, 34, '#ffe9f5');
      for (let i = 0; i < 40; i++) disc((i * 137) % w, (i * 71) % 170, 1.4, '#ffffff');
      for (let i = 0; i < 12; i++) {
        const bh = 90 + (i * 67) % 150, x = i * 44; g.fillStyle = i % 2 ? '#1a1040' : '#251654'; g.fillRect(x, h - bh, 42, bh);
        for (let r = 0; r < bh / 18 - 1; r++) for (let c = 0; c < 3; c++) if ((i * 3 + r * 5 + c * 7) % 4) { g.fillStyle = (r + c + i) % 3 ? '#ffd36e' : '#5fe6ff'; g.fillRect(x + 6 + c * 12, h - bh + 9 + r * 18, 7, 9); }
      }
    } else {
      fill('#f7f7cf', '#cfe6b0', '#8fbf7f'); disc(255, 105, 48, '#fffbe0');
      for (const [c, base, n, s] of [['#a5cc93', 270, 9, 1], ['#6ba266', 320, 7, 1.35], ['#356f41', 385, 6, 1.7]])
        for (let i = 0; i <= n; i++) { const x = i * w / n + (s * 31) % 40 - 20, t = (110 + (i * 43) % 50) * s; g.fillStyle = c; for (const k of [0, 0.28, 0.52]) { g.beginPath(); g.moveTo(x, base - t + k * t); g.lineTo(x - (22 + k * 40) * s, base - t + (k + 0.48) * t); g.lineTo(x + (22 + k * 40) * s, base - t + (k + 0.48) * t); g.fill(); } }
    }
    skyTex.needsUpdate = true;
  }

  /* ---------- 테마 적용: 목표 값을 정해 두고 조금씩 다가간다 ---------- */
  let current = 'cozy';
  const C = (c) => new THREE.Color(c);
  function step(k) {
    const t = THEMES[current];
    for (const p in M) M[p].color.lerp(C(t.parts[p]), k); for (const w of twins) w.mat.color.copy(M[w.part].color);
    M.lamp.emissive.copy(M.lamp.color); M.lamp.emissiveIntensity += (t.glow - M.lamp.emissiveIntensity) * k;
    hemi.color.lerp(C(t.hemi[0]), k); hemi.groundColor.lerp(C(t.hemi[1]), k); hemi.intensity += (t.hemi[2] - hemi.intensity) * k;
    for (const [l, v] of [[key, t.key], [lampLight, t.lampLight], [stripLight, t.strip]]) { l.color.lerp(C(v[0]), k); l.intensity += (v[1] - l.intensity) * k; }
    patch.material.color.lerp(C(t.patch[0]), k); patch.material.opacity += (t.patch[1] - patch.material.opacity) * k;
    dustMat.color.lerp(C(t.parts.lamp), k);
    for (const id in props) for (const g of props[id]) { const s = g.scale.x + ((id === current ? 1 : 0.001) - g.scale.x) * k; g.scale.setScalar(s); g.visible = s > 0.02; }
  }

  const toCam = new THREE.Vector3(), LIT = new THREE.Color('#ffffff'), DARK = new THREE.Color('#000000');
  /** lit: 살짝 밝힌 부분, hot: 밝힌 물건. 둘 중 하나가 바뀔 때만 재질을 고친다 */
  let lit = null, hot = null;
  function shine() {
    for (const p in M) if (p !== 'lamp') { M[p].emissive.copy(p === lit ? LIT : DARK); M[p].emissiveIntensity = 0.28; }
    for (const w of twins) { const on = w.name === hot; w.mat.emissive.copy(on || w.part === lit ? LIT : DARK); w.mat.emissiveIntensity = on ? GLOW : 0.28; }
    for (const name in things) { const t = things[name], on = name === hot; t.face.color.setScalar(on ? BRIGHT : 1); t.rim.visible = on; if (on) t.rim.material.color.set(THEMES[current].page.accent); }
  }
  shine();
  return {
    scene, room, lights: { hemi, key, lampLight, stripLight }, get theme() { return current; },
    /** 단추 노릇을 하는 물건: 이름 → 그 물건의 조각들 (맨 끝이 그림) */
    things: Object.fromEntries(Object.entries(things).map(([name, t]) => [name, t.meshes])),
    /** 테마를 고른다. now 면 바로, 아니면 step 을 부를 때마다 조금씩 바뀐다 */
    setTheme(id, now = false) { current = id; paintSky(id); if (now) step(1); },
    /** dt 초만큼 색을 섞고 알갱이를 띄운다 */
    step(dt) { step(1 - Math.exp(-dt * 4)); },
    float: moveDust,
    /** 카메라를 가리는 벽을 숨긴다 */
    hideNear(camera) { for (const { g, n } of walls) g.visible = toCam.copy(camera.position).sub(g.position).dot(n) > 0; },
    /** 고른 부분만 살짝 밝힌다 (없으면 null) */
    light(part) { if (part !== lit) { lit = part; shine(); } },
    /** 물건 하나(monitor, window)를 밝히고 테두리를 두른다 (없으면 null). 테두리 색은 지금 테마의 강조색이다 */
    glow(name) { const next = name in things ? name : null; if (next !== hot) { hot = next; shine(); } },
  };
}
