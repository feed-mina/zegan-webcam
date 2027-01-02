"""폰으로 찍은 방 파일을 3D 방 화면에 넣을 수 있게 다듬는다. 그래픽 카드 없이 CPU 로 돈다.

    python scan/tidy.py 내방.ply                  # 다듬어서 scan/out/ 에 저장
    python scan/tidy.py 내방.ply --ceiling 2.35   # 줄자로 잰 천장 높이(m)에 크기를 맞춘다
    python scan/tidy.py 내방.ply --up -y          # 위아래를 잘못 짐작했을 때 직접 알려 준다

하는 일: 읽기 → 떠다니는 점 지우기 → 바닥과 벽 찾기 → 바로 세우고 크기 맞추기 → 벽과 바닥 펴기 → 설 자리 찾기 → 저장
결과 좌표: 단위는 m, 바닥이 y=0, 방 가운데가 원점, y 가 위 (three.js 와 같다)
"""
import argparse, json, sys
from pathlib import Path

import numpy as np
import open3d as o3d

import things

OUT = Path(__file__).resolve().parent / 'out'
SPLATS, MESHES, CLOUDS = {'.spz', '.splat'}, {'.obj', '.glb', '.gltf', '.stl', '.fbx'}, {'.ply', '.pcd', '.xyz', '.xyzrgb', '.pts'}
SIDES = {'left': (0, -1), 'right': (0, 1), 'floor': (1, -1), 'ceiling': (1, 1), 'back': (2, -1), 'front': (2, 1)}
UPS = {s + a: (1 if s == '' else -1) * np.eye(3)[i] for i, a in enumerate('xyz') for s in ('', '-')}
SKIN = 0.08          # 벽에서 이만큼 안쪽까지를 벽에 붙은 점으로 본다 (m)
TALL = (2.0, 3.2)    # 집에서 흔한 천장 높이 (m)


class Trouble(Exception):
    """사용자가 고칠 수 있는 문제. 글을 그대로 보여 준다"""


# ---------- 읽기 ----------
def cloud(points, colors):
    p = o3d.geometry.PointCloud(o3d.utility.Vector3dVector(np.asarray(points, float)))
    p.colors = o3d.utility.Vector3dVector(np.clip(np.asarray(colors, float), 0, 1))
    return p


def from_splat(t, seed=0, most=3_000_000):
    """색 얼룩(가우시안) 파일을 점으로 바꾼다. 얼룩이 넓을수록 점을 여러 개 뿌려서 벽이 비지 않게 한다"""
    get = lambda k: t.point[k].numpy().astype(np.float64)
    xyz, rgb, alpha = get('positions'), 0.5 + 0.28209479 * get('f_dc').reshape(-1, 3), 1 / (1 + np.exp(-get('opacity').ravel()))
    size, q = get('scale'), get('rot')      # Open3D 는 얼룩 크기를 읽을 때 이미 m 단위로 풀어 준다 (지수를 또 씌우면 안 된다)
    room = np.ptp(np.percentile(xyz, [2, 98], axis=0), axis=0).max()
    keep = (alpha > 0.4) & (size.max(1) < room * 0.08) & np.isfinite(xyz).all(1)      # 흐린 얼룩과 지나치게 큰 얼룩은 허공의 뿌연 자국이다
    if keep.sum() < 1000: raise Trouble('읽을 만한 점이 거의 없어요. 폰 앱에서 다시 내보내 주세요.')
    xyz, rgb, size, q = xyz[keep], rgb[keep], size[keep], q[keep] / np.linalg.norm(q[keep], axis=1, keepdims=True)
    two = np.sort(size, axis=1); area = two[:, 1] * two[:, 2]
    n = np.clip(np.ceil(area / (room * 0.004) ** 2), 1, 60); n = np.maximum(1, n * min(1, most / n.sum())).astype(int)
    i, r = np.repeat(np.arange(len(xyz)), n), np.random.default_rng(seed)
    local = np.clip(r.standard_normal((len(i), 3)), -1.5, 1.5) * size[i] * 0.8; local[np.cumsum(n) - n] = 0      # 얼룩마다 첫 점은 한가운데
    w, v = q[i, :1], q[i, 1:]; c = np.cross(v, local)
    return cloud(xyz[i] + local + 2 * (w * c + np.cross(v, c)), rgb[i])


