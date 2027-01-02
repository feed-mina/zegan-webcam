/*
 * 방과 따로 도는 화면(병아리 둘, 입체 화면)에서 방으로 돌아가는 길.
 * 방 화면(/room)이 함께 있는 곳에서만 "방으로" 단추를 보여 준다: 비밀번호로 들어온 내 서버, 내 컴퓨터에서 켠 판, 집에서 켠 GNM 서버. 파일 하나를 내려받아 연 판에는 돌아갈 방이 없다.
 */
/** 방이 함께 있는지. 앞의 두 곳은 방송 프로그램이 /live/status 에 답하고, GNM 서버는 화면에 표시(data-gnm)를 달아 준다 */
export async function hasRoom({ gnm = document.documentElement?.dataset?.gnm, ask = () => fetch('/live/status') } = {}) {
  if (gnm) return true; try { const r = await ask(); return !!(r.ok && (await r.json())?.where); } catch { return false; }
}
/** link: "방으로" 단추. 방이 있으면 드러내고 then 을 부른다 */
export const wayBack = (link, then = () => {}, options = {}) => hasRoom(options).then((yes) => { if (yes) { link.hidden = false; then(); } return yes; });
