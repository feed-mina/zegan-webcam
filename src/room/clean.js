/*
 * 깔끔한 방: 찍은 방(scan.js)의 치수로 벽과 바닥을 새로 짓고, 가구 목록대로 모형(things.js)을 놓는다.
 * 벽과 바닥의 색은 찍힌 점의 평균 색이라 내 방과 비슷하다. 가구 목록은 서버(scan/things)에 두고, 서버가 받지 않으면 이 브라우저에만 둔다.
 */
import * as THREE from 'three';
import { outside } from './scan.js'; import { KINDS, build, facing, footprint, hexOfPoint, measure, pack, scrap, shade, tidyList, tidyThing } from './things.js';

const WALLS = { left: ['x', -1], right: ['x', 1], back: ['z', -1], front: ['z', 1] }, THICK = 0.1, TALLEST = 3.2;

/** 점 묶음 하나의 평균 색. 점이 모자라면 or */
export function meanColor(part, or, least = 200) {
  const c = part?.color; if (!c || c.length < least * 3) return or; let r = 0, g = 0, b = 0; const step = Math.max(3, Math.floor(c.length / 3 / 4000) * 3);
  let n = 0; for (let i = 0; i < c.length; i += step) { r += c[i]; g += c[i + 1]; b += c[i + 2]; n++; } return hexOfPoint(r / n, g / n, b / n);
}
/** 방 기록의 알림에서, 크기를 믿기 어려운 까닭을 찾는다 */
export const shaky = (info) => (info?.notes || []).some((n) => /바닥이 넓게 찍히지|위아래가 확실하지|방 높이가/.test(n));
/** 이 방의 가구 목록을 브라우저에 둘 때의 이름. 방이 바뀌면 달라진다 */
export const keyOf = (info) => `zegan-things:${info.points}:${info.size.w}:${info.size.d}:${info.size.h}`;

