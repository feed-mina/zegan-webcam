// Local calibration assistant. Only normalized numeric marks leave the draft, never images.
const xyz=(p)=>Array.isArray(p)&&p.length===3&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<=100);
const uv=(p)=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&v>=0&&v<=1);
const size=(p)=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isInteger(v)&&v>0);
export function normalizedPoint(rect,x,y){
  if(!rect||rect.width<=0||rect.height<=0||!Number.isFinite(x)||!Number.isFinite(y))return null;
  const p=[(x-rect.left)/rect.width,(y-rect.top)/rect.height];return uv(p)?p:null;
}
export function copyVideoFrame(video,canvas){
  const w=video?.videoWidth,h=video?.videoHeight;
  if(!video||video.readyState<2||!size([w,h]))throw Error('카메라 영상 준비를 기다리세요.');
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('영상 미리보기 사용 불가');
  const scale=Math.min(1,640/Math.max(w,h));canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
  ctx.drawImage(video,0,0,canvas.width,canvas.height);return [w,h];
}
export function createCalibrationDraft(){
  let sizes=null,marks=[];
  function reset(next=null){
    if(next&&(!size(next.primary)||!size(next.aux)))throw Error('영상 크기가 잘못되었습니다.');
    sizes=next?{primary:[...next.primary],aux:[...next.aux]}:null;marks=[];
  }
  function add({kind,world,primary,aux}){
    if(!sizes)throw Error('먼저 두 카메라의 기준 화면을 잡으세요.');
    if(!['fit','check'].includes(kind)||!xyz(world)||!uv(primary)||!uv(aux))throw Error('공간 XYZ(m)와 두 카메라의 XY(0~1)를 모두 입력하세요.');
    if(marks.some(m=>Math.hypot(...m.world.map((v,i)=>v-world[i]))<1e-6))throw Error('이미 입력한 공간 기준점입니다. 다른 기준점을 사용하세요.');
    if(marks.length>=100)throw Error('기준점은 최대 100개까지 입력할 수 있습니다.');
    marks.push({kind,world:[...world],primary:[...primary],aux:[...aux]});
  }
  function config(offsetMs,samePerson){
    if(!sizes||marks.filter(x=>x.kind==='fit').length<6||marks.filter(x=>x.kind==='check').length<2)throw Error('보정 기준점 6개 이상, 별도 검증점 2개 이상을 입력하세요.');
    if(samePerson!==true)throw Error('동일 인물 조건을 확인하세요.');
    if(![offsetMs?.primary,offsetMs?.aux].every(v=>Number.isFinite(v)&&Math.abs(v)<=2000))throw Error('시간 보정값은 -2000~2000ms 사이입니다.');
    const out={samePerson:true,sizes:{primary:[...sizes.primary],aux:[...sizes.aux]},offsetMs:{...offsetMs}};
    for(const id of ['primary','aux'])out[id]=Object.fromEntries(['fit','check'].map(k=>[k,marks.filter(m=>m.kind===k).map(m=>({world:[...m.world],image:[...m[id]]}))]));
    return out;
  }
  return {reset,add,undo:()=>marks.pop(),config,info:()=>({ready:!!sizes,fit:marks.filter(m=>m.kind==='fit').length,check:marks.filter(m=>m.kind==='check').length})};
}
const number=e=>e.value.trim()===''?NaN:Number(e.value);
export function connectCalibrationHelper({$,primary,copyAux,output}){
  const draft=createCalibrationDraft(), canvases={primary:$('studio_cal_primary'),aux:$('studio_cal_aux')};
  const coords=id=>[$('studio_cal_'+id+'_x'),$('studio_cal_'+id+'_y')];
  const fields=['studio_cal_world_x','studio_cal_world_y','studio_cal_world_z',...['primary','aux'].flatMap(id=>['x','y'].map(a=>'studio_cal_'+id+'_'+a))];
  const status=$('studio_cal_note'), capture=$('studio_cal_capture'), add=$('studio_cal_add'), undo=$('studio_cal_undo'), make=$('studio_cal_make'), clear=$('studio_cal_delete');
  function render(message=''){
    const i=draft.info();status.textContent=message||(i.ready?'보정 '+i.fit+'개 / 검증 '+i.check+'개':'실측 기준점을 놓고 두 카메라의 기준 화면을 잡아 주세요.');
    add.disabled=!i.ready;undo.disabled=i.fit+i.check===0;make.disabled=i.fit<6||i.check<2;
    for(const c of Object.values(canvases))c.hidden=!i.ready;
  }
  function reset(){
    draft.reset();for(const c of Object.values(canvases)){c.width=1;c.height=1;}
    for(const id of fields)$(id).value='';
    $('studio_cal_same').checked=false;render();
  }
  capture.onclick=()=>{reset();try{const p=copyVideoFrame(primary,canvases.primary),a=copyAux(canvases.aux);draft.reset({primary:p,aux:a});render('기본 '+p.join('×')+' / 보조 '+a.join('×')+' · 실측 XYZ와 두 화면의 같은 점을 입력하세요.');}catch(e){reset();render(e.message);}};
  for(const id of ['primary','aux'])canvases[id].onclick=e=>{if(!draft.info().ready)return;const p=normalizedPoint(canvases[id].getBoundingClientRect(),e.clientX,e.clientY);if(!p)return;coords(id).forEach((field,i)=>field.value=p[i].toFixed(5));};
  add.onclick=()=>{try{draft.add({kind:$('studio_cal_kind').value,world:fields.slice(0,3).map(id=>number($(id))),primary:coords('primary').map(number),aux:coords('aux').map(number)});for(const id of fields)$(id).value='';render();}catch(e){render(e.message);}};
  undo.onclick=()=>{draft.undo();render();};
  make.onclick=()=>{try{output.value=JSON.stringify(draft.config({primary:number($('studio_cal_offset_primary')),aux:number($('studio_cal_offset_aux'))},$('studio_cal_same').checked),null,2);reset();render('보정 JSON을 작성했습니다. 기준 영상은 메모리에서 지웠습니다. 아래 보정 검증 및 적용을 누르세요.');}catch(e){render(e.message);}};
  clear.onclick=()=>reset();
  reset();
  return {clear:reset,refresh(canCapture){capture.disabled=!canCapture;}};
}
