"""다듬기 시험. python -m pytest scan (2분 반쯤)"""
import json

import numpy as np
import open3d as o3d
import pytest

import tidy as T
from practice import SHIFT, TILT, YAW, practice, turned

AXES = {'y': np.eye(3), 'z': np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]]), '-y': np.diag([1, -1, -1])}


def near(info, truth, slack=0.02): return all(abs(info['size'][k] - truth[k]) < slack for k in 'wdh')


def apart(a, b): return np.asarray(T.cloud(a, np.zeros_like(a)).compute_point_cloud_distance(T.cloud(b, np.zeros_like(b))))      # a 의 점마다 가장 가까운 b 까지의 거리 (m)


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
    F = np.array(info['frame']); real = np.asarray(practice(noise=0, mess=False)[0].points) @ F[:3, :3].T + F[:3, 3]; assert (apart(q, real) > 0.04).sum() == 0      # 방 어디에도 진짜 면에서 4cm 넘게 떨어진 점이 없다
    s = ((q - F[:3, 3]) @ F[:3, :3] - SHIFT) @ turned(); window = (np.abs(s[:, 2] + truth['d'] / 2) < 0.06) & (np.abs(s[:, 0] + 0.2) < 0.4) & (np.abs(s[:, 1] - 1.55) < 0.4); assert window.sum() < 3      # 뚫린 창문 자리의 먼지를 벽으로 알고 남기지 않는다


def test_한두_번만_비춘_비뚤어진_벽과_바닥도_남긴다():
    """앞벽의 오른쪽 절반과 그 앞 바닥은 점이 둘레 10cm 에 30개쯤뿐이다. 허공의 점과 같은 잣대로 재면 진짜 벽이 지워져 구멍이 난다. 핸드폰은 떠다니는 점을 미리 걸러 보내서, 먼지가 없을 때 더 까다롭다"""
    p, truth = practice(mess=False); q, c, r = (np.asarray(p.points) - SHIFT) @ turned(), np.asarray(p.colors), np.random.default_rng(3); wall = np.abs(q[:, 2] - truth['d'] / 2) < 0.03
    thin = (q[:, 0] > 0) & (wall | ((np.abs(q[:, 1]) < 0.03) & (q[:, 2] > 1.05))); q[wall, 2] += np.tan(np.radians(1.5)) * q[wall, 0]; keep = ~thin | (r.random(len(q)) < 0.1); q = q[keep] @ turned().T + SHIFT; thin = thin[keep]
    got, _, info, _ = T.tidy(T.cloud(q, c[keep]), 'y'); F = np.array(info['frame']); gone = apart(q[thin] @ F[:3, :3].T + F[:3, 3], got) > 0.03; assert near(info, truth, 0.05), info['size']; assert gone.mean() < 0.05, gone.mean()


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
    face = T.load(T.OUT.parents[1] / 'src/soft/chick-face.glb'); assert len(face.points) > 1_000_000 and np.asarray(face.colors).std(0).min() > 0.1      # 그림이 입혀진 파일은 색도 온다


def test_저장한_파일이_서로_맞고_잘못된_파일은_까닭을_말한다(tmp_path, capsys):
    p, _ = practice(); src = tmp_path / 'scan.ply'; o3d.io.write_point_cloud(str(src), p); assert T.main([str(src), '--out', str(tmp_path / 'out')]) == 0
    info = json.loads((tmp_path / 'out/room.json').read_text(encoding='utf-8')); back = o3d.t.io.read_point_cloud(str(tmp_path / 'out/room.ply')); assert len(back.point.positions) == info['points'] and back.point.colors.dtype == o3d.core.uint8
    assert (tmp_path / 'out/room.png').stat().st_size > 10000
    assert T.main([str(tmp_path / '없음.ply')]) == 1 and '파일이 없어요' in capsys.readouterr().err
    (tmp_path / 'a.las').write_bytes(b'x'); assert T.main([str(tmp_path / 'a.las')]) == 1 and 'PLY' in capsys.readouterr().err


