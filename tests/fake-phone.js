/*
 * 시험용 가짜 핸드폰. 크롬의 AR(WebXR) 대신 3.6 x 2.9 x 2.35m 짜리 가상의 방을 걸어 다니며 거리와 카메라 색을 준다.
 * 페이지보다 먼저 실행한다 (예: 크롬 DevTools 의 Page.addScriptToEvaluateOnNewDocument). 진짜 핸드폰의 떨림과 어긋남은 일부만 흉내 낸다.
 */
(() => {
  const X = 1.8, Z = 1.45, Y = 2.35, W = 120, H = 160, STEPS = 150, turn = 0.4, LOW = 0.3;      // LOW: 진짜 바닥은 크롬이 어림한 바닥보다 30cm 낮다
  let under = null;      // turn: 핸드폰을 켠 방향. 벽이 축과 나란하지 않게 한다
  const things = [[-1.8, 0, -1.45, -0.7, 0.5, 0.55, [70, 100, 160]], [0.3, 0.68, -1.45, 1.6, 0.74, -0.8, [150, 95, 50]], [0.6, 0.74, -1.35, 1.2, 1.15, -1.3, [25, 25, 30]], [1.45, 0, 0.2, 1.8, 1.8, 1.0, [165, 110, 60]]];
  const walls = { x0: [205, 214, 212], x1: [209, 214, 212], y0: [168, 120, 76], y1: [238, 235, 227], z0: [150, 190, 170], z1: [217, 209, 194] };
  const sides = [[0, -X, X, walls.x0, walls.x1], [1, 0, Y, walls.y0, walls.y1], [2, -Z, Z, walls.z0, walls.z1]]; let color = null;
  /** 눈 o 에서 d 쪽으로 처음 만나는 것까지의 거리. 색은 color 에 남긴다 */
  function ray(o, d) {
    let best = 1e9; for (const [k, lo, hi, a, b] of sides) { const t = ((d[k] > 0 ? hi : lo) - o[k]) / d[k]; if (t < best) { best = t; color = d[k] > 0 ? b : a; } }
    for (const b of things) { let a = 0, z = 1e9; for (let k = 0; k < 3; k++) { const p = (b[k] - o[k]) / d[k], q = (b[k + 3] - o[k]) / d[k]; a = Math.max(a, Math.min(p, q)); z = Math.min(z, Math.max(p, q)); } if (a < z && a > 0 && a < best) { best = a; color = b[6]; } }
    return best;
  }
  const P = new Float32Array(16), f = 1 / Math.tan(0.56); P[0] = f / 0.45; P[5] = f; P[8] = 0.02; P[10] = -1.0002; P[11] = -1; P[14] = -0.02;
  const pose = (i) => {
    const t = i / STEPS * Math.PI * 4, yaw = t + Math.PI, pitch = [-0.75, 0.05, 0.7][Math.floor(i / 8) % 3] * Math.min(1, (i % 8) / 3), c = [0.15 - 0.55 * Math.sin(yaw) * -1, 1.45 + 0.1 * Math.sin(t * 3), 0.25 + 0.45 * Math.cos(yaw)];
    const s = Math.sin, k = Math.cos, a = [[k(yaw), 0, -s(yaw)], [s(yaw) * s(pitch), k(pitch), k(yaw) * s(pitch)], [s(yaw) * k(pitch), -s(pitch), k(yaw) * k(pitch)]]; return { c, a };
  };
  const spin = ([x, y, z]) => [x * Math.cos(turn) + z * Math.sin(turn), y, -x * Math.sin(turn) + z * Math.cos(turn)], noise = () => (Math.random() + Math.random() + Math.random() - 1.5) * 0.02;
  WebGL2RenderingContext.prototype.makeXRCompatible = async () => {};
  let screen = null, box = null; const show = () => { const p = new Uint8ClampedArray(412 * 915 * 4), q = new Uint8ClampedArray(p.length); gl.bindFramebuffer(gl.FRAMEBUFFER, box); gl.readPixels(0, 0, 412, 915, gl.RGBA, gl.UNSIGNED_BYTE, p); for (let r = 0; r < 915; r++) q.set(p.subarray((914 - r) * 1648, (915 - r) * 1648), r * 1648); screen.getContext('2d').putImageData(new ImageData(q, 412, 915), 0, 0); };
  let gl = null, texture = null, step = 0, depth = null;
  function look(i) {
    const { c, a } = pose(i), dir = [0, 0, 0], d = new Float32Array(W * H), ink = new Uint8Array(W * H * 4).fill(255);
    for (let r = 0; r < H; r++) for (let q = 0; q < W; q++) { const x = (2 * (q + 0.5) / W - 1 + P[8]) / P[0], y = (1 - 2 * (r + 0.5) / H) / P[5], t = (dir[0] = a[0][0] * x + a[1][0] * y - a[2][0], dir[1] = a[0][1] * x + a[1][1] * y - a[2][1], dir[2] = a[0][2] * x + a[1][2] * y - a[2][2], ray(c, dir)); d[r * W + q] = Math.random() < 0.03 ? 0 : t * (1 + noise()); for (let j = 0; j < 3; j++) ink[((H - 1 - r) * W + q) * 4 + j] = color[j]; }
    ray(c, a[2].map((v) => -v)); under = color === walls.y0 ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -LOW + noise(), 0, 1] : null;
    depth = d; gl.bindTexture(gl.TEXTURE_2D, texture); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, ink); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    const m = new Float32Array(16), v = new Float32Array(16), e = spin(c), b = a.map(spin); e[1] -= LOW; for (let j = 0; j < 3; j++) { for (let k = 0; k < 3; k++) { m[j * 4 + k] = b[j][k]; v[k * 4 + j] = b[j][k]; } m[12 + j] = e[j]; v[12 + j] = -(b[j][0] * e[0] + b[j][1] * e[1] + b[j][2] * e[2]); } m[15] = v[15] = 1;
    return { projectionMatrix: P, transform: { matrix: m, inverse: { matrix: v } }, camera: globalThis.__grey ? null : { width: W * 4, height: H * 4 } };
  }
  globalThis.XRWebGLLayer = class { constructor(s, g) {      // 진짜처럼 AR 화면은 캔버스가 아닌 다른 곳에 그려진다
    gl = g; texture = gl.createTexture(); screen = document.createElement('canvas'); screen.width = 412; screen.height = 915; screen.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;background:#555;z-index:-1'; document.getElementById('live').prepend(screen);
    this.framebuffer = box = gl.createFramebuffer(); const c = gl.createTexture(), z = gl.createRenderbuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, box); gl.bindTexture(gl.TEXTURE_2D, c); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 412, 915, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c, 0);
    gl.bindRenderbuffer(gl.RENDERBUFFER, z); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, 412, 915); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z);
  } getViewport() { return { x: 0, y: 0, width: 412, height: 915 }; } };
  globalThis.XRWebGLBinding = class { getCameraImage() { return texture; } };
  const xr = { isSessionSupported: async () => true, async requestSession(kind, o) {
    const off = []; let on = true; globalThis.__asked = o; return { enabledFeatures: ['depth-sensing', 'local-floor', 'camera-access', 'dom-overlay'], depthUsage: 'cpu-optimized', depthFormat: 'luminance-alpha', updateRenderState() {}, requestReferenceSpace: async () => ({}), requestHitTestSource: async () => ({}), addEventListener: (n, fn) => off.push(fn), async end() { on = false; for (const fn of off) fn(); },
      requestAnimationFrame(fn) { setTimeout(() => { if (!on) return; globalThis.__step = step; const view = look(Math.min(step++, STEPS)); fn(step * 600, { getViewerPose: () => ({ views: [view], emulatedPosition: false }), getHitTestResults: () => (under ? [{ getPose: () => ({ transform: { matrix: under } }) }] : []), getDepthInformation: () => ({ getDepthInMeters: (x, y) => depth[Math.floor(y * H) * W + Math.floor(x * W)] }) }); if (step % 10 === 0) show(); }, 0); } };
  } };
  Object.defineProperty(navigator, 'xr', { value: xr, configurable: true });
})();
