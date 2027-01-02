/*
 * 한자리에서 앞을 보는 화면: 코드로 지은 마법사 서재(study.js) 안에 캐릭터를 세우고, 뒤에 초와 책, 금가루를 띄운다. 돌려 보는 방(room.js)과는 따로 도는 장면이다.
 * 벽난로 사진은 더 이상 배경이 아니다. 유리, 놋쇠, 마루에 비치는 둘레 빛으로만 쓴다.
 */
import * as THREE from 'three'; import { createWizardControls } from './wizard-controls.js'; import fireplace from './assets/fireplace.jpg';
import { buildStudy, HEARTH, STUDY, WINDOW } from './study.js'; import { SEATS } from './themes.js'; import { createStill } from './still.js';

/** 보는 사람의 눈 자리: 높이 y, 앞으로 물러난 거리 z, 내려다보는 각도 down. 캐릭터는 가운데(0, 0, 0)에 서서 +z 를 본다. 멀리서는 모자 끝(2.05m)과 발목이 아래 버튼 위로 들어온다 */
export const EYE = { far: { y: 1.3, z: 4, down: 0.06 }, near: { y: 1.45, z: 1.6, down: 0.1 }, tall: { y: 1.5, z: 2.5, down: 0.1 } };
/** 지금 화면에 맞는 눈 자리. 핸드폰처럼 좁고 긴 화면의 가까이 보기는 얼굴이 제목에 가리지 않게 조금 물러난다 */
export const sight = (near, aspect) => EYE[!near ? 'far' : aspect < 0.8 ? 'tall' : 'near'];
/** 고개를 돌릴 수 있는 만큼 (라디안) */
export const TURN = { left: 0.5, right: 0.5, up: 0.14, down: 0.16 };
/** 떠다니는 것: [종류, x, y, z, 가장 긴 쪽 길이(m), 기울기 x, y, z]. 모두 캐릭터보다 뒤라서 얼굴과 손을 가리지 않는다 */
export const PLACES = [
  ['candle', -1.02, 1.7, -0.9, 0.17, 0, 0, 0], ['candle', -0.62, 1.86, -1.35, 0.13, 0, 0, 0], ['candle', -1.5, 1.84, -1.6, 0.15, 0, 0, 0], ['candle', 0.58, 1.78, -1.2, 0.15, 0, 0, 0], ['candle', 0.95, 1.93, -1.7, 0.12, 0, 0, 0], ['candle', 1.35, 1.72, -1.1, 0.17, 0, 0, 0], ['candle', 0.2, 1.98, -1.8, 0.13, 0, 0, 0],
  ['book', -1.08, 1.2, -0.75, 0.3, 0.75, 0.45, 0.1], ['book', 0.98, 1.42, -0.95, 0.26, 0.8, -0.5, -0.12],
];
export const GOLD = 30;

