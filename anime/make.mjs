/*
 * 숫자로 캐릭터를 만들어 anime/model/person.vrm 에 둔다.
 *   node anime/make.mjs                              표준 체형
 *   node anime/make.mjs height_cm=165 iris_left_hue_deg=30 iris_right_hue_deg=30
 *   node anime/make.mjs --mine < 숫자.json           웹캠에서 잰 내 모습(src/anime/mine.js 의 recipe)으로 person.vrm 옆에 me.vrm 을 만든다. 화면이 대신 불러 준다
 *
 * 1) anime-body 의 모델 데이터(약 64MB)를 그 배포처에서 한 번만 받는다. 이용 조건 때문에 이 저장소에는 넣지 않는다.
 * 2) VRM 을 만들고, 샘플 옷과 블렌더로 빚은 머리카락을 뼈에 붙여 한 파일로 합친다.
 * 3) 옷에 가려진 피부는 빼고, 이미지를 절반 크기로 줄인다.
 */
import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import sharp from 'sharp';
import { open } from './vendor/library.js'; import { read, tie, fit, covered } from './vendor/clothes.js'; import { unpack } from './glb.mjs'; import { comb, surface } from './hair.mjs'; import { clean } from '../src/anime/mine.js';

const here = import.meta.dirname, FROM = 'https://github.com/aigamedev916/anime-body/releases/download/v0.2.0/';
const FILES = { 'body_gen.bin': '37bb37391e148ab017f975470292e0a0c51a1e7f63b87a53e385f65ddae62d18', 'body_convert.wasm': 'd214ec456efc2b676fc372288d84fcff0014d5bf45713641a6da0655596a5ebb', 'clothes.glb': 'd816170506b9bcb07a806165885532e53d0a258e8da878896f4f420e7ecfe63d' };
const MOST = 1024;      // 이미지 한 변의 끝
const BROWN = { root: [58, 34, 28], tip: [104, 62, 48], shine: [176, 122, 96] };      // 머리카락 색 (빨강, 초록, 파랑)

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
async function grow(vrm, hair, head, was, HAIR = BROWN, kind = 'bob') {
  const { json } = vrm, { place, normals, uv, triangles } = hair, count = place.length / 3, bone = json.skins[0].joints.findIndex((j) => json.nodes[j].name === 'head');
  for (let i = 0; i < place.length; i++) { const a = i % 3; place[i] = (place[i] - was.at[a]) * head.size[a] / was.size[a] + head.at[a]; }
  // VRM 재질(MToon)은 점에 칠한 색을 쓰지 않아서, 뿌리→끝 과 윤기를 작은 그림으로 옮긴다
  const N = 64, pixels = Buffer.alloc(N * N * 3), mix = (a, b, k) => a + (b - a) * k; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let k = 0; k < 3; k++) pixels[3 * (y * N + x) + k] = mix(mix(HAIR.root[k], HAIR.tip[k], x / (N - 1)), HAIR.shine[k], 0.75 * y / (N - 1));
  json.images.push({ name: 'hair', mimeType: 'image/png', bufferView: vrm.part(new Uint8Array(await sharp(pixels, { raw: { width: N, height: N, channels: 3 } }).png().toBuffer())) }); json.samplers.push({ wrapS: 33071, wrapT: 33071, magFilter: 9729, minFilter: 9987 }); json.textures.push({ source: json.images.length - 1, sampler: json.samplers.length - 1 }); const index = json.textures.length - 1;
  json.materials.push({ name: 'hair', doubleSided: true, pbrMetallicRoughness: { baseColorTexture: { index }, metallicFactor: 0, roughnessFactor: 1 }, extensions: MTOON([0.58, 0.50, 0.60], { shadeMultiplyTexture: { index } }) });
  const joints = new Uint8Array(4 * count), weights = new Float32Array(4 * count); for (let i = 0; i < count; i++) { joints[4 * i] = bone; weights[4 * i] = 1; }
  attach(vrm, 'hair', { POSITION: vrm.put(place, 'VEC3', { bounds: true }), NORMAL: vrm.put(normals, 'VEC3'), TEXCOORD_0: vrm.put(uv, 'VEC2'), JOINTS_0: vrm.put(joints, 'VEC4'), WEIGHTS_0: vrm.put(weights, 'VEC4') }, triangles); json.nodes.at(-1).extras = { hair: kind };
}
/** 블렌더로 빚어 둔 기본 단발 */
function bob() {
  const hair = unpack(new Uint8Array(fs.readFileSync(path.join(here, 'hair.glb')))), p = hair.json.meshes[0].primitives[0], place = hair.table(p.attributes.POSITION), count = place.length / 3, raw = hair.table(p.attributes.COLOR_0), n = raw.length / count, top = raw instanceof Float32Array ? 1 : raw instanceof Uint16Array ? 65535 : 255;
  return { place, normals: hair.table(p.attributes.NORMAL), uv: new Float32Array(2 * count).map((_, i) => raw[Math.floor(i / 2) * n + i % 2] / top), triangles: Uint32Array.from(hair.table(p.indices)) };
}
/** 무대 빛이 밝아서, 밝은 머리일수록 미리 눌러 둔다 */
const press = (c) => c.map((v) => v * (1 - 0.30 * Math.min(1, (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 170)));
/** 머리색 하나로 뿌리, 끝, 윤기의 색을 정한다 */
const shades = (raw) => { const c = press(raw), cap = (v) => Math.max(0, Math.min(255, Math.round(v))); return { root: c.map((v) => cap(v * 0.70 + 6)), tip: c.map((v) => cap(v * 1.18 + 16)), shine: c.map((v) => cap(v * 1.45 + 58)) }; };
/** 살색을 곱하고, 눈썹을 머리색에 맞춘다 */
async function colour(vrm, body, { skin, hair }) {
  const { json, parts } = vrm; for (const m of json.materials) if (/^skin_/.test(m.name)) { const f = m.pbrMetallicRoughness.baseColorFactor || [1, 1, 1, 1], toon = m.extensions.VRMC_materials_mtoon; m.pbrMetallicRoughness.baseColorFactor = [...skin.map((v, i) => v * f[i]), f[3]]; toon.shadeColorFactor = toon.shadeColorFactor.map((v, i) => v * skin[i]); toon.matcapFactor = [...skin]; }
  const image = json.images.find((i) => i.name === 'colour_features'), { data, info } = await sharp(parts[image.bufferView]).removeAlpha().raw().toBuffer({ resolveWithObject: true }), { width: W, height: H } = info, k = body.part_name.indexOf('brow'), mask = new Uint8Array(W * H);
  for (let t = body.part_start[k]; t < body.part_start[k + 1]; t++) {
    const [a, b, c] = [0, 1, 2].map((i) => { const v = body.triangles[3 * t + i]; return [body.uv[2 * v] * W, (1 - body.uv[2 * v + 1]) * H]; }), area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(area) < 1e-9) continue;
    const [x0, x1, y0, y1] = [Math.min(a[0], b[0], c[0]) - 2, Math.max(a[0], b[0], c[0]) + 2, Math.min(a[1], b[1], c[1]) - 2, Math.max(a[1], b[1], c[1]) + 2].map(Math.round), edge = 2 * Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - a[0], c[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1])) / Math.abs(area);
    for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) { const u = ((b[0] - x) * (c[1] - y) - (b[1] - y) * (c[0] - x)) / area, v = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) / area; if (Math.min(u, v, 1 - u - v) >= -edge) mask[y * W + x] = 1; }
  }
  const mean = [0, 0, 0]; let n = 0; mask.forEach((on, i) => { if (on) { n++; for (let a = 0; a < 3; a++) mean[a] += data[3 * i + a]; } }); const want = press(hair).map((v) => v * 0.80 + 26);
  mask.forEach((on, i) => { if (on) for (let a = 0; a < 3; a++) data[3 * i + a] = Math.max(0, Math.min(255, data[3 * i + a] * want[a] / Math.max(1, mean[a] / n))); });
  parts[image.bufferView] = new Uint8Array(await sharp(data, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer()); json.bufferViews[image.bufferView].byteLength = parts[image.bufferView].length;
}
/** 항목끼리 서로 좁히는 범위까지 지키도록 값을 다듬는다 */
function within(library, values) {
  const out = {}; for (const [name, v] of Object.entries(values)) { const item = library.items[name]; if (!item) continue; const { min, max } = library.ranges(out)[name], edge = /^iris/.test(name) ? 0 : 0.02 * (max - min); out[name] = Math.max(min + edge, Math.min(max - edge, v)); }
  const last = library.ranges(out); for (const name in out) out[name] = Math.max(last[name].min, Math.min(last[name].max, out[name])); return out;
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

/** mine: 내 모습 (mine.js 의 recipe). 없으면 표준 캐릭터다 */
export async function make(values = {}, say = console.log, mine = null) {
  const [data, wasm, worn] = [await get('body_gen.bin'), await get('body_convert.wasm'), await get('clothes.glb')], library = await open(wasm); library.load(data);
  for (const name in values) if (!library.items[name] || !Number.isFinite(values[name])) throw new Error(`모르는 항목이에요: ${name}. 쓸 수 있는 항목: ${Object.keys(library.items).join(', ')}`);
  if (mine) { mine = clean(mine); values = within(library, mine.values); }
  const TABLES = ['uv', 'points', 'normals', 'triangles', 'part_name', 'part_start', 'bone_index', 'bone_weight'], plain = library.build({}, 'light', TABLES), body = library.build(values, 'light', TABLES), clothes = tie(read(worn), plain);
  const vrm = unpack(library.save(values, 'light', { name: 'zegan-webcam', author: 'zegan-webcam' }, true));
  const hidden = undress(vrm, body, covered(clothes, plain)); const dressed = fit(clothes, body); wear(vrm, clothes, dressed);
  if (mine) { await colour(vrm, body, mine.color); await grow(vrm, comb(mine.hair, surface(plain.points, dressed.points)), skull(body), skull(plain), shades(mine.color.hair), mine.hair.kind); } else await grow(vrm, bob(), skull(body), skull(plain));
  const room = await shrink(vrm), file = vrm.pack(), triangles = vrm.json.meshes.flatMap((m) => m.primitives).reduce((n, p) => n + vrm.json.accessors[p.indices].count / 3, 0);
  say(`삼각형 ${triangles.toLocaleString()}개 (가려진 피부 ${hidden.toLocaleString()}개 뺌), 그림을 푸는 메모리 ${room.before.toFixed(0)}MB → ${room.after.toFixed(0)}MB, 파일 ${(file.length / 1e6).toFixed(1)}MB`);
  return file;
}
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const mine = process.argv.includes('--mine'), save = (name, file) => { fs.mkdirSync(path.join(here, 'model'), { recursive: true }); const to = path.join(here, 'model', name); fs.writeFileSync(to + '.new', file); fs.renameSync(to + '.new', to); };
  try {
    if (mine) { save('me.vrm', await make({}, console.log, JSON.parse(fs.readFileSync(0, 'utf8')))); console.log('anime/model/me.vrm 을 만들었어요.'); }
    else { save('person.vrm', await make(Object.fromEntries(process.argv.slice(2).map((w) => w.split('=')).map(([k, v]) => [k, Number(v)])))); console.log('anime/model/person.vrm 을 만들었어요. 출처 표기: 3D model: anime-body (Model Data Terms 1.1) https://github.com/aigamedev916/anime-body'); }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
