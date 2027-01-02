/** 카메라 상태마다 보여 줄 안내 */
export const HINTS = {
  asking: '브라우저가 카메라를 써도 되는지 물으면 "허용"을 눌러 주세요', loading: '얼굴 읽는 프로그램을 받는 중이에요. 처음에는 조금 걸려요', calibrating: '정면을 보고 1초만 가만히 있어 주세요',
  tracking: '웃고, 윙크하고, 손을 흔들어 보세요', lost: '얼굴이 안 보여요. 카메라 앞으로 와 주세요', denied: '카메라가 막혀 있어요. 주소창 왼쪽 아이콘을 눌러 카메라를 허용한 뒤 다시 눌러 주세요',
  nocamera: '카메라를 찾지 못했어요. 웹캠이 연결돼 있는지 봐 주세요', busy: '다른 프로그램이 카메라를 쓰고 있어요. 줌 같은 프로그램을 닫고 다시 눌러 주세요', offline: '얼굴 읽는 프로그램을 시작하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요', unsupported: '이 브라우저는 카메라를 쓸 수 없어요. 크롬이나 엣지로 열어 주세요',
};
/** 카메라를 못 켠 까닭(브라우저가 준 오류) → 위의 안내 이름 */
export const whyNot = (error) => ({ NotAllowedError: 'denied', SecurityError: 'denied', NotFoundError: 'nocamera', NotReadableError: 'busy' }[error?.name] || 'nocamera');
