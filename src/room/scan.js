/*
 * 내 방: 폰으로 찍어 scan/tidy.py 로 다듬은 점 묶음을 그린다. 파일은 내 컴퓨터의 scan/out/ 에만 있고, 없으면 이 테마도 나오지 않는다.
 * 사진에서 온 색이라 방에는 빛 계산을 하지 않는다. 빛은 캐릭터만 받는다. 좌표는 m 이고 바닥이 y=0, 방 가운데가 원점이다.
 */
import * as THREE from 'three'; import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import { SCANS } from './themes.js';

/** 벽마다 바깥을 보는 방향. 카메라가 그 벽보다 바깥에 있으면 그 벽을 숨긴다 */
const OUT = { left: ['x', -1, 'w'], right: ['x', 1, 'w'], back: ['z', -1, 'd'], front: ['z', 1, 'd'], ceiling: ['y', 1, 'h'] };

/** room.json 이 화면에서 쓸 수 있는 꼴인지 본다 */
export const good = (i) => ['w', 'd', 'h'].every((k) => i?.size?.[k] > 0) && Number.isFinite(i.spot?.x) && Number.isFinite(i.spot?.z) && i.voxel > 0 && Array.isArray(i.parts) && i.parts.length > 0;
/** 카메라가 이 벽의 바깥쪽에 있는지 */
export function outside(name, at, size) { const o = OUT[name]; return !!o && (o[0] === 'y' ? at.y > size.h - 0.05 : at[o[0]] * o[1] > size[o[2]] / 2 - 0.05); }

/** 점 하나가 화면에서 점 간격의 1.5배로 보이게 하는 크기. three.js 는 화각을 90도로 치고 그리므로 그만큼 되돌린다 */
export const dot = (voxel, fov) => voxel * 1.5 / Math.tan(fov * Math.PI / 360);

export function createScan(get = (name) => fetch('scan/' + name)) {
  const scene = new THREE.Scene(), t = SCANS.myroom, hemi = new THREE.HemisphereLight(...t.hemi), key = new THREE.DirectionalLight(...t.key); key.position.set(1.5, 3, 2.5); scene.add(hemi, key);
  const walls = []; let info = null, loading = null, turn = 0, shown = true;
  return {
    scene, get info() { return info; },
    /** 읽어 둔 점 묶음들 (벽마다 하나). 깔끔한 방(clean.js)이 색과 높이를 잴 때 쓴다 */
    get parts() { return walls; },
    /** 찍은 점을 보일지. 깔끔한 방으로 볼 때는 끈다 */
    get shown() { return shown; }, set shown(v) { shown = !!v; },
    /** 다듬어 둔 방이 있는지 찾는다 */
    async find() { const r = await get('room.json').catch(() => null); if (!r?.ok) return false; const i = await r.json().catch(() => null); if (good(i)) info = i; return !!info; },
    /** 점을 읽어 벽마다 한 묶음씩 만든다. 한 번만 읽는다 */
    load(fov = 34) {
      return loading ||= (async () => {
        const mine = turn, r = await get('room.ply'); if (!r.ok) throw new Error('방 점 파일 없음'); const geo = new PLYLoader().parse(await r.arrayBuffer()); if (mine !== turn) return; const count = geo.attributes.position.count;
        if (count !== info.parts.reduce((n, p) => n + p.count, 0)) throw new Error('방 점 파일과 설명이 서로 달라요. tidy.py 를 다시 돌려 주세요');
        const paint = new THREE.PointsMaterial({ size: dot(info.voxel, fov), vertexColors: !!geo.attributes.color, toneMapped: false });
        for (const { name, start, count: n } of info.parts) {
          const g = new THREE.BufferGeometry(); for (const k of ['position', 'color']) if (geo.attributes[k]) g.setAttribute(k, new THREE.BufferAttribute(geo.attributes[k].array.slice(start * 3, (start + n) * 3), 3));
          const points = new THREE.Points(g, paint); points.name = name; scene.add(points); walls.push(points);
        }
      })().catch((error) => { loading = null; throw error; });
    },
    /** 다른 방으로 바꾼 뒤 새로 읽을 준비를 한다 */
    async renew() { turn++; loading = null; info = null; for (const w of walls.splice(0)) { scene.remove(w); w.geometry.dispose(); w.material.dispose(); } return this.find(); },
    /** 공간마다 가장 최근에 쓰거나 찍은 방. 공간을 나눠 찍는 내 서버에서만 나온다 */
    async spaces() { const r = await get('rooms').catch(() => null), l = r?.ok ? await r.json().catch(() => null) : null; if (!Array.isArray(l?.places) || !Array.isArray(l.rooms)) return []; return l.places.map((p) => ({ name: p.name, ...l.rooms.find((x) => x.place === p.id) })).filter((p) => p.id); },
    /** 카메라를 가리는 벽과 천장을 숨긴다 */
    hideNear(camera) { for (const w of walls) w.visible = shown && !outside(w.name, camera.position, info.size); },
  };
}
