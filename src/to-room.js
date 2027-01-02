/*
 * "방으로" 단추. 병아리 화면과 입체 화면은 3D 방의 "나" 서랍과 "실험실"에서 열리므로, 돌아가는 길을 화면에 둔다 (UI·UX 가이드 3단계).
 * 3D 방이 함께 있는 곳(내 컴퓨터에서 켠 서버, 비밀번호로 잠근 내 서버)에서만 보인다.
 * 파이썬 GNM 서버나 파일 하나를 더블클릭으로 연 곳에는 방이 없어서 숨긴 채로 둔다. 방이 있는지는 방 화면과 같은 방법(/live/status 의 where)으로 묻는다.
 */
/** link: 숨겨 둔 "방으로" 링크. ask: 서버에 묻는 방법. 방이 있으면 링크를 드러내고 true 를 준다 */
export function showRoomLink(link, ask = () => fetch('/live/status')) {
  if (!link) return Promise.resolve(false);
  return Promise.resolve().then(ask).then((r) => (r?.ok ? r.json() : null)).then((s) => { const there = !!s?.where; if (there) link.hidden = false; return there; }).catch(() => false);
}
