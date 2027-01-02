/*
 * 온몸 3D 나: 구글의 온몸 모델(GNM Body)에 내 얼굴, 옷, 머리카락을 입힌다. 얼굴부터 손끝까지 한 덩어리라 이음매가 없다.
 * 모델 파일(약 15MB)은 구글의 GNM 안내 페이지에서 받는다. 몸도 거울이라 통째로 좌우를 뒤집어 그린다.
 */
import * as THREE from 'three';
import { GNMBodyModel, loadBodyData } from '../soft/gnm/GNMBodyModel.js'; import { pose } from '../anime/drive.js'; import { printOf } from './print.js'; import { createGauge, fitTo, NAMES as PART_NAMES, PARTS } from './fit.js';
import { fabric, tailor, undress } from './borrow.js'; import { COLORS, dress, fields, limbs, OUTFITS, sockets, wornColor } from './clothes.js'; import { createCoat, ownOf } from './coat.js'; import { createFigure, skinned } from './figure.js'; import { growHair } from './hair.js'; import { createRig } from './rig.js'; import { DOLL, SELF } from './self.js'; import { hat, robe } from './wizard.js';

/** 사진에서 머리 길이를 짐작한다: 턱 옆과 목 옆이 머리카락 색이면 긴 머리다 */
export function guessHair(canvas, l, tone) {
  const { width: w, height: h } = canvas, ink = canvas.getContext('2d', { willReadFrequently: true }), wide = (l[454].x - l[234].x) * w, far = (c, d) => Math.hypot(...c.map((v, i) => v - d[i]));
  const light = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2], most = light(tone.skin) * 0.62;
  const dark = (x, y) => { const X = Math.round(x), Y = Math.round(y); if (X < 2 || Y < 2 || X > w - 3 || Y > h - 3) return false; const d = ink.getImageData(X - 2, Y - 2, 5, 5).data, c = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let a = 0; a < 3; a++) c[a] += d[i + a] * 4 / d.length; return light(c) < Math.max(most, light(tone.hair) * 1.3) && far(c, tone.hair) < 110; };
  // 어두운 배경에 속지 않게, 얼굴 양쪽이 모두 머리카락 색일 때만 내려온 머리로 본다
  const both = (dy) => [[l[234].x, -1], [l[454].x, 1]].every(([x, s]) => [0.08, 0.16, 0.24].filter((d) => dark(x * w + s * d * Math.abs(wide), l[152].y * h + dy * Math.abs(wide))).length >= 1), brow = [[l[9].x, mid(l[9].y, l[10].y, 0.55)], [l[108].x, l[108].y], [l[337].x, l[337].y]].filter(([x, y]) => dark(x * w, y * h)).length;
  return { kind: both(-0.12) ? (both(0.30) ? 'long' : 'bob') : 'short', fringe: brow > 1, part: 0.4 };
}
/** 고른 키, 체형, 어깨 → 온몸 모델의 숫자. 모델의 평균 체형은 화면에서 커 보여서, 가운데(0)를 조금 날씬하게 잡는다 */
export const BASE = { height: -0.6, build: -1.25, shoulder: -0.9, chest: -0.9 };
export const shapeOf = (w) => [[0, BASE.height + w.height], [16, BASE.build + w.build], [10, BASE.shoulder + w.shoulder], [17, BASE.chest]];
const mid = (a, b, k) => a + (b - a) * k, GLOW = 0.24;
/** 사진에서 윗옷 무늬를 뜬다. 옷이 안 보이면 null */
const shirtPrint = (canvas, landmarks, skin) => { const { width: w, height: h } = canvas; return printOf(canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data, w, h, landmarks, skin); };

