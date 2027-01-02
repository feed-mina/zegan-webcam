/* "두 사람 보기" 단추와, 웹캠 미리보기 위에 뜨는 번호표. 방 화면과 캐릭터 화면이 함께 쓴다. */
export const KEPT = 'zegan-two';      // 켜 두었는지를 이 브라우저에 남기는 이름
export const TOGETHER = '1번과 2번이 함께 나왔어요';
const FADE = 600;                     // 이어서 못 읽은 지 이만큼 지난 사람의 번호표는 감춘다 (번호는 1.5초까지 남아 있다)

/** 웹캠 그림의 자리(px) → 미리보기 상자 안의 자리(px). 미리보기는 거울이고, 상자를 꽉 채우느라 가장자리가 잘려 있다 */
export function onPreview({ x, y, size }, W, H, w, h) { const k = Math.max(w / W, h / H); return { x: w / 2 - (x - W / 2) * k, y: h / 2 + (y - H / 2) * k, size: size * k }; }

/** 미리보기 아래의 안내 한 줄. ids: 지금 보이는 번호들, friend: 2번의 캐릭터가 '옴', '오는 중', 없는 화면이면 '' */
export function noteFor(state, ids, friend = '') {
  const SAY = { 기다림: '옆 사람이 오면 1번, 2번으로 나눠 봐요', '준비 중': '옆 사람이 보여요. 함께 읽을 준비를 하고 있어요', '못 켬': '두 사람 보기를 켜지 못했어요. 인터넷을 확인하고 단추를 껐다 켜 주세요', 쉼: 'GNM으로 읽는 동안에는 한 사람만 봐요' }; if (state !== '켜짐') return SAY[state] || '';
  if (ids.includes(1)) return !ids.includes(2) ? SAY.기다림 : friend === '옴' ? TOGETHER : friend ? '2번의 캐릭터를 부르고 있어요' : '캐릭터는 1번을 따라 해요';
  return !ids.includes(2) ? '보이는 사람에게 번호를 붙여요' : friend ? '1번이 안 보여요' : '1번이 안 보여요. 맞바꾸면 2번을 따라 해요';
}

/** usual: 한 번도 고른 적이 없을 때 켜 둘지. friend(): noteFor 의 것 */
export function connectPair({ $, press, follow, video = $('webcam'), now = () => performance.now(), later = (f, ms) => setTimeout(f, ms), usual = false, friend = () => '' }) {
  const { tracker } = follow, tags = $('tags'), card = $('pair'), marks = new Map(), TELL = 6000; let on = false, told = -1;
  /** 번호표 하나: 얼굴 둘레의 테와 그 위의 글자 */
  const mark = (id) => { if (!marks.has(id)) { const el = document.createElement('span'); el.dataset.id = id; el.append(document.createElement('i'), Object.assign(document.createElement('b'), { textContent: `${id}번` })); tags.append(el); marks.set(id, el); } return marks.get(id); };
  /** 미리보기가 어디에 있든 그 위에 맞춘다. 방송 칸 안에서는 그 칸이 기준이다 */
  function fit() {
    const r = video.getBoundingClientRect(), from = tags.offsetParent?.getBoundingClientRect() || { left: 0, top: 0 }, edge = video.clientLeft || 0, w = r.width - edge * 2, h = r.height - edge * 2;
    Object.assign(tags.style, { left: `${r.left + edge - from.left}px`, top: `${r.top + edge - from.top}px`, width: `${w}px`, height: `${h}px` }); Object.assign(card.style, { left: `${r.left}px`, top: `${r.bottom + 6}px`, width: `${r.width}px` }); return [w, h];
  }
  function show(people) {
    const state = tracker.info.people, t = now(), ids = [], two = people.some((p) => p.id === 2);
    // 혼자일 때는 아무것도 띄우지 않는다. 단추를 막 눌렀을 때만 무슨 뜻인지 잠깐 알려 준다
    const quiet = (state === '기다림' || state === '켜짐') && !two; tags.hidden = state !== '켜짐' || quiet; card.hidden = !state || (quiet && t > told); const [w, h] = state ? fit() : [0, 0];
    for (const [id, el] of marks) el.hidden = !people.some((p) => p.id === id);
    for (const p of people) {
      if (!p.id) continue; const seen = p.miss < 2 || t - p.at < FADE, el = mark(p.id), at = onPreview(p, video.videoWidth || 4, video.videoHeight || 3, w, h), r = Math.max(12, at.size * 0.72); if (seen) ids.push(p.id);
      el.style.opacity = seen ? 1 : 0; el.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`; el.style.setProperty('--r', `${r.toFixed(1)}px`);
      el.dataset.low = String(at.y - r * 1.25 < 22);      // 머리가 미리보기 맨 위에 닿으면 글자를 턱 아래에 둔다
    }
    const say = noteFor(state, ids, friend()); if ($('pair_note').textContent !== say) $('pair_note').textContent = say; $('pair_swap').hidden = state !== '켜짐' || !two;
  }
  const again = () => show(tracker.crowd?.people || []);
  function set(yes) { on = yes; press('two', yes); tracker.setPeople(yes); }
  follow.onPeople(show); show([]); globalThis.addEventListener?.('resize', again);      // 창 크기가 바뀌면 미리보기를 따라 옮긴다
  $('two').onclick = () => { told = on ? -1 : now() + TELL; set(!on); again(); if (on) later(again, TELL + 50); try { localStorage.setItem(KEPT, on ? '1' : ''); } catch { /* 기억하지 못해도 된다 */ } };
  $('pair_swap').onclick = () => tracker.swapPeople();
  let kept = null; try { kept = localStorage.getItem(KEPT); } catch { /* 기억이 없으면 처음 값으로 */ } if (kept === null ? usual : kept === '1') set(true);
  return { show, /** 미리보기가 옮겨 갔을 때(방송 칸을 열고 닫을 때) 바로 따라 옮긴다 */ again, get on() { return on; } };
}
