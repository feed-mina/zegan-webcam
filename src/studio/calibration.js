// C: projective calibration with known non-coplanar room marks.
// World coordinates are metres; image coordinates are unmirrored normalized x/y.
const finite=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const norm=a=>Math.hypot(...a);
export function leastSquares(rows, b, tolerance=1e-8) {
  const n=rows[0]?.length||0; if(rows.length<n || !n)return null;
  const cols=Array.from({length:n},(_,j)=>rows.map(r=>r[j])), q=[], r=Array.from({length:n},()=>Array(n).fill(0));
  let min=Infinity,max=0;
  for(let j=0;j<n;j++){
    const v=cols[j].slice();
    for(let i=0;i<j;i++){r[i][j]=dot(q[i],v);for(let k=0;k<v.length;k++)v[k]-=r[i][j]*q[i][k];}
    const len=norm(v); if(len<tolerance)return null;
    r[j][j]=len; min=Math.min(min,len);max=Math.max(max,len);q.push(v.map(x=>x/len));
  }
  if(min/max<tolerance)return null;
  const y=q.map(c=>dot(c,b)), x=Array(n).fill(0);
  for(let i=n-1;i>=0;i--)x[i]=(y[i]-r[i].slice(i+1).reduce((s,v,j)=>s+v*x[i+1+j],0))/r[i][i];
  return {x,condition:min/max};
}
export function project(p, world) {
  if(!finite(world,3))return null;
  const v=[...world,1], z=dot(p[2],v); if(z<=1e-7)return null;
  return [dot(p[0],v)/z,dot(p[1],v)/z];
}
function validateSamples(samples,min) {
  if(!Array.isArray(samples)||samples.length<min||samples.length>100)throw Error('보정점 개수가 부족하거나 너무 많습니다.');
  for(const a of samples)if(!finite(a.world,3)||!finite(a.image,2)||a.world.some(x=>Math.abs(x)>100)||a.image.some(x=>x<0||x>1))throw Error('보정점 좌표가 잘못되었습니다.');
}
function errors(p,samples){return samples.map(s=>{const v=project(p,s.world);return v?norm(v.map((x,i)=>x-s.image[i])):Infinity;});}
export function calibrateCamera({fit,check}) {
  validateSamples(fit,6);validateSamples(check,2);
  if(check.some(c=>fit.some(f=>norm(c.world.map((x,i)=>x-f.world[i]))<1e-6)))throw Error('검증점은 보정점과 다른 실제 위치를 사용하세요.');
  const rows=[];
  for(const {world,image:[u,v]} of fit){const x=[...world,1];rows.push([...x,0,0,0,0,...x.map(a=>-u*a)],[0,0,0,0,...x,...x.map(a=>-v*a)]);}
  let best=null;
  // Fix each possible coefficient in turn; choose a stable full-rank gauge.
  for(let k=0;k<12;k++){
    const s=leastSquares(rows.map(r=>r.filter((_,i)=>i!==k)),rows.map(r=>-r[k]));
    if(!s)continue;
    const v=s.x.slice();v.splice(k,0,1);const n=norm(v);if(!Number.isFinite(n)||n===0)continue;
    const c=v.map(x=>x/n), residual=norm(rows.map(r=>dot(r,c)));
    if(!best||residual<best.residual-1e-8||(Math.abs(residual-best.residual)<1e-8&&s.condition>best.condition))best={c,residual,condition:s.condition};
  }
  if(!best)throw Error('보정점이 한 평면에 있거나 카메라 보정 조건이 불안정합니다.');
  let p=[best.c.slice(0,4),best.c.slice(4,8),best.c.slice(8)];
  if(dot(p[2],[...fit[0].world,1])<0)p=p.map(r=>r.map(x=>-x));
  const e=errors(p,fit), held=errors(p,check), rms=Math.sqrt(e.reduce((s,x)=>s+x*x,0)/e.length), maxCheck=Math.max(...held);
  if(rms>0.02||maxCheck>0.03)throw Error('보정/검증점 재투영 오차가 큽니다. 점의 좌표와 카메라 위치를 다시 확인하세요.');
  return {matrix:p,rms,maxCheck};
}
export function calibratePair(config){
  if(!config||!config.primary||!config.aux)throw Error('기본/보조 양쪽 카메라 보정점이 필요합니다.');
  return {primary:calibrateCamera(config.primary),aux:calibrateCamera(config.aux)};
}
