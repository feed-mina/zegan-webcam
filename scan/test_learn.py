"""찍은 영상이 사진과 자리의 짝이 맞는 학습 재료가 되는지 본다 (python -m pytest scan, pip install av 가 있어야 한다)"""
import gzip, io, json, zipfile

import numpy as np
import open3d as o3d
import pytest

av = pytest.importorskip('av')
import learn as L
import tidy as T

W, H, X, Y, Z = 180, 320, 2.0, 2.4, 1.6                      # 사진 크기(칸)와 방의 반폭, 높이, 반깊이(m)
PROJ = np.zeros((4, 4)); PROJ[0, 0], PROJ[1, 1], PROJ[0, 2], PROJ[1, 2], PROJ[2, 2], PROJ[2, 3], PROJ[3, 2] = 2.2, 2.2 * W / H, 0.06, -0.04, -1.0002, -0.02, -1      # 렌즈의 가운데가 사진 가운데에서 조금 비켜나 있다
WALLS = np.array([[200, 60, 60], [60, 160, 60], [150, 110, 70], [235, 235, 235], [70, 90, 190], [200, 170, 50]])      # 왼쪽, 오른쪽, 바닥, 천장, 뒤, 앞 벽의 색
MARKS = np.array([[a, y + 0.1 * (i % 3), b] for i, (a, b) in enumerate([(x, s * Z) for s in (-1, 1) for x in np.linspace(-1.6, 1.6, 7)] + [(s * X, z) for s in (-1, 1) for z in np.linspace(-1.2, 1.2, 5)]) for y in (0.5, 1.1, 1.7)])      # 벽에 붙인 흰 점들의 자리


def poses(n, whirl=()):
    """방 가운데에서 조금씩 걸으며 도는 길. 그림 한 장마다 2~3도씩이고, whirl 번호에서는 여덟 배로 빨리 돈다"""
    out, a = [], 0
    for i in range(n):
        a += 0.32 if i in whirl else 0.04; t = 0.25 * np.sin(i * 0.08); c, s, p, q = np.cos(a), np.sin(a), np.cos(t), np.sin(t); M = np.eye(4); M[:3, :3] = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]) @ np.array([[1, 0, 0], [0, p, -q], [0, q, p]]); M[:3, 3] = [0.3 * s, 1.3 + 0.05 * q, 0.3 * c]; out.append(M)
    return np.array(out)


def spot(M, p):
    """세상 자리가 사진의 어느 칸에 오는지. 그래픽에서 쓰는 4x4 곱셈을 그대로 해서, learn.py 의 셈과 따로 구한다"""
    q = np.c_[p, np.ones(len(p))] @ (PROJ @ np.linalg.inv(M)).T; n = q[:, :3] / q[:, 3:]; return np.c_[(n[:, 0] + 1) / 2 * W, (1 - n[:, 1]) / 2 * H], q[:, 3]


def scene(M, w, h):
    """그 자리에서 본 벽의 번호와 거리(카메라 앞쪽으로 잰 m)"""
    y, x = np.mgrid[:h, :w] + 0.5; n = np.stack([2 * x / w - 1, 1 - 2 * y / h], -1); d = np.stack([(n[..., 0] + PROJ[0, 2]) / PROJ[0, 0], (n[..., 1] + PROJ[1, 2]) / PROJ[1, 1], -np.ones_like(x)], -1) @ M[:3, :3].T; o = M[:3, 3]
    with np.errstate(divide='ignore'): t = np.stack([(e - o[k]) / d[..., k] for k, e in ((0, -X), (0, X), (1, 0), (1, Y), (2, -Z), (2, Z))], -1)
    t[~(t > 1e-6)] = np.inf; return t.argmin(-1), t.min(-1)


def photo(M, soft=0):
    """벽마다 색이 다르고 흰 점이 붙은 방의 사진. soft 는 옆으로 번진 칸 수"""
    a = WALLS[scene(M, W, H)[0]] * 0.55; y, x = np.mgrid[:H, :W] + 0.5; at, far = spot(M, MARKS)
    for (u, v), z in zip(at, far):
        if z > 0.1 and -20 < u < W + 20 and -20 < v < H + 20: a += (255 - a) * np.exp(-((x - u) ** 2 + (y - v) ** 2) / 18)[..., None]
    if soft: a = np.stack([np.roll(a, k, 1) for k in range(-soft, soft + 1)]).mean(0)
    return a.round().astype(np.uint8)