def phone_room(slope, seen, bow=0.0):
    """핸드폰으로 찍은 것처럼 위아래는 정확하지만, 바닥은 seen 만큼만 보이고 큰 이불이 slope 도 비스듬한 방. bow 는 바닥이 휘어 올라간 높이"""
    p, truth = practice(); x = np.asarray(p.points) - [1.3, -0.7, 2.2]; t, y = np.radians([TILT, YAW]); A = np.array([[1, 0, 0], [0, np.cos(t), -np.sin(t)], [0, np.sin(t), np.cos(t)]]); B = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]])
    q, c = x @ (A @ B), np.asarray(p.colors); r = np.random.default_rng(2); floor = np.abs(q[:, 1]) < 0.03; bed = (q[:, 0] < -0.65) & (q[:, 1] < 0.65) & (q[:, 2] < 0.6)
    keep = ~bed & (~floor | ((q[:, 0] > 0.1 - 2 * (seen == 1)) & (q[:, 0] < 0.1 + 3.4 * seen))); q, c = q[keep], c[keep]; on = np.abs(q[:, 1]) < 0.03; q[on, 1] += bow * np.clip((q[on, 0] + 0.3) / 2.1, 0, 1) ** 2
    n = 60000; b = np.c_[r.uniform(-1.8, 0, n), r.normal(0.57, 0.008, n), r.uniform(-1.45, 0.9, n)]; b[:, 1] -= np.tan(np.radians(slope)) * (b[:, 0] + 1.8)
    return T.cloud(np.r_[q, b] @ B.T, np.r_[c, np.tile([0.35, 0.47, 0.66], (n, 1))]), truth


@pytest.mark.parametrize('slope, seen, bow', [(8, 0.15, 0), (0, 0.15, 0), (16, 0.3, 0), (5, 1, 0.07)])
def test_이불이_비스듬하거나_바닥이_조금만_보여도_바닥이_들리지_않는다(slope, seen, bow):
    p, truth = phone_room(slope, seen, bow); q, rgb, info, _ = T.tidy(p, 'y', level=True); assert near(info, truth, 0.03), info['size']
    wood = (np.abs(rgb - [0.66, 0.47, 0.30]).max(1) < 0.12) & (q[:, 1] < 0.3) & (q[:, 0] < 1.3); assert abs(np.median(q[wood, 1])) < 0.01
    s = info['spot']; assert (np.hypot(q[wood, 0] - s['x'], q[wood, 2] - s['z']) < 0.4).sum() > 300      # 캐릭터 발밑에 바닥이 있다


def test_바닥이_아예_안_찍히면_알려_준다():
    y = np.random.default_rng(0).uniform(0, 2, 5000); assert T.find_floor(y, 0.02) is None; assert abs(T.find_floor(np.r_[y, np.full(900, 0.01), np.full(5000, 0.5)], 0.02) - 0.01) < 0.01      # 더 넓은 침대보다 낮은 바닥을 고른다
    bed = np.full(5000, 0.5); assert abs(T.find_floor(bed, 0.02) - 0.5) < 0.01 and T.find_floor(bed, 0.02, hint=0.03) == 0.03      # 침대만 찍혔으면 핸드폰이 잰 바닥을 쓴다
    assert abs(T.find_floor(np.r_[np.full(5000, -0.6), np.full(5000, 0.01), bed], 0.02, hint=0.05) - 0.01) < 0.01                  # 잘못 잰 넓은 점이 바닥 아래에 있어도 잰 높이 둘레에서 찾는다


def test_바닥_아래로_잘못_잰_점이_있어도_방이_높아지지_않는다():
    """진짜 방에서 나온 문제. 번들거리는 바닥에서 거리가 길게 나와 바닥 아래로 꺼진 웅덩이가 생긴다"""
    p, truth = phone_room(0, 0.3); q, c = np.asarray(p.points), np.asarray(p.colors); r = np.random.default_rng(4); n = 9000; a = r.uniform(0, 2 * np.pi, n); d = 0.22 * np.sqrt(r.uniform(0, 1, n))
    pit = np.c_[0.6 + d * np.cos(a), -0.6 * (1 - (d / 0.22) ** 2), 0.3 + d * np.sin(a)]; y = np.radians(YAW); B = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]])
    _, _, info, _ = T.tidy(T.cloud(np.r_[q, pit @ B.T], np.r_[c, np.full((n, 3), 0.5)]), 'y', level=True); assert abs(info['size']['h'] - truth['h']) < 0.05, info['size']
