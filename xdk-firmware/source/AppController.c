/**
 * XDK Shortcut Remote - Firmware for Bosch XDK 110 (XDK-Workbench SDK 3.6 / 3.7)
 *
 * Uses the built-in Bosch XDK Bidirectional BLE Service:
 *   Service UUID : b9e875c0-1cfa-11e6-b797-0002a5d5c51b
 *   TX Notify    : 1ed9e2c0-266f-11e6-850b-0002a5d5c51b  (XDK -> iPhone)
 *   RX Write     : 0c68d100-266f-11e6-b388-0002a5d5c51b  (iPhone -> XDK)
 *
 * Outgoing ASCII packets (<= 20 bytes for BLE 4.0 MTU):
 *   E:B1S / E:B1L   Button 1 short / long press
 *   E:B2S / E:B2L   Button 2 short / long press
 *   E:SHK / E:TAP   Shake / Tap (BMA280 accelerometer)
 *   E:CLP           Clap / loud sound (AKU340 microphone)
 *   T:<t>,<h>,<l>   Temperature C, Humidity %, Light Lux
 *
 * Incoming ASCII commands from iPhone:
 *   L:OK            Short confirmation blink (Yellow + Orange)
 *   L:R1 / L:O1 / L:Y1 / L:OFF
 *   PING            Immediately send fresh sensor telemetry
 */

#include "XdkAppInfo.h"
#undef BCDS_MODULE_ID
#define BCDS_MODULE_ID XDK_APP_MODULE_ID_APP_CONTROLLER

#include "AppController.h"

#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#include <math.h>

#include "BCDS_CmdProcessor.h"
#include "BCDS_Assert.h"
#include "FreeRTOS.h"
#include "task.h"

#include "XDK_BLE.h"
#include "XDK_Button.h"
#include "XDK_LED.h"
#include "XDK_Sensor.h"
#include "XDK_NoiseSensor.h"

#define BLE_SEND_TIMEOUT_MS   1000U

static CmdProcessor_T *AppCmdProcessor = NULL;
static xTaskHandle AppTaskHandle = NULL;

static TickType_t Button1PressedAt = 0;
static TickType_t Button2PressedAt = 0;
static TickType_t LastMotionEventAt = 0;
static TickType_t LastClapEventAt = 0;

static volatile bool SendTelemetryNow = false;

static void SendBlePacket(const char *msg)
{
    if (!BLE_IsConnected() || msg == NULL)
    {
        return;
    }

    size_t len = strlen(msg);
    if (len == 0 || len > 20)
    {
        return;
    }

    Retcode_T rc = BLE_SendData((uint8_t *)msg, (uint8_t)len, NULL, BLE_SEND_TIMEOUT_MS);
    if (rc != RETCODE_OK)
    {
        printf("BLE_SendData failed for '%s': 0x%08X\r\n", msg, (unsigned int)rc);
    }
}

static void BlinkLedFeedback(LED_T led, uint32_t durationMs)
{
    (void)LED_On(led);
    vTaskDelay(pdMS_TO_TICKS(durationMs));
    (void)LED_Off(led);
}

static void HandleIncomingBleCommand(uint8_t *rxBuffer, uint8_t rxDataLength, void *param)
{
    BCDS_UNUSED(param);
    if (rxBuffer == NULL || rxDataLength == 0)
    {
        return;
    }

    char cmd[24];
    uint8_t copyLen = rxDataLength < (sizeof(cmd) - 1) ? rxDataLength : (sizeof(cmd) - 1);
    memcpy(cmd, rxBuffer, copyLen);
    cmd[copyLen] = '\0';

    printf("BLE RX: %s\r\n", cmd);

    if (strncmp(cmd, "L:OK", 4) == 0)
    {
        (void)LED_On(LED_INBUILT_YELLOW);
        (void)LED_On(LED_INBUILT_ORANGE);
        vTaskDelay(pdMS_TO_TICKS(180));
        (void)LED_Off(LED_INBUILT_YELLOW);
        (void)LED_Off(LED_INBUILT_ORANGE);
    }
    else if (strncmp(cmd, "L:R1", 4) == 0)
    {
        (void)LED_On(LED_INBUILT_RED);
    }
    else if (strncmp(cmd, "L:O1", 4) == 0)
    {
        (void)LED_On(LED_INBUILT_ORANGE);
    }
    else if (strncmp(cmd, "L:Y1", 4) == 0)
    {
        (void)LED_On(LED_INBUILT_YELLOW);
    }
    else if (strncmp(cmd, "L:OFF", 5) == 0)
    {
        (void)LED_Off(LED_INBUILT_RED);
        (void)LED_Off(LED_INBUILT_ORANGE);
        (void)LED_Off(LED_INBUILT_YELLOW);
    }
    else if (strncmp(cmd, "PING", 4) == 0)
    {
        SendTelemetryNow = true;
    }
}

