/* "3D 나로 바꾸기" 단추와 고르는 칸. 캐릭터 화면과 방 화면이 함께 쓴다. */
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
  for (const [id, key] of [['me_hair', 'hair'], ['me_fringe', 'fringe'], ['me_print', 'print'], ['me_outfit', 'outfit'], ['me_color', 'color']].filter(([id]) => $(id))) $(id).onchange = () => whole.change({ [key]: $(id).value });
  for (const [id, key] of [['me_height', 'height'], ['me_build', 'build'], ['me_shoulder', 'shoulder']]) $(id).onchange = () => whole.change({ [key]: Number($(id).value) });
  if ($('me_doll')) $('me_doll').oninput = () => whole.polish(Number($('me_doll').value) / 100);
  $('me_again').onclick = () => { if (!follow.on) $('cam').onclick(); whole.start(true).catch(fail); };
  // 캐릭터가 있을 때만 그 옷을 고를 수 있다
  const offer = () => { const o = $('me_lent'); if (o) o.hidden = o.disabled = !whole.lends; };
  // 좁은 화면(핸드폰)에서는 고르는 칸이 인물을 가리므로 접어 둔다. 단추로 펴고 접는다
  const fold = $('me_fold'), folded = (yes) => { $('mePanel').classList.toggle('folded', yes); fold.textContent = yes ? '3D 나 고르기' : '고르는 칸 접기'; fold.setAttribute('aria-expanded', String(!yes)); };
  if (fold) { fold.onclick = () => folded(!$('mePanel').classList.contains('folded')); if (globalThis.matchMedia?.('(max-width: 640px)').matches) folded(true); }
  // 내 몸 비율 재기: 다시 누르면 처음 비율로 되돌린다
  const body = $('me_body'), name = () => { if (body) body.textContent = whole.fitted ? '몸 비율 되돌리기' : '내 몸 비율 재기'; };
  if (body) body.onclick = async () => { if (whole.fitted) whole.unfit(); else { if (!follow.on) $('cam').onclick(); await whole.fitBody(); } name(); };
  // 예시를 끝내면 예시 얼굴을 잊고 만화 캐릭터로 돌아간다. 그래야 다음에 누를 때 내 얼굴을 새로 잰다
  return { show, endSample() { if (whole.on) whole.stop(); face.forget(); show(); } };
}
