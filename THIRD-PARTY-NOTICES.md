# 함께 들어 있는 오픈소스

`clay-chick.html` 안에는 아래 두 도구가 함께 들어 있어요.

## claymation 1.6.0 (https://github.com/fournarin/claymation)

```
MIT License

Copyright (c) 2026 Narinthon Yangngam

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## three.js 0.162.0 (https://github.com/mrdoob/three.js)

```
The MIT License

Copyright © 2010-2024 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

```

## GNM 예시 얼굴 (https://github.com/google/gnm)

`src/whole/assets/sample-face.jpg`는 GNM 저장소의 합성 예시 얼굴 한 장(`gnm/prediction/fitter/sample_data/same_person_images/set_02/image_01.jpg`, Copyright Google LLC, Apache License 2.0)을 그대로 옮긴 것이에요. 진짜 사람이 아니에요. 방 화면(`/room`)의 예시 인물 보기에 쓰여요.

`docs/look-alike.webp` 그림의 얼굴과 `tests/faces.json`의 숫자는 GNM 저장소에 든 합성 예시 얼굴(Copyright Google LLC, Apache License 2.0)을 줄이고 숫자로 바꾼 것이에요. `clay-chick.html` 안에는 들어 있지 않아요. 라이선스 글: https://www.apache.org/licenses/LICENSE-2.0

## GNM 얼굴 틀과 맞추는 계산 (https://github.com/google/gnm, https://github.com/google/xrblocks)

`soft-chick.html`과 `src/soft/gnm/`에 들어 있어요. Copyright Google LLC, Apache License 2.0.

- `FaceFit.js`, `FaceCorrespondence.js`: google/xrblocks 의 `samples/avatar_lab/gnm` 파일 그대로예요. 원래 계산은 https://github.com/edualvarado/gnm-webcam-puppet (Apache-2.0)에서 왔어요.
- `model-lite.js`: google/xrblocks 의 `assets-gnm/gnm_head_web.bin`(GNM head 3.0)에서 얼굴 점 473개 자리의 생김새 성분 24개만 뽑은 것이에요. 값은 고치지 않았어요.

`tests/bodies.json`은 MediaPipe 공개 예시 사진에서 읽은 몸과 손 점의 숫자예요. 사진은 들어 있지 않아요.

라이선스 글: https://www.apache.org/licenses/LICENSE-2.0

## GNM 머리 모델을 읽는 코드 (https://github.com/google/xrblocks)

`room.html` 안의 `GNMModel.js`는 google/xrblocks의 GNM 예제(Copyright Google LLC, Apache License 2.0)를 고치지 않고 옮긴 것이에요. 머리 모델 파일(GNM Head 3.0, Apache License 2.0)은 들어 있지 않고, 열 때 https://github.com/xrblocks/assets-gnm 에서 받아요. `docs/my-face.webp`의 얼굴은 google/gnm 저장소에 든 합성 예시 영상(Copyright Google LLC, Apache License 2.0)에서 뽑은 것이에요.

## GNM Body (https://github.com/google/gnm)

`room.html` 안의 `GNMBodyModel.js`는 google/xrblocks의 온몸 예제(Copyright Google LLC, Apache License 2.0)를 고치지 않고 옮긴 것이에요. 온몸 모델 파일은 들어 있지 않고, 쓸 때 구글의 GNM 안내 페이지(https://google.github.io/GNM/body/)에서 받아요. `tests/gnm-joints.json`은 그 파일에서 뼈 자리만 뽑은 것이에요. `docs/whole-me.webp`의 얼굴은 google/gnm의 합성 예시 영상에서 뽑은 것이에요.

## @pixiv/three-vrm 3.7.0 (https://github.com/pixiv/three-vrm)

`room.html` 안에 들어 있어요.

```
Copyright (c) 2019-2026 pixiv Inc.

MIT License

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

## anime-body 0.2.0 (https://github.com/aigamedev916/anime-body)

`anime/vendor/`의 네 파일(library.js, clothes.js, terms.js, words.js)은 그 저장소의 코드 그대로예요. Copyright 2026 The anime-body authors, Apache License 2.0. 라이선스와 알림 글은 `anime/vendor/LICENSE`, `anime/vendor/NOTICE`에 있어요.

