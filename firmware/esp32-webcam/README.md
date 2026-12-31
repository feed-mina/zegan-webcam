# ESP32 카메라 보드를 USB 웹캠으로 쓰기 (시험판)

디바이스마트에서 산 카메라 보드(DFRobot DFR1154)에 이 프로그램을 넣으면, 미니 PC에 USB로 꽂기만 해도 웹캠으로 잡히게 만드는 것이 목표예요. 와이파이나 OBS는 필요 없어요.

> **아직 진짜 보드로는 시험하지 못했어요.** 어디까지 확인했는지는 맨 아래에 적었어요.

## 보드에 넣기

프로그램은 이미 만들어 두었어요. 개발 도구를 설치하지 않고 크롬이나 엣지에서 넣을 수 있어요.

1. [zegan-webcam.bin](bin/zegan-webcam.bin)을 내려받아요.
2. 보드의 **BOOT 버튼을 누른 채** USB를 미니 PC에 꽂고, 2초 뒤에 손을 떼요. 충전만 되는 선은 안 되고, 데이터가 오가는 선이어야 해요.
3. [ESP Tool](https://espressif.github.io/esptool-js/)(칩을 만든 회사의 설치 페이지)을 열고 연결 버튼을 눌러, 목록에서 `USB JTAG/serial debug unit`을 골라요.
4. **Flash Address 칸을 `0x0`으로** 바꾸고, 1번에서 받은 파일을 골라 **Program**을 눌러요.
5. 끝나면 USB를 뽑았다가, 이번에는 버튼을 누르지 않고 다시 꽂아요.

지금 보드에 들어 있던 프로그램은 지워져요. 다시 다른 프로그램을 넣고 싶으면 2번처럼 BOOT를 누른 채 꽂으면 돼요.

## 됐는지 보기

1. 윈도우 **카메라 앱**을 열어요. 카메라가 여러 개면 전환 버튼으로 바꿔요.
2. 카메라 이름과 보드의 불빛을 봐요.
3. 영상이 나오면 카메라 앱을 닫고 [soft-chick.html](../../soft-chick.html)에서 **웹캠 켜기**를 눌러요. 한 번에 한 프로그램만 카메라를 쓸 수 있어요.

| 보이는 것 | 뜻 |
| --- | --- |
| `Zegan Cam OV3660` | 정상. 카메라가 사진을 스스로 압축하는 종류예요 |
| `Zegan Cam GC2145` | 정상. 보드가 대신 압축해서 조금 느려요 (1초에 13장쯤이 한계) |
| `Zegan Cam NO SENSOR`, 불빛이 빠르게 깜빡임 | 카메라를 못 찾았어요. 카메라 선이 끝까지 꽂혔는지 봐요 |
| 불빛이 계속 켜짐 | 영상을 보내는 중이에요 |
| 불빛이 꺼짐 | 대기 중이에요 |

같은 보드라도 카메라가 두 종류로 나와서, 이 프로그램 하나가 둘 다 알아보게 했어요.

영상이 거꾸로 나오면 카메라 이름과 함께 알려 주세요. `main/camera.c`의 `set_vflip`에서 바꿔요.

## 직접 고쳐서 만들기

[ESP-IDF 5.4](https://docs.espressif.com/projects/esp-idf/en/v5.4.1/esp32s3/get-started/)(칩 회사의 무료 개발 도구)가 있어야 해요.

```bash
cd firmware/esp32-webcam
idf.py build
idf.py -p COM3 flash     # COM3은 내 컴퓨터의 포트 번호로
```

| 파일 | 하는 일 |
| --- | --- |
| `main/main.c` | USB 웹캠으로 켜고, 이름과 불빛을 정해요 |
| `main/camera.c` | 카메라 종류를 알아내고 사진을 JPEG로 내줘요 |
| `sdkconfig.defaults` | 화면 크기와 보드 설정이에요 |
| `bootloader_components/` | 켜질 때 USB를 웹캠이 쓰도록 비켜 줘요 (칩 회사 예제 그대로) |

## 어디까지 확인했나

- **확인함:** 프로그램이 오류 없이 만들어지고, 컴퓨터 속 가짜 칩(QEMU)에서 켜져요. GC2145용 압축은 가짜 사진으로 돌려서 색과 위치가 맞고, 크기를 30번 넘게 바꿔도 멈추지 않았어요.
- **확인 못 함:** 진짜 카메라 화면, 윈도우에서 웹캠으로 잡히는지, 실제 속도와 늦는 정도, 위아래 방향. 가짜 칩에는 카메라와 이 USB 기능이 없어요. 위의 `idf.py build`는 부품을 칩 회사 저장소에서 받아 오는데, 그 저장소에 접속할 수 없어 같은 버전을 깃허브에서 받아 만들었어요.
- 만든 회사가 준 웹캠 프로그램(OV3660 전용)도 같은 칩 회사 예제로 만든 것이에요. 이 프로그램이 안 되면 [그 파일](https://github.com/DFRobot/DFR1154_Examples/tree/master/5.4%20USBWebCamera)로 바꿔 넣어 보드 문제인지 가려낼 수 있어요.

바탕이 된 것: 칩 회사의 [usb_webcam 예제](https://github.com/espressif/esp-iot-solution/tree/master/examples/usb/device/usb_webcam), 보드 회사의 [카메라 핀 번호](https://github.com/DFRobot/DFR1154_Examples/tree/master/5.3%20CameraWebServer), [압축 속도 표](https://github.com/espressif/esp-adf-libs/tree/master/esp_new_jpeg).