def from_mesh(path, n=1_500_000):
    """면으로 된 파일은 겉면에 점을 고르게 뿌린다"""
    parts = o3d.t.geometry.TriangleMesh.from_triangle_mesh_model(o3d.io.read_triangle_model(str(path)))
    parts = [m for m in (parts.values() if isinstance(parts, dict) else parts) if len(m.triangle.indices)]
    if not parts: raise Trouble('이 파일에서 모양을 찾지 못했어요. 폰 앱에서 PLY 로 내보내 주세요.')
    area = np.array([m.get_surface_area() for m in parts]); xyz, rgb = [], []
    for m, k in zip(parts, area / area.sum()):
        s = m.sample_points_uniformly(max(1, int(n * k))); p = s.point.positions.numpy(); xyz.append(p)
        c = s.point.colors.numpy().astype(float) if 'colors' in s.point else np.full(p.shape, 0.7); rgb.append(c / 255 if c.max() > 1.5 else c)
    return cloud(np.concatenate(xyz), np.concatenate(rgb))


def load(path):
    path = Path(path); kind = path.suffix.lower()
    if not path.exists(): raise Trouble(f'파일이 없어요: {path}')
    if kind not in SPLATS | MESHES | CLOUDS: raise Trouble(f'{kind or "이름 끝이 없는"} 파일은 읽지 못해요. 폰 앱에서 PLY 나 SPZ 로 내보내 주세요.')
    if kind in MESHES: return from_mesh(path)
    t = o3d.t.io.read_point_cloud(str(path))
    if t.is_empty(): raise Trouble('파일은 열렸는데 점이 없어요. 폰 앱에서 다시 내보내 주세요.')
    if 'f_dc' in t.point: return from_splat(t)
    xyz = t.point.positions.numpy(); ok = np.isfinite(xyz).all(1)
    c = t.point.colors.numpy().astype(float) if 'colors' in t.point else np.full(xyz.shape, 0.7)
    return cloud(xyz[ok], (c / 255 if c.max() > 1.5 else c)[ok])


# ---------- 떠다니는 점 지우기 ----------
def clean(p, unit):
    """둘레에 이웃이 없는 점, 방에서 떨어져 떠 있는 작은 덩어리를 지운다. unit 은 방 크기에 맞춘 점 간격"""
    p = p.voxel_down_sample(unit)
    p, _ = p.remove_statistical_outlier(20, 2.0)
    label = np.asarray(p.cluster_dbscan(unit * 3.5, 6)); count = np.bincount(label[label >= 0])
    if not len(count): raise Trouble('점이 너무 드문드문해서 방 모양을 찾지 못했어요. 더 천천히 다시 찍어 주세요.')
    return p.select_by_index(np.flatnonzero((label >= 0) & (count[label] >= max(50, len(p.points) * 0.004))))


# ---------- 위아래와 벽 방향 찾기 ----------
def planes(p, unit, most=10):
    """넓은 평면을 큰 것부터 찾는다: [(방향, 점 수)]"""
    o3d.utility.random.seed(7); rest, out = p, []
    for _ in range(most):
        if len(rest.points) < 500: break
        m, idx = rest.segment_plane(unit * 1.5, 3, 1500)
        if len(idx) < len(p.points) * 0.015: break
        out.append((np.array(m[:3]) / np.linalg.norm(m[:3]), len(idx))); rest = rest.select_by_index(idx, invert=True)
    return out


def snug(x, lo=0.5, hi=99.5): return np.percentile(x, lo), np.percentile(x, hi)


