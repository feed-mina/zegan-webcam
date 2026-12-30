"""GNM 이 읽은 값을 병아리가 아는 값으로 바꾸는 계산. 카메라나 모델 없이도 시험할 수 있다.

병아리(src/solve.js)는 두 가지를 받는다.
  matrix : 얼굴이 향한 쪽. 4x4 를 세로로 편 16칸. x 는 화면 오른쪽, y 는 위, z 는 카메라 쪽
  blendshapes : 표정 이름과 0~1 숫자. Left 는 사람의 왼쪽
"""

import cv2
import numpy as np

# GNM 의 각도는 y 가 아래, z 가 화면 안쪽을 향하는 카메라 기준이다. 그대로 쓰면 병아리가 거꾸로 선다
TO_Y_UP = np.diag([1.0, -1.0, -1.0])


def rotation(rotvec):
    return cv2.Rodrigues(np.asarray(rotvec, dtype=np.float64).reshape(3, 1))[0]


def matrix16(camera_rotation):
    """카메라 기준 3x3 회전 -> 병아리가 받는 16칸."""
    m = np.eye(4)
    m[:3, :3] = TO_Y_UP @ camera_rotation
    return [round(float(v), 5) for v in m.T.flatten()]


# ---------- 정밀 모드: GMR + OpenXR 표정 변환기 ----------


def matrix_from_gmr(rotations):
    """GMR 의 관절 각도 (4,3) = 목, 머리, 왼눈, 오른눈. 목과 머리를 합쳐야 실제 고개 방향이다."""
    return matrix16(rotation(rotations[0]) @ rotation(rotations[1]))


# 병아리가 쓰는 표정 이름 <- OpenXR 68개 표정 이름
FROM_OPENXR = {
    'eyeBlinkLeft': 'eyes_closed_l', 'eyeBlinkRight': 'eyes_closed_r', 'jawOpen': 'jaw_drop',
    'mouthSmileLeft': 'lip_corner_puller_l', 'mouthSmileRight': 'lip_corner_puller_r',
    'eyeWideLeft': 'upper_lid_raiser_l', 'eyeWideRight': 'upper_lid_raiser_r',
}
BROWS = ('inner_brow_raiser_l', 'inner_brow_raiser_r')


def shapes_from_openxr(names, values):
    v = dict(zip(names, (float(x) for x in values), strict=True))
    out = {ours: v[theirs] for ours, theirs in FROM_OPENXR.items()}
    out['browInnerUp'] = sum(v[b] for b in BROWS) / 2
    return {k: round(min(1.0, max(0.0, x)), 4) for k, x in out.items()}


# ---------- 가벼운 모드: 얼굴 점(GLR) + GNM 머리 모양 ----------

RIGHT_EYE, LEFT_EYE = range(36, 42), range(42, 48)      # 얼굴 점 68개의 표준 순서
NOSE_BASE, CHIN = 33, 8
NEUTRAL_FRAMES = 12
CHEEKS = ((-0.050, 0.256), (0.050, 0.256))               # 68개에 없는 볼 자리 (오른쪽, 왼쪽). 단위는 미터


def camera_matrix(width, height):
    f = np.hypot(width, height) / (2 * np.tan(np.deg2rad(30)))      # GNM 의 기본값과 같은 60도 화각
    return np.array([[f, 0, width / 2], [0, f, height / 2], [0, 0, 1]], dtype=np.float64)


