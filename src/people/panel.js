/* "두 사람 보기" 단추와, 웹캠 미리보기 위에 뜨는 번호표. 방 화면과 캐릭터 화면이 함께 쓴다. */
export const KEPT = 'zegan-two';      // 켜 두었는지를 이 브라우저에 남기는 이름
const FADE = 600;                     // 이어서 못 읽은 지 이만큼 지난 사람의 번호표는 감춘다 (번호는 1.5초까지 남아 있다)

/** 웹캠 그림의 자리(px) → 미리보기 상자 안의 자리(px). 미리보기는 거울이고, 상자를 꽉 채우느라 가장자리가 잘려 있다 */
export function onPreview({ x, y, size }, W, H, w, h) { const k = Math.max(w / W, h / H); return { x: w / 2 - (x - W / 2) * k, y: h / 2 + (y - H / 2) * k, size: size * k }; }

/** 미리보기 아래의 안내 한 줄. ids: 지금 보이는 번호들. gnm: GNM 으로 읽는 중인가 (아니면서 쉬고 있다면 방송 칸을 열어서 읽기를 일꾼에게 넘긴 것이다) */
export function noteFor(state, ids, gnm = true) {
  const SAY = { '준비 중': '옆 사람도 읽을 준비를 하는 중이에요', '못 켬': '두 사람 보기를 켜지 못했어요. 인터넷을 확인하고 단추를 껐다 켜 주세요', 쉼: gnm ? 'GNM으로 읽는 동안에는 한 사람만 봐요' : '방송 칸을 열었던 화면에서는 한 사람만 봐요. 방 화면을 새로 열면 다시 두 사람을 봐요' }; if (state !== '켜짐') return SAY[state] || '';
  if (ids.includes(1)) return ids.includes(2) ? '캐릭터는 1번을 따라 해요' : '옆 사람도 화면에 들어오면 2번이 붙어요';
  return ids.includes(2) ? '1번이 안 보여요. 맞바꾸면 2번을 따라 해요' : '보이는 사람에게 번호를 붙여요';
}

export function connectPair({ $, press, follow, video = $('webcam'), now = () => performance.now() }) {
  const { tracker } = follow, tags = $('tags'), card = $('pair'), marks = new Map(); let on = false;
  /** 번호표 하나: 얼굴 둘레의 테와 그 위의 글자 */
  const mark = (id) => { if (!marks.has(id)) { const el = document.createElement('span'); el.dataset.id = id; el.append(document.createElement('i'), Object.assign(document.createElement('b'), { textContent: `${id}번` })); tags.append(el); marks.set(id, el); } return marks.get(id); };
  /** 미리보기가 어디에 있든 그 위에 맞춘다 */
  function fit() {
    const r = video.getBoundingClientRect(), edge = video.clientLeft || 0, w = r.width - edge * 2, h = r.height - edge * 2;
    Object.assign(tags.style, { left: `${r.left + edge}px`, top: `${r.top + edge}px`, width: `${w}px`, height: `${h}px` }); Object.assign(card.style, { left: `${r.left}px`, top: `${r.bottom + 6}px`, width: `${r.width}px` }); return [w, h];
  }
  function show(people) {
    const state = tracker.info.people, [w, h] = state ? fit() : [0, 0], t = now(), ids = []; tags.hidden = state !== '켜짐'; card.hidden = !state;
    for (const [id, el] of marks) el.hidden = !people.some((p) => p.id === id);
    for (const p of people) {
      if (!p.id) continue; const seen = p.miss < 2 || t - p.at < FADE, el = mark(p.id), at = onPreview(p, video.videoWidth || 4, video.videoHeight || 3, w, h), r = Math.max(12, at.size * 0.72); if (seen) ids.push(p.id);
      el.style.opacity = seen ? 1 : 0; el.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`; el.style.setProperty('--r', `${r.toFixed(1)}px`);
      el.dataset.low = String(at.y - r * 1.25 < 22);      // 머리가 미리보기 맨 위에 닿으면 글자를 턱 아래에 둔다
    }
    const say = noteFor(state, ids, !!tracker.info.gnm); if ($('pair_note').textContent !== say) $('pair_note').textContent = say; $('pair_swap').hidden = state !== '켜짐' || !people.some((p) => p.id);
  }
  function set(yes) { on = yes; press('two', yes); tracker.setPeople(yes); }
  follow.onPeople(show); show([]); globalThis.addEventListener?.('resize', () => show(tracker.crowd?.people || []));      // 창 크기가 바뀌면 미리보기를 따라 옮긴다
  $('two').onclick = () => { set(!on); try { localStorage.setItem(KEPT, on ? '1' : ''); } catch { /* 기억하지 못해도 된다 */ } };
  $('pair_swap').onclick = () => tracker.swapPeople();
  let kept = ''; try { kept = localStorage.getItem(KEPT); } catch { /* 처음에는 꺼 둔다 */ } if (kept === '1') set(true);
  return { show, get on() { return on; } };
}
