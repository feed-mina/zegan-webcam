/*
 * 가구 놓기: 위에서 본 내 방 그림에 네모를 그려 가구 자리를 알려 준다. 종류를 고르면 그 자리에 모형이 선다.
 * 그림은 찍은 점을 위에서 내려다본 것이다(천장과 2m 위는 뺀다). 마우스, 손가락, 자판으로 모두 쓸 수 있다.
 */
import { KINDS, bright, footprint } from './things.js';

const CELL = 0.03, HIGH = 2.0, STEP = 0.05, LEAST = 0.15;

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

export function connectPlan({ $, clean, scan, onOpen = () => {} }) {
  const map = $('plan_map'), ink = map.getContext('2d'), kind = $('plan_kind'), tall = $('plan_h');
  kind.replaceChildren(...Object.entries(KINDS).map(([id, k]) => new Option(k.name, id)));
  let view = null, picture = null, chosen = null, drag = null, scale = 1, left = 0, up = 0;      // scale: 그림 1m 가 몇 점인지
  const one = () => clean.things.find((t) => t.id === chosen) || null;
  const px = (x, z) => [left + (x - view.x0) * scale, up + (z - view.z0) * scale];
  const at = (e) => { const r = map.getBoundingClientRect(); return { x: ((e.clientX - r.left) * map.width / r.width - left) / scale + view.x0, z: ((e.clientY - r.top) * map.height / r.height - up) / scale + view.z0 }; };

  function say() {
    const t = one(), note = $('plan_note'), kept = { server: '서버에 저장했어요.', browser: '이 브라우저에만 저장했어요.', none: '저장하지 못했어요.' }[clean.where] || '';
    for (const id of ['plan_turn', 'plan_del']) $(id).disabled = !t; $('plan_ok').hidden = t?.by !== 'guess'; tall.disabled = !t; if (t) { kind.value = t.kind; tall.value = t.h.toFixed(2); }
    note.textContent = (clean.shaky ? '이 방은 바닥이나 높이를 제대로 찾지 못했어요. 다시 찍은 뒤에 놓는 편이 좋아요. ' : '') + (t?.by === 'guess' ? '핸드폰이 짐작한 가구예요. 맞으면 "맞아요"를, 아니면 종류를 바꾸거나 지워 주세요. ' : '') + (t ? `${KINDS[t.kind].name}: 가로 ${t.w.toFixed(2)}m, 세로 ${t.d.toFixed(2)}m, 높이 ${t.h.toFixed(2)}m. ` : clean.things.length ? `가구 ${clean.things.length}개. ` : '가구가 있는 자리를 끌어서 네모로 그린 다음, 종류를 골라 주세요. ') + (clean.things.length ? kept : '');
  }
  function draw() {
    if (!view) return; const w = map.width, h = map.height; ink.clearRect(0, 0, w, h); ink.fillStyle = '#eef1f4'; ink.fillRect(0, 0, w, h);
    ink.imageSmoothingEnabled = false; ink.drawImage(picture, left, up, view.w * scale, view.h * scale);
    const { size, spot } = scan.info, [rx, rz] = px(-size.w / 2, -size.d / 2); ink.lineWidth = 2; ink.strokeStyle = '#1f2933'; ink.strokeRect(rx, rz, size.w * scale, size.d * scale);
    const [sx, sz] = px(spot.x, spot.z); ink.strokeStyle = '#d33'; ink.beginPath(); ink.arc(sx, sz, 0.2 * scale, 0, Math.PI * 2); ink.stroke();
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
  function open() {
    const parts = scan.parts.map((p) => ({ name: p.name, position: p.geometry.attributes.position.array, color: p.geometry.attributes.color?.array })), v = topView(parts, scan.info.size);
    picture = document.createElement('canvas'); picture.width = v.width; picture.height = v.height; picture.getContext('2d').putImageData(new ImageData(v.rgba, v.width, v.height), 0, 0);
    view = { x0: v.x0, z0: v.z0, w: v.width * v.cell, h: v.height * v.cell };      // 그림이 덮는 넓이 (m)
    $('planPanel').hidden = false; clean.plan(true); fit(); say(); onOpen(true);
  }
  function close() { $('planPanel').hidden = true; clean.plan(false); chosen = null; onOpen(false); }

  map.onpointerdown = (e) => { if (!view) return; map.setPointerCapture(e.pointerId); const p = at(e), t = hit(clean.things, p); chosen = t?.id || null; drag = t ? null : { from: p, to: null }; say(); draw(); };
  map.onpointermove = (e) => { if (!drag) return; drag.to = at(e); draw(); };
  map.onpointerup = (e) => {
    if (drag?.to) { const r = rectOf(drag.from, at(e), scan.info.size); if (r) chosen = clean.add(r, kind.value).id; } drag = null; say(); draw();
  };
  map.onpointercancel = () => { drag = null; draw(); };
  map.onkeydown = (e) => {
    const t = one(), move = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }[e.key];
    if (e.key === 'Tab' || !clean.things.length) return;
    if (move && t) { clean.edit(t.id, { x: t.x + move[0], z: t.z + move[1] }); } else if (e.key === 'Delete' && t) { clean.remove(t.id); chosen = null; }
    else if (e.key === 'Enter' || e.key === ' ') { const i = clean.things.findIndex((x) => x.id === chosen); chosen = clean.things[(i + 1) % clean.things.length].id; } else return;
    e.preventDefault(); say(); draw();
  };
  kind.onchange = () => { const t = one(); if (t) { clean.kind(t.id, kind.value); say(); draw(); } };
  tall.onchange = () => { const t = one(), h = parseFloat(tall.value); if (t && h > 0) { clean.edit(t.id, { h }); say(); } };
  $('plan_turn').onclick = () => { if (one()) { clean.turn(chosen); say(); draw(); } };
  $('plan_del').onclick = () => { if (one()) { clean.remove(chosen); chosen = null; say(); draw(); } };
  $('plan_add').onclick = () => { const k = KINDS[kind.value]; chosen = clean.add({ x0: -k.w / 2, x1: k.w / 2, z0: -k.d / 2, z1: k.d / 2 }, kind.value, { gauge: false }).id; say(); draw(); map.focus(); };
  $('plan_ok').onclick = () => { if (one()) { clean.confirm(chosen); say(); draw(); } };
  $('plan_done').onclick = close;
  globalThis.addEventListener?.('resize', () => { if (view && !$('planPanel').hidden) fit(); });
  return { open, close, get open_() { return !$('planPanel').hidden; }, draw, get chosen() { return chosen; } };
}
