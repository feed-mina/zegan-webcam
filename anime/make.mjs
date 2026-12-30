/*
 * 숫자로 캐릭터를 만들어 anime/model/person.vrm 에 둔다.
 *   node anime/make.mjs                              표준 체형
 *   node anime/make.mjs height_cm=165 iris_left_hue_deg=30 iris_right_hue_deg=30
 *
 * 1) anime-body 의 모델 데이터(약 64MB)를 그 배포처에서 한 번만 받는다. 이용 조건 때문에 이 저장소에는 넣지 않는다.
 * 2) VRM 을 만들고, 샘플 옷과 블렌더로 빚은 머리카락을 뼈에 붙여 한 파일로 합친다.
 * 3) 옷에 가려진 피부는 빼고, 이미지를 절반 크기로 줄인다.
 */
import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import sharp from 'sharp';
import { open } from './vendor/library.js'; import { read, tie, fit, covered } from './vendor/clothes.js'; import { unpack } from './glb.mjs';

const here = import.meta.dirname, FROM = 'https://github.com/aigamedev916/anime-body/releases/download/v0.2.0/';
const FILES = { 'body_gen.bin': '37bb37391e148ab017f975470292e0a0c51a1e7f63b87a53e385f65ddae62d18', 'body_convert.wasm': 'd214ec456efc2b676fc372288d84fcff0014d5bf45713641a6da0655596a5ebb', 'clothes.glb': 'd816170506b9bcb07a806165885532e53d0a258e8da878896f4f420e7ecfe63d' };
const MOST = 1024;      // 이미지 한 변의 끝
const HAIR = { root: [58, 34, 28], tip: [104, 62, 48], shine: [176, 122, 96] };      // 머리카락 색 (빨강, 초록, 파랑)

async function get(name) {
  const file = path.join(here, 'cache', name), right = (b) => crypto.createHash('sha256').update(b).digest('hex') === FILES[name];
  if (fs.existsSync(file)) { const kept = fs.readFileSync(file); if (right(kept)) return new Uint8Array(kept); }
  console.log(`${name} 받는 중…`); const answer = await fetch(FROM + name); if (!answer.ok) throw new Error(`${name} 을 받지 못했어요 (${answer.status})`);
  const bytes = Buffer.from(await answer.arrayBuffer()); if (!right(bytes)) throw new Error(`${name} 이 배포처의 것과 달라요. 다시 해 주세요`);
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, bytes); return new Uint8Array(bytes);
}
const MTOON = (shade, extra = {}) => ({ VRMC_materials_mtoon: { specVersion: '1.0', shadeColorFactor: shade, shadingShiftFactor: -0.05, shadingToonyFactor: 0.85, giEqualizationFactor: 0.9, ...extra } });

