/*
 * 머리 자리 셈: 얼굴 점이나 몸 점에서 "코가 어디 있고 얼굴이 얼마나 큰가"만 뽑는다. 얼굴만 보이든 몸만 보이든 같은 잣대로 사람을 견주려고 쓴다.
 * 머리 자리는 { x, y, size }: 코끝의 자리와 얼굴 너비. 단위는 모두 웹캠 그림의 px 이다. 웹캠 없이도 시험할 수 있는 순수 계산이다.
 */
const long = (a, b, W, H) => Math.hypot((a.x - b.x) * W, (a.y - b.y) * H);

/** 얼굴 점 478개(화면에 대한 비율) → 머리 자리. 고개를 돌리면 너비가 줄어 보여서, 이마에서 턱까지의 길이로도 짐작한다 */
export const headOfFace = (l, W, H) => ({ x: l[1].x * W, y: l[1].y * H, size: Math.max(long(l[234], l[454], W, H), 0.78 * long(l[10], l[152], W, H)) });

/** 몸 점 33개 → 머리 자리. 코가 안 보이면 null. 얼굴 너비는 두 귀 사이로, 고개를 돌렸으면 어깨너비로 짐작한다 */
export function headOfBody(l, W, H) {
  if ((l[0].visibility ?? 1) < 0.5) return null;
  return { x: l[0].x * W, y: l[0].y * H, size: Math.max(long(l[7], l[8], W, H) / 0.83, long(l[11], l[12], W, H) / 2.3, 1) };
}

/** 얼굴 찾기 모델의 답 하나 → 머리 자리. 점은 오른눈, 왼눈, 코끝, 입, 오른귀, 왼귀 차례다 */
export const headOfFound = ({ keypoints: k, boundingBox: b }, W, H) => ({ x: k[2].x * W, y: k[2].y * H, size: Math.max(long(k[4], k[5], W, H), b.width * 0.9) });

/** 두 머리가 얼굴 너비의 몇 배만큼 떨어졌나. 나란히 앉으면 3쯤, 볼을 맞대면 1쯤이다 */
export const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) / ((a.size + b.size) / 2);

/** 같은 얼굴이 두 번 잡힌 것은 하나로 하고, 큰 얼굴부터 늘어놓는다 */
export function distinct(found) { const heads = []; for (const h of [...found].sort((p, q) => q.size - p.size)) if (!heads.some((o) => gap(o, h) < 0.6)) heads.push(h); return heads; }

/** 얼굴을 크게 볼 네모 { x, y, side }. 자주 옮기면 점이 떨리므로, 가운데에서 많이 벗어났거나 얼굴 크기가 달라졌을 때만 옮긴다 */
export function faceBox(head, was = null) {
  const side = head.size * 2.6, x = head.x - side / 2, y = head.y - side * 0.53, off = was && Math.max(Math.abs(x + side / 2 - was.x - was.side / 2), Math.abs(y + side / 2 - was.y - was.side / 2));
  return was && off < was.side * 0.12 && side / was.side < 1.25 && side / was.side > 0.8 ? was : { x, y, side };
}
/** 네모 안에서 읽은 점을 웹캠 그림 전체의 자리로 되돌린다 */
export const outOf = (box, l, W, H) => l.map((p) => ({ ...p, x: (box.x + p.x * box.side) / W, y: (box.y + p.y * box.side) / H, z: p.z * box.side / W }));

/** 한 사람의 머리와 몸이 있을 네모 [x, y, 너비, 높이] */
export const bodyArea = (head, H) => [head.x - head.size * 1.5, head.y - head.size * 1.5, head.size * 3, Math.max(0, H - head.y + head.size * 1.5)];

/**
 * 한 사람을 읽을 때 그림에서 남길 곳과 지울 곳. { from, to: 남길 가로 자리, hide: 지울 네모 또는 null }
 * 나란히 있으면 둘 사이를 얼굴 크기대로 나눈 선에서 자르고, 반대쪽은 화면 끝까지 둔다.
 * 얼굴이 겹치면 먼저 읽는 쪽은 그대로 두고, 나중 쪽(under)만 가린다. 거의 다 겹쳤으면 앞에 보이는 몸을 지우고 어느 쪽으로 나오는지 본다. 그래야 둘이 한 사람을 같이 읽지 않는다.
 * extras: 번호를 주지 않은 셋째 사람의 머리들. 그쪽도 사이에서 자른다.
 */
export function shareView(me, other, W, H, under = false, extras = []) {
  const view = { from: 0, to: W, hide: null }, near = other ? gap(me, other) : 9, beside = (o) => Math.abs(me.y - o.y) <= Math.abs(me.x - o.x);
  const cut = (o) => { const line = (me.x * o.size + o.x * me.size) / (me.size + o.size); if (me.x < o.x) view.to = Math.min(view.to, Math.max(0, line)); else view.from = Math.max(view.from, Math.min(W, line)); };
  if (other && (near >= 0.9 || under)) {
    if (near < 0.5) view.hide = bodyArea(other, H); else if (beside(other)) cut(other);
    else view.hide = [other.x - other.size * 0.8, other.y - other.size * 1.2, other.size * 1.6, other.size * 2];      // 한 사람이 뒤에 서서 머리만 위로 나온 때
  }
  for (const o of extras) if (gap(me, o) >= 0.9 && beside(o)) cut(o);
  return view;
}
