/*
 * 방 화면의 메뉴와 서랍. 늘 보이는 것은 왼쪽 위 "메뉴"와 아래 단추 네 개(웹캠, 나, 방, 방송)뿐이고, 나머지는 서랍 안에 있다.
 * 서랍은 한 번에 하나만 열린다. Esc 나 닫기 단추, 방을 누르면 닫히고, 닫히면 열었던 단추로 돌아간다.
 * 방 안의 모니터, 창문, 캐릭터도 단추다(THINGS). 아래 단추나 메뉴의 줄로 여는 것과 같은 곳을 연다.
 * 5초 동안 손을 떼면 단추가 숨고, 움직이면 바로 돌아온다(connectRest). 처음 온 날에는 세 걸음을 알려 준다(firstDay).
 * 글자와 단추는 모두 HTML 이다. 방송에는 그림판(#view)만 나가므로 여기 있는 것은 방송에 섞이지 않는다.
 */

/** 서랍 이름 → 그 서랍이 열려 있다고 알려 줄 단추. 설정은 메뉴에서 들어가므로 메뉴 단추가 맡는다 */
export const DRAWERS = { menu: 'menu', set: 'menu', me: 'open_me', room: 'open_room' };
/** 메뉴의 줄 → 여는 서랍 */
export const GO = { go_room: 'room', go_me: 'me', go_set: 'set', back_set: 'menu' };
/**
 * 방 안에서 단추 노릇을 하는 물건. name: 이름, goes: 마우스를 올렸을 때 이름 옆에 적는 여는 곳, dock 과 menu: 같은 곳을 여는 아래 단추와 메뉴의 줄.
 * drawer 가 있으면 그 서랍을 열고, 없으면(모니터) 방송 칸을 연다. 물건으로 연 곳과 메뉴로 연 곳은 같아야 한다.
 * 코드로 만든 세 방에는 셋이 다 있고, 마법사 서재와 내 방에는 캐릭터만 있다. 그래서 어느 방에서든 아래 단추와 메뉴로 똑같이 갈 수 있어야 한다.
 */
export const THINGS = {
  monitor: { name: '모니터', goes: '방송', dock: 'golive', menu: 'go_live' },
  window: { name: '창문', goes: '방 바꾸기', dock: 'open_room', menu: 'go_room', drawer: 'room' },
  chara: { name: '캐릭터', goes: '나', dock: 'open_me', menu: 'go_me', drawer: 'me' },
};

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

/* ---------- 손을 떼면 단추 숨기기 ---------- */
/**
 * ms 동안 마우스도 손가락도 자판도 움직이지 않으면 단추를 숨기고, 움직이거나 누르면 바로 다시 보여 준다.
 * - 숨겨도 되는지는 busy() 에 묻는다. 서랍이나 방송 칸이 열려 있으면 숨기지 않고, 그런 일이 끝나면 그때부터 다시 센다.
 * - 처음 한 번 건드리기 전에는 숨기지 않는다. 막 들어온 사람이 단추를 보기도 전에 사라지면 찾지 못한다.
 * - 숨어 있을 때 시작한 누르기는 단추를 보여 주기만 한다. 보이지 않던 단추가 그 손가락에 눌리면 안 된다. 자판의 Enter 와 스페이스도 같다. 방 안의 물건(THINGS)도 그 누르기에는 열리지 않도록, 그런 누르기인지 guarded 로 알려 준다.
 * - H 를 누르면 움직여도 숨긴 채로 둔다(화면만 보기). 다시 H 나 Esc, Tab, Enter, 스페이스를 누르면 돌아온다. 글을 쓰거나 고르는 칸 안에서는 자판을 가로채지 않는다.
 * onChange(hidden, bare): 숨기거나 보일 때. bare 는 화면만 보기로 숨겼는지. listen(이름, f): 창에서 일어나는 일을 듣는다. set, clear: 시계. now: 지금 시각(ms).
 */