/** 가려진 피부 삼각형을 뺀다. 몸 그물의 삼각형 순서가 만든 데이터와 같은지 자리로 확인한 뒤에만 한다 */
function undress(vrm, body, hidden) {
  const { json } = vrm, prim = json.meshes.find((m) => m.name === 'body').primitives[0], index = vrm.table(prim.indices), place = vrm.table(prim.attributes.POSITION), first = body.part_start[body.part_name.indexOf('body')];
  for (let i = 0; i < index.length; i += 997) for (let a = 0; a < 3; a++) if (Math.abs(place[3 * index[i] + a] - body.points[3 * body.triangles[3 * first + i] + a]) > 1e-4) throw new Error('몸 그물의 순서가 달라요. anime-body 판을 확인해 주세요');
  const left = index.filter((_, i) => !hidden[first + Math.floor(i / 3)]); prim.indices = vrm.put(left, 'SCALAR', { target: 34963 }); return (index.length - left.length) / 3;
}
function wear(vrm, clothes, fitted) {
  const { json } = vrm, uv = clothes.uv.map((v, i) => (i % 2 ? 1 - v : v));
  json.images.push({ name: 'clothes', mimeType: 'image/png', bufferView: vrm.part(clothes.picture) }); json.textures.push({ source: json.images.length - 1, sampler: 0 }); const index = json.textures.length - 1;
  json.materials.push({ name: 'clothes', doubleSided: true, pbrMetallicRoughness: { baseColorTexture: { index }, metallicFactor: 0, roughnessFactor: 1 }, extensions: MTOON([0.62, 0.60, 0.70], { shadeMultiplyTexture: { index } }) });
  attach(vrm, 'clothes', { POSITION: vrm.put(fitted.points, 'VEC3', { bounds: true }), NORMAL: vrm.put(fitted.normals, 'VEC3'), TEXCOORD_0: vrm.put(uv, 'VEC2'), JOINTS_0: vrm.put(clothes.bone_index, 'VEC4'), WEIGHTS_0: vrm.put(clothes.bone_weight, 'VEC4') }, clothes.triangles);
}
/** 머리카락은 구부러지지 않고 머리뼈만 따라간다. 머리 크기가 표준과 다르면 그만큼 늘이고 옮긴다 */
async function grow(vrm, hair, head, was) {
  const { json } = vrm, p = hair.json.meshes[0].primitives[0], place = hair.table(p.attributes.POSITION), count = place.length / 3, bone = json.skins[0].joints.findIndex((j) => json.nodes[j].name === 'head');
  for (let i = 0; i < place.length; i++) { const a = i % 3; place[i] = (place[i] - was.at[a]) * head.size[a] / was.size[a] + head.at[a]; }
  // VRM 재질(MToon)은 점에 칠한 색을 쓰지 않아서, 뿌리→끝 과 윤기를 작은 그림으로 옮긴다
  const N = 64, pixels = Buffer.alloc(N * N * 3), mix = (a, b, k) => a + (b - a) * k; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let k = 0; k < 3; k++) pixels[3 * (y * N + x) + k] = mix(mix(HAIR.root[k], HAIR.tip[k], x / (N - 1)), HAIR.shine[k], 0.75 * y / (N - 1));
  json.images.push({ name: 'hair', mimeType: 'image/png', bufferView: vrm.part(new Uint8Array(await sharp(pixels, { raw: { width: N, height: N, channels: 3 } }).png().toBuffer())) }); json.samplers.push({ wrapS: 33071, wrapT: 33071, magFilter: 9729, minFilter: 9987 }); json.textures.push({ source: json.images.length - 1, sampler: json.samplers.length - 1 }); const index = json.textures.length - 1;
  json.materials.push({ name: 'hair', doubleSided: true, pbrMetallicRoughness: { baseColorTexture: { index }, metallicFactor: 0, roughnessFactor: 1 }, extensions: MTOON([0.58, 0.50, 0.60], { shadeMultiplyTexture: { index } }) });
  const joints = new Uint8Array(4 * count), weights = new Float32Array(4 * count); for (let i = 0; i < count; i++) { joints[4 * i] = bone; weights[4 * i] = 1; }
  const raw = hair.table(p.attributes.COLOR_0), n = raw.length / count, top = raw instanceof Float32Array ? 1 : raw instanceof Uint16Array ? 65535 : 255, uv = new Float32Array(2 * count).map((_, i) => raw[Math.floor(i / 2) * n + i % 2] / top);
  attach(vrm, 'hair', { POSITION: vrm.put(place, 'VEC3', { bounds: true }), NORMAL: vrm.put(hair.table(p.attributes.NORMAL), 'VEC3'), TEXCOORD_0: vrm.put(uv, 'VEC2'), JOINTS_0: vrm.put(joints, 'VEC4'), WEIGHTS_0: vrm.put(weights, 'VEC4') }, Uint32Array.from(hair.table(p.indices)));
}
function attach({ json, put }, name, attributes, triangles) {
  const self = arguments[0]; json.meshes.push({ name, primitives: [{ attributes, indices: put.call(self, triangles, 'SCALAR', { target: 34963 }), material: json.materials.length - 1 }] });
  json.nodes.push({ name, mesh: json.meshes.length - 1, skin: 0 }); json.scenes[json.scene ?? 0].nodes.push(json.nodes.length - 1);
}
/** 머리의 가운데와 크기 */
function skull(body) {
  const k = body.part_name.indexOf('head'), low = [9, 9, 9], high = [-9, -9, -9]; let top = -9; const all = new Set(body.triangles.subarray(3 * body.part_start[k], 3 * body.part_start[k + 1]));
  for (const i of all) top = Math.max(top, body.points[3 * i + 1]);
  for (const i of all) if (body.points[3 * i + 1] > top - 0.10) for (let a = 0; a < 3; a++) { low[a] = Math.min(low[a], body.points[3 * i + a]); high[a] = Math.max(high[a], body.points[3 * i + a]); }
  return { at: low.map((v, a) => (v + high[a]) / 2), size: low.map((v, a) => high[a] - v) };
}
async function shrink({ json, parts }) {
  let before = 0, after = 0; const room = (w, h) => w * h * 4 * 4 / 3 / 1e6;
  for (const image of json.images) {
    const { width, height } = await sharp(parts[image.bufferView]).metadata(), k = Math.min(1, MOST / Math.max(width, height)), flat = /normal|matcap/.test(image.name); before += room(width, height); after += room(width * k, height * k);
    // 얼굴은 입술선이 흐려지지 않게 두 배까지 남긴다
    const keep = /head/.test(image.name) && !flat ? Math.min(1, k * 2) : k; after += room(width * keep, height * keep) - room(width * k, height * k);
    if (keep < 1) { const small = await sharp(parts[image.bufferView]).resize(Math.round(width * keep), Math.round(height * keep), { kernel: 'lanczos3' }).png({ compressionLevel: 9 }).toBuffer(); parts[image.bufferView] = new Uint8Array(small); json.bufferViews[image.bufferView].byteLength = small.length; }
  }
  return { before, after };
}

