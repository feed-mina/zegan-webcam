"""핸드폰이 알아본 물건의 자리를, 다듬은 방의 가구 상자로 바꾼다. 목록의 꼴은 src/door/things.mjs 에 적혀 있다.

핸드폰은 PLY 머리말에 `comment thing {"kind":"bed","x":..,"y":..,"z":..}` 처럼 물건의 대강 가운데만 적어 보낸다. 크기는 여기서 찍힌 점을 보고 잰다.
"""
import json

import numpy as np

# 보통 크기 (가로 w, 앞뒤 d, 높이 h), 가장 클 때의 크기, 바닥에 서 있는지
USUAL = {'bed': ((1.2, 2.0, 0.5), (2.2, 2.3, 1.2), True), 'chair': ((0.5, 0.5, 0.9), (0.9, 0.9, 1.4), True), 'sofa': ((1.6, 0.85, 0.8), (3.2, 1.8, 1.2), True), 'table': ((1.2, 0.7, 0.74), (2.6, 1.4, 1.0), True), 'fridge': ((0.7, 0.7, 1.7), (1.1, 1.0, 2.1), True),
         'tv': ((0.7, 0.06, 0.42), None, False), 'laptop': ((0.34, 0.24, 0.22), None, False), 'books': ((0.3, 0.2, 0.25), None, False), 'clock': ((0.28, 0.04, 0.28), None, False), 'plant': ((0.35, 0.35, 0.6), None, False)}
CELL = 0.05


def read(path):
    """PLY 머리말에서 물건을 읽는다. 잘못된 줄은 건너뛴다"""
    out = []
    try:
        with open(path, 'rb') as f:
            if f.readline().strip() != b'ply': return []
            for _ in range(400):
                line = f.readline(4000)
                if not line or line.startswith(b'end_header'): break
                if not line.startswith(b'comment thing '): continue
                try:
                    t = json.loads(line[14:]); at = [float(t[k]) for k in 'xyz']
                    if t['kind'] in USUAL and np.isfinite(at).all(): out.append({'kind': t['kind'], 'at': np.array(at)})
                except (ValueError, KeyError, TypeError): continue
    except OSError: return []
    return out[:40]


def turn_to(front): return float(np.arctan2(front[0], front[1]))


def away(x, z, box, axis=None):
    """가장 가까운 벽의 반대쪽. axis 를 주면 그 방향의 두 벽만 본다"""
    sides = [(x - box[0, 0], (1, 0), 0), (box[0, 1] - x, (-1, 0), 0), (z - box[2, 0], (0, 1), 1), (box[2, 1] - z, (0, -1), 1)]
    return np.array(min((s for s in sides if axis is None or s[2] == axis), key=lambda s: s[0])[1], float)


