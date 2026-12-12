#ifndef APPCONTROLLER_H_
#define APPCONTROLLER_H_

#include "XDK_Utils.h"

/**
 * BLE Advertising name shown in the iPhone app ("XDK Shortcut Remote").
 */
#define XDK_REMOTE_BLE_NAME            "XDK_REMOTE"

/**
 * Thresholds (can be tuned directly here or evaluated dynamically in the iPhone app).
 */
#define BUTTON_LONG_PRESS_MS           800U
#define TELEMETRY_INTERVAL_MS          3000U
#define MOTION_POLL_INTERVAL_MS        100U
#define SHAKE_DELTA_MG_THRESHOLD       1400
#define TAP_DELTA_MG_THRESHOLD         750
#define CLAP_RMS_VOLT_THRESHOLD        0.18f

#define EVENT_COOLDOWN_MOTION_MS       1500U
#define EVENT_COOLDOWN_CLAP_MS         1500U

/* Standard Bosch XDK 110 temperature self-heating offset correction (-3.459 C in mC) */
#define APP_TEMPERATURE_OFFSET_CORRECTION  (-3459)

void AppController_Init(void *cmdProcessorHandle, uint32_t param2);

#endif /* APPCONTROLLER_H_ */
