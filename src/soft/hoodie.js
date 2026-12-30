/*
 * 짧고 통통한 몸통과 후드티, 소매, 손, 끈, 주머니, 배지.
 * 몸통은 한 번만 빚고, 움직일 때는 소매 주름과 손가락 마디만 다시 놓는다. 팔 값은 body.js 에서 온다.
 */
import { cl, ss, mix, noise, fold, grid, curve } from './cloth.js';
const SKIN0 = [0.93, 0.655, 0.505], YELLOW = 0xf6bf3a, RIB = 0xf2b52e;
let kitOf = null; const setKit = (k) => { kitOf = k; };
export { setKit };
export function dress({ THREE, V, M, body, knit, skin: SKIN = SKIN0, fine = 1, headAt = null }) { const F = (n) => Math.round(n * fine), SN = F(170); const YS = 0.58, yS = (y) => (y < 0 ? y * YS : y), yU = (y) => (y < 0 ? y / YS : y);
  const ribM = M.knit(RIB), neck = V(0, 0.13, 0);
  const torso = grid(THREE, F(240), SN, knit, body, { wrap: true });
  const PX = [[0.125, 0.100, 0.100], [0.105, 0.108, 0.104], [0.085, 0.114, 0.107], [0.062, 0.121, 0.110], [0.040, 0.128, 0.113], [0.015, 0.135, 0.117], [-0.02, 0.141, 0.122], [-0.08, 0.148, 0.130], [-0.17, 0.157, 0.140], [-0.25, 0.166, 0.150], [-0.32, 0.172, 0.156], [-0.365, 0.170, 0.154], [-0.44, 0.158, 0.143]];
  const prof = (y) => { let i = 0; while (i < PX.length - 2 && PX[i + 1][0] > y) i++; const a = PX[Math.max(0, i - 1)], b = PX[i], c = PX[i + 1], d = PX[Math.min(PX.length - 1, i + 2)], f = cl((b[0] - y) / (b[0] - c[0]), 0, 1); return [1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)); };
  function torsoAt(th, y, o, off = 0) { const [rx, rz] = prof(y), s = Math.sin(th), c = Math.cos(th), e = 2 / mix(2.5, 2.05, ss(0.0, 0.08, y)), x = Math.sign(s) * Math.abs(s) ** e, z = Math.sign(c) * Math.abs(c) ** e; let r = 0;
    const n = noise(s * 2 + 4, y * 5, c * 2), dn = ss(0.02, -0.2, y);
    r += 0.0105 * fold(y * 48 + Math.abs(s) * 6 + n * 4) * ss(-0.18, -0.34, y) * (0.55 + 0.45 * n);                                // 밑단 위로 모이는 주름
    r += 0.0105 * fold(th * 7 + y * 22 * Math.sign(s) + n * 3) * Math.exp(-(((Math.abs(th) - 1.15) / 0.5) ** 2)) * ss(0.03, -0.05, y) * ss(-0.32, -0.12, y);     // 겨드랑이에서 내려오는 주름
    r += 0.0085 * n * dn + 0.0060 * fold(y * 30 - Math.abs(s) * 9 + n * 5) * ss(-0.06, -0.2, y) * ss(-0.34, -0.2, y) * (0.4 + 0.6 * Math.abs(s)); const hem = 1 - ss(-0.376, -0.372, y); r = mix(r, -0.006 + 0.0011 * Math.cos(th * 190), hem);
    o[0] = x * (rx + r + off); o[1] = yS(y); o[2] = z * (rz + r + off) + 0.010 * ss(0.0, -0.12, y) * Math.max(0, c) - 0.006; return o; }
  // ── 손: 뼈 21개에 붙은 살. 한 번 빚어 두고 마디마다 돌린다 ──
  const hands = {}, skinM = M.skin();
  // 손목에서 손끝까지(왼손, 손바닥이 +z, 손가락이 +y, 엄지가 -x)
  const HB = [[[-0.012, 0.012, 0.004], [-0.030, 0.036, 0.012], [-0.045, 0.064, 0.016], [-0.053, 0.087, 0.016]], [[-0.014, 0.02, 0], [-0.026, 0.086, 0], [-0.030, 0.124, 0.001], [-0.032, 0.147, 0.002], [-0.033, 0.166, 0.003]], [[-0.003, 0.02, 0], [-0.0045, 0.090, -0.002], [-0.0045, 0.133, 0], [-0.0045, 0.160, 0.001], [-0.0045, 0.181, 0.002]], [[0.008, 0.02, 0], [0.016, 0.086, -0.001], [0.0185, 0.126, 0], [0.020, 0.152, 0.001], [0.021, 0.171, 0.002]], [[0.017, 0.02, 0.002], [0.034, 0.078, 0], [0.040, 0.107, 0.001], [0.0435, 0.126, 0.002], [0.046, 0.142, 0.003]]];
  const RAD = [[0.0174, 0.0146, 0.0122, 0.0105], [0.0149, 0.0124, 0.0107, 0.0094, 0.0082], [0.0149, 0.0128, 0.0110, 0.0097, 0.0083], [0.0149, 0.0122, 0.0104, 0.0092, 0.0079], [0.0143, 0.0109, 0.0091, 0.0081, 0.0071]];
  const { sd, op } = kitOf; let handGeo = null;
  function sculptHand() {
    const seg = []; HB.forEach((b, f) => { for (let i = f ? 1 : 0; i < b.length - 1; i++) seg.push(sd.capsule(b[i], b[i + 1], RAD[f][i], RAD[f][i + 1])); });
    const palm = op.blend(0.012, ...HB.slice(1).map((b, i) => sd.capsule(b[0], b[1], 0.0125, 0.0105)), sd.capsule([0, -0.045, 0], [0, 0.012, 0], 0.0245, 0.0215), sd.ellipsoid(-0.018, 0.038, 0.010, 0.017, 0.026, 0.012), sd.ellipsoid(0.021, 0.036, 0.008, 0.013, 0.028, 0.010));
    const f = op.blend(0.0065, palm, ...seg.slice(0, 3)), knuck = HB.slice(1).flatMap((b, i) => [sd.ellipsoid(b[2][0], b[2][1], b[2][2] - 0.0022, 0.0078, 0.0085, 0.0078), sd.ellipsoid(b[1][0], b[1][1], b[1][2] - 0.003, 0.0095, 0.010, 0.0095)]);
    const all = op.blend(0.0045, f, ...seg.slice(3), ...knuck); const flat = (x, y, z) => all(x, y, z * (y > 0.02 ? 1.06 : 1.25));
    const geo = kitOf.sculpt(flat, [-0.075, -0.05, -0.04, 0.062, 0.195, 0.045], { detail: 92, ao: 0, floor: null }); geo.computeVertexNormals(); const p = geo.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), col = new Float32Array(n * 3);
    // 뼈 번호: 0 손목, 손가락마다 세 마디
    const bones = [{ a: [0, -0.045, 0], b: [0, 0.07, 0], i: 0 }]; HB.forEach((b, f) => { const o = f ? 1 : 0; for (let k = 0; k < 3; k++) bones.push({ a: b[k + o], b: b[k + o + 1], i: 1 + f * 3 + k, f }); });
    const dist = (x, y, z, s) => { const ex = s.b[0] - s.a[0], ey = s.b[1] - s.a[1], ez = s.b[2] - s.a[2], l2 = ex * ex + ey * ey + ez * ez, t = cl(((x - s.a[0]) * ex + (y - s.a[1]) * ey + (z - s.a[2]) * ez) / l2, 0, 1); return [Math.hypot(x - s.a[0] - ex * t, y - s.a[1] - ey * t, z - s.a[2] - ez * t), t]; };
    const TIP = [0.72, 0.36, 0.29]; for (let v = 0; v < n; v++) { const x = p.getX(v), y = p.getY(v), z = p.getZ(v); let best = 1e9, bf = -1; for (const s of bones) if (s.i) { const d = dist(x, y, z, s)[0]; if (d < best) { best = d; bf = s.f; } }
      const chain = bones.filter((s) => s.i && s.f === bf), root = chain[0]; const along = (s) => { const e = [s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]], l = Math.hypot(...e); return ((x - s.a[0]) * e[0] + (y - s.a[1]) * e[1] + (z - s.a[2]) * e[2]) / l; }; const soft = 0.0062; const w1 = ss(-soft * (bf ? 1.2 : 2.2), soft * (bf ? 1.2 : 2.0), along(chain[0])), w2 = ss(-soft, soft, along(chain[1])), w3 = ss(-soft * 0.8, soft * 0.8, along(chain[2]));
      const W = [1 - w1, w1 * (1 - w2), w1 * w2 * (1 - w3), w1 * w2 * w3], I = [0, chain[0].i, chain[1].i, chain[2].i]; for (let k = 0; k < 4; k++) { si[v * 4 + k] = I[k]; sw[v * 4 + k] = W[k]; }
      const q = SKIN.map((c, k) => mix(c, TIP[k], 0.42 * w3 * ss(0, 0.02, along(chain[2])) + 0.18 * (Math.exp(-(((along(chain[1]) - 0) / 0.006) ** 2)) + 0.6 * Math.exp(-((along(chain[0]) / 0.008) ** 2))) * (z < 0 ? 1 : 0.4))); const last = chain[2], tn = along(last), nail = bf >= 0 && z < last.b[2] - 0.0022 ? ss(0.0012, 0, Math.abs(x - last.b[0]) - 0.0044) * ss(-0.0015, 0.001, tn - (bf ? 0.0075 : 0.008)) : 0; if (nail > 0) for (let k = 0; k < 3; k++) q[k] = mix(q[k], [0.93, 0.62, 0.55][k], 0.75 * nail); const m = 1 + 0.05 * noise(x * 120, y * 120, z * 120); col.set(q.map((c) => c * m), v * 3); }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aRest', p.clone()); return geo; }
  handGeo = sculptHand();
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const g = new THREE.Group(); body.add(g); const flip = new THREE.Group(); flip.scale.x = s; g.add(flip);
    const bones = [new THREE.Bone()]; HB.forEach((b, f) => { const o = f ? 1 : 0; for (let k = 0; k < 3; k++) { const j = new THREE.Bone(), par = k ? b[k + o - 1] : [0, 0, 0]; j.position.set(b[k + o][0] - par[0], b[k + o][1] - par[1], b[k + o][2] - par[2]); (k ? bones[bones.length - 1] : bones[0]).add(j); bones.push(j); } });
    const m = new THREE.SkinnedMesh(handGeo, side === 'L' ? skinM : skinM.clone()); if (side === 'R') { m.material.onBeforeCompile = skinM.onBeforeCompile; m.material.customProgramCacheKey = skinM.customProgramCacheKey; } m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.add(bones[0]); flip.add(m); flip.updateMatrixWorld(true); m.bind(new THREE.Skeleton(bones));
    hands[side] = { s, g, bones, sleeve: grid(THREE, F(96), SN, M.knit(0xffffff, { vertexColors: true }), body, { wrap: true, color: true }) }; }
  const YC = new THREE.Color(YELLOW), RC = new THREE.Color(RIB), Z0 = V(0, 0, 0);
  const UP = 0.150, FO = 0.140;
  function arm(side, A) {
    const h = hands[side], s = h.s, a = A[side === 'L' ? 'armL' : 'armR'], n1 = (q) => V(...q).normalize(), up = n1(a.up), fo = n1(a.fore), hi = ss(-0.2, 0.9, up.y), B = A.body || {}, sh = side === 'L' ? B.shrugL || 0 : B.shrugR || 0;
    const S = V(s * (0.112 - 0.010 * hi), 0.012 + 0.045 * hi + 0.03 * sh, -0.018 + 0.03 * Math.max(0, up.z)), E = S.clone().addScaledVector(up, UP), W = E.clone().addScaledVector(fo, FO);
    const hd = a.hand ? n1(a.hand) : fo.clone(), pn = n1(a.palm), T = headAt && a.touch?.[3] > 0.01 ? a.touch : null;
    // 손 자리를 아는 팔: 얼굴에서 본 손바닥 자리(T)로 손목을 보내고, 어깨와 손목 사이에서 팔꿈치를 짐작한다. 볼이나 턱에 가까우면 얼굴 위에 얹는다
    if (T) {
      const [tx, ty, near, k] = T, P = V(Math.sign(tx) * mix(Math.abs(tx) * 0.155, Math.min(Math.abs(tx) * 0.092, 0.180), near), headAt.y - 0.012 + ty * 0.088, 0.15), px = P.x / headAt.rx, py = (P.y - headAt.y) / headAt.ry, d = Math.hypot(px, py), m = d > 0.86 ? 0.86 / d : 1, F = V(headAt.x + px * m * headAt.rx, headAt.y + py * m * headAt.ry, 0); F.z = headAt.z + headAt.rz * Math.sqrt(1 - (d * m) ** 2) * 0.70 + 0.115;      // 후드 테두리와 옆머리보다 앞
     
      const nr = V((F.x - headAt.x) * 6, (F.y - headAt.y) * 3, 1.1).normalize();
      P.lerp(F.addScaledVector(nr, 0.022), near); hd.addScaledVector(nr, -hd.dot(nr) * near * k).normalize(); pn.lerp(nr.clone().negate(), near * k * 0.8).normalize();
      // 팔이 짧아서 안 닿으면 소매를 조금 늘이고, 그래도 안 닿으면 손을 얼굴 앞에서 아래로 내린다. 얼굴 속으로 파고들지 않게
      const far = (UP + FO) * (1 + 0.35 * near * k); P.addScaledVector(hd, -0.062); for (let i = 0; i < 40 && near > 0.3 && P.distanceTo(S) > far - 0.004; i++) P.y -= 0.01;
      W.lerp(P, k); const q = W.clone().sub(S), L = cl(q.length(), 0.07, far - 0.004), g = Math.max(1, (L + 0.004) / (UP + FO)), U = UP * g, O = FO * g; q.normalize(); W.copy(S).addScaledVector(q, L);
      const c = (U * U + L * L - O * O) / (2 * L), r = Math.sqrt(Math.max(0, U * U - c * c)), o = V(s * 0.55, -0.80, 0.10).lerp(up, 1 - k); o.addScaledVector(q, -o.dot(q)); if (o.length() < 0.05) o.set(s, 0, 0).addScaledVector(q, -s * q.x); o.normalize(); E.copy(S).addScaledVector(q, c).addScaledVector(o, r);
    }
    // 팔이 몸통에 파묻히지 않게
    for (const q of [E, W]) if (q.y < 0.03 && q.y > -0.29) { const [rx, rz] = prof(yU(q.y)), m = 0.054, X = rx + m, Z = rz + m, d = Math.hypot(q.x / X, (q.z + 0.005) / Z); if (d < 1) { if (q.z > 0.02 || Math.abs(q.x) < 0.11) q.z = Z * Math.sqrt(Math.max(0, 1 - (q.x / X) ** 2)) - 0.005; else q.x = s * X * Math.sqrt(Math.max(0, 1 - ((q.z + 0.005) / Z) ** 2)); } }
    // 머리가 커서, 든 팔이 머리 뒤로 숨지 않게 바깥과 앞으로 밀어낸다
    let tip = null;
    if (headAt && !(T && T[2] * T[3] > 0.5)) {
      const out = (q, pad) => { const x = q.x - headAt.x, y = q.y - headAt.y, z = Math.max(q.z - headAt.z, 0.02), d = Math.hypot(x / (headAt.rx + pad), y / (headAt.ry + pad), z / (headAt.rz + pad)); if (d >= 1) return; const flat = Math.hypot(x / (headAt.rx + pad), z / (headAt.rz + pad)) || 1e-3, grow = Math.sqrt(Math.max(0, 1 - (y / (headAt.ry + pad)) ** 2)) / flat; q.x = headAt.x + (Math.abs(x) < 0.02 ? s * 0.02 : x) * grow; q.z = headAt.z + z * grow; };
      out(E, 0.05); out(W, 0.045); tip = W.clone().addScaledVector(hd, 0.13); const was = tip.clone(); out(tip, 0.03); if (tip.distanceTo(was) < 1e-4) tip = null; }
    up.copy(E).sub(S).normalize(); fo.copy(W).sub(E).normalize(); const bendy = 1 - up.dot(fo);
    // 소매: 팔꿈치 안쪽이 접히고, 바깥쪽은 당겨진다. 손목 위에 천이 모인다
    const nn = SN, C = [], N = [], Bn = [], S0 = S.clone().addScaledVector(up, -0.03).add(V(-s * 0.012, 0.004, 0)), LU = S0.distanceTo(E), LF = E.distanceTo(W), Ltot = LU + LF, rr = Math.min(0.045, LU * 0.4);
    const at = (d) => { if (d < LU - rr) return S0.clone().addScaledVector(up, d); if (d > LU + rr) return E.clone().addScaledVector(fo, d - LU); const t = (d - LU + rr) / (2 * rr), p0 = E.clone().addScaledVector(up, -rr), p2 = E.clone().addScaledVector(fo, rr); return p0.multiplyScalar((1 - t) ** 2).addScaledVector(E, 2 * t * (1 - t)).addScaledVector(p2, t * t); };
    const inner = fo.clone().sub(up); if (inner.length() < 0.06) inner.set(0, 0, 1); inner.normalize(); let ref = inner.clone(); for (let j = 0; j <= nn; j++) { const d = j / nn * Ltot, p = at(d), t = at(Math.min(Ltot, d + 0.004)).sub(at(Math.max(0, d - 0.004))).normalize(), b = V(0, 0, 0).crossVectors(t, ref).normalize(); ref = V(0, 0, 0).crossVectors(b, t).normalize(); C.push(p); N.push(ref.clone()); Bn.push(b); }
    h.sleeve.shape((u, v, o) => { const j = Math.round(v * nn), d = v * Ltot, th = u * Math.PI * 2, c = Math.cos(th), q = Math.sin(th), e = (d - LU) / 0.058, el = Math.exp(-e * e), cuff = ss(Ltot - 0.040, Ltot - 0.037, d), n = noise(c * 1.6 + s * 7, d * 14, q * 1.6);
      let r = mix(0.066, 0.046, ss(0, Ltot * 0.95, d)) + 0.004 * n; const inn = cl(c, 0, 1);
      r += bendy * el * (0.0085 * fold(d * 235 + n * 2 + q * 1.2) * (0.25 + 0.75 * inn) - 0.012 * inn + 0.004 * cl(-c, 0, 1));
      r += 0.0055 * fold(d * 165 + n * 3 + th * 1.0) * ss(Ltot - 0.13, Ltot - 0.055, d) * (1 - cuff) + 0.009 * ss(Ltot - 0.10, Ltot - 0.05, d) * (1 - cuff);       // 손목 위에 모인 주름
      r += 0.0050 * fold(d * 90 + q * 2.6 + n * 3 + s) * Math.exp(-(((d - 0.07) / 0.06) ** 2)) * (0.6 + 0.4 * hi) + 0.0022 * fold(d * 60 + th * 2 + n * 4) * (1 - cuff);
      { const k = cl(d / 0.045, 0, 1); r *= Math.sqrt(1 - (1 - k) ** 2); }
      if (cuff) r = mix(r, 0.0335 + 0.0010 * Math.cos(th * 42) - 0.003 * ss(Ltot - 0.006, Ltot, d), cuff);
      o[0] = C[j].x + (N[j].x * c + Bn[j].x * q) * r; o[1] = C[j].y + (N[j].y * c + Bn[j].y * q) * r; o[2] = C[j].z + (N[j].z * c + Bn[j].z * q) * r;
      const lay = 0.010 * (1 - Math.abs(up.y)) * cl(-(N[j].y * c + Bn[j].y * q), 0, 1) * (1 - cuff) * ss(0.04, 0.12, d); o[1] -= lay; },     // 천은 아래로 늘어진다
      (u, v, o, k) => { const t = ss(Ltot - 0.040, Ltot - 0.037, v * Ltot); k[0] = mix(YC.r, RC.r, t); k[1] = mix(YC.g, RC.g, t); k[2] = mix(YC.b, RC.b, t); });
    // 손
    if (tip) hd.copy(tip).sub(W).normalize(); else if (!a.hand) hd.copy(fo); if (!T || T[3] < 0.5) { const m = fo.dot(hd); if (m < 0.2) hd.addScaledVector(fo, 0.35 - m).normalize(); } pn.addScaledVector(hd, -pn.dot(hd)); if (pn.length() < 0.1) pn.set(0, 0, 1).addScaledVector(hd, -hd.z); pn.normalize(); const x = V(0, 0, 0).crossVectors(hd, pn);
    h.g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, hd, pn)); h.g.scale.setScalar(0.90); h.g.position.copy(W).addScaledVector(fo, -0.004).addScaledVector(hd, 0.012);
    const cu = a.curl, sp = a.spread ?? 0.2; for (let f = 0; f < 5; f++) { const b = 1 + f * 3, k = cl(cu[f], 0, 1); if (!f) { h.bones[b].rotation.set(0.25 + k * 0.35, 0.35 * k, -0.18 * k + 0.25 * sp - 0.05); h.bones[b + 1].rotation.set(0.12 + k * 0.45, 0, -0.45 * k); h.bones[b + 2].rotation.set(0.10 + k * 0.7, 0, -0.35 * k); } else { h.bones[b].rotation.set(0.06 + k * 1.45, 0, [0, 0.13, 0.02, -0.08, -0.2][f] * (sp * 1.6 - 0.25) * (1 - k)); h.bones[b + 1].rotation.x = 0.10 + k * 1.65; h.bones[b + 2].rotation.x = 0.06 + k * 1.05; } }
  }
  const pocket = grid(THREE, 90, 60, knit, body), seams = [];
  function pocketAt(u, v, o) { const w = mix(0.62, 0.40, ss(0.30, 1, v)) , e = Math.min(u, 1 - u) * 2 * w * 0.17, g = Math.min(e, v * 0.15, (1 - v) * 0.15); return torsoAt((u - 0.5) * 2 * w * 1.0, -0.352 + 0.135 * v, o, 0.0042 * ss(0, 0.004, g) - 0.001 + 0.004 * Math.sin(Math.PI * v) * Math.sin(Math.PI * u) - 0.0016 * Math.exp(-(((g - 0.007) / 0.0011) ** 2))); }
  const cordM = new THREE.MeshPhysicalMaterial({ color: 0xf6efdf, roughness: 0.85, sheen: 0.6, sheenColor: new THREE.Color(0xffffff) }), cords = [1, -1].map((s) => ({ s, g: grid(THREE, 14, 60, cordM, body, { wrap: true }), tip: grid(THREE, 16, 12, new THREE.MeshPhysicalMaterial({ color: 0xc9a35a, metalness: 0.8, roughness: 0.3 }), body, { wrap: true }), sw: 0, sv: 0 }));
  const felt = (c) => M.knit(c, { sheenColor: new THREE.Color(0xffffff).multiplyScalar(0.12) }), badge = grid(THREE, 80, 16, felt(0xfff3cf), body, { wrap: true }), bits = [[-0.0105, 0.004, 0.0032, 0.0040, 0x2a1712, 1], [0.0105, 0.004, 0.0032, 0.0040, 0x2a1712, 1], [0, -0.0035, 0.0056, 0.0034, 0xf08a2c, 1.6], [-0.0175, -0.0055, 0.0042, 0.0030, 0xf5a59b, 0.4], [0.0175, -0.0055, 0.0042, 0.0030, 0xf5a59b, 0.4]].map((b) => ({ b, g: grid(THREE, 28, 6, felt(b[4]), body, { wrap: true }) }));
  const onChest = (x, y, off, o) => { const [rx] = prof(y); torsoAt(Math.asin(cl(x / rx, -1, 1) * 1) * 1.0, y, o, off); return o; };
  function trims() {
    pocket.shape(pocketAt); const cx = 0.072, cy = -0.105;
    badge.shape((u, v, o) => { const a = u * Math.PI * 2, r = v * 0.031 * (1 + 0.02 * Math.cos(a * 60) * v); onChest(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.94, 0.0010 + 0.0024 * Math.sqrt(Math.max(0, 1 - v ** 6)), o); });
    for (const { b, g } of bits) g.shape((u, v, o) => { const a = u * Math.PI * 2; onChest(cx + b[0] + Math.cos(a) * b[2] * v, cy + b[1] + Math.sin(a) * b[3] * v, 0.0034 + 0.0013 * b[5] * Math.sqrt(1 - v * v * 0.98), o); });
    for (const c of cords) { const P = [], a = [0, 0, 0]; for (let i = 0; i <= 6; i++) { const t = i / 6; onChest(c.s * (0.030 + 0.010 * t) + c.sw * t, 0.094 - 0.155 * t, 0.0065 + 0.010 * Math.sin(Math.PI * t) * 0.4, a); P.push(a.slice()); } const f = curve(P); const tube = (r) => (u, v, o) => { const p = f(v), th = u * Math.PI * 2, tw = 1 + 0.10 * Math.cos(th * 3 + v * 120); o[0] = p[0] + Math.cos(th) * r * tw; o[1] = p[1]; o[2] = p[2] + Math.sin(th) * r * tw; }; c.g.shape(tube(0.0029)); c.tip.shape((u, v, o) => { tube(0.0036)(u, 0.90 + 0.10 * v, o); }); } }
  const REST = { up: [0.30, -0.95, 0.06], fore: [0.10, -0.97, 0.22], palm: [-0.95, 0, -0.2], curl: [0.62, 0.40, 0.44, 0.48, 0.52], spread: 0.0 }, mir = (a) => ({ ...a, up: [-a.up[0], a.up[1], a.up[2]], fore: [-a.fore[0], a.fore[1], a.fore[2]], palm: [-a.palm[0], a.palm[1], a.palm[2]] });
  torso.shape((u, v, o) => torsoAt(u * Math.PI * 2, 0.122 - 0.535 * v, o)); trims();      // 몸통은 한 번만 빚고, 움직일 때는 소매와 손만 다시 놓는다
  function update(A) { arm('L', { armL: REST, ...A }); arm('R', { armR: mir(REST), ...A }); }
  return { neck, update };
}
