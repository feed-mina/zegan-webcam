"""블렌더로 병아리 얼굴(살결, 눈, 눈썹, 부리)과 표정 모양을 빚어 three.js 가 읽는 파일로 내보낸다.

  pip install bpy          블렌더를 창 없이 쓰는 파이썬 꾸러미. 그래픽 카드가 없어도 된다 (파이썬 3.13)
  python blender/make_face.py

만드는 것
  src/soft/chick-face.glb     화면이 읽는 파일
  blender/chick-face.blend    블렌더에서 열어 손으로 고칠 수 있는 원본

자리는 hero.js 의 머리와 같다: x 는 캐릭터의 왼쪽, y 는 위, z 는 앞. 블렌더는 z 가 위라서 at() 이 바꿔 준다.
표정 이름(shape key)은 src/soft/blend-face.js 가 그대로 부르므로, 손으로 고칠 때도 이름은 바꾸지 않는다.
"""

import math
from pathlib import Path

import bpy
import bmesh      # bpy 를 먼저 불러야 생긴다

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / 'src/soft/chick-face.glb'
CY, DX, DY, DZ, RX, RY = 0.43, 0.60, 0.53, 0.60, 0.572, 0.505      # hero.js 의 머리 크기
SKIN, BLUSH = (0.985, 0.775, 0.475), (0.98, 0.30, 0.27)
EYE = dict(x=0.218, y=0.385, w=0.077, h=0.101, turn=0.31)
BEAK_Y, CHEEK = 0.250, (0.345, 0.238, 0.088)