모델 데이터(body_gen.bin, clothes.glb, 만들어진 캐릭터)는 이 저장소에 없어요. `docs/anime.webp`는 그 모델을 그린 그림이에요. 3D model: anime-body (Model Data Terms 1.1) https://github.com/aigamedev916/anime-body

## nanolize (https://github.com/NVlabs/nanolize)

`nano/capture.cjs`는 그 저장소의 `nano-code2video/skill/assets/capture.cjs`(Apache License 2.0)예요. 영상 크기와 길이, 부르는 꾸러미 이름(`playwright`), 그래픽 카드 없이 그리는 선택(`CPU`)을 고쳤어요.

## 함께 들어 있지 않고 따로 설치하는 것

- `gnm/` 서버는 google/gnm(Apache-2.0)을 설치할 때 받아 써요. 모델 파일도 이 저장소에 없어요.
- `blender/make_face.py`는 블렌더의 파이썬 꾸러미 `bpy`(GPL)를 불러 써요. 블렌더 자체는 이 저장소와 HTML에 들어 있지 않고, 만들어진 얼굴 파일(`chick-face.glb`, `chick-face.blend`)은 이 저장소에서 직접 빚은 모양이에요.

## ESP32 웹캠 프로그램 (firmware/esp32-webcam/bin/zegan-webcam.bin)

아래 도구가 함께 들어 있어요. `bootloader_components/boot_hooks`와 `partitions.csv`는 esp-iot-solution 예제를 그대로 옮긴 것이에요.

- ESP-IDF 5.4.1, esp32-camera 2.0.15, usb_device_uvc 1.3.1 (Copyright Espressif Systems, Apache License 2.0). 라이선스 글: https://www.apache.org/licenses/LICENSE-2.0 , ESP-IDF 안의 다른 도구: https://docs.espressif.com/projects/esp-idf/en/v5.4.1/esp32s3/COPYRIGHT.html
- TinyUSB 0.19.0 (https://github.com/hathach/tinyusb)

```
The MIT License (MIT)

Copyright (c) 2018, hathach (tinyusb.org)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

- esp_new_jpeg 1.0.2 (https://github.com/espressif/esp-adf-libs). 에스프레시프 칩에서만 쓸 수 있어요.

```
ESPRESSIF MIT License

 Copyright (c) 2024 <ESPRESSIF SYSTEMS (SHANGHAI) CO.，LTD>

 Permission is hereby granted for use on all ESPRESSIF SYSTEMS products, in which case,
 it is free of charge, to any person obtaining a copy of this software and associated
 documentation files (the "Software"), to deal in the Software without restriction, including
 without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense,
 and/or sell copies of the Software, and to permit persons to whom the Software is furnished
 to do so, subject to the following conditions:

 The above copyright notice and this permission notice shall be included in all copies or
 substantial portions of the Software.

 THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
 FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
 COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
 IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
 CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

## 마법사 서재 테마의 재료 (src/room/assets/)

CC0 1.0(https://creativecommons.org/publicdomain/zero/1.0/)이에요. 자세한 주소와 받은 날짜는 `src/room/assets/SOURCES.md`에 있어요.

- `fireplace.jpg`: Fireplace, Greg Zaal, Poly Haven (크기를 줄여 둘레 빛으로만 써요)

`docs/wizard-library.webp`는 이 서재와 anime-body 캐릭터를 함께 그린 그림이에요. 3D model: anime-body (Model Data Terms 1.1) https://github.com/aigamedev916/anime-body

## QR 그림 (src/qr.js)

컴퓨터에서 **내 방 찍기**를 열면 나오는 QR 그림은 규격(ISO/IEC 18004)을 보고 이 저장소에서 직접 쓴 코드로 만들어요. 다른 라이브러리의 코드는 들어 있지 않아요. 시험(`tests/qr.test.mjs`)에는 qrcode-generator 2.0.4 (Kazuhiko Arase, MIT, https://github.com/kazuhikoarase/qrcode-generator)가 같은 글로 만든 무늬를 견줄 값으로 적어 두었어요.

"QR 코드"는 (주)덴소웨이브의 등록상표예요.
