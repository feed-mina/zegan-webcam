/*
 * 내 3D 얼굴을 애니메이션 캐릭터의 몸에 얹는다. 캐릭터의 얼굴은 숨기고 몸, 옷, 머리카락은 그대로 쓴다.
 * 몸은 거울처럼 움직이므로(내 오른쪽 → 화면 오른쪽) 얼굴도 좌우를 뒤집어 붙인다. 고개는 캐릭터의 목뼈와 머리뼈를 그대로 따른다.
 */
import * as THREE from 'three';
import { GNMHeadModel } from '../soft/gnm/GNMModel.js';
import { createHead } from './head.js'; import { createLearner, MODEL } from './learn.js'; import { createTwin } from './twin.js';

const cl = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const SIZE = 0.95, TOP = 0.407, CUT = 0.104, NECK = [0.056, 0.047, -0.007];      // 얼굴 크기, GNM 정수리, 목을 자르는 높이, 캐릭터 목의 반너비와 반깊이와 가운데 (미터)

const lin = (v) => Math.max(0.002, (v / 255) ** 2.2), BROWN = [70, 42, 34];      // 기본 단발의 머리색
/** 캐릭터 몸의 원래 살색 숫자와, 그 숫자로 화면에 보이는 색 */
const PALE = { lit: [0.651, 0.323, 0.337], shade: [0.547, 0.099, 0.119], seen: [0.80, 0.75, 0.68] };
/** 쓰이는 점 가운데 가장 높은 곳. 표정으로 늘어날 몫까지 더하는 computeBoundingBox 는 쓰지 않는다 */
function highest({ index, attributes: { position } }) { let y = -9; for (let i = 0; i < (index ? index.count : position.count); i++) y = Math.max(y, position.getY(index ? index.getX(i) : i)); return y; }

/** GNM 의 넓은 목을 캐릭터의 가는 목에 맞춰 오므리고, 어깨 쪽은 잘라 낸다 */
export function trimNeck(head, middle) {
  const { model, region, part, pull, lift } = head, t = model.template, n = model.numVertices, rings = new Map(), key = (y) => Math.round(y / 0.004), skin = (v) => part[v] === 'skin' && !region[v];
  for (let v = 0; v < n; v++) { const y = t[v * 3 + 1], z = t[v * 3 + 2]; if (!skin(v) || y > 0.21 || (z > 0.062 && y > 0.165)) continue; const r = rings.get(key(y)) || [0, 9, -9]; r[0] = Math.max(r[0], Math.abs(t[v * 3])); r[1] = Math.min(r[1], z); r[2] = Math.max(r[2], z); rings.set(key(y), r); }
  // 높이마다 잰 굵기를 이웃과 섞어 매끈하게 읽는다
  const at = (y) => { const c = y / 0.004, sum = [0, 0, 0]; let all = 0; for (let k = Math.floor(c) - 2; k <= Math.floor(c) + 3; k++) { const r = rings.get(k), w = Math.max(0, 3 - Math.abs(c - k)); if (!r || !w) continue; all += w; r.forEach((q, i) => { sum[i] += q * w; }); } return all ? sum.map((q) => q / all) : null; };
  for (let v = 0; v < n; v++) {
    const x = t[v * 3], y = t[v * 3 + 1], z = t[v * 3 + 2], r = skin(v) ? at(y) : null, k = r ? ss(0.205, 0.165, y) * Math.max(ss(0.088, 0.060, z), ss(0.174, 0.160, y)) : 0; if (!k) continue;     // 턱 밑은 그대로 두고 목만 오므린다
    // 끝은 캐릭터의 목 안으로 살짝 들어가 이음매가 겹치지 않는다
    const fit = 0.82 + 0.20 * ss(0.108, 0.128, y), mid = (r[1] + r[2]) / 2, half = Math.max(0.01, (r[2] - r[1]) / 2); pull.setXYZ(v, x * (Math.min(1, NECK[0] * fit / SIZE / r[0]) - 1) * k, 0, (middle + (z - mid) * Math.min(1, NECK[1] * fit / SIZE / half) - z) * k);
  }
  lift.array.fill(0); lift.needsUpdate = pull.needsUpdate = true;      // 진짜 머리카락이 있으니 두께는 뺀다
  const all = model.triangles, keep = []; for (let i = 0; i < all.length; i += 3) if (Math.min(t[all[i] * 3 + 1], t[all[i + 1] * 3 + 1], t[all[i + 2] * 3 + 1]) > CUT) keep.push(all[i], all[i + 1], all[i + 2]);
  head.mesh.geometry.setIndex(keep);
}

