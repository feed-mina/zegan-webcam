/*
 * 크롬의 AR(WebXR)에서 거리와 카메라 색을 받아 gather.js 에 넘기고, 모은 점을 카메라 화면 위에 겹쳐 그린다.
 * three.js 의 AR 도우미는 거리를 그래픽 카드로만 받으려 해서 여기서는 쓰지 않고 WebGL 로 직접 그린다.
 */
import { createFloor, ENOUGH } from './floor.js'; import { createAlbum, WIDE } from './spot.js'; import { createCloud, moved, place, trust } from './gather.js'; import { createRound, heading } from './round.js';
const W = 120, H = 160, PAUSE = 180, SHOWN = 1_200_000;

export async function able() {
  if (!globalThis.isSecureContext) return 'https 주소로 열어야 카메라를 쓸 수 있어요.';
  if (!navigator.xr || !(await navigator.xr.isSessionSupported('immersive-ar').catch(() => false))) return '이 브라우저에서는 AR 촬영이 안 돼요. 갤럭시의 크롬으로 열어 주세요.';
  return '';
}

const shader = (gl, kind, text) => { const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
const program = (gl, a, b) => { const p = gl.createProgram(); gl.attachShader(p, shader(gl, gl.VERTEX_SHADER, a)); gl.attachShader(p, shader(gl, gl.FRAGMENT_SHADER, b)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };

/** 찍기를 시작한다. overlay 는 카메라 위에 떠 있을 버튼 묶음, tell 은 상태를 받을 함수, ended 는 끝났을 때 */
export async function shoot({ overlay, tell, ended, film = null }) {
  const session = await navigator.xr.requestSession('immersive-ar', {
    requiredFeatures: ['depth-sensing', 'local-floor'], optionalFeatures: ['camera-access', 'dom-overlay', 'hit-test'], domOverlay: { root: overlay },
    depthSensing: { usagePreference: ['cpu-optimized'], dataFormatPreference: ['luminance-alpha', 'float32'] },
  });
  try { return await run(session, tell, ended, film); } catch (error) { await session.end().catch(() => {}); throw error; }
}

async function run(session, tell, ended, film) {
  const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', { xrCompatible: true, alpha: true, antialias: false }); if (!gl) throw new Error('WebGL2 를 켤 수 없어요');
  await gl.makeXRCompatible?.(); const layer = new XRWebGLLayer(session, gl, { alpha: true, antialias: false }); session.updateRenderState({ baseLayer: layer });
  const space = await session.requestReferenceSpace('local-floor'), cloud = createCloud(), floor = createFloor(), album = createAlbum();
  const aim = await (async () => session.requestHitTestSource?.({ space: await session.requestReferenceSpace('viewer'), entityTypes: ['plane'] }))().catch(() => null);      // 화면 가운데가 닿은 평평한 면. 바닥 높이를 재는 데 쓴다
  const inks = session.enabledFeatures ? session.enabledFeatures.includes('camera-access') : true, binding = inks && globalThis.XRWebGLBinding ? new XRWebGLBinding(session, gl) : null;

  // 모은 점: 자리 3 + 색 3. 새 점이 생길 때마다 뒤에 덧붙인다
  const dots = program(gl, `#version 300 es
    in vec3 p; in vec3 c; uniform mat4 m; out vec3 k; void main(){ gl_Position = m * vec4(p, 1.); gl_PointSize = clamp(14. / gl_Position.w, 2., 14.); k = c; }`, `#version 300 es
    precision mediump float; in vec3 k; out vec4 o; void main(){ o = vec4(mix(k, vec3(.25, .95, .65), .35) * .85, .85); }`);
  const room = gl.createVertexArray(), store = gl.createBuffer(), STEP = 24; gl.bindVertexArray(room); gl.bindBuffer(gl.ARRAY_BUFFER, store); gl.bufferData(gl.ARRAY_BUFFER, SHOWN * STEP, gl.DYNAMIC_DRAW);
  for (const [name, off] of [['p', 0], ['c', 12]]) { const a = gl.getAttribLocation(dots, name); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 3, gl.FLOAT, false, STEP, off); } gl.bindVertexArray(null); let shown = 0;
  // 카메라 그림을 거리 그림과 같은 크기로 줄여 읽는다
  const copy = program(gl, `#version 300 es
    out vec2 t; void main(){ vec2 q = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); t = q; gl_Position = vec4(q * 2. - 1., 0., 1.); }`, `#version 300 es
    precision mediump float; uniform sampler2D s; in vec2 t; out vec4 o; void main(){ o = vec4(texture(s, t).rgb, 1.); }`);
  const blank = gl.createVertexArray(), small = gl.createTexture(), desk = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, small); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, desk); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, small, 0);

  const raw = new Float32Array(W * H), sure = new Float32Array(W * H), rgba = new Uint8Array(W * H * 4).fill(170), p = [0, 0, 0], a = [0, 0, 0], b = [0, 0, 0];
  const round = createRound(); let look = null, before = null, when = 0, lastPose = null, lastTime = 0, speed = 0, colored = false, useful = 0, wrong = '', open = true;
  function paint(view) {
    const t = view.camera && binding?.getCameraImage(view.camera); if (!t) return; gl.bindFramebuffer(gl.FRAMEBUFFER, desk); gl.viewport(0, 0, W, H); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(copy); gl.bindVertexArray(blank); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, rgba); gl.bindVertexArray(null); colored = true;
  }
  /** 카메라 그림을 원래 크기로 화면 밖 캔버스에 그려 영상에 담는다. 잘못돼도 방 찍기는 그대로 이어진다 */
  function record(time, view) {
    const { width: w, height: h } = view.camera || {}; if (!w || !binding || !film.due(time, w, h)) return; const t = binding.getCameraImage(view.camera); if (!t) return; const [W2, H2] = film.size;
    if (canvas.width !== W2 || canvas.height !== H2) { canvas.width = W2; canvas.height = H2; } gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W2, H2); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(copy); gl.bindVertexArray(blank); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); film.shot(canvas, time, view.projectionMatrix, view.transform.matrix);
  }
  /** 물건을 알아볼 그림을 골라 둔다. 알아보는 일은 다 찍은 뒤에 한다 */
  let print = null; function keep(view) {
    const { width, height } = view.camera || {}, t = width && binding?.getCameraImage(view.camera); if (!t) return;
    if (!print) { const w = Math.min(WIDE, width), h = Math.round(w * height / width), tex = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); print = { w, h, fb }; }
    const { w, h, fb } = print, big = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(copy); gl.bindVertexArray(blank); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, big); gl.bindVertexArray(null);
    album.add({ w, h, rgba: big, depth: sure, W, H, P: view.projectionMatrix, M: view.transform.matrix });
  }
  function take(frame, view, time) {
    const info = frame.getDepthInformation(view); if (!info) return false; paint(view); cloud.next(); useful = 0;
    for (let r = 0, i = 0; r < H; r++) for (let c = 0; c < W; c++, i++) raw[i] = info.getDepthInMeters((c + 0.5) / W, (r + 0.5) / H);
    film?.depth(raw, W, H, time, view.projectionMatrix, view.transform.matrix); trust(raw, W, H, sure); if (album.want(view.transform.matrix)) try { keep(view); } catch (error) { wrong = '물건: ' + String(error?.message || error); } const P = view.projectionMatrix, M = view.transform.matrix, fresh = [];
    for (let r = 0, i = 0; r < H; r++) for (let c = 0; c < W; c++, i++) {
      if (!sure[i]) continue; useful++; place(P, M, (c + 0.5) / W, (r + 0.5) / H, sure[i], p); const up = i * 4, down = ((H - 1 - r) * W + c) * 4;
      for (let j = 0; j < 3; j++) { a[j] = rgba[down + j]; b[j] = rgba[up + j]; }                 // readPixels 는 아래 줄부터 나온다
      floor.add(p[0], p[1], p[2]); if (cloud.add(p, a, b) >= 0) { const k = cloud.flip ? b : a; fresh.push(p[0], p[1], p[2], k[0] / 255, k[1] / 255, k[2] / 255); }
    }
    const n = Math.min(fresh.length / 6, SHOWN - shown); if (n > 0) { gl.bindBuffer(gl.ARRAY_BUFFER, store); gl.bufferSubData(gl.ARRAY_BUFFER, shown * STEP, new Float32Array(fresh.slice(0, n * 6))); shown += n; } return true;
  }
  function tick(time, frame) {
    if (!open) return; session.requestAnimationFrame(tick); const pose = frame.getViewerPose(space); gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    let state = 'lost'; const view = pose?.views[0];
    if (view && !pose.emulatedPosition) {
      const M = view.transform.matrix; look = heading(M); if (lastPose && time > lastTime) speed = speed * 0.8 + moved(M, lastPose).turn / (time - lastTime) * 200; lastPose = Float32Array.from(M); lastTime = time;
      const step = before && moved(M, before), ready = !before || ((step.far > 0.04 || step.turn > 4) && time - when > PAUSE);
      state = cloud.full ? 'full' : speed > 50 ? 'fast' : 'good';
      if (ready && state === 'good') try { if (take(frame, view, time)) { round.add(look, useful / (W * H)); before = Float32Array.from(M); when = time; } else if (!cloud.frames) state = 'wait'; } catch (error) { wrong = String(error?.message || error); }
      if (state === 'good' && cloud.frames && useful < W * H * 0.05) state = 'flat';
      if (state === 'good' && cloud.frames > 40 && cloud.frames % 20 < 10 && floor.seen < ENOUGH) state = 'floor';
      if (aim) try { for (const h of frame.getHitTestResults(aim)) { const at = h.getPose(space); if (at) floor.hit(at.transform.matrix, M[13]); } } catch (error) { wrong = '바닥: ' + String(error?.message || error); }
      if (film) try { record(time, view); } catch (error) { wrong = '영상: ' + String(error?.message || error); }
      const box = layer.getViewport(view); gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer); gl.viewport(box.x, box.y, box.width, box.height); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(dots); gl.uniformMatrix4fv(gl.getUniformLocation(dots, 'm'), false, times(view.projectionMatrix, view.transform.inverse.matrix)); gl.bindVertexArray(room); gl.drawArrays(gl.POINTS, 0, shown); gl.bindVertexArray(null);
    }
    const ground = floor.seen; tell({ state, done: round.done(ground / ENOUGH), way: round.way(look), points: cloud.count, frames: cloud.frames, colored, wrong, floor: floor.y, ground: +ground.toFixed(1), film: film && { mb: Math.round(film.bytes / 1e6), frames: film.count, missed: film.missed, size: film.size, wrong: film.wrong } });
  }
  session.addEventListener('end', () => { open = false; gl.getExtension('WEBGL_lose_context')?.loseContext(); ended({ cloud, colored, wrong, floor: floor.y, ground: floor.seen, album }); }); session.requestAnimationFrame(tick);
  return { stop: () => session.end(), usage: session.depthUsage, format: session.depthFormat };
}
export function times(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; }
