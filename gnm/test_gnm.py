"""모델 없이 돌아가는 시험: python -m unittest discover gnm"""

import unittest

import numpy as np

import face_math as fm


def turn(x=0.0, y=0.0, z=0.0):
    return fm.rotation([x, 0, 0]) @ fm.rotation([0, y, 0]) @ fm.rotation([0, 0, z])


def face():
    """얼굴 점 68개를 단순하게 흉내 낸 모양 (y 가 위, z 가 앞, 단위 cm)."""
    p = np.zeros((68, 3))
    for i in range(17):
        a = np.pi * (i / 16 - 0.5)
        p[i] = [7 * np.sin(a), 1 - 8 * np.cos(a), 1 - 5 * abs(np.sin(a))]
    p[17:27] = [[x, 5, 4 - abs(x) / 4] for x in (-6, -5, -4, -3, -2, 2, 3, 4, 5, 6)]
    p[27:31] = [[0, 3 - i * 1.1, 5 + i * 0.6] for i in range(4)]
    p[31:36] = [[x, -1.4, 6 - abs(x) / 2] for x in (-1.5, -0.7, 0, 0.7, 1.5)]
    eye = [[-1.5, 0], [-0.6, 0.55], [0.6, 0.55], [1.5, 0], [0.6, -0.55], [-0.6, -0.55]]
    for start, middle in ((36, -3.2), (42, 3.2)):
        p[start:start + 6] = [[middle + x, 3 + y, 4] for x, y in eye]
    p[48:60] = [[x, -4 + y, 5 - abs(x) / 3] for x, y in ((-2.5, 0), (-1.5, .5), (-.7, .8), (0, .7), (.7, .8), (1.5, .5), (2.5, 0), (1.5, -.6), (.7, -.9), (0, -1), (-.7, -.9), (-1.5, -.6))]
    p[60:68] = [[x, -4 + y, 5 - abs(x) / 3] for x, y in ((-2.2, 0), (-1, .05), (0, .05), (1, .05), (2.2, 0), (1, -.05), (0, -.05), (-1, -.05))]
    return p


def photo(points, camera_rotation, far=60.0):
    k = fm.camera_matrix(640, 480)
    q = points @ camera_rotation.T + [0, 0, far]
    return (q @ k.T)[:, :2] / q[:, 2:]


def rows(m):
    return np.array(m).reshape(4, 4).T[:3, :3]


FRONT = np.diag([1.0, -1.0, -1.0])


class Direction(unittest.TestCase):
    def test_front_face_stands_upright(self):
        """정면을 보는 얼굴의 GNM 각도는 (180도, 0, 0)이다. 그대로 쓰면 거꾸로 서므로 바꿔야 한다."""
        np.testing.assert_allclose(rows(fm.matrix_from_gmr([[np.pi, 0, 0], [0, 0, 0]])), np.eye(3), atol=1e-5)

    def test_neck_and_head_are_joined(self):
        import cv2
        whole = FRONT @ turn(y=0.4)
        half = fm.rotation(cv2.Rodrigues(whole)[0] * 0.5)
        joined = fm.matrix_from_gmr([cv2.Rodrigues(half)[0].ravel(), cv2.Rodrigues(half.T @ whole)[0].ravel()])
        np.testing.assert_allclose(rows(joined), turn(y=0.4), atol=1e-4)

    def test_points_give_back_the_same_turn(self):
        for want in (dict(), dict(y=0.4), dict(y=-0.4), dict(x=0.25), dict(z=0.35)):
            reader = fm.PointReader(face(), range(68))
            got = reader.read(photo(face(), FRONT @ turn(**want)), 640, 480)
            np.testing.assert_allclose(rows(got['matrix']), turn(**want), atol=0.01, err_msg=str(want))


