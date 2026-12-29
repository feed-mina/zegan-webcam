/*
 * 웹캠을 켜고 얼굴(그리고 원하면 몸)을 읽는다. 2026-12-06 시제품에서 돌아간 것과 같은 버전을 쓴다.
 * 인식 프로그램과 모델 파일만 인터넷에서 받아 온다. 영상은 이 페이지 밖으로 나가지 않는다.
 */
import { solve, smooth, clamp } from './solve.js';

const LIBRARY = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/';
const MODELS = {
  face: MODEL + 'face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  pose: MODEL + 'pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  parts: MODEL + 'image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite',
};

export function createTracker({ video, onAct, onStatus, onFace = () => {}, wantsFace = () => false, gnm = null, loadVision = () => import(/* @vite-ignore */ LIBRARY + '/vision_bundle.mjs') }) {
  let vision = null, files = null, face = null, pose = null, stream = null, running = false, raf = 0, session = 0;
  let memory = {}, act = null, lastTime = -1, lastStamp = 0, lastSeen = 0, turn = 0, lastPose = null, status = '';
  let useGnm = false, wasLinked = false, gnmFace = null, gnmStamp = 0, faceStamp = 0;
  const info = { fps: 0, cost: 0, delegate: '', arms: true, armsOff: '', error: '', gnm: false };
  const report = (s) => { if (s !== status) { status = s; onStatus(s); } };

  // 인식 프로그램은 두 개를 한꺼번에 켜면 서로 부딪친다. 줄을 세워 하나씩 켠다
  let line = Promise.resolve();
  const inTurn = (job) => (line = line.then(job, job));

  // 그래픽 칩으로 먼저 해 보고, 안 되면 보통 칩으로 돌린다
  async function make(kind, options) {
    for (const delegate of ['GPU', 'CPU']) {
      try {
        const made = await inTurn(() => vision[kind].createFromOptions(files, { ...options, baseOptions: { ...options.baseOptions, delegate }, runningMode: 'VIDEO' }));
        if (kind === 'FaceLandmarker') info.delegate = delegate; return made;
      } catch (error) { if (delegate === 'CPU') throw error; console.warn(error); }
    }
  }
  async function load() {
    vision ||= await loadVision();
    files ||= await vision.FilesetResolver.forVisionTasks(LIBRARY + '/wasm');
    face ||= await make('FaceLandmarker', { baseOptions: { modelAssetPath: MODELS.face }, numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true });
  }
  async function loadPose() {
    if (pose || !info.arms) return;
    try { pose = await make('PoseLandmarker', { baseOptions: { modelAssetPath: MODELS.pose }, numPoses: 1 }); }
    catch (error) { info.arms = false; info.armsOff = '몸 인식을 켜지 못함'; info.error = String(error?.message || error); }
  }

  // 사진에서 머리카락, 피부, 옷을 나누는 모델(약 16MB). "내 모습 읽기"를 누를 때만 받는다.
  // 열 번만 쓰므로 빠른 그래픽 칩 대신 어디서나 똑같이 도는 보통 칩으로 돌린다
  async function loadSegmenter() {
    vision ||= await loadVision();
    files ||= await vision.FilesetResolver.forVisionTasks(LIBRARY + '/wasm');
    return inTurn(() => vision.ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetPath: MODELS.parts, delegate: 'CPU' }, runningMode: 'IMAGE', outputCategoryMask: true, outputConfidenceMasks: false }));
  }

  function readFace(stamp) {
    const r = face.detectForVideo(video, stamp), shapes = r.faceBlendshapes?.[0];
    if (!shapes) return null;
    return { blendshapes: Object.fromEntries(shapes.categories.map((c) => [c.categoryName, c.score])), matrix: r.facialTransformationMatrixes?.[0]?.data || null, landmarks: r.faceLandmarks?.[0] || null };
  }
  // GNM 이 고개와 표정을 맡는다. MediaPipe 얼굴 읽기는 '누구인지'나 '어떤 모습인지'를 볼 때만 가끔 돌린다
  function readGnm(stamp) {
    const linked = gnm.info.state === '켜짐';
    if (linked !== wasLinked) { wasLinked = linked; gnmFace = null; gnmStamp = stamp; memory = {}; }   // 읽는 쪽이 바뀌면 정면을 다시 잡는다
    if (!linked) return readFace(stamp);      // 서버가 꺼져 있으면 원래 방법으로 이어 간다
    gnm.send(video, stamp);
    const got = gnm.take();
    if (got) { gnmFace = got.face; gnmStamp = stamp; } else if (stamp - gnmStamp > 6000) gnmFace = null;
    let read = null;
    if (gnmFace && wantsFace() && stamp - faceStamp > 300) { faceStamp = stamp; read = readFace(stamp); }
    return gnmFace && { ...gnmFace, landmarks: read?.landmarks || null, read };
  }
  function readPose(stamp) {
    const r = pose.detectForVideo(video, stamp);
    return r.landmarks?.[0] ? { landmarks: r.landmarks[0], worldLandmarks: r.worldLandmarks[0] } : null;
  }

  function tick() {
    if (!running) return;
    raf = requestAnimationFrame(tick);
    const stamp = performance.now();
    // 캐릭터가 1초에 12번 움직이므로 1초에 20번쯤만 읽어도 충분하다
    if (video.readyState < 2 || video.currentTime === lastTime || stamp - lastStamp < 45) return;
    const dt = clamp((stamp - lastStamp) / 1000, 0.001, 0.25);
    lastTime = video.currentTime; lastStamp = stamp;
    let seen;
    try {
      seen = useGnm ? readGnm(stamp) : readFace(stamp);
      if (!info.arms) lastPose = null; else if (pose && turn++ % 2 === 0) lastPose = readPose(stamp);
    } catch (error) { info.error = String(error?.message || error); return; }
    const cost = performance.now() - stamp;
    info.cost = info.cost ? info.cost * 0.92 + cost * 0.08 : cost;
    info.fps = info.fps ? info.fps * 0.92 + (1 / dt) * 0.08 : 1 / dt;
    // 느린 컴퓨터에서는 팔을 저절로 끄고 얼굴에 힘을 몰아준다
    if (info.arms && pose && turn > 40 && info.cost > 110) { info.arms = false; info.armsOff = '컴퓨터가 느려서 저절로 끔'; info.cost = 0; }

    const next = solve(seen, lastPose, memory, dt, video.videoWidth / video.videoHeight || 4 / 3);
    if (next.found) { act = smooth(act, next, dt); lastSeen = stamp; }
    if (stamp - lastSeen > 700) { act = null; onAct(null); report('lost'); return; }
    onAct(act);
    if (next.found && seen?.landmarks) onFace(seen.landmarks, stamp, seen.read || seen);
    report(next.calibrating ? 'calibrating' : 'tracking');
  }

  function closeCamera() { stream?.getTracks().forEach((t) => t.stop()); stream = null; video.srcObject = null; }

  async function start() {
    if (running) return;
    const mine = ++session;
    info.error = '';
    if (!navigator.mediaDevices?.getUserMedia) { report('unsupported'); throw new Error('no camera api'); }
    report('asking');
    let opened;
    try { opened = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false }); }
    catch (error) {
      info.error = `${error?.name}: ${error?.message}`;
      if (mine === session) report({ NotAllowedError: 'denied', SecurityError: 'denied', NotFoundError: 'nocamera', NotReadableError: 'busy' }[error?.name] || 'nocamera');
      throw error;
    }
    if (mine !== session) { opened.getTracks().forEach((t) => t.stop()); return; }   // 기다리는 동안 껐다
    stream = opened; video.srcObject = stream;
    report('loading');
    try { await video.play(); await load(); }
    catch (error) { info.error = String(error?.message || error); if (mine === session) { closeCamera(); report('offline'); } throw error; }
    if (mine !== session) return;
    running = true; memory = {}; act = null; lastPose = null; lastTime = -1; turn = 0; info.cost = info.fps = 0;
    lastSeen = lastStamp = performance.now();
    if (useGnm) gnm.start();
    gnmFace = null; gnmStamp = faceStamp = lastStamp;
    report('calibrating'); tick();
    loadPose();                              // 얼굴부터 따라 하게 하고, 몸 인식은 뒤에서 받아 온다
  }
  function stop() { session++; running = false; gnm?.stop(); cancelAnimationFrame(raf); closeCamera(); act = null; onAct(null); report('off'); }

  return {
    start, stop, info, loadSegmenter,
    recenter() { memory = {}; gnm?.reset(); },
    setGnm(on) { useGnm = info.gnm = on; wasLinked = false; gnmFace = null; memory = {}; act = null; if (on && running) gnm.start(); else gnm.stop(); },
    setArms(on) { info.arms = on; info.armsOff = ''; info.cost = 0; turn = 0; if (on && running) loadPose(); },
  };
}
