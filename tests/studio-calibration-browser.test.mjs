// Real Chrome with generated canvas streams, not physical camera footage.
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import http from 'node:http';import os from 'node:os';import path from 'node:path';
import {browser,launch,nap} from './browser.mjs';
const root=path.resolve(import.meta.dirname,'..');
const html=fs.readFileSync(path.join(root,'src/room/index.html'),'utf8');
const script=`
import {createCameraSource} from '/camera-source.js';
import {connectCalibrationHelper} from '/calibration-helper.js';
const $=id=>document.getElementById(id);
const primary=document.createElement('video');primary.muted=true;primary.playsInline=true;
const source=(w,h,color)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,w,h);const stream=c.captureStream(10);let n=0;const timer=setInterval(()=>{ctx.fillRect(0,0,w,h);ctx.fillStyle=n++%2?'#ff0000':'#00ff00';ctx.fillRect(10,10,5,5);ctx.fillStyle=color;},100);return {stream,close(){clearInterval(timer);stream.getTracks().forEach(t=>t.stop());}};};
const a=source(320,240,'#222222'),b=source(640,360,'#333333');primary.srcObject=a.stream;await primary.play();
let helper;const camera=createCameraSource({media:{getUserMedia:async()=>b.stream},makeVideo:()=>document.createElement('video'),onChange(s){if(s.state==='idle'||s.state==='lost')helper?.clear();}});
helper=connectCalibrationHelper({$,primary,copyAux:c=>camera.copyFrame(c),output:$('studio_calibration_json')});
$('drawer_set').hidden=false;$('studio_cameras').open=true;$('studio_cal_helper').parentElement.open=true;$('studio_cal_helper').open=true;
await camera.start('aux','primary');helper.refresh(true);
window.qa={camera,primary,ready:true,close(){camera.stop();a.close();b.close();primary.pause();}};
`;
test('real browser: synthetic dual video displays local calibration frames and clears them on stop',{timeout:90000},async t=>{
  const exe=browser();if(!exe)return t.skip('Chrome/Edge not found');
  const server=http.createServer((req,res)=>{if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html.replace('<!--APP-->',()=>'<script type="module">'+script+'</script>'));return;}
    if(['/camera-source.js','/calibration-helper.js'].includes(req.url)){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});res.end(fs.readFileSync(path.join(root,'src/studio',req.url.slice(1))));return;}
    res.writeHead(404);res.end();});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const folder=fs.mkdtempSync(path.join(os.tmpdir(),'studio-cal-')),chrome=launch(exe,folder);
  try{
    const first=await Promise.race([chrome.send('Target.createTarget',{url:'about:blank'}),nap(15000).then(()=>{throw Error('Chrome did not respond');})]).catch(e=>e);if(first instanceof Error)return t.skip(first.message);
    const {sessionId}=await chrome.send('Target.attachToTarget',{targetId:first.targetId,flatten:true}),say=(m,p)=>chrome.send(m,p,sessionId);
    const run=async expression=>{const r=await say('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
    await say('Runtime.enable');await say('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});
    let ready=false;for(let i=0;i<100;i++){if(await run('!!window.qa?.ready').catch(()=>false)){ready=true;break;}await nap(100);}assert.equal(ready,true,'synthetic camera initialization');
    const result=await run(`(()=>{const $=id=>document.getElementById(id);$('studio_cal_capture').click();const p=$('studio_cal_primary'),a=$('studio_cal_aux');const r=p.getBoundingClientRect();p.dispatchEvent(new MouseEvent('click',{clientX:r.left+r.width/2,clientY:r.top+r.height/2}));return {primary:[p.width,p.height,p.hidden],aux:[a.width,a.height,a.hidden],x:+$('studio_cal_primary_x').value,y:+$('studio_cal_primary_y').value,add:$('studio_cal_add').disabled,note:$('studio_cal_note').textContent};})()`);
    assert.deepEqual(result.primary,[320,240,false],result.note);assert.deepEqual(result.aux,[640,360,false]);assert.ok(Math.abs(result.x-.5)<.02&&Math.abs(result.y-.5)<.02);assert.equal(result.add,false);
    assert.deepEqual(await run(`(()=>{qa.close();const p=document.getElementById('studio_cal_primary'),a=document.getElementById('studio_cal_aux');return [p.width,p.height,p.hidden,a.width,a.height,a.hidden,document.getElementById('studio_cal_add').disabled];})()`),[1,1,true,1,1,true,true]);
  }finally{await chrome.close();await new Promise(r=>server.close(r));fs.rmSync(folder,{recursive:true,force:true});}
});