at = lambda x, y, z: (x, -z, y)
mix = lambda a, b, k: a + (b - a) * k
bell = lambda x, y, cx, cy, rx, ry: math.exp(-((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2)


def ss(a, b, x):
    x = min(1, max(0, (x - a) / (b - a)))
    return x * x * (3 - 2 * x)


def dome(x, y):
    return DZ * math.sqrt(max(0.0004, 1 - abs(x / DX) ** 2.25 - abs((y - CY) / DY) ** 2.2))


def face_z(x, y):
    z = dome(x, y) + 0.030 * bell(x, y, 0, 0.64, 0.30, 0.14) + 0.026 * bell(x, y, 0, 0.070, 0.10, 0.055)
    for s in (-1, 1):
        z += -0.020 * bell(x, y, s * 0.205, 0.40, 0.10, 0.11) + 0.068 * bell(x, y, s * CHEEK[0], CHEEK[1], 0.125, 0.105)
    return z - 0.075 * ss(0.77, 0.90, y)      # 정수리는 앞머리 밑으로 숨긴다


def mesh(name, points, faces, colors=None, keys=None, material='skin'):
    """points: (x,y,z) 목록. keys: {표정 이름: (x,y,z) -> 옮긴 (x,y,z)} 또는 점 목록."""
    data = bpy.data.meshes.new(name)
    data.from_pydata([at(*p) for p in points], [], faces)
    data.validate()
    grid = bmesh.new()
    grid.from_mesh(data)
    if name != 'skin':
        bmesh.ops.recalc_face_normals(grid, faces=grid.faces)      # 오른쪽은 왼쪽을 뒤집은 것이라 면의 앞뒤도 바로잡는다
    grid.to_mesh(data)
    grid.free()
    data.materials.append(bpy.data.materials.get(material) or bpy.data.materials.new(material))
    data.polygons.foreach_set('use_smooth', [True] * len(data.polygons))
    if colors:
        layer = data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        for i, c in enumerate(colors):
            layer.data[i].color = (*c, 1)
    thing = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(thing)
    if keys:
        thing.shape_key_add(name='Basis')
        for key, move in keys.items():
            block = thing.shape_key_add(name=key)
            block.value = 0
            for i, p in enumerate(points):
                block.data[i].co = at(*(move(*p) if callable(move) else move[i]))
    return thing


def ball(nu, nv, shape):
    """공 모양 그물. shape(u: 0~1 둘레, v: 0~1 위에서 아래) -> (x,y,z)"""
    points = [shape(i / nu, j / nv) for j in range(nv + 1) for i in range(nu)]
    faces = [(j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i) for j in range(nv) for i in range(nu)]
    return points, faces


# ---------- 살결 ----------


def smile(s):
    """볼이 위로 올라가며 도톰해지고, 눈 밑이 살짝 부푼다."""
    def move(x, y, z):
        lift, out = bell(x, y, s * 0.31, 0.27, 0.15, 0.13), bell(x, y, s * 0.315, 0.300, 0.115, 0.075)
        return x + s * 0.008 * lift, y + 0.030 * lift, z + 0.050 * out - 0.010 * bell(x, y, s * 0.17, 0.23, 0.05, 0.05)
    return move


def ride(s, points):
    """볼이 부풀 때 눈이 살에 파묻히지 않게 함께 앞으로 나온다."""
    return [(x, y + 0.006, z + 0.056 * bell(x, y, s * 0.315, 0.300, 0.115, 0.075) + 0.002) for x, y, z in points]


def skin():
    around, rings = 84, 30
    points = [(0, CY, face_z(0, CY))]
    for j in range(1, rings + 1):
        r = j / rings
        for i in range(around):
            a = i / around * math.tau
            x, y = math.cos(a) * RX * r, CY + math.sin(a) * RY * r
            points.append((x, y, face_z(x, y)))
    spot = lambda j, i: 1 + (j - 1) * around + i % around
    faces = [(0, spot(1, i), spot(1, i + 1)) for i in range(around)]
    faces += [(spot(j, i), spot(j + 1, i), spot(j + 1, i + 1), spot(j, i + 1)) for j in range(1, rings) for i in range(around)]
    colors = []
    for x, y, _ in points:
        w = max(1 - ss(0.62, 1.12, math.hypot(x - s * CHEEK[0], (y - CHEEK[1]) * 1.12) / CHEEK[2]) for s in (-1, 1)) * 0.78
        colors.append([mix(a, b, w) for a, b in zip(SKIN, BLUSH)])

    def puff(x, y, z):  # 볼 빵빵
        w = sum(bell(x, y, s * 0.30, 0.225, 0.135, 0.115) for s in (-1, 1))
        return x * (1 + 0.06 * w), y - 0.006 * w, z + 0.075 * w

    def jaw(x, y, z):   # 턱이 내려가면 볼도 조금 홀쭉해진다
        w = ss(0.24, 0.04, y) * ss(0.42, 0.10, abs(x))
        return x, y - 0.042 * w, z - 0.012 * w - 0.016 * sum(bell(x, y, s * 0.27, 0.20, 0.10, 0.10) for s in (-1, 1))

    def pucker(x, y, z):
        w = bell(x, y, 0, BEAK_Y - 0.01, 0.13, 0.10)
        return x * (1 - 0.10 * w), y, z + 0.034 * w

    def brow(s):
        def move(x, y, z):
            w = bell(x, y, s * 0.17, 0.585, 0.13, 0.07)
            return x, y + 0.022 * w, z + 0.026 * w
        return move
    keys = dict(smileL=smile(1), smileR=smile(-1), puff=puff, jaw=jaw, pucker=pucker, browL=brow(1), browR=brow(-1))
    return mesh('skin', points, faces, colors, keys)


# ---------- 눈 ----------


def on_eye(s, x, y, z):
    """눈 자리의 좌표를 얼굴 위로 옮긴다. 얼굴이 둥글어서 눈도 바깥쪽으로 조금 돌아가 있다."""
    a, X, Y = s * EYE['turn'], s * EYE['x'], EYE['y']
    # 납작한 눈이 둥근 얼굴 속으로 파묻히지 않게, 그 자리의 얼굴 높이를 따라간다
    px, base = X + x * math.cos(a), face_z(X + x * math.cos(a), Y + y)
    return px, Y + y, base + z


def eye(s, side):
    W, H, D = EYE['w'], EYE['h'], 0.026
    raw, faces = ball(32, 18, lambda u, v: (math.sin(math.pi * v) * math.cos(u * math.tau), math.cos(math.pi * v), math.sin(math.pi * v) * math.sin(u * math.tau)))
    place = lambda fn: [on_eye(s, *fn(*p)) for p in raw]
    thick = lambda u: 0.0115 * max(0.0, 1 - abs(u) ** 2.6) ** 0.5 + 0.0015
    full = lambda u, v, w: (u * W, v * H, w * D + 0.004)
    # 감은 눈: 아래로 휜 가는 줄. 웃는 눈: 위로 휜 가는 줄
    line = lambda bend, low: lambda u, v, w: (u * W * 1.22, low + bend * (1 - u * u) + v * thick(u) / max(0.25, math.sqrt(max(0.06, 1 - u * u))), w * 0.010 + 0.006)
    keys = {'blink' + side: place(line(-0.030, 0.0)), 'happy' + side: place(line(0.052, -0.022)), 'wide' + side: place(lambda u, v, w: (u * W * 1.13, v * H * 1.17, w * D + 0.005)), 'smile' + side: ride(s, place(full))}
    dark, warm = (0.020, 0.008, 0.006), (0.24, 0.095, 0.040)
    colors = [[mix(a, b, ss(0.05, 0.85, -v) * ss(0.95, 0.6, abs(u)) * 0.8) for a, b in zip(dark, warm)] for u, v, _ in raw]
    mesh('eye' + side, place(full), faces, colors, keys, 'eye')
    # 눈빛 두 점. 눈을 감으면 작아져서 사라진다
    for n, (gx, gy, r) in enumerate(((-0.022, 0.038, 0.0260), (0.026, -0.036, 0.0130))):
        dot, f = ball(12, 7, lambda u, v: (math.sin(math.pi * v) * math.cos(u * math.tau), math.cos(math.pi * v), math.sin(math.pi * v) * math.sin(u * math.tau)))
        lift = lambda gx=gx, gy=gy: D * math.sqrt(max(0, 1 - (gx / W) ** 2 - (gy / H) ** 2)) + 0.004
        spot = [on_eye(s, gx + p[0] * r, gy + p[1] * r, lift() + p[2] * r * 0.45 + 0.002) for p in dot]
        gone = [on_eye(s, gx * 0.4, 0, -0.03)] * len(dot)
        mesh(f'glint{side}{n}', spot, f, [(1, 1, 1)] * len(dot), {'blink' + side: gone, 'happy' + side: gone, 'wide' + side: [(x, y + 0.004, z + 0.002) for x, y, z in spot], 'smile' + side: ride(s, spot)}, 'glint')
    # 속눈썹 두 가닥
    for n, (a, l) in enumerate(((0.55, 0.040), (0.95, 0.036))):
        root = (s * W * math.sin(math.pi / 2 - a + 0.25) * 0.93, H * math.sin(a) * 0.93)
        def hair(cx, cy, dx, dy, z=0.012, l=l):
            pts, f = ball(6, 5, lambda u, v: (v, u, 0))
            n1 = math.hypot(dx, dy)
            tx, ty = dx / n1, dy / n1
            out = []
            for v, u, _ in pts:
                r = 0.0058 * (1 - v) ** 0.7
                c, q = math.cos(u * math.tau) * r, math.sin(u * math.tau) * r
                out.append(on_eye(s, cx + tx * l * v - ty * c, cy + ty * l * v + tx * c + 0.010 * v * v, z + q))
            return out, f
        open_, f = hair(*root, s * math.cos(a * 0.7), math.sin(a * 0.7))
        end = s * W * (1.10 - 0.22 * n)
        shut = hair(end, -0.030 * (1 - (0.9 - 0.2 * n) ** 2), s, -0.45)[0]
        happy = hair(end, -0.022 + 0.052 * (1 - (0.9 - 0.2 * n) ** 2), s, -0.15)[0]
        mesh(f'lash{side}{n}', open_, f, [dark] * len(open_), {'blink' + side: shut, 'happy' + side: happy, 'wide' + side: [(x + s * 0.007, y + 0.012, z) for x, y, z in open_], 'smile' + side: ride(s, open_)}, 'ink')


def brow(s, side):
    def strip(y0=0.572, tilt=0.0, bow=0.016, lift=0.007):
        def shape(u, v):
            t, r = v * 2 - 1, 0.0135 * math.sqrt(max(0, 1 - (v * 2 - 1) ** 4)) * mix(1.1, 0.75, v)
            x = s * (0.165 + t * 0.052)
            y = y0 + bow * (1 - t * t) - tilt * t * 0.5
            return x, y + math.cos(u * math.tau) * r, face_z(x, y) + lift + math.sin(u * math.tau) * r * 0.55
        return ball(10, 14, shape)
    points, faces = strip()
    mesh('brow' + side, points, faces, [(0.10, 0.045, 0.022)] * len(points), {'browUp' + side: strip(0.622, 0, 0.022, 0.034)[0], 'browTilt' + side: strip(0.584, 0.045, 0.006)[0]}, 'ink')


# ---------- 부리 ----------


def beak():
    W, D, Z = 0.088, 0.108, face_z(0, BEAK_Y) - 0.012
    colour = (0.90, 0.275, 0.030)

    def part(name, sign, thick):
        def shape(u, v):
            a, r = u * math.tau, max(0.0, 1 - v ** 2.0) ** 0.60
            x, t = math.cos(a) * r, math.sin(a) * r
            up = t * sign > 0
            y = (thick if up else 0.006) * t
            point = max(0.0, 1 - abs(x) ** 2.0) ** 0.5
            return x * W, BEAK_Y + y + 0.004 * sign + 0.012 * x * x, Z + D * v * mix(0.55, 1, point) - 0.040 * x * x - 0.006 * v * v * sign
        points, faces = ball(36, 16, shape)

        def open_(x, y, z):      # 경첩처럼 벌어진다
            turn, py, pz = (0.62, y - BEAK_Y, z - Z + 0.03) if sign < 0 else (-0.13, y - BEAK_Y, z - Z + 0.03)
            c, q = math.cos(turn), math.sin(turn)
            return x * 0.96, BEAK_Y + py * c - pz * q - (0.016 if sign < 0 else -0.004), Z - 0.03 + py * q + pz * c

        def smile(side):
            def move(x, y, z):
                k = max(0, side * x / W)
                return x + side * 0.016 * k, y + 0.050 * k ** 1.5, z - 0.004 * k
            return move
        squeeze = lambda x, y, z: (x * 0.66, BEAK_Y + (y - BEAK_Y) * 1.16, z + 0.024 * ss(Z - 0.02, Z + D, z) + 0.022)
        wide = lambda x, y, z: (x * 1.20, y, z - 0.010 * (x / W) ** 2)
        return mesh(name, points, faces, [colour] * len(points), dict(open=open_, smileL=smile(1), smileR=smile(-1), pucker=squeeze, wide=wide), 'beak')
    part('beakUp', 1, 0.056)
    part('beakLow', -1, 0.038)
    # 입속과 혀: 다물면 납작하게 숨어 있다
    for name, colour2, w, h, y0, z0, d in (('mouth', (0.20, 0.026, 0.026), 0.070, 0.046, -0.022, 0.012, 0.012), ('tongue', (0.84, 0.25, 0.23), 0.040, 0.015, -0.046, 0.038, 0.028)):
        unit, faces = ball(20, 10, lambda u, v: (math.sin(math.pi * v) * math.cos(u * math.tau), math.cos(math.pi * v), math.sin(math.pi * v) * math.sin(u * math.tau)))
        shut = [(x * w * 0.8, BEAK_Y + y * 0.002, Z + 0.016 + z * 0.010) for x, y, z in unit]
        opened = [(x * w, BEAK_Y + y0 + y * h, Z + z0 + z * d) for x, y, z in unit]
        mesh(name, shut, faces, [colour2] * len(unit), dict(open=opened), 'mouth')


# ---------- 그늘 굽기 ----------


def bake(face):
    """후드 테두리와 부리가 살결에 드리우는 은은한 그늘을 블렌더(Cycles)로 계산해 점마다 색에 섞는다.
    화면에서는 이미 구운 색만 읽으므로 CPU 가 다시 계산하지 않는다."""
    ring = [(math.cos(a) * 0.560, 0.445 + math.sin(a) * 0.512, 0.345 + 0.085 * math.sin(a) + 0.10 * max(0, -math.sin(a)) ** 2) for a in (i / 72 * math.tau for i in range(72))]
    points = []
    for i, (x, y, z) in enumerate(ring):
        a = i / 72 * math.tau
        for j in range(12):
            b = j / 12 * math.tau
            points.append((x + math.cos(a) * math.cos(b) * 0.055, y + math.sin(a) * math.cos(b) * 0.055, z + math.sin(b) * 0.055))
    hood = mesh('hood', points, [(i * 12 + j, (i + 1) % 72 * 12 + j, (i + 1) % 72 * 12 + (j + 1) % 12, i * 12 + (j + 1) % 12) for i in range(72) for j in range(12)], material='hood')
    for thing in bpy.data.objects:      # 눈과 눈썹은 움직이므로 그늘을 남기지 않는다
        thing.hide_render = thing.name not in ('skin', 'hood', 'beakUp', 'beakLow')
    scene = bpy.context.scene
    scene.render.engine, scene.cycles.device, scene.cycles.samples = 'CYCLES', 'CPU', 96
    scene.world = bpy.data.worlds.new('w')
    scene.world.light_settings.distance = 0.22
    shade = face.data.color_attributes.new('Shade', 'FLOAT_COLOR', 'POINT')
    face.data.color_attributes.active_color = shade
    for thing in bpy.context.selected_objects:
        thing.select_set(False)
    face.select_set(True)
    bpy.context.view_layer.objects.active = face
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    colour, dark = face.data.color_attributes['Color'], [d.color[0] for d in shade.data]
    for i, k in enumerate(dark):
        k = mix(1, min(1, k * 1.05), 0.55)
        c = colour.data[i].color
        colour.data[i].color = (c[0] * k ** 0.6, c[1] * k, c[2] * k ** 1.15, 1)      # 그늘은 까맣지 않고 따뜻하게
    face.data.color_attributes.remove(face.data.color_attributes['Shade'])
    face.data.color_attributes.active_color = face.data.color_attributes['Color']
    bpy.data.objects.remove(hood)
    for thing in bpy.data.objects:
        thing.hide_render = False
    return min(dark), max(dark)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    face = skin()
    for s, side in ((1, 'L'), (-1, 'R')):
        eye(s, side)
        brow(s, side)
    beak()
    low, high = bake(face)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'chick-face.blend'), compress=True)
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_materials='EXPORT', export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                              export_morph=True, export_morph_normal=True, export_try_sparse_sk=True, export_animations=False, export_texcoords=False)
    corners = sum(len(o.data.vertices) for o in bpy.data.objects)
    print(f'블렌더 {bpy.app.version_string}: 점 {corners}개, 그늘 {low:.2f}~{high:.2f}, {OUT.name} {OUT.stat().st_size / 1024:.0f}KB, chick-face.blend {(HERE / "chick-face.blend").stat().st_size / 1024:.0f}KB')


if __name__ == '__main__':
    main()
