/*
 * "내 모습 읽기": 정면 얼굴을 열 번 재서 가운데 값을 고르고, 그 숫자만 이 브라우저에 저장한다.
 * 사진은 재는 동안 메모리에만 있다가 바로 사라진다. 어디에도 저장하거나 보내지 않는다.
 */
import { readLook, isCalm, settle } from './look.js';

export const SHOTS = 10;
const KEY = 'clay-me-look', FACE_NEAR = 0.16;
export const WISH = { amount: 1, hair: 'auto', bangs: 'auto', wave: false, glasses: false, tone: 0, cloth: '', dye: 'auto' };

export function createMe({ video, loadSegmenter, onRead, makeCanvas = () => document.createElement('canvas') }) {
  let segmenter = null, loading = null, shots = null, started = 0, last = -1e9, canvas = null, state = '';
  const info = { state: '꺼짐', error: '' };
  const stored = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s?.look?.eyeHigh ? s : null; } catch { return null; } };
  let mine = stored();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mine)); return true; } catch { return false; } };
  const tell = (s, extra = {}) => { state = s; onRead({ state: s, count: shots?.length || 0, ...extra }); };

  function shoot(landmarks) {
    const width = video.videoWidth, height = video.videoHeight;
    canvas ||= makeCanvas(); canvas.width = width; canvas.height = height;
    const pen = canvas.getContext('2d', { willReadFrequently: true });
    pen.drawImage(video, 0, 0, width, height);
    const result = segmenter.segment(canvas), mask = result.categoryMask;
    try { return { width, height, rgba: pen.getImageData(0, 0, width, height).data, mask: mask.getAsUint8Array(), maskWidth: mask.width, maskHeight: mask.height, landmarks }; }
    finally { mask.close(); }
  }

  return {
    info,
    get look() { return mine?.look || null; },
    get wish() { return { ...WISH, ...mine?.wish }; },
    get on() { return !!mine?.on; },
    get reading() { return !!shots; },
    /** 머리카락과 옷을 나눠 보는 도구를 받는다. 받는 중에 다시 불러도 한 번만 받는다 */
    async ready() {
      if (segmenter) return;
      info.state = '받는 중';
      try { segmenter = await (loading ||= loadSegmenter()); info.state = '켜짐'; info.error = ''; }
      catch (error) { info.state = '못 켬'; info.error = String(error?.message || error); throw error; } finally { loading = null; }
    },
    start() { shots = []; started = 0; last = -1e9; tell('look'); },
    cancel() { shots = null; },
    /** 웹캠이 얼굴을 읽을 때마다 불린다. 정면이고 표정이 편안할 때만 잰다 */
    see({ landmarks, matrix, blendshapes }, stamp) {
      if (!shots || !matrix || stamp - last < 260) return;
      started ||= stamp; last = stamp;
      const xs = landmarks.map((p) => p.x), wide = Math.max(...xs) - Math.min(...xs), waited = stamp - started;
      const aspect = video.videoWidth / video.videoHeight || 4 / 3, room = landmarks[10].y - wide * aspect * 0.3;
      const why = wide < FACE_NEAR ? 'far' : room < 0 ? 'near' : isCalm({ matrix, blendshapes }, waited > 8000);
      if (why) { if (waited > 40000) { shots = null; tell('stuck'); } else tell(why); return; }
      try { const shot = readLook({ ...shoot(landmarks), matrix }); if (!shot.skin) return; shots.push(shot); }
      catch (error) { info.error = String(error?.message || error); shots = null; tell('broken'); return; }
      if (shots.length < SHOTS) { tell('look'); return; }
      mine = { look: settle(shots), wish: { ...WISH, ...mine?.wish }, on: true }; shots = null;
      tell('done', { kept: save() });
    },
    set(change) { if (mine) { mine.wish = { ...WISH, ...mine.wish, ...change }; save(); } },
    turn(on) { if (mine) { mine.on = on; save(); } },
    forget() { mine = null; shots = null; try { localStorage.removeItem(KEY); } catch { /* 저장이 막혀 있으면 지울 것도 없다 */ } },
  };
}