/** onText(글, 오류인지, 몇 ms 뒤에 거둘지): 안내 글을 보낼 곳. onMade: 3D 나를 새로 만들 때마다 부를 것 */
export function createWhole({ face, onText = () => {}, onMade = () => {} }) {
  const group = new THREE.Group(); group.scale.x = -1; group.visible = false; let body = null, figure = null, rig = null, on = false, loading = null, worn = [], made = false, arm = null, chosen = null, fitted = null, gauge = null, printed = false, owner = null, lent = null, turn = 0, hear = false; const coat = createCoat(), tell = (t) => { if (hear) onText(t); }, wish = { hair: 'auto', fringe: 'auto', print: 'auto', outfit: 'photo', color: 'auto', bottom: 'auto', hat: 'both', doll: 0.7, height: 0, build: 0, shoulder: 0 };
  async function load() { const data = await loadBodyData(undefined, (p) => tell(`온몸 모델을 받는 중이에요 ${Math.round(p * 100)}% (15MB)`)); body = new GNMBodyModel(data); figure = createFigure(body, face.head); rig = createRig(body); arm = limbs(body).arm; group.add(figure.mesh); }
  /** 고른 체형에, 카메라로 잰 내 비율을 더한다. 어깨 칸은 잰 값 위에서 움직인다 */
  function shapeBody() { body.identity.fill(0); shapeOf(wish).forEach(([k, v]) => { body.identity[k] = v; }); for (const k in fitted || {}) body.identity[k] = fitted[k] + (Number(k) === PARTS.shoulder ? wish.shoulder : 0); }
  function endGauge() {
    if (!gauge) return; const { done, timer, after } = gauge, want = gauge.result(); gauge = null; clearTimeout(timer); const parts = Object.keys(want);
    if (!parts.length) { onText(after ? '얼굴은 읽었어요. 몸이 잘 안 보여서 몸 비율은 그대로 뒀어요.' : '몸이 잘 안 보여서 비율을 못 쟀어요. "몸도 따라 하기"를 켜고 어깨와 골반이 보이게 서 주세요.', false, 8000); done(false); return; }
    const shoulder = wish.shoulder; fitted = null; wish.shoulder = 0; shapeBody(); body.updateIdentity(); fitted = fitTo(body, want); wish.shoulder = shoulder; if (on && face.fit) make();
    onText(`${parts.map((p) => PART_NAMES[p]).join(', ')} 비율을 내 몸에 맞췄어요.`, false, 6000); done(true);
  }
  /** 캐릭터의 옷. 캐릭터가 없으면 null */
  const borrowed = () => lent ||= owner && undress(owner);
  let fitting = null;      // 맞춘 옷. 체형과 얼굴형이 그대로면 다시 맞추지 않는다
  function wearLent(at, feet) {
    const key = [...body.identity].join(); if (fitting?.key !== key || fitting.fit !== face.fit || fitting.from !== lent) fitting = { key, fit: face.fit, from: lent, ...tailor(lent, body, at) }; const geometry = fitting.geometry.clone(), covered = fitting.covered.slice(), socks = fields(body, limbs(body)).socks; for (let v = 0; v < covered.length; v++) if (socks[v] > 0.012) covered[v] = 1; return { covered, parts: [[geometry, fabric(lent.map)], sockets(body, at, feet)] }; }
  const shine = () => { if (face.head) face.head.glow = coat.glow(GLOW * SELF.value); }, coatOn = () => { coat.wear({ head: face.head, figure, worn }); shine(); };
  /** 얼굴을 다 쟀거나 체형, 머리, 옷을 바꿨을 때 다시 만든다. 캐릭터가 없는 곳에서 캐릭터의 옷을 골라 두었으면 사진 속 옷을 입힌다 */
  function make() {
    const { head, photo } = face; head.doll = DOLL.value = wish.doll; shine(); for (const m of worn) { const own = ownOf(m); group.remove(m); m.geometry.dispose(); own.userData.sheet?.dispose(); own.dispose(); } worn = [];
    shapeBody(); const kept = Float32Array.from(face.model.expression); face.model.setExpressionVector(new Float32Array(kept.length)); figure.shape(); figure.paint();
    const guess = guessHair(photo.canvas, photo.landmarks, head.tone), top = wornColor(photo.canvas, photo.landmarks, head.tone.skin) || [58, 72, 98], kind = wish.outfit === 'anime' && !borrowed() ? 'photo' : wish.outfit, set = OUTFITS[kind] || {}, plain = kind !== 'photo', paint = COLORS[wish.color], under = COLORS[wish.bottom], seen = plain || paint || wish.print === 'no' ? null : shirtPrint(photo.canvas, photo.landmarks, head.tone.skin), at = figure.attributes.position.array, feet = set.feet || [222, 220, 214], clothes = kind === 'anime' ? wearLent(at, feet) : dress(body, { top: (!set.robe && paint) || (seen ? seen.color : set.colors?.[0] || top), print: seen && !seen.plain ? seen : null, bottom: (!set.robe && under) || (kind === 'dress' && paint) || set.colors?.[1] || COLORS.dark, feet, skin: at, outfit: set }); printed = !!(seen && !seen.plain);
    // 마법사 의상: 옷 색은 로브와 모자에, 아래옷 색 칸은 안감과 목도리에 들어간다. 넓은 소매 속의 팔은 그리지 않는다
    const dyed = { ...(paint ? { robe: paint } : {}), ...(under ? { accent: under } : {}) }, gown = set.robe ? robe(body, at, { ...dyed, scarf: ['both', 'scarf'].includes(wish.hat) }) : null; if (gown) { clothes.parts.push(...gown.parts); gown.hidden.forEach((yes, v) => { if (yes) clothes.covered[v] = 1; }); } figure.hide(clothes.covered);
    const style = { kind: wish.hair === 'auto' ? guess.kind : wish.hair, fringe: wish.fringe === 'auto' ? guess.fringe : wish.fringe === 'yes', part: guess.part }, hair = growHair({ body, scalp: head.scalp, ears: head.ears, to: figure.to, position: figure.attributes.position.array, arm, style, color: head.tone.hair });
    if (gown && ['both', 'hat'].includes(wish.hat)) clothes.parts.push(...hat(body, at, hair.geometry.attributes.position.array, dyed));
    for (const [g, m] of [...clothes.parts, [hair.geometry, hair.material]]) { const mesh = skinned(g, m, figure.bones); worn.push(mesh); group.add(mesh); }
    face.model.setExpressionVector(kept); figure.express(); rig.measure(); made = true; chosen = style; if (coat.kind !== 'photo') coatOn(); onMade();
  }
  return {
    group, wish, get on() { return on; }, get body() { return body; }, get figure() { return figure; }, get rig() { return rig; }, get worn() { return worn; }, get style() { return chosen; },
    /** 3D 나를 켠다. 얼굴을 재어 두었으면 그 얼굴로 바로 만들고, 아니면 잰 다음에 만든다. again: 새로 잰다. say: 재는 동안의 안내를 받을 곳. 기다리는 사이에 껐으면 켜지 않는다. then: 온몸이 나온 뒤에 부를 것 */
    async start(again = false, say = onText, then = () => {}) {
      const mine = ++turn; hear = true; if (!face.learning) face.listen(tell); await face.ready(); await (loading ||= load().catch((error) => { loading = null; throw error; })); if (mine !== turn) return; on = true;
      const show = () => { if (!on) return; make(); group.visible = true; then(); }; if (!face.fit || again) face.learn(say, show); else { face.listen(tell); onText(''); show(); }
    },
    /** 3D 나를 끈다. 몸 비율을 재던 중이면 조용히 그만둔다 (끈 뒤에 "몸이 잘 안 보여서" 같은 글이 뒤늦게 뜨지 않게) */
    stop() { turn++; on = hear = false; face.quit(); face.listen(() => {}); if (gauge) { const { done, timer } = gauge; gauge = null; clearTimeout(timer); done(false); } onText(''); group.visible = false; },
    /** 겉모습: photo 사진을 입힌다, clay 점토, wire 그물. 옷과 머리카락도 함께 바뀐다 */
    set look(k) { coat.kind = k; if (made && face.fit) coatOn(); }, get look() { return coat.kind; },
    change(next) { Object.assign(wish, next); if (on && face.fit) make(); },
    /** 인형처럼 다듬는 세기. 옷과 머리는 다시 만들지 않아서 끄는 동안에도 바로 보인다 */
    polish(k) { wish.doll = k; if (made && face.fit) { face.head.doll = DOLL.value = k; figure.doll(); } },
    /** 옷을 빌려줄 캐릭터. 캐릭터의 옷을 골라 둔 채로 캐릭터가 늦게 오면 그때 갈아입는다 */
    lend(vrm) { owner = vrm; lent = null; if (wish.outfit === 'anime' && on && made && face.fit) make(); }, get lends() { return !!owner; },
    get shown() { return on && made && group.visible; },
    /** 카메라가 읽은 몸 점을 받는다. 비율을 재는 동안에만 모은다 */
    see(pose) { if (!gauge || !pose?.worldLandmarks || pose === gauge.last) return; gauge.last = pose; gauge.add(pose.worldLandmarks); if (gauge.count >= 24) endGauge(); },
    /** 내 몸 비율 재기: 몇 초 동안 몸 점을 모아 어깨, 팔, 다리 길이를 맞춘다. 맞췄으면 true. after: 얼굴을 읽은 데 이어서 재는 것이면 참 (안내 글이 달라진다) */
    fitBody(wait = 6000, after = false) { if (gauge) return Promise.resolve(false); onText(after ? '이어서 몸 비율을 재요. 어깨와 골반이 보이게 서 주세요.' : '몸 비율을 재는 중이에요. 어깨와 골반이 보이게 서 주세요.'); return new Promise((done) => { gauge = Object.assign(createGauge(), { done, after, last: null, timer: setTimeout(endGauge, wait) }); }); },
    /** 처음 비율로 되돌린다. 재는 중이면 그만 잰다 */
    unfit() { if (gauge) { const { done, timer } = gauge; gauge = null; clearTimeout(timer); done(false); } else { fitted = null; if (on && face.fit) make(); } onText(''); }, get fitted() { return fitted; }, get fitting() { return !!gauge; }, /** 사진의 윗옷 무늬를 입혔는지 */ get printed() { return printed; },
    /** 스스로 내는 빛을 줄이거나 되돌린다 (0~1). 어두운 테마에서 방의 빛이 몸에 묻게 한다 */
    set self(k) { SELF.value = k; if (made) shine(); }, get self() { return SELF.value; },
    /** 연기 값으로 한 장면 움직인다 */
    step(value, dt) { if (!this.shown) return; pose(rig.vrm, value, { gaze: true }); face.model.resetPose(); const moved = face.step(dt); rig.apply(face.eyes); if (moved) figure.express(); },
  };
}
