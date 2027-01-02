/*
 * 두 사람 읽기: 전체 화면에서 사람을 찾아 번호표(badges.js)를 달고, 한 번에 한 사람씩 번갈아 읽는다.
 * 읽는 도구는 사람마다 한 벌씩(정원 1명짜리) 둔다. 한 도구에 두 명을 맡기면 점이 더 떨리고, 나란히 앉은 두 몸을 한 몸으로 읽는 일이 잦다.
 * 얼굴은 그 사람 얼굴만 잘라 크게 보고, 몸과 손은 옆 사람 자리를 가린 그림에서 읽는다. 그림은 이 안에서만 쓰고 어디에도 남기지 않는다.
 * 도구는 화면 쪽에 있을 수도, 따로 도는 일꾼(apart.js)에게 있을 수도 있다. 그래서 답은 늘 기다려서(await) 받는다.
 */
import { faceOf, handsOf, poseOf } from '../results.js'; import { APART, createBadges, MOST } from './badges.js'; import { bodyArea, distinct, faceBox, gap, headOfBody, headOfFace, headOfFound, outOf, shareView } from './heads.js';

const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), ZOOM = 384, GREY = '#808080';

/** 웹캠 그림에서 한 사람 몫만 오려 낸다 */
export function createSheet(video, canvas = make) {
  let face = null, body = null;
  const open = (c, w, h) => { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = c.getContext('2d'); g.fillStyle = GREY; g.fillRect(0, 0, w, h); return g; };
  return {
    /** 얼굴 둘레의 네모를 크게 */
    zoom(box, { from, to, hide }) {
      const g = open(face ||= canvas(ZOOM, ZOOM), ZOOM, ZOOM), k = ZOOM / box.side, x0 = Math.max(box.x, from, 0), x1 = Math.min(box.x + box.side, to, video.videoWidth), y0 = Math.max(box.y, 0), y1 = Math.min(box.y + box.side, video.videoHeight);
      if (x1 > x0 && y1 > y0) g.drawImage(video, x0, y0, x1 - x0, y1 - y0, (x0 - box.x) * k, (y0 - box.y) * k, (x1 - x0) * k, (y1 - y0) * k);
      if (hide) g.fillRect((hide[0] - box.x) * k, (hide[1] - box.y) * k, hide[2] * k, hide[3] * k); return face;
    },
    /** 그림 크기와 자리는 그대로 두고, 남길 곳만 그린다. 자리가 안 바뀌어서 이어 읽는 점이 튀지 않는다 */
    keep({ from, to, hide }) {
      const W = video.videoWidth, H = video.videoHeight, g = open(body ||= canvas(W, H), W, H); if (to > from) g.drawImage(video, from, 0, to - from, H, from, 0, to - from, H);
      if (hide) g.fillRect(...hide); return body;
    },
  };
}

/** 머리와 옷 색: 이마 바로 위 한 곳과 목 아래 두 곳의 평균 색. 카메라에 바짝 앉아도 화면에 남게 목 바로 아래부터 본다. 겹쳤다 떨어진 뒤 누가 누구인지 볼 때만 쓰고 저장하지 않는다 */
export function createEye(video, canvas = make) {
  const SPOTS = [[-1, -0.78, 0.25], [1.15, 1.5, 0.3], [1.5, 2.1, 0.35]]; let g = null;      // 코에서 [위, 아래, 옆으로], 얼굴 너비의 몇 배
  return (head) => {
    if (!g) { const c = canvas(12, 4); g = c.getContext('2d', { willReadFrequently: true }); } const W = video.videoWidth, H = video.videoHeight, s = head.size;
    const rows = SPOTS.map(([a, b, w]) => [Math.max(0, head.x - w * s), Math.min(W, head.x + w * s), Math.max(0, head.y + a * s), Math.min(H, head.y + b * s)]), seen = rows.map(([x0, x1, y0, y1], i) => { const [a, b, w] = SPOTS[i]; return x1 - x0 > w * s && y1 - y0 > (b - a) * s * 0.4; });      // 화면 밖으로 나간 곳은 비워 둔다
    rows.forEach(([x0, x1, y0, y1], i) => { if (seen[i]) g.drawImage(video, x0, y0, x1 - x0, y1 - y0, i * 4, 0, 4, 4); }); const d = g.getImageData(0, 0, 12, 4).data;
    return rows.map((_, i) => { if (!seen[i]) return null; const c = [0, 0, 0]; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) for (let k = 0; k < 3; k++) c[k] += d[(y * 12 + i * 4 + x) * 4 + k] / 16; return c; });
  };
}

