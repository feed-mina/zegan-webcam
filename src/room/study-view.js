/* 마법사 서재의 미니어처 보기. 방송의 정면 카메라와 별개로 원근이 있는 3D 방을 돌아본다. */
import { Vector3 } from 'three';

export const OVERVIEW_FOV = 46;
export const OVERVIEW_LIMITS = { enableZoom: true, rotateSpeed: 0.8, minDistance: 7.5, maxDistance: 42, minPolarAngle: 0.35, maxPolarAngle: 1.24, minAzimuthAngle: -1.17, maxAzimuthAngle: 1.17 };

/** 방 모서리를 카메라에 투영했을 때 가로와 세로에 모두 들어오는 거리. 좁은 화면에서도 바닥이 잘리지 않는다. */
export function overviewPlace(aspect, room) {
  const target = new Vector3(0, room.high * 0.36, (room.back + room.front) / 2);
  const direction = new Vector3(0.59, 0.66, 1).normalize(), right = new Vector3().crossVectors(new Vector3(0, 1, 0), direction).normalize(), up = new Vector3().crossVectors(direction, right).normalize();
  const vertical = Math.tan(OVERVIEW_FOV * Math.PI / 360), horizontal = vertical * Math.max(0.35, aspect);
  let distance = OVERVIEW_LIMITS.minDistance;
  for (const x of [room.left - 0.34, room.right + 0.34]) for (const y of [-0.26, room.high]) for (const z of [room.back - 0.34, room.front + 0.16]) {
    const p = new Vector3(x, y, z).sub(target);
    distance = Math.max(distance, p.dot(direction) + 1.12 * Math.max(Math.abs(p.dot(right)) / horizontal, Math.abs(p.dot(up)) / vertical));
  }
  return { target, position: target.clone().addScaledVector(direction, Math.min(distance, OVERVIEW_LIMITS.maxDistance)), fov: OVERVIEW_FOV };
}

/** 가까운 벽과 지붕만 열어 방 속을 본다. 스튜디오로 돌아오면 모두 원래대로 닫힌다. */
export function overviewWalls(overview, x, room) {
  return { left: !overview || x >= room.left, right: !overview || x <= room.right, front: !overview, roof: !overview };
}