def film(pics, ms):
    """src/phone/film.js 가 쓰는 도구처럼, 시각을 1/15초 단위로 적은 mp4"""
    f = io.BytesIO()
    with av.open(f, 'w', 'mp4', options={'video_track_timescale': '15'}) as v:
        s = v.add_stream('libx264', rate=15, options={'crf': '12', 'bf': '0', 'preset': 'veryfast'}); c = s.codec_context; c.width, c.height, c.pix_fmt = W, H, 'yuv420p'; last = -1
        for a, t in zip(pics, ms): p = av.VideoFrame.from_ndarray(a, 'rgb24'); last = p.pts = max(last + 1, round((t - ms[0]) * 0.015)); v.mux(s.encode(p))
        v.mux(s.encode())
    return f.getvalue()


def shoot(folder, n=90, flip=False, drop=(), soft=lambda i: 0, split=60, name='{}', whirl=(), rough=0):
    """한 번 찍은 것을 통째로 만든다. drop 은 영상에서 빠진 그림의 번호, split 은 영상 하나에 담는 그림 수, rough 는 거리의 떨림 (0.01 이면 1%)"""
    M, r = poses(n, whirl), np.random.default_rng(1); ms = np.cumsum(r.choice([67, 67, 67, 100], n)).astype(float) + 40; flat = lambda m: [round(float(v), 5) for v in m.T.ravel()]; lens = flat(PROJ)
    pics = {i: photo(M[i], soft(i))[:: -1 if flip else 1] for i in range(n) if i not in drop}; parts = [range(a, min(a + split, n)) for a in range(0, n, split)]; files = {}
    for k, part in enumerate(parts): have = [i for i in part if i in pics]; files[f'video-{k + 1}.mp4'] = film([pics[i] for i in have], ms[have])
    some = list(range(0, n, 3)); files['depth-1.bin.gz'] = gzip.compress(np.stack([(scene(M[i], 60, 80)[1] * 1000 * (1 + rough * r.normal(size=(80, 60)))).round().astype('<u2') for i in some]).tobytes())
    about = {'version': 1, 'place': '원룸', 'when': '20270102-103000', 'flip': flip, 'films': [{'name': f'video-{k + 1}', 'frames': len(p), 'saved': True} for k, p in enumerate(parts)], 'lenses': [lens], 'frames': [[k, i - p[0], int(ms[i]), 0, flat(M[i])] for k, p in enumerate(parts) for i in p], 'depths': [{'name': 'depth-1', 'w': 60, 'h': 80, 'frames': [[int(ms[i]) + 5, 0, flat(M[i])] for i in some]}]}
    files['frames.json.gz'] = gzip.compress(json.dumps(about).encode()); folder.mkdir(parents=True, exist_ok=True)
    for k, b in files.items(): (folder / name.format(k)).write_bytes(b)
    return M


def brush(out):
    """transforms.json 을 Brush 0.3.0 이 읽는 순서 그대로 읽는다: [(사진, 세상 자리를 칸으로 바꾸는 함수)]. 카메라의 y 와 z 를 뒤집어 아래쪽과 앞쪽을 + 로 쓴다"""
    got = []
    for f in json.loads((out / 'transforms.json').read_text(encoding='utf-8'))['frames']:
        A = np.array(f['transform_matrix']); A[:, 1] *= -1; A[:, 2] *= -1; R, t = A[:3, :3], A[:3, 3]
        def to(p, R=R, t=t, f=f): q = (p - t) @ R; return np.c_[q[:, 0] / q[:, 2] * f['fl_x'] + f['cx'], q[:, 1] / q[:, 2] * f['fl_y'] + f['cy']], q[:, 2]
        got.append((f['file_path'], np.asarray(o3d.io.read_image(str(out / f['file_path']))).astype(float), to))
    return got


def off_marks(out):
    """사진마다 흰 점이 계산한 자리에서 몇 칸 벗어나 있는지. 그 둘레에 흰 점이 없으면 99"""
    off = []
    for _, a, to in brush(out):
        at, far = to(MARKS)
        for (u, v), z in zip(at, far):
            if not (z > 0.3 and 12 < u < W - 12 and 12 < v < H - 12): continue
            x0, y0 = int(u) - 9, int(v) - 9; b = a[y0:y0 + 19, x0:x0 + 19].min(-1); b = np.clip(b - np.median(b) - 40, 0, None)      # 흰 점은 세 색이 모두 밝다
            y, x = np.mgrid[:19, :19] + 0.5; off.append(np.hypot((b * x).sum() / b.sum() + x0 - u, (b * y).sum() / b.sum() + y0 - v) if b.sum() > 0 else 99)
    return np.array(off)


