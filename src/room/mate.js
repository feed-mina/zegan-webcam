/*
 * 함께 온 사람: 웹캠에 2번이 보이면 방에 캐릭터를 하나 더 세우고, 나가면 내린다.
 * 캐릭터 파일은 1번과 같은 것을 쓰고 머리와 윗옷 색만 바꾼다. 모양과 그림은 1번의 것을 함께 써서 그래픽 메모리를 거의 더 쓰지 않는다.
 */
import * as THREE from 'three'; import { loadPerson } from '../anime/stage.js'; import { pose } from '../anime/drive.js'; import { createPlaces } from '../people/places.js';

/** 2번의 윗옷 색(번호표와 같은 초록)과, 머리카락의 어두운 곳에서 밝은 곳까지의 색 */
export const SHIRT = [46, 150, 110], HAIR = [[26, 24, 32], [70, 62, 80], [158, 150, 176]];
const light = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;
/** 그림에서 파란 기가 도는 곳(윗옷)만 새 색으로 물들인다. 바지와 실밥, 주름의 밝고 어두움은 남긴다 */
export function dyeShirt(p, color = SHIRT) {
  let sum = 0, n = 0; const mine = (i) => p[i + 2] - p[i] > 12; for (let i = 0; i < p.length; i += 4) if (mine(i)) { sum += light(p[i], p[i + 1], p[i + 2]); n++; }
  for (let i = 0; i < p.length; i += 4) if (mine(i)) { const k = light(p[i], p[i + 1], p[i + 2]) * n / sum; for (let a = 0; a < 3; a++) p[i + a] = Math.min(255, color[a] * k); } return n;
}
/** 머리카락: 밝기 순서는 그대로 두고 색만 바꾼다 */
export function dyeHair(p, [low, mid, high] = HAIR) {
  let least = 255, most = 0; for (let i = 0; i < p.length; i += 4) { const l = light(p[i], p[i + 1], p[i + 2]); least = Math.min(least, l); most = Math.max(most, l); }
  for (let i = 0; i < p.length; i += 4) { const k = 2 * (light(p[i], p[i + 1], p[i + 2]) - least) / Math.max(1, most - least), [a, b, f] = k < 1 ? [low, mid, k] : [mid, high, k - 1]; for (let c = 0; c < 3; c++) p[i + c] = a[c] + (b[c] - a[c]) * f; }
}
const PICTURES = ['map', 'normalMap', 'emissiveMap', 'shadeMultiplyTexture', 'shadingShiftTexture', 'matcapTexture', 'rimMultiplyTexture', 'outlineWidthMultiplyTexture', 'uvAnimationMaskTexture'], each = (o) => [o.material].flat();
const bodies = (vrm) => { const all = []; vrm.scene.traverse((o) => { if (o.isMesh) all.push(o); }); return all; };
/** 같은 파일에서 나온 두 캐릭터가 모양과 그림을 함께 쓰게 한다. 새로 읽은 쪽(to)의 것은 그래픽 카드에 올리기 전에 버린다 */
export function share(from, to) {
  const a = bodies(from), b = bodies(to); if (a.length !== b.length) return false;
  b.forEach((o, i) => { const own = a[i]; if (own.geometry.attributes.position.count === o.geometry.attributes.position.count) { o.geometry.dispose(); o.geometry = own.geometry; } each(o).forEach((m, k) => { const n = each(own)[k]; for (const key of PICTURES) if (m[key] && n?.[key]) { m[key].dispose(); m[key] = n[key]; } }); }); return true;
}
/** 재질 이름이 name 인 곳의 그림을 물들인 새 그림으로 바꾼다 */
function paint(vrm, name, dye) {
  for (const o of bodies(vrm)) for (const m of each(o)) {
    if (m.name !== name || !m.map?.image) continue; const old = m.map, { width, height } = old.image, c = Object.assign(document.createElement('canvas'), { width, height }), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(old.image, 0, 0); const d = g.getImageData(0, 0, width, height); dye(d.data); g.putImageData(d, 0, 0);
    const t = new THREE.CanvasTexture(c); for (const k of ['wrapS', 'wrapT', 'magFilter', 'minFilter', 'colorSpace', 'flipY', 'anisotropy', 'channel']) t[k] = old[k]; if (m.shadeMultiplyTexture) m.shadeMultiplyTexture = t; m.map = t;
  }
}

/** lead: 1번이 선 묶음, group: 2번이 설 묶음 (둘 다 stand 안에 있다). quick: 움직임을 줄이는 설정이면 바로 옮긴다 */
export function createMate({ lead, group, quick = false, load = loadPerson }) {
  let bytes = null, first = null, mine = null, coming = null, error = ''; const places = createPlaces(); group.visible = false;
  /** 둘째가 처음 보였을 때 한 번만 읽는다 */
  async function fetchIn() { const next = await load(bytes); share(first.vrm, next.vrm); paint(next.vrm, 'clothes', (p) => dyeShirt(p)); paint(next.vrm, 'hair', (p) => dyeHair(p)); group.add(next.vrm.scene); mine = next; bytes = null; }
  /** 보는 사람 쪽으로 조금 돌아선다 */
  const face = (o, { x, z }, far) => { o.position.set(x, 0, z); o.rotation.y = -Math.atan2(x, Math.max(1, far - z)); };
  return {
    get person() { return mine; }, get shown() { return group.visible; }, get state() { return !first ? '캐릭터 파일이 없음' : error ? '못 띄움: ' + error : mine ? (group.visible ? '나와 있음' : '쉬는 중') : coming ? '부르는 중' : '아직'; },
    /** 1번의 캐릭터 파일과, 읽어 둔 1번 */
    lend(file, person) { bytes = file; first = person; },
    /** 둘째가 보이면 부른다. 읽는 도구를 켜는 동안 함께 준비한다 */
    call() { if (first && !mine) coming ||= fetchIn().catch((e) => { error = String(e?.message || e); console.warn(e); }); },
    see(people, width) { places.see(people, width); },
    /** 둘의 자리를 옮기고 2번을 움직인다. act(지난 시간): 2번의 연기 값, far: 카메라까지의 거리 */
    step(dt, act, camera, far) {
      if (!mine) return; const { come, one, two } = places.step(dt, quick), on = come > 0.01; face(lead, one, far); if (on && !group.visible) mine.vrm.springBoneManager?.reset(); group.visible = on; if (!on) return;
      face(group, two, far); group.scale.setScalar(come); const { value, gaze } = act(dt); pose(mine.vrm, value, { gaze, camera, extras: mine.extras }); mine.vrm.update(dt);
    },
  };
}