export function connectRest({ ms = 5000, busy = () => false, onChange = () => {}, listen = (name, f) => addEventListener(name, f, { capture: true, passive: name !== 'keydown' && name !== 'click' }), set = (f, t) => setTimeout(f, t), clear = (id) => clearTimeout(id), now = () => performance.now() } = {}) {
  /** mode: 0 보임, 1 저절로 숨음, 2 화면만 보기. guard: 숨어 있을 때 시작한 누르기가 끝날 때까지, 그 누르기가 만든 click 을 버린다 */
  let idle = false, bare = false, mode = 0, held = false, touched = false, spot = '', timer = null, guard = 0;
  const wait = () => { clear(timer); timer = set(() => { idle = true; check(); }, ms); };
  function check() {
    const b = !!busy(); if (held && !b) { idle = false; if (touched) wait(); } held = b;      // 바쁜 일이 막 끝났으면 그때부터 다시 센다
    const m = b ? 0 : bare ? 2 : idle ? 1 : 0; if (m !== mode) { mode = m; onChange(m > 0, m === 2); } return m > 0;
  }
  const wake = () => { touched = true; idle = false; wait(); check(); };
  listen('pointermove', (e) => { const at = [e.screenX, e.screenY, e.clientX, e.clientY].join(); if (at === spot) return; spot = at; wake(); });      // 단추가 사라지면 브라우저가 제자리에 있는 마우스에도 "움직였다"고 알릴 때가 있다. 자리가 같으면 움직인 것이 아니다. 화면 자리를 늘 0 으로 주는 브라우저도 있어서 창 안의 자리도 함께 본다
  listen('pointerdown', () => { guard = mode ? Infinity : 0; wake(); });
  for (const name of ['pointerup', 'pointercancel']) listen(name, () => { if (guard) guard = now() + 400; });
  listen('click', (e) => { if (now() < guard) { guard = 0; e.preventDefault?.(); e.stopPropagation?.(); } wake(); });
  listen('wheel', wake); listen('focusin', wake);
  listen('keydown', (e) => {
    if (!typing(e.target)) {
      if (e.code === 'KeyH' && !e.ctrlKey && !e.metaKey && !e.altKey) { if (!e.repeat && (bare || !busy())) bare = !bare; }
      else if (mode && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault?.(); bare = false; }
      else if (e.key === 'Escape' || e.key === 'Tab') bare = false;
    }
    wake();
  });
  return {
    check, wake,
    /** 새 안내가 단추를 가리킬 때: 숨어 있으면 보여 주고 그때부터 다시 센다. 아직 한 번도 건드리지 않았으면 세지 않는다 */
    stir() { idle = false; if (touched) wait(); check(); },
    /** 서랍이나 방송 칸을 열 때: 화면만 보기를 끝내고 모두 보여 준다 */
    show() { bare = false; wake(); },
    get hidden() { return mode > 0; }, get bare() { return mode === 2; },
    /** 지금의 누르기가 숨어 있을 때 시작한 것인지 (손을 뗀 뒤 0.4초까지) */
    get guarded() { return now() < guard; },
  };
}

/* ---------- 처음 온 날의 세 걸음 ---------- */
/** 걸음마다 말풍선에 띄울 글과 가리킬 단추. solo: 만화 캐릭터 파일이 없는 곳에서는 "나"에서 3D 나를 먼저 만든다 */
export const STEPS = [
  { text: '첫걸음 ① 아래의 "웹캠 켜기"를 눌러 보세요', at: 'cam', solo: '첫걸음 ① "나"를 눌러 3D 나를 만들어 보세요', soloAt: 'open_me' },
  { text: '② 손을 흔들어 보세요. 제가 따라 해요', at: '' },
  { text: '③ 이제 "방"을 눌러 방을 바꿔 보세요', at: 'open_room' },
];
export const STEPS_DONE = '잘했어요! 손을 떼면 5초 뒤 단추가 숨고, 움직이면 다시 나와요';
/** 손을 들었는지: 어느 한 팔의 아래팔이 위를 향한다. 팔 방향(fore)은 몸 기준이고, 내린 팔은 y 가 -0.97 쯤, 들어서 흔드는 팔은 0.95 쯤이다. 팔을 읽지 못했으면 false */
export const raised = (limbs) => [limbs?.armL, limbs?.armR].some((arm) => arm?.fore?.[1] > 0.3);
/**
 * 처음 온 날에만 세 걸음(웹캠 켜기, 손 흔들기, 방 바꾸기)을 알려 준다. 처음 온 날짜와 마친 걸음을 이 브라우저에만 적어 둔다.
 * 다음 날부터는, 또는 셋을 모두 마치면 아무것도 알려 주지 않는다. 순서를 바꿔 해도 마친 것으로 친다.
 * today: 오늘 날짜 글. read(이름), write(이름, 값): 적어 두는 곳 (못 적어도 화면은 그대로 쓴다).
 * step: 지금 알려 줄 걸음(0~2). 없으면 -1. pass(n): n 번 걸음을 마쳤다. 이번에 셋을 다 마쳤으면 'done', 하나를 마쳤으면 true.
 */
export function firstDay({ today, read = () => null, write = () => {} }) {
  let first = read('room-first'); const done = [0, 1, 2].map((i) => String(read('room-steps') || '')[i] === '1');
  if (!first) { first = today; write('room-first', today); }
  const open = () => first === today && done.includes(false);
  return { get step() { return open() ? done.indexOf(false) : -1; }, pass(n) { if (!open() || done[n] !== false) return false; done[n] = true; write('room-steps', done.map((d) => (d ? '1' : '0')).join('')); return done.includes(false) ? true : 'done'; } };
}

