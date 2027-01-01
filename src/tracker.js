/*
 * 웹캠을 켜고 얼굴(그리고 원하면 몸)을 읽는다. 2026-12-06 시제품에서 돌아간 것과 같은 버전을 쓴다.
 * 인식 프로그램과 모델 파일만 인터넷에서 받아 온다. 영상은 이 페이지 밖으로 나가지 않는다.
 */
import { faceOf, handsOf, poseOf } from './results.js'; import { solve, smooth, clamp } from './solve.js'; import { createApart } from './apart.js'; import { createCrowd, takeOut } from './people/crowd.js'; import { headOfBody, headOfFace } from './people/heads.js';

const LIBRARY = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/';
const MODELS = {
  face: MODEL + 'face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  pose: MODEL + 'pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  hands: MODEL + 'hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  parts: MODEL + 'image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite',
};

/** 인식 프로그램마다 켜는 방법 */
const OPTIONS = {
  FaceLandmarker: { baseOptions: { modelAssetPath: MODELS.face }, numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true },
  PoseLandmarker: { baseOptions: { modelAssetPath: MODELS.pose }, numPoses: 1 }, HandLandmarker: { baseOptions: { modelAssetPath: MODELS.hands }, numHands: 2 },
};
/** 따로 돌릴 때, 느린 컴퓨터로 보는 기준을 이만큼 늦춘다 */
const ROOMY = 1.8;
export const FRAMES = { request: (f) => requestAnimationFrame(f), cancel: (id) => cancelAnimationFrame(id) };

