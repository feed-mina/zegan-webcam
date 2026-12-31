// DFR1154의 카메라를 켜고 사진을 JPEG로 내준다.
// 이 보드는 카메라가 두 종류다. OV3660은 스스로 JPEG를 만들고,
// GC2145는 못 만들어서 칩이 대신 압축한다.
#include "camera.h"

#include <string.h>
#include "esp_camera.h"
#include "esp_heap_caps.h"
#include "esp_jpeg_enc.h"
#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/semphr.h"

static const char *TAG = "camera";

#define SOFT_JPEG_QUALITY 50   // GC2145용. 1~100, 클수록 선명하고 느리다

static struct {
    const char *name;
    framesize_t size;
    jpeg_enc_handle_t encoder;   // GC2145일 때만 있다
    uint8_t *jpeg;               // 압축한 사진. 역시 GC2145일 때만
    int jpeg_size;
    camera_fb_t *shot;
    uvc_fb_t out;
} cam;

// 크기를 바꾸는 일과 사진을 찍는 일은 서로 다른 작업에서 온다.
// 찍는 도중에 카메라가 꺼지지 않도록 한 번에 하나만 하게 한다.
static SemaphoreHandle_t lock;

static framesize_t size_for(int width, int height)
{
    if (width == 320 && height == 240) return FRAMESIZE_QVGA;
    if (width == 480 && height == 320) return FRAMESIZE_HVGA;
    if (width == 640 && height == 480) return FRAMESIZE_VGA;
    if (width == 800 && height == 600) return FRAMESIZE_SVGA;
    return FRAMESIZE_INVALID;
}

static esp_err_t start_sensor(framesize_t size, pixformat_t format)
{
    // 핀 번호 근거: DFRobot DFR1154_Examples, 5.3 CameraWebServer
    camera_config_t config = {
        .pin_pwdn = -1, .pin_reset = -1, .pin_xclk = 5,
        .pin_sccb_sda = 8, .pin_sccb_scl = 9,
        .pin_d7 = 4, .pin_d6 = 6, .pin_d5 = 7, .pin_d4 = 14,
        .pin_d3 = 17, .pin_d2 = 21, .pin_d1 = 18, .pin_d0 = 16,
        .pin_vsync = 1, .pin_href = 2, .pin_pclk = 15,
        .xclk_freq_hz = 20000000,
        .ledc_timer = LEDC_TIMER_0, .ledc_channel = LEDC_CHANNEL_0,
        .pixel_format = format, .frame_size = size,
        .jpeg_quality = 12,                  // OV3660용. 작을수록 선명하다
        .fb_count = 2,
        .fb_location = CAMERA_FB_IN_PSRAM,
        .grab_mode = CAMERA_GRAB_LATEST,     // 밀린 사진은 버려서 덜 늦게
    };
    return esp_camera_init(&config);
}

static void close_all(void)
{
    esp_camera_deinit();
    if (cam.encoder) jpeg_enc_close(cam.encoder);
    heap_caps_free(cam.jpeg);
    memset(&cam, 0, sizeof(cam));
}

static esp_err_t start_encoder(int width, int height)
{
    jpeg_enc_config_t config = DEFAULT_JPEG_ENC_CONFIG();
    config.width = width;
    config.height = height;
    config.src_type = JPEG_PIXEL_FORMAT_YCbYCr;
    config.subsampling = JPEG_SUBSAMPLE_420;
    config.quality = SOFT_JPEG_QUALITY;
    if (jpeg_enc_open(&config, &cam.encoder) != JPEG_ERR_OK) return ESP_FAIL;
    // 압축기는 넘겨준 버퍼 크기를 지키지 않고 넘겨 쓴다. 가장 복잡한 사진도
    // 점 하나에 0.5바이트쯤이라 점 수만큼 넉넉히 잡는다. (너무 큰 사진은 USB 쪽이 버린다)
    cam.jpeg_size = width * height;
    cam.jpeg = heap_caps_malloc(cam.jpeg_size, MALLOC_CAP_SPIRAM);
    return cam.jpeg ? ESP_OK : ESP_ERR_NO_MEM;
}

static esp_err_t open_locked(int width, int height)
{
    framesize_t size = size_for(width, height);
    if (size == FRAMESIZE_INVALID) return ESP_ERR_NOT_SUPPORTED;
    if (cam.name && cam.size == size) return ESP_OK;
    if (cam.name) close_all();

    esp_err_t err = start_sensor(size, PIXFORMAT_JPEG);
    if (err == ESP_ERR_NOT_SUPPORTED) {
        err = start_sensor(size, PIXFORMAT_YUV422);
        if (err == ESP_OK) err = start_encoder(width, height);
    }
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "camera start failed: %s", esp_err_to_name(err));
        close_all();
        return err;
    }

    sensor_t *sensor = esp_camera_sensor_get();
    if (sensor->id.PID == OV3660_PID) {
        // 만든 회사 예제와 같은 값
        sensor->set_vflip(sensor, 1);
        sensor->set_brightness(sensor, 1);
        sensor->set_saturation(sensor, -2);
    }
    cam.size = size;
    cam.name = esp_camera_sensor_get_info(&sensor->id)->name;
    ESP_LOGI(TAG, "%s %dx%d", cam.name, width, height);
    return ESP_OK;
}

esp_err_t camera_open(int width, int height)
{
    if (!lock) lock = xSemaphoreCreateMutex();
    xSemaphoreTake(lock, portMAX_DELAY);
    esp_err_t err = open_locked(width, height);
    xSemaphoreGive(lock);
    return err;
}

const char *camera_name(void)
{
    return cam.name;
}

static uvc_fb_t *grab_locked(void)
{
    if (!cam.name) return NULL;
    cam.shot = esp_camera_fb_get();
    if (!cam.shot) return NULL;

    cam.out = (uvc_fb_t) {
        .buf = cam.shot->buf, .len = cam.shot->len,
        .width = cam.shot->width, .height = cam.shot->height,
        .format = UVC_FORMAT_JPEG, .timestamp = cam.shot->timestamp,
    };
    if (cam.encoder) {
        int written = 0;
        jpeg_error_t err = jpeg_enc_process(cam.encoder, cam.shot->buf, cam.shot->len,
                                            cam.jpeg, cam.jpeg_size, &written);
        if (err != JPEG_ERR_OK) {
            ESP_LOGE(TAG, "jpeg failed: %d", err);
            esp_camera_fb_return(cam.shot);
            return NULL;
        }
        cam.out.buf = cam.jpeg;
        cam.out.len = written;
    }
    return &cam.out;
}

uvc_fb_t *camera_grab(void)
{
    xSemaphoreTake(lock, portMAX_DELAY);
    uvc_fb_t *frame = grab_locked();
    if (!frame) xSemaphoreGive(lock);   // 성공하면 camera_release가 푼다
    return frame;
}

void camera_release(void)
{
    esp_camera_fb_return(cam.shot);
    xSemaphoreGive(lock);
}
