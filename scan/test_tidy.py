"""다듬기 시험. python -m pytest scan (2분 반쯤)"""
import json

import numpy as np
import open3d as o3d
import pytest

import tidy as T
from practice import practice

AXES = {'y': np.eye(3), 'z': np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]]), '-y': np.diag([1, -1, -1])}


def near(info, truth, slack=0.02): return all(abs(info['size'][k] - truth[k]) < slack for k in 'wdh')


@pytest.mark.parametrize('up', AXES)
def test_기울고_뒤집힌_방을_바로_세운다(up):
    p, truth = practice(); q, rgb, info, box = T.tidy(T.cloud(np.asarray(p.points) @ AXES[up].T, p.colors)); part = {n['name']: q[n['start']:n['start'] + n['count']] for n in info['parts']}
    assert near(info, truth), info['size']; assert not info['notes']
    assert part['inside'][:, 1].mean() < truth['h'] * 0.4                       # 가구가 천장이 아니라 바닥 쪽에 있다
    assert np.abs(part['floor'][:, 1]).mean() < 0.012 and info['spot']['gap'] > 0.5
    assert q[:, 2].min() > box[2, 0] - 0.07 and len(q) == len(rgb) == info['points'] == sum(n['count'] for n in info['parts'])      # 창밖은 잘렸다


def test_바닥과_벽의_떨림이_줄어든다():
    p, _ = practice(noise=0.01); q, _, info, box = T.tidy(p); mid = (np.abs(q[:, 0]) < 1.0) & (np.abs(q[:, 2]) < 0.8) & (np.abs(q[:, 1]) < 0.05)
    assert info['rough_mm']['floor'] > 7 and np.percentile(np.abs(q[mid, 1]), 90) < 0.007      # 펴기 전에는 열에 하나가 16mm 넘게 떠 있다


def test_공중에_뜬_점을_지운다():
    p, truth = practice(); q, _, info, box = T.tidy(p); x, z = info['spot']['x'], info['spot']['z']
    empty = (np.hypot(q[:, 0] - x, q[:, 2] - z) < 0.5) & (q[:, 1] > 0.1) & (q[:, 1] < truth['h'] - 0.1); assert empty.sum() == 0      # 원래는 300개쯤 떠 있다


def test_줄자로_잰_천장_높이에_크기를_맞춘다():
    p, truth = practice(); p.scale(0.4, np.zeros(3)); _, _, info, _ = T.tidy(p); assert any('높이' in n for n in info['notes'])
    _, _, info, _ = T.tidy(p, ceiling=truth['h']); assert near(info, truth, 0.03) and not info['notes']


def test_색_얼룩_파일을_읽는다(tmp_path):
    p, truth = practice(); r = np.random.default_rng(0); i = r.choice(len(p.points), 90000, replace=False); x, c = np.asarray(p.points)[i], np.asarray(p.colors)[i]; n = len(x); f = lambda a: o3d.core.Tensor(np.asarray(a, np.float32))
    t = o3d.t.geometry.PointCloud(f(x)); t.point.f_dc = f((c - 0.5) / 0.28209479); t.point.scale = f(r.uniform(0.006, 0.02, (n, 3))); t.point.rot = f(np.tile([1, 0, 0, 0], (n, 1)))
    alpha = np.full((n, 1), 4.0); alpha[:5000] = -4; t.point.opacity = f(alpha)
    for kind in ('ply', 'spz'):
        file = tmp_path / f'room.{kind}'; assert o3d.t.io.write_point_cloud(str(file), t); back = T.load(file); assert len(back.points) > n - 5000
        assert np.abs(np.asarray(back.colors).mean(0) - c.mean(0)).max() < 0.03, kind
        _, _, info, _ = T.tidy(back); assert near(info, truth, 0.05), (kind, info['size'])


def test_폰_앱처럼_로그로_적힌_얼룩_크기를_바르게_읽는다(tmp_path):
    names = ['x', 'y', 'z', 'f_dc_0', 'f_dc_1', 'f_dc_2', 'opacity', 'scale_0', 'scale_1', 'scale_2', 'rot_0', 'rot_1', 'rot_2', 'rot_3']; n = 3000; a = np.zeros((n, 14), '<f4')
    a[:, :3] = np.random.default_rng(0).uniform(-2, 2, (n, 3)); a[:, 6] = 4; a[:, 7:10] = np.log([0.2, 0.05, 0.001]); a[:, 10:12] = np.sqrt(0.5)      # 가로 20cm, 세로 5cm 얼룩을 x 둘레로 90도 눕힌다
    (tmp_path / 's.ply').write_bytes(('ply\nformat binary_little_endian 1.0\nelement vertex %d\n' % n + ''.join(f'property float {k}\n' for k in names) + 'end_header\n').encode() + a.tobytes())
    x = np.asarray(T.load(tmp_path / 's.ply').points); per = len(x) // n; assert per > 10; off = np.abs(x.reshape(n, per, 3) - a[:, None, :3]).max((0, 1)); assert 0.15 < off[0] < 0.25 and off[1] < 0.002 and 0.03 < off[2] < 0.07


def test_면으로_된_파일을_읽는다(tmp_path):
    m = o3d.geometry.TriangleMesh.create_box(3, 2.4, 4); m.paint_uniform_color([0.8, 0.3, 0.2]); m.compute_vertex_normals()
    file = str(tmp_path / 'box.obj'); assert o3d.io.write_triangle_mesh(file, m); assert np.allclose(np.ptp(np.asarray(T.load(file).points), axis=0), [3, 2.4, 4], atol=0.02)
    broom = T.load(T.OUT.parents[1] / 'src/room/assets/broom.glb'); assert len(broom.points) > 1_000_000 and np.asarray(broom.colors).std(0).min() > 0.1      # 그림이 입혀진 파일은 색도 온다


def test_저장한_파일이_서로_맞고_잘못된_파일은_까닭을_말한다(tmp_path, capsys):
    p, _ = practice(); src = tmp_path / 'scan.ply'; o3d.io.write_point_cloud(str(src), p); assert T.main([str(src), '--out', str(tmp_path / 'out')]) == 0
    info = json.loads((tmp_path / 'out/room.json').read_text(encoding='utf-8')); back = o3d.t.io.read_point_cloud(str(tmp_path / 'out/room.ply')); assert len(back.point.positions) == info['points'] and back.point.colors.dtype == o3d.core.uint8
    assert (tmp_path / 'out/room.png').stat().st_size > 10000
    assert T.main([str(tmp_path / '없음.ply')]) == 1 and '파일이 없어요' in capsys.readouterr().err
    (tmp_path / 'a.las').write_bytes(b'x'); assert T.main([str(tmp_path / 'a.las')]) == 1 and 'PLY' in capsys.readouterr().err