export function createGraft({ video, onText = () => {} }) {
  const learner = createLearner(video), ratio = () => video.videoWidth / video.videoHeight || 4 / 3, holder = new THREE.Group(), axis = new THREE.Vector3(); holder.matrixAutoUpdate = false;
  let model = null, twin = null, head = null, vrm = null, on = false, learning = false, loading = null, goal = null, seenAt = 0, shown = null, eyes = [0, 0], hidden = [], tinted = [], fit = null;
  async function load() { model = await GNMHeadModel.load(MODEL, (p) => onText(`3D 얼굴 모델을 받는 중이에요 ${Math.round(p * 100)}% (35MB)`)); twin = createTwin(model); head = createHead(model); head.glow = 0.55; shown = new Float32Array(model.expressionDim); holder.add(head.mesh); }

  function dress() {
    if (!vrm || !fit) return; undress(); const raw = (n) => vrm.humanoid.getRawBoneNode(n), neck = raw('neck');
    // 기본 자세에서 캐릭터의 정수리에 내 정수리를 맞춘다
    const kept = vrm.humanoid.getNormalizedPose(); vrm.humanoid.resetNormalizedPose(); vrm.humanoid.update(); vrm.scene.updateWorldMatrix(true, true);
    const inside = vrm.scene.matrixWorld.clone().invert(), box = new THREE.Box3(), spot = new THREE.Vector3();
    vrm.scene.traverse((o) => { if (!o.isMesh || o === head.mesh) return; const names = [o.material].flat().map((m) => m.name).join(); if (/skin_head|features/.test(names)) { hidden.push(o); if (/skin_head/.test(names)) box.expandByPoint(spot.set(0, highest(o.geometry), 0)); } });
    const top = box.isEmpty() ? spot.setFromMatrixPosition(raw('head').matrixWorld).applyMatrix4(inside).y + 0.197 : box.max.y, place = new THREE.Matrix4().makeScale(-SIZE, SIZE, SIZE).setPosition(0, top - 0.004 - TOP * SIZE, -0.012);
    trimNeck(head, (NECK[2] + 0.012) / SIZE); holder.matrix.copy(neck.matrixWorld.clone().invert().multiply(vrm.scene.matrixWorld).multiply(place)); neck.add(holder); for (const o of hidden) o.visible = false;
    // 목, 손, 다리의 살색과 머리카락 색을 내 사진에서 잰 색에 맞춘다
    const skin = head.tone.skin.map((v, i) => cl(lin(v) / PALE.seen[i], 0.02, 1.1)), light = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2], bright = light(head.tone.hair), hair = head.tone.hair.map((v, i) => cl(lin(bright * 0.6 + v * 0.4) / lin(BROWN[i]), 0.2, 6));
    vrm.scene.traverse((o) => { if (!o.isMesh || o === head.mesh) return; for (const m of [o.material].flat()) {
      const body = /^skin_body/.test(m.name), locks = /^hair/.test(m.name) && !vrm.scene.userData.mine; if (!m.color || (!body && !locks)) continue; tinted.push([m, m.color.clone(), m.shadeColorFactor?.clone(), m.matcapFactor?.clone()]);
      if (body) { const set = (c, base) => c?.setRGB(...base.map((v, i) => v * skin[i])); set(m.color, PALE.lit); set(m.shadeColorFactor, PALE.shade); set(m.matcapFactor, [1, 1, 1]); } else for (const c of [m.color, m.shadeColorFactor]) c?.setRGB(c.r * hair[0], c.g * hair[1], c.b * hair[2]);
    } });
    vrm.humanoid.setNormalizedPose(kept);
  }
  function undress() { holder.removeFromParent(); for (const o of hidden) o.visible = true; for (const [m, c, s, k] of tinted) { if (c) m.color.copy(c); if (s) m.shadeColorFactor.copy(s); if (k) m.matcapFactor.copy(k); } hidden = []; tinted = []; }

  return {
    get on() { return on; }, get learning() { return learning; }, get fit() { return fit; }, get holder() { return holder; }, get head() { return head; }, get twin() { return twin; },
    /** 캐릭터가 바뀌면 다시 얹는다. mine: 이미 내 머리색으로 만든 캐릭터인지 */
    attach(next, mine = false) { undress(); vrm = next; if (vrm) vrm.scene.userData.mine = mine; if (on && fit) dress(); },
    /** 내 얼굴을 쓴다. 처음이면 모델을 받고 얼굴형을 잰다 */
    async start(again = false) { loading ||= load().catch((error) => { loading = null; throw error; }); await loading; on = true; if (!fit || again) { learning = true; learner.reset(); onText(learner.text); } else { onText(''); dress(); } },
    stop() { on = learning = false; onText(''); undress(); },
    see(landmarks, stamp, blend = {}) {
      if (!on || !twin) return; const aspect = ratio();
      if (learning) { const got = learner.see(landmarks, stamp, blend, aspect); onText(learner.text); if (!got) return; fit = twin.learn(got.shots, aspect); head.wear(got.canvas, got.landmarks, twin.follow(got.landmarks, aspect), aspect); learning = false; onText(''); dress(); }
      if (fit) { const p = twin.follow(landmarks, aspect, blend); goal = { expression: Float32Array.from(p.expression), eyes: p.eyes }; seenAt = performance.now(); }
    },
    /** 화면을 그리기 직전, 캐릭터의 뼈를 움직인 다음에 부른다 */
    step(dt) {
      if (!on || !fit || !holder.parent) return; const live = goal && performance.now() - seenAt < 900 ? goal : null, k = 1 - Math.exp(-dt / 0.05), t = performance.now() / 1000; let far = 0;
      for (let i = 0; i < shown.length; i++) { const d = (live ? live.expression[i] : 0) - shown[i]; if (d) { shown[i] += d * k; far = Math.max(far, Math.abs(d)); } } if (far > 0.004) model.setExpressionVector(shown);
      const look = live ? live.eyes : [0.03 * Math.sin(t * 0.7), 0]; eyes = eyes.map((v, i) => v + (look[i] - v) * k); for (const j of [2, 3]) model.setJointRotation(j, eyes[1], eyes[0], 0);
      // 뒤집어 붙였으므로 고개의 돌리기와 갸웃은 방향을 바꿔 넣는다
      const q = vrm.humanoid.getNormalizedBoneNode('head').quaternion, w = cl(q.w, -1, 1), turn = 2 * Math.acos(Math.abs(w)), s = Math.sqrt(Math.max(1e-12, 1 - w * w)) * (w < 0 ? -1 : 1); axis.set(q.x, q.y, q.z).multiplyScalar(turn < 1e-5 ? 0 : turn / s);
      model.setJointRotation(1, axis.x, -axis.y, -axis.z); head.update();
    },
  };
}
