#pragma once
#include "esp_err.h"
#include "usb_device_uvc.h"

// USB 한 번에 실어 보낼 사진의 최대 크기
#define CAMERA_MAX_JPEG (75 * 1024)

// 카메라를 켠다. 이미 같은 크기로 켜져 있으면 아무것도 하지 않는다.
esp_err_t camera_open(int width, int height);

// 켜진 카메라 이름 ("OV3660", "GC2145"). 못 찾았으면 NULL.
const char *camera_name(void);

// 가장 새 사진 한 장(JPEG). 다 쓰면 camera_release로 돌려준다.
uvc_fb_t *camera_grab(void);
void camera_release(void);
