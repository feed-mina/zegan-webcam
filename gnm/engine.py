"""GNM 모델을 불러와 사진 한 장을 읽는다. 모델은 처음 켤 때 인터넷에서 한 번만 받는다."""

import importlib.resources
import os
import time

import cv2
from gnm import gnm_specs
from gnm.prediction.models import catalog
from gnm.prediction.predictors import landmarks
from gnm.prediction.predictors.detectors import iterative_detector
from gnm.shape import gnm_landmarks, gnm_numpy, gnm_shape_specs
import numpy as np
from scipy.optimize import linear_sum_assignment

import face_math

V4, HEAD = gnm_specs.GNMMajorVersion.V4, gnm_shape_specs.GNMShapeVariant.HEAD
# 다문 입에서는 위아래 입술이 거의 붙어 있어서, 가까운 점만 찾으면 둘이 뒤바뀐다. 입술마다 제 묶음에서만 고르게 한다
LIPS = {'upper_lip': (*range(49, 54), 61, 62, 63), 'lower_lip': (*range(55, 60), 65, 66, 67)}
NOT_SKIN = ('tongue', 'eyes', 'upper_teeth_and_gums', 'lower_teeth_and_gums')


def fetch(load, **options):
    """모델을 받는다. 바로 받기가 막히면(요청이 많다는 429 등) 허깅페이스 정식 도구로 한 번 더 받아 본다."""
    try:
        return load(version=V4, variant=HEAD, **options)
    except FileNotFoundError:
        return load(version=V4, variant=HEAD, source=gnm_shape_specs.GNMRemoteSource.HUGGING_FACE, **options)


def pick_threads(cores=None):
    """얼굴 읽기에 쓸 CPU 일꾼 수. 정하지 않으면 1개만 써서 느리다. 화면을 그릴 몫으로 하나는 남긴다."""
    return max(1, min(4, (cores or os.cpu_count() or 2) - 1))


def on(accelerator, threads):
    if accelerator:
        return {'accelerator': accelerator}
    from gnm.prediction.predictors.backends import tflite
    return {'backend_options': tflite.TFLiteOptions(num_threads=threads or pick_threads())}


def load_points(accelerator=None, threads=None):
    return fetch(landmarks.LandmarkModel.from_remote, preset=catalog.LandmarkModelPreset.EDGE_XXS, **on(accelerator, threads))


def load_gmr(accelerator=None, threads=None):
    from gnm.prediction.predictors import gmr
    return fetch(gmr.GMRModel.from_remote, preset=catalog.GMRModelPreset.VIT_LARGE, **on(accelerator, threads))


def load_mapper():
    from gnm.shape.conversion.openxr import openxr_conversion
    return openxr_conversion.OpenXRConversion.from_remote(V4)


def make_reader(point_model, head=None):
    """GNM 기본 머리에서 729개 점의 3D 위치를 꺼내고, 눈과 입을 뜻하는 68개 점과 짝을 짓는다."""
    head = head or fetch(gnm_numpy.GNM.from_remote)
    vertices, sparse = head.vertices_and_landmarks(gnm_landmarks.GNMLandmarksType.HEAD_SPARSE_68)
    ids = np.asarray(point_model.decoder.metadata.landmark_indices, dtype=int)
    template, sparse = np.asarray(vertices).reshape(-1, 3)[ids], np.asarray(sparse).reshape(-1, 3)
    groups = [name for name in NOT_SKIN if name in head.vertex_group_names]
    skin = np.flatnonzero(~np.isin(ids, head.vertex_group_indices(*groups))) if groups else np.arange(len(ids))
    apart = np.linalg.norm(sparse[:, None] - template[skin][None], axis=-1)
    cost = apart.copy()
    for name, spots in LIPS.items():
        if name in head.vertex_group_names:
            cost[np.ix_(spots, ~np.isin(ids[skin], head.vertex_group_indices(name)))] += 1.0
    rows, picks = linear_sum_assignment(cost)            # 위아래 입술이 같은 점으로 겹치지 않게 하나씩 짝짓는다
    size = np.linalg.norm(sparse[face_math.CHIN] - sparse[27])
    worst = float(np.median(apart[rows, picks]) / size)
    if worst > 0.12:
        raise RuntimeError(f'얼굴 점과 GNM 머리 모양이 맞지 않아요 (어긋남 {worst:.2f}). GNM 판이 바뀌었을 수 있어요.')
    keep = np.sort(skin)
    where = {int(v): i for i, v in enumerate(keep)}
    return face_math.PointReader(template[keep], [where[int(skin[p])] for p in picks]), keep


