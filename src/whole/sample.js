/*
 * 예시 인물: 웹캠 대신, 컴퓨터가 만든 얼굴 사진 한 장을 영상처럼 흘려보낸다. 웹캠이 없어도 3D 인물이 어떻게 나오는지 볼 수 있다.
 * 사진은 google/gnm 저장소의 합성 예시 얼굴이다 (진짜 사람이 아니다, Apache-2.0).
 */
import face from './assets/sample-face.jpg'; import { frame } from './frame.js';

/** 웹캠 영상 자리에 꽂을 흐름. 영상이 멈춘 것으로 보이지 않게 조금씩 다시 그리고, 흐름이 꺼지면 그리기도 멈춘다 */
export async function sampleStream({ width = 640, height = 480, bytes = face } = {}) {
  const picture = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' })), canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const ink = canvas.getContext('2d'), stream = canvas.captureStream(15), [track] = stream.getVideoTracks(); frame(ink, picture, width, height);
  const timer = setInterval(() => { if (track.readyState === 'ended') { clearInterval(timer); return; } frame(ink, picture, width, height); }, 100);
  return stream;
}
