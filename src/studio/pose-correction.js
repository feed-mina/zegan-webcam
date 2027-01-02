// E: conservative collision and posture filter in calibrated room metres.
// No simulated furniture positions: all volumes must be configured from the real room.
const finite3=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite);
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const mid=(a,b)=>a.map((x,i)=>(x+b[i])/2);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const links=[[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,31],[28,32]];
function box(v){if(!finite3(v?.min)||!finite3(v?.max)||v.min.some((x,i)=>x>=v.max[i]||Math.abs(x)>20||Math.abs(v.max[i])>20))throw Error('방 또는 가구 범위가 올바르지 않습니다.');return {min:[...v.min],max:[...v.max]};}
export function validateRoom(config){
  const room=box(config); if(room.max.some((x,i)=>x-room.min[i] < .4))throw Error('방 범위가 너무 작습니다.');
  if(!Array.isArray(config.obstacles)||config.obstacles.length>40)throw Error('가구 목록이 잘못되었습니다.');
  return {...room,obstacles:config.obstacles.map(v=>{const b=box(v);if(b.min.some((x,i)=>x<room.min[i]||b.max[i]>room.max[i]))throw Error('가구가 방 범위를 벗어납니다.');return b;})};
}
// Segment/AABB slab test; protect fast movement through a thin object.
export function crossesBox(a,b,o,radius=0){
  let lo=0,hi=1;
  for(let i=0;i<3;i++){const min=o.min[i]-radius,max=o.max[i]+radius,d=b[i]-a[i];
    if(Math.abs(d)<1e-9){if(a[i]<=min||a[i]>=max)return false;continue;}
    let t=(min-a[i])/d,u=(max-a[i])/d;if(t>u)[t,u]=[u,t];lo=Math.max(lo,t);hi=Math.min(hi,u);if(lo>=hi)return false;
  }return lo<1&&hi>0;
}
const radius=i=>(i===11||i===12||i===23||i===24)?.09:.025;
export function createPoseCorrection(settings){
  const room=validateRoom(settings);let previous=null;
  const fail=(reason,stamp)=>({usable:false,reason,stamp});
  function correct(pose){
    if(!pose?.usable||!Number.isFinite(pose.stamp)||!pose.root){previous=null;return fail('자세 신뢰도 부족',pose?.stamp);}
    if(previous&&pose.stamp<=previous.stamp)return fail('오래된 자세',pose.stamp);
    if(previous&&pose.stamp-previous.stamp>500)previous=null;
    const dt=previous?(pose.stamp-previous.stamp)/1000:0;
    const joints=pose.joints.map((j,i)=>{
      if(!j||!finite3(j.xyz))return null;
      const r=radius(i), old=previous?.joints[i]?.xyz;
      let xyz=j.xyz.map((x,k)=>clamp(x,room.min[k]+r,room.max[k]-r));
      // Suppress rapid jitter without carrying stale or missing joints.
      if(old){const a=1-Math.exp(-dt/.08);xyz=xyz.map((x,k)=>old[k]+(x-old[k])*a);}
      return {...j,xyz};
    });
    // Reject a body that would require large deformation or crosses solid furniture.
    for(let i=0;i<joints.length;i++){
      const j=joints[i];if(!j)continue;
      if(distance(j.xyz,pose.joints[i].xyz)>.25)return fail('큰 보정 필요',pose.stamp);
      if(room.obstacles.some(o=>crossesBox(j.xyz,j.xyz,o,radius(i))||previous?.joints[i]&&crossesBox(previous.joints[i].xyz,j.xyz,o,radius(i))))return fail('가구 충돌 감지',pose.stamp);
    }
    for(const [a,b] of links){if(!joints[a]||!joints[b])continue;
      const x=joints[a].xyz,y=joints[b].xyz,raw=distance(pose.joints[a].xyz,pose.joints[b].xyz),d=distance(x,y);
      if(raw<.04||Math.abs(d-raw)>Math.max(.06,raw*.25))return fail('관절 길이 보정 한계',pose.stamp);
      if(room.obstacles.some(o=>crossesBox(x,y,o,.025)))return fail('몸이 가구와 겹침',pose.stamp);
    }
    const root=mid(joints[23].xyz,joints[24].xyz),shoulders=mid(joints[11].xyz,joints[12].xyz);
    if(previous&&distance(root,previous.root)>Math.max(.12,dt*2.5))return fail('급격한 몸 이동',pose.stamp);
    const axis=shoulders.map((v,i)=>v-root[i]),length=Math.hypot(...axis),upright=length?Math.abs(axis[1])/length:0;
    // Diagnostic classification; sitting is only a candidate, not inferred contact.
    const feet=[joints[27],joints[28]].filter(Boolean),feetLow=feet.length===2&&feet.every(j=>j.xyz[1]-room.min[1]<.18);
    const posture=upright<.45?'수평 자세 후보':feetLow&&root[1]-room.min[1]>.65?'서 있는 자세 후보':'앉기/기타 자세 후보';
    previous={...pose,joints,root,shoulders,posture,reason:'보정됨'};return previous;
  }
  return {correct,reset(){previous=null;}};
}
