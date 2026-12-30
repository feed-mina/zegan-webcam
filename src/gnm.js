/*
 * 이 컴퓨터에서 도는 GNM 서버(gnm/server.py)에 웹캠 사진을 보내고 표정 숫자를 받는다.
 * 한 장의 답이 와야 다음 장을 보낸다. 그래서 서버가 느려도 옛날 사진이 쌓이지 않고 늘 가장 새 사진만 읽는다.
 */
const WAIT = 20000;      // 정밀 모드의 첫 장은 오래 걸릴 수 있다

export function createGnm({ url, onChange = () => {}, open = (u) => new WebSocket(u), snap = snapshot() }) {
  const info = { state: '꺼짐', ms: 0, error: '' };
  let socket = null, on = false, waiting = 0, sent = 0, retry = 0, latest = null, serial = 0;
  const say = (state) => { if (info.state !== state) { info.state = state; onChange(state); } };

  function connect() {
    if (!on || socket) return;
    const mine = socket = open(url);
    mine.onopen = () => { if (mine === socket) { waiting = 0; info.error = ''; say('켜짐'); } };
    mine.onmessage = ({ data }) => {
      if (mine !== socket) return;
      waiting = 0;
      let answer; try { answer = JSON.parse(data); } catch { return; }
      info.ms = info.ms ? info.ms * 0.8 + answer.ms * 0.2 : answer.ms || 0;
      info.error = answer.error || '';
      latest = { face: answer.face || null, id: ++serial };
    };
    mine.onclose = (event) => {
      if (mine !== socket) return;
      socket = null; latest = null; waiting = 0;
      if (event?.code === 1013) info.error = '다른 창이 GNM을 쓰고 있음';
      say('끊김'); if (on) retry = setTimeout(connect, 2000);
    };
    mine.onerror = () => {};
  }
  return {
    info,
    start() { if (on) return; on = true; say('잇는 중'); connect(); },
    stop() { on = false; clearTimeout(retry); const old = socket; socket = null; latest = null; waiting = 0; old?.close(); say('꺼짐'); },
    reset() { if (socket?.readyState === 1) socket.send('reset'); },
    // 서버가 쉬고 있을 때만 지금 화면을 보낸다
    async send(video, stamp) {
      if (socket?.readyState !== 1 || (waiting && stamp - sent < WAIT)) return;
      waiting = 1; sent = stamp;
      const mine = socket, picture = await snap(video).catch(() => null);
      if (mine !== socket || mine.readyState !== 1) return;
      if (picture) mine.send(picture); else waiting = 0;
    },
    // 새로 온 답. 없으면 null
    take() { const got = latest; latest = null; return got; },
  };
}

function snapshot() {
  let canvas = null;
  return (video) => new Promise((done) => {
    canvas ||= document.createElement('canvas');
    canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    canvas.toBlob(done, 'image/jpeg', 0.85);
  });
}
