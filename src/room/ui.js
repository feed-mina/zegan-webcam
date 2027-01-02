/*
 * 방 화면의 메뉴와 서랍. 늘 보이는 것은 왼쪽 위 "메뉴"와 아래 단추 네 개(웹캠, 나, 방, 방송)뿐이고, 나머지는 서랍 안에 있다.
 * 서랍은 한 번에 하나만 열린다. Esc 나 닫기 단추, 방을 누르면 닫히고, 닫히면 열었던 단추로 돌아간다.
 * 글자와 단추는 모두 HTML 이다. 방송에는 그림판(#view)만 나가므로 여기 있는 것은 방송에 섞이지 않는다.
 */

/** 서랍 이름 → 그 서랍이 열려 있다고 알려 줄 단추. 설정과 실험실은 메뉴에서 들어가므로 메뉴 단추가 맡는다 */
export const DRAWERS = { menu: 'menu', set: 'menu', lab: 'menu', me: 'open_me', room: 'open_room' };
/** 메뉴의 줄 → 여는 서랍 */
const GO = { go_room: 'room', go_me: 'me', go_set: 'set', go_lab: 'lab', back_set: 'menu', back_lab: 'menu' };

/** 글을 쓰거나 고르는 칸 안에서는 자판을 가로채지 않는다 */
export const typing = (el) => !!el && (!!el.isContentEditable || /^(TEXTAREA|SELECT)$/.test(el.tagName || '') || (el.tagName === 'INPUT' && !/^(range|checkbox|radio|button|submit)$/.test(el.type || 'text')));

/** 되돌릴 수 없는 일은 두 번 눌러야 한다. 부를 때마다 "이번이 두 번째인가"를 답하고, ms 가 지나면 처음부터 다시 센다 */
export function twice(ms = 8000, now = () => performance.now()) { let until = -Infinity; return () => { const t = now(); if (t <= until) { until = -Infinity; return true; } until = t + ms; return false; }; }

/** body: 지금 열린 서랍 이름을 적어 둘 곳 (CSS 가 이것을 보고 단추 줄을 숨긴다). listen(f): 자판을 누를 때마다 f 를 부르게 한다. onChange(이름): 서랍이 열리고 닫힐 때 */
export function connectUi({ $, body = document.body, listen = (f) => addEventListener('keydown', f), onChange = () => {} }) {
  let open = '', from = null;
  function mark() {
    for (const name in DRAWERS) $('drawer_' + name).hidden = name !== open;
    for (const id of new Set(Object.values(DRAWERS))) $(id).setAttribute('aria-expanded', String(!!open && DRAWERS[open] === id));
    if (open) body.dataset.open = open; else delete body.dataset.open; onChange(open);
  }
  /** opener: 닫았을 때 돌아갈 단추. 서랍에서 서랍으로 넘어갈 때는 처음 열었던 단추를 기억한다 */
  function show(name, opener = null) { if (!(name in DRAWERS) || name === open) return; if (!open) from = opener; open = name; mark(); const box = $('drawer_' + name); box.scrollTop = 0; box.focus?.({ preventScroll: true }); }      // 지난번에 내려 둔 채로 열리면 제목과 닫기 단추가 안 보인다
  /** focus: 열었던 단추로 돌아갈지. 방을 눌러 닫을 때는 돌아가지 않는다 */
  function close(focus = true) { if (!open) return; const back = from && !from.hidden ? from : $('menu'); open = ''; from = null; mark(); if (focus) back.focus?.({ preventScroll: true }); }
  const toggle = (name, opener) => (open === name ? close() : show(name, opener));
  $('menu').onclick = () => (DRAWERS[open] === 'menu' ? close() : show('menu', $('menu')));
  $('open_me').onclick = () => toggle('me', $('open_me')); $('open_room').onclick = () => toggle('room', $('open_room'));
  for (const id in GO) $(id).onclick = () => show(GO[id]);
  for (const name in DRAWERS) $('x_' + name).onclick = () => close();
  listen((e) => { if (e.key === 'Escape' && open && !typing(e.target)) { e.preventDefault?.(); close(); } });
  mark();
  return { show, close, toggle, get open() { return open; } };
}

/** 열린 칸이 화면의 왼쪽에 붙어 있는지. 좁은 창에서는 오른쪽에 붙은 칸도 절반을 넘게 차지하므로, 가운데가 아니라 양쪽에 남은 자리로 가른다 */
export const onLeft = (side, W) => side.left < W - side.right;

