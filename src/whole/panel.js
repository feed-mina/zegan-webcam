/* "3D 나로 바꾸기" 단추와 고르는 칸. 캐릭터 화면과 방 화면이 함께 쓴다. */
import { COLOR_NAMES } from './clothes.js'; import { LOOKS } from './look.js';
/** 고르는 칸과 3D 나의 바람(wish) 이름. 고른 것은 KEPT 라는 이름으로 이 브라우저에 남긴다 */
export const CHOICES = { me_hair: 'hair', me_fringe: 'fringe', me_outfit: 'outfit', me_color: 'color', me_bottom: 'bottom', me_hat: 'hat', me_print: 'print', me_doll: 'doll', me_height: 'height', me_build: 'build', me_shoulder: 'shoulder' }, KEPT = 'zegan-me';
export function connectMe({ $, press, whole, face, follow, fail, sample = null }) {
  let busy = false; const show = () => { press('body3d', whole.on); $('mePanel').hidden = !whole.on; offer(); };
  async function pick() {
    if (busy) return; if (whole.on) { whole.stop(); show(); return; }
    busy = true; press('body3d', true); if (!follow.on && !face.fit) $('cam').onclick();
    try { await whole.start(); } catch (error) { console.warn(error); fail(error); } busy = false; show();
  }
  // 예시 인물: 웹캠 대신 예시 얼굴을 읽혀서 3D 인물을 새로 만든다. 예시가 켜져 있을 때 다시 누르면 진짜 웹캠으로 바꿔 내 모습을 만든다
  if (sample && $('sample')) $('sample').onclick = async () => { if (busy) return; busy = true; try { if (sample.on) await sample.toMe(); else { await sample.start(); await whole.start(true); } } catch (error) { console.warn(error); fail(error); } busy = false; show(); };
  $('body3d').onclick = pick;
  // 옷 색 이름을 채운다. 처음 값 "그대로"는 옷마다 정해 둔 색이다
  for (const id of ['me_color', 'me_bottom']) { const s = $(id); if (s) for (const k of Object.keys(COLOR_NAMES)) { const o = document.createElement('option'); o.value = k; o.textContent = COLOR_NAMES[k]; s.append(o); } }
  // 고른 것은 이 브라우저에 남긴다. 다음에 열면 같은 머리, 옷, 체형, 인형 느낌으로 만든다. 없는 값이나 범위를 벗어난 값은 버린다
  const read = () => { try { const v = JSON.parse(localStorage.getItem(KEPT)); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }, keep = (id, value) => { try { localStorage.setItem(KEPT, JSON.stringify({ ...read(), [id]: value })); } catch {} }, kept = read(), first = {};
  // 지금 옷에 듣지 않는 칸은 꺼 둔다: 캐릭터의 옷은 제 색 그대로이고, 사진의 무늬는 사진 속 옷을 제 색으로 입을 때만 쓴다.
  // 마법사 의상일 때만 모자와 목도리 칸이 보이고, 아래옷 색 칸은 안감과 목도리의 색을 고르는 칸이 된다
  const able = () => { const worn = $('me_outfit')?.value, color = $('me_color'), print = $('me_print'), extra = $('me_hatrow'), name = $('me_bottomname'); for (const id of ['me_color', 'me_bottom']) if ($(id)) $(id).disabled = worn === 'anime'; if (print && worn) print.disabled = worn !== 'photo' || (!!color && color.value !== 'auto'); if (extra) extra.hidden = worn !== 'wizard'; if (name) name.textContent = worn === 'wizard' ? '포인트 색' : '아래옷 색'; };
  for (const [id, key] of Object.entries(CHOICES)) {
    const e = $(id); if (!e) continue; const range = e.type === 'range', doll = id === 'me_doll', v = kept[id], fine = range ? typeof v === 'string' && v !== '' && Number(v) >= Number(e.min) && Number(v) <= Number(e.max) : [...e.options].some((o) => o.value === v);
    // 인형처럼 다듬는 세기는 막대를 끄는 동안에도 바로 보이게, 옷과 머리를 다시 만들지 않는 길로 보낸다
    const tell = () => { keep(id, String(e.value)); if (doll) whole.polish(Number(e.value) / 100); else whole.change({ [key]: range ? Number(e.value) : e.value }); able(); };
    if (fine) { e.value = v; if (doll) whole.polish(Number(v) / 100); else first[key] = range ? Number(v) : v; } if (doll) e.oninput = tell; else e.onchange = tell;
  }
  if (Object.keys(first).length) whole.change(first); able();
  // 내 모습 읽기: 나를 읽는 단추는 이것 하나다 (얼굴을 다시 재던 단추와 몸 비율을 재던 단추를 합쳤다). 얼굴형을 새로 재고, 몸도 따라 하는 중이면 이어서 몸 비율까지 잰다.
  // 3D 나를 쓰지 않던 중이면 3D 나로 바꾸면서 읽고, 예시 인물을 보던 중이면 진짜 웹캠으로 바꿔서 읽는다. 맞춘 몸 비율은 "몸 비율 되돌리기"로 처음 비율로 되돌린다
  const undo = $('me_unfit'), fitted = () => { if (undo) undo.hidden = !whole.fitted; }, mine = () => whole.read(!!follow.tracker?.info.arms, fitted);
  if ($('me_read')) $('me_read').onclick = async () => {
    if (busy) return; busy = true; press('body3d', true);
    try { if (sample?.on) await sample.toMe(mine); else { if (!follow.on) $('cam').onclick(); await mine(); } } catch (error) { console.warn(error); fail(error); }
    busy = false; show(); fitted();
  };
  if (undo) undo.onclick = () => { whole.unfit(); fitted(); };
  // 겉모습: 사진, 점토, 그물. 점토와 그물은 색을 걷어 내고 모양만 보여 준다 (옛 "내 3D 얼굴" 화면에서 왔다). 이 칸이 없는 화면에서는 건너뛴다
  for (const k of LOOKS) if ($('me_look_' + k)) $('me_look_' + k).onclick = () => { whole.look = k; for (const o of LOOKS) press('me_look_' + o, whole.look === o); };
  // 캐릭터가 있을 때만 그 옷을 고를 수 있다. 캐릭터가 없는 곳에서는 골라 둔 "캐릭터의 옷"을 사진 속 옷으로 보여 준다
  const offer = () => { const o = $('me_lent'), s = $('me_outfit'); if (o) o.hidden = o.disabled = !whole.lends; if (s && whole.wish) s.value = whole.wish.outfit === 'anime' && !whole.lends ? 'photo' : whole.wish.outfit; able(); };
  // 좁은 화면(핸드폰)에서는 고르는 칸이 인물을 가리므로 접어 둔다. 단추로 펴고 접는다
  const fold = $('me_fold'), folded = (yes) => { $('mePanel').classList.toggle('folded', yes); fold.textContent = yes ? '3D 나 고르기' : '고르는 칸 접기'; fold.setAttribute('aria-expanded', String(!yes)); };
  if (fold) { fold.onclick = () => folded(!$('mePanel').classList.contains('folded')); if (globalThis.matchMedia?.('(max-width: 640px)').matches) folded(true); }
  // 예시를 끝내면 예시 얼굴을 잊고 만화 캐릭터로 돌아간다. 그래야 다음에 누를 때 내 얼굴을 새로 잰다
  return { show, endSample() { if (whole.on) whole.stop(); face.forget(); show(); } };
}
