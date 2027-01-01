"""같은 공간을 따로 찍은 두 방을 맞춰 하나로 합친다. 겹치는 면은 평균 내서 정확해지고, 한쪽에만 찍힌 곳은 채워진다.

    python scan/merge.py 지금방.ply 지난방.ply --out 폴더      # 옆에 있는 room.json 도 읽는다
"""
import argparse, json, sys
from pathlib import Path

import numpy as np
import open3d as o3d

import things
from tidy import OUT, Trouble, cloud, load, save, tidy

CELL, TURN, NEAR = 0.1, 15, 0.05      # 처음 맞출 때의 칸(m) / 돌려 보는 각도(도) / 같은 면으로 보는 거리(m)
ENOUGH, RIGHT, CLEAR = 0.35, 0.7, 0.08      # 겹침이 / 점수가 이보다 적으면 다른 방으로 본다 / 다음으로 좋은 자리와 이만큼 차이 나야 확실하다


def spin(deg):
    t = np.radians(deg); return np.array([[np.cos(t), 0, np.sin(t)], [0, 1, 0], [-np.sin(t), 0, np.cos(t)]])


def solid(q, lo, shape):
    """칸마다 점이 있는지(0/1). 벽과 바닥처럼 큰 면도 칸 하나는 하나로만 센다"""
    g = np.zeros(shape, np.float32); ij = np.floor((q - lo) / CELL).astype(int); ok = ((ij >= 0) & (ij < shape)).all(1); g[tuple(ij[ok].T)] = 1; return g


def soft(g):
    for k in range(3): g = (np.roll(g, 1, k) + 2 * g + np.roll(g, -1, k)) / 4
    return g


def filled(q):
    """점들을 감싸는 상자 안을 CELL 보다 촘촘하게 채운 점. 그 방이 찍은 범위로 본다"""
    lo, hi = np.percentile(q, [1, 99], axis=0); return np.stack(np.meshgrid(*[np.arange(l, h + 0.06, 0.07) for l, h in zip(lo, hi)], indexing='ij'), -1).reshape(-1, 3)


def guesses(a, b, most=12):
    """b 를 a 에 겹칠 자리 후보를 좋은 것부터: [(회전, 옮김)]. 모든 옮김을 FFT 로 한 번에 견준다.
    겹친 칸의 수를 상대가 찍은 범위 안에 든 칸의 수로 나눈다. 그러지 않으면 벽 네 개를 그냥 포갠 자리만 남는다"""
    wide = np.linalg.norm(np.ptp(b, axis=0)[[0, 2]]); far = np.ptp(a, axis=0) + [wide, np.ptp(b[:, 1]), wide]; shape = tuple(int(2 ** np.ceil(np.log2(n))) for n in far / CELL + 6); lo = a.min(0); out = []
    F = lambda g: np.fft.rfftn(g); own = solid(a, lo, shape); A, whole, fa, fb, na = F(soft(own)), F(solid(filled(a), lo, shape)), filled(a), filled(b), own.sum()
    for deg in range(0, 360, TURN):
        R = spin(deg); q = b @ R.T; at = q.min(0); g = solid(q, at, shape); B = np.conj(F(g)); hit = np.fft.irfftn(A * B, s=shape); box = np.conj(F(solid(fb @ R.T, at, shape)))
        mine, his = np.fft.irfftn(whole * B, s=shape), np.fft.irfftn(F(own) * box, s=shape); least = min(na, g.sum()) * 0.25; mark = np.where(np.minimum(mine, his) > least, hit / np.maximum(mine, 1) + hit / np.maximum(his, 1), 0)
        lift = np.fft.fftfreq(shape[1], 1 / shape[1]) * CELL + lo[1] - at[1]; mark[:, np.abs(lift) > 0.8] = 0      # 바닥 높이가 80cm 넘게 다를 수는 없다
        for _ in range(4):
            i = np.array(np.unravel_index(mark.argmax(), shape)); n = np.where(i > np.array(shape) / 2, i - shape, i); out.append((mark[tuple(i)], R, lo - at + n * CELL)); mark[np.ix_(*[np.arange(v - 3, v + 4) % s for v, s in zip(i, shape)])] = 0
    out.sort(key=lambda c: -c[0]); pick, mid = [], b.mean(0)
    for _, R, t in out:                                                         # 거의 같은 자리는 한 번만 본다
        if all(np.linalg.norm(R @ mid + t - Q @ mid - u) > 0.3 or np.trace(Q.T @ R) < 1 + 2 * np.cos(np.radians(TURN * 1.5)) for Q, u in pick): pick.append((R, t))
        if len(pick) == most: break
    return pick


