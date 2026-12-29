# GNM 버전

구글의 얼굴 도구 [GNM](https://github.com/google/gnm)이 고개와 표정을 읽고, 찰흙 병아리가 따라 해요. 이름 부르기와 팔 따라 하기는 원래 도구가 그대로 맡아요.

> **아직 확인하지 못한 것:** 만든 쪽 컴퓨터에서는 GNM 모델 파일을 받을 수 없어서, 진짜 모델로는 한 번도 못 돌려 봤어요. 모델 자리에 다른 얼굴 도구를 끼워 나머지를 확인했어요. 그래서 3번 확인하기를 꼭 먼저 해 주세요.

## 켜기 (윈도우의 Git Bash 또는 PowerShell)

```bash
# 1. 이 버전 받기
git clone -b feat/gnm https://github.com/feed-mina/zegan-webcam.git zegan-gnm
cd zegan-gnm

# 2. 필요한 것 설치 (처음 한 번, 빈자리 5GB쯤 필요)
py -3.12 -m venv .venv
.venv/Scripts/python -m pip install -r gnm/requirements.txt

# 3. 웹캠 없이 방향과 속도 확인하기 (처음에는 모델을 받아요)
.venv/Scripts/python gnm/server.py --check

# 4. 켜기. 그다음 크롬에서 http://localhost:8000 열기
.venv/Scripts/python gnm/server.py
```

`py -3.12` 가 없다고 나오면 `winget install Python.Python.3.12` 로 먼저 설치해요. Python 3.13도 돼요. 끌 때는 `Ctrl+C`를 눌러요.

## 두 가지 모드

| | 가벼운 모드 (기본) | 정밀 모드 (`--precise`) |
| --- | --- | --- |
| 읽는 방법 | 얼굴 점 729개를 찍고, GNM 머리 모양에 맞춰 고개와 표정을 계산해요 | 얼굴을 통째로 3D로 읽고, 68가지 표정 이름으로 바꿔요 |
| 받는 모델 | 약 33MB | 약 1.9GB 더 |
| 속도 | 실시간을 노렸어요 | 그래픽 카드가 없으면 뚝뚝 끊길 수 있어요. `--gpu` 를 함께 붙여 볼 수 있어요 |

화면 아래 **GNM으로 읽기** 단추를 끄면 원래 방법으로 바뀌어서, 둘을 바로 견줘 볼 수 있어요. 서버가 꺼지면 저절로 원래 방법으로 이어 가요.

## 처음 받은 코드와 다르게 한 것

| 처음 코드 | 지금 | 까닭 |
| --- | --- | --- |
| `from gnm.shape import gnm_specs` | `from gnm import gnm_specs` | 그 자리에 없어서 켜지자마자 멈춰요 |
| `gmr_model.predict_from_image(...)` | `gmr_model.predict_from_rois([사진], [자리])` | 정밀 모델에는 그 기능이 없어요 |
| 목 각도(`rotations[0, 0]`)만 그대로 사용 | 목과 머리를 합치고 위아래 기준을 바꿈 | GNM은 정면 얼굴을 180도 뒤집힌 각도로 알려 줘서, 그대로 쓰면 병아리가 거꾸로 서요 |
| 점들이 퍼진 정도로 입 벌림 계산 | 같은 방향으로 놓은 기본 얼굴과 견줌 | 고개만 숙여도 입이 벌어진 것으로 보여요 |
| `pip install ... uvicorn` | `websockets` 추가, `numpy<2.6` 고정 | 없으면 실시간 통로가 안 열리고, 새 numpy에서는 텐서플로가 안 켜져요 |
| 파이썬이 웹캠을 켜고 보조 일꾼이 새 사진만 남김 | 브라우저가 웹캠을 켜고, 답이 온 뒤에만 다음 사진을 보냄 | 밀린 사진이 아예 생기지 않고, 이름 부르기와 웹캠을 함께 쓸 수 있어요 |
| 터미널 두 개 | 하나 | 파이썬 서버가 화면도 함께 보여 줘요 |

사진은 이 컴퓨터 안에서만 오가고 저장하지 않아요. 다른 웹사이트는 이 서버에 붙을 수 없게 막았어요.

## 파일

- `server.py`: 화면을 보여 주고 사진을 받아 답해요
- `engine.py`: GNM 모델을 불러오고, 얼굴이 있는지 가리고, `--check` 를 해요
- `face_math.py`: GNM 값을 병아리가 아는 값으로 바꿔요
- `test_gnm.py`: 모델 없이 도는 시험. `cd gnm` 한 뒤 `python -m unittest` 로 돌려요