/** 얼굴 점 모델 묶음(압축하지 않은 zip) 안에는 얼굴 찾기 모델(약 230KB)이 들어 있다. 새로 받지 않고 그것을 꺼내 쓴다 */
export function takeOut(bytes, name) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), text = new TextDecoder();
  for (let i = 0; i + 30 < bytes.length;) {
    if (view.getUint32(i, true) !== 0x04034b50) { i++; continue; }
    const size = view.getUint32(i + 18, true), from = i + 30 + view.getUint16(i + 26, true) + view.getUint16(i + 28, true); if (view.getUint16(i + 8, true) === 0 && text.decode(bytes.subarray(i + 30, i + 30 + view.getUint16(i + 26, true))) === name) return bytes.slice(from, from + size); i = from + size;
  }
  throw new Error(`${name} 이 묶음 안에 없음`);
}

export function createCrowd({ video, sheet = createSheet(video), eye = createEye(video), clock = () => performance.now() }) {
  const badges = createBadges({ eye }), info = { find: 0, parted: 0 }, tools = Array.from({ length: MOST }, () => ({ face: null, pose: null })); let scout = null, turn = 0, searched = -1e9, glance = 0;

  /** 얼마나 자주 읽나 (1초에 몇 번) */
  const beat = (p, k, t) => { const was = (p.last ||= {})[k], now = was ? 1000 / Math.max(1, t - was) : 0, rate = p.rate ||= { face: 0, body: 0 }; if (was) rate[k] = rate[k] ? rate[k] * 0.85 + now * 0.15 : now; p.last[k] = t; };

  /** 얼굴들의 자리. 뒤에 선 사람은 얼굴이 작아서 전체를 한눈에 보면 놓친다. wide 면 위쪽의 세 곳을 돌아가며 한 곳씩 두 배로 크게도 본다 */
  async function faces(t, wide) {
    const W = video.videoWidth, H = video.videoHeight, found = (await scout.detectForVideo(video, t)).detections.map((d) => headOfFound(d, W, H)); if (!wide) return distinct(found);
    const box = { x: glance * W / 4, y: 0, side: W / 2 }, k = box.side / ZOOM, big = (await scout.detectForVideo(sheet.zoom(box, { from: 0, to: W, hide: null }), t + 0.5)).detections.map((d) => headOfFound(d, ZOOM, ZOOM));
    const all = distinct([...found, ...big.map((h) => ({ x: box.x + h.x * k, y: box.y + h.y * k, size: h.size * k }))]); if (all.length < 2) glance = (glance + 1) % 3; return all;      // 둘이 보이는 곳이면 다음에도 그곳을 본다
  }
  /** 사람 찾기 */
  async function search(t, arms) {
    const W = video.videoWidth, H = video.videoHeight, people = badges.people, found = scout ? await faces(t, people.length < MOST) : [], slot = tools.findIndex((_, s) => !people.some((p) => p.slot === s));
    // 얼굴이 작거나 옆을 보고 있으면 얼굴로는 못 찾는다. 그때는 빈자리의 몸 읽기에게, 이미 아는 사람을 지운 그림을 보여 준다
    if (arms && tools[slot]?.pose && !found.some((h) => people.every((p) => gap(badges.ahead(p, t), h) > 1.5))) {
      const got = poseOf(await tools[slot].pose.detectForVideo(sheet.keep({ from: 0, to: W, hide: people[0] ? bodyArea(badges.ahead(people[0], t), H) : null }), t)), h = got && headOfBody(got.landmarks, W, H);
      if (h && [11, 12].every((i) => (got.landmarks[i].visibility ?? 1) > 0.5) && h.x > 0 && h.x < W && h.y > 0 && h.y < H && h.size > W * 0.02 && h.size < W * 0.5) found.push({ ...h, slot });
    }
    badges.find(found, t); if (!badges.people.some((p) => p.id)) turn = 0;      // 번호가 아직 하나도 없으면 앞에 세운 사람부터 읽는다. 먼저 읽힌 사람이 1번이다
  }

  /** 한 사람 읽기. 얼굴은 늘, 몸과 손은 번갈아. 손가락은 1번만 읽는다 */
  async function read(p, t, { arms, hand, pace }) {
    const W = video.videoWidth, H = video.videoHeight, tool = tools[p.slot], nth = p.nth = (p.nth ?? -1) + 1, out = { person: p, face: null, dt: Math.max(0.001, Math.min(0.25, (t - (p.readAt ?? t - 50)) / 1000)) }; p.readAt = t;
    const other = badges.people.find((q) => q !== p), here = badges.ahead(p, t), there = other && badges.ahead(other, t), near = there ? gap(here, there) : Infinity;
    // 겹쳤을 때는 방금까지 잘 읽힌 쪽을 앞사람으로 보고 그대로 읽는다. 뒷사람은 앞사람을 가리고 읽고, 거의 다 가려졌으면(lost) 몸으로만 찾는다. 앞사람도 못 읽었으면 다음에는 가려 본다
    const rank = (q) => q.miss * 10 + (q.id || 9), behind = near < 0.9 && rank(p) > rank(other), lost = behind && near < 0.5, view = shareView(here, there, W, H, behind || (near >= 0.5 && p.miss > 0), badges.extras);
    const off = (h, o) => Math.hypot(h.x - o.x, h.y - o.y), mine = (h) => !there || off(h, here) <= off(h, there);      // 내 자리보다 옆 사람 자리에 더 가까우면 옆 사람을 읽은 것이다
    // 얼굴과 몸(또는 손)을 한꺼번에 부탁한다. 일꾼에게 맡겼을 때 하나씩 기다리면 그만큼 늦어진다
    const whole = arms && tool.pose && (nth % 2 === 0 || lost || !p.id), fingers = !whole && arms && hand && p.id === 1 && (nth + 1) % pace === 0, box = tool.face && !lost ? p.box = faceBox(here, p.box) : null, body = whole || fingers ? sheet.keep(view) : null;
    const [seen, trunk, palms] = await Promise.all([box && tool.face.detectForVideo(sheet.zoom(box, view), t), whole && tool.pose.detectForVideo(body, t), fingers && hand.detectForVideo(body, t)]);
    let head = null, strong = false;
    if (seen) {
      const face = faceOf(seen), [least, most] = badges.tight ? [0.7, 1.35] : p.id && !p.miss ? [0.55, 1.7] : [0.4, 2.2], points = face?.landmarks && outOf(box, face.landmarks, W, H), h = points && headOfFace(points, W, H);
      if (h && mine(h) && h.size > here.size * least && h.size < here.size * most) { out.face = { ...face, landmarks: points }; head = h; strong = true; beat(p, 'face', t); }
    }
    if (trunk) {
      const got = poseOf(trunk), h = got && headOfBody(got.landmarks, W, H);
      // 얼굴과 몸의 짝: 몸의 코가 얼굴의 코 곁에 있어야 같은 사람이다. 얼굴을 못 읽었으면 있던 자리에서 그사이 갈 만한 거리 안이어야 한다
      const ours = h && (lost || (mine(h) && (head ? off(h, head) < head.size * 0.5 : gap(h, here) < Math.min(2, 0.8 + (t - p.at) / 400))));
      // 겹쳐 있는데 얼굴 없이 몸만 읽혔으면 두 사람이 섞인 몸이기 쉽다. 이번에는 읽지 않은 것으로 한다
      const muddled = ours && !head && !lost && badges.tight && t - (p.last?.face ?? -1e9) < 1000;
      if (!muddled) { out.pose = ours ? got : null; if (ours) { head ||= h; beat(p, 'body', t); } else if (h) info.parted++; }
    }
    if (palms) out.hands = handsOf(palms);
    if (head) badges.move(p, head, t, strong); else badges.lose(p);
    if (head && near > APART && !badges.tight && (badges.doubt || t - (p.seen?.t ?? -1e9) > 1000)) badges.paint(p, eye(head), t);
    p.face = out.face; if (out.pose !== undefined) p.pose = out.pose; return out;
  }

  return {
    info, tools, badges, get people() { return badges.people; }, get first() { return badges.first; }, set scout(s) { scout = s; }, get scout() { return scout; },
    /** 시작할 수 있나. 몸 읽는 도구는 나중에 와도 된다 */
    get ready() { return !!scout && tools.every((s) => s.face); },
    /** 시작: 지금 읽던 사람이 있으면 그 사람이 1번이다. head.t 는 그 자리에서 본 시각 */
    start(head, t) { badges.clear(); searched = -1e9; if (head) badges.seed(head, Math.max(head.t ?? t, t - 1000)); },
    clear() { badges.clear(); },
    /** 사람이 몇인가. 혼자일 때 둘째가 왔는지 보는 데만 쓴다. known: 방금 읽은 사람의 머리. 옆을 보고 있어 얼굴로는 안 잡혀도 한 명으로 센다 */
    async count(t, known = null) { const at = glance, heads = await faces(t, true), n = heads.length + (known && !heads.some((h) => gap(h, known) < 1.2) ? 1 : 0); if (n > 1) glance = at; return n; },
    /** 이번 차례에 할 일 하나. 사람을 찾거나 한 사람을 읽는다 → { person, face, pose, hands, dt }. pose 와 hands 는 이번에 읽었을 때만 있다 */
    async look(t, { arms = true, hand = null, pace = 2 } = {}) {
      badges.sweep(t); const full = badges.people.length === MOST, due = !badges.people.length ? 100 : badges.tight || badges.people.some((p) => p.id && p.miss > 1) ? 330 : 1000;
      if (t - searched >= due) { searched = t; const from = clock(); await search(t, arms); const cost = clock() - from; info.find = info.find ? info.find * 0.8 + cost * 0.2 : cost; if (!full) return { person: null }; }
      const people = badges.people; return people.length ? read(people[turn++ % people.length], t, { arms, hand, pace }) : { person: null };
    },
  };
}