export function createClean(scan, { get = () => fetch('scan/things'), put = (body) => fetch('scan/things', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body }), keep = globalThis.localStorage } = {}) {
  const group = new THREE.Group(), shell = new THREE.Group(), items = new THREE.Group(); group.add(shell, items); scan.scene.add(group); group.visible = false;
  let things = [], built = null, on = false, planning = false, where = 'none', saving = null, again = false, unsaved = false, touched = false;
  const data = () => scan.parts.map((p) => ({ name: p.name, position: p.geometry.attributes.position.array, color: p.geometry.attributes.color?.array }));
  // 깔끔한 방으로 보면 지은 벽과 바닥이 나오고 찍은 점은 꺼진다. 꾸미는 동안에도 같다 (그 단추가 꾸미기 칸 안에 있어서, 누르면 바로 바뀌어야 한다). 가구 모형은 깔끔한 방일 때와 꾸미는 동안에 보인다
  const show = () => { group.visible = on || planning; shell.visible = on; scan.shown = !on; };

  /** 찍은 방의 크기와 색으로 벽과 바닥을 짓는다 */
  function raise() {
    for (const o of [...shell.children]) { o.geometry.dispose(); o.material.dispose(); shell.remove(o); }
    const { w, d } = scan.info.size, h = Math.min(scan.info.size.h, TALLEST), parts = Object.fromEntries(data().map((p) => [p.name, p]));
    const floor = meanColor(parts.floor, '#c9b79c'), wall = shade(meanColor(parts.left || parts.back || parts.right || parts.front, '#e6e0d4'), 0.18);
    const add = (geo, color, name, x, y, z) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.9 })); m.position.set(x, y, z); m.name = name; shell.add(m); return m; };
    add(new THREE.BoxGeometry(w + THICK * 2, 0.1, d + THICK * 2), floor, 'floor', 0, -0.05, 0);
    for (const [name, [axis, s]] of Object.entries(WALLS)) {
      const along = axis === 'x' ? d : w, at = s * ((axis === 'x' ? w : d) / 2 + THICK / 2), size = axis === 'x' ? [THICK, h, along + THICK * 2] : [along + THICK * 2, h, THICK];
      add(new THREE.BoxGeometry(...size), wall, name, axis === 'x' ? at : 0, h / 2, axis === 'x' ? 0 : at);
      const skirt = axis === 'x' ? [0.02, 0.09, along] : [along, 0.09, 0.02], in_ = s * ((axis === 'x' ? w : d) / 2 - 0.01);
      add(new THREE.BoxGeometry(...skirt), shade(wall, -0.25), name, axis === 'x' ? in_ : 0, 0.045, axis === 'x' ? 0 : in_);
    }
  }
  function furnish() { for (const o of [...items.children]) scrap(o); for (const t of things) items.add(build(t)); }
  /** 가구 목록을 서버에 넣는다. 서버가 받지 않으면 이 브라우저에 둔다. 넣는 사이에 방이 바뀌어도 넣기 시작할 때의 방 이름으로 둔다 */
  async function save() {
    const list = things, key = keyOf(scan.info), body = JSON.stringify(pack(list)); let ok = false; try { ok = (await put(body)).ok; } catch { ok = false; }
    where = ok ? 'server' : 'browser'; try { if (ok) keep?.removeItem(key); else keep?.setItem(key, body); } catch { where = ok ? 'server' : 'none'; }
    if (ok && list === things) unsaved = false; return where;
  }
  /** 저장은 한 번에 하나씩 차례로 한다. 넣는 사이에 목록이 또 바뀌면 끝난 뒤에 새 목록으로 한 번 더 넣는다. 그래야 늦게 끝난 옛 저장이 새 목록을 덮어쓰지 않는다 */
  function push() {
    if (saving) { again = true; return saving; }
    return (saving = (async () => { let to = 'none'; try { do { again = false; to = await save(); } while (again); } catch { where = to = 'none'; } finally { saving = null; } return to; })());
  }
  async function read() {
    try { const r = await get(); if (r.ok) { where = 'server'; return tidyList(await r.json()); } } catch { /* 서버가 받지 않으면 브라우저에 둔 것을 본다 */ }
    try { const t = keep?.getItem(keyOf(scan.info)); where = 'browser'; return t ? tidyList(JSON.parse(t)) : []; } catch { where = 'none'; return []; }
  }
  const change = (next) => { things = next; unsaved = touched = true; furnish(); return push(); };

  return {
    group, get on() { return on; }, get planning() { return planning; }, get things() { return things; }, get where() { return where; }, get shaky() { return shaky(scan.info); },
    /** 이 방에서 가구를 하나라도 놓거나 고쳤는지 */
    get touched() { return touched; },
    /** 지금 하고 있는 저장. 끝나면 가구를 둔 곳을 알려 준다. 하고 있지 않으면 null */
    get saving() { return saving; },
    /** 방의 점을 다 읽은 뒤에 부른다. 방이 바뀌었으면 벽과 가구를 새로 짓는다 */
    async sync() { if (!scan.info || !scan.parts.length) return false; if (built !== scan.info) { built = scan.info; raise(); things = await read(); unsaved = touched = false; furnish(); } show(); return true; },
    /** 꾸미기를 마치거나 다른 공간으로 바꾸기 전에 부른다. 하던 저장이 끝나기를 기다리고, 서버에 넣지 못한 것이 있으면 한 번 더 넣어 본다. 가구가 있는 곳을 돌려준다: 'server', 'browser', 'none' */
    async settle() { await saving; if (unsaved) await push(); return where; },
    /** 깔끔한 방으로 볼지, 찍은 점으로 볼지 */
    set(yes) { on = !!yes; show(); },
    /** 가구를 놓는 동안에는 찍은 점과 가구를 함께 보여 준다 */
    plan(yes) { planning = !!yes; show(); },
    /** 위에서 본 네모 자리에 가구를 하나 놓는다. 높이와 색은 그 자리의 점에서 잰다. 점이 없거나 재지 말라고 하면(gauge: false) 그 가구의 보통 높이 */
    add(rect, kind, { gauge = true } = {}) {
      const k = KINDS[kind] ? kind : 'other', lifted = KINDS[k].y !== undefined, m = k === 'rug' || lifted || !gauge ? null : measure(data().filter((p) => p.name !== 'ceiling'), rect), id = 't' + Date.now().toString(36) + things.length;
      const q = facing(rect, scan.info.size, k), side = q % 2 === 1, across = rect.x1 - rect.x0, deep = rect.z1 - rect.z0;      // 옆을 보는 가구는 가로와 세로가 바뀐다
      const one = tidyThing({ id, kind: k, x: (rect.x0 + rect.x1) / 2, z: (rect.z0 + rect.z1) / 2, w: side ? deep : across, d: side ? across : deep, turn: q * Math.PI / 2, h: k === 'rug' ? KINDS.rug.h : m?.h ?? (lifted ? Math.min(KINDS[k].h, 2.2) : KINDS[k].h), color: m?.color ?? meanColor(data().find((p) => p.name === 'inside'), '#b9a58c') });
      change([...things, one]); return one;
    },
    /** 가구 하나를 고친다 (종류, 높이, 자리). 핸드폰이 짐작한 것도 사람이 고치면 사람이 놓은 것이 된다. 없는 이름표면 아무 일도 없다 */
    edit(id, patch) { const i = things.findIndex((t) => t.id === id); if (i < 0) return null; const one = tidyThing({ ...things[i], ...patch, id, by: 'hand' }); change(things.map((t, k) => (k === i ? one : t))); return one; },
    /** 종류를 바꾸면 그 가구에 맞는 쪽으로 다시 세운다 (침대는 긴 쪽으로) */
    kind(id, kind) { const t = things.find((x) => x.id === id); if (!t || !KINDS[kind]) return null; const f = footprint(t), q = facing(f, scan.info.size, kind), side = q % 2 === 1, was = KINDS[t.kind].y, is = KINDS[kind].y; return this.edit(id, { kind, turn: q * Math.PI / 2, w: side ? f.z1 - f.z0 : f.x1 - f.x0, d: side ? f.x1 - f.x0 : f.z1 - f.z0, ...(was !== is ? { y: is || 0, h: is === undefined ? t.h : Math.min(t.h, KINDS[kind].h) } : {}) }); },
    /** 핸드폰이 짐작한 가구가 맞다고 알려 준다 */
    confirm(id) { return this.edit(id, {}); },
    turn(id) { const t = things.find((x) => x.id === id); return t ? this.edit(id, { turn: t.turn + Math.PI / 2, w: t.d, d: t.w }) : null; },
    remove(id) { if (things.some((t) => t.id === id)) change(things.filter((t) => t.id !== id)); },
    /** 카메라를 가리는 벽을 숨긴다 */
    hideNear(camera) { if (!built) return; for (const m of shell.children) m.visible = !outside(m.name, camera.position, built.size); },
    footprint,
  };
}
