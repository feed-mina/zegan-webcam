/*
 * 웹캠 그림과 거리 숫자로 입체 화면을 그린다. 점마다 카메라에서 나가는 선을 따라 앞뒤로 민다.
 * 그래서 앞에서 보면 원래 영상과 똑같고, 옆으로 돌리면 앞뒤가 벌어진다. 카메라에 안 보이던 곳은 비어 있다.
 */
import * as THREE from 'three';
const HALF = 0.36;      // 웹캠이 위아래로 보는 각도의 절반(tan)

export function createRelief(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.05, 30), turn = new THREE.Group(); scene.add(turn);
  const uniforms = { picture: { value: null }, near: { value: null }, grid: { value: new THREE.Vector2(2, 2) }, aspect: { value: 4 / 3 }, far: { value: 2.6 }, pivot: { value: 1.5 }, size: { value: 2 }, paint: { value: 0 }, dots: { value: 0 } };
  const material = (dots) => new THREE.ShaderMaterial({ uniforms: { ...uniforms, dots: { value: dots } }, side: THREE.DoubleSide, glslVersion: THREE.GLSL3,
    vertexShader: `uniform sampler2D near; uniform vec2 grid; uniform float aspect, far, pivot, size, dots; out vec2 vSpot; out float vNear; out float vEdge;
      float at(ivec2 p) { return texelFetch(near, clamp(p, ivec2(0), ivec2(grid) - 1), 0).r; }
      void main() {
        ivec2 p = ivec2(position.xy); float t = at(p); vNear = t; vSpot = (vec2(p) + 0.5) / grid;
        vEdge = max(max(abs(t - at(p + ivec2(1, 0))), abs(t - at(p - ivec2(1, 0)))), max(abs(t - at(p + ivec2(0, 1))), abs(t - at(p - ivec2(0, 1)))));
        float d = 1.0 / mix(1.0 / far, 1.0, t); vec2 ray = vec2(vSpot.x * 2.0 - 1.0, 1.0 - vSpot.y * 2.0) * vec2(aspect, 1.0) * ${HALF};
        gl_Position = projectionMatrix * modelViewMatrix * vec4(ray * d, pivot - d, 1.0); gl_PointSize = dots * size * d / gl_Position.w;
      }`,
    fragmentShader: `uniform sampler2D picture; uniform float paint, dots; in vec2 vSpot; in float vNear; in float vEdge; out vec4 color;
      void main() {
        if (dots < 0.5 && vEdge > 0.07) discard;      // 앞 물건과 뒷벽 사이에 걸친 면은 그리지 않는다
        if (dots > 0.5 && length(gl_PointCoord - 0.5) > 0.5) discard;
        vec3 ramp = vNear < 0.5 ? mix(vec3(0.13, 0.19, 0.42), vec3(0.78, 0.36, 0.47), vNear * 2.0) : mix(vec3(0.78, 0.36, 0.47), vec3(1.0, 0.91, 0.66), vNear * 2.0 - 1.0);
        color = vec4(mix(texture(picture, vec2(vSpot.x, 1.0 - vSpot.y)).rgb, ramp, paint), 1.0);
      }` });
  const faces = new THREE.Mesh(new THREE.BufferGeometry(), material(0)), dots = new THREE.Points(new THREE.BufferGeometry(), material(1)); faces.frustumCulled = dots.frustumCulled = false; dots.visible = false; turn.add(faces, dots); turn.visible = false;
  function lay(w, h) {
    const spots = new Float32Array(w * h * 3), index = new Uint32Array((w - 1) * (h - 1) * 6); let k = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; spots[i * 3] = x; spots[i * 3 + 1] = y; if (x < w - 1 && y < h - 1) { index.set([i, i + w, i + 1, i + 1, i + w, i + w + 1], k); k += 6; } }
    const position = new THREE.BufferAttribute(spots, 3);
    for (const o of [faces, dots]) { o.geometry.dispose(); o.geometry = new THREE.BufferGeometry(); o.geometry.setAttribute('position', position); } faces.geometry.setIndex(new THREE.BufferAttribute(index, 1));
    uniforms.near.value?.dispose(); uniforms.near.value = new THREE.DataTexture(new Float32Array(w * h), w, h, THREE.RedFormat, THREE.FloatType); uniforms.grid.value.set(w, h);
  }
  return {
    get shown() { return turn.visible; },
    /** picture: 그 거리를 잴 때 쓴 바로 그 그림. 그림과 거리가 어긋나면 윤곽이 번진다 */
    show(picture, near, w, h) {
      if (uniforms.grid.value.x !== w || uniforms.grid.value.y !== h || !uniforms.near.value) lay(w, h);
      uniforms.near.value.image.data.set(near); uniforms.near.value.needsUpdate = true;
      const was = uniforms.picture.value; if (!was || was.image.width !== picture.width || was.image.height !== picture.height) { was?.dispose(); uniforms.picture.value = new THREE.CanvasTexture(picture); uniforms.picture.value.generateMipmaps = false; uniforms.picture.value.minFilter = THREE.LinearFilter; }
      uniforms.picture.value.image = picture; uniforms.picture.value.needsUpdate = true; uniforms.aspect.value = picture.width / picture.height; turn.visible = true;
    },
    clear() { turn.visible = false; },
    set dots(on) { dots.visible = on; faces.visible = !on; }, set paint(on) { uniforms.paint.value = on ? 1 : 0; },
    /** 0(납작함) ~ 1(많이 벌어짐) */
    set deep(v) { uniforms.far.value = 1.15 + v * 3; uniforms.pivot.value = 1 + v * 0.9; },
    /** zoom 이 작을수록 가까이서 본다 */
    draw(yaw, pitch, zoom = 1) {
      const { clientWidth: w, clientHeight: h } = canvas; if (!w || !h) return; const size = renderer.getSize(new THREE.Vector2()); if (size.x !== w || size.y !== h) renderer.setSize(w, h, false);
      const tall = HALF * Math.max(1, uniforms.aspect.value / (w / h)) * 1.04 * zoom; camera.aspect = w / h; camera.fov = Math.atan(tall) * 360 / Math.PI; camera.position.z = uniforms.pivot.value; camera.updateProjectionMatrix();
      uniforms.size.value = renderer.getPixelRatio() * h / (2 * tall) * (2 * HALF / uniforms.grid.value.y) * 1.25; turn.rotation.set(pitch, yaw, 0); renderer.render(scene, camera);
    },
  };
}