@pytest.mark.parametrize('flip, drop', [(False, ()), (True, ()), (False, (7, 8, 30, 41, 66, 89))])
def test_고른_사진마다_찍은_자리와_짝이_맞는다(tmp_path, flip, drop):
    """영상이 위아래로 뒤집혀 있어도, 핸드폰이 바빠서 그림 몇 장을 빠뜨렸어도 맞아야 한다"""
    M = shoot(tmp_path / 'in', flip=flip, drop=drop); out, info = L.make(tmp_path / 'in', tmp_path / 'out', photos=40); off = off_marks(out); assert max(np.abs(a - photo(M[int(f[7:12])])).mean() for f, a, _ in brush(out)) < 4      # 사진 이름의 번호로 본 그 순간 그대로다
    assert len(off) > 60 and np.median(off) < 0.5 and np.percentile(off, 95) < 1, (len(off), np.median(off), np.percentile(off, 95)); assert info['lost'] == len(drop) and 20 <= info['photos'] <= 40


def test_영상이_빠뜨린_그림을_정확히_집어낸다(tmp_path):
    drop = {3, 4, 17, 30, 31, 44, 58}; shoot(tmp_path, n=60, drop=drop); told = np.array([f[2] for f in json.loads(gzip.decompress((tmp_path / 'frames.json.gz').read_bytes()))['frames']], float); seen, tick = L.clock((tmp_path / 'video-1.mp4').read_bytes())
    at = L.pair(seen, np.round((told - told[0]) / tick) * tick); assert abs(tick - 1000 / 15) < 0.01 and set(range(60)) - set(at.tolist()) == drop


def test_시작_점이_진짜_벽_위에_진짜_색으로_놓인다(tmp_path):
    shoot(tmp_path / 'in', rough=0.01); out, info = L.make(tmp_path / 'in', tmp_path / 'out', photos=30); t = o3d.t.io.read_point_cloud(str(out / 'init.ply')); p, c = t.point.positions.numpy(), t.point.colors.numpy().astype(float); assert t.point.positions.dtype == o3d.core.float32 and len(p) == info['points'] > 3000
    d = np.abs(np.stack([p[:, 0] + X, p[:, 0] - X, p[:, 1], p[:, 1] - Y, p[:, 2] + Z, p[:, 2] - Z], 1)); near = np.sort(d, 1); one = near[:, 1] > 0.1; assert np.median(near[one, 0]) < 0.01 and np.percentile(near[:, 0], 95) < 0.035, (np.median(near[one, 0]), np.percentile(near[:, 0], 95))      # 거리가 1%(2m 에서 2cm)씩 떨린다
    plain = one & (np.sqrt(((p[:, None] - MARKS) ** 2).sum(-1)).min(1) > 0.15); assert np.percentile(np.abs(c - WALLS[d.argmin(1)] * 0.55).max(1)[plain], 90) < 15      # 흰 점 둘레와 모서리를 빼면 벽 색 그대로다
    sheet = np.asarray(o3d.io.read_image(str(out / 'check.jpg'))); assert sheet.shape[0] > H * 3 and info['apart'] < 15


def test_거리가_떨려_두꺼워진_벽은_펴고_작은_것은_남긴다():
    r = np.random.default_rng(3); (u, v), s = r.uniform(0, 1.5, (2, 40000)), r.normal(0, 0.015, 40000); raw = np.r_[np.c_[u, v, s], np.c_[u, s, v]]; p, _, n = L.blend(raw, np.zeros_like(raw), np.ones(80000)); q = L.press(p, n)      # 벽(z=0)과 바닥(y=0)이 만나는 곳. 1.5cm씩 떨린다
    off = lambda a: np.minimum(np.abs(a[:, 1]), np.abs(a[:, 2])); near = (p[:, 1] < 0.1) & (p[:, 2] < 0.1); assert np.median(off(q)) < 0.002 < 0.006 < np.median(off(p)); assert np.percentile(off(q)[near], 95) < 0.03
    cup = r.normal(size=(6000, 3)); cup *= 0.04 / np.linalg.norm(cup, axis=1, keepdims=True); p, _, n = L.blend(cup, cup * 0, np.ones(6000)); assert np.abs(L.press(p, n) - p).max() < 0.01      # 컵만 한 것이 납작해지지 않는다


