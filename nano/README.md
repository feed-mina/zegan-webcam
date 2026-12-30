# 코드로 만드는 병아리 영상

![영상의 네 장면과, 블렌더에서 새로 그린 얼굴](../docs/nano.webp)

엔비디아 연구팀의 [nano-code2video](https://github.com/NVlabs/nanolize/tree/main/nano-code2video) 작성법을 따라, 이미 만들어 둔 병아리로 12초 영상을 만든 시험판이에요. 결과는 [docs/chick.mp4](../docs/chick.mp4)예요.

nano-code2video는 영상을 직접 그려 주는 AI가 아니에요. **코딩 AI가 짧은 코드로 장면을 짜게 하는 작성법(글)** 이에요. 그래서 병아리를 새로 그리지 않고, 저장소에 있는 파일을 그대로 불러왔어요.

| 파일 | 하는 일 |
| --- | --- |
| `film.js` | 장면 표. 한 줄이 한 장면이고 시간, 카메라, 연기, 자막이 들어 있어요 |
| `audio.py` | 장면에 맞춘 소리를 계산해요 |
| `capture.cjs` | 한 장씩 그려 영상으로 묶어요. nanolize의 파일을 조금 고쳤어요 |
| `render.sh` | 위 셋을 차례로 돌려요 |
| `from_blend.py` | 블렌더 원본(`blender/chick-face.blend`)을 불러와 새 표정으로 한 장 그려요 |

## 다시 만들기

Node.js, 크롬, ffmpeg, 파이썬(numpy)이 필요해요. 리눅스에서만 돌려 봤어요.

```bash
npm install
```

```bash
npm install -g playwright
```

```bash
CPU=1 bash nano/render.sh
```

`CPU=1`은 그래픽 카드 없이 그리라는 뜻이에요. 블렌더 그림은 `pip install bpy`(파이썬 3.13) 뒤에 만들어요.

```bash
python nano/from_blend.py
```

## 알아둘 것

- 미리 만드는 영상이에요. 웹캠을 실시간으로 따라 하는 화면과는 따로예요.
- 여러 AI가 함께 만드는 큰 도구(harness)는 쓰지 않았어요. 그 안내서의 예시는 CUDA 그래픽 카드 4장짜리 컴퓨터를 요구해요.
