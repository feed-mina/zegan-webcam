# zegan-webcam: 나를 따라 하는 찰흙 병아리

웹캠에 비친 고개, 표정, 팔을 코드로 빚은 노란 찰흙 병아리가 따라 해요. 내 얼굴을 한 번 알려 주면 알아보고 이름도 불러요.

## 바로 켜 보기

1. [clay-chick.html](clay-chick.html)을 내려받아 크롬이나 엣지로 열어요. 인터넷이 연결되어 있어야 해요.
2. **웹캠 켜기**를 누르고 카메라를 허용해요.
3. 1초쯤 정면을 본 뒤 고개를 갸웃하고 입을 벌려 보세요.

웹캠 영상은 컴퓨터 안에서만 처리하고 밖으로 보내지 않아요. 인터넷은 얼굴을 읽는 도구를 내려받을 때만 써요.

## 내 얼굴 알려 주기

1. 웹캠을 켠 뒤 **내 얼굴 알려 주기**를 누르고, 병아리가 부를 이름을 적어요.
2. 시작을 누르고 5초쯤 정면을 보면서 고개를 아주 조금씩 움직여요.
3. 다음부터는 앞에 앉으면 이름을 부르며 손을 흔들고, 모르는 얼굴이면 "누구세요?" 하고 갸웃해요.

사진은 남기지 않아요. 얼굴에서 계산한 숫자만 이 브라우저에 저장하고, 같은 창의 **등록 지우기**로 지울 수 있어요. 닮은 사람이나 사진에 속을 수 있어서 잠금장치로는 쓸 수 없어요.

## 움직이는 순서

```mermaid
flowchart LR
  A[웹캠] --> B[얼굴과 팔 읽기<br/>표정을 0~1 숫자로]
  B --> C[거울로 바꾸고<br/>떨림 줄이기]
  C --> D[찰흙 병아리<br/>1초에 12번 자세 바꾸기]
  B --> E[얼굴만 잘라<br/>숫자 128개로]
  E --> F{등록한 숫자와<br/>가까운가}
  F -->|가까움| G[이름 부르기]
  F -->|멂| H[누구세요?]
```

## GNM 버전

구글의 GNM으로 얼굴을 읽는 버전이에요. 파이썬 서버가 필요해요. 켜는 방법은 [gnm/README.md](gnm/README.md)에 있어요.

## 고치면서 보기

Node 22 이상이 있어야 해요.

```bash
npm install
npm run dev      # 크롬에서 http://localhost:5173 열기
npm run build    # clay-chick.html 다시 만들기
npm test         # 시험 34개 돌리기 (3분쯤)
```

| 파일 | 하는 일 |
| --- | --- |
| `src/tracker.js` | 웹캠을 켜고 얼굴과 팔을 읽어요 |
| `src/solve.js` | 읽은 숫자를 병아리 움직임으로 바꿔요 |
| `src/face-id.js` | 얼굴을 등록하고, 등록한 사람인지 비교해요 |
| `src/chick.js` | 찰흙 병아리를 빚어요 |
| `src/demo.js` | 웹캠이 꺼져 있을 때 혼자 움직이는 동작이에요 |
| `src/gnm.js`, `gnm/` | GNM 서버와 사진, 숫자를 주고받아요 |
| `src/app.js`, `src/index.html` | 화면과 버튼이에요 |

## 지금 상태

- 따라 하기: 노트북 웹캠으로 잘 움직이는 것을 확인했어요 (2026-12-29).
- 알아보기: 노트북 웹캠으로 잘 알아보는 것을 확인했어요 (2026-12-29). 한 번에 한 사람만 등록할 수 있어요.

## 쓴 도구

[claymation](https://github.com/fournarin/claymation), [three.js](https://github.com/mrdoob/three.js), [MediaPipe](https://github.com/google-ai-edge/mediapipe), [face-api](https://github.com/vladmandic/face-api) (MIT, 얼굴을 등록하거나 등록해 둔 때만 약 8MB를 받아요). 라이선스 글은 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)에 있어요.
