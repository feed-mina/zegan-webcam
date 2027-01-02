/* 캐릭터 파일(VRM)을 읽는다. 방에 세우고 그리는 일은 방 화면(src/room)이 한다. */
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'; import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { addExtras } from './extra.js'; import { loosen } from './hair.js';

/** VRM 파일을 읽어 바로 그릴 수 있게 준비한다 */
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
