// D diagnostic: front and overhead projection; never drives the existing avatar.
import {fusePose,BONES} from './fusion.js';
import {createPoseCorrection} from './pose-correction.js';
export function createFusionView({canvas,status,physicsStatus,now=()=>performance.now()}) {
  let latest=null, raw=null, correction=null;const ctx=canvas.getContext('2d');
  function render() {
    const w=canvas.width,h=canvas.height, fresh=latest&&now()-latest.stamp<=1200;
    if(ctx){ctx.fillStyle='#15202b';ctx.fillRect(0,0,w,h);ctx.font='13px sans-serif';ctx.fillStyle='#ddd';ctx.fillText('정면 X/Y',10,18);ctx.fillText('위 X/Z',w/2+10,18);
      ctx.strokeStyle='#43515e';ctx.beginPath();ctx.moveTo(w/2,0);ctx.lineTo(w/2,h);ctx.stroke();
      if(fresh&&latest.usable){const root=latest.root,scale=Math.min(w/5,h/3);
        for(const [axis,center] of [[1,w/4],[2,w*3/4]]){
          const xy=j=>[center+(j.xyz[0]-root[0])*scale,h*.56-(j.xyz[axis]-root[axis])*scale];
          ctx.strokeStyle='#f0c180';ctx.lineWidth=2;
          for(const [a,b] of BONES){const x=latest.joints[a],y=latest.joints[b];if(!x||!y)continue;ctx.beginPath();ctx.moveTo(...xy(x));ctx.lineTo(...xy(y));ctx.stroke();}
          ctx.fillStyle='#f7e4b9';for(const j of latest.joints){if(!j)continue;ctx.beginPath();ctx.arc(...xy(j),2.8,0,Math.PI*2);ctx.fill();}
        }
      }
    }
    physicsStatus.textContent=!correction?'물리 보정 미적용':!fresh?'새 자세 대기':latest.usable?'물리 보정: '+latest.posture:'물리 보정 거부: '+latest.reason;
    status.textContent=!fresh?'동기화된 보정 결과 대기':latest.usable?'유효 관절 '+latest.valid+'/33 · 골반 위치(m) '+latest.root.map(x=>x.toFixed(2)).join(', ')+' · 시간차 '+latest.skewMs.toFixed(0)+'ms':'유효 관절 '+(latest.valid||0)+'/33 · 몸통 신뢰도 부족 또는 물리 보정 거부';
  }
  return {pair(p,c){raw=fusePose(p,c);latest=correction?correction.correct(raw):raw;render();},reset(){latest=raw=null;correction=null;render();},setRoom(config){correction=config?createPoseCorrection(config):null;latest=null;render();},render,latest:()=>latest};
}