def guess_up(xyz, found):
    """위쪽을 짐작한다. 가구는 바닥에 모여 있고, 바닥은 천장보다 넓게 찍히고, 파일의 x 축이 위인 일은 드물다. (방향, 확신)"""
    axes = []
    for n, _ in found:                                                          # 서로 직각인 방향만 남긴다
        if all(abs(n @ a) < 0.2 for a in axes): axes.append(n)
    if len(axes) == 2: axes.append(np.cross(*axes))
    if not axes: raise Trouble('바닥이나 벽처럼 평평한 곳을 찾지 못했어요. 바닥과 벽이 넓게 나오게 다시 찍어 주세요.')
    axes = axes[:3]; span = [snug(xyz @ a) for a in axes]; inner = np.ones(len(xyz), bool)
    for a, (lo, hi) in zip(axes, span): h = xyz @ a; inner &= (h > lo + (hi - lo) * 0.06) & (h < hi - (hi - lo) * 0.06)
    if inner.sum() < 100: inner[:] = True
    score = []
    for a, (lo, hi) in zip(axes, span):
        h = (xyz @ a - lo) / (hi - lo); edge = 0.04; low, high = (h < edge).mean(), (h > 1 - edge).mean(); lean = 0.5 - h[inner].mean()
        plain = 0.6 * (hi - lo == min(t - b for b, t in span)) - 1.2 * (abs(a[0]) > 0.8)
        flat = min(low, high) * 3
        score += [(4 * lean + 2 * (low - high) + flat + plain, a), (-4 * lean - 2 * (low - high) + flat + plain, -a)]
    score.sort(key=lambda s: -s[0]); return score[0][1], score[0][0] - score[1][0]


def square(xyz, up, found, level=False):
    """바닥을 수평으로, 벽을 x 와 z 방향으로 돌리는 회전. 위쪽은 바닥과 천장 평면으로 정확히 다시 잰다.
    level 이면 up 이 중력으로 잰 것이라 2도 안에서만 고친다. 그러지 않으면 비스듬한 이불 같은 넓은 면을 바닥으로 알고 방을 통째로 기울인다"""
    flat = [(n if n @ up > 0 else -n, c) for n, c in found if abs(n @ up) > (np.cos(np.radians(2)) if level else 0.94)]
    y = sum((n * c for n, c in flat[:1]), np.zeros(3)) if flat else up; y = y / np.linalg.norm(y)
    side = [(n, c) for n, c in found if abs(n @ y) < 0.15]
    x = side[0][0] if side else np.eye(3)[int(np.argmin(np.abs(y)))]; x = x - (x @ y) * y; x /= np.linalg.norm(x); z = np.cross(x, y)
    R = np.stack([x, y, z])                                                     # 네 번 도는 각도(90도 배수)를 무시하고 벽 방향을 평균낸다
    if side:
        a = [np.arctan2(n @ z, n @ x) for n, _ in side]; c = np.array([k for _, k in side], float)
        near = [abs(((t + np.pi / 4) % (np.pi / 2)) - np.pi / 4) < 0.07 for t in a]; t = np.average([((t + np.pi / 4) % (np.pi / 2)) - np.pi / 4 for t, ok in zip(a, near) if ok], weights=c[near])
        R = np.array([[np.cos(t), 0, np.sin(t)], [0, 1, 0], [-np.sin(t), 0, np.cos(t)]]) @ R
    q = xyz @ R.T; (x0, x1), (z0, z1) = snug(q[:, 0]), snug(q[:, 2])
    return R if x1 - x0 >= z1 - z0 else np.array([[0, 0, 1], [0, 1, 0], [-1, 0, 0]]) @ R      # 긴 쪽을 x 로


