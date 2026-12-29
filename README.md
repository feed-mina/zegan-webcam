# zegan-webcam: 나를 따라 하는 찰흙 병아리

웹캠에 비친 고개, 표정, 팔을 코드로 빚은 노란 찰흙 병아리가 따라 해요.

## 바로 켜 보기

1. [clay-chick.html](clay-chick.html)을 내려받아 크롬이나 엣지로 열어요. 인터넷이 연결되어 있어야 해요.
2. **웹캠 켜기**를 누르고 카메라를 허용해요.
3. 1초쯤 정면을 본 뒤 고개를 갸웃하고 입을 벌려 보세요.

웹캠 영상은 컴퓨터 안에서만 처리하고 밖으로 보내지 않아요. 인터넷은 얼굴을 읽는 도구를 내려받을 때만 써요.

## 움직이는 순서

```mermaid
flowchart LR
  A[웹캠] --> B[얼굴과 팔 읽기<br/>표정을 0~1 숫자로]
  B --> C[거울로 바꾸고<br/>떨림 줄이기]
  C --> D[찰흙 병아리<br/>1초에 12번 자세 바꾸기]
```

## 고치면서 보기

Node 22 이상이 있어야 해요.

```bash
npm install
npm run dev      # 크롬에서 http://localhost:5173 열기
npm run build    # clay-chick.html 다시 만들기
npm test         # 시험 16개 돌리기
```

| 파일 | 하는 일 |
| --- | --- |
| `src/tracker.js` | 웹캠을 켜고 얼굴과 팔을 읽어요 |
| `src/solve.js` | 읽은 숫자를 병아리 움직임으로 바꿔요 |
| `src/chick.js` | 찰흙 병아리를 빚어요 |
| `src/demo.js` | 웹캠이 꺼져 있을 때 혼자 움직이는 동작이에요 |
| `src/app.js`, `src/index.html` | 화면과 버튼이에요 |

## 지금 상태

- 노트북 웹캠으로 잘 움직이는 것을 확인했어요 (2026-12-29).
- 표정과 움직임만 읽어요. 누구인지는 구별하지 않아요.

## 쓴 도구

[claymation](https://github.com/fournarin/claymation), [three.js](https://github.com/mrdoob/three.js), [MediaPipe](https://github.com/google-ai-edge/mediapipe). 라이선스 글은 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)에 있어요.