class Engine:
    """사진(RGB) 한 장 -> {matrix, blendshapes}. 얼굴이 없으면 None."""

    def __init__(self, precise=False, accelerator=None, say=print, parts=None, threads=None):
        parts = parts or {}
        self.precise = precise
        say('얼굴 점 모델을 준비해요 (처음에는 약 33MB를 받아요)')
        self.points = parts.get('points') or load_points(accelerator, threads)
        self.detector = iterative_detector.IterativeDetector(model=self.points)
        self.reader, self.keep = make_reader(self.points, parts.get('head'))
        if precise:
            say('정밀 모델을 준비해요 (처음에는 약 1.9GB를 받아요. 오래 걸려요)')
            self.gmr = parts.get('gmr') or load_gmr(accelerator, threads)
            self.mapper = parts.get('mapper') or load_mapper()
        self.limit = float('inf')
        self.reset()

    def reset(self):
        """사람이 바뀌었거나 '지금을 정면으로'를 눌렀을 때 처음부터 다시 잰다."""
        self.roi = None
        self.reader.reset()
        if self.precise:
            from gnm.shape.conversion.openxr.pca_to_openxr.postprocessing import animation_signal_postprocessor as post
            self.filters = [post.SelectiveSmoothingPostprocessor(), post.EyeWinkPostprocessor()]

    def _find(self, image):
        """얼굴 점을 찍는다. 앞 사진에서 찾은 자리를 먼저 보고, 없으면 사진 전체에서 찾는다."""
        if self.roi is None:
            boxes = self.detector.predict_from_image(image)
            if not boxes:
                return None
            self.roi = self.points.roi_from_box(boxes[0])
        seen = self.points.predict_from_image(image, roi=self.roi)
        spots, doubt = np.asarray(seen.image_coordinates[0]), float(np.median(seen.normalized_sigmas[0]))
        self.roi = None
        if not np.isfinite(doubt) or doubt > self.limit:
            return None
        height, width = image.shape[:2]
        try:
            self.roi = self.points.roi_from_points(spots, image_size=(width, height), clip_to_image=self.points.crop_to_image)
        except ValueError:
            return None
        return spots, doubt

    def read(self, image):
        found = self._find(image)
        if found is None:
            self.reader.pose = None
            return None
        spots, _ = found
        height, width = image.shape[:2]
        light = self.reader.read(spots[self.keep], width, height)
        if light is None:
            self.roi = None
            return None
        if not self.precise:
            return light
        from gnm.prediction.predictors.core import rectangle
        good = spots[np.isfinite(spots).all(axis=1)]
        guess = self.gmr.predict_from_rois([image], [self.gmr.roi_from_box(rectangle.Rectangle.from_points(good))])
        values = self.mapper.pca_to_openxr(guess.expression[0])
        for one in self.filters:
            values = one.postprocess(values)
        return {'matrix': face_math.matrix_from_gmr(guess.rotations[0]), 'blendshapes': face_math.shapes_from_openxr(self.mapper.output_expression_names, values), 'error': light['error'], 'points': light['points']}

    def warm_up(self):
        """얼굴이 있는 사진과 없는 사진을 한 번씩 읽어, '얼굴이 없다'고 볼 기준을 이 컴퓨터에서 정한다."""
        rng = np.random.default_rng(0)
        empty = cv2.resize(rng.integers(60, 190, (12, 16, 3), dtype=np.uint8), (640, 480), interpolation=cv2.INTER_CUBIC)
        doubts = []
        for image in (sample_face(), empty):
            self.reset()
            self.limit = float('inf')
            found = self._find(image)
            doubts.append(found[1] if found else float('inf'))
        self.reset()
        face, none = doubts
        if np.isfinite(none) and none > face * 1.5:
            self.limit = float(np.sqrt(face * none))
        elif not np.isfinite(none):
            self.limit = face * 3
        return doubts


def sample_face(number=1):
    """GNM 에 들어 있는 예시 얼굴. 실제 사람이 아니라 AI가 만든 얼굴이다."""
    path = importlib.resources.files('gnm.prediction') / f'fitter/sample_data/single_image/image_0{number}.jpg'
    return cv2.cvtColor(cv2.imdecode(np.frombuffer(path.read_bytes(), np.uint8), cv2.IMREAD_COLOR), cv2.COLOR_BGR2RGB)


def check(engine, say=print):
    """웹캠을 켜기 전에 이 컴퓨터에서 방향과 속도가 맞는지 본다. 결과 글을 그대로 붙여 넣으면 된다."""
    face, none = engine.warm_up()
    say(f"모드: {'정밀' if engine.precise else '가벼움'}, 얼굴 있음 {face:.4f}, 없음 {none:.4f}, 기준 {engine.limit:.4f}")
    turned = lambda m: np.degrees([np.arctan2(m[8], m[10]), np.arctan2(m[1], m[5])])
    good = True
    for number in range(1, 5):
        image, row = sample_face(number), []
        for picture in (image, cv2.flip(image, 1), cv2.warpAffine(image, cv2.getRotationMatrix2D((192, 240), 15, 1), (384, 480), borderMode=cv2.BORDER_REPLICATE)):
            engine.reset()
            row.append(engine.read(np.ascontiguousarray(picture)))
        if not all(row):
            good = False
            say(f'예시 {number}: 얼굴을 못 찾음')
            continue
        (turn, tilt), (mirror, _), (_, leaned) = (turned(r['matrix']) for r in row)
        upright = row[0]['matrix'][5] > 0.7
        fine = upright and abs(turn + mirror) < 8 and 8 < leaned - tilt < 22
        good &= fine
        say(f"예시 {number}: {'맞음' if fine else '이상함'} 돌림 {turn:.0f}, 뒤집으면 {mirror:.0f}, 15도 기울이면 {leaned - tilt:.0f}, 어긋남 {row[0]['error']:.2f}, 입 {row[0]['blendshapes']['jawOpen']:.2f}")
    image, start = sample_face(), time.perf_counter()
    engine.reset()
    engine.read(image)
    start = time.perf_counter()
    for _ in range(8):
        engine.read(image)
    each = (time.perf_counter() - start) / 8
    engine.reset()
    say(f'속도: 한 장에 {each * 1000:.0f}ms, 1초에 {1 / each:.1f}번')
    say('결과: ' + ('좋아요. 웹캠으로 켜도 돼요' if good else '이상한 곳이 있어요. 이 글을 Claude에게 붙여 주세요'))
    return good