def reach_of(q, k, unit):
    """k 방향으로 방이 어디까지인지. 그 자리를 가로지르는 줄의 1/3 넘게 점이 있는 데까지다. 창밖은 드문드문해서 빠진다"""
    b = 2 - k; step = unit * 4; lo, hi = q[:, [k, b]].min(0), snug(q[:, b], 1, 99); ij = np.c_[(q[:, k] - lo[0]) / step, (q[:, b] - hi[0]) / step].astype(int)
    n = int((hi[1] - hi[0]) / step) + 1; seen = np.zeros((ij[:, 0].max() + 1, n), bool); ok = (q[:, b] >= hi[0]) & (ij[:, 1] < n); seen[tuple(ij[ok].T)] = True
    full = np.flatnonzero(seen.mean(1) > 0.35); return (lo[0] + full[0] * step, lo[0] + (full[-1] + 1) * step) if len(full) else snug(q[:, k])


def find_floor(y, unit, enough=0.25, hint=None):
    """위를 보는 점들의 높이 y 에서 바닥 높이를 찾는다. 넓이가 enough(m²)는 되는 평평한 면 가운데 가장 낮은 것이다. 없으면 None.
    hint 는 핸드폰이 잰 바닥 높이다. 25cm 안에 면이 있으면 그 면을, 없으면 바닥이 안 찍힌 것이니 잰 높이를 그대로 쓴다"""
    step = 0.03; bins = np.arange(y.min() - step, y.max() + step * 2, step / 2); h, _ = np.histogram(y, bins); two = h[:-1] + h[1:]; wide = np.flatnonzero(two * unit ** 2 > enough)
    if hint is not None:
        wide = wide[np.abs(bins[wide] + step / 2 - hint) < 0.25]
        if not len(wide): return float(hint)
    if not len(wide): return None
    near = [i for i in (wide if hint is not None else range(wide[0], min(wide[0] + 5, len(two))))]; i = max(near, key=lambda j: two[j]); return float(np.median(y[(y >= bins[i]) & (y < bins[i + 2])]))      # 바로 위 6cm 안에서 가장 점이 많은 높이


def find_box(q, unit, level=False, hint=None):
    """여섯 면의 자리. 넓은 면이 있으면 그 자리(벽 있음), 없으면 방이 끝나는 자리(벽 없음)"""
    p = cloud(q, np.zeros_like(q)); p.estimate_normals(o3d.geometry.KDTreeSearchParamKNN(20)); n = np.abs(np.asarray(p.normals))
    ends = [reach_of(q, k, unit) if k != 1 else snug(q[:, 1]) for k in range(3)]; box, real = np.zeros((3, 2)), {}
    for name, (k, s) in SIDES.items():
        a, b = [i for i in range(3) if i != k]; lo, hi = ends[k]; face = np.ptp(ends[a]) * np.ptp(ends[b]) / unit ** 2
        v = q[n[:, k] > 0.85, k]; step = unit * 1.5; bins = np.arange(lo - step * 8, hi + step * 9, step); h, _ = np.histogram(v, bins)
        h = h + np.r_[h[1:], 0]; mid = (lo + hi) / 2; end = hi if s > 0 else lo; out = (bins[:-1] + step - mid) * s
        strong = np.flatnonzero((h > face * 0.2) & (out > (hi - lo) * 0.18))
        if not len(strong): strong = np.flatnonzero((h > face * 0.06) & (np.abs(bins[:-1] + step - end) < unit * 14))      # 커튼이나 가구에 많이 가린 벽
        real[name] = bool(len(strong))
        if real[name]:                                                          # 가장 바깥의 넓은 면
            i = strong[0] if s < 0 else strong[-1]; peak = max((j for j in strong if abs(j - i) <= 2), key=lambda j: h[j])
            near = v[(v >= bins[peak]) & (v <= bins[peak] + 2 * step)]; box[k, int(s > 0)] = np.median(near)
        else: box[k, int(s > 0)] = end
    if level:                                                                   # 점 간격이 unit 이라 점 하나가 unit² 쯤을 덮는다
        y = find_floor(q[n[:, 1] > 0.9, 1], unit, hint=hint) if (n[:, 1] > 0.9).sum() > 100 else hint; real['floor'] = y is not None
        if real['floor']: box[1, 0] = y
    return box, real