/* ---------- 말풍선 ---------- */
/**
 * 말풍선을 둘 자리를 정한다. 머리 바로 위가 좋지만, 열린 서랍이나 메뉴 단추, 웹캠 그림과 겹치면 글을 읽을 수 없어서 비켜 선다.
 * head: 화면에서 머리 꼭대기의 자리(px). w, h: 말풍선 크기. free: 말풍선이 있어도 되는 범위 { left, right, top, bottom }. blocks: 피할 네모들.
 * 돌려주는 값: { x: 말풍선 가운데, y: 말풍선의 아래 끝, tail: 꼬리를 가운데에서 옮길 거리 }.
 * 피할 때는 꼬리가 머리에 닿을 만큼만 옆으로 비키고, 그럴 수 없을 때만 아래로 내려간다. 아래로 내려가면 얼굴을 가리기 때문이다.
 * 자리가 모자라도 숨기지 않는다. 카메라를 쓸 수 없다는 알림도 이 말풍선으로 나오기 때문이다. 그럴 때는 범위의 왼쪽 위에 붙인다.
 */
export function bubble({ head, w, h, free, blocks = [] }) {
  let x = Math.round(Math.max(free.left + w / 2, Math.min(free.right - w / 2, head.x))), y = Math.round(Math.max(free.top + h, Math.min(free.bottom, head.y - 10)));
  const hits = (b, at) => at - w / 2 < b.right + 6 && at + w / 2 > b.left - 6 && y - h < b.bottom + 6 && y > b.top - 6, clash = (at) => blocks.some((b) => hits(b, at));
  if (clash(x)) {
    const beside = blocks.flatMap((b) => [Math.floor(b.left - 6 - w / 2), Math.ceil(b.right + 6 + w / 2)]).filter((at) => at - w / 2 >= free.left && at + w / 2 <= free.right && Math.abs(at - head.x) <= w / 2 + 24 && !clash(at)).sort((p, q) => Math.abs(p - head.x) - Math.abs(q - head.x))[0];
    if (beside !== undefined) x = beside; else for (const b of blocks) if (hits(b, x)) y = Math.round(b.bottom + 6 + h);
  }
  return { x, y, tail: Math.round(Math.max(20 - w / 2, Math.min(w / 2 - 20, head.x - x))) };
}

/* ---------- 방 카드의 작은 그림 ---------- */
/** 색 하나로 칠한 네모. 왼쪽, 위, 너비, 높이는 카드 크기에 대한 % */
const box = (color, left, top, w, h) => `linear-gradient(${color},${color}) ${w >= 100 ? 0 : (left / (100 - w) * 100).toFixed(1)}% ${h >= 100 ? 0 : (top / (100 - h) * 100).toFixed(1)}%/${w}% ${h}% no-repeat`;
const dot = (color, x, y, r) => `radial-gradient(circle ${r}px at ${x}% ${y}%,${color} 96%,transparent)`;
/** 방 가운데 선 사람: 머리와 몸 */
const figure = (x, top) => [dot('#f1d2bd', x, top, 4.5), box('#2c2f48', x - 2.5, top + 6, 5, 24)];

/**
 * 테마의 색으로만 그린 방 한 칸 (CSS background 값). 사진이나 캐릭터 그림을 쓰지 않아서 어디에 올려도 된다.
 * "내 방"은 서버가 가진 방 그림을 app.js 가 이 위에 얹는다. 그림이 없으면 이 빈 방이 보인다.
 */
export function picture(id, t) {
  const p = t.parts, page = t.page;
  if (p) return [...figure(52, 50), `radial-gradient(circle at 44% 36%,${t.lampLight[0]}aa 0,transparent 24%)`, box(p.metal, 73, 28, 15, 17), box(p.wood, 66, 45, 28, 7), box(p.cushion, 8, 43, 12, 10), box(p.soft, 6, 50, 34, 20), `radial-gradient(ellipse 22% 9% at 52% 84%,${p.rug} 97%,transparent)`, box(t.key[0], 13, 14, 18, 26), box(p.trim, 11, 11, 22, 32), `linear-gradient(${p.wall} 0 60%,${p.floor} 60%)`].join(',');
  if (t.fire) return [...figure(50, 44), dot(t.gold, 30, 30, 2), dot(t.gold, 40, 22, 2), box(t.fire[0], 71, 54, 10, 12), `radial-gradient(circle at 76% 62%,${t.fire[0]}cc 0,transparent 40%)`, box('#120a06', 65, 40, 22, 28), box(t.moon[0], 44, 12, 11, 22), `repeating-linear-gradient(90deg,#6b3f22 0 3px,#94602f 3px 5px,#4a2c1c 5px 8px) 8% 24%/22% 44% no-repeat`, `linear-gradient(${page.panel} 0 66%,${page.bg} 66%)`].join(',');
  return [...figure(52, 50), box(page.accent, 8, 43, 12, 10), box('#ffffff', 6, 50, 34, 20), box('#8b6f55', 66, 45, 28, 7), `linear-gradient(${page.panel} 0 60%,#c9b8a4 60%)`].join(',');
}
