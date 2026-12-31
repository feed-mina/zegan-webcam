/*
 * 한자리에서 앞을 보는 화면: 360도 사진을 두르고, 캐릭터 뒤에 소품과 금가루를 띄운다. 돌려 보는 방(room.js)과는 따로 도는 장면이다.
 * 소품은 빛 계산이 없는 재질로 그린다. 대신 읽을 때 한 번, 벽난로 쪽이 밝은 음영을 점마다 색으로 구워 넣는다.
 */
import * as THREE from 'three'; import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import fireplace from './assets/fireplace.jpg'; import candles from './assets/candles.glb'; import openBook from './assets/open-book.glb'; import broom from './assets/broom.glb';
import { SEATS } from './themes.js';

/** 보는 사람의 눈 자리. 캐릭터는 가운데(0, 0, 0)에 서서 +z 를 본다 */
export const EYE = { y: 1.45, far: 2.4, near: 1.6, down: 0.1 };
/** 고개를 돌릴 수 있는 만큼 (라디안). 사진 오른쪽의 텔레비전이 보이지 않을 만큼만 돈다 */
export const TURN = { left: 0.3, right: 0.08, up: 0.1, down: 0.1 };
/** 소품 자리: [종류, x, y, z, 가장 긴 쪽 길이(m), 기울기 x, y, z]. 모두 캐릭터보다 뒤라서 얼굴과 손을 가리지 않는다 */
export const PLACES = [
  ['candles', -1.0, 1.66, -0.9, 0.24, 0, 0.4, 0], ['candles', 0.72, 1.74, -1.1, 0.2, 0, 2.1, 0], ['candles', -0.6, 1.82, -1.5, 0.17, 0, 1.2, 0], ['candles', 1.4, 1.6, -1.2, 0.24, 0, 3.6, 0],
  ['book', -1.12, 1.12, -0.7, 0.36, 0.75, 0.45, 0.1], ['book', 1.0, 1.36, -0.9, 0.3, 0.8, -0.5, -0.12], ['broom', 1.28, 1.02, -0.9, 0.8, 0, 0.5, -0.35],
];
export const GOLD = 30;

const FIRE = new THREE.Vector3(0.75, 0.05, 0.65).normalize();
/** 모형 하나를 한 덩어리로 합치고, 가장 긴 쪽이 1m 가 되게 맞춘 뒤 음영을 굽는다 */
export async function bake(bytes, loader = new GLTFLoader()) {
  const { scene } = await loader.parseAsync(bytes.slice().buffer, ''), group = new THREE.Group(), box = new THREE.Box3().setFromObject(scene), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  const fit = new THREE.Matrix4().makeScale(...Array(3).fill(1 / Math.max(size.x, size.y, size.z))).multiply(new THREE.Matrix4().makeTranslation(-mid.x, -mid.y, -mid.z));
  scene.traverse((o) => {
    if (!o.isMesh) return; const geo = o.geometry.clone().applyMatrix4(o.matrixWorld).applyMatrix4(fit), n = geo.attributes.normal, was = o.material, flame = was.name === 'Light', paint = new Float32Array(n.count * 3), v = new THREE.Vector3(), c = new THREE.Color();
    for (let i = 0; i < n.count; i++) {
      v.fromBufferAttribute(n, i); const lit = Math.max(0, v.dot(FIRE)), sky = 0.5 + v.y * 0.5;
      if (flame) c.set('#ffb13d'); else c.copy(was.color).multiply(new THREE.Color(0.55 + sky * 0.45 + lit * 1.5, 0.45 + sky * 0.35 + lit * 0.8, 0.4 + sky * 0.25 + lit * 0.3));
      c.toArray(paint, i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(paint, 3)); geo.deleteAttribute('normal');
    group.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: was.map, vertexColors: true, toneMapped: false })));
  });
  return group;
}

export function createSeat() {
  const scene = new THREE.Scene(), props = [], look = SEATS.wizard; let loading = null, spread = 1;

  /* ---------- 빛: 사진은 빛을 내지 못하므로 벽난로 쪽(오른쪽)에 주황색 빛을 따로 둔다 ---------- */
  const hemi = new THREE.HemisphereLight(...look.hemi), front = new THREE.DirectionalLight(...look.key), fire = new THREE.PointLight(...look.fire, 6);
  front.position.set(-0.9, 1.6, 2.4); fire.position.set(0.95, 0.95, 0.2); scene.add(hemi, front, fire);

  /* ---------- 360도 사진. 눈보다 조금 앞을 가운데로 둘러서 벽난로까지 한눈에 들어온다 ---------- */
  const sky = new THREE.Mesh(new THREE.SphereGeometry(20, 64, 32), new THREE.MeshBasicMaterial({ side: THREE.BackSide, toneMapped: false, depthWrite: false, color: look.photo }));
  sky.scale.x = -1; sky.rotation.y = Math.PI * (0.5 + look.face * 2); sky.position.set(0, EYE.y, EYE.far - 9); sky.renderOrder = -1; sky.visible = false; scene.add(sky);

  /* ---------- 금가루 ---------- */
  const goldGeo = new THREE.BufferGeometry(); goldGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(GOLD * 3), 3));
  const dot = document.createElement('canvas'); dot.width = dot.height = 32; { const g = dot.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); }
  const gold = new THREE.Points(goldGeo, new THREE.PointsMaterial({ size: 0.045, color: look.gold, map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); gold.frustumCulled = false; scene.add(gold);

  /** 사진과 소품은 이 테마를 처음 고를 때 한 번만 푼다 */
  async function open() {
    const photo = await createImageBitmap(new Blob([fireplace], { type: 'image/jpeg' }), { imageOrientation: 'flipY' }), map = new THREE.Texture(photo);
    Object.assign(map, { colorSpace: THREE.SRGBColorSpace, flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, needsUpdate: true }); sky.material.map = map; sky.material.needsUpdate = true; sky.visible = true;
    const [c, b, w] = await Promise.all([candles, openBook, broom].map((bytes) => bake(bytes))), kinds = { candles: c, book: b, broom: w };
    for (const [kind, x, y, z, long, ...turn] of PLACES) { const o = kinds[kind].clone(); o.scale.setScalar(long); o.rotation.set(...turn); o.userData = { kind, x, y, z, turn }; props.push(o); scene.add(o); }
    float(0);
  }
  /** 위아래로 천천히 띄운다 */
  function float(t) {
    props.forEach((o, i) => { const { x, y, z, turn } = o.userData; o.position.set(x * spread, y + Math.sin(t * 0.7 + i * 1.9) * 0.035, z); o.rotation.z = turn[2] + Math.sin(t * 0.5 + i) * 0.05; });
    const p = goldGeo.attributes.position; for (let i = 0; i < GOLD; i++) p.setXYZ(i, (((i * 0.618) % 1) - 0.5) * 3.4 * spread + Math.sin(t * 0.3 + i) * 0.1, 0.5 + (((i * 0.383) % 1) + t * 0.012) % 1 * 1.6, -0.45 - ((i * 0.271) % 1) * 1.3); p.needsUpdate = true;
    fire.intensity = look.fire[1] * (1 + Math.sin(t * 5.3) * 0.05 + Math.sin(t * 8.9) * 0.04);
  }
  return { scene, props, gold, sky, lights: { hemi, front, fire }, float, load() { return (loading ??= open()); }, /** 좁은 화면에서는 소품을 가운데로 모은다 */ fit(aspect) { spread = Math.min(1, aspect / 1.6); } };
}