class Expression(unittest.TestCase):
    def setUp(self):
        self.reader = fm.PointReader(face(), range(68))
        for _ in range(fm.NEUTRAL_FRAMES):
            self.reader.read(photo(face(), FRONT), 640, 480)

    def shapes(self, change, pose=None):
        p = face()
        change(p)
        return self.reader.read(photo(p, FRONT @ (np.eye(3) if pose is None else pose)), 640, 480)['blendshapes']

    def test_still_face_is_calm(self):
        for pose in (None, turn(y=0.4), turn(x=0.2)):
            for name, value in self.shapes(lambda p: None, pose).items():
                self.assertLess(value, 0.12, name)

    def test_one_eye(self):
        def left(p): p[[43, 44, 46, 47], 1] = 3
        got = self.shapes(left)
        self.assertGreater(got['eyeBlinkLeft'], 0.9)
        self.assertLess(got['eyeBlinkRight'], 0.05)

    def test_open_mouth(self):
        def jaw(p):
            p[[65, 66, 67], 1] -= 3; p[55:60, 1] -= 3; p[4:13, 1] -= 2.5
        got = self.shapes(jaw)
        self.assertGreater(got['jawOpen'], 0.6)
        self.assertLess(got['eyeBlinkLeft'], 0.1)

    def test_smile(self):
        def smile(p):
            for i, side in ((48, -1), (54, 1), (60, -1), (64, 1)): p[i] += [side * 0.7, 0.8, 0]
        self.assertGreater(self.shapes(smile)['mouthSmileLeft'], 0.7)

    def test_nonsense_is_refused(self):
        self.assertIsNone(self.reader.read(np.random.default_rng(1).uniform(0, 480, (68, 2)), 640, 480))
        self.assertIsNone(self.reader.read(np.full((68, 2), np.nan), 640, 480))


class Distance(unittest.TestCase):
    def test_moves_come_back_in_mm(self):
        """표정으로 움직인 거리는 고개를 돌려도 그대로 나와야 한다 (흉내 얼굴의 단위는 cm 라 x10 이 아니라 x1000 으로 나온다)."""
        for pose in (None, turn(y=0.35), turn(x=0.2, z=0.2)):
            reader, view = fm.PointReader(face(), range(68)), FRONT @ (np.eye(3) if pose is None else pose)
            still = np.array(reader.read(photo(face(), view), 640, 480)['points']).reshape(-1, 2)
            self.assertEqual(len(still), 70)
            smile = face(); smile[54] += [0.6, 0.5, 0]; smile[66] += [0, -0.8, 0]
            moved = np.array(reader.read(photo(smile, view), 640, 480)['points']).reshape(-1, 2) - still
            np.testing.assert_allclose(moved[54], [600, 500], atol=40)
            np.testing.assert_allclose(moved[66], [0, -800], atol=40)
            np.testing.assert_allclose(moved[36], [0, 0], atol=40)


class OpenXR(unittest.TestCase):
    def test_names(self):
        names = [*fm.FROM_OPENXR.values(), *fm.BROWS, 'cheek_puff_l']
        got = fm.shapes_from_openxr(names, [0.5] * 7 + [0.2, 0.4, 1])
        self.assertEqual(got['jawOpen'], 0.5)
        self.assertAlmostEqual(got['browInnerUp'], 0.3)

    def test_threads_leave_room_for_the_screen(self):
        try:
            from engine import pick_threads
        except ImportError:
            self.skipTest('GNM 이 설치되지 않음')
        self.assertEqual([pick_threads(n) for n in (1, 2, 4, 16)], [1, 1, 3, 4])

    def test_lips_are_not_swapped(self):
        """진짜 GNM 머리에서 위아래 입술 점이 제 묶음에 짝지어지는지 본다. 모델을 받아 둔 컴퓨터에서만 돈다."""
        import os
        if not os.environ.get('GNM_REAL'):
            self.skipTest('GNM_REAL=1 일 때만')
        import engine
        head = engine.fetch(engine.gnm_numpy.GNM.from_remote)
        points = engine.load_points()
        reader, keep = engine.make_reader(points, head)
        ids = np.asarray(points.decoder.metadata.landmark_indices, dtype=int)[keep][reader.sparse]
        for name, spots in engine.LIPS.items():
            self.assertTrue(np.isin(ids[list(spots)], head.vertex_group_indices(name)).all(), name)


if __name__ == '__main__':
    unittest.main()
