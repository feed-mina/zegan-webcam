import { createCameraSource } from './camera-source.js';
import { createAuxPose } from './aux-pose.js';

export function connectStudioCameras({ primary, isSample, media = navigator.mediaDevices }) {
  const $ = id => document.getElementById(id);
  const list = $('studio_camera_select'), start = $('studio_camera_start'), refresh = $('studio_camera_refresh'), stop = $('studio_camera_stop'), recognize = $('studio_pose_start'), status = $('studio_camera_status');
  const stateName = { idle:'꺼짐', opening:'준비 중', running:'작동 중', error:'오류', lost:'연결 끊김' };
  let error = '', choicesFor = '';
  const primaryId = () => !isSample() && primary.srcObject?.getVideoTracks?.()[0]?.readyState === 'live' ? primary.srcObject.getVideoTracks()[0].getSettings().deviceId : '';
  const pose = createAuxPose({ onChange: render });
  const camera = createCameraSource({ media, makeVideo: () => document.createElement('video'), onFrame: f => { void pose.offer(f); }, onChange: s => { if (s.state !== 'running' && s.state !== 'opening') pose.stop(); render(); } });
  function render() {
    const a = camera.info(), b = pose.info(), live = !!primaryId();
    status.textContent = error || ('수집: ' + stateName[a.state] + ' (' + a.frames + '장) / 인식: ' + stateName[b.state] + ' (' + b.processed + '장, 생략 ' + b.dropped + '장)' + (b.state === 'running' ? ', ' + (b.detected ? '자세 감지' : '자세 대기') : ''));
    refresh.disabled = !media || !live || a.state === 'opening';
    start.disabled = !live || choicesFor !== primaryId() || !list.value || a.state === 'opening' || a.state === 'running';
    stop.disabled = a.state === 'idle';
    recognize.disabled = a.state !== 'running' || b.state === 'opening' || b.state === 'running';
  }
  function end() { error = ''; camera.stop(); render(); }
  refresh.onclick = async () => {
    error = ''; list.replaceChildren(new Option('보조 카메라 선택', '')); choicesFor = '';
    const id = primaryId();
    try {
      if (!id) throw new Error('실제 기본 웹캠을 먼저 켜세요.');
      const devices = await camera.devices(id);
      if (id !== primaryId()) return;
      devices.forEach((d, i) => list.add(new Option(d.label || '카메라 ' + (i + 1), d.deviceId)));
      choicesFor = id;
      if (!devices.length) error = '다른 카메라가 없습니다. USB 웹캠 또는 가상 카메라 연결을 확인하세요.';
    } catch { error = '카메라 목록을 읽지 못했습니다. 권한을 확인하세요.'; }
    render();
  };
  list.onchange = render;
  start.onclick = async () => { error = ''; try { await camera.start(list.value, primaryId()); } catch { error = '보조 카메라 연결 실패. 장치 또는 권한을 확인하세요.'; render(); } };
  stop.onclick = end;
  recognize.onclick = async () => { error = ''; try { await pose.start(); } catch { error = '보조 자세 인식 모델을 시작하지 못했습니다.'; render(); } };
  // The primary tracker owns its stream; never stop it here.
  const check = () => { if (!primaryId() || (choicesFor && choicesFor !== primaryId())) { if (camera.info().state !== 'idle') end(); choicesFor = ''; } render(); };
  // Primary stream start is asynchronous; do not depend on the camera button alone.
  let timer = setInterval(check, 1000);
  window.addEventListener('pagehide', () => { end(); clearInterval(timer); });
  window.addEventListener('pageshow', e => { if (e.persisted) { clearInterval(timer); timer = setInterval(check, 1000); check(); } });
  render();
  return { stop: end, refresh: check };
}
