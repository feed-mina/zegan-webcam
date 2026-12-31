/*
 * 구글 예제의 연결표(FaceCorrespondence.js)는 다문 입에서 만들어져서, 안쪽 입술 점 열몇 개가 반대쪽 입술에 붙어 있다.
 * 그대로 쓰면 입을 벌릴 때 3D 얼굴의 입이 다물린다. 윗입술 점은 윗입술에서, 아랫입술 점은 아랫입술에서 가장 가까운 자리로 다시 잇는다.
 */
import { FACE_CORRESPONDENCE as F } from '../soft/gnm/FaceCorrespondence.js';
export const UPPER = [191, 80, 81, 82, 13, 312, 311, 310, 415, 185, 40, 39, 37, 0, 267, 269, 270, 409], LOWER = [95, 88, 178, 87, 14, 317, 402, 318, 324, 146, 91, 181, 84, 17, 314, 405, 321, 375];

export function fixLips(model) {
  const name = model.meta.regionNames, pools = Object.fromEntries(['upper_lip', 'lower_lip'].map((lip) => [lip, []])); let moved = 0;
  for (let v = 0; v < model.numVertices; v++) if (model.componentId[v] === 0 && pools[name[model.regionId[v]]]) pools[name[model.regionId[v]]].push(v);
  const far = (a, b) => { let s = 0; for (let k = 0; k < 3; k++) s += (model.template[a * 3 + k] - model.template[b * 3 + k]) ** 2; return s; };
  for (const [ids, lip] of [[UPPER, 'upper_lip'], [LOWER, 'lower_lip']]) for (const l of ids) {
    const i = F.landmarks.indexOf(l); if (i < 0) continue; const v = F.vertices[i]; if (name[model.regionId[v]] === lip) continue;
    F.vertices[i] = pools[lip].reduce((best, w) => (far(w, v) < far(best, v) ? w : best)); moved++;
  }
  return moved;
}