def normals(p, r=0.1): p.estimate_normals(o3d.geometry.KDTreeSearchParamHybrid(r, 30)); return p


def clash(q, p):
    """p 에서는 바닥이 보이고 그 위가 비어 있는데, q 에는 사람 키 안에 무엇이 서 있는 점의 비율. 엉뚱하게 맞추면 벽이 남의 방 한가운데를 가로지른다"""
    lo = p[:, [0, 2]].min(0) - 0.3; w = np.ceil((p[:, [0, 2]].max(0) + 0.3 - lo) / CELL).astype(int); put = lambda v: np.floor((v[:, [0, 2]] - lo) / CELL).astype(int); base = np.percentile(p[:, 1], 1); up = (p[:, 1] > base + 0.2) & (p[:, 1] < base + 1.8)
    full, floor = np.zeros(w, bool), np.zeros(w, bool); full[tuple(put(p[up]).T)] = True; floor[tuple(put(p[p[:, 1] < base + 0.1]).T)] = True
    for k in (0, 1): full = full | np.roll(full, 1, k) | np.roll(full, -1, k)
    v = q[(q[:, 1] > base + 0.25) & (q[:, 1] < base + 1.7)]; ij = put(v); ok = ((ij >= 0) & (ij < w)).all(1); return (floor & ~full)[tuple(ij[ok].T)].sum() / max(len(q), 1)


def score(a, b, M):
    """맞춘 자리가 얼마나 좋은지: (점수, 겹침). 겹침은 작은 쪽의 점 가운데 짝이 있는 비율이다.
    점수는 많이 겹치는 정도가 아니라, 두 방이 모두 본 곳에서 서로 맞는 정도다. 빈 방의 벽끼리는 엉뚱하게 포개도 많이 겹치지만, 그러면 가구가 어긋난다"""
    q = o3d.geometry.PointCloud(b); q.transform(M); pa, pb = np.asarray(a.points), np.asarray(q.points); box = [np.percentile(p, [1, 99], axis=0) for p in (pa, np.asarray(b.points))]; home = (pa - M[:3, 3]) @ M[:3, :3]; part, likes, n = [], [], []
    for x, y, own, (lo, hi) in ((q, a, pb, box[0]), (a, q, home, box[1])):      # 상대가 찍은 상자 안에 든 점만 견준다
        seen = ((own > lo - 0.1) & (own < hi + 0.1)).all(1); ij = np.asarray(o3d.pipelines.registration.evaluate_registration(x, y, NEAR).correspondence_set).reshape(-1, 2)
        ij = ij[np.abs((np.asarray(x.normals)[ij[:, 0]] * np.asarray(y.normals)[ij[:, 1]]).sum(1)) > 0.8]; n.append(len(ij) / len(own)); part.append(seen[ij[:, 0]].sum() / max(seen.sum(), 1))
        if len(ij) < 300: return 0.0, 0.0
        u, v = np.asarray(x.colors)[ij[:, 0]], np.asarray(y.colors)[ij[:, 1]]; u, v = u - u.mean(0), v - v.mean(0); grain = np.sqrt((u ** 2).mean() * (v ** 2).mean()); likes.append(max(0.0, float((u * v).mean() / grain)) if grain > 4e-4 else 0.5)
    return float(np.mean(part) * (0.6 + 0.4 * np.mean(likes)) - 2 * (clash(pb, pa) + clash(home, np.asarray(b.points)))), float(max(n))


