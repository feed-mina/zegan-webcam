"""핸드폰이 적어 보낸 물건 자리가 찍힌 점에 맞는 가구 상자가 되는지, 방을 돌리고 합쳐도 따라가는지 본다 (python -m pytest scan)"""
import numpy as np
import open3d as o3d

import things as F
import tidy as T
from merge import spin
from practice import practice


def read(tmp_path, *lines):
    f = tmp_path / 'a.ply'; f.write_bytes(b'ply\nformat binary_little_endian 1.0\n' + b''.join(b'comment thing ' + t + b'\n' for t in lines) + b'element vertex 0\nend_header\n'); return F.read(f)


def test_머리말의_물건을_읽고_잘못된_줄은_건너뛴다(tmp_path):
    got = read(tmp_path, b'{"kind":"bed","x":1,"y":0.5,"z":-2}', b'{"kind":"bomb","x":1,"y":0,"z":0}', b'{"kind":"bed","x":NaN,"y":0,"z":0}', b'{"kind":"bed"', b'[1]'); assert len(got) == 1 and got[0]['kind'] == 'bed' and list(got[0]['at']) == [1, 0.5, -2]
    (tmp_path / 'b.obj').write_text('v 0 0 0'); assert F.read(tmp_path / 'b.obj') == [] and F.read(tmp_path / '없음') == []


def test_대강의_가운데에서_시작해_침대의_자리와_크기를_잰다():
    p, _ = practice(); q, rgb, info, box = T.tidy(p, 'y'); M = np.array(info['frame']); blue = np.abs(rgb - [0.35, 0.47, 0.66]).max(1) < 0.12; lo, hi = np.percentile(q[blue], [1, 99], axis=0); mid = (lo + hi) / 2
    raw = np.linalg.inv(M) @ [mid[0] + 0.25, 0.4, mid[2] - 0.2, 1]; t, = F.guess([{'kind': 'bed', 'at': raw[:3]}], q, rgb, info, box)      # 핸드폰의 짐작은 20~30cm 어긋난다
    assert np.hypot(t['x'] - mid[0], t['z'] - mid[2]) < 0.15, t; assert abs(t['w'] - 1.1) < 0.15 and abs(t['d'] - 2.0) < 0.2 and 0.4 < t['h'] < 0.65, t
    front = np.array([np.sin(t['turn']), np.cos(t['turn'])]); head = np.array([t['x'], t['z']]) - front * t['d'] / 2; gap = min(abs(head[0] - box[0]).min(), abs(head[1] - box[2]).min()); assert gap < 0.15, (t, box)      # 머리맡이 벽 쪽이다
    r, g, b = (int(t['color'][i:i + 2], 16) for i in (1, 3, 5)); assert b > g > r and t['by'] == 'guess'


def test_방이_돌고_옮겨져도_가구의_자리와_방향이_따라간다():
    M = np.eye(4); M[:3, :3] = spin(90); M[:3, 3] = [1, 0, 0]; a = {'id': 'a', 'kind': 'bed', 'x': 1.0, 'y': 0.0, 'z': 0.0, 'w': 1, 'd': 2, 'h': 0.5, 'turn': 0.0, 'color': None, 'by': 'hand'}; t, = F.carry([a], M)
    assert np.allclose([t['x'], t['z']], [1, -1]) and np.isclose(t['turn'], np.pi / 2)      # three.js 의 rotation.y 와 같은 방향


def test_합칠_때_같은_가구는_하나만_남고_직접_표시한_것이_먼저다():
    t = lambda id, kind, x, by, y=0.0: {'id': id, 'kind': kind, 'x': x, 'y': y, 'z': 0.0, 'w': 1.0, 'd': 2.0, 'h': 0.5, 'turn': 0.0, 'color': None, 'by': by}; box = np.array([[-2, 2], [0, 2.4], [-2, 2]])
    out = F.tidy_up([t('a', 'bed', 0, 'guess'), t('a', 'bed', 0.2, 'hand'), t('a', 'desk', 1.5, 'hand'), t('c', 'bed', 9, 'hand')], box); assert [(o['kind'], o['x'], o['by']) for o in out] == [('bed', 0.2, 'hand'), ('desk', 1.5, 'hand')] and len({o['id'] for o in out}) == 2
