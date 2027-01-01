/*
 * 찍은 영상을 내 Cloudinary 에 올릴 수 있게 서명한다. 비밀 열쇠(API secret)는 서버 밖으로 나가지 않고, 영상은 핸드폰에서 Cloudinary 로 바로 간다.
 * 설정은 Cloudinary 화면에 나오는 한 줄 그대로다: CLOUDINARY_URL=cloudinary://<API key>:<API secret>@<cloud name>
 * 서명 방법: https://cloudinary.com/documentation/authentication_signatures
 */
import { createHash } from 'node:crypto';
export function readCloud(text) { const m = /^cloudinary:\/\/([^:@/\s]+):([^:@/\s]+)@([\w-]+)\/?(?:\?.*)?$/.exec((text || '').trim()); return m ? { key: m[1], secret: m[2], cloud: m[3] } : null; }
/** 보낼 값들을 이름 순서로 이어 붙이고 비밀 열쇠를 더해 만든 서명 */
export const sign = (o, secret) => createHash('sha256').update(Object.keys(o).sort().map((k) => `${k}=${o[k]}`).join('&') + secret).digest('hex');

/** 파일 하나를 올릴 주소와 값. 주소를 안다고 아무나 볼 수 없게 authenticated 로 올리고, 화질은 건드리지 않는다 */
export function permit(account, { place, when, name, time = Date.now() }) {
  const video = /^video-\d{1,2}$/.test(name); if (!/^\d{8}-\d{6}$/.test(when) || !(video || /^(frames|depth-\d{1,2})$/.test(name))) return null;
  const fields = { asset_folder: `zegan/${place.name}/${when}`, overwrite: 'false', public_id: `zegan/${place.id}/${when}/${name}${video ? '' : name === 'frames' ? '.json.gz' : '.bin.gz'}`, timestamp: String(Math.floor(time / 1000)), type: 'authenticated' };
  return { url: `https://api.cloudinary.com/v1_1/${account.cloud}/${video ? 'video' : 'raw'}/upload`, fields: { ...fields, api_key: account.key, signature: sign(fields, account.secret) } };
}
/** 열쇠가 맞는지 물어본다. 맞으면 빈 글, 아니면 까닭 */
export async function check({ key, secret, cloud }, get = fetch) {
  try { const r = await get(`https://api.cloudinary.com/v1_1/${cloud}/ping`, { headers: { Authorization: 'Basic ' + Buffer.from(`${key}:${secret}`).toString('base64') }, signal: AbortSignal.timeout(15000) }); return r.ok ? '' : r.status === 401 ? 'API key 나 API secret 이 달라요' : r.status === 404 ? 'cloud name 이 달라요' : `답이 이상해요 (${r.status})`; } catch (e) { return '연결하지 못했어요: ' + e.message; }
}
