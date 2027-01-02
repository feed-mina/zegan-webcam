/*
 * 웹캠을 켜고 얼굴(그리고 원하면 몸)을 읽는다. 2026-12-06 시제품에서 돌아간 것과 같은 버전을 쓴다.
 * 인식 프로그램과 모델 파일만 인터넷에서 받아 온다. 영상은 이 페이지 밖으로 나가지 않는다.
 */
import { faceOf, handsOf, poseOf } from './results.js'; import { solve, smooth, clamp, nodOf } from './solve.js'; import { createApart } from './apart.js'; import { createCrowd, takeOut } from './people/crowd.js'; import { gap, headOfBody, headOfFace } from './people/heads.js'; import { whyNot } from './hints.js';

const LIBRARY = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/';
const MODELS = {
  face: MODEL + 'face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  pose: MODEL + 'pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  hands: MODEL + 'hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  parts: MODEL + 'image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite',
};

/** 인식 프로그램마다 켜는 방법. 두 사람 보기는 얼굴과 몸을 하나씩 더 켜고, 그 이름 뒤에 2 를 붙인다 */
const OPTIONS = {
  FaceLandmarker: { baseOptions: { modelAssetPath: MODELS.face }, numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true },
  PoseLandmarker: { baseOptions: { modelAssetPath: MODELS.pose }, numPoses: 1 }, HandLandmarker: { baseOptions: { modelAssetPath: MODELS.hands }, numHands: 2 },
};
/** 따로 돌릴 때, 느린 컴퓨터로 보는 기준을 이만큼 늦춘다 */
const ROOMY = 1.8;
export const FRAMES = { request: (f) => requestAnimationFrame(f), cancel: (id) => cancelAnimationFrame(id) };