class PointReader:
    """2D 점들과, 같은 점들의 3D 기본 위치를 견줘 고개 방향과 표정을 계산한다.

    template : (N,3) 무표정 정면 얼굴에서 각 점의 3D 위치 (y 가 위, z 가 얼굴 앞)
    sparse : 표준 68개 점이 N개 가운데 몇 번째인지
    """

    def __init__(self, template, sparse):
        self.template = np.asarray(template, dtype=np.float64)
        self.sparse = np.asarray(sparse, dtype=int)
        front = np.where(self.template[:, 2] > 0.06, 0.0, 1.0)
        cheeks = [int(np.argmin(np.hypot(*(self.template[:, :2] - c).T) + front)) for c in CHEEKS]
        self.watch = np.concatenate([self.sparse, cheeks]).astype(int)      # 68개 + 볼 2개
        # 입과 턱은 표정에 따라 움직이므로, 코 밑보다 위쪽 점으로만 고개 방향을 잰다
        self.steady = np.flatnonzero(self.template[:, 1] >= self.template[self.sparse[NOSE_BASE], 1])
        self.pose = None
        self.reset()

    def reset(self):
        self.pose, self.rest, self.neutral = None, [], None

    def read(self, points, width, height):
        points = np.asarray(points, dtype=np.float64)
        k = camera_matrix(width, height)
        ok = self.steady[np.isfinite(points[self.steady]).all(axis=1)]
        if len(ok) < 12:
            return None
        solid, flat = self.template[ok], points[ok].reshape(-1, 1, 2)
        if self.pose is None:
            found, r, t = cv2.solvePnP(solid, flat, k, None, flags=cv2.SOLVEPNP_SQPNP)
        else:
            found, r, t = cv2.solvePnP(solid, flat, k, None, *(x.copy() for x in self.pose), useExtrinsicGuess=True, flags=cv2.SOLVEPNP_ITERATIVE)
        if not found or not np.isfinite(r).all() or t[2, 0] <= 0:
            self.pose = None
            return None
        expected = cv2.projectPoints(self.template, r, t, k, None)[0].reshape(-1, 2)
        error = float(np.sqrt(np.mean((expected[ok] - points[ok]) ** 2)))
        face = np.linalg.norm(expected[self.sparse[27]] - expected[self.sparse[NOSE_BASE]])      # 화면에 보이는 코 길이
        if error > 0.35 * face:                 # 얼굴 모양과 너무 안 맞으면 잘못 찾은 것이다
            self.pose = None
            return None
        self.pose = (r, t)
        now = self._measure(points[self.sparse], expected[self.sparse])
        if self.neutral is None:
            self.rest.append(now)
            if len(self.rest) >= NEUTRAL_FRAMES:
                self.neutral = {name: float(np.median([m[name] for m in self.rest])) for name in now}
        base = self.neutral or {name: float(np.median([m[name] for m in self.rest])) for name in now}
        return {'matrix': matrix16(rotation(r)), 'blendshapes': self._shapes(now, base), 'error': error / face, 'points': self._in_head(points, expected, r, t, k)}

    def _in_head(self, points, expected, r, t, k):
        """화면에서 어긋난 만큼을 머리에 붙은 자리(mm)로 되돌린다. 고개를 돌려도 표정 때문에 움직인 거리만 남는다."""
        turn, ids = rotation(r), self.watch
        camera = self.template[ids] @ turn.T + t.reshape(1, 3)
        slide = lambda axis: k[0, 0] / camera[:, 2:] * (turn[:2, axis] - camera[:, :2] / camera[:, 2:] * turn[2, axis])
        right, up, off = slide(0), slide(1), points[ids] - expected[ids]
        area = right[:, 0] * up[:, 1] - right[:, 1] * up[:, 0]
        area = np.where(np.abs(area) < 1e-6, np.nan, area)
        dx, dy = (off[:, 0] * up[:, 1] - off[:, 1] * up[:, 0]) / area, (right[:, 0] * off[:, 1] - right[:, 1] * off[:, 0]) / area
        spots = (self.template[ids, :2] + np.stack([dx, dy], 1)) * 1000
        return [round(float(v), 2) for v in spots.ravel()] if np.isfinite(spots).all() else None

    @staticmethod
    def _measure(p, e):
        """같은 고개 방향으로 놓은 기본 얼굴(e)에 견준 비율이라, 고개를 돌려도 값이 덜 흔들린다."""
        gap = lambda q, a, b: float(np.linalg.norm(q[a] - q[b]))
        def eye(ids):
            a, b, c, d, f, g = ids
            tall = lambda q: gap(q, b, g) + gap(q, c, f)
            return tall(p) / max(tall(e), 1e-6)
        def brow(ids, lids):
            up = lambda q: gap(q, ids, lids)
            return up(p) / max(up(e), 1e-6)
        nose = gap(e, 27, NOSE_BASE) + 1e-6
        wide = gap(p, 48, 54) / max(gap(e, 48, 54), 1e-6)
        axis = e[27] - e[NOSE_BASE]; axis = axis / (np.linalg.norm(axis) + 1e-6)          # 얼굴에서 위쪽
        middle = (p[51] + p[57]) / 2
        lift = lambda corner: float((p[corner] - middle) @ axis) / nose
        return {
            'eyeRight': eye(RIGHT_EYE), 'eyeLeft': eye(LEFT_EYE),
            'mouth': (gap(p, 61, 67) + gap(p, 62, 66) + gap(p, 63, 65)) / 3 / nose, 'wide': wide,
            'liftRight': lift(48), 'liftLeft': lift(54),
            'brow': (brow(21, 39) + brow(22, 42)) / 2,
        }

    @staticmethod
    def _shapes(now, base):
        part = lambda v, lo, hi: round(float(min(1.0, max(0.0, (v - lo) / (hi - lo)))), 4)
        opened = lambda side: now[side] / max(base[side], 1e-6)
        grin = now['wide'] / max(base['wide'], 1e-6) - 1
        smile = lambda side: part(grin + 0.8 * (now[side] - base[side]), 0.0, 0.32)
        return {
            'eyeBlinkLeft': part(1 - opened('eyeLeft'), 0.15, 0.75), 'eyeBlinkRight': part(1 - opened('eyeRight'), 0.15, 0.75),
            'eyeWideLeft': part(opened('eyeLeft') - 1, 0.15, 0.9), 'eyeWideRight': part(opened('eyeRight') - 1, 0.15, 0.9),
            'jawOpen': part(now['mouth'] - base['mouth'], 0.04, 0.9),
            'mouthSmileLeft': smile('liftLeft'), 'mouthSmileRight': smile('liftRight'),
            'browInnerUp': part(now['brow'] / max(base['brow'], 1e-6) - 1, 0.05, 0.4),
        }