/** frames: 읽을 때를 알려 주는 시계 (방송 화면은 가려져도 멈추지 않는 시계를 넣는다). apart: 읽기를 따로 돌려서 그리기를 막지 않는다. onPeople(사람들): 두 사람 보기(setPeople)를 켰을 때 누가 어디 있는지. onFirst(): 1번이 다른 사람이 되었거나 읽는 방법이 바뀌어서 정면을 다시 잡아야 할 때. 나머지 on…은 늘 1번만 받는다 */
export function createTracker({ video, onAct, onStatus, onFace = () => {}, onBody = null, onPeople = () => {}, onFirst = () => {}, fingers = false, wantsFace = () => false, onPoints = () => {}, bodyAlone = false, gnm = null, size = { width: 640, height: 480 }, every = 45, loadVision = () => import(/* @vite-ignore */ LIBRARY + '/vision_bundle.mjs'), frames = FRAMES, apart = false, makeApart = () => createApart({ library: LIBRARY }), picture = () => createImageBitmap(video) }) {
  let vision = null, files = null, face = null, pose = null, hand = null, stream = null, running = false, raf = 0, session = 0;
  let memory = {}, act = null, lastTime = -1, lastStamp = 0, lastSeen = 0, turn = 0, lastPose = null, lastHands = [], status = '';
  let far = null, busy = false, useGnm = false, wasLinked = false, answered = false, gnmFace = null, gnmStamp = 0, faceStamp = 0, faceJob = null, misses = 0, quiet = 0, slips = 0, setup = Promise.resolve(), moving = false;
  const info = { fps: 0, cost: 0, delegate: '', arms: true, armsOff: '', fingers, fingersOff: '', pace: 2, error: '', gnm: false, apart: '', people: '' };
  const report = (s) => { if (s !== status) { status = s; onStatus(s); } };

  // 인식 프로그램은 두 개를 한꺼번에 켜면 서로 부딪친다. 줄을 세워 하나씩 켠다
  let line = Promise.resolve();
  const inTurn = (job) => (line = line.then(job, job));

  /** 따로 돌리기를 그만두고 화면과 한 줄로 읽는다. 켜 둔 것은 여기서 다시 켠다 */
  function nearby(error) {
    console.warn(error); const was = far; far = null; apart = false; info.apart = '안 됨 (' + String(error?.message || error).slice(0, 120) + ')'; face = pose = hand = null; was?.close();
    if (running) { lastSeen = performance.now(); load().then(() => running && loadPose()).catch((e) => { info.error = String(e?.message || e); }); }
  }
  // 그래픽 칩으로 먼저 해 보고, 안 되면 보통 칩으로 돌린다
  async function make(kind, options = OPTIONS[kind]) {
    if (apart && !useGnm) {
      // 얼굴부터 안 되면 따로 돌리기를 그만둔다. 몸이나 손만 안 되면 예전처럼 그것만 끈다
      try { far ||= makeApart(); const delegate = await far.open(kind, options); info.apart = '켜짐'; if (kind === 'FaceLandmarker') info.delegate = delegate; return { kind }; }
      catch (error) { if (kind !== 'FaceLandmarker') throw error; nearby(error); await loadLibrary(); }
    }
    for (const delegate of ['GPU', 'CPU']) {
      try {
        const made = await inTurn(() => vision[kind].createFromOptions(files, { ...options, baseOptions: { ...options.baseOptions, delegate }, runningMode: 'VIDEO' }));
        if (kind === 'FaceLandmarker') info.delegate = delegate; return made;
      } catch (error) { if (delegate === 'CPU') throw error; console.warn(error); }
    }
  }
  async function loadLibrary() {
    vision ||= await loadVision();
    files ||= await vision.FilesetResolver.forVisionTasks(LIBRARY + '/wasm');
  }
  async function load() {
    if (!apart || useGnm) await loadLibrary();
    face ||= await make('FaceLandmarker');
  }
  async function loadPose() {
    if (pose || !info.arms) return; const by = far;
    try { if (!far) await loadLibrary(); pose = await make('PoseLandmarker'); }
    catch (error) { if (by !== far) return; info.arms = false; info.armsOff = '몸 인식을 켜지 못함'; info.error = String(error?.message || error); return; }      // 따로 돌리기를 그만두는 중이면 nearby 가 다시 켠다
    // 손가락(약 8MB)은 원하는 화면에서만, 몸을 다 켠 다음에 받는다
    if (hand || !info.fingers) return;
    try { hand = await make('HandLandmarker'); }
    catch (error) { if (by !== far) return; info.fingers = false; info.fingersOff = '손가락 인식을 켜지 못함'; info.error = String(error?.message || error); }
  }

  /**
   * 켜 둔 채로 읽는 자리를 옮긴다. 시계는 바로 갈아 끼운다. 따로 돌리기는 뒤에서 다 켠 다음에 넘기고, 그동안에는 하던 대로 읽는다.
   * 그래서 방 화면에서 방송을 켜도 캐릭터가 멈추지 않고, 정면을 다시 잡지 않아도 된다. 따로 돌리지 못하면 하던 대로 둔다
   */
  async function move({ frames: clock = frames, apart: want = apart } = {}) {
    if (clock !== frames) { frames.cancel(raf); frames = clock; if (running) raf = frames.request(tick); }
    if (!want || apart || moving || useGnm) return; if (!stream && !face) { apart = true; return; }      // 아직 안 켰으면 처음부터 따로 켠다
    moving = true; let box = null;
    try {
      await setup.catch(() => {}); box = makeApart(); const done = {}, on = () => Object.entries({ FaceLandmarker: face, PoseLandmarker: pose, HandLandmarker: hand }).filter(([, v]) => v).map(([k]) => k);
      for (let kind; (kind = on().find((k) => !(k in done)));) { done[kind] = await box.open(kind, OPTIONS[kind]); await setup.catch(() => {}); }      // 켜는 사이에 손이나 몸이 늘었으면 그것도 켠다
      rest(); const old = [face, pose, hand]; far = box; apart = true; info.apart = '켜짐'; info.delegate = done.FaceLandmarker || info.delegate; info.cost = turn = slips = 0;
      face &&= { kind: 'FaceLandmarker' }; pose &&= { kind: 'PoseLandmarker' }; hand &&= { kind: 'HandLandmarker' }; for (const o of old) o?.close?.();
    } catch (error) { console.warn(error); box?.close(); info.apart = '안 됨 (' + String(error?.message || error).slice(0, 120) + ')'; } finally { moving = false; }
  }

  // 사진에서 머리카락, 피부, 옷을 나누는 모델(약 16MB). "내 모습 읽기"를 누를 때만 받는다.
  // 열 번만 쓰므로 빠른 그래픽 칩 대신 어디서나 똑같이 도는 보통 칩으로 돌린다
  async function loadSegmenter() {
    await loadLibrary();
    return inTurn(() => vision.ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetPath: MODELS.parts, delegate: 'CPU' }, runningMode: 'IMAGE', outputCategoryMask: true, outputConfidenceMasks: false }));
  }

  const readFace = (stamp) => faceOf(face.detectForVideo(video, stamp));
  // GNM 을 쓸 때는 MediaPipe 얼굴 읽기를 받지도 않고 쉰다. 서버가 끊겼거나 '누구인지, 어떤 모습인지' 볼 때만 그제야 받는다
  function borrowFace(stamp) {
    if (face) return readFace(stamp);
    lastSeen = stamp;
    faceJob ||= load().catch((error) => { info.error = String(error?.message || error); setTimeout(() => { faceJob = null; }, 5000); });
    return null;
  }
  function readGnm(stamp) {
    const linked = gnm.info.state === '켜짐';
    if (linked !== wasLinked) { wasLinked = linked; answered = false; gnmFace = null; gnmStamp = stamp; memory = {}; }   // 읽는 쪽이 바뀌면 정면을 다시 잡는다
    if (!linked) { if (gnm.info.state === '끊김') return borrowFace(stamp); lastSeen = stamp; return null; }
    gnm.send(video, stamp);
    const got = gnm.take();
    // 연결된 뒤 첫 답이 오기 전에는 얼굴이 없다고 말하지 않는다
    if (!got && gnmFace === null && !answered && stamp - gnmStamp < 6000) lastSeen = stamp;
    if (got) { answered = true; quiet = 0; gnmFace = got.face; gnmStamp = stamp; if (gnmFace?.points) onPoints(gnmFace.points, stamp); } else if (++quiet > 5 && stamp - gnmStamp > 6000) gnmFace = null;
    let read = null;
    if (gnmFace && wantsFace() && stamp - faceStamp > 300) { faceStamp = stamp; read = borrowFace(stamp); }
    return gnmFace && { ...gnmFace, landmarks: read?.landmarks || null, read };
  }

  function tick() {
    if (!running) return;
    raf = frames.request(tick);
    const stamp = performance.now();
    // 캐릭터가 1초에 12번 움직이므로 1초에 20번쯤만 읽어도 충분하다
    if (busy || video.readyState < 2 || video.currentTime === lastTime || stamp - lastStamp < every) return;
    const dt = clamp((stamp - lastStamp) / 1000, 0.001, 0.25);
    lastTime = video.currentTime; lastStamp = stamp;
    if (info.people === '켜짐' && !useGnm) { together(stamp, dt); return; }
    // 이번에 읽을 것: 얼굴은 늘, 몸과 손은 번갈아
    let body = ''; if (info.arms) { if (pose && turn++ % 2 === 0) body = 'pose'; else if (hand && info.fingers && turn % info.pace === 0) body = 'hand'; }
    if (far && !useGnm) { if (face) lookFar(stamp, dt, body); else lastSeen = stamp; return; }
    let seen;
    try {
      seen = useGnm ? readGnm(stamp) : borrowFace(stamp);
      if (body === 'pose') lastPose = poseOf(pose.detectForVideo(video, stamp)); else if (body === 'hand') lastHands = handsOf(hand.detectForVideo(video, stamp));
    } catch (error) { info.error = String(error?.message || error); return; }
    settle(seen, stamp, dt, performance.now() - stamp);
  }
  /** 사진 한 장을 일꾼에게 보내고, 답이 오면 이어서 한다. 답을 기다리는 동안 화면은 계속 그린다 */
  async function lookFar(stamp, dt, body) {
    const mine = session; busy = true;
    try {
      const kinds = ['FaceLandmarker', ...(body === 'pose' ? ['PoseLandmarker'] : body === 'hand' ? ['HandLandmarker'] : [])], { out, cost } = await far.look(await picture(), stamp, kinds); if (mine !== session || !running) return;
      if (out.PoseLandmarker) lastPose = poseOf(out.PoseLandmarker); if (out.HandLandmarker) lastHands = handsOf(out.HandLandmarker); slips = 0; settle(faceOf(out.FaceLandmarker), stamp, dt, cost, ROOMY);
    } catch (error) { if (mine === session && far && ++slips > 2) nearby(error); } finally { busy = false; }
  }
  /** 읽은 것을 연기 값으로 바꿔 넘긴다. slack: 따로 돌릴 때는 읽기가 느려도 화면이 안 끊기므로, 팔과 손가락을 늦게 끈다 */
  function settle(seen, stamp, dt, cost, slack = 1) {
    if (!info.arms) { lastPose = null; lastHands = []; } else if (!info.fingers) lastHands = [];
    info.cost = info.cost ? info.cost * 0.92 + cost * 0.08 : cost;
    info.fps = info.fps ? info.fps * 0.92 + (1 / dt) * 0.08 : 1 / dt;
    // 느린 컴퓨터에서는 팔을 저절로 끄고 얼굴에 힘을 몰아준다
    // 손은 팔 자리를 짐작하는 데도 쓰므로, 끄기 전에 먼저 드문드문 읽어 본다
    if (hand && info.arms && info.fingers && turn > 40 && info.cost > 90 * slack && info.pace === 2) { info.pace = 6; info.cost = 0; turn = 0; }
    else if (hand && info.arms && info.fingers && turn > 40 && info.cost > 100 * slack) { info.fingers = false; info.fingersOff = '컴퓨터가 느려서 저절로 끔'; info.cost = 0; turn = 0; }
    else if (info.arms && pose && turn > 40 && info.cost > 110 * slack) { info.arms = false; info.armsOff = '컴퓨터가 느려서 저절로 끔'; info.cost = 0; }

    const next = solve(seen, lastPose, memory, dt, video.videoWidth / video.videoHeight || 4 / 3);
    // 온몸이 보이게 물러서면 얼굴이 작아 못 찾는다. bodyAlone 이면 몸만 보여도 계속 따라 한다
    if (next.found || (bodyAlone && lastPose)) { act = smooth(act, next, dt); lastSeen = stamp; misses = 0; } else misses++;
    // 화면이 잠깐 멈춘 시간은 얼굴이 없던 시간이 아니다. 연달아 못 봤을 때만 놓친 것으로 본다
    if (misses > 3 && stamp - lastSeen > 700) { act = null; onAct(null); report('lost'); return; }
    onAct(act, next.found); onBody?.(lastPose, lastHands, dt); if (seen?.landmarks) lastFace = seen.landmarks; else if (lastPose) lastFace = null;      // 몸만 보이면 얼굴 자리는 지난 것이다
    if (next.found && seen?.landmarks) onFace(seen.landmarks, stamp, seen.read || seen);
    report(next.calibrating || !act ? 'calibrating' : 'tracking');
  }

  // ── 두 사람 보기 ── 읽는 도구를 한 벌 더 켜고, 번호표를 달아 한 번에 한 사람씩 번갈아 읽는다. 캐릭터는 1번만 따라 한다
  let pair = false, crowd = null, gathering = null, lastFace = null, stuck = 0;
  const shift = (state) => { info.people = state; onPeople(state === '켜짐' ? crowd.people : []); };
  /** 화면 쪽에만 켠다. 켜는 사이에 읽기가 일꾼에게 넘어갔으면(move) 쓸 일이 없으니 닫고 비워 둔다 */
  const here = async (kind, options) => { if (apart) return null; const made = await make(kind, options); if (!apart) return made; made?.close?.(); return null; };
  /** 둘째 사람 몫의 도구와, 전체 화면에서 얼굴만 찾는 작은 도구를 켠다. 이미 켠 것은 다시 켜지 않는다 */
  async function gather() {
    crowd ||= createCrowd({ video }); await load(); const two = crowd.tools[1]; two.face ||= await here('FaceLandmarker');
    crowd.scout ||= await here('FaceDetector', { baseOptions: { modelAssetBuffer: takeOut(new Uint8Array(await (await fetch(MODELS.face)).arrayBuffer()), 'face_detector.tflite') } });
    if (info.arms) two.pose ||= await here('PoseLandmarker');
  }
  /** 다 켤 때까지는 한 사람을 읽던 대로 읽고, 다 켜지면 지금 읽던 사람을 1번으로 둔다. 읽기를 따로 돌리는 화면(방송)은 사진마다 일꾼에게 물어야 해서 아직 한 사람만 본다 */
  async function join() {
    const mine = session; if (useGnm || apart) { shift('쉼'); return; } shift('준비 중');
    try { await (gathering ||= gather().finally(() => { gathering = null; })); }
    catch (error) { info.error = String(error?.message || error); if (pair && !apart && mine === session) shift('못 켬'); return; }
    if (!pair || !running || useGnm || apart || mine !== session) return; const W = video.videoWidth, H = video.videoHeight;
    crowd.start(act && ((lastFace && headOfFace(lastFace, W, H)) || (lastPose && headOfBody(lastPose.landmarks, W, H))), performance.now()); stuck = 0; shift('켜짐');
  }
  function together(stamp, dt) {
    let got; Object.assign(crowd.tools[0], { face, pose });
    try { got = crowd.look(stamp, { arms: info.arms, hand: info.fingers ? hand : null, pace: info.pace }); stuck = 0; } catch (error) { info.error = String(error?.message || error); if (++stuck > 5) alone('못 켬'); return; }      // 자꾸 안 되면 한 사람 읽기로 돌아간다
    const first = crowd.first; onPeople(crowd.people);
    if (first?.fresh) { first.fresh = false; memory = {}; lastPose = null; lastHands = []; onFirst(); }      // 1번이 다른 사람이 되었으니 정면을 다시 잡는다
    if (!first) { lastPose = lastFace = null; lastHands = []; settle(null, stamp, dt, info.cost); return; }
    if (got.person !== first) return;
    turn++; if (got.pose !== undefined) lastPose = got.pose; if (got.hands) lastHands = got.hands;
    settle(got.face, stamp, got.dt, performance.now() - stamp);
  }
  /** 한 사람 보기로 돌아간다. 1번을 보던 도구가 그대로 이어서 읽되, 이제 전체 화면을 읽으니 정면은 다시 잡는다 */
  function alone(state = '') {
    if (crowd?.first?.slot === 1) { const two = crowd.tools[1]; [face, two.face] = [two.face, face]; if (two.pose) [pose, two.pose] = [two.pose, pose]; }
    if (info.people === '켜짐') { memory = {}; onFirst(); } crowd?.clear(); shift(state);
  }
  /** 읽기를 일꾼에게 넘기면(move) 쉰다. 방 화면에서 방송 칸을 열 때다. 둘째 사람 몫의 도구는 더 쓸 일이 없어서 닫는다 */
  function rest() {
    if (info.people) alone('쉼'); if (!crowd) return; const two = crowd.tools[1], spare = [two.face, two.pose, crowd.scout];
    two.face = two.pose = crowd.scout = null; for (const tool of spare) tool?.close?.();
  }

  function closeCamera() { stream?.getTracks().forEach((t) => t.stop()); stream = null; video.srcObject = null; }

  /** given 을 주면 웹캠 대신 그 영상 흐름을 읽는다 (예시 인물) */
  async function start(given = null) {
    if (running) return;
    const mine = ++session;
    info.error = '';
    if (!given && !navigator.mediaDevices?.getUserMedia) { report('unsupported'); throw new Error('no camera api'); }
    report('asking');
    let opened;
    try { opened = given || await navigator.mediaDevices.getUserMedia({ video: { ...size, facingMode: 'user' }, audio: false }); }
    catch (error) {
      info.error = `${error?.name}: ${error?.message}`;
      if (mine === session) report({ NotAllowedError: 'denied', SecurityError: 'denied', NotFoundError: 'nocamera', NotReadableError: 'busy' }[error?.name] || 'nocamera');
      throw error;
    }
    if (mine !== session) { opened.getTracks().forEach((t) => t.stop()); return; }   // 기다리는 동안 껐다
    stream = opened; video.srcObject = stream;
    report('loading');
    try { await video.play(); if (!useGnm) await (setup = load()); }
    catch (error) { info.error = String(error?.message || error); if (mine === session) { closeCamera(); report('offline'); } throw error; }
    if (mine !== session) return;
    running = true; memory = {}; act = null; lastPose = lastFace = null; lastHands = []; lastTime = -1; turn = 0; info.cost = info.fps = 0;
    lastSeen = lastStamp = performance.now();
    if (useGnm) gnm.start();
    gnmFace = null; gnmStamp = faceStamp = lastStamp;
    report('calibrating'); tick();
    setup = loadPose(); setup.then(() => { if (pair && mine === session) join(); }, () => {});      // 얼굴부터 따라 하게 하고, 몸 인식은 뒤에서 받아 온다. 두 사람 보기는 그다음에 켠다
  }
  function stop() { session++; running = false; gnm?.stop(); frames.cancel(raf); closeCamera(); if (info.people) alone(); act = null; onAct(null); report('off'); }

  return {
    start, stop, move, info, loadSegmenter,
    recenter() { memory = {}; gnm?.reset(); },
    get crowd() { return pair && info.people === '켜짐' ? crowd : null; },
    /** 두 사람 보기 켜고 끄기. GNM 으로 읽는 동안에는 쉰다 (서버가 얼굴을 하나만 읽는다). 읽기를 일꾼에게 넘긴 뒤에도 쉰다 (방송 칸을 연 뒤) */
    setPeople(on) { if (pair === on) return; pair = on; if (!on) alone(); else if (running) join(); },
    /** 1번과 2번을 맞바꾼다 */
    swapPeople() { crowd?.badges.swap(); },
    setGnm(on) { useGnm = info.gnm = on; wasLinked = false; gnmFace = null; memory = {}; act = null; if (on && running) gnm.start(); else gnm.stop(); if (pair && running) { crowd?.clear(); join(); } },
    setArms(on) { info.arms = on; info.armsOff = ''; info.pace = 2; if (on && fingers) { info.fingers = true; info.fingersOff = ''; } info.cost = 0; turn = 0; if (on && running) { setup = loadPose(); setup.then(() => { if (pair && crowd && !apart) return gather(); }).catch((error) => { info.error = String(error?.message || error); }); } },
  };
}