static void Button1Callback(ButtonEvent_T buttonEvent)
{
    if (buttonEvent == BUTTON_EVENT_PRESSED)
    {
        Button1PressedAt = xTaskGetTickCount();
        (void)LED_On(LED_INBUILT_ORANGE);
    }
    else if (buttonEvent == BUTTON_EVENT_RELEASED)
    {
        (void)LED_Off(LED_INBUILT_ORANGE);
        uint32_t heldMs = (uint32_t)((xTaskGetTickCount() - Button1PressedAt) * portTICK_PERIOD_MS);
        if (heldMs >= BUTTON_LONG_PRESS_MS)
        {
            SendBlePacket("E:B1L");
        }
        else
        {
            SendBlePacket("E:B1S");
        }
    }
}

static void Button2Callback(ButtonEvent_T buttonEvent)
{
    if (buttonEvent == BUTTON_EVENT_PRESSED)
    {
        Button2PressedAt = xTaskGetTickCount();
        (void)LED_On(LED_INBUILT_YELLOW);
    }
    else if (buttonEvent == BUTTON_EVENT_RELEASED)
    {
        (void)LED_Off(LED_INBUILT_YELLOW);
        uint32_t heldMs = (uint32_t)((xTaskGetTickCount() - Button2PressedAt) * portTICK_PERIOD_MS);
        if (heldMs >= BUTTON_LONG_PRESS_MS)
        {
            SendBlePacket("E:B2L");
        }
        else
        {
            SendBlePacket("E:B2S");
        }
    }
}

static BLE_Setup_T BleSetupInfo = {
    .DeviceName = XDK_REMOTE_BLE_NAME,
    .IsMacAddrConfigured = false,
    .MacAddr = 0UL,
    .Service = BLE_BCDS_BIDIRECTIONAL_SERVICE,
    .IsDeviceCharacteristicEnabled = false,
    .CharacteristicValue = {
        .ModelNumber = "XDK110",
        .Manufacturer = "Bosch",
        .SoftwareRevision = "2.0.0",
    },
    .DataRxCB = HandleIncomingBleCommand,
    .CustomServiceRegistryCB = NULL,
};

static Button_Setup_T ButtonSetup = {
    .CmdProcessorHandle = NULL,
    .InternalButton1isEnabled = true,
    .InternalButton2isEnabled = true,
    .InternalButton1Callback = Button1Callback,
    .InternalButton2Callback = Button2Callback,
};

static Sensor_Setup_T SensorSetup = {
    .CmdProcessorHandle = NULL,
    .Enable = {
        .Accel = true,
        .Mag = false,
        .Gyro = false,
        .Humidity = true,
        .Temp = true,
        .Pressure = false,
        .Light = true,
        .Noise = false,
    },
    .Config = {
        .Accel = {
            .Type = SENSOR_ACCEL_BMA280,
            .IsRawData = false,
            .IsInteruptEnabled = false,
            .Callback = NULL,
        },
        .Light = {
            .IsInteruptEnabled = false,
            .Callback = NULL,
        },
        .Temp = {
            .OffsetCorrection = APP_TEMPERATURE_OFFSET_CORRECTION,
        },
    },
};

static void AppControllerFire(void *pvParameters)
{
    BCDS_UNUSED(pvParameters);

    int32_t prevMag = 1000;
    uint32_t elapsedTelemetryMs = TELEMETRY_INTERVAL_MS;

    for (;;)
    {
        TickType_t now = xTaskGetTickCount();
        Sensor_Value_T sensorValue;
        memset(&sensorValue, 0, sizeof(sensorValue));

        if (Sensor_GetData(&sensorValue) == RETCODE_OK)
        {
            /* 1) Shake / Tap detection from BMA280 (milli-g) */
            double ax = (double)sensorValue.Accel.X;
            double ay = (double)sensorValue.Accel.Y;
            double az = (double)sensorValue.Accel.Z;
            int32_t mag = (int32_t)sqrt(ax * ax + ay * ay + az * az);
            int32_t delta = abs(mag - prevMag);
            prevMag = mag;

            uint32_t sinceMotion = (uint32_t)((now - LastMotionEventAt) * portTICK_PERIOD_MS);
            if (sinceMotion >= EVENT_COOLDOWN_MOTION_MS)
            {
                if (delta >= SHAKE_DELTA_MG_THRESHOLD)
                {
                    LastMotionEventAt = now;
                    SendBlePacket("E:SHK");
                    BlinkLedFeedback(LED_INBUILT_RED, 120);
                }
                else if (delta >= TAP_DELTA_MG_THRESHOLD)
                {
                    LastMotionEventAt = now;
                    SendBlePacket("E:TAP");
                    BlinkLedFeedback(LED_INBUILT_ORANGE, 90);
                }
            }

            /* 2) Periodic telemetry (Temp C, Humidity %, Light Lux) */
            elapsedTelemetryMs += MOTION_POLL_INTERVAL_MS;
            if (SendTelemetryNow || elapsedTelemetryMs >= TELEMETRY_INTERVAL_MS)
            {
                SendTelemetryNow = false;
                elapsedTelemetryMs = 0;

                float tempC = ((float)sensorValue.Temp) / 1000.0f;
                int humPct = (int)sensorValue.RH;
                int lux = (int)(sensorValue.Light / 1000UL);

                char payload[24];
                snprintf(payload, sizeof(payload), "T:%.1f,%d,%d", tempC, humPct, lux);
                SendBlePacket(payload);
            }
        }

        /* 3) Clap / Loud sound detection from AKU340 NoiseSensor */
        float rmsVolt = 0.0f;
        if (NoiseSensor_ReadRmsValue(&rmsVolt, 20U) == RETCODE_OK)
        {
            uint32_t sinceClap = (uint32_t)((now - LastClapEventAt) * portTICK_PERIOD_MS);
            if (rmsVolt >= CLAP_RMS_VOLT_THRESHOLD && sinceClap >= EVENT_COOLDOWN_CLAP_MS)
            {
                LastClapEventAt = now;
                SendBlePacket("E:CLP");
                BlinkLedFeedback(LED_INBUILT_YELLOW, 120);
            }
        }

        vTaskDelay(pdMS_TO_TICKS(MOTION_POLL_INTERVAL_MS));
    }
}

