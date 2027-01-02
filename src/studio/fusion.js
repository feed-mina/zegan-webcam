// D: triangulate matching reliable landmarks into shared metric room coordinates.
import {leastSquares,project} from './calibration.js';
const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cameraCenter=p=>leastSquares(p.map(r=>r.slice(0,3)),p.map(r=>-r[3]))?.x;
export const BONES=[[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,31],[28,32],[0,11],[0,12]];
export function triangulate(p,q,a,b,{maxError=.025,minAngle=3,maxRange=20}={}) {
  if(!a||!b||![...a,...b].every(Number.isFinite))return null;
  const rows=[], rhs=[];
  for(const [m,[u,v]] of [[p,a],[q,b]])for(const [i,k] of [[0,u],[1,v]]){const row=m[i].map((x,j)=>x-k*m[2][j]);const scale=Math.hypot(...row.slice(0,3));if(scale<1e-8)return null;rows.push(row.slice(0,3).map(x=>x/scale));rhs.push(-row[3]/scale);}
  const x=leastSquares(rows,rhs)?.x;if(!x||!x.every(Number.isFinite)||x.some(v=>Math.abs(v)>maxRange))return null;
  const pa=project(p,x),pb=project(q,x);if(!pa||!pb)return null;
  const error=Math.max(dist(pa,a),dist(pb,b));if(error>maxError)return null;
  const ca=cameraCenter(p),cb=cameraCenter(q);if(!ca||!cb)return null;
  const va=x.map((v,i)=>v-ca[i]),vb=x.map((v,i)=>v-cb[i]),den=Math.hypot(...va)*Math.hypot(...vb);
  if(den<1e-8)return null;
  const angle=Math.acos(Math.min(1,Math.abs(dot(va,vb)/den)))*180/Math.PI;if(angle<minAngle)return null;
  return {xyz:x,error,angle};
}
const quality=l=>l && Number.isFinite(l.visibility) && Number.isFinite(l.x) && Number.isFinite(l.y) && l.x>=0&&l.x<=1&&l.y>=0&&l.y<=1 ? Math.min(l.visibility,Number.isFinite(l.presence)?l.presence:1):0;
const midpoint=(a,b)=>a&&b?a.xyz.map((x,i)=>(x+b.xyz[i])/2):null;
export function fusePose(pair,cameras,{minConfidence=.6,...limits}={}) {
  const a=pair.primary?.image||[],b=pair.aux?.image||[],p=cameras.primary.matrix,q=cameras.aux.matrix;
  const joints=Array.from({length:33},(_,i)=>{const x=a[i],y=b[i],confidence=Math.min(quality(x),quality(y));if(confidence<minConfidence)return null;
    const result=triangulate(p,q,[x.x,x.y],[y.x,y.y],limits);return result?{...result,confidence}:null;});
  const root=midpoint(joints[23],joints[24]),shoulders=midpoint(joints[11],joints[12]),valid=joints.filter(Boolean).length;
  // Reject incomplete or internally implausible torso rather than inventing joints.
  const torso=root&&shoulders?dist(root,shoulders):null;
  const hipWidth=joints[23]&&joints[24]?dist(joints[23].xyz,joints[24].xyz):null;
  const usable=valid>=8&&torso!==null&&hipWidth!==null&&torso>=.15&&torso<=1&&hipWidth>=.07&&hipWidth<=.7;
  return {stamp:pair.stamp,skewMs:pair.skewMs,joints,valid,root:usable?root:null,shoulders:usable?shoulders:null,usable};
}
