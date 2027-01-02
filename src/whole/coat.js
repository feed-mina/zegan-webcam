/* 3D 나의 겉모습: 사진을 입힌 것(photo), 점토 한 색(clay), 면 대신 선으로 그린 그물(wire). 몸과 옷과 머리카락이 함께 바뀐다. */
import * as THREE from 'three'; import { CLAY } from '../me3d/head.js';

export const COATS = ['photo', 'clay', 'wire'];
/** 옷이나 머리카락 한 벌의 제 재질. 점토를 입은 동안에는 userData.own 에 가 있다 */
export const ownOf = (mesh) => mesh.userData.own || mesh.material;

export function createCoat() {
  // 점토와 그물일 때 옷과 머리카락은 이 재질 하나를 함께 쓴다
  const putty = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...CLAY.map((v) => v / 255), THREE.SRGBColorSpace), roughness: 0.85, metalness: 0, side: THREE.DoubleSide }); let kind = 'photo';
  return {
    putty, get kind() { return kind; }, set kind(k) { if (COATS.includes(k)) kind = k; },
    /** 스스로 내는 빛의 세기. 사진에는 이미 빛이 담겨 있어서 조금 밝게 하지만(most), 점토는 방의 빛만 받아야 둥근 모양이 보인다 */
    glow: (most) => (kind === 'photo' ? most : 0),
    /** 고른 겉모습을 입힌다. worn: 입고 있는 옷과 머리카락 */
    wear({ head, figure, worn }) { const bare = kind !== 'photo'; head.look = bare ? 'clay' : 'photo'; head.wire = putty.wireframe = kind === 'wire'; figure.paint(); for (const m of worn) { m.userData.own = ownOf(m); m.material = bare ? putty : m.userData.own; } },
  };
}
