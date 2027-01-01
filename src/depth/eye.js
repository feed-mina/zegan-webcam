/*
 * 사진 한 장에서 점마다 가깝고 먼 정도를 짐작한다 (Depth Anything V2 Small, Apache-2.0).
 * 계산이 무거워서 화면과 다른 일꾼(워커)에게 맡긴다. 그래야 얼굴 따라 하기가 끊기지 않는다.
 * 프로그램과 모델만 인터넷에서 받는다. 사진은 이 컴퓨터 밖으로 나가지 않는다.
 */
export const LIBRARY = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js', MODEL = 'onnx-community/depth-anything-v2-small';
/** 긴 쪽 길이(점 개수). 보통 칩으로 돌릴 때는 작게 봐야 따라온다 */
export const SIZES = { webgpu: { fast: 308, fine: 518 }, wasm: { fast: 182, fine: 308 } };
/** 모델은 가로세로가 14의 배수인 사진만 읽는다 */
export function sizeFor(long, aspect) { const fit = (v) => Math.max(14, Math.round(v / 14) * 14); return aspect >= 1 ? [fit(long), fit(long / aspect)] : [fit(long * aspect), fit(long)]; }

/** 일꾼이 하는 일. 글로 바꿔 따로 돌리므로 바깥 것을 하나도 쓰지 않는다 */
function work() {
  let tool = null, model = null;
  const canvas = new OffscreenCanvas(14, 14), pen = canvas.getContext('2d', { willReadFrequently: true });
  async function look(image, width, height) {
    canvas.width = width; canvas.height = height; pen.drawImage(image, 0, 0, width, height);
    const { data } = pen.getImageData(0, 0, width, height), n = width * height, input = new Float32Array(n * 3), mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225];
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) input[c * n + i] = (data[i * 4 + c] / 255 - mean[c]) / std[c];
    const { predicted_depth: out } = await model({ pixel_values: new tool.Tensor('float32', input, [1, 3, height, width]) });
    const [h, w] = out.dims.slice(-2); return { depth: Float32Array.from(out.data), width: w, height: h };
  }
  async function open({ library, name }) {
    tool = await import(library); tool.env.allowLocalModels = false;
    const ways = [], adapter = await self.navigator.gpu?.requestAdapter().catch(() => null);
    if (adapter) ways.push(['webgpu', adapter.features.has('shader-f16') ? 'fp16' : 'fp32']); ways.push(['wasm', 'q8']);
    let wrong = null;
    for (const [device, dtype] of ways) {
      try {
        model = await tool.AutoModel.from_pretrained(name, { device, dtype, progress_callback: (p) => { if (p.status === 'progress' && p.total > 1e6) postMessage({ type: 'load', part: p.loaded / p.total, size: p.total }); } });
        // 켜지기만 하고 엉뚱한 값을 내는 그래픽 칩이 있다. 한 번 시켜 보고 숫자가 맞을 때만 쓴다
        const blank = new OffscreenCanvas(28, 28); blank.getContext('2d').fillRect(0, 0, 14, 28); const { depth } = await look(blank, 140, 140); if (!depth.every(Number.isFinite)) throw new Error('이 그래픽 칩에서는 숫자가 깨진다');
        postMessage({ type: 'ready', device, note: wrong ? String(wrong?.message || wrong) : '' }); return;
      } catch (error) { wrong = error; console.warn(error); }
    }
    throw wrong;
  }
  self.onmessage = async ({ data }) => {
    try {
      if (data.type === 'open') return await open(data);
      const start = performance.now(), got = await look(data.image, data.width, data.height); data.image.close();
      postMessage({ type: 'depth', ...got, ms: performance.now() - start }, [got.depth.buffer]);
    } catch (error) { postMessage({ type: 'wrong', during: data.type, text: String(error?.message || error) }); }
  };
}

export function createEye({ onLoad = () => {}, onDepth }) {
  let worker = null, opening = null, busy = false; const info = { device: '', ms: 0, fps: 0, error: '', note: '' }; let last = 0;
  const close = () => { worker?.terminate(); worker = opening = null; busy = false; info.device = ''; };
  return {
    info, get free() { return !!info.device && !busy; },
    open() {
      return opening ||= new Promise((done, fail) => {
        info.error = ''; const url = URL.createObjectURL(new Blob([`(${work})()`], { type: 'text/javascript' })); worker = new Worker(url);      // 모듈 일꾼은 더블클릭으로 연 파일(file:)에서 막힌다
        const broken = (text) => { info.error = text; close(); fail(new Error(text)); };
        worker.onerror = (e) => broken(e.message || '일꾼을 시작하지 못함');
        worker.onmessage = ({ data }) => {
          if (data.type === 'load') onLoad(data.part, data.size);
          else if (data.type === 'ready') { URL.revokeObjectURL(url); info.device = data.device; info.note = data.note; done(); }
          else if (data.type === 'wrong') { if (data.during === 'open') broken(data.text); else { info.error = data.text; busy = false; } }
          else { busy = false; const now = performance.now(); info.error = ''; info.ms = info.ms ? info.ms * 0.8 + data.ms * 0.2 : data.ms; if (last) info.fps = info.fps ? info.fps * 0.8 + 200 / (now - last) : 1000 / (now - last); last = now; onDepth(data); }
        };
        worker.postMessage({ type: 'open', library: LIBRARY, name: MODEL });
      });
    },
    /** 그림 한 장을 맡긴다. 앞의 것이 끝나야 다음 것을 받는다 */
    async see(source, fine) {
      busy = true; const [width, height] = sizeFor(SIZES[info.device][fine ? 'fine' : 'fast'], source.width / source.height);
      try { const image = await createImageBitmap(source); worker.postMessage({ type: 'see', image, width, height }, [image]); } catch (error) { busy = false; info.error = String(error?.message || error); }
    },
    rest() { last = 0; info.fps = 0; },
  };
}