export function createSeat() {
  const scene = new THREE.Scene(), props = [], look = SEATS.wizard, wizard = createWizardControls(); let loading = null, spread = 1, study = null, flames = null; scene.background = new THREE.Color('#07060a');

  /* ---------- 빛: 벽난로의 불, 창에서 들어오는 달빛, 책상의 촛불. 앞쪽의 약한 빛은 얼굴이 보이게 돕는다 ---------- */
  const hemi = new THREE.HemisphereLight(...look.hemi), front = new THREE.DirectionalLight(...look.key), fire = new THREE.PointLight(...look.fire, 9, 1.7), moon = new THREE.DirectionalLight(...look.moon), desk = new THREE.PointLight(...look.candle, 4, 1.8), rim = new THREE.PointLight(...look.rim, 3.2, 1.6);
  front.position.set(-0.9, 1.6, 2.4); fire.position.set(HEARTH.x - 0.05, 0.62, STUDY.back + HEARTH.deep + 0.55); moon.position.set(WINDOW.x - 1.1, 4.3, STUDY.back - 2.6); moon.target.position.set(WINDOW.x + 0.55, 0.5, STUDY.back + 1.6); desk.position.set(-1.75, 1.15, -1.45); rim.position.set(0.95, 1.1, -0.55);
  for (const l of [fire, moon]) { l.castShadow = true; l.shadow.mapSize.setScalar(l === moon ? 2048 : 1024); l.shadow.bias = -0.002; l.shadow.normalBias = 0.02; } Object.assign(moon.shadow.camera, { left: -4.6, right: 4.6, top: 4, bottom: -4, near: 0.2, far: 13 }); fire.shadow.camera.near = 0.08; fire.shadow.radius = 5; moon.shadow.radius = 3; scene.add(hemi, front, fire, moon, moon.target, desk, rim);
  // 넓은 방을 바깥에서 볼 때만 약한 무대 조명을 더한다. 기존 방송의 조명은 그대로다.
  const overviewFill = new THREE.HemisphereLight('#ead6b6', '#46352b', 1.05); overviewFill.visible = false; scene.add(overviewFill);

  /* ---------- 금가루 ---------- */
  const goldGeo = new THREE.BufferGeometry(); goldGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(GOLD * 3), 3));
  const dot = document.createElement('canvas'); dot.width = dot.height = 32; { const g = dot.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); }
  const gold = new THREE.Points(goldGeo, new THREE.PointsMaterial({ size: 0.045, color: look.gold, map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); gold.frustumCulled = false; scene.add(gold);
  const orb = new THREE.Group(); orb.position.set(1.1,1.22,-0.95); orb.visible = false;
  const crystal = new THREE.Mesh(new THREE.IcosahedronGeometry(.14,1),new THREE.MeshStandardMaterial({color:'#b7a1ff',emissive:'#7248e6',emissiveIntensity:1.25,roughness:.22,metalness:.18}));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.22,.009,8,40),new THREE.MeshBasicMaterial({color:'#e3c4ff'})); ring.rotation.x=Math.PI/2; orb.add(crystal,ring); scene.add(orb);

  /** 서재는 이 테마를 처음 고를 때 한 번만 짓는다 */
  async function open() {
    study = await buildStudy(); scene.add(study.group, study.live, study.veil); const lit = PLACES.filter(([kind]) => kind === 'candle'); flames = study.lights(lit); scene.add(flames.all); let n = 0;
    for (const [kind, x, y, z, long, ...turn] of PLACES) { const o = study.models[kind](x * 7); o.scale.setScalar(long); o.rotation.set(...turn); o.userData = { kind, x, y, z, turn, long, wick: kind === 'candle' ? n++ : -1 }; props.push(o); scene.add(o); }
    applyProps(); float(0); const photo = await createImageBitmap(new Blob([fireplace], { type: 'image/jpeg' }), { imageOrientation: 'flipY' }), map = new THREE.Texture(photo); Object.assign(map, { colorSpace: THREE.SRGBColorSpace, flipY: false, mapping: THREE.EquirectangularReflectionMapping, generateMipmaps: false, minFilter: THREE.LinearFilter, needsUpdate: true }); scene.environment = map;
  }
  /* ---------- 움직이지 않는 방은 한 번만 그려 두고 다시 쓴다 (still.js) ---------- */
  const SWAY = 0.16, still = createStill({ scene, turn: TURN, eye: sight });
  /** 방만 남기고 모두 숨긴 채, 벽난로가 어두울 때(0)와 밝을 때(1)로 그린다 */
  function alone(which, render) { const on = scene.children.filter((o) => o.visible && !o.isLight && o !== study.group), was = fire.intensity, shown = study.group.visible; for (const o of on) o.visible = false; study.group.visible = true; fire.intensity = wizard.lighting().fire[1] * (which ? 1 + SWAY : 1 - SWAY); render(); fire.intensity = was; study.group.visible = shown; for (const o of on) o.visible = true; }
  /** 그리기 바로 앞에서 부른다. 카메라가 제자리에 있으면 그려 둔 방을 쓰고, 옮겨 가는 동안에는 방을 그대로 그린다 */
  function paint(renderer, camera, near, resting, overview = false) { if (!study) return; camera.updateMatrixWorld(); const changed = study.cutaway(camera, overview); if (overviewFill.visible !== overview || changed) renderer.shadowMap.needsUpdate = true; overviewFill.visible = overview;
    // 고개만 도는 화면의 캐시는 시점 이동과 맞지 않는다. 둘러보기는 매 프레임 진짜 3D 깊이로 그린다.
    if (overview) { still.show.visible = false; study.group.visible = true; study.veil.visible = false; return; } if (!scene.environment) return; const was = still.busy; study.group.visible = !still.step(renderer, camera, near, resting, alone); study.veil.visible = !study.group.visible; if (was && !still.busy) renderer.shadowMap.needsUpdate = true; /* 사람을 빼고 구운 그림자를 되돌린다 */ still.mixed = (fire.intensity / wizard.lighting().fire[1] - 1 + SWAY) / SWAY / 2; }
  /** 불을 흔들고, 초와 책을 위아래로 천천히 띄운다 */
  function float(t) {
    props.forEach((o, i) => { const { x, y, z, turn, long, wick } = o.userData; o.position.set(x * spread, y + Math.sin(t * 0.7 + i * 1.9) * 0.035, z); o.rotation.z = turn[2] + Math.sin(t * 0.5 + i) * (wick < 0 ? 0.05 : 0.02); if (wick >= 0) flames.set(wick, o.position.x - Math.sin(o.rotation.z) * long * 0.45, o.position.y + long * 0.45, z); });
    const p = goldGeo.attributes.position; for (let i = 0; i < GOLD; i++) p.setXYZ(i, (((i * 0.618) % 1) - 0.5) * 3.4 * spread + Math.sin(t * 0.3 + i) * 0.1, 0.5 + (((i * 0.383) % 1) + t * 0.012) % 1 * 1.6, -0.45 - ((i * 0.271) % 1) * 1.3); p.needsUpdate = true;
    const active=wizard.lighting(); crystal.rotation.y=t*.45; ring.rotation.z=t*.2; orb.position.y=1.22+Math.sin(t*.8)*.04;
    const flick = 1 + Math.sin(t * 5.3) * 0.07 + Math.sin(t * 8.9) * 0.05 + Math.sin(t * 13.7) * 0.03; fire.intensity = active.fire[1] * flick; rim.intensity = active.rim[1] * flick; desk.intensity = active.candle[1] * (1 + Math.sin(t * 7.1) * 0.04); if (study) { study.step(t); flames.flick.value = t + 3; }
  }
  function applyProps() { const s=wizard.state(); for(const p of props)p.visible=p.userData.kind==='book'?s.books:s.candles; if(flames)flames.all.visible=s.candles; orb.visible=s.orb; }
  function applyLighting() { const a=wizard.lighting(); hemi.color.set(a.hemi[0]);hemi.groundColor.set(a.hemi[1]);hemi.intensity=a.hemi[2];for(const [l,v] of [[front,a.key],[fire,a.fire],[moon,a.moon],[desk,a.candle],[rim,a.rim]]){l.color.set(v[0]);l.intensity=v[1];}still.invalidate(); }
  return { scene, props, gold, wizardState:wizard.state, setLighting(id){if(wizard.setPreset(id))applyLighting();}, toggleMagic(id){if(wizard.toggle(id))applyProps();}, resetMagic(){wizard.reset();applyLighting();applyProps();}, lights: { hemi, front, fire, moon, desk, rim }, get study() { return study; }, still, paint, float, load() { return (loading ??= open()); }, /** 좁은 화면에서는 떠다니는 것을 가운데로 모은다 */ fit(aspect) { spread = Math.min(1, aspect / 1.6); } };
}
