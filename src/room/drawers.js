/*
 * 눌렀을 때만 나오는 서랍: 메뉴, 나, 방, 설정. 한 번에 하나만 열린다.
 * 여는 단추는 둘 중 하나다. 늘 보이는 단추는 doors 에 { 단추: 서랍 } 으로 적고, 서랍 안에서 다른 서랍을 여는 단추는 data-open="서랍" 을 단다.
 * onChange(서랍 이름): 열리거나 닫힐 때(닫히면 ''). onEscape(): 열린 서랍이 없는데 Esc 를 눌렀을 때.
 */
export function createDrawers({ $, doors, page = document, onChange = () => {}, onEscape = () => {} }) {
  let now = '', from = null;      // 열린 서랍의 이름과, 닫을 때 돌아갈 단추
  function show(id, by = null) {
    if (now === id) return; if (now) $(now).hidden = true; now = id;
    for (const door in doors) $(door).setAttribute('aria-expanded', String(doors[door] === id));
    if (id) { from ||= by; const box = $(id); box.hidden = false; box.scrollTop = 0; box.focus({ preventScroll: true }); } else { const back = from; from = null; back?.focus({ preventScroll: true }); }
    onChange(id);
  }
  const close = () => show('');
  for (const door in doors) $(door).onclick = () => { if (now === doors[door]) return close(); from = $(door); show(doors[door]); };
  for (const b of page.querySelectorAll('[data-open]')) b.onclick = () => show(b.dataset.open);
  for (const b of page.querySelectorAll('.shut')) b.onclick = close;
  page.addEventListener('keydown', (e) => { if (e.key !== 'Escape' || e.defaultPrevented) return; if (now) close(); else onEscape(); });
  return { get now() { return now; }, show, close };
}
