/*
 * 얼굴, 몸, 손 읽기를 따로 도는 일꾼(Worker)에 맡긴다. 한 장을 읽는 데 수십 ms 가 걸려서, 화면과 한 줄로 돌리면 읽는 동안 그리기가 멈추고 방송이 뚝뚝 끊긴다.
 * 웹캠 사진은 일꾼에게만 건네고 읽으면 바로 버린다. 밖으로 보내지 않는다.
 */
/** 일꾼 안에서 도는 함수. 글로 바꿔 넘기므로 바깥의 것을 쓰면 안 된다 */
export function helper() {
  let vision = null, files = null, line = Promise.resolve(); const kept = {};
  // 인식 프로그램은 두 개를 한꺼번에 켜면 서로 부딪친다. 줄을 세워 하나씩, 그래픽 칩으로 먼저 해 보고 안 되면 보통 칩으로 켠다
  async function open({ library, kind, options, key = kind }) {
    vision ||= await import(library + '/vision_bundle.mjs'); files ||= await vision.FilesetResolver.forVisionTasks(library + '/wasm');
    for (const delegate of ['GPU', 'CPU']) { try { kept[key] = await vision[kind].createFromOptions(files, { ...options, baseOptions: { ...options.baseOptions, delegate }, runningMode: 'VIDEO' }); return delegate; } catch (error) { if (delegate === 'CPU') throw error; } }
  }
  function look({ picture, stamp, kinds }) { const from = performance.now(), out = {}; for (const k of kinds) out[k] = kept[k].detectForVideo(picture, stamp); return { out, cost: performance.now() - from }; }
  self.onmessage = async ({ data }) => {
    try { const ok = data.job === 'open' ? await (line = line.catch(() => {}).then(() => open(data))) : look(data); self.postMessage({ id: data.id, ok }); }
    catch (error) { self.postMessage({ id: data.id, error: String(error?.message || error) }); } finally { data.picture?.close?.(); }
  };
}

/** 크롬은 일꾼 하나에 그림판을 네 개까지만 살려 둔다. 다섯째를 켜면 먼저 켠 도구가 말없이 아무것도 못 찾게 된다. 그래서 둘째 사람을 보는 도구(얼굴 찾기와, 이름 뒤에 2 가 붙은 것)는 일꾼을 하나 더 두고 거기에 켠다 */
const desk = (key) => (/2$|^FaceDetector$/.test(key) ? 1 : 0);

/** 일꾼 하나. 부탁마다 번호를 붙여 답을 맞춘다 */
function hire(make, slow) {
  const worker = make(), wait = new Map(), one = { dead: false, end, ask }; let id = 0;
  function end(why) { one.dead = true; for (const { no, late } of wait.values()) { clearTimeout(late); no(new Error(why)); } wait.clear(); worker.terminate(); }
  worker.onmessage = ({ data }) => { const w = wait.get(data.id); if (!w) return; wait.delete(data.id); clearTimeout(w.late); if (data.error) w.no(new Error(data.error)); else w.ok(data.ok); };
  worker.onerror = (e) => end(e.message || '일꾼이 멈춤');
  function ask(job, more, give = []) { return new Promise((ok, no) => { if (one.dead) return no(new Error('일꾼이 꺼짐')); wait.set(++id, { ok, no, late: setTimeout(() => end('일꾼이 대답하지 않음'), slow[job]) }); worker.postMessage({ id, job, ...more }, give); }); }
  return one;
}

/** library: 인식 프로그램 주소. slow: 이 시간(ms) 안에 대답이 없으면 못 쓰는 것으로 본다 */
export function createApart({ library, make = () => new Worker(URL.createObjectURL(new Blob([`(${helper})()`], { type: 'text/javascript' }))), slow = { open: 90_000, look: 8000 }, copy = (picture) => createImageBitmap(picture) }) {
  const crew = []; let closed = false;
  return {
    /** 인식 프로그램 하나를 켠다. 그래픽 칩으로 켰으면 'GPU'. key: 같은 것을 둘 켤 때 붙이는 이름 */
    async open(kind, options, key = kind) { const n = desk(key); if (closed) throw new Error('일꾼이 꺼짐'); if (!crew[n] || crew[n].dead) crew[n] = hire(make, slow); return crew[n].ask('open', { library, kind, options, key }); },
    /** 사진 한 장을 읽는다. 사진은 일꾼에게 넘어가서 더 쓸 수 없다. 두 일꾼이 함께 볼 때만 한 장을 더 뜬다 */
    async look(picture, stamp, kinds) {
      const shares = crew.map((one, n) => [one, kinds.filter((k) => desk(k) === n)]).filter(([, keys]) => keys.length); if (!shares.length) throw new Error('일꾼이 꺼짐');
      const pictures = [picture, ...(shares.length > 1 ? [await copy(picture)] : [])], seen = await Promise.all(shares.map(([one, keys], i) => one.ask('look', { picture: pictures[i], stamp, kinds: keys }, [pictures[i]])));
      return { out: Object.assign({}, ...seen.map((s) => s.out)), cost: Math.max(...seen.map((s) => s.cost)) };
    },
    close() { closed = true; for (const one of crew) one?.end('끔'); },
  };
}
