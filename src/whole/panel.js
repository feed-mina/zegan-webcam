/* "3D 나로 바꾸기", "캐릭터에 내 얼굴 얹기" 단추와 고르는 칸. 캐릭터 화면과 방 화면이 함께 쓴다. */
import { COLOR_NAMES } from './clothes.js';
/** 고르는 칸과 3D 나의 바람(wish) 이름 */
export const CHOICES = { me_hair: 'hair', me_fringe: 'fringe', me_print: 'print', me_sleeve: 'sleeve', me_legs: 'legs', me_bottom: 'bottom', me_height: 'height', me_build: 'build', me_shoulder: 'shoulder' }, KEPT = 'zegan-me';
export function connectMe({ $, press, graft, whole, face, follow, fail, sample = null }) {
  let busy = false; const show = () => { press('body3d', whole.on); if ($('real')) press('real', graft.on); $('mePanel').hidden = !whole.on; };
  async function pick(one, other, id) {
    if (busy) return; if (one.on) { one.stop(); show(); return; } if (other.on) other.stop();
    busy = true; press(id, true); if (!follow.on && !face.fit) $('cam').onclick();
    try { await one.start(); } catch (error) { console.warn(error); fail(error); } busy = false; show();
  }
  // 예시 인물: 웹캠 대신 예시 얼굴을 읽혀서 3D 인물을 새로 만든다. 예시가 켜져 있을 때 다시 누르면 진짜 웹캠으로 바꿔 내 모습을 만든다
  if (sample && $('sample')) $('sample').onclick = async () => { if (busy) return; busy = true; try { if (graft.on) graft.stop(); if (sample.on) await sample.toMe(); else { await sample.start(); await whole.start(true); } } catch (error) { console.warn(error); fail(error); } busy = false; show(); };
  $('body3d').onclick = () => pick(whole, graft, 'body3d'); if ($('real')) $('real').onclick = () => pick(graft, whole, 'real');      // 얼굴만 얹는 단추는 캐릭터 화면에만 있다
  // 옷 색 이름을 채운다. 윗옷은 사진에서 잰 것 다음에, 아래옷은 짙은 남색을 처음 값으로 둔다
  for (const [id, skip] of [['me_print', 'dark'], ['me_bottom', '']]) { const s = $(id); if (!s) continue; for (const k of Object.keys(COLOR_NAMES)) if (k !== skip) { const o = document.createElement('option'); o.value = k; o.textContent = COLOR_NAMES[k]; s.append(o); } if (id === 'me_bottom') s.value = 'dark'; }
  // 고른 것은 이 브라우저에 남긴다. 다음에 열면 같은 머리, 옷, 체형으로 만든다. 없는 값이나 범위를 벗어난 값은 버린다
  const read = () => { try { const v = JSON.parse(localStorage.getItem(KEPT)); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }, keep = (id, value) => { try { localStorage.setItem(KEPT, JSON.stringify({ ...read(), [id]: value })); } catch {} }, kept = read(), first = {};
  for (const [id, key] of Object.entries(CHOICES)) {
    const e = $(id); if (!e) continue; const range = e.type === 'range', v = kept[id], fine = range ? typeof v === 'string' && v !== '' && Number(v) >= Number(e.min) && Number(v) <= Number(e.max) : [...e.options].some((o) => o.value === v);
    if (fine) { e.value = v; first[key] = range ? Number(v) : v; } e.onchange = () => { keep(id, String(e.value)); whole.change({ [key]: range ? Number(e.value) : e.value }); };
  }
  if (Object.keys(first).length) whole.change(first);
  // 느낌은 고른 대로 이 브라우저에 남긴다
  const look = $('me_look'); if (look) { try { const kept = localStorage.getItem('zegan-look'); if (kept === 'doll' || kept === 'photo') look.value = kept; } catch {} whole.look = look.value; look.onchange = () => { whole.look = look.value; try { localStorage.setItem('zegan-look', look.value); } catch {} }; }
  $('me_again').onclick = () => { if (!follow.on) $('cam').onclick(); whole.start(true).catch(fail); };
  // 좁은 화면(핸드폰)에서는 고르는 칸이 인물을 가리므로 접어 둔다. 단추로 펴고 접는다
  const fold = $('me_fold'), folded = (yes) => { $('mePanel').classList.toggle('folded', yes); fold.textContent = yes ? '3D 나 고르기' : '고르는 칸 접기'; fold.setAttribute('aria-expanded', String(!yes)); };
  if (fold) { fold.onclick = () => folded(!$('mePanel').classList.contains('folded')); if (globalThis.matchMedia?.('(max-width: 640px)').matches) folded(true); }
  // 내 몸 비율 재기: 다시 누르면 처음 비율로 되돌린다
  const body = $('me_body'), name = () => { if (body) body.textContent = whole.fitted ? '몸 비율 되돌리기' : '내 몸 비율 재기'; };
  if (body) body.onclick = async () => { if (whole.fitted) whole.unfit(); else { if (!follow.on) $('cam').onclick(); await whole.fitBody(); } name(); };
  // 예시를 끝내면 예시 얼굴을 잊고 만화 캐릭터로 돌아간다. 그래야 다음에 누를 때 내 얼굴을 새로 잰다
  return { show, endSample() { if (whole.on) whole.stop(); if (graft.on) graft.stop(); face.forget(); show(); } };
}
