// B: no backlog, no video persistence; keep only latest numerical pose.
import { createApart } from '../apart.js';
const library = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const options = { baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task' }, numPoses: 1 };
const copyPoints = (points) => (points || []).map(({ x, y, z, visibility, presence }) => ({ x, y, z, visibility, presence }));
export function createAuxPose({ makeApart = () => createApart({ library }), bitmap = v => createImageBitmap(v), onChange = () => {} } = {}) {
  let worker, generation = 0, active = false, busy = false, latest = null;
  let state = 'idle', received = 0, processed = 0, dropped = 0, delegate = null, lastStamp = -1;
  const info = () => ({ state, received, processed, dropped, delegate, detected: !!latest?.image.length });
  const change = (next) => { state = next; onChange(info()); };
  function stop(next = 'idle') { generation++; active = false; busy = false; worker?.close(); worker = null; latest = null; change(next); }
  async function start() {
    stop(); const token = generation; received = processed = dropped = 0; delegate = null; lastStamp = -1;
    change('opening');
    try {
      worker = makeApart(); const current = worker;
      const result = await current.open('PoseLandmarker', options);
      if (token !== generation) return false;
      delegate = result; active = true; change('running'); return true;
    } catch (error) { if (token !== generation) return false; stop('error'); throw error; }
  }
  async function offer(frame) {
    if (!active) return false;
    received++;
    if (busy) { dropped++; return false; }
    const token = generation, current = worker; busy = true; let picture;
    try {
      picture = await bitmap(frame.video);
      if (token !== generation) return false;
      const stamp = Math.max(frame.stamp, lastStamp + 0.001); lastStamp = stamp;
      const { out } = await current.look(picture, stamp, ['PoseLandmarker']);
      if (token !== generation) return false;
      const pose = out.PoseLandmarker || {};
      latest = { sourceId: frame.sourceId, sequence: frame.sequence, stamp: frame.stamp, clock: frame.clock, width: frame.video.videoWidth, height: frame.video.videoHeight,
        image: copyPoints(pose.landmarks?.[0]), world: copyPoints(pose.worldLandmarks?.[0]) };
      processed++; onChange(info()); return true;
    } catch { if (token === generation) stop('error'); return false; }
    finally { try { picture?.close(); } catch {} if (token === generation) busy = false; }
  }
  return { start, stop, offer, info, latest: () => latest };
}
