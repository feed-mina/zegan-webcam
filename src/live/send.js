/*
 * 방송 보내기 (화면 쪽): 그림판과 소리를 유튜브 규격(H.264)으로 눌러 담아, 0.5초마다 내 컴퓨터의 보내는 프로그램(live/relay.mjs)에 넘긴다.
 * 그림판에 그린 것만 담기므로 단추, 글자, 웹캠 화면은 방송에 나가지 않는다. 연결이 끊기면 같은 키로 다시 잇는다.
 */
/** 화질: 크기, 1초에 그리는 횟수, 영상 무게(1초에 몇 비트). 유튜브 권장값의 최소와 권장 사이다 */
export const QUALITY = {
  light: { name: '가볍게', w: 854, h: 480, fps: 24, bits: 3e6 }, plain: { name: '보통', w: 1280, h: 720, fps: 24, bits: 6e6 }, sharp: { name: '선명하게', w: 1920, h: 1080, fps: 30, bits: 12e6 },
};
const TYPES = ['video/x-matroska;codecs=avc1.640028,opus', 'video/x-matroska;codecs=avc1,opus', 'video/webm;codecs=h264,opus'];
/** 끊긴 뒤 다시 잇기까지 기다리는 시간(초). 마지막 값을 되풀이하며 모두 20번까지 해 본다 */
const WAITS = [1, 2, 4, 8, 15], TRIES = 20, SLICE = 500, KEYFRAME = 2000;
/** 밀린 영상이 이만큼(ms) 쌓이면 버리고 새로 잇는다. 안 그러면 방송이 점점 늦어진다 */
const BEHIND = 15_000;

export function createSender({ canvas, sound, tell = () => {}, post = (at, body) => fetch(at, { method: 'POST', body }).then((r) => r.json()), Recorder = globalThis.MediaRecorder, Stream = globalThis.MediaStream, rest = (ms) => new Promise((ok) => setTimeout(ok, ms)), now = () => performance.now() } = {}) {
  let wanted = null, recorder = null, video = null, queue = [], busy = false, run = 0, tries = 0;
  const info = { state: 'off', text: '', mode: '', frames: 0, seconds: 0, kbps: 0, behind: 0, breaks: 0, since: 0 }, say = (more) => { Object.assign(info, more); tell(info); };
  const type = () => TYPES.find((t) => Recorder?.isTypeSupported?.(t));

  function quit() { const r = recorder; recorder = null; if (r && r.state !== 'inactive') r.stop(); video?.stop(); video = null; }
  /** 더 해 볼 것이 없을 때 */
  function fail(text) { wanted = null; queue = []; quit(); say({ state: 'failed', text, behind: 0 }); }

  async function open() {
    const mine = wanted, { mode, key, look } = mine, kind = type(); if (!kind) return fail('이 브라우저는 방송용 영상을 만들 수 없어요. 크롬이나 엣지로 열어 주세요');
    let got; try { got = await post('/live/start', JSON.stringify({ mode, key })); } catch { got = { state: 'failed', text: '보내는 프로그램이 꺼져 있어요. npm run live 로 켠 창을 닫지 않았는지 봐 주세요' }; }
    if (mine !== wanted) return; if (got.state === 'failed') return fail(got.text); run = got.run; queue = [];
    let r; try {
      const tone = await sound.track(); if (mine !== wanted) return; video = canvas.captureStream(0).getVideoTracks()[0];
      r = recorder = new Recorder(new Stream([video, tone]), { mimeType: kind, videoBitsPerSecond: look.bits, audioBitsPerSecond: 128_000, videoKeyFrameIntervalDuration: KEYFRAME });
    } catch (error) { console.warn(error); post('/live/stop', '').catch(() => {}); return fail('영상이나 소리를 담을 준비를 하지 못했어요. 크롬을 껐다 켜고 다시 해 주세요'); }
    r.ondataavailable = ({ data }) => { if (data?.size && run === got.run && (recorder === r || mine.last === r)) { queue.push({ data, at: now() }); pump(); } };
    r.onerror = () => { if (recorder === r) again('영상을 눌러 담다가 멈췄어요'); }; r.start(SLICE);
  }

  /** 모인 조각을 차례대로 하나씩 보낸다 */
  async function pump() {
    if (busy) return; busy = true;
    while (queue.length) {
      const mine = run, late = now() - queue[0].at; if (late > BEHIND && wanted?.mode === 'live' && recorder) { busy = false; return again('인터넷이 느려서 밀린 영상을 버리고 다시 이어요'); }
      const body = new Blob(queue.splice(0).map((q) => q.data)); let got; try { got = await post('/live/chunk?run=' + mine, body); } catch { got = { state: 'failed', text: '보내는 프로그램이 꺼졌어요. npm run live 로 다시 켜 주세요', gone: true }; }
      if (mine !== run || !wanted) continue;
      if (got.state === 'failed') { busy = false; return got.gone || (got.early && !tries && !info.since) ? fail(got.text) : again(got.text); }
      if (got.seconds > 8) tries = 0; if (got.state === 'on' && !info.since) info.since = now();
      say({ state: wanted.ending ? 'ending' : got.state === 'on' ? 'on' : 'starting', text: '', seconds: got.seconds || 0, kbps: got.kbps || 0, behind: queue.length ? now() - queue[0].at : 0 });
    }
    busy = false;
  }

  /** 끊겼을 때: 잠깐 쉬고 같은 키로 다시 잇는다. 유튜브는 잠깐 끊긴 방송을 이어 준다 */
  async function again(text) {
    const mine = wanted; if (!mine || mine.ending) return; if (mine.mode !== 'live' || tries >= TRIES) return fail(text); run = 0; queue = []; quit(); const wait = WAITS[Math.min(tries++, WAITS.length - 1)]; info.breaks++;
    say({ state: 'again', text: `${text}. 다시 잇는 중이에요 (${tries}번째)`, behind: 0 }); await rest(wait * 1000); if (mine === wanted && !mine.ending) await open();
  }

  return {
    info, get on() { return !!wanted; }, get supported() { return !!type(); },
    /** mode: live 면 유튜브로, practice 면 내 컴퓨터에 담는다 */
    async go(mode, { key = '', look }) { if (wanted) return; wanted = { mode, key, look }; tries = 0; Object.assign(info, { frames: 0, seconds: 0, kbps: 0, behind: 0, breaks: 0, since: 0, mode }); say({ state: 'starting', text: '' }); await open(); },
    /** 한 장을 다 그린 뒤에 부른다. 그때의 그림이 방송의 한 장이 된다 */
    frame() { if (video && recorder?.state === 'recording') { video.requestFrame(); info.frames++; } },
    /** 마지막 조각까지 보내고 끝낸다 */
    async stop() {
      const mine = wanted; if (!mine || mine.ending) return; mine.ending = true; say({ state: 'ending', text: '' });
      const r = recorder; if (r && r.state !== 'inactive') { mine.last = r; await new Promise((ok) => { r.onstop = ok; r.stop(); }); } quit(); for (let i = 0; i < 100 && (busy || queue.length); i++) { pump(); await rest(50); }
      let got = {}; try { got = await post('/live/stop', ''); } catch { /* 보내는 프로그램이 먼저 꺼졌다 */ } if (wanted !== mine) return; wanted = null; run = 0; queue = [];
      say(mine.mode === 'practice' && got.state === 'failed' ? { state: 'failed', text: got.text } : { state: 'done', text: '', seconds: got.seconds || info.seconds, kbps: got.kbps || info.kbps, behind: 0 });
    },
  };
}