# ---------- 벽과 바닥 펴기 ----------
def settle(q, box, high=0.08):
    """거리가 어긋나 살짝 들린 바닥을 바닥 높이로 내린다. 그 자리에서 가장 낮고, 위를 보고, high(m) 보다 낮은 점만이라서 가구는 그대로다"""
    p = cloud(q, np.zeros_like(q)); p.estimate_normals(o3d.geometry.KDTreeSearchParamHybrid(0.08, 40)); up = np.abs(np.asarray(p.normals)[:, 1]) > 0.85
    ij = np.floor((q[:, [0, 2]] - q[:, [0, 2]].min(0)) / 0.05).astype(int); w = ij.max(0) + 1; cell = ij[:, 0] * w[1] + ij[:, 1]; low = np.full(w[0] * w[1], 9e9); np.minimum.at(low, cell, q[:, 1])
    q = q.copy(); y = box[1, 0]; on = up & (q[:, 1] > y - high) & (q[:, 1] < y + high) & (q[:, 1] < low[cell] + 0.04); q[on, 1] = y + (q[on, 1] - y) * 0.05; return q


def flatten(q, box, real, reach=0.03):
    """벽, 바닥, 천장에서 reach 안쪽의 점을 그 면에 붙인다. 벽이 조금 비뚤면 비뚤어진 그대로 편다. 나머지 점은 건드리지 않는다. (점, 면마다 들쭉날쭉한 정도, 면에 붙은 점인지)"""
    q = q.copy(); rough, on = {}, np.zeros(len(q), bool)
    for name, (k, s) in SIDES.items():
        if not real[name]: continue
        a, b = [i for i in range(3) if i != k]; at = box[k, int(s > 0)]; near = np.flatnonzero(np.abs(q[:, k] - at) < SKIN)
        A = np.c_[q[near][:, [a, b]], np.ones(len(near))]; fit, use = np.array([0, 0, at]), np.abs(q[near, k] - at) < reach
        for _ in range(4):
            fit = np.linalg.lstsq(A[use], q[near[use], k], rcond=None)[0]; off = q[near, k] - A @ fit; use = np.abs(off) < reach
        rough[name] = float(np.sqrt(np.mean(off[use] ** 2))); q[near[use], k] = A[use] @ fit; on[near[use]] = True
    return q, rough, on


def drop_lone(p, good, box, real, few=5, reach=0.1):
    """외딴 점을 지운다. good 은 보통 잣대로 남길 점의 번호다.
    한두 번만 비춘 벽과 바닥은 점이 드물어서, 허공에 뜬 점과 같은 잣대로 재면 진짜 벽까지 지워져 구멍이 난다.
    그래서 벽, 바닥, 천장에 붙은 점은 둘레 reach(m) 안에 그 면의 이웃이 few 개만 있어도 남긴다. 그만큼도 없으면 잘못 잰 점이다"""
    q = np.asarray(p.points); keep = np.zeros(len(q), bool); keep[np.asarray(good, int)] = True; on = flatten(q, box, real)[2]; rare = np.flatnonzero(on & ~keep)
    if len(rare):                                                               # 지워질 점만 다시 본다. 센 수에는 자기도 들어간다
        wall = o3d.core.nns.NearestNeighborSearch(o3d.core.Tensor(q[on])); wall.hybrid_index(reach)
        keep[rare[wall.hybrid_search(o3d.core.Tensor(q[rare]), reach, few + 1)[2].numpy().ravel() > few]] = True
    return p.select_by_index(np.flatnonzero(keep))


