import { createCameraSource } from './camera-source.js';
import { createAuxPose } from './aux-pose.js';
import { createFrameSync } from './sync.js';
import { calibratePair } from './calibration.js';
import { createFusionView } from './fusion-view.js';
import { connectCalibrationHelper } from './calibration-helper.js';

export function connectStudioCameras({ primary, isSample, media = navigator.mediaDevices, onPair = () => {}, onReset = () => {} }) {
  const $ = id => document.getElementById(id);
  const list = $('studio_camera_select'), start = $('studio_camera_start'), refresh = $('studio_camera_refresh'), stop = $('studio_camera_stop'), recognize = $('studio_pose_start'), status = $('studio_camera_status');
  const stateName = { idle:'꺼짐', opening:'준비 중', running:'작동 중', error:'오류', lost:'연결 끊김' };
  let error = '', choicesFor = '', calibration = null, lastAux = null, primarySeq = 0, lastPair = null, note = '';
  const fusion = createFusionView({canvas:$('studio_fusion_canvas'),status:$('studio_fusion_status'),physicsStatus:$('studio_physics_status')});
  const sync = createFrameSync(), input = $('studio_calibration_json'), apply = $('studio_calibration_apply'), clear = $('studio_calibration_clear'), syncStatus = $('studio_sync_status');
  function resetCalibration() { calibration = null; lastAux = null; lastPair = null; sync.reset({primary:0,aux:0}); fusion.reset(); helper.clear(); onReset(); note = ''; }
  function push(frame) {
    if (!calibration || !primaryId() || pose.info().state !== 'running') return;
    const expected = calibration.sizes[frame.sourceId];
    if (frame.width !== expected[0] || frame.height !== expected[1]) { resetCalibration(); note = '카메라 해상도가 변경되었습니다. 다시 보정하세요.'; render(); return; }
    const pair = sync.push(frame); if (pair) { lastPair = pair; fusion.pair(pair, calibration.cameras); onPair(pair, calibration.cameras); } render();
  }
  const primaryId = () => !isSample() && primary.srcObject?.getVideoTracks?.()[0]?.readyState === 'live' ? primary.srcObject.getVideoTracks()[0].getSettings().deviceId : '';
  const pose = createAuxPose({ onChange: () => { const f = pose.latest(); if (f && f !== lastAux) { lastAux = f; push(f); } if (pose.info().state !== 'running' && calibration) resetCalibration(); render(); } });
  const camera = createCameraSource({ media, makeVideo: () => document.createElement('video'), onFrame: f => { void pose.offer(f); }, onChange: s => { if (s.state !== 'running' && s.state !== 'opening') { resetCalibration(); pose.stop(); } render(); } });
  const helper = connectCalibrationHelper({$,primary,copyAux:canvas=>camera.copyFrame(canvas),output:input});
  function render() {
    const a = camera.info(), b = pose.info(), live = !!primaryId(); helper.refresh(live&&a.state==='running');
    $('studio_camera_sizes').textContent='기본 '+(primary.videoWidth||0)+'×'+(primary.videoHeight||0)+' / 보조 '+a.width+'×'+a.height;
    status.textContent = error || ('수집: ' + stateName[a.state] + ' (' + a.frames + '장) / 인식: ' + stateName[b.state] + ' (' + b.processed + '장, 생략 ' + b.dropped + '장)' + (b.state === 'running' ? ', ' + (b.detected ? '자세 감지' : '자세 대기') : ''));
    refresh.disabled = !media || !live || a.state === 'opening';
    start.disabled = !live || choicesFor !== primaryId() || !list.value || a.state === 'opening' || a.state === 'running';
    stop.disabled = a.state === 'idle';
    recognize.disabled = a.state !== 'running' || b.state === 'opening' || b.state === 'running';
    apply.disabled = !live || b.state !== 'running'; clear.disabled = !calibration; $('studio_physics_apply').disabled = !calibration;
    syncStatus.textContent = note || (calibration ? '보정 적용: ' + sync.info().paired + '쌍, 시간차 ' + (lastPair ? lastPair.skewMs.toFixed(1) + 'ms' + (performance.now()-lastPair.stamp>1200?' (오래된 결과)':'') : '대기') : '실제 보정점 입력 전에는 통합하지 않습니다.');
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
  apply.onclick = () => {
    resetCalibration();
    try {
      const config = JSON.parse(input.value);
      if (!config.samePerson) throw Error('한 사람이 양쪽 화면에 보이는지 확인하세요.');
      const sizes = config.sizes;
      for (const id of ['primary','aux']) if (!Array.isArray(sizes?.[id]) || sizes[id].length !== 2 || !sizes[id].every(x => Number.isInteger(x) && x > 0)) throw Error('각 카메라의 영상 크기를 입력하세요.');
      const offset = config.offsetMs;
      sync.reset({primary:offset?.primary,aux:offset?.aux});
      calibration = { cameras: calibratePair(config), sizes };
      input.value = ''; // do not keep room coordinates in browser storage
      note = '';
    } catch (e) { resetCalibration(); note = e.message; }
    render();
  };
  clear.onclick = () => { resetCalibration(); input.value = ''; render(); };
  $('studio_physics_apply').onclick = () => { try { if (!calibration) return; fusion.setRoom(JSON.parse($('studio_physics_json').value)); $('studio_physics_json').value=''; } catch(e) { fusion.setRoom(null); $('studio_physics_status').textContent=e.message; } };
  $('studio_physics_clear').onclick = () => { fusion.setRoom(null); $('studio_physics_json').value=''; };
  start.onclick = async () => { error = ''; try { await camera.start(list.value, primaryId()); } catch { error = '보조 카메라 연결 실패. 장치 또는 권한을 확인하세요.'; render(); } };
  stop.onclick = end;
  recognize.onclick = async () => { error = ''; try { await pose.start(); } catch { error = '보조 자세 인식 모델을 시작하지 못했습니다.'; render(); } };
  // The primary tracker owns its stream; never stop it here.
  const check = () => { if (!primaryId() || (choicesFor && choicesFor !== primaryId())) { if (camera.info().state !== 'idle') end(); choicesFor = ''; } fusion.render(); render(); };
  // Primary stream start is asynchronous; do not depend on the camera button alone.
  let timer = setInterval(check, 1000);
  window.addEventListener('pagehide', () => { end(); clearInterval(timer); });
  window.addEventListener('pageshow', e => { if (e.persisted) { clearInterval(timer); timer = setInterval(check, 1000); check(); } });
  render();
  return { stop: end, refresh: check, pushPrimary(p, stamp) { if (!calibration) return; const image = (p?.landmarks || []).map(({x,y,z,visibility,presence}) => ({x,y,z,visibility,presence})); push({sourceId:'primary',sequence:++primarySeq,clock:'browser-arrival',stamp,image,width:primary.videoWidth,height:primary.videoHeight}); } };
}
