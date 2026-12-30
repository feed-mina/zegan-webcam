/*
 * 블렌더에서 빚은 얼굴(chick-face.glb)을 읽어 후드 안에 끼운다. 만드는 법은 blender/make_face.py 에 있다.
 * 표정은 새로 계산하지 않는다. 파일에 든 표정 모양(웃음, 감은 눈, 벌린 부리…)을 0~1 로 섞기만 한다.
 */
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import FILE from './chick-face.glb';

const cl = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

export const loadFace = () => new GLTFLoader().parseAsync(FILE.buffer.slice(FILE.byteOffset, FILE.byteOffset + FILE.byteLength), '').then((g) => g.scene);

/** 연기 값(face.js, gnm-face.js 가 만든 것) → 표정 모양마다 섞을 만큼 */
export function weigh(A) {
  const gap = cl(A.gap / 15, 0, 1), pucker = cl(A.pucker, 0, 1), w = {
    smileL: cl(A.sl + Math.max(0, A.cornerL) * 0.04, 0, 1.15), smileR: cl(A.sr + Math.max(0, A.cornerR) * 0.04, 0, 1.15), wide: cl(A.width / 8, 0, 1) * (1 - pucker),
    open: gap, jaw: gap, pucker, puff: cl(pucker * 0.45 * (1 - gap), 0, 1), browL: cl(A.bL.y / 6, -0.6, 1), browR: cl(A.bR.y / 6, -0.6, 1),
  };
  for (const s of ['L', 'R']) {
    const e = A[s], shut = 1 - ss(0.08, 0.72, e.open), grin = ss(0.35, 0.8, s === 'L' ? w.smileL : w.smileR);
    // 웃으면서 감으면 위로 휜 눈, 그냥 감으면 아래로 휜 눈
    w['happy' + s] = shut * grin; w['blink' + s] = Math.max(shut * (1 - grin), (1 - shut) * 0.30 * e.squint); w['wide' + s] = cl((e.open - 1.02) / 0.3, 0, 1);
    w['browUp' + s] = cl(A['b' + s].y / 7, -0.5, 1.1); w['browTilt' + s] = cl(A['b' + s].tilt / 6, -0.8, 1);
  }
  return w;
}

export function blendFace({ THREE, model, skin, beak, HS }) {
  const P = (o) => new THREE.MeshPhysicalMaterial({ vertexColors: true, ...o }), group = model.clone(), moving = [], looking = [];
  const M = { skin, beak: P({ roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.3, ...beak }), eye: P({ roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 0.05 }), glint: new THREE.MeshBasicMaterial({ color: 0xffffff }), ink: P({ roughness: 0.55 }), mouth: P({ roughness: 0.4, side: THREE.DoubleSide }) };
  group.traverse((o) => {
    if (!o.isMesh) return;
    o.material = M[o.material.name] || M.ink; o.castShadow = false; o.receiveShadow = o.material === skin || o.material === M.beak; o.frustumCulled = false;
    // 살결 무늬는 처음 자리(aRest)를 보고 그린다. 천과 같은 크기가 되게 몸 크기로 줄인다
    if (o.material === skin && !o.geometry.attributes.aRest) { const r = o.geometry.attributes.position.clone(); for (let i = 0; i < r.array.length; i++) r.array[i] *= HS; o.geometry.setAttribute('aRest', r); }
    if (o.morphTargetInfluences) moving.push(o);
    if (/^(eye|glint)/.test(o.name)) looking.push([o, o.position.clone()]);
  });
  return { group, update(A) { const w = weigh(A); for (const o of moving) for (const k in o.morphTargetDictionary) o.morphTargetInfluences[o.morphTargetDictionary[k]] = w[k] ?? 0; for (const [o, at] of looking) o.position.set(at.x + cl(A.gx, -1, 1) * 0.010, at.y + cl(A.gy, -1, 1) * 0.007, at.z); } };
}
