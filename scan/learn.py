"""찍은 방 영상을 학습 재료로 바꾼다. 색 방울(3D 가우시안) 학습 프로그램 Brush 가 여는 폴더를 만든다. 그래픽 카드 없이 CPU 로 돈다.

    python scan/learn.py 내려받은폴더                 # scan/out/learn/찍은때/ 에 만든다
    python scan/learn.py 내려받은폴더 --photos 120    # 사진을 120장 안쪽으로 고른다

들어오는 것: src/phone/film.js 가 남긴 video-N.mp4, frames.json.gz, depth-N.bin.gz. 한 번 찍은 것이 든 폴더나 zip
나가는 것:   images/ 고른 사진, transforms.json 사진마다의 자리와 렌즈, init.ply 시작 점, check.jpg 확인 그림
좌표는 핸드폰 것 그대로다 (m, y 가 위). 그래서 학습한 방을 room.json 의 frame 으로 옮기면 다듬은 방과 겹친다
"""
import argparse, gzip, io, json, re, sys, zipfile, zlib
from pathlib import Path

import numpy as np
import open3d as o3d

from tidy import OUT, Trouble

try: import av
except ImportError: av = None

NEAR, FAR, EDGE = 0.3, 4.5, 0.06      # 믿을 만한 거리(m)와 물건의 가장자리. src/phone/gather.js 와 같은 잣대다
FAST = 50                             # 이보다 빨리(도/초) 돌리던 순간의 사진은 번져서 쓰지 않는다. 핸드폰이 "너무 빨라요"라고 알리는 빠르기다
MOST = 600                            # 시작 점을 만들 때 쓰는 거리 그림의 수
NAME = re.compile(r'(?<![a-z])(frames|video-\d{1,2}|depth-\d{1,2})(?!\d)')


# ---------- 읽기 ----------
def plain(b): return gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b      # 브라우저가 내려받으면서 압축을 풀어 놓기도 한다


def find(src):
    """한 번 찍은 파일들을 찾는다: {'frames': 읽는 함수, 'video-1': ...}. 앞뒤에 다른 글자가 붙은 이름도 알아본다"""
    src = Path(src)
    if not src.exists(): raise Trouble(f'폴더가 없어요: {src}')
    if src.is_dir(): files = [(p.relative_to(src), p.read_bytes) for p in src.rglob('*') if p.is_file()]
    elif zipfile.is_zipfile(src): box = zipfile.ZipFile(src); files = [(Path(n), lambda n=n: box.read(n)) for n in box.namelist() if not n.endswith('/')]
    else: raise Trouble('내려받은 파일이 든 폴더나 zip 파일을 알려 주세요.')
    got = {}
    for path, read in sorted(files, key=lambda f: (len(f[0].name), str(f[0]))):
        m = NAME.search(path.name)
        if m and path.name[0] != '.' and '__MACOSX' not in path.parts: got.setdefault(m[1], []).append((path, read))
    if 'frames' not in got: raise Trouble('자리 기록(frames.json.gz)이 없어요. 영상과 같은 폴더에 있는 파일을 모두 내려받아 주세요.')
    if len({read() for _, read in got['frames']}) > 1: raise Trouble('여러 번 찍은 것이 섞여 있어요. 한 번 찍은 것만 든 폴더를 알려 주세요: ' + ', '.join(str(p) for p, _ in got['frames']))
    return {k: v[0][1] for k, v in got.items()}


def take(got, name, how):
    """파일 하나를 읽는다. 내려받다가 끊긴 파일이면 이름을 알려 준다"""
    try: return how(got[name]())
    except (av.FFmpegError, EOFError, OSError, ValueError, zlib.error): raise Trouble(f'{name} 파일이 깨졌어요. 그 파일을 다시 내려받아 주세요.')


def clock(film):
    """영상에 든 그림마다의 시각 (ms, 첫 그림이 0)과 영상이 쓰는 시각의 눈금 (ms)"""
    with av.open(io.BytesIO(film)) as v: tick = float(v.streams.video[0].time_base) * 1000; t = np.sort([p.pts for p in v.demux(video=0) if p.pts is not None]); return (t - t[0]) * tick, tick


