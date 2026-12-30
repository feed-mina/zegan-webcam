# 애니메이션 캐릭터 (시험판)

![웹캠 표정과 팔을 따라 하는 캐릭터: 웃음, 윙크, 손 흔들기, 만세, 손가락으로 가리키기](../docs/anime.webp)

[anime-body](https://github.com/aigamedev916/anime-body)로 만든 사람 캐릭터가 웹캠의 표정, 고개, 팔, 손가락을 따라 해요. 병아리와 따로 도는 화면이에요.

## 켜기

캐릭터 파일은 이용 조건 때문에 이 저장소에 없어요. 처음 한 번, 내 컴퓨터에서 만들어요. Node.js만 있으면 되고 블렌더나 Rust는 필요 없어요.

```bash
npm install
```

```bash
node anime/make.mjs
```

```bash
npm run dev
```

크롬에서 http://localhost:5173/anime 을 열고 **웹캠 켜기**를 눌러요. 이때 얼굴은 MediaPipe가 읽어요. GNM으로 읽으려면 [gnm/README.md](../gnm/README.md)대로 서버를 켜고 http://localhost:8000/anime 을 열어요.

체형도 숫자로 바꿀 수 있어요. 쓸 수 없는 이름이나 범위를 넣으면 알려 줘요.

```bash
node anime/make.mjs height_cm=165 iris_left_hue_deg=30 iris_right_hue_deg=30
```

## 고른 것과 까닭

| 점검 | 고른 것 | 까닭 |
| --- | --- | --- |
| 파일 형식 | VRM 1.0 | 뼈 이름, 표정, 시선이 표준 이름으로 들어 있어 웹캠 값을 바로 이을 수 있어요 |
| 모델 | 가벼운 쪽 (몸 8만 삼각형) | 옷 4.9만, 머리카락 1만을 더하고, 옷에 가려진 피부 2.4만을 빼서 모두 11.8만이에요 |
| 그림 메모리 | 약 275MB → 49MB | 그림을 1024(얼굴은 2048)로 줄였어요. 계산값이에요 |
| 옷과 머리카락 | 파일 하나로 합침 | 옷은 anime-body의 샘플 옷, 머리카락은 블렌더로 직접 빚은 것(`make_hair.py`)이에요 |

VRM 전용 정보가 지워지지 않게, 일반 압축 도구를 쓰지 않고 파일을 직접 풀고 묶어요(`glb.mjs`).

## 웹캠 값과 표정 잇기

| 내가 하는 것 | 캐릭터 표정 이름 |
| --- | --- |
| 입 벌리기 / 오므리기 | `aa` / `oh`, `ou` |
| 웃기 | `smile`, 웃으며 감은 눈은 `joyLeft`, `joyRight` |
| 눈 감기, 윙크 | `blinkLeft`, `blinkRight` |
| 눈 크게 뜨기, 찡그리기 | `wideLeft`·`wideRight`, `squintLeft`·`squintRight` |
| 눈썹 올리기, 내리기, 걱정 | `raise`, `frown`, `worry` |
| 눈동자 | MediaPipe로 읽을 때는 내 시선, GNM으로 읽을 때는 카메라를 봐요 |

## 아직 모르거나 안 되는 것

- 진짜 웹캠과 노트북에서의 속도는 아직 재지 못했어요. 화면의 **상태 복사**를 누르면 1초에 몇 번 그리는지 나와요.
- 사파리와 파이어폭스에서는 열어 보지 않았어요.
- 다리는 따라 하지 않아요. 머리카락은 흔들리지 않아요.
- 눈동자는 모델에 담긴 만큼(최대 3mm)만 움직여요.
- 팔꿈치와 어깨를 많이 굽히면 옷과 살이 조금 겹치거나 접힐 수 있어요.
- 손을 턱이나 볼에 딱 붙이는 동작은 병아리처럼 맞춰 주지 않아요.

## 이용 조건

모델 데이터는 작품과 앱에 무료로(돈을 버는 데에도) 쓸 수 있지만 **모델 파일만 따로 나누어 주면 안 돼요**. 누구나 내려받을 수 있는 곳에 두는 것도 안 돼요. 그래서 `anime/cache`와 `anime/model`은 깃에 올라가지 않게 막아 두었어요. 이 화면을 그대로 인터넷에 올리면 `/model/person.vrm`을 누구나 받을 수 있으니, 공개하려면 먼저 이 부분을 바꿔야 해요.

작품에는 아래 출처를 꼭 적어요. 화면 아래에도 나와요.

```
3D model: anime-body (Model Data Terms 1.1)
https://github.com/aigamedev916/anime-body
```

조건 전체: https://github.com/aigamedev916/anime-body/blob/v0.2.0/LICENSE-MODEL.md