# ---------- 설 자리 찾기 ----------
def find_spot(q, box, cell=0.05):
    """바닥이 보이고, 사람 키 안에 걸리는 것이 없는 곳 중 가장 넓은 자리. (x, z, 둘레 여유 m)"""
    (x0, x1), (z0, z1) = box[0], box[2]; w, d = max(1, int((x1 - x0) / cell)), max(1, int((z1 - z0) / cell))
    ij = np.stack([(q[:, 0] - x0) / cell, (q[:, 2] - z0) / cell], 1).astype(int); ok = (ij >= 0).all(1) & (ij < [w, d]).all(1); ij, y = ij[ok], q[ok, 1]
    full, ground = np.zeros((w, d), int), np.zeros((w, d), int); body = (y > 0.1) & (y < 1.8)
    np.add.at(full, tuple(ij[body].T), 1); np.add.at(ground, tuple(ij[np.abs(y) < 0.05].T), 1)
    block, free = np.argwhere(full >= 3), np.argwhere((ground > 0) & (full < 3))
    if not len(free): return 0.0, 0.0, 0.0
    at = free + 0.5; gap = np.min([at[:, 0], w - at[:, 0], at[:, 1], d - at[:, 1]], axis=0) * cell
    for i in range(0, len(block), 500): gap = np.minimum(gap, np.sqrt(((at[:, None] - block[None, i:i + 500] - 0.5) ** 2).sum(-1)).min(1) * cell)
    seen = (ground > 0).astype(float); k = 8; pad = np.pad(seen, k).cumsum(0).cumsum(1); pad = np.pad(pad, ((1, 0), (1, 0))); m = 2 * k + 1; floor = (pad[m:, m:] - pad[:-m, m:] - pad[m:, :-m] + pad[:-m, :-m])[tuple(free.T)] / m ** 2      # 둘레 40cm 에서 바닥이 보인 비율. 안 찍힌 허공 옆은 피한다
    far = np.hypot(at[:, 0] - w / 2, at[:, 1] - d / 2) * cell; i = int(np.argmax(np.minimum(gap, 0.8) + floor * 0.8 - far * 0.05))      # 80cm 넘게 넓으면 가운데에 가까운 쪽
    return float(x0 + at[i, 0] * cell), float(z0 + at[i, 1] * cell), float(gap[i])


# ---------- 확인용 그림 ----------
def picture(q, rgb, box, spot, h=520, gap=16):
    """위에서 본 그림(천장 뺌)과 앞에서 본 그림(앞벽 뺌). 빨간 동그라미가 캐릭터 자리"""
    top = q[:, 1] < box[1, 1] - 0.25; face = q[:, 2] < box[2, 1] - 0.25; out = []
    for keep, a, b, depth, flip in ((top, 0, 2, 1, False), (face, 0, 1, 2, True)):
        p, c = q[keep], rgb[keep]; lo, hi = box[[a, b], 0] - 0.1, box[[a, b], 1] + 0.1; k = h / (hi[1] - lo[1]); w = int((hi[0] - lo[0]) * k)
        u, v = ((p[:, a] - lo[0]) * k).astype(int), ((p[:, b] - lo[1]) * k).astype(int); v = h - 1 - v if flip else v
        img, order = np.full((h, w, 3), 245, np.uint8), np.argsort(p[:, depth]); r = max(1, int(k * 0.014))
        for dx in range(-r, r + 1):
            for dy in range(-r, r + 1):
                x, y = u[order] + dx, v[order] + dy; ok = (x >= 0) & (x < w) & (y >= 0) & (y < h); img[y[ok], x[ok]] = (c[order][ok] * 255).astype(np.uint8)
        if not flip:
            yy, xx = np.mgrid[:h, :w]; far = np.hypot(xx - (spot[0] - lo[0]) * k, yy - (spot[1] - lo[1]) * k); img[(far < 0.24 * k) & (far > 0.17 * k)] = (220, 40, 40)
        out += [img, np.full((h, gap, 3), 255, np.uint8)]
    return np.ascontiguousarray(np.concatenate(out[:-1], axis=1))


