/* "3D 나" 카드와, 켰을 때 나오는 고르는 칸. 방 화면의 "나" 서랍이 쓴다. 얼굴 재기는 src/room/read.js 의 "내 모습 읽기"가 맡는다. */
import { COLOR_NAMES } from './clothes.js'; import { COATS } from './coat.js';
/** 고르는 칸과 3D 나의 바람(wish) 이름. 고른 것은 KEPT 라는 이름으로 이 브라우저에 남긴다 */
export const CHOICES = { me_hair: 'hair', me_fringe: 'fringe', me_outfit: 'outfit', me_color: 'color', me_bottom: 'bottom', me_hat: 'hat', me_print: 'print', me_doll: 'doll', me_height: 'height', me_build: 'build', me_shoulder: 'shoulder' }, KEPT = 'zegan-me';
/** 글을 파일로 내려받게 한다 */
const give = (name, text) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };

/** sample: 예시 인물 { start, stop, on }. onShow: 켜고 끌 때마다 부를 것. save(이름, 글): 파일로 내주는 길. saved(글): 저장한 뒤의 안내를 보낼 곳. 카드를 눌렀을 때 할 일은 read.js 가 정한다 */
export function connectMe({ $, press, whole, face, follow, fail, sample = null, onShow = () => {}, saved = () => {}, save = give }) {
  let busy = false, turn = 0; const show = () => { press('body3d', whole.on || busy); $('mePanel').hidden = !whole.on; if ($('me_save')) $('me_save').disabled = !face.fit; offer(); onShow(); };
  /** 3D 나를 켠다. 얼굴을 재어 둔 적이 있으면 그 얼굴로 만들고, 없으면 웹캠을 켜고 잰다. again: 켜져 있어도 얼굴을 새로 잰다. say: 재는 동안의 안내를 받을 곳. 모델을 받는 사이에 껐으면 오류도 알리지 않는다. then: 온몸이 나온 뒤에 부를 것 */
  async function open(again = false, say = undefined, then = undefined) {
    if (busy || (whole.on && !again)) return; const mine = ++turn; busy = true; show(); if (!follow.on && !face.taken) $('cam').onclick();
    try { await whole.start(again, say, then); } catch (error) { console.warn(error); if (mine === turn) fail(error); } if (mine === turn) { busy = false; show(); }
  }
  /** 3D 나를 끈다. 모델을 받는 중이어도 그만 기다린다 */
  function close() { turn++; busy = false; whole.stop(); show(); }
  // 예시 인물: 웹캠 대신 예시 얼굴을 읽혀서 3D 인물을 새로 만든다. 다시 누르면 예시를 끈다. 내 모습은 "내 모습 읽기"로 만든다
  if (sample && $('sample')) $('sample').onclick = async () => { if (sample.on) { sample.stop(); return; } if (busy) return; const mine = ++turn; busy = true; try { await sample.start(); await whole.start(true); } catch (error) { console.warn(error); if (mine === turn) fail(error); } if (mine === turn) { busy = false; show(); } };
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
  // 캐릭터가 있을 때만 그 옷을 고를 수 있다. 캐릭터가 없는 곳에서는 골라 둔 "캐릭터의 옷"을 사진 속 옷으로 보여 준다
  const offer = () => { const o = $('me_lent'), s = $('me_outfit'); if (o) o.hidden = o.disabled = !whole.lends; if (s && whole.wish) s.value = whole.wish.outfit === 'anime' && !whole.lends ? 'photo' : whole.wish.outfit; able(); };
  // 겉모습: 사진을 입힌 것, 점토 한 색, 그물(선으로 이은 점). 옷과 머리카락도 함께 바뀐다
  for (const k of COATS) if ($('coat_' + k)) $('coat_' + k).onclick = () => { whole.look = k; for (const o of COATS) press('coat_' + o, o === k); };
  // 3D 파일 저장: 지금 표정 그대로의 내 얼굴을 블렌더 같은 프로그램에서 여는 파일로 내려받는다
  if ($('me_save')) $('me_save').onclick = () => { if (!face.fit) return; save('my-face.obj', face.head.obj()); saved('my-face.obj 로 저장했어요. 블렌더 같은 3D 프로그램에서 열 수 있어요'); };
  // 내 몸 비율로: 켜면 몇 초 동안 몸 점을 모아 어깨, 팔, 다리 길이를 내 것에 맞추고, 끄면 처음 비율로 되돌린다. 재는 중에 다시 누르면 그만 잰다.
  // "내 모습 읽기"로 3D 나를 새로 만들면 몸도 따라 하는 중일 때 이어서 잰다 (read.js). 그때도 이 스위치가 함께 켜진다
  const body = $('me_body'), fitted = () => { press('me_body', !!(whole.fitted || whole.fitting)); onShow(); };
  async function measure(after = false) { const done = whole.fitBody(undefined, after); fitted(); await done; fitted(); }
  if (body) body.onclick = async () => { if (whole.fitted || whole.fitting) { whole.unfit(); fitted(); return; } if (!follow.on) $('cam').onclick(); await measure(); };
  return { show, open, close, measure, /** 모델을 받거나 만드는 중인지 */ get busy() { return busy; },
    /** 예시를 끝내면 예시 얼굴을 잊고 만화 캐릭터로 돌아간다. 그래야 다음에 누를 때 내 얼굴을 새로 잰다 */
    endSample() { close(); face.forget(); show(); } };
}
