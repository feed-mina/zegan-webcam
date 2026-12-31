/* 예시 얼굴 사진을 웹캠 영상 크기의 그림판에 놓는다 */
/** 사진을 가로 4, 세로 3 그림판 가운데에 놓는다. 빈 옆자리는 같은 사진을 흐리게 늘여 채운다 */
export function frame(ink, picture, width, height) {
  const w = height * picture.width / picture.height; ink.filter = 'blur(18px)'; ink.drawImage(picture, 0, 0, width, height); ink.filter = 'none'; ink.drawImage(picture, (width - w) / 2, 0, w, height);
}
