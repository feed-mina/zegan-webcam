/*
 * 내 3D 얼굴을 얹었을 때, 캐릭터의 몸, 옷, 머리카락도 얼굴과 같은 빛 계산으로 그려 그림체를 맞춘다. 머리카락에는 가닥 결을 넣는다.
 */
import * as THREE from 'three';
const lin = (v) => Math.max(0.002, (v / 255) ** 2.2);

/** 캐릭터의 만화 재질 하나를 얼굴과 같은 빛 계산을 쓰는 재질로 바꾼다. 원래 재질은 그대로 둔다 */
export function realMaterial(old, tone, glow) {
  const skin = /^skin/.test(old.name), hair = /^hair/.test(old.name), m = new THREE.MeshStandardMaterial({ name: old.name, side: old.side, metalness: 0, roughness: skin ? 0.62 : hair ? 0.42 : 0.92, normalMap: skin ? old.normalMap || null : null, map: skin || hair ? null : old.map || null });
  if (skin) m.color.setRGB(...tone.skin.map(lin)); if (hair) m.color.setRGB(...tone.hair.map((v) => lin(v * 1.15 + 6)));
  m.onBeforeCompile = (s) => {
    s.uniforms.glow = { value: skin ? glow : hair ? 0.25 : 0.18 };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float glow; varying vec3 vRest;\nfloat grain(float x) { float i = floor(x), f = fract(x); return mix(fract(sin(i * 91.7) * 4375.5), fract(sin((i + 1.0) * 91.7) * 4375.5), f * f * (3.0 - 2.0 * f)); }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * glow;');
    // 머리카락: 정수리에서 둘레로 퍼지는 가닥. 굵은 결과 가는 결을 겹친다
    if (hair) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat around = atan(vRest.x, vRest.z + 0.004) * 1.0; float strand = grain(around * 38.0) * 0.45 + grain(around * 120.0 + vRest.y * 3.0) * 0.35 + grain(around * 310.0) * 0.20; diffuseColor.rgb *= 0.45 + 1.15 * strand;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness + 0.25 * (1.0 - strand);');
  };
  m.customProgramCacheKey = () => 'real-' + (hair ? 'hair' : skin ? 'skin' : 'cloth'); return m;
}
