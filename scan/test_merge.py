"""따로 찍은 반쪽 방 두 개가 제자리에 이어지는지, 다른 방은 거절하는지, 두 겹이 된 벽이 하나로 모이는지 본다 (python -m pytest scan)"""
import numpy as np
import pytest

import merge as G
import tidy as T
from practice import TILT, YAW, practice


def half(seed, side, turn, size=(1, 1, 1), lift=0.0, light=1.0):
    """방의 한쪽만 찍은 하루치. 켠 방향(turn)과 밝기가 날마다 다르다"""
    p, _ = practice(seed); x = np.asarray(p.points) - [1.3, -0.7, 2.2]; t, y = np.radians([TILT, YAW]); A = np.array([[1, 0, 0], [0, np.cos(t), -np.sin(t)], [0, np.sin(t), np.cos(t)]]); B = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]])
    q, c = x @ (A @ B), np.asarray(p.colors); on = q[:, 0] * side < 0.7; q = q[on] * size; m = T.tidy(T.cloud(q @ G.spin(turn).T, np.clip(c[on] * light, 0, 1)), 'y', level=True); return T.cloud(m[0] + [0, lift, 0], m[1])


def test_반쪽씩_찍은_두_방이_이어져_온전한_방이_된다():
    a, b = half(1, 1, 20), half(51, -1, 200, lift=0.3, light=0.7); q, rgb, info, _ = G.merge(a, b); s = info['size']
    assert abs(s['w'] - 3.6) < 0.06 and abs(s['d'] - 2.9) < 0.06 and abs(s['h'] - 2.35) < 0.06, s      # 왼쪽 절반과 오른쪽 절반을 그대로 포개면 가로가 2.9m 쯤이 된다
    fill = lambda p: len(np.unique(np.floor(np.asarray(p) / 0.1).astype(int), axis=0)); assert fill(q) > max(fill(a.points), fill(b.points)) * 1.2      # 점의 수가 아니라 덮은 자리(10cm 칸)가 늘어야 한다


def test_크기가_다른_방은_합치지_않는다():
    with pytest.raises(T.Trouble): G.merge(half(1, 1, 20), half(52, -1, 70, size=(0.72, 1, 1.3)))


def test_두_겹이_된_벽은_많이_찍은_쪽에_가까운_한_겹이_된다():
    r = np.random.default_rng(0); wall = lambda z, n: T.cloud(np.c_[r.uniform(0, 1, (n, 2)), np.full(n, z)], np.full((n, 3), 0.5)); q = np.asarray(G.fuse([(wall(0.0, 2500), 3), (wall(0.03, 2500), 1)], 0.02).points); assert q[:, 2].std() < 0.003 and abs(np.median(q[:, 2]) - 0.0075) < 0.004
