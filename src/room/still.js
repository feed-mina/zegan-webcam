/*
 * 움직이지 않는 방을 한 번만 제대로 그려 두고 다시 쓴다. 보는 사람이 한자리에서 고개만 돌리므로, 고개가 닿는 곳을 모두 담은 넓은 그림 한 장이면 된다.
 * 벽난로가 어두울 때와 밝을 때를 따로 그려 두고 섞어서, 방에 비친 불빛은 계속 흔들린다.
 * 한꺼번에 그리면 화면이 멈추므로 조각(TILE)으로 나눠 한 장면에 몇 조각씩 그린다. 다 될 때까지는 방을 그대로 그린다.
 */
import * as THREE from 'three';
export const TILE = 1024, MOST = 6e6;

/** 고개를 끝까지 돌렸을 때도 모자라지 않는, 눈앞 1m 에 세운 판의 범위 [왼쪽, 오른쪽, 아래, 위]. inverse: 카메라의 projectionMatrixInverse */
export function reach(inverse, turn, down) {
  const out = [Infinity, -Infinity, Infinity, -Infinity], v = new THREE.Vector3(), e = new THREE.Euler(0, 0, 0, 'YXZ');
  for (const yaw of [turn.left, 0, -turn.right]) for (const pitch of [-down - turn.down, -down, -down + turn.up]) for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { v.set(x, y, 0.5).applyMatrix4(inverse).applyEuler(e.set(pitch, yaw, 0)); const z = Math.max(0.2, -v.z / v.length()) * v.length(), a = v.x / z, b = v.y / z; out[0] = Math.min(out[0], a); out[1] = Math.max(out[1], a); out[2] = Math.min(out[2], b); out[3] = Math.max(out[3], b); }
  return out.map((q, i) => q + (i % 2 ? 0.02 : -0.02));
}
/** 판을 몇 픽셀로 그릴지. 화면과 같은 촘촘함으로 하되 모두 합쳐 MOST 를 넘지 않는다 */
export function pixels([l, r, b, t], focal, most = MOST, side = 8192) { const w = (r - l) * focal, h = (t - b) * focal, k = Math.min(1, Math.sqrt(most / (w * h)), side / w, side / h); return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]; }

