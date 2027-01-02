import test from 'node:test';import assert from 'node:assert/strict';
import {createPoseCorrection,crossesBox,validateRoom} from '../src/studio/pose-correction.js';
const room={min:[-2,0,-2],max:[2,3,2],obstacles:[]};
const points={11:[-.2,1.45,0],12:[.2,1.45,0],13:[-.35,1.2,0],14:[.35,1.2,0],15:[-.35,1,0],16:[.35,1,0],23:[-.15,.9,0],24:[.15,.9,0],25:[-.15,.5,0],26:[.15,.5,0],27:[-.15,.01,0],28:[.15,.01,0],31:[-.15,.01,.15],32:[.15,.01,.15]};
function pose(stamp=100,shift=0){const joints=Array.from({length:33},(_,i)=>points[i]?{xyz:points[i].map((x,k)=>k===0?x+shift:x),confidence:.9}:null);return {usable:true,joints,root:[shift,.9,0],shoulders:[shift,1.45,0],stamp};}
test('E: clamps foot positions above floor and preserves measured bones',()=>{const p=createPoseCorrection(room).correct(pose());assert.equal(p.usable,true);assert.equal(p.joints[27].xyz[1],.025);assert.equal(p.posture,'서 있는 자세 후보');});
test('E: furniture volume blocks overlapping limbs and swept crossings',()=>{const b={min:[-.5,.4,-.1],max:[.5,.6,.1]};assert.equal(crossesBox([-1,.5,0],[1,.5,0],b),true);assert.equal(createPoseCorrection({...room,obstacles:[b]}).correct(pose()).usable,false);});
test('E: rejects large teleport, reversed times and invalid bounds',()=>{const c=createPoseCorrection(room);assert.equal(c.correct(pose()).usable,true);assert.equal(c.correct(pose(99)).usable,false);assert.equal(c.correct(pose(110,1)).usable,false);assert.throws(()=>validateRoom({...room,obstacles:[{min:[9,1,1],max:[10,2,2]}]}));});
test('E: loss of confidence and reset clear temporal state',()=>{const c=createPoseCorrection(room);c.correct(pose());assert.equal(c.correct({usable:false}).usable,false);assert.equal(c.correct(pose(120,.8)).usable,true);c.reset();assert.equal(c.correct(pose(90,-.8)).usable,true);});
