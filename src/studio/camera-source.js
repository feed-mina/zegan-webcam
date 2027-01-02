// A: explicitly enabled, independent local camera, never uploaded.
import {copyVideoFrame} from './calibration-helper.js';
export function createCameraSource({ media, makeVideo, now = () => performance.now(), schedule = (fn) => setTimeout(fn, 80), cancel = clearTimeout, onFrame = () => {}, onChange = () => {} }) {
  let generation = 0, stream, video, ticket, last = -1, sequence = 0;
  let state = 'idle', lastAt = null;
  const info = () => ({ state, frames: sequence, lastAt, width:video?.videoWidth||0, height:video?.videoHeight||0 });
  const change = (next) => { state = next; onChange(info()); };
  const release = (s) => s?.getTracks().forEach(t => t.stop());
  function stop(next = 'idle') {
    generation++;
    if (ticket != null) cancel(ticket);
    ticket = null;
    release(stream); stream = null;
    if (video) { video.pause(); video.srcObject = null; video = null; }
    change(next);
  }
  async function devices(primaryId) {
    return (await media.enumerateDevices()).filter(d => d.kind === 'videoinput' && d.deviceId && d.deviceId !== primaryId);
  }
  async function start(deviceId, primaryId) {
    if (!deviceId || !primaryId || deviceId === primaryId) throw new Error('보조 카메라를 별도로 선택하세요.');
    stop(); const token = generation; sequence = 0; last = -1; lastAt = null; change('opening');
    try {
      const incoming = await media.getUserMedia({ audio: false, video: { deviceId: { exact: deviceId }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 12, max: 15 } } });
      if (token !== generation) { release(incoming); return false; }
      stream = incoming;
      const track = stream.getVideoTracks()[0]; if (!track) throw new Error('영상 트랙 없음');
      const actual = track.getSettings?.().deviceId;
      if (actual && actual === primaryId) throw new Error('기본 카메라와 동일합니다.');
      track.addEventListener('ended', () => { if (token === generation) stop('lost'); }, { once: true });
      video = makeVideo(); video.muted = true; video.playsInline = true; video.srcObject = stream;
      await video.play();
      if (token !== generation) return false;
      change('running');
      function tick() {
        if (token !== generation) return;
        if (video.readyState >= 2 && video.currentTime !== last) {
          last = video.currentTime; lastAt = now();
          onFrame({ sourceId: 'aux', sequence: ++sequence, stamp: lastAt, clock: 'browser-arrival', video });
          onChange(info());
        }
        if (token === generation) ticket = schedule(tick);
      }
      tick(); return true;
    } catch (error) { if (token !== generation) return false; stop('error'); throw error; }
  }
  return { devices, start, stop, info, copyFrame(canvas) { if(state!=='running')throw Error('보조 카메라를 먼저 켜세요.');return copyVideoFrame(video,canvas); } };
}
