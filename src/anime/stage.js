/* VRM 을 읽어 무대에 세우고, 정한 빠르기로 그린다. 그래픽 카드가 약한 노트북을 생각해 화면 배율과 1초에 그리는 횟수를 묶어 둔다. */
import * as THREE from 'three'; import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'; import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { pose } from './drive.js'; import { addExtras } from './extra.js'; import { loosen } from './hair.js';
const VIEWS = { bust: [1.33, 0.62], face: [1.44, 0.34], full: [0.80, 1.78] };      // 가운데 높이, 화면에 담을 높이 (미터, 키 1.56m 기준)

/** VRM 파일을 읽어 바로 그릴 수 있게 준비한다. 방 화면(/room)도 함께 쓴다 */
export async function loadPerson(bytes) {
  const loader = new GLTFLoader(); loader.register((parser) => new VRMLoaderPlugin(parser));
  const gltf = await loader.parseAsync(bytes, ''), vrm = gltf.userData.vrm; if (!vrm) throw new Error('VRM 1.0 파일이 아니에요');
  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  // 원래는 한쪽 눈을 찡그리면 반대쪽 깜빡임까지 약해진다. 눈마다 합이 1을 넘지 않게 drive.js 가 나누므로 끈다
  for (const e of vrm.expressionManager.expressions) e.overrideBlink = 'none';
  const extras = addExtras(vrm); let hair = null; try { hair = loosen(vrm); } catch (error) { console.warn(error); }      // 머리카락을 못 나눠도 나머지는 그대로 돈다
  vrm.scene.traverse((o) => { o.frustumCulled = false; if (o.material) for (const m of [o.material].flat()) for (const k of ['map', 'shadeMultiplyTexture']) if (m[k]) m[k].anisotropy = 4; });
  return { vrm, extras, hair };
}

export async function openStage({ canvas, bytes, fps = 24, pixelRatio = 1.5, act, graft = null, whole = null }) {
  let { vrm, extras, hair } = await loadPerson(bytes);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(20, 1, 0.1, 20), sun = new THREE.DirectionalLight(0xffffff, 2.1), spin = new THREE.Group();
  sun.position.set(0.5, 1.0, 1.4); scene.add(sun, new THREE.AmbientLight(0xffffff, 0.75), spin); spin.add(vrm.scene); scene.add(camera);
  let tall = 1.56; { const top = new THREE.Vector3(); vrm.humanoid.getRawBoneNode('head').getWorldPosition(top); tall = top.y / 1.364 * 1.56; }
  let view = 'bust', turned = 0, last = 0, raf = 0, cost = 0, count = 0, since = 0, rate = 0; const size = new THREE.Vector2();
  function frame() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1, ratio = Math.min(globalThis.devicePixelRatio || 1, pixelRatio, Math.sqrt(1.1e6 / (w * h)));
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); renderer.getSize(size); camera.aspect = w / h; camera.updateProjectionMatrix();
    const [mid, high] = VIEWS[view], k = (whole?.shown ? 1.70 : tall) / 1.56, reach = Math.max(high, (view === 'face' ? 0.30 : 0.62) / camera.aspect) * k / 2; camera.position.set(0, mid * k, reach / Math.tan(camera.fov * Math.PI / 360) + 0.1); camera.lookAt(0, mid * k, 0);
  }
  function draw(dt) { const { value, gaze } = act(dt); show(value, gaze, dt); }
  function show(value, gaze = true, dt = 1 / 24) { spin.rotation.y = turned; if (vrm.scene.visible === !!whole?.shown) { vrm.scene.visible = !whole?.shown; frame(); } if (whole?.shown) whole.step(value, dt); else { pose(vrm, value, { gaze, camera, extras }); vrm.update(dt); graft?.step(dt); } renderer.render(scene, camera); }
  function tick(t) { raf = requestAnimationFrame(tick); if (t - last < 1000 / fps - 3) return; const dt = Math.min(0.2, (t - last) / 1000 || 1 / fps); last = t; const a = performance.now(); draw(dt); cost = cost * 0.9 + (performance.now() - a) * 0.1; count++; if (t - since > 1000) { rate = count * 1000 / (t - since); count = 0; since = t; } }
  graft?.attach(vrm); if (whole) spin.add(whole.group); new ResizeObserver(frame).observe(canvas); frame();
  return {
    get vrm() { return vrm; }, get extras() { return extras; }, get hair() { return hair; }, renderer, scene, camera, draw, show, frame,
    /** 다른 캐릭터로 갈아 끼운다. 새 파일을 다 읽은 뒤에 바꿔서 화면이 비지 않는다 */
    async wear(next) { const fresh = await loadPerson(next), old = vrm; graft?.attach(null); spin.remove(old.scene); ({ vrm, extras, hair } = fresh); spin.add(vrm.scene); graft?.attach(vrm); VRMUtils.deepDispose(old.scene); }, start() { cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); }, stop() { cancelAnimationFrame(raf); },
    get view() { return view; }, set view(v) { view = v; frame(); }, get turned() { return turned; }, set turned(v) { turned = v; },
    info: () => ({ fps: rate, cost, triangles: renderer.info.render.triangles, calls: renderer.info.render.calls, textures: renderer.info.memory.textures }),
  };
}