# ---------- 전체 순서 ----------
def tidy(raw, up=None, ceiling=None, width=None, voxel=0.02, level=False, floor=None):
    """점 묶음을 다듬어 (점, 색, 정보)를 돌려준다. level 은 up 이 핸드폰이 중력으로 잰 방향이고 단위가 m 라는 뜻, floor 는 그때 핸드폰이 잰 바닥 높이(파일의 y)다"""
    xyz = np.asarray(raw.points); notes = []
    if len(xyz) < 5000: raise Trouble(f'점이 {len(xyz)}개뿐이라 방으로 다듬기에 모자라요.')
    room = np.ptp(np.percentile(xyz, [2, 98], axis=0), axis=0).max(); unit = room / 200
    small = clean(raw, unit); pts = np.asarray(small.points); found = planes(small, unit)
    sure = 9.0
    if up is None: up, sure = guess_up(pts, found)
    else: up = UPS[up]
    if sure < 0.35: notes.append('위아래가 확실하지 않아요. 그림을 보고 뒤집혔으면 --up 으로 알려 주세요.')
    R = square(pts, up, found, level); q = pts @ R.T; at = np.median(pts, axis=0); at[1] = floor or 0; box, real = find_box(q, unit, level, None if floor is None else float(R[1] @ at))
    size = np.ptp(box, axis=1)
    if ceiling and not real['ceiling']: notes.append('천장이 찍히지 않아서, 가장 높은 점을 천장으로 보고 크기를 맞췄어요.')
    k = ceiling / size[1] if ceiling else width / size[0] if width else 1.0; size = size * k
    if not (ceiling or width) and not TALL[0] <= size[1] <= TALL[1]: notes.append(f'방 높이가 {size[1]:.2f}m 로 나왔어요. 그림이 누워 있거나 뒤집혔으면 --up 으로, 그림은 맞는데 크기만 다르면 천장 높이를 재서 --ceiling 으로 알려 주세요.')
    for name, text in {'floor': '바닥이 넓게 찍히지 않았어요. 가장 낮은 점을 바닥으로 봤어요.'}.items():
        if not real[name]: notes.append(text)
    move = np.array([box[0].mean(), box[1, 0], box[2].mean()]); box = (box - move[:, None]) * k

    # 찾은 자리를 원본 점에 적용한다. 작게 줄인 점은 자리를 찾는 데만 쓴다
    q, rgb = (xyz @ R.T - move) * k, np.asarray(raw.colors); inside = np.ones(len(q), bool)
    for name, (a, s) in SIDES.items(): inside &= (q[:, a] - box[a, int(s > 0)]) * s < 0.06
    p = cloud(q[inside], rgb[inside]).voxel_down_sample(voxel / 2); good = np.asarray(p.remove_statistical_outlier(24, 2.0)[1], int)
    near = np.asarray(p.compute_point_cloud_distance(cloud((pts @ R.T - move) * k, np.zeros_like(pts)))); p = drop_lone(p, good[near[good] < max(voxel, unit * k) * 2.5], box, real)
    if level and real['floor']: p.points = o3d.utility.Vector3dVector(settle(np.asarray(p.points), box))
    flat, rough, _ = flatten(np.asarray(p.points), box, real); p = cloud(flat, p.colors).voxel_down_sample(voxel)
    p = drop_lone(p, p.remove_radius_outlier(7, voxel * 2.2)[1], box, real)     # 면에 붙지 않고 혼자 뜬 점을 마지막으로 지운다
    q, rgb = np.asarray(p.points), np.asarray(p.colors); x, z, gap = find_spot(q, box)
    if gap < 0.3: notes.append('캐릭터가 설 만큼 빈 바닥을 찾지 못했어요. 가장 나은 자리에 세웠어요.')

    # 벽마다 묶어서 저장하면, 화면에서 카메라를 가리는 벽만 숨길 수 있다
    part = np.zeros(len(q), int); names = ['inside', *SIDES]
    for i, name in reversed(list(enumerate(names))[1:]):
        a, s = SIDES[name]; part[(q[:, a] - box[a, int(s > 0)]) * s > -SKIN] = i
    order = np.argsort(part, kind='stable'); count = np.bincount(part, minlength=len(names)); start = np.cumsum(count) - count
    info = {
        'size': {'w': round(float(size[0]), 3), 'd': round(float(size[2]), 3), 'h': round(float(size[1]), 3)}, 'voxel': voxel, 'points': len(q),
        'spot': {'x': round(x, 3), 'z': round(z, 3), 'gap': round(gap, 2)},
        'parts': [{'name': n, 'start': int(s), 'count': int(c)} for n, s, c in zip(names, start, count) if c],
        'rough_mm': {n: round(v * 1000, 1) for n, v in rough.items()}, 'scale': round(float(k), 4), 'notes': notes,
        'frame': np.round(np.r_[np.c_[R * k, -move * k], [[0, 0, 0, 1]]], 6).tolist(),      # 처음 파일의 자리를 이 방의 자리로 옮기는 4x4. 저장한 영상의 카메라 자리도 이것으로 맞춘다
    }
    return q[order], rgb[order], info, box


