// 웹캠 앞에 선 사람들을 흉내 낸다. 그림판에 무엇을 오려 그렸는지를 적어 두었다가, 그 그림에 보이는 사람만 읽어 준다.
// 진짜 모델의 버릇도 흉내 낸다: 얼굴은 그림 너비의 11% 보다 작으면 못 찾고, 전체 화면을 읽다가 오려 낸 그림을 받으면(또는 그 반대) 얼굴을 한 번 놓치고, 몸은 나란히 선 두 사람을 한 몸으로 섞어 읽고, 볼을 맞댄 두 얼굴(melt)은 큰 얼굴 하나로 읽기도 한다.
const W = 640, H = 480;
export const video = { videoWidth: W, videoHeight: H };
/** 지금 웹캠 앞에 있는 사람들. 앞에 선 사람부터 { who, x, y: 코, size: 얼굴 너비, hair, shirt, face: false 면 옆을 봄 }. broken: 이 도구는 읽을 때마다 오류가 난다. slant: 그림 가운데에서 위아래로 벗어난 얼굴의 고개 각이 이만큼씩 다르게 읽힌다 */
export const world = { list: [], calls: [], melt: false, broken: '', slant: 0 };

/** 그린 것을 적어 두는 그림판 */
export function canvas(w, h) {
  const c = { width: w, height: h, draws: [], getContext: () => ({
    set fillStyle(v) {}, fillRect(x, y, fw, fh) { if (x <= 0 && y <= 0 && fw >= c.width && fh >= c.height) c.draws = []; else c.draws.push({ hide: [x, y, fw, fh] }); },
    drawImage(from, sx, sy, sw, sh, dx, dy, dw, dh) { c.draws.push({ sx, sy, sw, sh, dx, dy, dw, dh }); },
    getImageData(x, y, gw, gh) { const data = new Uint8ClampedArray(gw * gh * 4); for (const d of c.draws.splice(0)) { const color = colorAt(d.sx + d.sw / 2, d.sy + d.sh / 2); for (let j = 0; j < d.dh; j++) for (let i = 0; i < d.dw; i++) data.set([...color, 255], ((d.dy + j) * gw + d.dx + i) * 4); } return { data }; },
  }) }; return c;
}
globalThis.document ||= {}; globalThis.document.createElement = (tag) => (tag === 'canvas' ? canvas(300, 150) : { style: {}, dataset: {}, append() {} });
const colorAt = (x, y) => { for (const p of world.list) { if (Math.abs(x - p.x) > p.size * 1.2) continue; if (y < p.y - p.size * 0.6 && y > p.y - p.size * 1.3 && Math.abs(x - p.x) < p.size * 0.6) return p.hair; if (y > p.y + p.size * 1.2) return p.shirt; } return [200, 190, 180]; };

/** 그 그림에 보이는 사람들. 앞사람에게 얼굴이 가려진 사람은 안 보인다 */
function seenOn(picture) {
  const draw = picture === video ? { sx: 0, sy: 0, sw: W, sh: H, dx: 0, dy: 0, dw: W, dh: H } : picture.draws.find((d) => d.sw), hides = picture === video ? [] : picture.draws.filter((d) => d.hide).map((d) => d.hide), cw = picture === video ? W : picture.width, ch = picture === video ? H : picture.height;
  if (!draw) return []; const out = [];
  world.list.forEach((p, i) => {
    if (world.list.slice(0, i).some((q) => Math.hypot(q.x - p.x, q.y - p.y) < q.size * 0.7)) return;
    if (p.x < Math.max(0, draw.sx) || p.x > Math.min(W, draw.sx + draw.sw) || p.y < Math.max(0, draw.sy) || p.y > Math.min(H, draw.sy + draw.sh)) return;
    const k = draw.dw / draw.sw, x = draw.dx + (p.x - draw.sx) * k, y = draw.dy + (p.y - draw.sy) * k; if (hides.some(([hx, hy, hw, hh]) => x > hx && x < hx + hw && y > hy && y < hy + hh)) return;
    out.push({ p, x: x / cw, y: y / ch, w: p.size * k / cw, h: p.size * k / ch });
  });
  return out;
}
const at = (x, y, visibility = 1) => ({ x, y, z: 0, visibility });
const count = (kind, picture) => { world.calls.push([kind, picture === video ? '전체' : `${picture.width}x${picture.height}`]); if (world.broken === kind) throw new Error(`${kind} 도구가 멈춤`); };
/** 이어 읽기: 보던 사람이 아직 보이면 그 사람을, 아니면 가장 큰 사람을 */
const keeper = () => { let who = null; return (list) => { const same = list.find((s) => s.p.who === who) || [...list].sort((a, b) => b.w - a.w)[0]; who = same?.p.who ?? null; return same; }; };

