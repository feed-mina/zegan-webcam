import test from 'node:test';
import assert from 'node:assert/strict';
import { createCameraSource } from '../src/studio/camera-source.js';
import { createAuxPose } from '../src/studio/aux-pose.js';
function fixture() {
  const track = { stopped: 0, stop() { this.stopped++; }, getSettings: () => ({ deviceId: 'aux' }), addEventListener(type, fn) { this.ended = fn; } };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  const video = { readyState: 2, currentTime: 1, play: async () => {}, pause() {} };
  const frames = []; let next, constraints;
  const cam = createCameraSource({ media: { enumerateDevices: async () => [{kind:'videoinput',deviceId:'main'},{kind:'videoinput',deviceId:'aux'},{kind:'audioinput',deviceId:'mic'}], getUserMedia: async c => { constraints = c; return stream; } }, makeVideo: () => video, now: () => 12, schedule: f => { next = f; return 1; }, cancel: () => {}, onFrame: f => frames.push(f) });
  return { cam, track, video, stream, frames, tick: () => next(), constraints: () => constraints };
}
test('A: only distinct video devices, no audio, no repeated frames, isolated stop', async () => {
  const f = fixture();
  assert.deepEqual((await f.cam.devices('main')).map(x => x.deviceId), ['aux']);
  await assert.rejects(f.cam.start('main','main'));
  assert.equal(await f.cam.start('aux','main'), true);
  assert.equal(f.constraints().audio, false);
  assert.equal(f.constraints().video.deviceId.exact,'aux');
  f.tick(); assert.equal(f.frames.length,1);
  f.video.currentTime=2; f.tick();
  assert.equal(f.frames.length,2); assert.equal(f.frames[1].sourceId,'aux'); assert.equal(f.frames[1].clock,'browser-arrival');
  f.cam.stop(); f.tick(); assert.equal(f.track.stopped,1); assert.equal(f.frames.length,2); assert.equal(f.video.srcObject,null);
});
test('A: unplug stops collection',async () => {
  const f=fixture(); await f.cam.start('aux','main'); f.track.ended();
  assert.equal(f.cam.info().state,'lost'); assert.equal(f.track.stopped,1);
});
test('A: late permission result released after stop',async () => {
  let resolve, stopped=0; const camera=createCameraSource({ media:{getUserMedia:()=>new Promise(r=>resolve=r)},makeVideo:()=>{throw Error('must not construct');} });
  const opening=camera.start('aux','main'); camera.stop(); resolve({getTracks:()=>[{stop(){stopped++}}]});
  assert.equal(await opening,false); assert.equal(stopped,1);
});
test('B: one frame in flight, numeric latest pose, no video payload retained',async () => {
  let finish, closes=0, stopped=0;
  const worker = {open:async()=> 'CPU',look:()=>new Promise(r=>finish=r),close(){stopped++}};
  const p=createAuxPose({makeApart:()=>worker,bitmap:async()=>({close(){closes++}})});
  await p.start();
  const f={sourceId:'aux',sequence:1,stamp:10,clock:'browser-arrival',video:{}};
  const first=p.offer(f); await Promise.resolve();
  assert.equal(await p.offer({...f,sequence:2}),false);
  finish({out:{PoseLandmarker:{landmarks:[[{x:1,y:2,z:3,visibility:0.9,extra:'omit'}]],worldLandmarks:[[{x:1,y:2,z:3}]]}}});
  assert.equal(await first,true); assert.equal(p.info().processed,1); assert.equal(p.info().dropped,1);
  assert.equal(p.latest().image[0].extra,undefined); assert.equal(p.latest().video,undefined);
  p.stop(); assert.equal(p.latest(),null); assert.equal(stopped,1); assert.equal(closes,1);
});
test('B: stop during bitmap creation releases bitmap and never submits', async () => {
  let resolve, closed=0, called=0;
  const p=createAuxPose({makeApart:()=>({open:async()=> 'GPU',look(){called++},close(){}}),bitmap:()=>new Promise(r=>resolve=r)});
  await p.start(); const pending=p.offer({video:{},stamp:1}); p.stop(); resolve({close(){closed++}});
  assert.equal(await pending,false); assert.equal(closed,1); assert.equal(called,0);
});
