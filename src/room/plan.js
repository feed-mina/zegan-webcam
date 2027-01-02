/*
 * 꾸미기 화면의 가구 놓기: 위에서 본 내 방 그림에 네모를 그려 가구 자리를 알려 준다. 종류를 고르면 그 자리에 모형이 선다.
 * 그림은 찍은 점을 위에서 내려다본 것이다(천장과 2m 위는 뺀다). 마우스, 손가락, 자판으로 모두 쓸 수 있다.
 * "꾸미기 시작"으로 열고(open), "다 했어요"나 Esc 로 나간다(done). 나갈 때 가구를 저장하고 어디에 두었는지 알려 준다.
 */
import { KINDS, bright, footprint } from './things.js'; import { typing } from './ui.js';

const CELL = 0.03, HIGH = 2.0, STEP = 0.05, LEAST = 0.15, SPOT = 0.2;      // SPOT: 캐릭터가 서는 자리의 반지름 (그림의 빨간 동그라미)

/** 찍은 점을 위에서 본 그림으로 만든다. 칸마다 가장 높은 점의 색을 쓴다. { width, height, rgba, x0, z0, cell } */
export function topView(parts, size, cell = CELL) {
  const pad = 0.25, x0 = -size.w / 2 - pad, z0 = -size.d / 2 - pad, width = Math.ceil((size.w + pad * 2) / cell), height = Math.ceil((size.d + pad * 2) / cell);
  const rgba = new Uint8ClampedArray(width * height * 4), top = new Float32Array(width * height).fill(-1);
  for (const p of parts) {
    if (p.name === 'ceiling') continue;
    for (let i = 0; i < p.position.length; i += 3) {
      const y = p.position[i + 1]; if (y > HIGH) continue; const cx = Math.floor((p.position[i] - x0) / cell), cz = Math.floor((p.position[i + 2] - z0) / cell);
      if (cx < 0 || cz < 0 || cx >= width || cz >= height) continue; const k = cz * width + cx; if (y <= top[k]) continue; top[k] = y;
      const c = p.color; for (let j = 0; j < 3; j++) rgba[k * 4 + j] = c ? bright(c[i + j]) * 255 : 150; rgba[k * 4 + 3] = 255;
    }
  }
  return { width, height, rgba, x0, z0, cell };
}
/** 끌어서 그린 두 점으로 네모를 만든다. 방 밖으로 나간 곳은 자르고, 너무 작으면 null */
export function rectOf(a, b, size) {
  const hw = size.w / 2, hd = size.d / 2, c = (v, m) => Math.min(m, Math.max(-m, v));
  const r = { x0: c(Math.min(a.x, b.x), hw), x1: c(Math.max(a.x, b.x), hw), z0: c(Math.min(a.z, b.z), hd), z1: c(Math.max(a.z, b.z), hd) };
  return r.x1 - r.x0 < LEAST || r.z1 - r.z0 < LEAST ? null : r;
}
/** 위에서 본 자리. 액자나 창문처럼 얇은 것은 누를 수 있게 15cm 로 넓힌다 */
export function roomy(t, least = 0.15) { const f = footprint(t), px = Math.max(0, least - (f.x1 - f.x0)) / 2, pz = Math.max(0, least - (f.z1 - f.z0)) / 2; return { x0: f.x0 - px, x1: f.x1 + px, z0: f.z0 - pz, z1: f.z1 + pz }; }
/** 그 자리에 있는 가구. 겹쳐 있으면 작은 것을 먼저 고른다 */
export function hit(things, at) {
  const inside = things.filter((t) => { const f = roomy(t); return at.x >= f.x0 && at.x <= f.x1 && at.z >= f.z0 && at.z <= f.z1; });
  return inside.sort((a, b) => a.w * a.d - b.w * b.d)[0] || null;
}
/** 가구가 캐릭터가 서는 자리를 덮는지. 러그처럼 바닥에 깔린 것과 머리 위에 걸린 것은 덮어도 괜찮다 */
export function inWay(t, spot, r = SPOT) { const f = footprint(t), dx = Math.max(f.x0 - spot.x, 0, spot.x - f.x1), dz = Math.max(f.z0 - spot.z, 0, spot.z - f.z1); return Math.hypot(dx, dz) < r && t.y + t.h > 0.1 && t.y < 1.7; }
/** "가운데에 하나 놓기"로 놓을 자리(가구의 가운데). 방 한가운데에 두면 캐릭터 자리를 덮을 때는 캐릭터 옆으로 비킨다: 방 안에 다 들어가는 자리 가운데 방 한가운데에서 가장 가까운 곳. 비킬 데가 없으면 한가운데에 둔다 (그때는 겹친다고 알림 글이 알려 준다) */
export function besideSpot(k, spot, size, gap = 0.3) {
  const as = (x, z) => ({ x, z, w: k.w, d: k.d, h: k.h, y: k.y || 0, turn: 0 }), inside = (p) => Math.abs(p.x) + k.w / 2 <= size.w / 2 && Math.abs(p.z) + k.d / 2 <= size.d / 2;
  if (!inWay(as(0, 0), spot)) return { x: 0, z: 0 };
  const ox = k.w / 2 + gap, oz = k.d / 2 + gap, tries = [[spot.x + ox, 0], [spot.x - ox, 0], [0, spot.z + oz], [0, spot.z - oz]].map(([x, z]) => as(x, z)).filter(inside).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  return tries.length ? { x: tries[0].x, z: tries[0].z } : { x: 0, z: 0 };
}
/** 화살표 키로 가구를 [dx, dz] 만큼 민 자리. 민 쪽으로는 벽에서 멈춘다 (방보다 큰 가구는 그 쪽의 가운데에 둔다). 밀지 않은 쪽은 그대로 둔다: 벽에 붙인 창문이나 액자를 벽을 따라 옮길 수 있어야 한다 */
export function nudge(t, [dx, dz], size) {
  const f = footprint(t), stay = (v, half, room) => { const most = Math.max(0, room / 2 - half); return Math.max(-most, Math.min(most, v)); };
  return { x: dx ? stay(t.x + dx, (f.x1 - f.x0) / 2, size.w) : t.x, z: dz ? stay(t.z + dz, (f.z1 - f.z0) / 2, size.d) : t.z };
}