export async function make(values = {}, say = console.log) {
  const [data, wasm, worn] = [await get('body_gen.bin'), await get('body_convert.wasm'), await get('clothes.glb')], library = await open(wasm); library.load(data);
  for (const name in values) if (!library.items[name] || !Number.isFinite(values[name])) throw new Error(`모르는 항목이에요: ${name}. 쓸 수 있는 항목: ${Object.keys(library.items).join(', ')}`);
  const TABLES = ['points', 'normals', 'triangles', 'part_name', 'part_start', 'bone_index', 'bone_weight'], plain = library.build({}, 'light', TABLES), body = library.build(values, 'light', TABLES), clothes = tie(read(worn), plain);
  const vrm = unpack(library.save(values, 'light', { name: 'zegan-webcam', author: 'zegan-webcam' }, true));
  const hidden = undress(vrm, body, covered(clothes, plain)); wear(vrm, clothes, fit(clothes, body)); await grow(vrm, unpack(new Uint8Array(fs.readFileSync(path.join(here, 'hair.glb')))), skull(body), skull(plain));
  const room = await shrink(vrm), file = vrm.pack(), triangles = vrm.json.meshes.flatMap((m) => m.primitives).reduce((n, p) => n + vrm.json.accessors[p.indices].count / 3, 0);
  say(`삼각형 ${triangles.toLocaleString()}개 (가려진 피부 ${hidden.toLocaleString()}개 뺌), 그림을 푸는 메모리 ${room.before.toFixed(0)}MB → ${room.after.toFixed(0)}MB, 파일 ${(file.length / 1e6).toFixed(1)}MB`);
  return file;
}
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const values = Object.fromEntries(process.argv.slice(2).map((w) => w.split('=')).map(([k, v]) => [k, Number(v)]));
  try { const file = await make(values); fs.mkdirSync(path.join(here, 'model'), { recursive: true }); fs.writeFileSync(path.join(here, 'model/person.vrm'), file); console.log('anime/model/person.vrm 을 만들었어요. 출처 표기: 3D model: anime-body (Model Data Terms 1.1) https://github.com/aigamedev916/anime-body'); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
