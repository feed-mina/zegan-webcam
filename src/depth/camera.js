/*
 * 웹캠을 여닫는다. 입체 화면은 얼굴을 읽지 않아서, 얼굴 읽는 쪽(src/tracker.js)을 거치지 않고 카메라만 직접 연다.
 * 못 열었을 때의 까닭 이름은 얼굴 읽는 쪽과 같아서, 같은 안내 글(src/hints.js)을 쓴다.
 */
/** 브라우저가 알려 준 오류를 안내 글의 이름으로 바꾼다 */
export const why = (error) => ({ NotAllowedError: 'denied', SecurityError: 'denied', NotFoundError: 'nocamera', NotReadableError: 'busy' }[error?.name] || 'nocamera');
/**
 * video: 영상을 걸 곳. media(): 카메라를 내주는 것(브라우저의 navigator.mediaDevices).
 * start() 는 켜졌으면 true, 기다리는 동안 껐으면 false 를 주고, 못 켜면 까닭 이름이 message 인 오류를 던진다 (원래 오류는 cause 에 있다).
 */
export function createCamera({ video, media = () => globalThis.navigator?.mediaDevices, size = { width: { ideal: 1280 }, height: { ideal: 720 } } }) {
  let stream = null, session = 0; const shut = (s) => s?.getTracks().forEach((t) => t.stop());
  return {
    get on() { return !!stream; },
    async start() {
      const mine = ++session, from = media(); if (!from?.getUserMedia) throw new Error('unsupported');
      let opened; try { opened = await from.getUserMedia({ video: { ...size, facingMode: 'user' }, audio: false }); } catch (error) { throw new Error(why(error), { cause: error }); }
      if (mine !== session) { shut(opened); return false; }      // 허락을 기다리는 동안 껐다
      shut(stream); stream = opened; video.srcObject = stream; await video.play(); return mine === session;
    },
    stop() { session++; shut(stream); stream = null; video.srcObject = null; },
  };
}