def fits(a, b):
    """b 를 a 로 옮기는 자리 후보를 좋은 것부터: [(점수, 겹침, 4x4)]"""
    A, B = (normals(p.voxel_down_sample(0.05), 0.15) for p in (a, b)); reg = o3d.pipelines.registration; found = []
    for R, t in guesses(np.asarray(A.points), np.asarray(B.points)):
        M = np.eye(4); M[:3, :3] = R; M[:3, 3] = t
        for reach in (0.3, 0.12, 0.06): M = reg.registration_icp(B, A, reach, M, reg.TransformationEstimationPointToPlane(reg.TukeyLoss(k=reach / 2)), reg.ICPConvergenceCriteria(max_iteration=30)).transformation
        if np.degrees(np.arccos(np.clip(M[1, 1], -1, 1))) > 12: continue        # 중력 방향이 이만큼 다를 수는 없다
        mark, over = score(A, B, M)
        if over >= ENOUGH or not found: found.append((mark if over >= ENOUGH else 0.0, over, M))
    return sorted(found, key=lambda f: -f[0])


def align(a, b):
    """b 를 a 로 옮기는 4x4 와 겹침. 확실하지 않으면 Trouble"""
    found = fits(a, b)
    if not found: raise Trouble('두 방이 겹치는 자리를 찾지 못했어요. 합치지 않고 그대로 두었어요.')
    mark, over, M = found[0]; mid = np.r_[np.asarray(b.points).mean(0), 1]
    other = [f[0] for f in found[1:] if np.linalg.norm(((f[2] - M) @ mid)[:3]) > 0.15 or np.trace(f[2][:3, :3].T @ M[:3, :3]) < 1 + 2 * np.cos(np.radians(8))]
    if over < ENOUGH: raise Trouble(f'두 방이 {over * 100:.0f}%만 겹쳐서 같은 방인지 확실하지 않아요. 합치지 않고 그대로 두었어요. 전에 찍은 곳도 함께 나오게 다시 찍어 주세요.')
    if mark < RIGHT: raise Trouble(f'두 방의 가구나 벽이 서로 어긋나서 같은 방인지 확실하지 않아요 (맞는 정도 {mark:.2f}, {RIGHT} 이상이어야 해요). 합치지 않고 그대로 두었어요. 더 넓게 다시 찍어 주세요.')
    if other and mark - max(other) < CLEAR: raise Trouble('방을 맞출 수 있는 자리가 여러 군데라 어느 쪽이 맞는지 모르겠어요. 합치지 않고 그대로 두었어요. 가구나 창문처럼 눈에 띄는 것이 많이 나오게 다시 찍어 주세요.')
    return M, over


def fuse(parts, voxel, reach=0.07, passes=4, thin=0.5, many=120):
    """[(점 묶음, 찍은 횟수)]를 하나로. 점마다 둘레 reach 안의 점들이 이루는 면으로 옮겨서, 두 번 찍힌 면이 두 겹이 되지 않고 평균 자리에 모이게 한다"""
    q = np.concatenate([np.asarray(p.points) for p, _ in parts]); rgb = np.concatenate([np.asarray(p.colors) for p, _ in parts]); w = np.concatenate([np.full(len(p.points), float(n)) for p, n in parts])
    for _ in range(passes):
        tree = o3d.core.nns.NearestNeighborSearch(o3d.core.Tensor(q.astype(np.float32))); tree.hybrid_index(reach); new = q.copy()
        small, heavy = q.astype(np.float32), w.astype(np.float32)
        for i in range(0, len(q), 20000):
            own = small[i:i + 20000]; idx, _, n = tree.hybrid_search(o3d.core.Tensor(own), reach, many); idx, n = idx.numpy(), n.numpy().ravel(); off = idx < 0; k = heavy[idx]; k[off] = 0; W = k.sum(1); d = [small[idx, j] - own[:, None, j] for j in range(3)]; m = [(k * v).sum(1) / W for v in d]; C = np.empty((len(own), 3, 3))
            for x in range(3):
                for y in range(x, 3): C[:, x, y] = C[:, y, x] = (k * d[x] * d[y]).sum(1) / W - m[x] * m[y]
            mid = np.stack(m, 1); size, axis = np.linalg.eigh(C); flat = (n >= 8) & (size[:, 0] < size[:, 1] * thin); up = axis[:, :, 0]
            new[i:i + 20000] += np.where(flat, (mid * up).sum(1), 0)[:, None] * up
        q = new
    key = np.floor(q / voxel).astype(np.int64); key -= key.min(0); s = key.max(0) + 1; _, at = np.unique((key[:, 0] * s[1] + key[:, 1]) * s[2] + key[:, 2], return_inverse=True); at = at.ravel(); W = np.bincount(at, w)
    mean = lambda v: np.stack([np.bincount(at, w * v[:, j]) / W for j in range(3)], 1); return cloud(mean(q), np.clip(mean(rgb), 0, 1))


