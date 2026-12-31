// DFR1154(ESP32-S3 AI 카메라 보드)를 USB 웹캠으로 만든다.
#include <stdio.h>
#include <stdlib.h>
#include "driver/gpio.h"
#include "esp_log.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "usb_device_uvc.h"
#include "camera.h"

static const char *TAG = "zegan_cam";

#define LED_PIN GPIO_NUM_3

// usb_device_uvc 안에 있는, 컴퓨터에 보여 줄 이름표
// (1: 만든 이, 2: 제품, 3: 일련번호, 4: 카메라 이름)
extern char const *string_desc_arr[];

static volatile int64_t last_frame_us = -10000000;

static esp_err_t on_start(uvc_format_t format, int width, int height, int rate, void *ctx)
{
    ESP_LOGI(TAG, "start %dx%d %dfps", width, height, rate);
    return camera_open(width, height);
}

static void on_stop(void *ctx)
{
    ESP_LOGI(TAG, "stop");
}

static uvc_fb_t *on_grab(void *ctx)
{
    uvc_fb_t *frame = camera_grab();
    if (frame) last_frame_us = esp_timer_get_time();
    return frame;
}

static void on_release(uvc_fb_t *frame, void *ctx)
{
    camera_release();
}

// 카메라 종류를 이름에 넣어, 컴퓨터의 카메라 목록만 봐도 알 수 있게 한다.
static void set_usb_name(void)
{
    static char name[32], serial[32];
    const char *sensor = camera_name() ? camera_name() : "NO SENSOR";
    snprintf(name, sizeof(name), "Zegan Cam %s", sensor);
    snprintf(serial, sizeof(serial), "ZEGAN-%s", camera_name() ? sensor : "NONE");
    string_desc_arr[2] = name;
    string_desc_arr[3] = serial;
    string_desc_arr[4] = name;
}

void app_main(void)
{
    gpio_reset_pin(LED_PIN);
    gpio_set_direction(LED_PIN, GPIO_MODE_OUTPUT);

    camera_open(640, 480);
    set_usb_name();

    uvc_device_config_t config = {
        .uvc_buffer = malloc(CAMERA_MAX_JPEG),
        .uvc_buffer_size = CAMERA_MAX_JPEG,
        .start_cb = on_start,
        .fb_get_cb = on_grab,
        .fb_return_cb = on_release,
        .stop_cb = on_stop,
    };
    ESP_ERROR_CHECK(uvc_device_config(0, &config));
    ESP_ERROR_CHECK(uvc_device_init());

    // 불빛: 영상을 보내는 중이면 켜짐, 카메라를 못 찾았으면 빠르게 깜빡임
    for (int tick = 0;; tick++) {
        bool on = camera_name() ? esp_timer_get_time() - last_frame_us < 1000000 : tick % 2;
        gpio_set_level(LED_PIN, on);
        vTaskDelay(pdMS_TO_TICKS(150));
    }
}