/** 열린 칸이 화면의 왼쪽에 붙어 있는지. 좁은 창에서는 오른쪽에 붙은 칸도 절반을 넘게 차지하므로, 가운데가 아니라 양쪽에 남은 자리로 가른다 */
export const onLeft = (side, W) => side.left < W - side.right;

/* ---------- 돌려 보기 ---------- */
/** 앞모습(front), 옆모습(side), 뒷모습(back) 단추를 눌렀을 때 갈 각도(도). 옆모습은 누를 때마다 왼쪽과 오른쪽이 바뀐다. now 는 지금 각도 */
export const turnBy = (name, now) => (name === 'front' ? 0 : name === 'back' ? 180 : now === 90 ? -90 : 90);
/** 지금 각도(도)에 불이 들어올 단추: 앞(0), 옆(±90), 뒤(±180). 그 사이면 '' */
export const turnName = (deg) => (deg === 0 ? 'front' : Math.abs(deg) === 90 ? 'side' : Math.abs(deg) === 180 ? 'back' : '');
/** 각도(라디안)를 바라는 쪽으로 조금 옮긴다. quick 이면 바로 간다. 1초에 한 바퀴보다 빨리 돌지 않는다: 1초에 15번쯤 그리는 PC 에서도 한 그림에 24도 아래로 고르게 돈다 */
export const easeTurn = (now, want, dt, quick = false) => { const left = want - now; return quick || Math.abs(left) < 1e-3 ? want : now + Math.sign(left) * Math.min(Math.abs(left) * (1 - Math.exp(-dt * 8)), 2 * Math.PI * dt); };

/* ---------- 말풍선 ---------- */
/**
 * 말풍선을 둘 자리를 정한다. 머리 바로 위가 좋지만, 열린 서랍이나 메뉴 단추, 웹캠 그림과 겹치면 글을 읽을 수 없어서 비켜 선다.
 * head: 화면에서 머리 꼭대기의 자리(px). w, h: 말풍선 크기. free: 말풍선이 있어도 되는 범위 { left, right, top, bottom }. blocks: 피할 네모들.
 * 돌려주는 값: { x: 말풍선 가운데, y: 말풍선의 아래 끝, tail: 꼬리를 가운데에서 옮길 거리 }.
 * 피할 때는 꼬리가 머리에 닿을 만큼만 옆으로 비키고, 그럴 수 없을 때만 아래로 내려간다. 아래로 내려가면 얼굴을 가리기 때문이다.
 * 그래도 이마보다 아래를 가리게 되면 턱 밑으로 옮긴다. 얼굴을 크게 볼 때나 서랍이 위쪽을 막을 때 그렇게 된다. chin: 화면에서 턱의 높이(px).
 * under: 바로 전에 턱 밑에 있었는지. 고개를 끄덕일 때마다 위아래로 오가지 않게 한다. 턱 밑에 있으면 돌려주는 값에도 under 가 붙는다.
 * 자리가 모자라도 숨기지 않는다. 카메라를 쓸 수 없다는 알림도 이 말풍선으로 나오기 때문이다. 그럴 때는 범위의 왼쪽 위에 붙인다.
 */
export function bubble({ head, w, h, free, blocks = [], chin = NaN, under = false }) {
  let x = Math.round(Math.max(free.left + w / 2, Math.min(free.right - w / 2, head.x))), y = Math.round(Math.max(free.top + h, Math.min(free.bottom, head.y - 10)));
  const hits = (b, at) => at - w / 2 < b.right + 6 && at + w / 2 > b.left - 6 && y - h < b.bottom + 6 && y > b.top - 6, clash = (at) => blocks.some((b) => hits(b, at));
  if (clash(x)) {
    const beside = blocks.flatMap((b) => [Math.floor(b.left - 6 - w / 2), Math.ceil(b.right + 6 + w / 2)]).filter((at) => at - w / 2 >= free.left && at + w / 2 <= free.right && Math.abs(at - head.x) <= w / 2 + 24 && !clash(at)).sort((p, q) => Math.abs(p - head.x) - Math.abs(q - head.x))[0];
    if (beside !== undefined) x = beside; else for (const b of blocks) if (hits(b, x)) y = Math.round(b.bottom + 6 + h);
  }
  const tail = (at) => Math.round(Math.max(20 - w / 2, Math.min(w / 2 - 20, head.x - at)));
  if (y > head.y + (chin - head.y) * (under ? 0.15 : 0.3) && chin + 14 + h <= free.bottom) {
    const was = y, at = Math.round(Math.max(free.left + w / 2, Math.min(free.right - w / 2, head.x))); y = Math.round(chin + 14 + h); if (!clash(at)) return { x: at, y, tail: tail(at), under: true }; y = was;
  }
  return { x, y, tail: tail(x) };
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