/** frames: 읽을 때를 알려 주는 시계 (방송 화면은 가려져도 멈추지 않는 시계를 넣는다). apart: 읽기를 따로 돌려서 그리기를 막지 않는다. onPeople(사람들): 두 사람 보기(setPeople)를 켰을 때 누가 어디 있는지. onFirst(): 1번이 다른 사람이 되었거나 읽는 방법이 바뀌어서 정면을 다시 잡아야 할 때. onSecond({ face, pose, dt, fresh }, 시각): 2번을 읽을 때마다. 2번이 나가면 null. 나머지 on…은 늘 1번만 받는다 */
export function createTracker({ video, onAct, onStatus, onFace = () => {}, onBody = null, onPoseFrame = () => {}, onPeople = () => {}, onFirst = () => {}, onSecond = () => {}, fingers = false, wantsFace = () => false, onPoints = () => {}, bodyAlone = false, gnm = null, size = { width: 640, height: 480 }, every = 45, loadVision = () => import(/* @vite-ignore */ LIBRARY + '/vision_bundle.mjs'), frames = FRAMES, apart = false, makeApart = () => createApart({ library: LIBRARY }), picture = (from = video) => createImageBitmap(from) }) {
  let vision = null, files = null, face = null, pose = null, hand = null, stream = null, running = false, raf = 0, session = 0;
  let memory = {}, act = null, lastTime = -1, lastStamp = 0, lastSeen = 0, turn = 0, lastPose = null, lastHands = [], status = '';
  let far = null, busy = false, useGnm = false, wasLinked = false, answered = false, gnmFace = null, gnmStamp = 0, faceStamp = 0, faceJob = null, misses = 0, quiet = 0, slips = 0, setup = Promise.resolve(), moving = false;
  // 두 사람 보기: 켜 두었나, 사람을 나눠 읽는 일, 먼저 있던 사람의 자리, 마지막으로 본 몸과 끄덕인 각, 정면을 이어 쓸 사람, 이어서 안 된 횟수, 지금 2번, 마지막으로 둘러본 때, 이어서 둘로 보인 횟수, 도구를 켜는 줄, 얼굴 찾는 도구를 켜는 방법, 일꾼이 이번에 쓴 시간
  let pair = false, crowd = null, home = null, known = null, nod = null, carry = null, stuck = 0, second = null, peeked = 0, twice = 0, order = Promise.resolve(), detector = null, spent = 0;
  const info = { fps: 0, cost: 0, delegate: '', arms: true, armsOff: '', fingers, fingersOff: '', pace: 2, error: '', gnm: false, apart: '', people: '' };
  const report = (s) => { if (s !== status) { status = s; onStatus(s); } };

  // 인식 프로그램은 두 개를 한꺼번에 켜면 서로 부딪친다. 줄을 세워 하나씩 켠다
  let line = Promise.resolve();
  const inTurn = (job) => (line = line.then(job, job));

  /** 따로 돌리기를 그만두고 화면과 한 줄로 읽는다. 켜 둔 것은 여기서 다시 켠다 */
  function nearby(error) {
    console.warn(error); const was = far; far = null; apart = false; info.apart = '안 됨 (' + String(error?.message || error).slice(0, 120) + ')'; face = pose = hand = null; was?.close(); if (crowd) { afresh(); crowd = null; shift(''); }
    if (running) { lastSeen = performance.now(); load().then(() => running && loadPose()).then(() => { if (pair && running) join(); }).catch((e) => { info.error = String(e?.message || e); }); }
  }
  /** 일꾼에게 맡긴 도구. 화면 쪽 도구와 똑같이 부르되 답은 기다려야 한다. 일꾼이 읽는 데 쓴 시간(spent)은 따로 모은다. 답을 기다린 시간에는 화면을 그린 시간도 섞여 있어서다 */
  const remote = (key) => ({ key, detectForVideo: async (from, stamp) => { const { out, cost } = await far.look(await picture(from), stamp, [key]); spent += cost; return out[key]; } });
  // 그래픽 칩으로 먼저 해 보고, 안 되면 보통 칩으로 돌린다. key: 같은 도구를 하나 더 켤 때 붙이는 이름
  async function make(kind, options = OPTIONS[kind], key = kind) {
    if (apart && !useGnm) {
      // 얼굴부터 안 되면 따로 돌리기를 그만둔다. 몸이나 손만 안 되면 예전처럼 그것만 끈다
      try { far ||= makeApart(); const delegate = await far.open(kind, options, key); info.apart = '켜짐'; if (key === 'FaceLandmarker') info.delegate = delegate; return remote(key); }
      catch (error) { if (key !== 'FaceLandmarker') throw error; nearby(error); await loadLibrary(); }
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
      const settled = () => Promise.allSettled([setup, order]), two = () => crowd?.tools[1], on = () => Object.entries({ FaceLandmarker: face, PoseLandmarker: pose, HandLandmarker: hand, FaceDetector: crowd?.scout, FaceLandmarker2: two()?.face, PoseLandmarker2: two()?.pose }).filter(([, v]) => v).map(([k]) => k);
      await settled(); box = makeApart(); const done = {};
      for (let key; (key = on().find((k) => !(k in done)));) { const kind = key.replace('2', ''); done[key] = await box.open(kind, kind === 'FaceDetector' ? detector : OPTIONS[kind], key); await settled(); }      // 켜는 사이에 손이나 몸, 둘째 몫이 늘었으면 그것도 켠다
      const old = [face, pose, hand, crowd?.scout, two()?.face, two()?.pose]; far = box; apart = true; info.apart = '켜짐'; info.delegate = done.FaceLandmarker || info.delegate; info.cost = turn = slips = 0;
      face &&= remote('FaceLandmarker'); pose &&= remote('PoseLandmarker'); hand &&= remote('HandLandmarker'); if (crowd) { crowd.scout &&= remote('FaceDetector'); two().face &&= remote('FaceLandmarker2'); two().pose &&= remote('PoseLandmarker2'); } for (const o of old) o?.close?.();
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
    if (info.people === '기다림' && !useGnm && stamp - peeked > (twice ? 250 : 1000)) { peek(stamp); return; }
    // 이번에 읽을 것: 얼굴은 늘, 몸과 손은 번갈아
    let body = ''; if (info.arms) { if (pose && turn++ % 2 === 0) body = 'pose'; else if (hand && info.fingers && turn % info.pace === 0) body = 'hand'; }
    if (far && !useGnm) { if (face) lookFar(stamp, dt, body); else lastSeen = stamp; return; }
    let seen;
    try {
      seen = useGnm ? readGnm(stamp) : borrowFace(stamp);
      if (body === 'pose') { lastPose = poseOf(pose.detectForVideo(video, stamp)); onPoseFrame(lastPose, stamp); } else if (body === 'hand') lastHands = handsOf(hand.detectForVideo(video, stamp));
    } catch (error) { info.error = String(error?.message || error); return; }
    settle(seen, stamp, dt, performance.now() - stamp);
  }
  /** 사진 한 장을 일꾼에게 보내고, 답이 오면 이어서 한다. 답을 기다리는 동안 화면은 계속 그린다 */
  async function lookFar(stamp, dt, body) {
    const mine = session; busy = true;
    try {
      const eye = face.key, limb = { pose, hand }[body]?.key, { out, cost } = await far.look(await picture(), stamp, [eye, ...(limb ? [limb] : [])]); if (mine !== session || !running) return;
      if (body === 'pose') { lastPose = poseOf(out[limb]); onPoseFrame(lastPose, stamp); } if (body === 'hand') lastHands = handsOf(out[limb]); slips = 0; settle(faceOf(out[eye]), stamp, dt, cost, ROOMY);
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
    onAct(act, next.found); onBody?.(lastPose, lastHands, dt); if (pair) stay(seen, stamp);
    if (next.found && seen?.landmarks) onFace(seen.landmarks, stamp, seen.read || seen);
    report(next.calibrating || !act ? 'calibrating' : 'tracking');
  }

  // ── 두 사람 보기 ── 혼자일 때는 읽던 대로 읽으면서 1초에 한 번 얼굴이 둘인지만 본다(기다림). 둘째가 오면 읽는 도구를 한 벌 더 켜고(준비 중), 번호표를 달아 한 번에 한 사람씩 번갈아 읽는다(켜짐)
  const shift = (state) => { info.people = state; if (second && state !== '켜짐') { second = null; onSecond(null); } onPeople(state === '켜짐' ? crowd.people : []); };
  /** 먼저 있던 사람의 자리(home)를 이어 간다. 친구가 와서 내가 돌아보면 얼굴 읽기가 친구에게 옮겨 가기 쉽다. 그래서 가까운 자리로 이어질 때만 따라가고, 3초 동안 이어지지 않으면 새로 잡는다 */
  function stay(seen, t) {
    if (seen?.matrix) nod = nodOf(seen.matrix); const W = video.videoWidth, H = video.videoHeight, heads = seen?.landmarks ? [headOfFace(seen.landmarks, W, H)] : []; if (lastPose !== known) { known = lastPose; const h = lastPose && headOfBody(lastPose.landmarks, W, H); if (h) heads.push(h); }
    const same = home && heads.find((h) => gap(h, home) < 1); if (same) home = { ...same, t }; else if (!home || t - home.t > 3000) home = heads[0] ? { ...heads[0], t } : null;
  }
  /** 전체 화면에서 얼굴만 찾는 작은 도구를 켠다. both 면 둘째 사람 몫의 도구도 켠다. 이미 켠 것은 다시 켜지 않는다 */
  const gather = (both) => (order = order.catch(() => {}).then(async () => {
    const group = crowd ||= createCrowd({ video }), two = group.tools[1]; await load();
    detector ||= { baseOptions: { modelAssetBuffer: takeOut(new Uint8Array(await (await fetch(MODELS.face)).arrayBuffer()), 'face_detector.tflite') } }; group.scout ||= await make('FaceDetector', detector); if (!both) return;
    two.face ||= await make('FaceLandmarker', OPTIONS.FaceLandmarker, 'FaceLandmarker2'); if (info.arms) two.pose ||= await make('PoseLandmarker', OPTIONS.PoseLandmarker, 'PoseLandmarker2');
  }));
  /** 도구를 켠다. 그사이 그만두었거나 못 켰으면 false */
  async function ready(both) {
    const mine = session, by = far; try { await gather(both); } catch (error) { if (by !== far) return false; info.error = String(error?.message || error); if (pair && mine === session) shift('못 켬'); return false; }      // 따로 돌리기를 그만두는 중이면 nearby 가 다시 켠다
    return pair && running && !useGnm && mine === session && !!crowd?.scout;
  }
  async function join() { if (useGnm) { shift('쉼'); return; } shift('기다림'); peeked = Infinity; if (await ready(false)) peeked = twice = stuck = 0; }
  /** 읽는 동안 다른 것을 읽지 않는다. 일꾼에게 맡겼으면 답이 올 때까지 화면은 계속 그린다. 그사이 그만두었으면 null */
  async function ask(job) { const mine = session, group = crowd, state = info.people; busy = true; try { const got = await job(group); return mine === session && running && group === crowd && state === info.people ? got : null; } finally { busy = false; } }
  /** 자꾸 안 되면(한 사람 것만 늘 안 되어도) 그만둔다. 일꾼에게 맡겼으면 화면 쪽에서 모두 새로 켜 보고, 화면 쪽이면 한 사람 읽기로 돌아간다 */
  function trouble(error, most) { info.error = String(error?.message || error); if (!running || !pair || ++stuck <= most) return; stuck = 0; if (far) nearby(error); else alone('못 켬'); }
  /** 둘째가 왔나. 이어서 두 번 보여야 온 것으로 친다 */
  async function peek(stamp) { peeked = stamp; try { const n = await ask((c) => c.count(stamp, home && stamp - home.t < 400 ? home : null)); if (n === null) return; stuck = 0; twice = n > 1 ? twice + 1 : 0; } catch (error) { trouble(error, 3); } if (twice > 1 && info.people === '기다림') invite(); }
  /** 다 켤 때까지는 한 사람을 읽던 대로 읽고, 다 켜지면 지금 읽던 사람을 1번으로 둔다. 정면을 잡은 지 오래됐으면(얼굴을 60번 넘게 읽음) 그대로 이어 쓴다. 친구를 돌아보며 웃는 얼굴을 새 정면으로 삼지 않으려는 것이다 */
  async function invite() {
    shift('준비 중'); if (await ready(true)) { crowd.start(act && home, performance.now()); carry = memory.frames > 60 ? crowd.first : null; stuck = 0; shift('켜짐'); }
  }
  async function together(stamp, dt) {
    let got; spent = 0; Object.assign(crowd.tools[0], { face, pose });
    try { got = await ask((c) => c.look(stamp, { arms: info.arms, hand: info.fingers ? hand : null, pace: info.pace })); if (!got) return; stuck = Math.max(0, stuck - 0.5); } catch (error) { trouble(error, 5); return; }
    const first = crowd.first, had = second; second = crowd.people.find((p) => p.id > 1) || null; if (had && !second) onSecond(null); onPeople(crowd.people);
    if (first?.fresh && first !== carry) { first.fresh = false; memory = {}; lastPose = null; lastHands = []; onFirst(); }      // 1번이 다른 사람이 되었으니 정면을 다시 잡는다
    // 얼굴만 잘라 읽으면 화면 가운데에 있는 것처럼 읽혀서 고개 각이 조금 달라진다. 이어 쓰는 정면도 그만큼 옮긴다
    if (first?.fresh && got.person === carry && got.face?.matrix) { carry = null; first.fresh = false; memory.nod += nodOf(got.face.matrix) - nod; }
    if (got.person && got.person === second) { onSecond({ face: got.face, pose: got.pose, dt: got.dt, fresh: second.fresh }, stamp); second.fresh = false; }
    if (!first) { lastPose = null; lastHands = []; settle(null, stamp, dt, info.cost); return; }
    if (got.person !== first) return;
    turn++; if (got.pose !== undefined) lastPose = got.pose; if (got.hands) lastHands = got.hands;
    settle(got.face, stamp, got.dt, far ? spent : performance.now() - stamp, far ? ROOMY : 1);
  }
  /** 얼굴만 잘라 읽다가 전체 화면을 읽게 되면 정면을 다시 잡는다 */
  function afresh() { if (info.people === '켜짐') { memory = {}; home = null; onFirst(); } }
  /** 한 사람 보기로 돌아간다. 1번을 보던 도구가 그대로 이어서 읽되, 이제 전체 화면을 읽으니 정면은 다시 잡는다 */
  function alone(state = '') {
    if (crowd?.first?.slot === 1) { const two = crowd.tools[1]; [face, two.face] = [two.face, face]; if (two.pose) [pose, two.pose] = [two.pose, pose]; }
    afresh(); crowd?.clear(); if (state) { const { scout, tools: [, two] } = crowd; for (const tool of [scout, two.face, two.pose]) tool?.close?.(); crowd = null; } shift(state);      // 망가진 도구는 버린다. 단추를 껐다 켜면 새로 켠다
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
      if (mine === session) report(whyNot(error));
      throw error;
    }
    if (mine !== session) { opened.getTracks().forEach((t) => t.stop()); return; }   // 기다리는 동안 껐다
    stream = opened; video.srcObject = stream;
    report('loading');
    try { await video.play(); if (!useGnm) await (setup = load()); }
    catch (error) { info.error = String(error?.message || error); if (mine === session) { closeCamera(); report('offline'); } throw error; }
    if (mine !== session) return;
    running = true; memory = {}; act = null; lastPose = home = null; lastHands = []; lastTime = -1; turn = 0; info.cost = info.fps = 0;
    lastSeen = lastStamp = performance.now();
    if (useGnm) gnm.start();
    gnmFace = null; gnmStamp = faceStamp = lastStamp;
    report('calibrating'); tick();
    setup = loadPose(); setup.then(() => { if (pair && mine === session) join(); });      // 얼굴부터 따라 하게 하고, 몸 인식은 뒤에서 받아 온다
  }
  function stop() { session++; running = false; gnm?.stop(); frames.cancel(raf); closeCamera(); if (info.people) alone(); act = null; onAct(null); report('off'); }

  return {
    start, stop, move, info, loadSegmenter,
    recenter() { memory = {}; gnm?.reset(); },
    get crowd() { return pair && info.people === '켜짐' ? crowd : null; },
    /** 두 사람 보기 켜고 끄기. GNM 으로 읽는 동안에는 쉰다 (서버가 얼굴을 하나만 읽는다) */
    setPeople(on) { if (pair === on) return; pair = on; if (!on) alone(); else if (running) join(); },
    /** 1번과 2번을 맞바꾼다 */
    swapPeople() { crowd?.badges.swap(); },
    setGnm(on) { useGnm = info.gnm = on; wasLinked = false; gnmFace = null; memory = {}; act = null; if (on && running) gnm.start(); else gnm.stop(); if (pair && running) { crowd?.clear(); join(); } },
    setArms(on) { info.arms = on; info.armsOff = ''; info.pace = 2; if (on && fingers) { info.fingers = true; info.fingersOff = ''; } info.cost = 0; turn = 0; if (on && running) { setup = loadPose(); setup.then(() => { if (pair && ['준비 중', '켜짐'].includes(info.people)) return gather(true); }).catch((error) => { info.error = String(error?.message || error); }); } },
  };
}