def test_물건의_가장자리와_너무_먼_칸은_시작_점에서_뺀다():
    d = np.full((40, 30), 1.0); d[:, 15:] = 2.0; d[:, 14] = 1.5; d[:8] = 6.0; assert set(np.round(-L.lift(d, PROJ.T.ravel(), np.eye(4), 1)[:, 2], 3)) == {1.0, 2.0}      # 앞 물건과 뒷벽이 섞인 1.5m 칸은 허공에 뜬 점이 된다


def test_흔들린_사진은_빼고_찍은_길에서_고르게_고른다(tmp_path):
    whirl = range(60, 66); M = shoot(tmp_path / 'in', n=130, soft=lambda i: 0 if i % 4 == 1 and i not in whirl else 6, split=200, whirl=whirl); out, info = L.make(tmp_path / 'in', tmp_path / 'out', photos=30); i = np.array([int(f[7:12]) for f, _, _ in brush(out)])
    assert (i % 4 == 1).mean() > 0.9, i; assert not set(i) & set(whirl) and info['fast'] >= 6      # 넉 장에 한 장만 또렷하다. 획 돌린 동안은 쓰지 않는다
    gap = L.angle(M[i[1:]], M[i[:-1]]); assert 20 <= len(i) <= 30 and np.sort(gap)[-2] < 25, gap      # 획 돌린 곳 말고는 크게 건너뛴 데가 없다


def test_가만히_서_있던_동안은_한_장만_고른다():
    M = poses(60); M = np.concatenate([M[:30], np.repeat(M[30:31], 200, 0), M[31:]]); at = np.array(L.cut(M, 20)); assert 12 <= len(at) <= 20 and ((at > 31) & (at < 229)).sum() == 0


def test_zip_과_앞에_날짜가_붙은_이름도_읽는다(tmp_path):
    shoot(tmp_path / 'in', n=30, name='20270102-103000-{}')
    with zipfile.ZipFile(tmp_path / 'a.zip', 'w') as z:
        for f in (tmp_path / 'in').iterdir(): z.write(f, '원룸/20270102-103000/' + f.name)
        z.writestr('__MACOSX/원룸/._20270102-103000-frames.json.gz', b'x')
    assert L.make(tmp_path / 'a.zip', tmp_path / 'out', photos=10)[1]['photos'] <= 10


def test_거리_그림이_없으면_사진과_자리만_만들고_알려_준다(tmp_path, capsys):
    shoot(tmp_path / 'in', n=40); (tmp_path / 'in/depth-1.bin.gz').unlink(); out = tmp_path / 'out'; out.mkdir(); (out / 'init.ply').write_text('지난번 것'); assert L.main([str(tmp_path / 'in'), '--out', str(out)]) == 0
    assert '시작 점을 만들지 못했어요' in capsys.readouterr().out and 'ply_file_path' not in json.loads((out / 'transforms.json').read_text(encoding='utf-8')) and len(brush(out)) > 10 and not (out / 'init.ply').exists()


def test_안_되면_까닭을_말한다(tmp_path, capsys):
    shoot(tmp_path / 'a', n=30); (tmp_path / 'a/video-1.mp4').rename(tmp_path / 'a/x.mp4'); assert L.main([str(tmp_path / 'a')]) == 1 and '영상' in capsys.readouterr().err
    (tmp_path / 'a/frames.json.gz').unlink(); assert L.main([str(tmp_path / 'a')]) == 1 and '자리 기록' in capsys.readouterr().err
    shoot(tmp_path / 'c', n=30); f = tmp_path / 'c/depth-1.bin.gz'; f.write_bytes(f.read_bytes()[:-900]); assert L.main([str(tmp_path / 'c'), '--out', str(tmp_path / 'o')]) == 1 and 'depth-1 파일이 깨졌어요' in capsys.readouterr().err
    shoot(tmp_path / 'b/1', n=30); shoot(tmp_path / 'b/2', n=31); assert L.main([str(tmp_path / 'b')]) == 1 and '여러 번' in capsys.readouterr().err
    with pytest.raises(T.Trouble): L.pair(np.arange(5.0), np.arange(4.0))