def pair(seen, told):
    """영상에서 나온 그림(시각 seen)이 저마다 몇 번째 기록(시각 told)의 것인지. 수가 같으면 순서대로다.
    핸드폰이 바빠서 빠뜨린 그림이 있으면, 순서를 지키면서 시각이 가장 잘 맞는 짝을 찾는다. 1초에 몇 장씩 뽑아서 세면 짝이 밀린다"""
    n, lost = len(seen), len(told) - len(seen)
    if lost < 0: raise Trouble('영상에 든 그림이 자리 기록보다 많아요. Cloudinary 에서 원본(Original)으로 다시 내려받아 주세요.')
    if not lost: return np.arange(n)
    off = np.abs(seen[:, None] - np.lib.stride_tricks.sliding_window_view(told, lost + 1)); sum_, came = np.zeros(lost + 1), np.zeros((n, lost + 1), int)      # 칸 [i, k]: i 번째 그림 앞에서 k 장이 빠졌다
    for i in range(n):
        low = np.minimum.accumulate(sum_); came[i] = np.maximum.accumulate(np.where(sum_ <= low, np.arange(lost + 1), 0)); sum_ = low + off[i]
    k, out = int(np.argmin(sum_)), np.zeros(n, int)
    for i in range(n - 1, -1, -1): out[i] = i + k; k = came[i, k]
    return out


# ---------- 사진 고르기 ----------
def angle(a, b): return np.degrees(np.arccos(np.clip(((a[..., :3, :3] * b[..., :3, :3]).sum((-1, -2)) - 1) / 2, -1, 1)))      # 두 자리 사이에서 돌아간 각도 (도)


def cut(M, want):
    """찍은 길을 want 개 안쪽의 토막으로 나누고, 토막이 시작하는 번호들을 돌려준다. 토막마다 옮긴 거리나 돌린 각도가 비슷하다. 가만히 서 있던 동안은 한 토막이다"""
    def walk(s):                                                                # 4cm 옮기거나 4도 돌린 것을 1로 본다
        at = [0]
        for i in range(1, len(M)):
            if np.linalg.norm(M[i, :3, 3] - M[at[-1], :3, 3]) > 0.04 * s or angle(M[i], M[at[-1]]) > 4 * s: at.append(i)
        return at
    lo, hi = 0.1, 40.0
    if len(walk(lo)) <= want: return walk(lo)
    for _ in range(12):
        mid = (lo * hi) ** 0.5
        if len(walk(mid)) > want: lo = mid
        else: hi = mid
    return walk(hi)


def crisp(pic):
    """또렷한 정도. 흔들린 사진은 옆 칸끼리의 차이가 작다. 같은 곳을 찍은 사진끼리만 견줄 수 있다"""
    k = min(1, 640 / max(pic.width, pic.height)); g = pic.reformat(int(pic.width * k), int(pic.height * k), 'gray').to_ndarray().astype(np.float32); return float((np.diff(g, axis=0) ** 2).mean() + (np.diff(g, axis=1) ** 2).mean())


# ---------- 시작 점 ----------
def lift(d, P, M, step=2):
    """거리 그림(m) 한 장의 믿을 만한 칸을 세상 자리로 옮긴다. src/phone/gather.js 의 trust, place 와 같은 셈이다"""
    h, w = d.shape; c = d[1:-1, 1:-1]; ok = (c >= NEAR) & (c <= FAR)
    for near in (d[1:-1, :-2], d[1:-1, 2:], d[:-2, 1:-1], d[2:, 1:-1]): ok &= np.abs(near - c) < c * EDGE
    y, x = np.nonzero(ok[::step, ::step]); y, x = y * step + 1, x * step + 1; z = d[y, x]
    return np.c_[(2 * (x + 0.5) / w - 1 + P[8]) * z / P[0], (1 - 2 * (y + 0.5) / h + P[9]) * z / P[5], -z] @ M[:3, :3].T + M[:3, 3]


def look(p, P, M, w, h):
    """세상 자리가 사진의 어디에 오는지: (가로, 세로, 거리). 가로와 세로는 왼쪽 위에서 잰 칸"""
    q = (p - M[:3, 3]) @ M[:3, :3]; z = -q[:, 2]; far = np.maximum(z, 0.05); return (q[:, 0] / far * P[0] + 1 - P[8]) / 2 * w, (1 + P[9] - q[:, 1] / far * P[5]) / 2 * h, z


def blend(p, c, n, cell=0.03, times=2):
    """같은 칸(cell, m)에 모인 점을 무게 n 으로 평균 내고, 칸마다의 무게도 돌려준다. times 번도 안 잡힌 칸은 잘못 잰 점으로 보고 버린다"""
    k = np.floor(p / cell).astype(np.int64) + 4096; i = np.unique((k[:, 0] * 8192 + k[:, 1]) * 8192 + k[:, 2], return_inverse=True)[1].ravel(); all_ = np.bincount(i, n); keep = all_ >= times
    mean = lambda v: np.stack([np.bincount(i, v[:, j] * n) for j in range(3)], 1)[keep] / all_[keep, None]; return mean(p), mean(c), all_[keep]