static void AppControllerEnable(void *param1, uint32_t param2)
{
    BCDS_UNUSED(param1);
    BCDS_UNUSED(param2);

    Retcode_T rc = LED_Enable();
    if (rc == RETCODE_OK)
    {
        rc = Button_Enable();
    }
    if (rc == RETCODE_OK)
    {
        rc = Sensor_Enable();
    }
    if (rc == RETCODE_OK)
    {
        rc = NoiseSensor_Enable();
    }
    if (rc == RETCODE_OK)
    {
        rc = BLE_Enable();
    }

    if (rc == RETCODE_OK)
    {
        /* Startup blink: Orange -> Yellow */
        (void)LED_On(LED_INBUILT_ORANGE);
        vTaskDelay(pdMS_TO_TICKS(150));
        (void)LED_Off(LED_INBUILT_ORANGE);
        (void)LED_On(LED_INBUILT_YELLOW);
        vTaskDelay(pdMS_TO_TICKS(150));
        (void)LED_Off(LED_INBUILT_YELLOW);

        if (xTaskCreate(AppControllerFire, "XDKRemoteTask", 1024, NULL, 2, &AppTaskHandle) != pdPASS)
        {
            rc = RETCODE(RETCODE_SEVERITY_ERROR, RETCODE_OUT_OF_RESOURCES);
        }
    }

    if (rc != RETCODE_OK)
    {
        printf("AppControllerEnable failed: 0x%08X\r\n", (unsigned int)rc);
        Retcode_RaiseError(rc);
    }
}

static void AppControllerSetup(void *param1, uint32_t param2)
{
    BCDS_UNUSED(param1);
    BCDS_UNUSED(param2);

    ButtonSetup.CmdProcessorHandle = AppCmdProcessor;
    SensorSetup.CmdProcessorHandle = AppCmdProcessor;

    Retcode_T rc = LED_Setup();
    if (rc == RETCODE_OK)
    {
        rc = Button_Setup(&ButtonSetup);
    }
    if (rc == RETCODE_OK)
    {
        rc = Sensor_Setup(&SensorSetup);
    }
    if (rc == RETCODE_OK)
    {
        rc = NoiseSensor_Setup(22050U);
    }
    if (rc == RETCODE_OK)
    {
        rc = BLE_Setup(&BleSetupInfo);
    }

    if (rc == RETCODE_OK)
    {
        rc = CmdProcessor_Enqueue(AppCmdProcessor, AppControllerEnable, NULL, UINT32_C(0));
    }

    if (rc != RETCODE_OK)
    {
        printf("AppControllerSetup failed: 0x%08X\r\n", (unsigned int)rc);
        Retcode_RaiseError(rc);
    }
}

void AppController_Init(void *cmdProcessorHandle, uint32_t param2)
{
    BCDS_UNUSED(param2);

    if (cmdProcessorHandle == NULL)
    {
        Retcode_RaiseError(RETCODE(RETCODE_SEVERITY_ERROR, RETCODE_NULL_POINTER));
        return;
    }

    AppCmdProcessor = (CmdProcessor_T *)cmdProcessorHandle;
    Retcode_T rc = CmdProcessor_Enqueue(AppCmdProcessor, AppControllerSetup, NULL, UINT32_C(0));
    if (rc != RETCODE_OK)
    {
        Retcode_RaiseError(rc);
    }
}
