// C: bounded pairing using browser observation time, not hardware exposure time.
export function createFrameSync({ maxSkew = 100, maxAge = 1200, capacity = 24, now = () => performance.now() } = {}) {
  let queues = { primary: [], aux: [] }, offsets = { primary: 0, aux: 0 }, last = {primary:-Infinity,aux:-Infinity}, paired = 0, dropped = 0;
  function reset(next = offsets) {
    if (!Number.isFinite(next.primary) || !Number.isFinite(next.aux) || Math.abs(next.primary) > 2000 || Math.abs(next.aux) > 2000) throw Error('시간 보정값은 -2000~2000ms 사이여야 합니다.');
    offsets={...next}; queues={primary:[],aux:[]}; last={primary:-Infinity,aux:-Infinity}; paired=dropped=0;
  }
  function push(frame) {
    const id=frame?.sourceId; if (!Object.hasOwn(queues,id) || frame.clock !== 'browser-arrival' || !Number.isFinite(frame.stamp) || frame.stamp <= last[id]) return null;
    last[id]=frame.stamp;
    const current=now();
    for (const q of Object.values(queues)) while(q.length && current-q[0].stamp>maxAge) {q.shift();dropped++;}
    if (current-frame.stamp>maxAge || frame.stamp>current+10) {dropped++;return null;}
    const other=id==='primary'?'aux':'primary', q=queues[other], time=frame.stamp+offsets[id];
    let best=-1, distance=Infinity;
    q.forEach((f,i)=>{const d=Math.abs(f.stamp+offsets[other]-time);if(d<distance){best=i;distance=d;}});
    if(best>=0 && distance<=maxSkew) {
      const match=q.splice(best,1)[0]; paired++;
      return {primary:id==='primary'?frame:match,aux:id==='aux'?frame:match,skewMs:distance,stamp:Math.max(frame.stamp,match.stamp)};
    }
    queues[id].push(frame); if(queues[id].length>capacity){queues[id].shift();dropped++;}
    return null;
  }
  return {push,reset,info:()=>({paired,dropped,queued:queues.primary.length+queues.aux.length})};
}
