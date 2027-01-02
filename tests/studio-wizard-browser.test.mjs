// F/G visual QA in real Chrome; no physical webcam, no live broadcast, no real room data.
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import http from 'node:http';import os from 'node:os';import path from 'node:path';
import {browser,launch,nap} from './browser.mjs';import {make} from '../build.mjs';
test('wizard actual WebGL scene: presets, props, reset and broadcast preflight are wired',{timeout:240000},async t=>{
  const exe=browser();if(!exe)return t.skip('Chrome/Edge not found');
  const page=await make('src/room'),server=http.createServer((req,res)=>{
    if(req.url.split('?')[0]==='/room'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(page);return;}
    if(req.url.split('?')[0]==='/live/status'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({ready:false,where:'home',hasKey:false,state:'off'}));return;}
    res.writeHead(404);res.end();
  });await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'wizard-visual-')),chrome=launch(exe,folder);
  try{
    const first=await Promise.race([chrome.send('Target.createTarget',{url:'about:blank'}),nap(20000).then(()=>{throw Error('Chrome did not respond');})]).catch(e=>e);if(first instanceof Error)return t.skip(first.message);
    const {sessionId}=await chrome.send('Target.attachToTarget',{targetId:first.targetId,flatten:true}),say=(m,p)=>chrome.send(m,p,sessionId);
    const run=async expression=>{const r=await say('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
    const wait=async(expression,ms=90000)=>{const end=Date.now()+ms;while(Date.now()<end){if(await run(expression).catch(()=>false))return true;await nap(300);}return false;};
    await say('Runtime.enable');await say('Page.enable');await say('Page.addScriptToEvaluateOnNewDocument',{source:"try {localStorage.setItem('room-first','2000-01-01')} catch {}"});
    await say('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
    await say('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/room'});
    assert.ok(await wait("!!window.__room && document.getElementById('msg').hidden && !!document.getElementById('theme-wizard')"),'room initial render');
    const screenshot=async name=>{const dir=process.env.STUDIO_ARTIFACT_DIR;if(!dir)return;fs.mkdirSync(dir,{recursive:true});const shot=await say('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});fs.writeFileSync(path.join(dir,name),Buffer.from(shot.data,'base64'));};
    await run("document.getElementById('open_room').click();document.getElementById('theme-wizard').click()");
    assert.ok(await wait("!!__room.seat.study && !!__room.seat.scene.environment && document.getElementById('msg').hidden"),'wizard geometry loaded');
    assert.equal(await run("__room.shot"),'overview');assert.equal(await run("document.getElementById('wizard_controls').hidden"),false);
    assert.deepEqual(await run("__room.seat.wizardState()"),{preset:'original',candles:true,books:true,orb:false});
    await nap(800);await screenshot('wizard-original-overview.png');
    await run(`(()=>{const s=document.getElementById('wizard_light');s.value='spell';s.dispatchEvent(new Event('change'));document.getElementById('wizard_orb').click();document.getElementById('wizard_books').click();document.getElementById('wizard_candles').click();})()`);
    const magic=await run(`(()=>{const s=__room.seat,p=s.props;return {state:s.wizardState(),front:s.lights.front.color.getHexString(),book:p.filter(x=>x.userData.kind==='book').every(x=>!x.visible),candle:p.filter(x=>x.userData.kind==='candle').every(x=>!x.visible),orb:s.scene.children.some(o=>o.visible&&o.children.some(m=>m.geometry?.type==='IcosahedronGeometry'))};})()`);
    assert.deepEqual(magic,{state:{preset:'spell',candles:false,books:false,orb:true},front:'e4d1ff',book:true,candle:true,orb:true});
    await nap(800);await screenshot('wizard-purple-props.png');
    await run("document.getElementById('far').click()");assert.equal(await run("__room.shot"),'room');await nap(1600);await screenshot('wizard-studio-shot.png');
    await run("document.getElementById('wizard_reset').click()");assert.deepEqual(await run("__room.seat.wizardState()"),{preset:'original',candles:true,books:true,orb:false});
    assert.ok(await run("__room.seat.props.every(o=>o.visible)"));
    await run("document.getElementById('x_room').click();document.getElementById('golive').click()");
    assert.ok(await wait("!!__room.live && !document.getElementById('live_wizard_preflight').hidden",15000),'wizard broadcast readiness section');
    assert.match(await run("document.getElementById('live_preflight_status').textContent"),/연습 녹화/);assert.equal(await run("document.getElementById('live_reviewed').disabled"),true);
    await screenshot('wizard-broadcast-preflight.png');assert.equal(await run("__room.live.sender.on"),false);
  }finally{await chrome.close();await new Promise(r=>server.close(r));fs.rmSync(folder,{recursive:true,force:true});}
});