const FLAT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }';
export function createStill({ scene, turn, eye }) {
  const quad = new THREE.PlaneGeometry(2, 2), lens = new THREE.PerspectiveCamera(), stage = new THREE.Scene(), plain = new THREE.Camera(); let big = null, tile = null, job = null, key = '', ready = false;
  // 방을 그린 조각을 화면과 같은 색(ACES, sRGB)으로 바꿔 큰 그림에 옮긴다
  const develop = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { from: { value: null }, part: { value: new THREE.Vector2(1, 1) }, toneMappingExposure: { value: 1 } }, vertexShader: FLAT, fragmentShader: '#include <tonemapping_pars_fragment>\nuniform sampler2D from; uniform vec2 part; varying vec2 vUv; void main() { vec3 c = ACESFilmicToneMapping(texture2D(from, vUv * part).rgb); gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0031308)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), 1.0); }' });
  stage.add(new THREE.Mesh(quad, develop)); stage.children[0].frustumCulled = false;
  const show = new THREE.Mesh(quad, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { dark: { value: null }, bright: { value: null }, mixed: { value: 0.5 }, area: { value: new THREE.Vector4() }, back: { value: new THREE.Matrix4() }, turned: { value: new THREE.Matrix3() } },
    vertexShader: 'uniform mat4 back; uniform mat3 turned; varying vec3 ray; void main() { vec4 v = back * vec4(position.xy, 0.5, 1.0); ray = turned * (v.xyz / v.w); gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: 'uniform sampler2D dark, bright; uniform float mixed; uniform vec4 area; varying vec3 ray; void main() { vec2 p = ray.xy / -ray.z, q = (p - area.xz) / (area.yw - area.xz); gl_FragColor = vec4(mix(texture2D(dark, q).rgb, texture2D(bright, q).rgb, mixed), 1.0); }' }));
  show.frustumCulled = false; show.renderOrder = -10; show.visible = false; scene.add(show); const U = show.material.uniforms;
  const drop = () => { tile?.dispose(); tile = null; job = null; };
  /** 조각 하나를 그린다. alone(밝기, 그리기): 움직이는 것을 숨기고 벽난로의 밝기를 정한 채 그린다 */
  function piece(renderer, alone) {
    const { area: [l, r, b, t], w, h, list } = job, [which, x, y, tw, th] = list[job.at++], near = 0.1, X = (k) => (l + (r - l) * k / w) * near, Y = (k) => (b + (t - b) * k / h) * near; lens.position.set(0, job.from.y, job.from.z); lens.updateMatrixWorld(); lens.projectionMatrix.makePerspective(X(x), X(x + tw), Y(y + th), Y(y), near, 30); lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert();
    const was = renderer.getRenderTarget(), auto = renderer.autoClear; if (job.at === 1) renderer.shadowMap.needsUpdate = true; tile.viewport.set(0, 0, tw, th); tile.scissor.set(0, 0, tw, th); tile.scissorTest = true; renderer.setRenderTarget(tile); renderer.autoClear = true; alone(which, () => renderer.render(scene, lens));
    const to = big[which]; to.viewport.set(x, y, tw, th); to.scissor.set(x, y, tw, th); to.scissorTest = true; develop.uniforms.from.value = tile.texture; develop.uniforms.part.value.set(tw / TILE, th / TILE); develop.uniforms.toneMappingExposure.value = renderer.toneMappingExposure; renderer.autoClear = false; renderer.setRenderTarget(to); renderer.render(stage, plain); renderer.autoClear = auto; renderer.setRenderTarget(was);
    if (job.at === list.length) { U.dark.value = big[0].texture; U.bright.value = big[1].texture; U.area.value.set(l, r, b, t); ready = true; drop(); }
  }
  return {
    invalidate() { ready = false; drop(); show.visible = false; },
    show, get ready() { return ready; }, get busy() { return !!job; }, get size() { return big ? [big[0].width, big[0].height] : null; },
    /** 그림이 지금 화면에 맞는지 보고, 안 맞으면 새로 그리기 시작한다. 쓸 수 있으면 true */
    step(renderer, camera, near, resting, alone, count = 1) {
      const canvas = renderer.domElement, now = [canvas.width, canvas.height, camera.fov, near].join(); if (now !== key) { key = now; ready = false; drop(); }
      if (!ready && resting) {
        if (!job) { const focal = canvas.height / 2 / Math.tan(camera.fov * Math.PI / 360), area = reach(camera.projectionMatrixInverse, turn, eye(near, camera.aspect).down), [w, h] = pixels(area, focal, MOST, renderer.capabilities.maxTextureSize), list = []; if (!big || big[0].width !== w || big[0].height !== h) { big?.forEach((o) => o.dispose()); big = [0, 1].map(() => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false })); } tile = new THREE.WebGLRenderTarget(TILE, TILE, { type: THREE.HalfFloatType, samples: 4 }); for (const which of [0, 1]) for (let y = 0; y < h; y += TILE) for (let x = 0; x < w; x += TILE) list.push([which, x, y, Math.min(TILE, w - x), Math.min(TILE, h - y)]); job = { area, w, h, list, from: eye(near, camera.aspect), at: 0 }; }
        for (let i = 0; i < count && job; i++) piece(renderer, alone);
      }
      const use = ready && resting; show.visible = use; if (use) { U.back.value.copy(camera.projectionMatrixInverse); U.turned.value.setFromMatrix4(camera.matrixWorld); } return use;
    },
    set mixed(k) { U.mixed.value = Math.max(0, Math.min(1, k)); },
  };
}
