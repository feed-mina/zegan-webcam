"""블렌더로 단발머리를 빚어 hair.glb 로 내보낸다. anime-body 모델에는 머리카락이 없어서 직접 만든다.

  pip install bpy          (파이썬 3.13, 그래픽 카드 없어도 된다)
  python anime/make_hair.py

자리는 VRM 과 같다(미터): x 는 캐릭터의 왼쪽, y 는 위, z 는 앞. 머리뼈 크기는 anime-body 0.2.0 의 표준 체형에서 쟀다.
"""
import math
from pathlib import Path
import random

import bpy

OUT = Path(__file__).resolve().parent / 'hair.glb'
C, R = (0.0, 1.468, 0.002), (0.0905, 0.0945, 0.0970)      # 머리뼈를 감싼 타원
points, faces, colours = [], [], []
rnd = random.Random(3)
mix = lambda a, b, k: a + (b - a) * k


def on(turn, drop, off=0.008):
    """turn: 앞이 0, 왼쪽이 +90도. drop: 정수리가 0, 옆이 90도. off: 머리뼈에서 뜬 거리"""
    t, d = math.radians(turn), math.radians(drop)
    n = (math.sin(d) * math.sin(t), math.cos(d), math.sin(d) * math.cos(t))
    return tuple(C[i] + n[i] * (R[i] + off) for i in range(3))


def paint(y, v, side):
    """색 자리 두 값: 뿌리 0 → 끝 1, 그리고 정수리 아래 윤기 띠의 세기. 진짜 색은 make.mjs 가 칠한다"""
    return (v, math.exp(-((y - 1.523) / 0.009) ** 2) * (0.35 + 0.65 * max(0, side)), 0)


def spline(path, t):
    x = t * (len(path) - 1)
    i = min(int(x), len(path) - 2)
    f = x - i
    p = [path[max(0, i - 1)], path[i], path[i + 1], path[min(len(path) - 1, i + 2)]]
    return tuple(0.5 * (2 * p[1][k] + (p[2][k] - p[0][k]) * f + (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * f * f + (3 * p[1][k] - p[0][k] - 3 * p[2][k] + p[3][k]) * f ** 3) for k in range(3))


def lock(path, width, thick=0.0075, tip=0.72, steps=13, around=8):
    """납작한 머리 묶음 하나. 가운데가 넓고 끝이 뾰족하다"""
    start = len(points)
    for j in range(steps + 1):
        v = j / steps
        p, q = spline(path, max(0, v - 0.02)), spline(path, min(1, v + 0.02))
        at = spline(path, v)
        T = [b - a for a, b in zip(p, q)]
        N = [(at[0] - C[0]) / R[0], max(-0.15, (at[1] - C[1]) / R[1]), (at[2] - C[2]) / R[2]]
        l = math.sqrt(sum(a * a for a in T)) or 1
        T = [a / l for a in T]
        d = sum(a * b for a, b in zip(T, N))
        N = [n - t * d for n, t in zip(N, T)]
        l = math.sqrt(sum(a * a for a in N)) or 1
        N = [a / l for a in N]
        B = [T[1] * N[2] - T[2] * N[1], T[2] * N[0] - T[0] * N[2], T[0] * N[1] - T[1] * N[0]]
        w = min(1, 0.62 + v * 1.2) * (1 - max(0, (v - tip) / (1 - tip)) ** 1.7) + 0.02
        for i in range(around):
            a = i / around * math.tau
            c, s = math.cos(a), math.sin(a)
            ridge = 1 + 0.16 * math.cos(3 * a)
            points.append(tuple(at[k] + B[k] * c * width * w + N[k] * s * thick * w * ridge for k in range(3)))
            colours.append(paint(points[-1][1], v, s))
    for j in range(steps):
        for i in range(around):
            a, b = start + j * around + i, start + j * around + (i + 1) % around
            faces.append((a, b, b + around, a + around))


def cap():
    """머리뼈를 덮는 바탕. 앞은 이마 위에서 끝나고, 옆과 뒤는 귀밑까지 내려온다"""
    start, around, rings = len(points), 40, 14
    points.append(on(0, 0, 0.0085))
    colours.append((0, 0, 0))
    for j in range(1, rings + 1):
        for i in range(around):
            turn = i / around * 360
            front = max(0, math.cos(math.radians(turn))) ** 0.8
            drop = mix(118, 52, front) * j / rings
            points.append(on(turn, drop, 0.0085 - 0.004 * front * (j / rings) ** 3))
            colours.append(paint(points[-1][1], 0.2, 1))
    spot = lambda j, i: start + 1 + (j - 1) * around + i % around
    faces.extend((start, spot(1, i), spot(1, i + 1)) for i in range(around))
    faces.extend((spot(j, i), spot(j + 1, i), spot(j + 1, i + 1), spot(j, i + 1)) for j in range(1, rings) for i in range(around))


cap()
# 앞머리: 눈썹에 살짝 닿는 길이
for i in range(9):
    q = i / 4 - 1
    turn = q * 47
    end = 84 + 6 * abs(q) + (3 if i % 2 else -2)
    lock([on(turn * 0.25, 14, 0.010), on(turn * 0.62, 38, 0.016), on(turn * 0.88, 60, 0.017), on(turn + 2.5 * math.sin(i * 2.1), end, 0.013)], 0.0145)
# 옆머리: 볼을 감싸고 턱 근처에서 안으로 말린다
for s in (-1, 1):
    for turn, low, w in ((60, 1.372, 0.0135), (73, 1.352, 0.0165), (90, 1.343, 0.0180)):
        top, side = on(s * turn * 0.4, 18, 0.011), on(s * turn, 74, 0.017)
        x, z = side[0], side[2]
        lock([top, on(s * turn * 0.82, 44, 0.017), side, (x * 1.03, 1.415, z * 0.98), (x * 0.92, low, z * 0.98 + 0.006)], w, thick=0.0085, tip=0.78, steps=16)
# 뒷머리: 목덜미까지 두 겹
for layer, (low, count, off) in enumerate(((1.332, 12, 0.012), (1.346, 11, 0.020))):
    for i in range(count):
        turn = mix(104, 256, (i + 0.5 * layer) / (count - 1 + 0.5 * layer))
        side = on(turn, 78, off)
        x, z = side[0], side[2]
        lock([on(turn, 12, 0.010), on(turn, 44, off), side, (x * 1.05, 1.405, z * 1.04), (x * 0.90, low + rnd.uniform(-0.006, 0.006), z * 0.90)], 0.0190, thick=0.0090, tip=0.80, steps=16)

bpy.ops.wm.read_factory_settings(use_empty=True)
data = bpy.data.meshes.new('hair')
data.from_pydata([(x, -z, y) for x, y, z in points], [], faces)
data.validate()
import bmesh      # noqa: E402  (bpy 를 부른 뒤에야 생긴다)
grid = bmesh.new()
grid.from_mesh(data)
bmesh.ops.recalc_face_normals(grid, faces=grid.faces)
grid.to_mesh(data)
data.polygons.foreach_set('use_smooth', [True] * len(data.polygons))
data.materials.append(bpy.data.materials.new('hair'))
layer = data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
for i, c in enumerate(colours):
    layer.data[i].color = (*c, 1)
thing = bpy.data.objects.new('hair', data)
bpy.context.collection.objects.link(thing)
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_texcoords=False, export_animations=False)
print(f'머리카락: 점 {len(points)}개, 면 {len(faces)}개, {OUT.stat().st_size / 1024:.0f}KB')