def save(q, rgb, info, box, out=OUT):
    out = Path(out); out.mkdir(parents=True, exist_ok=True); t = o3d.t.geometry.PointCloud(o3d.core.Tensor(q.astype(np.float32)))
    t.point.colors = o3d.core.Tensor((rgb * 255).round().astype(np.uint8))
    if not o3d.t.io.write_point_cloud(str(out / 'room.ply'), t): raise Trouble(f'{out} 에 저장하지 못했어요.')
    (out / 'room.json').write_text(json.dumps(info, ensure_ascii=False, indent=1), encoding='utf-8')
    o3d.io.write_image(str(out / 'room.png'), o3d.geometry.Image(picture(q, rgb, box, (info['spot']['x'], info['spot']['z']))))


def main(argv=None):
    a = argparse.ArgumentParser(description='폰으로 찍은 방 파일을 3D 방 화면에 맞게 다듬어요')
    a.add_argument('file'); a.add_argument('--up', choices=UPS, help='파일에서 위쪽인 축. 빼면 짐작해요'); a.add_argument('--level', action='store_true', help='위쪽이 중력으로 잰 정확한 방향일 때 (내 방 찍기 화면)'); a.add_argument('--floor', type=float, help='핸드폰이 잰 바닥 높이 (파일의 y, m). --level 과 함께 써요'); a.add_argument('--out', default=OUT)
    size = a.add_mutually_exclusive_group(); size.add_argument('--ceiling', type=float, help='줄자로 잰 천장 높이 (m)'); size.add_argument('--width', type=float, help='줄자로 잰 긴 벽 길이 (m)')
    a.add_argument('--voxel', type=float, default=0.02, help='점 간격 (m). 작을수록 또렷하고 무거워요'); o = a.parse_args(argv)
    sys.stdout.reconfigure(encoding='utf-8'); sys.stderr.reconfigure(encoding='utf-8')
    for k in ('ceiling', 'width', 'voxel'):
        if getattr(o, k) is not None and not 0.004 < getattr(o, k) < 50: a.error(f'--{k} 는 미터로 적어 주세요 (예: 2.4)')
    try:
        raw = load(o.file); print(f'읽었어요: 점 {len(raw.points):,}개'); q, rgb, info, box = tidy(raw, o.up, o.ceiling, o.width, o.voxel, o.level and bool(o.up), o.floor); save(q, rgb, info, box, o.out); found = things.guess(things.read(o.file), q, rgb, info, box); things.save(found, Path(o.out))
    except Trouble as e: print(f'멈췄어요: {e}', file=sys.stderr); return 1
    s, t = info['size'], info['spot']
    print(f"다듬었어요: 점 {info['points']:,}개\n방 크기: 가로 {s['w']:.2f}m, 세로 {s['d']:.2f}m, 높이 {s['h']:.2f}m\n캐릭터 자리: 둘레 {t['gap']:.2f}m 가 비어 있어요")
    if found: print(f'찾은 가구: {len(found)}개')
    for n in info['notes']: print('확인해 주세요:', n)
    print(f'그림으로 확인: {Path(o.out) / "room.png"}\n화면으로 보기: npm run room 을 켜고 "내 방"을 누르세요'); return 0


if __name__ == '__main__': sys.exit(main())
