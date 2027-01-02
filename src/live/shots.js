/*
 * 방송 카메라: 구도마다 카메라가 서는 자리와, 천천히 움직이는 정도. 방 화면의 "얼굴" 보기도 여기서 자리를 얻는다. 카메라가 조금씩 움직여야 뒤의 방과 캐릭터가 따로 움직여서 진짜 3D 공간으로 보인다.
 * 좌표는 미터다. at 은 보는 곳, from 은 카메라 자리.
 */
import { Vector3 } from 'three'; import { SPOT } from '../room/room.js'; import { sight } from '../room/seat.js';

/** 방송 그림은 늘 가로로 넓다 (16:9) */
const WIDE = 16 / 9;
export const SHOTS = { bust: '상반신', face: '얼굴', room: '방까지' };
/** 캐릭터가 선 자리에서 [보는 높이, 카메라가 물러난 거리 x, y, z] */
const NEAR = { bust: [1.18, 0.6, 0.1, 1.55], face: [1.37, 0.27, 0.03, 0.87] };
/** 둘이 나란히 섰을 때 얼굴 구도에서 물러나는 배수. 상반신과 방까지는 그대로 둬도 둘 다 들어온다 */
const BOTH = 1.45;
/** 얼굴 구도에서 옆으로 꼭 들어와야 하는 너비(미터): 한 사람의 머리와 머리카락, 나란히 선 두 머리. 세로로 긴 화면(핸드폰)에서는 이만큼 보일 때까지 더 물러난다 */
const SPAN = [0.46, 1.3], FACE = Math.hypot(0.27, 0.03, 0.87) * 2 * Math.tan(17 * Math.PI / 180);      // FACE: 얼굴 구도에서 위아래로 보이는 길이(미터, 카메라 각도 34도)
const back = (shot, two, aspect) => (shot !== 'face' ? 1 : Math.max(two ? BOTH : 1, SPAN[two ? 1 : 0] / (FACE * aspect)));
/** 천천히 움직이는 폭 (라디안). 방까지 볼 때는 벽 너머로 나가지 않게 덜 움직인다. 서재에서는 그려 둔 방과 어긋나지 않게 제자리에서 고개만 돌린다 */
const SWAY = { bust: 0.13, face: 0.1, room: 0.08 }; export const PAN = { bust: 0.05, face: 0.025, room: 0.05 };

/** kind: home 은 코드로 만든 방, seat 는 한자리에서 앞을 보는 테마, scan 은 찍은 내 방. tall 은 기본 캐릭터(1.56m)에 견준 키, two 는 둘이 나와 있는지, aspect 는 그림의 가로세로 비율 */
export function placeFor(kind, shot, { tall = 1, info = null, two = false, aspect = WIDE } = {}) {
  const wide = back(shot, two, aspect);
  // 서재는 눈 자리 둘(가까이, 멀리)에서 본 방을 미리 그려 두고 쓴다. 그래서 다른 자리로 옮기지 않고, 얼굴은 다가가는 대신 확대한다
  if (kind === 'seat') { const eye = sight(shot !== 'room', aspect), position = new Vector3(0, eye.y, eye.z), down = shot === 'face' ? (eye.y - 1.36 * tall) / eye.z : eye.down; return { position, target: position.clone().add(new Vector3(0, -Math.sin(down), -Math.cos(down)).multiplyScalar(0.1)), ...(shot === 'face' && { fov: Math.min(34, 20 * tall * wide) }) }; }
  const at = kind === 'scan' ? [info.spot.x, 0, info.spot.z] : SPOT;
  if (shot !== 'room') { const [y, ...off] = NEAR[shot], target = new Vector3(at[0], y * tall, at[2]); return { target, position: target.clone().add(new Vector3(...off).multiplyScalar(tall * wide)) }; }
  if (kind === 'home') return { target: new Vector3(0.1, 0.95, 0.2), position: new Vector3(1.55, 1.7, 4.3) };
  const { w, d, h } = info.size, target = new Vector3(at[0] * 0.5, h * 0.4, at[2] * 0.5); return { target, position: new Vector3(target.x + w * 0.3, Math.min(h * 0.75, 1.9), target.z + d * 0.5 + 2) };
}

const UP = new Vector3(0, 1, 0), was = new Vector3(), arm = new Vector3();
/** t 초에 카메라를 살짝 옮겨 draw 를 부르고, 사람이 정해 둔 자리로 되돌린다. 그래야 끌어서 돌린 각도가 흐트러지지 않는다 */
export function swaying(camera, target, t, kind, shot, draw) {
  was.copy(camera.position); const turn = Math.sin(t * 0.27) * SWAY[shot], rise = Math.sin(t * 0.19 + 1);
  if (kind === 'seat') { const look = camera.quaternion.clone(); camera.rotateY(Math.sin(t * 0.27) * PAN[shot]); camera.updateMatrixWorld(); draw(); camera.quaternion.copy(look); }
  else { arm.copy(camera.position).sub(target).applyAxisAngle(UP, turn); arm.y += rise * 0.03; camera.position.copy(target).add(arm); camera.lookAt(target); camera.updateMatrixWorld(); draw(); }
  camera.position.copy(was); if (kind !== 'seat') camera.lookAt(target); camera.updateMatrixWorld();
}