export const makeFace = (name = '얼굴') => { const keep = keeper(); let whole = null; return { detectForVideo(picture) {
  count(name, picture); const same = whole === null || whole === (picture === video); whole = picture === video; if (!same) return { faceLandmarks: [], faceBlendshapes: [] }; const list = seenOn(picture).filter((o) => o.p.face !== false && o.w > 0.11); let s = keep(list); if (!s) return { faceLandmarks: [], faceBlendshapes: [] };
  const beside = world.melt && list.find((o) => o !== s && Math.hypot(o.x - s.x, o.y - s.y) < s.w * 1.2); if (beside) s = { ...s, x: (s.x + beside.x) / 2, w: s.w * 1.6, h: s.h * 1.6 };
  const l = Array.from({ length: 478 }, () => at(s.x, s.y)); l[234] = at(s.x - s.w / 2, s.y); l[454] = at(s.x + s.w / 2, s.y); l[10] = at(s.x, s.y - s.h * 0.7); l[152] = at(s.x, s.y + s.h * 0.55);
  const a = (s.y - 0.5) * world.slant; return { faceLandmarks: [l], faceBlendshapes: [{ categories: [{ categoryName: 'jawOpen', score: s.p.mouth ?? 0 }] }], facialTransformationMatrixes: [{ data: [1, 0, 0, 0, 0, Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1] }], who: s.p.who };
} }; };
export const makePose = () => { const keep = keeper(); return { detectForVideo(picture) {
  count('몸', picture); const list = seenOn(picture).filter((o) => o.w > 0.02), s = keep(list); if (!s) return { landmarks: [] };
  const beside = list.find((o) => o !== s && Math.hypot(o.x - s.x, o.y - s.y) < s.w * 3.4), x = beside ? (s.x + beside.x) / 2 : s.x, w = beside ? s.w * 1.4 : s.w;      // 옆 사람이 함께 보이면 두 몸을 섞는다
  const l = Array.from({ length: 33 }, () => at(x, s.y + s.h * 3, 0.2)); l[0] = at(x, s.y); l[7] = at(x + w * 0.42, s.y); l[8] = at(x - w * 0.42, s.y); l[11] = at(x + w * 1.1, s.y + s.h * 1.6); l[12] = at(x - w * 1.1, s.y + s.h * 1.6);
  return { landmarks: [l], worldLandmarks: [l.map((p) => ({ ...p, x: (p.x - x) * 0.4, y: (p.y - s.y - s.h * 3) * 0.4 }))], who: s.p.who, mixed: !!beside };
} }; };
export const makeHand = () => ({ detectForVideo(picture) { count('손', picture); return { landmarks: [], worldLandmarks: [] }; } });
/** 얼굴 찾기: 전체 화면에서 보이는 얼굴을 모두 */
export const makeScout = () => ({ detectForVideo(picture) { count('찾기', picture); return { detections: seenOn(picture).filter((o) => o.p.face !== false && o.w > 0.11).map((s) => ({ boundingBox: { width: s.w * (picture === video ? W : picture.width) }, keypoints: [at(s.x - s.w / 4, s.y), at(s.x + s.w / 4, s.y), at(s.x, s.y), at(s.x, s.y), at(s.x - s.w / 2, s.y), at(s.x + s.w / 2, s.y)] })) }; } });
