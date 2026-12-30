/* 조명과 카메라 자리. 정지 그림과 웹 화면이 함께 쓴다 */
import { room } from './room.js';
export const VIEWS = { face: { target: [0.08, 2.66, 0], width: 2.95, height: 3.15, dir: [0.18, 0.05, 1], fov: 26 }, full: { target: [0.05, 2.02, 0], width: 3.0, height: 4.5, dir: [0.15, 0.06, 1], fov: 26 } };
export const SMILE = { sl: 0.55, sr: 0.55, cornerL: 3.5, cornerR: 3.5, width: 2.5, cL: [1, 1.5, 0], cR: [-1, 1.5, 0] };
export function light({ scene, THREE, set }) {
  // 배경 종이를 옆으로 넓게 편다. 그대로 두면 옆으로 긴 창에서 종이 끝이 보여 그 바깥이 검게 나온다
  if (set?.backdrop) { set.backdrop.scale.x = 4; scene.background = new THREE.Color(0xc4e9f2); }
  for (const [x, y, z, i, c] of [[1.5, 0.6, 6, 0.42, 0xffe6d6], [-2, -2.5, 5, 0.85, 0xffdccb]]) { const f = new THREE.DirectionalLight(c, i); f.userData.fill = 1; f.position.set(x, y + 2, z); f.target.position.set(0, 2.3, 0); scene.add(f, f.target); }
  scene.environment = room(THREE); const targets = [];
  scene.traverse((l) => { if (l.userData.fill) return; if (l.isDirectionalLight) { l.target.position.set(0, 2, 0); targets.push(l.target); const c = l.shadow.camera;
    if (l.castShadow) { l.position.set(-3.4, 6.6, 6.2); l.intensity = 2.2; l.color.set(0xfff0dd); } else { l.position.set(3.8, 5.2, -4); l.intensity = 2.4; l.color.set(0xeaf3ff); l.castShadow = true; }
    l.shadow.mapSize.set(2048, 2048); l.shadow.radius = 8; l.shadow.normalBias = 0.012; l.shadow.bias = -0.0004; c.left = c.bottom = -2.8; c.right = c.top = 2.8; c.near = 0.1; c.far = 30; c.updateProjectionMatrix(); }
  else if (l.isHemisphereLight) { l.intensity = 0.8; l.color.set(0xf6f8ff); l.groundColor.set(0xffcfa6); } });
  for (const t of targets) if (!t.parent) scene.add(t);
}
