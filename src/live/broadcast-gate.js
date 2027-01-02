// G: wizard streaming preflight. Does not send any data or start a broadcast.
export function createBroadcastGate({minSeconds=8,minFps=15}={}){
  let candidate=null,passed=null,reviewed=false,privacy=false;
  function reset(){candidate=passed=null;reviewed=privacy=false;}
  return {
    reset,
    begin(key){reset();candidate=key;},
    finish(info,key){
      const seconds=info?.seconds,frames=info?.frames,rate=frames/seconds;
      const ok=candidate===key&&candidate!==null&&info.mode==='practice'&&info.state==='done'&&Number.isFinite(seconds)&&Number.isFinite(frames)&&seconds>=minSeconds&&rate>=minFps&&!info.breaks;
      passed=ok?{key,seconds,rate}:null;candidate=null;return !!passed;
    },
    review(on){reviewed=!!on&&!!passed;},
    confirmPrivacy(on){privacy=!!on;},
    check(key){const valid=!!passed&&passed.key===key;return {valid,reviewed:valid&&reviewed,privacy,ready:valid&&reviewed&&privacy,rate:valid?passed.rate:null,seconds:valid?passed.seconds:null};}
  };
}
