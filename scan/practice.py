"""연습용 방 스캔을 만든다. 진짜 스캔처럼 기울고, 떨리고, 구멍 나고, 떠다니는 점이 있다. 정답을 알고 있어서 tidy.py 를 재어 볼 수 있다.

    python scan/practice.py            # scan/out/practice.ply
"""
from pathlib import Path

import numpy as np
import open3d as o3d

from tidy import OUT, cloud

W, D, H = 3.6, 2.9, 2.35      # 정답: 가로, 세로, 높이 (m)
TILT, YAW = 4.0, 23.0         # 일부러 기울인 각도와 돌린 각도 (도)
SHIFT = np.array([1.3, -0.7, 2.2])      # 일부러 옮긴 거리 (m)


def panel(r, n, lo, hi, color, grain=0.03):
    p = r.uniform(lo, hi, (n, 3)); return p, np.clip(np.array(color) + r.normal(0, grain, (n, 1)), 0, 1)


def block(r, x, y, z, w, h, d, color, dense=9000):
    """가구 상자 하나. 바닥에 닿은 면은 찍히지 않는다"""
    lo, hi, out = np.array([x, y, z]), np.array([x + w, y + h, z + d]), []
    for k in range(3):
        for at in (lo[k], hi[k]):
            if k == 1 and at == y and y < 0.05: continue
            a, b = lo.copy(), hi.copy(); a[k] = b[k] = at; area = np.prod(np.delete(hi - lo, k)); out.append(panel(r, max(30, int(area * dense)), a, b, color))
    return out


def turned():
    """일부러 기울이고 돌린 회전. 바로 선 방의 점 p 는 파일에서 p @ turned().T + SHIFT 에 있다"""
    t, y = np.radians([TILT, YAW]); return np.array([[1, 0, 0], [0, np.cos(t), -np.sin(t)], [0, np.sin(t), np.cos(t)]]) @ np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]])


def practice(seed=1, noise=0.006, mess=True):
    """(점 묶음, 정답). 점은 y 가 위인 파일처럼 나오되 기울고 돌아가 있다. mess 를 끄면 구멍도 떠다니는 점도 없이 진짜 면만 나온다"""
    r = np.random.default_rng(seed); x, z = W / 2, D / 2; n = 9000; parts = []
    parts.append(panel(r, int(W * D * n), [-x, 0, -z], [x, 0, z], (0.66, 0.47, 0.30)))
    parts.append(panel(r, int(W * D * n * 0.35), [-x, H, -z], [x, H, z], (0.93, 0.92, 0.89)))          # 천장은 덜 찍힌다
    for a, b, c in (([-x, 0, -z], [x, H, -z], (0.86, 0.83, 0.76)), ([-x, 0, z], [x, H, z], (0.85, 0.82, 0.76)), ([-x, 0, -z], [-x, H, z], (0.80, 0.84, 0.83)), ([x, 0, -z], [x, H, z], (0.82, 0.84, 0.83))):
        parts.append(panel(r, int(np.prod([v for v in np.subtract(b, a) if v]) * n), a, b, c))
    parts += block(r, -x, 0, -z, 1.1, 0.45, 2.0, (0.35, 0.47, 0.66)) + block(r, -x + 0.15, 0.45, -z + 0.1, 0.8, 0.12, 0.4, (0.95, 0.95, 0.93))      # 침대와 베개
    parts += block(r, 0.35, 0.70, -z, 1.2, 0.04, 0.6, (0.55, 0.36, 0.20)) + block(r, 0.38, 0, -z + 0.03, 0.05, 0.7, 0.5, (0.3, 0.2, 0.12)) + block(r, 1.46, 0, -z + 0.03, 0.05, 0.7, 0.5, (0.3, 0.2, 0.12))
    parts += block(r, 0.65, 0.78, -z + 0.12, 0.6, 0.36, 0.04, (0.08, 0.08, 0.10)) + block(r, x - 0.35, 0, 0.2, 0.33, 1.8, 0.8, (0.62, 0.42, 0.25))    # 모니터와 책장
    p, c = np.concatenate([a for a, _ in parts]), np.concatenate([b for _, b in parts])
    if not mess: return cloud((p + r.normal(0, noise, p.shape)) @ turned().T + SHIFT, c), {'w': W, 'd': D, 'h': H, 'noise_mm': noise * 1000}
    hole = np.zeros(len(p), bool)                                                # 창문(뚫려 있음)과 카메라가 못 본 구멍
    hole |= (np.abs(p[:, 2] + z) < 1e-6) & (np.abs(p[:, 0] + 0.2) < 0.45) & (p[:, 1] > 1.1) & (p[:, 1] < 2.0)
    for _ in range(12): hole |= np.linalg.norm(p - p[r.integers(len(p))], axis=1) < r.uniform(0.08, 0.2)
    p, c = p[~hole] + r.normal(0, noise, (int((~hole).sum()), 3)), c[~hole]
    far = np.c_[r.uniform(-2.5, 2, 9000), r.uniform(-0.5, 3, 9000), r.uniform(-z - 4, -z - 0.5, 9000)]; dust = r.uniform([-x, 0, -z], [x, H, z], (4000, 3))      # 창밖 풍경, 떠다니는 점
    p, c = np.concatenate([p, far, dust]), np.concatenate([c, r.uniform(0.3, 0.8, (9000, 3)), r.uniform(0, 1, (4000, 3))])
    return cloud(p @ turned().T + SHIFT, c), {'w': W, 'd': D, 'h': H, 'noise_mm': noise * 1000}


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True); p, truth = practice(); o3d.io.write_point_cloud(str(OUT / 'practice.ply'), p); print(f"{OUT / 'practice.ply'}: 점 {len(p.points):,}개, 정답 {truth}")