def merge(a, b, na=1, nb=1, voxel=0.02):
    """지금 방 a 에 지난 방 b 를 맞춰 합친다. (점, 색, 정보, 상자). info['parts_to'] 는 두 방을 합친 방의 자리로 옮기는 4x4 둘"""
    M, over = align(a, b); b = o3d.geometry.PointCloud(b); b.transform(M); t = o3d.geometry.KDTreeFlann(a); pick = np.random.default_rng(0).permutation(len(b.points))[:6000]; pa, ca, pb, cb = np.asarray(a.points), np.asarray(a.colors), np.asarray(b.points), np.asarray(b.colors); pair = []
    for i in pick:
        n, j, _ = t.search_hybrid_vector_3d(pb[i], NEAR, 1)
        if n: pair.append((i, j[0]))
    if len(pair) > 200: i, j = np.array(pair).T; b.colors = o3d.utility.Vector3dVector(np.clip(cb * np.clip(np.median(ca[j], 0) / np.maximum(np.median(cb[i], 0), 0.02), 0.6, 1.6), 0, 1))      # 날마다 다른 밝기를 지금 방에 맞춘다
    q, rgb, info, box = tidy(fuse([(a, na), (b, nb)], voxel), 'y', voxel=voxel, level=True, floor=0.0); info['overlap'] = round(float(over), 2); T = np.array(info['frame']); info['parts_to'] = [T, T @ M]; return q, rgb, info, box


def about(file):
    try: return json.loads((Path(file).parent / 'room.json').read_text(encoding='utf-8'))
    except (OSError, ValueError): return {}


def main(argv=None):
    a = argparse.ArgumentParser(description='같은 공간을 따로 찍은 두 방을 하나로 합쳐요'); a.add_argument('now'); a.add_argument('past'); a.add_argument('--out', default=OUT); a.add_argument('--sources', default='', help='합친 방들의 번호 (쉼표로)'); o = a.parse_args(argv)
    sys.stdout.reconfigure(encoding='utf-8'); sys.stderr.reconfigure(encoding='utf-8'); x, y = about(o.now), about(o.past)
    try: q, rgb, info, box = merge(load(o.now), load(o.past), len(x.get('sources', [0])), len(y.get('sources', [0])), x.get('voxel', 0.02))
    except Trouble as e: print(f'멈췄어요: {e}', file=sys.stderr); return 1
    Ta, Tb = info.pop('parts_to'); found = things.tidy_up(things.carry(things.load(Path(o.now).parent), Ta) + things.carry(things.load(Path(o.past).parent), Tb), box); info['frame'] = np.round(Ta @ np.array(x.get('frame', np.eye(4))), 6).tolist(); info['sources'] = [s for s in o.sources.split(',') if s]; save(q, rgb, info, box, o.out); things.save(found, Path(o.out)); s = info['size']
    print(f"합쳤어요: 두 방이 {info['overlap'] * 100:.0f}% 겹쳤어요\n방 크기: 가로 {s['w']:.2f}m, 세로 {s['d']:.2f}m, 높이 {s['h']:.2f}m\n캐릭터 자리: 둘레 {info['spot']['gap']:.2f}m 가 비어 있어요")
    for n in info['notes']: print('확인해 주세요:', n)
    return 0


if __name__ == '__main__': sys.exit(main())
