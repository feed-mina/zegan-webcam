/*
 * 찍는 동안 카메라 그림을 영상(mp4)으로 남기고, 그림마다 카메라 자리와 렌즈 값을, 점을 모은 순간마다 거리 그림을 함께 적는다.
 * 나중에 방을 더 좋은 방식으로 다시 만들 재료다. 화면도 서버도 몰라서 시험하기 쉽다.
 *
 * frames.json.gz  { version, size, rate, flip, note, films: [{ name, frames }], frames: [[영상, 번호, 시각ms, 렌즈 16개의 번호, 자리 16개]], lenses: [[16개]], depths: [{ name, w, h, frames: [[시각ms, 렌즈의 번호, 자리 16개]] }] }
 * depth-N.bin.gz  거리 그림을 이어 붙인 것. 한 칸이 2바이트(작은 쪽 먼저), 단위 mm, 0 은 모름, 왼쪽 위부터
 */
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
export const FPS = 15, RATE = 10e6, FULL = 85e6, SHEETS = 120;      // 초당 그림 / 초당 비트 / 영상 하나의 크기 한도(무료 요금제 100MB) / 거리 파일 하나의 장수(무료 요금제 10MB)
const CODECS = ['avc1.640033', 'avc1.64002A', 'avc1.42E02A', 'avc1.42E01F'], gzip = (parts) => new Response(new Blob(parts).stream().pipeThrough(new CompressionStream('gzip'))).blob(), short = (m) => Array.from(m, (v) => +v.toFixed(5));
/** 영상의 가로세로는 짝수여야 한다 */
export const even = (n) => Math.max(2, Math.floor(n / 2) * 2);

/** full 은 시험에서만 바꾼다 */
export function createFilm({ full = FULL, sheets = SHEETS } = {}) {
  let size = null, config = null, now = null, last = -1e9, began = null, wrong = '', bytes = 0, count = 0, missed = 0, asking = null; const films = [], frames = [], lenses = [], depths = [], jobs = [], flipNote = 'flip 이 참이면 영상의 위아래가 거리 그림과 반대다';
  const lens = (p) => { const t = short(p), s = t.join(); let i = lenses.findIndex((l) => l.join() === s); if (i < 0) i = lenses.push(t) - 1; return i; };
  const broke = (e) => { wrong ||= String(e?.message || e); };
  /** 이 핸드폰이 만들 수 있는 영상 꼴을 찾는다 */
  async function ask(w, h) { for (const codec of CODECS) { const c = { codec, width: w, height: h, bitrate: RATE, framerate: FPS, latencyMode: 'realtime', avc: { format: 'avc' } }; if ((await VideoEncoder.isConfigSupported(c).catch(() => null))?.supported) { config = c; return; } } broke(`영상을 만들 수 없는 크기예요 (${w}x${h})`); }
  function open() {
    const target = new ArrayBufferTarget(), mux = new Muxer({ target, video: { codec: 'avc', width: size[0], height: size[1], frameRate: FPS }, fastStart: 'in-memory', firstTimestampBehavior: 'offset' }), film = { name: `video-${films.length + 1}`, frames: 0, bytes: 0, target, mux };
    film.maker = new VideoEncoder({ output: (chunk, meta) => { film.bytes += chunk.byteLength; bytes += chunk.byteLength; try { mux.addVideoChunk(chunk, meta); } catch (e) { broke(e); } }, error: broke }); film.maker.configure(config); films.push(film); return film;
  }
  function shut(film) { jobs.push((async () => { try { await film.maker.flush(); film.maker.close(); film.mux.finalize(); film.body = new Blob([film.target.buffer], { type: 'video/mp4' }); } catch (e) { broke(e); } film.target = film.mux = film.maker = null; })()); }
  return {
    get bytes() { return bytes; }, get count() { return count; }, get wrong() { return wrong; }, get missed() { return missed; }, get size() { return size; },
    /** 지금 그림을 담을 차례인지. 처음에는 영상 꼴부터 찾는다 */
    due(time, w, h) { if (wrong || !globalThis.VideoEncoder) { wrong ||= '이 브라우저는 영상을 만들지 못해요'; return false; } if (!size) { size = [even(w), even(h)]; asking = ask(...size).catch(broke); } if (!config || time - last < 1000 / FPS - 4) return false; if (now && now.maker.encodeQueueSize > 4) { missed++; return false; } return true; },
    /** 캔버스에 그려 둔 그림 한 장과, 그 순간의 렌즈(projectionMatrix)와 자리(view.transform.matrix) */
    shot(canvas, time, P, M) {
      if (now && now.bytes > full) { shut(now); now = null; } now ||= open(); began ??= time; last = time; let picture = null;
      try { picture = new VideoFrame(canvas, { timestamp: Math.round((time - began) * 1000), duration: Math.round(1e6 / FPS) }); now.maker.encode(picture, { keyFrame: now.frames % (FPS * 2) === 0 }); frames.push([films.length - 1, now.frames++, Math.round(time - began), lens(P), short(M)]); count++; } catch (e) { broke(e); } finally { picture?.close(); }
    },
    /** 거리 그림(m) 한 장 */
    depth(raw, w, h, time, P, M) { began ??= time; let d = depths.at(-1); if (!d || d.frames.length >= sheets) { d = { name: `depth-${depths.length + 1}`, w, h, frames: [], parts: [] }; depths.push(d); } d.parts.push(Uint16Array.from(raw, (v) => (v > 0 && v < 65 ? Math.round(v * 1000) : 0))); d.frames.push([Math.round(time - began), lens(P), short(M)]); },
    /** 마무리해서 올릴 파일들을 돌려준다. 영상이 하나도 없으면 빈 목록 */
    async finish({ flip = false, place = '', when = '' } = {}) {
      await asking; if (now) shut(now); now = null; await Promise.all(jobs); const made = films.filter((f) => f.body); if (!made.length) return [];
      const about = { version: 1, place, when, size, rate: FPS, flip, note: flipNote, missed, wrong, films: films.map((f) => ({ name: f.name, frames: f.frames, saved: !!f.body })), lenses, frames, depths: depths.map(({ name, w, h, frames: f }) => ({ name, w, h, frames: f })) };
      return [...made.map((f) => ({ name: f.name, file: f.name + '.mp4', body: f.body })), { name: 'frames', file: 'frames.json.gz', body: await gzip([JSON.stringify(about)]) }, ...await Promise.all(depths.map(async (d) => ({ name: d.name, file: d.name + '.bin.gz', body: await gzip(d.parts) })))];
    },
  };
}
