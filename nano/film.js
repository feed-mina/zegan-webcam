// 12초 영상의 설계도. SHOTS 표의 한 줄이 한 장면이다: 시작, 끝, 카메라 처음과 끝, 연기, 자막
import { createStage } from 'claymation/stage'; import * as THREE from 'three';
import { build as hero } from '../src/soft/hero.js'; import { blender } from '../src/soft/looks.js'; import { SMILE, light } from '../src/soft/studio.js'; import { loadFace } from '../src/soft/blend-face.js'; import { createBody } from '../src/soft/body.js';
const { sin, min, max, exp } = Math, mix = (a, b, k) => (Array.isArray(a) ? a.map((v, i) => mix(v, b[i], k)) : a + (b - a) * k), ease = (x) => { x = min(1, max(0, x)); return x * x * (3 - 2 * x); };
const cam = (x, y, height, dx, dy = 0.05) => ({ target: [x, y, 0], width: height * 0.9, height, dir: [dx, dy, 1], fov: 26 }), eye = (open, squint = 0) => ({ open, squint });
const REST = { ...SMILE, gap: 0, shift: 0, pucker: 0, L: eye(1), R: eye(1), bL: { y: 0, tilt: 0 }, bR: { y: 0, tilt: 0 }, gx: 0, gy: 0, head: [0, 0, 0] };
const up = (s, x, y) => ({ up: [s * x, y, 0.25], fore: [s * 0.15, 0.97, 0.22], palm: [0, 0, 1], curl: [0.08, 0.04, 0.03, 0.04, 0.07], spread: 0.8 });
const SHOTS = [
  [0, 3, cam(0, 1.7, 6.0, 0.45, 0.12), cam(0, 1.8, 5.4, 0.12), (t) => ({ head: [0, 0.1 * sin(t * 2), 0.12 * sin(t * 4)], gap: 5 * max(0, sin(t * 6)), arms: { armL: { ...up(1, 0.55, -0.7), fore: [0.12 + 0.35 * sin(t * 12), 0.95, 0.28] } } }), '안녕! 나는 병아리야'],
  [3, 6, cam(0.1, 2.6, 3.5, 0.75), cam(0.05, 2.6, 3.1, -0.45), (t) => ({ sl: 0.9, sr: 0.9, bL: { y: 4, tilt: 0 }, bR: { y: 4, tilt: 0 }, head: [0, -0.15 + 0.1 * t, 0.06], gx: 0.8 - 0.5 * t }), '블렌더에서 빚은 얼굴'],
  [6, 9, cam(0.1, 2.6, 3.3, 0.1), cam(0.1, 2.6, 3.0, 0.2), (t) => ({ sl: 0.8, sr: 0.8, R: eye(t > 0.7 && t < 1.9 ? 0 : 1), pucker: t > 2.1 ? 0.9 : 0, head: [0, 0.08, t > 0.7 && t < 1.9 ? -0.16 : 0.05] }), '윙크도 숫자 하나로'],
  [9, 12, cam(0, 1.85, 5.8, -0.3), cam(0, 1.8, 6.2, 0.1, 0.1), (t) => ({ sl: 1, sr: 1, L: eye(0), R: eye(0), gap: 9, head: [-0.08, 0, 0.1 * sin(t * 7)], lift: 0.05 * Math.abs(sin(t * 7)), arms: { armL: up(1, 0.6, 0.75), armR: up(-1, 0.6, 0.75) } }), '코드로 만든 영상, 끝!'],
];
window.initFilm = async (W, H) => {
  const renderer = new THREE.WebGLRenderer(), model = await loadFace(), title = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = title.getContext('2d'); let who, ctx; renderer.setSize(W, H, false);
  const stage = await createStage({ meta: { size: [W, H], fps: 12, seconds: 12, loop: false, light: 'studio', set: { backdrop: 0x9cc4d0, size: 16 }, lens: { blur: 0, vignette: 0, grain: 0 } }, build(c) { ctx = c; light(c); who = hero({ THREE, kit: c.kit, look: blender(model), fine: 0.65 }); who.root.scale.setScalar(4); who.root.position.y = -who.FLOOR * 4; c.scene.add(who.root); return { update() {} }; } }, { renderer, width: W, height: H });
  const words = new THREE.CanvasTexture(title), over = new THREE.Scene(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); words.colorSpace = THREE.SRGBColorSpace; over.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: words, transparent: true, depthTest: false, toneMapped: false })));
  const pose = (t) => { const [t0, , , , play] = SHOTS.find((s) => t < s[1]) ?? SHOTS.at(-1), { arms, lift = 0, ...face } = play(t - t0); return { ...REST, ...face, arms, lift }; };
  // 어느 순간을 바로 그려도 같은 그림이 나오게, 늘 1초 앞에서부터 움직여 온다
  const act = (t) => { const body = createBody(); let now = null; for (let i = 12; i >= 0; i--) { const a = pose(max(0, t - i / 12)), l = body.step(a.arms ?? null, 1 / 12), k = i === 12 ? 1 : 1 - exp(-1 / 12 / 0.07); l.body.lift = a.lift; now = { ...a, head: now ? mix(now.head, a.head, k) : a.head, ...l }; who.update(now, 1 / 12, i > 1); } };
  return { gl: renderer.getContext(), draw(t) {
    const [t0, t1, a, b, , line] = SHOTS.find((s) => t < s[1]) ?? SHOTS.at(-1), k = ease((t - t0) / (t1 - t0)), size = H * 0.072, show = ease((t - t0) / 0.35) * ease((t1 - t) / 0.25 + 0.3); act(t);
    ctx.kit.frame(ctx.camera, W / H, { ...a, target: mix(a.target, b.target, k), dir: mix(a.dir, b.dir, k), width: mix(a.width, b.width, k), height: mix(a.height, b.height, k) }); stage.shoot(t);
    g.clearRect(0, 0, W, H); g.globalAlpha = show; g.font = `700 ${size}px Pretendard, "Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`; g.textAlign = 'center'; const w = g.measureText(line).width + size * 1.4, y = H * 0.9; g.fillStyle = '#fffaf0'; g.beginPath(); g.roundRect((W - w) / 2, y - size * 0.95, w, size * 1.5, size * 0.75); g.fill(); g.fillStyle = '#46331f'; g.fillText(line, W / 2, y + size * 0.15); words.needsUpdate = true;
    renderer.setRenderTarget(null); renderer.autoClear = false; renderer.render(over, flat); renderer.autoClear = true;
  } };
};
