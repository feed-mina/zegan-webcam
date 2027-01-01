/*
 * 방에 놓인 가구 목록(things.json). 화면, 서버, 파이썬(scan/things.py)이 같은 꼴을 쓴다.
 *   { version: 1, things: [{ id, kind, x, y, z, w, d, h, turn, color, by }] }
 * 단위는 m, 좌표는 room.ply 와 같다(바닥이 y=0, 방 가운데가 원점). x, z 는 가구 가운데, y 는 밑면 높이다.
 * turn 은 세로축으로 돈 각도(라디안). 0 이면 앞이 +z 이고 w 는 x 쪽, d 는 z 쪽 길이다. by 는 직접 표시했으면 hand, 핸드폰이 짐작했으면 guess.
 */
export const KINDS = ['bed', 'desk', 'table', 'chair', 'sofa', 'wardrobe', 'drawer', 'nightstand', 'shelf', 'tv', 'laptop', 'books', 'plant', 'lamp', 'rug', 'window', 'door', 'fridge', 'clock', 'mirror', 'picture', 'other'], MOST = 60;
const LIMIT = { x: [-30, 30], y: [-1, 10], z: [-30, 30], w: [0.02, 15], d: [0.01, 15], h: [0.005, 8], turn: [-7, 7] };

/** 화면이 보낸 목록을 확인해서 아는 칸만 남긴다. 하나라도 잘못됐으면 까닭을 던진다 */
export function checkThings(body) {
  const list = body?.things; if (body?.version !== 1 || !Array.isArray(list)) throw new Error('가구 목록의 꼴이 달라요.'); if (list.length > MOST) throw new Error(`가구는 ${MOST}개까지 둘 수 있어요.`); const ids = new Set();
  return { version: 1, things: list.map((t) => {
    if (!KINDS.includes(t?.kind)) throw new Error('모르는 가구예요.'); if (typeof t.id !== 'string' || !/^[\w-]{1,24}$/.test(t.id) || ids.has(t.id)) throw new Error('가구 번호가 잘못됐어요.'); ids.add(t.id); const out = { id: t.id, kind: t.kind };
    for (const [k, [lo, hi]] of Object.entries(LIMIT)) { const v = t[k] ?? (k === 'y' || k === 'turn' ? 0 : NaN); if (typeof v !== 'number' || !(v >= lo && v <= hi)) throw new Error('가구의 자리나 크기가 잘못됐어요.'); out[k] = Math.round(v * 1000) / 1000; }
    out.color = /^#[0-9a-f]{6}$/i.test(t.color) ? t.color.toLowerCase() : null; out.by = t.by === 'guess' ? 'guess' : 'hand'; return out;
  }) };
}
