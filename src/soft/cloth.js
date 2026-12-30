// 천, 살, 머리카락 재질과 격자. hero.js 와 hoodie.js 가 함께 쓴다
export const cl = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k;
const fr = (x) => x - Math.floor(x), h3 = (x, y, z) => fr(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453);
export function noise(x, y, z) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t) => t * t * (3 - 2 * t), a = f(x - X), b = f(y - Y), c = f(z - Z), L = (p, q, k) => p + (q - p) * k; const e = (i, j, k) => h3(X + i, Y + j, Z + k); return L(L(L(e(0, 0, 0), e(1, 0, 0), a), L(e(0, 1, 0), e(1, 1, 0), a), b), L(L(e(0, 0, 1), e(1, 0, 1), a), L(e(0, 1, 1), e(1, 1, 1), a), b), c) * 2 - 1; }
// 천의 접힘: 둥근 등과 좁은 골
export const fold = (t) => { const s = Math.sin(t); return 0.62 * s + 0.38 * (1 - 2 * Math.abs(Math.sin(t / 2 + 0.785)) ** 0.7); };
export const rnd = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

const GLSL = `
  float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
  float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
const BUMP = (h, amp) => `{ float h0=${h}; vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition); float hx=dFdx(h0)*${amp}, hy=dFdy(h0)*${amp}; vec3 r1=cross(dy,normal), r2=cross(normal,dx); float det=dot(dx,r1); normal=normalize(abs(det)*normal-sign(det)*(hx*r1+hy*r2)); }`;

export function materials(THREE) {
  const patch = (m, { height, amp, wrap, color = '', extra = '' }, key) => { m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aRest; varying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest=aRest;');
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;' + GLSL + extra);
    if (color) f = f.replace('#include <color_fragment>', '#include <color_fragment>\n' + color);
    if (height) f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + BUMP(height, amp));
    // 살결: 빛이 살 속으로 번져 그늘 가장자리가 붉다
    if (wrap) f = f.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', `{ vec3 W=vec3(${wrap}); float d0=dot(geometryNormal,directLight.direction); reflectedLight.directDiffuse += directLight.color*saturate((d0+W)/((1.+W)*(1.+W)))*BRDF_Lambert(material.diffuseColor); }`));
    if (key === 'skin') f = f.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n{ float lum=smoothstep(.05,.30,vColor.r); material.clearcoat*=lum; material.sheenColor*=lum; material.specularColor*=mix(.08,1.,lum); }');
    sh.fragmentShader = f; }; m.customProgramCacheKey = () => key; return m; };
  const P = (o) => new THREE.MeshPhysicalMaterial(o), C = (h) => new THREE.Color(h);
  return {
    skin: (amp = '0.00035') => patch(P({ color: 0xffffff, vertexColors: true, roughness: 0.52, clearcoat: 0.12, clearcoatRoughness: 0.42, sheen: 0.35, sheenRoughness: 0.5, sheenColor: C(0xffc4a8), envMapIntensity: 0.6 }), { height: 'vn(vRest*900.)*.5+vn(vRest*1900.)*.5', amp, wrap: '.42,.17,.10' }, 'skin'),
    // 기모 안감 후드티: 짜임과 보풀
    knit: (c, o = {}) => patch(P({ color: c, roughness: 0.93, sheen: 1, sheenRoughness: 0.42, sheenColor: C(0xffe6a0).multiplyScalar(0.55), envMapIntensity: 0.5, side: THREE.DoubleSide, ...o }), { height: 'vn(vRest*vec3(900.,420.,900.))*.6+vn(vRest*260.)*.7', amp: '0.0011', wrap: '.12,.10,.06', color: 'diffuseColor.rgb*=.93+.14*vn(vRest*330.);' }, 'knit' + (o.vertexColors ? 'v' : '')),
    hair: () => P({ color: 0xffffff, vertexColors: true, roughness: 0.42, sheen: 0.25, sheenRoughness: 0.3, sheenColor: C(0x7a452a), specularIntensity: 0.7, envMapIntensity: 0.45, side: THREE.DoubleSide }),
    eye: (cx, cy, R = 0.0071, big = false) => patch(P({ color: 0xffffff, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 0.8 }), { color: `
      { vec2 q=(vRest.xy-vec2(${cx.toFixed(5)},${cy.toFixed(5)})); float r=length(q)/${R.toFixed(5)}, a=atan(q.y,q.x); float st=vn(vec3(cos(a)*9.,sin(a)*9.,r*1.6))*.6+vn(vec3(cos(a)*26.,sin(a)*26.,r*3.))*.4;
        vec3 iris=mix(vec3(.030,.012,.007),vec3(.17,.070,.030),smoothstep(.25,.8,r)*(.45+.9*st)); iris*=.55+.75*smoothstep(.35,-.9,q.y/${R.toFixed(5)}); iris=mix(iris,vec3(.012,.007,.005),smoothstep(.80,1.0,r)); iris=mix(vec3(.004),iris,smoothstep(.38,.45,r));
        vec3 wh=mix(vec3(.70,.655,.64),vec3(.72,.55,.52),smoothstep(1.5,2.3,r)); ${big ? 'iris=mix(vec3(.022,.009,.006),vec3(.42,.17,.06),smoothstep(.42,.95,r)*(.45+.55*st)*(.35+.95*smoothstep(.45,-.85,q.y/' + R.toFixed(5) + '))); iris=mix(vec3(.006,.003,.003),iris,smoothstep(.44,.56,r)); iris=mix(iris,vec3(.020,.009,.006),smoothstep(.86,1.,r)); wh=mix(vec3(.86,.83,.82),vec3(.80,.66,.62),smoothstep(1.5,2.2,r));' : ''} diffuseColor.rgb=mix(iris,wh,smoothstep(.97,1.05,r)); ${big ? 'vec2 k=q/' + R.toFixed(5) + '; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),1.-smoothstep(.85,1.1,length((k-vec2(-.36,.38))/vec2(.31,.35)))); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.93,.86),.85*(1.-smoothstep(.8,1.1,length((k-vec2(.38,-.42))/.16))));' : ''} }` }, 'eye' + cx.toFixed(4) + big),
  };
}

export function grid(THREE, nu, nv, mat, parent, { wrap = false, color = false, shadow = true } = {}) {
  const n = (nu + 1) * (nv + 1), g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), rest = new Float32Array(n * 3), col = color ? new Float32Array(n * 3).fill(1) : null, ix = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j; ix.push(a, a + nv + 1, a + nv + 2, a, a + nv + 2, a + 1); }
  g.setIndex(ix); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aRest', new THREE.BufferAttribute(rest, 3)); if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; parent.add(m); let made = false;
  return { mesh: m, shape(fn, paint) {
    const o = [0, 0, 0], c = [1, 1, 1];
    for (let i = 0, k = 0; i <= nu; i++) for (let j = 0; j <= nv; j++, k += 3) { fn(i / nu, j / nv, o); pos[k] = o[0]; pos[k + 1] = o[1]; pos[k + 2] = o[2]; if (paint) { paint(i / nu, j / nv, o, c); col[k] = c[0]; col[k + 1] = c[1]; col[k + 2] = c[2]; } }
    if (!made) { rest.set(pos); made = true; }
    g.attributes.position.needsUpdate = true; if (paint) g.attributes.color.needsUpdate = true; g.computeVertexNormals();
    if (wrap) { const q = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j, b = nu * (nv + 1) + j, x = q.getX(a) + q.getX(b), y = q.getY(a) + q.getY(b), z = q.getZ(a) + q.getZ(b), l = Math.hypot(x, y, z) || 1; q.setXYZ(a, x / l, y / l, z / l); q.setXYZ(b, x / l, y / l, z / l); } }
  } };
}

// 머리카락, 눈썹, 속눈썹: 가는 가닥 묶음. 가닥마다 [점들, 굵기, 색, 묶음 바깥 방향]
export function strands(THREE, count, seg, mat, parent, { shadow = true } = {}) {
  const S = 2, n = count * (seg + 1) * S, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), ix = [];
  for (let c = 0; c < count; c++) for (let j = 0; j < seg; j++) { const a0 = c * (seg + 1) * S + j * S; ix.push(a0, a0 + 1, a0 + 3, a0, a0 + 3, a0 + 2); }
  g.setIndex(ix); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; parent.add(m);
  const T = [0, 0, 0], X = [0, 0, 0], Y = [0, 0, 0];
  return { mesh: m, put(c, at, width, rgb, out, soft = 0.6) {      // at(j) → [x,y,z]
    let k = c * (seg + 1) * S * 3, pr = null, pts = []; for (let j = 0; j <= seg; j++) pts.push(at(j / seg));
    for (let j = 0; j <= seg; j++) { const a = pts[Math.max(0, j - 1)], b = pts[Math.min(seg, j + 1)], p = pts[j]; let l = 0; for (let i = 0; i < 3; i++) { T[i] = b[i] - a[i]; l += T[i] * T[i]; } l = Math.sqrt(l) || 1; for (let i = 0; i < 3; i++) T[i] /= l;
      const o = out; X[0] = T[1] * o[2] - T[2] * o[1]; X[1] = T[2] * o[0] - T[0] * o[2]; X[2] = T[0] * o[1] - T[1] * o[0]; l = Math.hypot(...X) || 1; X[0] /= l; X[1] /= l; X[2] /= l; Y[0] = X[1] * T[2] - X[2] * T[1]; Y[1] = X[2] * T[0] - X[0] * T[2]; Y[2] = X[0] * T[1] - X[1] * T[0];
      const w = width(j / seg); for (let s = 0; s < S; s++, k += 3) { const e = s ? 1 : -1; for (let i = 0; i < 3; i++) { pos[k + i] = p[i] + X[i] * e * w; nor[k + i] = X[i] * e * (1 - soft) + Y[i] * soft; col[k + i] = rgb[i]; } } } },
  done() { g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.color.needsUpdate = true; } };
}
export const curve = (P) => (t) => { const n = P.length - 1, x = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(x), f = x - i, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)], o = [0, 0, 0]; for (let k = 0; k < 3; k++) o[k] = 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f); return o; };