def fit(q, rgb, box, kind, at):
    """물건 하나의 상자. 가운데에서 시작해 점이 이어진 칸을 따라 넓힌다. 점이 모자라면 보통 크기를 쓴다"""
    (w, d, h), most, stands = USUAL[kind]; x, y, z = at; color = None
    if stands:
        reach = max(most[:2]); near = (q[:, 1] > 0.12) & (q[:, 1] < most[2]) & (np.abs(q[:, 0] - x) < reach) & (np.abs(q[:, 2] - z) < reach)
        for k in (0, 2): near &= (q[:, k] > box[k, 0] + 0.06) & (q[:, k] < box[k, 1] - 0.06)      # 벽은 가구가 아니다
        p, c = q[near], rgb[near]
        if len(p) > 150:
            n = int(2 * reach / CELL) + 1; ij = np.clip(((p[:, [0, 2]] - [x - reach, z - reach]) / CELL).astype(int), 0, n - 1); g = np.zeros((n, n), int); np.add.at(g, tuple(ij.T), 1); on = g >= 2; spots = np.argwhere(on)
            if len(spots):
                far = np.abs(spots - reach / CELL).max(1); seed = spots[far.argmin()]; mine = np.zeros_like(on)
                if far.min() * CELL < 0.5:
                    mine[tuple(seed)] = True
                    for _ in range(2 * n):
                        grown = mine.copy()
                        for a in (-1, 0, 1):
                            for b in (-1, 0, 1): grown |= np.roll(mine, (a, b), (0, 1))
                        grown &= on
                        if (grown == mine).all(): break
                        mine = grown
                    keep = mine[tuple(ij.T)]; p, c = p[keep], c[keep]
                    if len(p) > 120:
                        lo, hi = np.percentile(p[:, [0, 2]], [1, 99], axis=0); wl, wh = box[[0, 2]].T; lo, hi = np.where(lo - wl < 0.2, wl, lo), np.where(wh - hi < 0.2, wh, hi); span = hi - lo;      # 벽에 거의 붙었으면 벽까지다
                        long = int(span.argmax()); big = sorted(most[:2])
                        for k in (long, 1 - long):                               # 옆 가구와 붙어 너무 커졌으면 물건 가운데 둘레만 남긴다
                            top = big[1] if k == long else big[0]
                            if span[k] > top: mid = np.clip((x, z)[k], lo[k] + top / 2, hi[k] - top / 2); lo[k], hi[k] = mid - top / 2, mid + top / 2
                        span = hi - lo
                        if min(span) > 0.2:
                            x, z = (lo + hi) / 2; h = float(np.percentile(p[:, 1], 90 if kind == 'bed' else 97)); color = np.median(c, 0); axis = long if kind in ('bed',) else 1 - long if kind in ('sofa', 'table') else None; front = away(x, z, box, axis); dz = front[0] == 0; w, d = (span[0], span[1]) if dz else (span[1], span[0])
                            return {'kind': kind, 'x': x, 'y': 0.0, 'z': z, 'w': w, 'd': d, 'h': h, 'turn': turn_to(front), 'color': color}
        y = 0.0
    else: y = 0.0 if kind == 'plant' and y < 0.9 else max(0.0, y - h / 2)
    ball = np.abs(q - at).max(1) < 0.15; color = np.median(rgb[ball], 0) if ball.sum() > 20 else None
    return {'kind': kind, 'x': x, 'y': y, 'z': z, 'w': w, 'd': d, 'h': h, 'turn': turn_to(away(x, z, box)), 'color': color}


def same(a, b): return a['kind'] == b['kind'] and np.hypot(a['x'] - b['x'], a['z'] - b['z']) < max(0.4, 0.5 * min(max(a['w'], a['d']), max(b['w'], b['d']))) and abs(a['y'] - b['y']) < 0.6


def tidy_up(things, box):
    """방 밖의 것과 겹친 것을 빼고, 저장할 꼴로 바꾼다. 직접 표시한 것이 짐작한 것보다 먼저다"""
    out = []
    for t in sorted(things, key=lambda t: t.get('by') != 'hand'):
        if not (box[0, 0] - 0.3 < t['x'] < box[0, 1] + 0.3 and box[2, 0] - 0.3 < t['z'] < box[2, 1] + 0.3) or any(same(t, o) for o in out): continue
        c = t.get('color'); c = c if c is None or isinstance(c, str) else '#%02x%02x%02x' % tuple(int(round(float(np.clip(v, 0, 1)) * 255)) for v in c)
        out.append({'id': t.get('id'), 'kind': t['kind'], **{k: round(float(t[k]), 3) for k in ('x', 'y', 'z', 'w', 'd', 'h', 'turn')}, 'color': c, 'by': t.get('by', 'guess')})
    used = set()
    for i, t in enumerate(out):
        if not t['id'] or t['id'] in used: t['id'] = next(f't{n}' for n in range(i, 999) if f't{n}' not in used and all(o['id'] != f't{n}' for o in out))
        used.add(t['id'])
    return out


def guess(seen, q, rgb, info, box):
    """핸드폰이 적어 보낸 물건들을 이 방의 가구 목록으로"""
    M = np.array(info['frame']); return tidy_up([fit(q, rgb, box, s['kind'], M[:3, :3] @ s['at'] + M[:3, 3]) for s in seen], box)


def carry(things, M):
    """방이 4x4 M 만큼 움직였을 때 가구도 따라 옮긴다"""
    out = []
    for t in things:
        x, y, z = M[:3, :3] @ [t['x'], t['y'], t['z']] + M[:3, 3]; front = M[:3, :3] @ [np.sin(t['turn']), 0, np.cos(t['turn'])]; out.append({**t, 'x': x, 'y': max(0.0, y) if t['y'] > 0.05 else 0.0, 'z': z, 'turn': turn_to((front[0], front[2]))})
    return out


def load(folder):
    try: return json.loads((folder / 'things.json').read_text(encoding='utf-8'))['things']
    except (OSError, ValueError, KeyError, TypeError): return []


def save(things, folder):
    if things: (folder / 'things.json').write_text(json.dumps({'version': 1, 'things': things}, ensure_ascii=False), encoding='utf-8')