/**
 * onOpen(열렸는지): 꾸미기 화면이 열리고 닫힐 때. onDone({ where, count, touched }): "다 했어요"로 나간 뒤. where 는 가구를 둔 곳('server', 'browser', 'none', 답이 늦으면 'late'), count 는 가구 수, touched 는 이번에 고친 것이 있는지.
 * listen(f): 자판을 누를 때마다 f 를 부르게 한다. wait: 저장을 기다려 주는 시간(ms). 서버가 그때까지 답하지 않아도 나간다 (저장은 뒤에서 이어진다)
 */
export function connectPlan({ $, clean, scan, onOpen = () => {}, onDone = () => {}, listen = (f) => globalThis.addEventListener?.('keydown', f), wait = 5000 }) {
  const panel = $('planPanel'), map = $('plan_map'), ink = map.getContext('2d'), kind = $('plan_kind'), tall = $('plan_h');
  kind.replaceChildren(...Object.entries(KINDS).map(([id, k]) => new Option(k.name, id)));
  let view = null, picture = null, chosen = null, drag = null, scale = 1, left = 0, up = 0;      // scale: 그림 1m 가 몇 점인지
  const one = () => clean.things.find((t) => t.id === chosen) || null;
  const px = (x, z) => [left + (x - view.x0) * scale, up + (z - view.z0) * scale];
  const at = (e) => { const r = map.getBoundingClientRect(); return { x: ((e.clientX - r.left) * map.width / r.width - left) / scale + view.x0, z: ((e.clientY - r.top) * map.height / r.height - up) / scale + view.z0 }; };

  /** 아래의 알림 글. 저장하는 동안에는 어디에 두었는지 적지 않고, 저장이 끝나면 다시 적는다 (끝나기 전의 값은 지난번 것이라 틀릴 수 있다) */
  const waited = new WeakSet();
  function say() {
    const t = one(), note = $('plan_note'), busy = clean.saving, kept = busy ? '' : { server: '서버에 저장했어요.', browser: '이 브라우저에만 저장했어요.', none: '저장하지 못했어요.' }[clean.where] || '';
    if (busy && !waited.has(busy)) { waited.add(busy); busy.then(() => { if (!panel.hidden) say(); }); }
    for (const id of ['plan_turn', 'plan_del']) $(id).disabled = !t; $('plan_ok').hidden = t?.by !== 'guess'; tall.disabled = !t; if (t) { kind.value = t.kind; tall.value = t.h.toFixed(2); }
    note.textContent = (clean.shaky ? '이 방은 바닥이나 높이를 제대로 찾지 못했어요. 다시 찍은 뒤에 놓는 편이 좋아요. ' : '') + (t?.by === 'guess' ? '핸드폰이 짐작한 가구예요. 맞으면 "맞아요"를, 아니면 종류를 바꾸거나 지워 주세요. ' : '') + (t && scan.info?.spot && inWay(t, scan.info.spot) ? '캐릭터가 서는 자리(빨간 동그라미)와 겹쳐요. 화살표 키로 옮기거나, 지우고 다시 그려 주세요. ' : '') + (t ? `${KINDS[t.kind].name}: 가로 ${t.w.toFixed(2)}m, 세로 ${t.d.toFixed(2)}m, 높이 ${t.h.toFixed(2)}m. ` : clean.things.length ? `가구 ${clean.things.length}개. ` : '가구가 있는 자리를 끌어서 네모로 그린 다음, 종류를 골라 주세요. ') + (clean.things.length ? kept : '');
  }
  function draw() {
    if (!view) return; const w = map.width, h = map.height; ink.clearRect(0, 0, w, h); ink.fillStyle = '#eef1f4'; ink.fillRect(0, 0, w, h);
    ink.imageSmoothingEnabled = false; ink.drawImage(picture, left, up, view.w * scale, view.h * scale);
    const { size, spot } = scan.info, [rx, rz] = px(-size.w / 2, -size.d / 2); ink.lineWidth = 2; ink.strokeStyle = '#1f2933'; ink.strokeRect(rx, rz, size.w * scale, size.d * scale);
    const [sx, sz] = px(spot.x, spot.z); ink.strokeStyle = '#d33'; ink.beginPath(); ink.arc(sx, sz, SPOT * scale, 0, Math.PI * 2); ink.stroke();
    ink.font = `${Math.max(11, Math.round(w / 34))}px sans-serif`; ink.textAlign = 'center'; ink.textBaseline = 'middle';
    for (const t of clean.things) {
      const f = roomy(t), [x, z] = px(f.x0, f.z0), fw = (f.x1 - f.x0) * scale, fd = (f.z1 - f.z0) * scale, mine = t.id === chosen; ink.setLineDash(t.by === 'guess' ? [5, 4] : []);      // 핸드폰이 짐작한 것은 점선
      ink.fillStyle = mine ? 'rgba(43,95,143,.45)' : 'rgba(255,255,255,.55)'; ink.fillRect(x, z, fw, fd); ink.lineWidth = mine ? 3 : 1.5; ink.strokeStyle = mine ? '#123a5c' : '#1f2933'; ink.strokeRect(x, z, fw, fd);
      const q = Math.round(t.turn / (Math.PI / 2)) % 4, dir = [[0, 1], [1, 0], [0, -1], [-1, 0]][q], cx = x + fw / 2, cz = z + fd / 2, ex = cx + dir[0] * fw / 2, ez = cz + dir[1] * fd / 2, n = Math.max(5, Math.min(fw, fd) * 0.18);
      ink.fillStyle = '#c8553d'; ink.beginPath(); ink.moveTo(ex, ez); ink.lineTo(ex - dir[0] * n - dir[1] * n, ez - dir[1] * n - dir[0] * n); ink.lineTo(ex - dir[0] * n + dir[1] * n, ez - dir[1] * n + dir[0] * n); ink.fill();      // 세모가 가구의 앞쪽
      ink.setLineDash([]); ink.fillStyle = '#10202e'; ink.fillText(KINDS[t.kind].name + (t.by === 'guess' ? '?' : ''), cx, cz);
    }
    if (drag?.to) { const r = rectOf(drag.from, drag.to, size); if (r) { const [x, z] = px(r.x0, r.z0); ink.setLineDash([6, 4]); ink.strokeStyle = '#c8553d'; ink.lineWidth = 2; ink.strokeRect(x, z, (r.x1 - r.x0) * scale, (r.z1 - r.z0) * scale); ink.setLineDash([]); } }
  }
  function fit() {
    const box = map.getBoundingClientRect(), ratio = Math.min(2, globalThis.devicePixelRatio || 1); map.width = Math.max(200, Math.round(box.width * ratio)); map.height = Math.round(map.width * Math.min(1.25, view.h / view.w));
    scale = Math.min(map.width / view.w, map.height / view.h); left = (map.width - view.w * scale) / 2; up = (map.height - view.h * scale) / 2; draw();
  }
  /** 위에서 본 그림을 지금 방의 점으로 새로 만든다. 공간을 바꿔 새 방을 다 읽은 뒤에도 부른다 */
  function renew() {
    const parts = scan.parts.map((p) => ({ name: p.name, position: p.geometry.attributes.position.array, color: p.geometry.attributes.color?.array })), v = topView(parts, scan.info.size);
    picture = document.createElement('canvas'); picture.width = v.width; picture.height = v.height; picture.getContext('2d').putImageData(new ImageData(v.rgba, v.width, v.height), 0, 0);
    view = { x0: v.x0, z0: v.z0, w: v.width * v.cell, h: v.height * v.cell }; chosen = null; drag = null; panel.removeAttribute('aria-busy'); fit(); say();      // view: 그림이 덮는 넓이 (m)
  }
  /** 공간을 바꾸는 동안: 옛 방의 그림으로는 가구를 놓지 못하게 내려 둔다. 새 방을 다 읽으면 renew 가 다시 올린다 */
  function hold() { view = null; chosen = null; drag = null; panel.setAttribute('aria-busy', 'true'); }
  function open() { panel.hidden = false; clean.plan(true); renew(); onOpen(true); panel.focus?.({ preventScroll: true }); }
  function close() { panel.hidden = true; panel.removeAttribute('aria-busy'); clean.plan(false); chosen = null; onOpen(false); }
  /** "다 했어요"나 Esc: 가구를 저장하고 방으로 돌아간다. 저장이 0.3초를 넘기면 단추에 저장하는 중이라고 적는다 */
  let leaving = false;
  async function done() {
    if (leaving || panel.hidden) return; leaving = true; const b = $('plan_done'), name = b.textContent, slow = setTimeout(() => { b.textContent = '저장하는 중…'; }, 300); b.disabled = true; let late = 0;
    const where = await Promise.race([clean.settle().catch(() => 'none'), new Promise((ok) => { late = setTimeout(() => ok('late'), wait); })]);
    clearTimeout(slow); clearTimeout(late); b.disabled = false; b.textContent = name; leaving = false; close(); onDone({ where, count: clean.things.length, touched: clean.touched });
  }

  map.onpointerdown = (e) => { if (!view) return; map.setPointerCapture(e.pointerId); const p = at(e), t = hit(clean.things, p); chosen = t?.id || null; drag = t ? null : { from: p, to: null }; say(); draw(); };
  map.onpointermove = (e) => { if (!drag) return; drag.to = at(e); draw(); };
  map.onpointerup = (e) => {
    if (drag?.to) { const r = rectOf(drag.from, at(e), scan.info.size); if (r) chosen = clean.add(r, kind.value).id; } drag = null; say(); draw();
  };
  map.onpointercancel = () => { drag = null; draw(); };
  map.onkeydown = (e) => {
    if (!view) return; const t = one(), move = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }[e.key];
    if (e.key === 'Tab' || !clean.things.length) return;
    // 화살표 키: 벽에 닿아 더 갈 데가 없으면 고치지 않는다 (같은 목록을 또 저장하지 않게)
    if (move && t) { const to = nudge(t, move, scan.info.size); if (to.x !== t.x || to.z !== t.z) clean.edit(t.id, to); } else if (e.key === 'Delete' && t) { clean.remove(t.id); chosen = null; }
    else if (e.key === 'Enter' || e.key === ' ') { const i = clean.things.findIndex((x) => x.id === chosen); chosen = clean.things[(i + 1) % clean.things.length].id; } else return;
    e.preventDefault(); say(); draw();
  };
  kind.onchange = () => { const t = one(); if (t) { clean.kind(t.id, kind.value); say(); draw(); } };
  tall.onchange = () => { const t = one(), h = parseFloat(tall.value); if (t && h > 0) { clean.edit(t.id, { h }); say(); } };
  $('plan_turn').onclick = () => { if (one()) { clean.turn(chosen); say(); draw(); } };
  $('plan_del').onclick = () => { if (one()) { clean.remove(chosen); chosen = null; say(); draw(); } };
  $('plan_add').onclick = () => { if (!view) return; const k = KINDS[kind.value], c = besideSpot(k, scan.info.spot, scan.info.size); chosen = clean.add({ x0: c.x - k.w / 2, x1: c.x + k.w / 2, z0: c.z - k.d / 2, z1: c.z + k.d / 2 }, kind.value, { gauge: false }).id; say(); draw(); map.focus(); };
  $('plan_ok').onclick = () => { if (one()) { clean.confirm(chosen); say(); draw(); } };
  $('plan_done').onclick = done;
  listen((e) => { if (e.key === 'Escape' && !panel.hidden && !typing(e.target)) { e.preventDefault?.(); done(); } });      // 종류를 고르거나 높이를 쓰는 칸 안에서는 Esc 를 가로채지 않는다
  globalThis.addEventListener?.('resize', () => { if (view && !panel.hidden) fit(); });
  return { open, close, done, renew, hold, get open_() { return !panel.hidden; }, draw, get chosen() { return chosen; } };
}
