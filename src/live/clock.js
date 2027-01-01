/*
 * 가려져도 멈추지 않는 시계. 창이 다른 창에 덮이면 브라우저는 그리기 신호(requestAnimationFrame)를 끊는데, 그러면 방송도 그대로 멈춘다.
 * 그래서 방송 화면은 따로 도는 일꾼(Worker)의 시계로 그린다. 한 장을 다 그린 뒤에 다음 신호를 부탁하므로, 느린 컴퓨터에서도 신호가 쌓이지 않는다.
 */
const WORKER = `let gap=0,at=0,t=0;const go=()=>postMessage(0);onmessage=({data})=>{clearTimeout(t);if(data>=0){gap=data;at=performance.now();if(gap)go();return}if(!gap)return;const now=performance.now();at=Math.max(now,at+gap);t=setTimeout(go,at-now)}`;

export function createClock({ make = () => new Worker(URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }))), now = () => performance.now() } = {}) {
  let worker = null, beat = null, jobs = new Map(), naps = [], last = 0; const DONE = -1;
  function ring() {
    const t = now(), due = [...jobs.values()]; jobs.clear(); const up = naps.filter((n) => n.at <= t); naps = naps.filter((n) => n.at > t);
    try { for (const n of up) n.ok(); for (const f of due) f(t); beat?.(t); } finally { worker?.postMessage(DONE); }
  }
  return {
    /** 1초에 fps 번 f 를 부른다. 다시 부르면 빠르기만 바뀐다 */
    start(fps, f) { beat = f; if (!worker) { worker = make(); worker.onmessage = ring; } worker.postMessage(1000 / fps); },
    stop() { beat = null; worker?.postMessage(0); },
    /** ms 만큼 쉰다. 가려진 창에서는 setTimeout 도 1분까지 늦어지므로 이 시계로 잰다 */
    rest(ms) { return new Promise((ok) => { naps.push({ at: now() + ms, ok }); }); },
    /** requestAnimationFrame 자리에 끼우는 것. 다음 신호에 한 번 불린다 */
    frames: { request(f) { jobs.set(++last, f); return last; }, cancel(id) { jobs.delete(id); } },
  };
}
