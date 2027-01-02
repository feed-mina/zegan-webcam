/*
 * 3D 나의 겉모습 세 가지: 사진(얼굴 사진과 옷 색 그대로), 점토(색을 걷어 내고 모양만), 그물(점토에 그물눈만).
 * 옛 "내 3D 얼굴" 화면에 있던 보기를 온몸으로 넓혔다. 점토와 그물에서는 살, 머리카락, 옷이 모두 같은 찰흙 색이 된다.
 * 옷과 머리카락은 제 재질을 잠깐 내려놓고 찰흙 재질 하나를 함께 쓴다. 사진으로 돌아오면 제 재질을 되찾는다.
 */
import * as THREE from 'three'; import { CLAY } from '../me3d/head.js';
const lin = (v) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4);
export const LOOKS = ['photo', 'clay', 'wire'];

export function createLook() {
  let look = 'photo'; const clay = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide }); clay.color.setRGB(...CLAY.map(lin));
  /** 옷과 머리카락에게 제 재질을 돌려준다 */
  const back = (worn) => { for (const m of worn) if (m.userData.own) { m.material = m.userData.own; m.userData.own = null; } };
  return {
    get value() { return look; }, set value(v) { look = LOOKS.includes(v) ? v : 'photo'; }, clay,
    /** 지금 겉모습을 입힌다. head: 머리 (겉모습과 그물눈을 받는다), figure: 온몸 (머리의 색을 몸으로 옮긴다), worn: 옷과 머리카락 */
    dress({ head, figure, worn }) {
      const plain = look !== 'photo'; head.look = plain ? 'clay' : 'photo'; head.wire = clay.wireframe = look === 'wire'; figure.paint();
      if (!plain) return back(worn); for (const m of worn) { m.userData.own ||= m.material; m.material = clay; }
    },
    /** 옷을 버리고 새로 짓기 전에 부른다. 함께 쓰는 찰흙 재질이 버려지지 않게 제 재질로 되돌린다 */
    undress: back,
  };
}
