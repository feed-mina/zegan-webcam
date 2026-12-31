/*
 * 캐릭터 파일에 없는 표정을 띄울 때 만든다. 파일은 그대로라서 캐릭터를 다시 만들 필요가 없다.
 * 한쪽 웃음과 한쪽 눈썹은 있던 표정을 반으로 나눈 것이고, 입꼬리 내리기와 입 쏠리기는 입 둘레 점을 직접 민다.
 */
import { BufferAttribute } from 'three';
const ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export const EXTRA = ['smileLeft', 'smileRight', 'raiseLeft', 'raiseRight', 'downLeft', 'downRight', 'slide'];

/** 입꼬리 두 곳. 웃을 때 많이 움직이는 점들 가운데 가장 바깥쪽이다 */
export function corners(place, smile) {
  const best = { Left: null, Right: null }, move = (i) => Math.hypot(smile[i], smile[i + 1], smile[i + 2]); let most = 0; for (let i = 0; i < place.length; i += 3) most = Math.max(most, move(i));
  for (let i = 0; i < place.length; i += 3) { if (move(i) < most * 0.4 || Math.abs(place[i]) < 0.008) continue; const side = place[i] > 0 ? 'Left' : 'Right'; if (!best[side] || Math.abs(place[i]) > Math.abs(best[side][0])) best[side] = [place[i], place[i + 1], place[i + 2]]; }
  return best.Left && best.Right ? best : null;
}
/** 표정 하나의 점마다 움직일 거리(미터). place, smile, raise 는 점 자리와 있던 표정 */
export function shape(name, place, { smile, raise }, mouth) {
  const out = new Float32Array(place.length), from = name.startsWith('smile') ? smile : name.startsWith('raise') ? raise : null, s = name.endsWith('Left') ? 1 : -1;
  const middle = (mouth.Left[1] + mouth.Right[1]) / 2, deep = Math.min(mouth.Left[2], mouth.Right[2]) - 0.045, half = (mouth.Left[0] - mouth.Right[0]) / 2;
  for (let i = 0; i < place.length; i += 3) {
    const x = place[i], y = place[i + 1], z = place[i + 2];
    if (from) { const k = ss(-0.010, 0.010, x * s); for (let a = 0; a < 3; a++) out[i + a] = from[i + a] * k; continue; }
    if (z < deep) continue;
    if (name === 'slide') { out[i] = 0.008 * Math.exp(-((x / (half * 2)) ** 2) - ((y - middle) / 0.014) ** 2); continue; }
    // 가운데에서 입꼬리로 갈수록 점점 더 내려가고, 입꼬리를 지나면 볼에서 사라진다
    const c = mouth[s > 0 ? 'Left' : 'Right'], out01 = x * s / half, k = ss(0.05, 1.7, out01) * (1 - ss(1.9, 2.9, out01)) * Math.exp(-(((y - c[1]) / 0.012) ** 2)); out[i + 1] = -0.0085 * k; out[i] = -s * 0.0010 * k;
  }
  return out;
}

export function addExtras(vrm) {
  const faces = []; vrm.scene.traverse((o) => { if (o.isMesh && o.morphTargetDictionary && 'smile' in o.morphTargetDictionary) faces.push(o); });
  const table = (o, name) => { const a = o.geometry.morphAttributes.position[o.morphTargetDictionary[name]], v = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { v[3 * i] = a.getX(i); v[3 * i + 1] = a.getY(i); v[3 * i + 2] = a.getZ(i); } return v; };
  const spots = (o) => { const a = o.geometry.attributes.position, v = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { v[3 * i] = a.getX(i); v[3 * i + 1] = a.getY(i); v[3 * i + 2] = a.getZ(i); } return v; };
  if (!faces.length) return { set() {} };
  const read = faces.map((o) => ({ place: spots(o), smile: table(o, 'smile'), raise: table(o, 'raise') })), join = (k) => { const all = new Float32Array(read.reduce((n, r) => n + r[k].length, 0)); let at = 0; for (const r of read) { all.set(r[k], at); at += r[k].length; } return all; };
  const mouth = corners(join('place'), join('smile')); if (!mouth) return { set() {} };
  const spot = faces.map((o, n) => {
    const { position, normal } = o.geometry.morphAttributes, names = Object.keys(o.morphTargetDictionary), first = names.length;
    for (const name of EXTRA) { const a = new BufferAttribute(shape(name, read[n].place, read[n], mouth), 3); a.name = name; position.push(a); normal?.push(new BufferAttribute(new Float32Array(a.array.length), 3)); }
    const kept = [...o.morphTargetInfluences]; o.updateMorphTargets(); kept.forEach((v, i) => { o.morphTargetInfluences[i] = v; }); [...names, ...EXTRA].forEach((name, i) => { o.morphTargetDictionary[name] = i; }); return first;
  });
  return { mouth, set(w) { faces.forEach((o, n) => EXTRA.forEach((name, i) => { o.morphTargetInfluences[spot[n] + i] = w[name] || 0; })); } };
}