def press(p, n, reach=0.09, most=128):
    """거리의 떨림으로 두꺼워진 벽을 편다. 점마다 둘레(reach, m)의 점들이 이루는 면을 구해 그 위로 옮긴다. 많이 잡힌 칸일수록 무겁게 보고, 컵처럼 작은 것은 그대로 둔다. 둥근 가구는 1~2cm 눌리지만, 시작 점이라 학습하면서 다시 움직인다"""
    out, T = p.copy(), o3d.core.Tensor; near = o3d.core.nns.NearestNeighborSearch(T(p)); near.hybrid_index(reach)
    for part in np.array_split(np.arange(len(p)), len(p) // 20000 + 1):
        i, _, m = (a.numpy() for a in near.hybrid_search(T(p[part]), reach, most)); w = np.where(i >= 0, n[i], 0); w /= w.sum(1, keepdims=True); mid = np.einsum('nk,nkj->nj', w, p[i]); d = p[i] - mid[:, None]
        wide, axis = np.linalg.eigh(np.einsum('nk,nki,nkj->nij', w, d, d)); up = axis[:, :, 0]; flat = (m.ravel() >= 8) & (wide[:, 0] < 0.35 * wide[:, 1]); out[part] += np.where(flat, ((mid - p[part]) * up).sum(1), 0)[:, None] * up
    return out


def start(dots):
    """거리 그림마다 얻은 (자리, 색)을 모아 시작 점으로 만든다: 평균 내고, 벽을 펴고, 다시 평균 낸다"""
    if not dots: return np.zeros((0, 3)), np.zeros((0, 3))
    p, c = (np.concatenate(a) for a in zip(*dots)); p, c, n = blend(p, c, np.ones(len(p)))
    return blend(press(p, n), c, n)[:2] if len(p) else (p, c)


def write(path, p, c):
    """점을 PLY 로 적는다. 자리는 m, 색은 0~255"""
    body = np.empty(len(p), [('at', '<f4', 3), ('ink', 'u1', 3)]); body['at'], body['ink'] = p, (c * 255).round(); rows = [*(f'property float {k}' for k in 'xyz'), *(f'property uchar {k}' for k in ('red', 'green', 'blue'))]
    path.write_bytes('\n'.join(['ply', 'format binary_little_endian 1.0', f'element vertex {len(p)}', *rows, 'end_header', '']).encode() + body.tobytes())


# ---------- 확인 그림 ----------
def draw(p, c, P, M, w, h, dot=0.03):
    """점 묶음을 사진과 같은 자리에서 그린다: (그림, 점이 있는 칸인지). 가까운 점이 먼 점을 가린다"""
    x, y, z = look(p, P, M, w, h); on = (z > 0.1) & (x > -9) & (x < w + 9) & (y > -9) & (y < h + 9); x, y, z, c = x[on], y[on], z[on], c[on]; r = np.minimum(dot * P[5] * h / 4 / z, 6)
    deep, ink, cells = np.full(w * h, np.inf), np.full((w * h, 3), 0.85), []
    for a in range(-6, 7):
        for b in range(-6, 7):
            u, v = np.floor(x).astype(int) + a, np.floor(y).astype(int) + b; i = np.flatnonzero((max(abs(a), abs(b)) <= r) & (u >= 0) & (u < w) & (v >= 0) & (v < h)); cells.append((i, v[i] * w + u[i])); np.minimum.at(deep, cells[-1][1], z[i])
    for i, at in cells: top = z[i] == deep[at]; ink[at[top]] = c[i[top]]
    return ink.reshape(h, w, 3), np.isfinite(deep).reshape(h, w)


def sheet(shots, p, c, gap=8):
    """사진 몇 장을 위에서부터 사진, 점으로 그린 것, 둘을 체크무늬로 섞은 것으로 늘어놓는다. 섞은 그림에서 가구 모서리가 이어지면 자리가 맞는 것이다"""
    cols = []
    for photo, P, M in shots:
        photo = photo / 255; h, w = photo.shape[:2]; dots, on = draw(p, c, P, M, w, h); y, x = np.mgrid[:h, :w]; tile = max(h, w) // 12; swap = ((x // tile + y // tile) % 2 == 1) & on; cols.append(np.concatenate([np.pad(a, ((0, gap), (0, gap), (0, 0)), constant_values=1.0) for a in (photo, dots, np.where(swap[..., None], dots, photo))]))
    return np.concatenate(cols, 1)[:-gap, :-gap]


def save(path, a, quality=95):
    a = np.ascontiguousarray(a if a.dtype == np.uint8 else (np.clip(a, 0, 1) * 255).round().astype(np.uint8))
    if not o3d.io.write_image(str(path), o3d.geometry.Image(a), quality): raise Trouble(f'{path} 에 저장하지 못했어요.')


# ---------- 전체 순서 ----------
def make(src, out=None, photos=200):
    """학습 재료 폴더를 만들고 (폴더, 정보)를 돌려준다"""
    if av is None: raise Trouble('영상을 읽는 도구가 없어요. pip install -r scan/requirements-learn.txt 를 한 번 실행해 주세요.')
    got = find(src); about = take(got, 'frames', lambda b: json.loads(plain(b))); notes = []
    if about.get('version') != 1: raise Trouble('이 프로그램이 모르는 꼴의 기록이에요. 저장소를 새로 받은 뒤 다시 해 주세요.')
    square = lambda m: np.array(m, float).reshape(-1, 4, 4).transpose(0, 2, 1)      # 자리 16개는 세로줄 순서로 적혀 있다
    told = about['frames']; film, ms, lens = np.array([f[0] for f in told]), np.array([f[2] for f in told], float), np.array(about['lenses'], float); P, M = lens[[f[3] for f in told]], square([f[4] for f in told]); up = slice(None, None, -1 if about.get('flip') else 1)

    # 영상의 그림마다 기록에서 제 짝을 찾는다
    films, lost = [], 0
    for i, one in enumerate(about['films']):
        mine = np.flatnonzero(film == i)
        if not len(mine): continue
        if one['name'] not in got: notes.append(f"{one['name']} 영상이 없어서 빼고 만들었어요."); continue
        data, (seen, tick) = take(got, one['name'], lambda b: (b, clock(b))); at = mine[pair(seen, np.round((ms[mine] - ms[mine[0]]) / tick) * tick)]; films.append((data, at)); lost += len(mine) - len(at)      # 핸드폰의 영상은 시각을 1/15초 눈금으로 적는다
    if not films: raise Trouble('영상(video-1.mp4)이 없어요. 같은 폴더에 있는 파일을 모두 내려받아 주세요.')
    have = np.concatenate([at for _, at in films])

    # 너무 빨리 돌리던 순간은 빼고, 찍은 길을 고르게 나눠 토막마다 가장 또렷한 한 장을 고른다
    spin = angle(M[have[1:]], M[have[:-1]]) / np.maximum(np.diff(ms[have]), 1) * 1000; spin = np.maximum(np.r_[spin, 0], np.r_[0, spin]); calm = have[spin <= FAST]
    if len(calm) < 2: raise Trouble('쓸 만한 사진이 없어요. 더 천천히 돌면서 다시 찍어 주세요.')
    starts = cut(M[calm], photos); turn = dict(zip(calm.tolist(), np.searchsorted(starts, np.arange(len(calm)), 'right').tolist()))

    # 거리 그림마다 같은 순간의 사진에서 색을 얻는다
    jobs = [(d['name'], i, *f) for d in about['depths'] if d['name'] in got for i, f in enumerate(d['frames'])]; jobs = [jobs[i] for i in np.unique(np.linspace(0, len(jobs) - 1, min(len(jobs), MOST)).astype(int))] if jobs else []; due = {}
    for job in jobs:
        j = int(have[np.argmin(np.abs(ms[have] - job[2]))])
        if abs(ms[j] - job[2]) < 150: due.setdefault(j, []).append(job)
    notes += [f"{d['name']} 거리 그림이 없어서 빼고 만들었어요." for d in about['depths'] if d['name'] not in got]
    depth = {d['name']: take(got, d['name'], lambda b: np.frombuffer(plain(b), '<u2').reshape(len(d['frames']), d['h'], d['w'])) for d in about['depths'] if d['name'] in got}

    out = Path(out or OUT / 'learn' / (about.get('when') or 'room')); (out / 'images').mkdir(parents=True, exist_ok=True)
    for old in [*(out / 'images').glob('[0-9]' * 5 + '.jpg'), out / 'init.ply', out / 'check.jpg']: old.unlink(missing_ok=True)      # 지난번에 만든 것이 섞이지 않게 한다
    frames, small, dots, best = [], [], [], None
    def keep():
        if best is None: return
        _, j, pic = best; name = f'images/{j:05d}.jpg'; w, h = pic.width, pic.height; save(out / name, pic.to_ndarray(format='rgb24')[up]); p = P[j]; k = min(1, 480 / max(w, h))
        small.append((pic.reformat(int(w * k), int(h * k), 'rgb24').to_ndarray()[up], p, M[j])); frames.append({'file_path': name, 'w': w, 'h': h, 'fl_x': p[0] * w / 2, 'fl_y': p[5] * h / 2, 'cx': w * (1 - p[8]) / 2, 'cy': h * (1 + p[9]) / 2, 'transform_matrix': M[j].tolist()})
    now = None
    for data, at in films:
        with av.open(io.BytesIO(data)) as v:
            v.streams.video[0].codec_context.thread_type = 'AUTO'
            for pic, j in zip(v.decode(video=0), at.tolist()):
                if j in turn:
                    if turn[j] != now: keep(); now, best = turn[j], None
                    s = crisp(pic)
                    if best is None or s > best[0]: best = (s, j, pic)
                if j in due:
                    rgb = pic.to_ndarray(format='rgb24')[up]
                    for name, i, _, l, m in due[j]:
                        p = lift(depth[name][i] / 1000, lens[l], square(m)[0]); x, y, z = look(p, P[j], M[j], pic.width, pic.height); on = (z > 0.1) & (x >= 0) & (x < pic.width) & (y >= 0) & (y < pic.height); dots.append((p[on], rgb[y[on].astype(int), x[on].astype(int)] / 255))
    keep()

    (p, c), apart = start(dots), None
    if len(p):
        write(out / 'init.ply', p, c); some = lambda n: [small[i] for i in np.unique(np.linspace(0, len(small) - 1, min(len(small), n + 2)).astype(int))[1:-1]] or small[:1]; save(out / 'check.jpg', sheet(some(4), p, c), 90); off = []
        for photo, lens_, at in some(20): a, on = draw(p, c, lens_, at, photo.shape[1], photo.shape[0]); off.append(np.abs(a * 255 - photo)[on].mean() if on.any() else np.nan)
        apart = round(float(np.nanmean(off)), 1)
    else: notes.append('시작 점을 만들지 못했어요. 거리 그림(depth-1.bin.gz)도 함께 내려받으면 확인 그림까지 나와요.')
    if len(frames) < 30: notes.append(f'사진이 {len(frames)}장뿐이라 학습이 잘 안 될 수 있어요. 방을 한두 바퀴 천천히 찍어 주세요.')
    (out / 'transforms.json').write_text(json.dumps({'camera_model': 'OPENCV', **({'ply_file_path': 'init.ply'} if len(p) else {}), 'frames': frames}, indent=1), encoding='utf-8')
    return out, {'place': about.get('place', ''), 'when': about.get('when', ''), 'films': len(films), 'seen': len(have), 'lost': lost, 'fast': len(have) - len(calm), 'photos': len(frames), 'size': [frames[0]['w'], frames[0]['h']], 'points': len(p), 'apart': apart, 'notes': notes}


def main(argv=None):
    a = argparse.ArgumentParser(description='찍은 방 영상을 학습 재료로 바꿔요'); a.add_argument('src', help='Cloudinary 에서 내려받은 폴더나 zip'); a.add_argument('--photos', type=int, default=200, help='고를 사진의 수'); a.add_argument('--out', help='만들 폴더'); o = a.parse_args(argv)
    sys.stdout.reconfigure(encoding='utf-8'); sys.stderr.reconfigure(encoding='utf-8')
    if not 2 <= o.photos <= 2000: a.error('--photos 는 2에서 2000 사이로 적어 주세요')
    try: out, i = make(o.src, o.out, o.photos)
    except Trouble as e: print(f'멈췄어요: {e}', file=sys.stderr); return 1
    print(f"읽었어요: {' '.join(filter(None, [i['place'], i['when']])) or '찍은 방'}, 영상 {i['films']}개, 그림 {i['seen']:,}장\n골랐어요: 사진 {i['photos']}장 ({i['size'][0]}x{i['size'][1]})" + (f". 너무 빨리 돌리던 {i['fast']}장은 뺐어요" if i['fast'] else ''))
    if i['points']: print(f"시작 점: {i['points']:,}개. 사진과 점의 색 차이 {i['apart']} (0~255, 작을수록 좋아요)")
    if i['lost']: print(f"영상에 빠진 그림 {i['lost']}장은 건너뛰고 짝을 맞췄어요")
    for n in i['notes']: print('확인해 주세요:', n)
    if i['points']: print(f"그림으로 확인: {out / 'check.jpg'}. 맨 아래 줄에서 가구 모서리가 끊기지 않고 이어지면 맞는 거예요")
    print(f'학습하기: Brush 에서 Directory 를 누르고 이 폴더를 고르세요: {out.resolve()}'); return 0


if __name__ == '__main__': sys.exit(main())
