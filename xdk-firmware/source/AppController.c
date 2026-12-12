/**
 * XDK Shortcut Remote - Firmware for Bosch XDK 110 (XDK-Workbench SDK 3.7.0)
 *
 * Custom GATT Service matching the Bosch Bidirectional Service UUIDs,
 * PLUS a proper BLE 0x2902 Client Characteristic Configuration Descriptor (CCCD)
 * on the TX Notify characteristic so iOS CoreBluetooth accepts setNotifyValue(true)!
 *
 *   Service UUID : b9e875c0-1cfa-11e6-b797-0002a5d5c51b
 *   RX Write     : 0c68d100-266f-11e6-b388-0002a5d5c51b  (iPhone -> XDK)
 *   TX Notify    : 1ed9e2c0-266f-11e6-850b-0002a5d5c51b  (XDK -> iPhone, with 0x2902 CCCD!)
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
#include "queue.h"

#include "XDK_BLE.h"
#include "XDK_Button.h"
#include "XDK_LED.h"
#include "XDK_Sensor.h"
#include "XDK_NoiseSensor.h"

#include "BCDS_BlePeripheral.h"
#include "BleTypes.h"
#include "BleConfig.h"
#include "BleGap.h"
#include "attserver.h"

extern BleStatus BleGap_Add128bitsServiceUUID(uint8_t *serviceUuid);

#define TX_QUEUE_LEN          16U
#define TX_MSG_MAX_LEN        21U

typedef struct {
    char text[TX_MSG_MAX_LEN];
} BleTxMsg_T;

static CmdProcessor_T *AppCmdProcessor = NULL;
static xTaskHandle AppTaskHandle = NULL;
static QueueHandle_t BleTxQueue = NULL;

static TickType_t Button1PressedAt = 0;
static TickType_t Button2PressedAt = 0;
static TickType_t LastMotionEventAt = 0;
static TickType_t LastClapEventAt = 0;

static volatile bool SendTelemetryNow = false;
static volatile bool BlinkOkPending = false;

/* --------------------------------------------------------------------------
 * Custom iOS-compliant GATT Service (same UUIDs + real 0x2902 CCCD on TX!)
 * -------------------------------------------------------------------------- */
static uint8_t ServiceUuid[16] = {
    0x1B, 0xC5, 0xD5, 0xA5, 0x02, 0x00, 0x97, 0xB7,
    0xE6, 0x11, 0xFA, 0x1C, 0xC0, 0x75, 0xE8, 0xB9
};

static uint8_t RxCharUuid[16] = {
    0x1B, 0xC5, 0xD5, 0xA5, 0x02, 0x00, 0x88, 0xB3,
    0xE6, 0x11, 0x6F, 0x26, 0x00, 0xD1, 0x68, 0x0C
};

static uint8_t TxCharUuid[16] = {
    0x1B, 0xC5, 0xD5, 0xA5, 0x02, 0x00, 0x0B, 0x85,
    0xE6, 0x11, 0x6F, 0x26, 0xC0, 0xE2, 0xD9, 0x1E
};

static AttServiceAttribute RemoteServiceAttr;
static Att128BitCharacteristicAttribute RxChar;
static AttAttribute RxCharAttr;
static AttUuid RxCharUuidType;
static uint8_t RxCharValue[20] = { 0 };

static Att128BitCharacteristicAttribute TxChar;
static AttAttribute TxCharAttr;
static AttUuid TxCharUuidType;
static uint8_t TxCharValue[20] = { 0 };

/* 0x2902 Client Characteristic Configuration Descriptor (CCCD) for iOS Notify! */
static AttInstantiatedAttribute TxCccdAttr;
static U8 TxCccdMem[16] = { 0 };

static void HandleIncomingBleCommand(const uint8_t *rxBuffer, uint8_t rxDataLength)
{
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
        BlinkOkPending = true;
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

static void XdkRemoteServiceCallback(AttServerCallbackParms *parms)
{
    if (parms == NULL)
    {
        return;
    }

    if (parms->event == ATTEVT_SERVER_WRITE_COMPLETE && parms->status == ATTSTATUS_SUCCESS)
    {
        if (parms->parms.writeComplete.attribute == &RxCharAttr)
        {
            HandleIncomingBleCommand(
                parms->parms.writeComplete.value,
                (uint8_t)parms->parms.writeComplete.length
            );
        }
        else if (parms->parms.writeComplete.attribute == (AttAttribute *)&TxCccdAttr)
        {
            printf("BLE CCCD updated (iOS Notify subscribed!)\r\n");
        }
    }
}

static Retcode_T XdkRemoteServiceRegister(void)
{
    AttStatus status;

    ATT_SERVER_SecureDatabaseAccess();

    (void)BleGap_Add128bitsServiceUUID(ServiceUuid);

    status = ATT_SERVER_RegisterServiceAttribute(
        ATTPDU_SIZEOF_128_BIT_UUID,
        ServiceUuid,
        XdkRemoteServiceCallback,
        &RemoteServiceAttr
    );

    if (status == ATTSTATUS_SUCCESS)
    {
        RxCharUuidType.size = ATT_UUID_SIZE_128;
        RxCharUuidType.value.uuid128 = RxCharUuid;
        status = ATT_SERVER_AddCharacteristic(
            ATTPROPERTY_WRITE | ATTPROPERTY_WRITEWITHOUTRESPONSE,
            (Att16BitCharacteristicAttribute *)&RxChar,
            &RxCharUuidType,
            ATT_PERMISSIONS_ALLACCESS,
            sizeof(RxCharValue),
            RxCharValue,
            0,
            0,
            &RemoteServiceAttr,
            &RxCharAttr
        );
    }

    if (status == ATTSTATUS_SUCCESS)
    {
        TxCharUuidType.size = ATT_UUID_SIZE_128;
        TxCharUuidType.value.uuid128 = TxCharUuid;
        status = ATT_SERVER_AddCharacteristic(
            ATTPROPERTY_READ | ATTPROPERTY_NOTIFY,
            (Att16BitCharacteristicAttribute *)&TxChar,
            &TxCharUuidType,
            ATT_PERMISSIONS_ALLACCESS,
            sizeof(TxCharValue),
            TxCharValue,
            0,
            0,
            &RemoteServiceAttr,
            &TxCharAttr
        );
    }

    if (status == ATTSTATUS_SUCCESS)
    {
        status = ATT_SERVER_AddCharacteristicClientConfig(
            (Att16BitCharacteristicAttribute *)&TxChar,
            AttServerClientConfigDefaultValue,
            TxCccdMem,
            0,
            0,
            &TxCccdAttr
        );
    }

    ATT_SERVER_ReleaseDatabaseAccess();

    if (status != ATTSTATUS_SUCCESS)
    {
        printf("XdkRemoteServiceRegister failed: %d\r\n", (int)status);
        return RETCODE(RETCODE_SEVERITY_ERROR, RETCODE_FAILURE);
    }

    printf("XdkRemoteServiceRegister OK (with 0x2902 CCCD)\r\n");
    return RETCODE_OK;
}

static void EnqueueBlePacket(const char *msg)
{
    if (BleTxQueue == NULL || msg == NULL)
    {
        return;
    }
    BleTxMsg_T item;
    memset(&item, 0, sizeof(item));
    strncpy(item.text, msg, TX_MSG_MAX_LEN - 1);
    (void)xQueueSend(BleTxQueue, &item, 0);
}

static void SendBlePacketNow(const char *msg)
{
    if (msg == NULL)
    {
        return;
    }
    if (!BLE_IsConnected())
    {
        printf("BLE TX skipped (not connected): %s\r\n", msg);
        return;
    }

    size_t len = strlen(msg);
    if (len == 0 || len > 20)
    {
        return;
    }

    uint16_t connHandle = BlePeripheral_GetConnectionHandle();
    ATT_SERVER_SecureDatabaseAccess();
    AttStatus st = ATT_SERVER_WriteAttributeValue(&TxCharAttr, (const U8 *)msg, (U16)len);
    if (st == ATTSTATUS_SUCCESS)
    {
        st = ATT_SERVER_SendNotification(&TxCharAttr, connHandle);
    }
    ATT_SERVER_ReleaseDatabaseAccess();

    if (st == BLESTATUS_SUCCESS || st == BLESTATUS_PENDING)
    {
        printf("BLE TX OK: %s\r\n", msg);
    }
    else
    {
        printf("BLE TX FAIL '%s': status=%d\r\n", msg, (int)st);
    }
}

static void Button1Callback(ButtonEvent_T buttonEvent)
{
    if (buttonEvent == BUTTON_EVENT_PRESSED)
    {
        Button1PressedAt = xTaskGetTickCount();
        (void)LED_On(LED_INBUILT_ORANGE);
        printf("BTN1 PRESSED\r\n");
    }
    else if (buttonEvent == BUTTON_EVENT_RELEASED)
    {
        (void)LED_Off(LED_INBUILT_ORANGE);
        uint32_t heldMs = (uint32_t)((xTaskGetTickCount() - Button1PressedAt) * portTICK_PERIOD_MS);
        printf("BTN1 RELEASED (%lu ms)\r\n", (unsigned long)heldMs);
        if (heldMs >= BUTTON_LONG_PRESS_MS)
        {
            EnqueueBlePacket("E:B1L");
        }
        else
        {
            EnqueueBlePacket("E:B1S");
        }
    }
}

static void Button2Callback(ButtonEvent_T buttonEvent)
{
    if (buttonEvent == BUTTON_EVENT_PRESSED)
    {
        Button2PressedAt = xTaskGetTickCount();
        (void)LED_On(LED_INBUILT_YELLOW);
        printf("BTN2 PRESSED\r\n");
    }
    else if (buttonEvent == BUTTON_EVENT_RELEASED)
    {
        (void)LED_Off(LED_INBUILT_YELLOW);
        uint32_t heldMs = (uint32_t)((xTaskGetTickCount() - Button2PressedAt) * portTICK_PERIOD_MS);
        printf("BTN2 RELEASED (%lu ms)\r\n", (unsigned long)heldMs);
        if (heldMs >= BUTTON_LONG_PRESS_MS)
        {
            EnqueueBlePacket("E:B2L");
        }
        else
        {
            EnqueueBlePacket("E:B2S");
        }
    }
}

static BLE_Setup_T BleSetupInfo = {
    .DeviceName = XDK_REMOTE_BLE_NAME,
    .IsMacAddrConfigured = false,
    .MacAddr = 0UL,
    .Service = BLE_USER_CUSTOM_SERVICE,
    .IsDeviceCharacteristicEnabled = false,
    .CharacteristicValue = {
        .ModelNumber = (uint8_t *)"XDK110",
        .Manufacturer = (uint8_t *)"Bosch",
        .SoftwareRevision = (uint8_t *)"2.1.0",
    },
    .DataRxCB = NULL,
    .CustomServiceRegistryCB = XdkRemoteServiceRegister,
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
    BleTxMsg_T txMsg;

    printf("XDK Shortcut Remote Task started\r\n");

    for (;;)
    {
        if (BlinkOkPending)
        {
            BlinkOkPending = false;
            (void)LED_On(LED_INBUILT_YELLOW);
            (void)LED_On(LED_INBUILT_ORANGE);
            vTaskDelay(pdMS_TO_TICKS(150));
            (void)LED_Off(LED_INBUILT_YELLOW);
            (void)LED_Off(LED_INBUILT_ORANGE);
        }

        while (xQueueReceive(BleTxQueue, &txMsg, 0) == pdTRUE)
        {
            SendBlePacketNow(txMsg.text);
        }

        TickType_t now = xTaskGetTickCount();
        Sensor_Value_T sensorValue;
        memset(&sensorValue, 0, sizeof(sensorValue));

        if (Sensor_GetData(&sensorValue) == RETCODE_OK)
        {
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
                    SendBlePacketNow("E:SHK");
                }
                else if (delta >= TAP_DELTA_MG_THRESHOLD)
                {
                    LastMotionEventAt = now;
                    SendBlePacketNow("E:TAP");
                }
            }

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
                SendBlePacketNow(payload);
            }
        }

        float rmsVolt = 0.0f;
        if (NoiseSensor_ReadRmsValue(&rmsVolt, 10U) == RETCODE_OK)
        {
            uint32_t sinceClap = (uint32_t)((now - LastClapEventAt) * portTICK_PERIOD_MS);
            if (rmsVolt >= CLAP_RMS_VOLT_THRESHOLD && sinceClap >= EVENT_COOLDOWN_CLAP_MS)
            {
                LastClapEventAt = now;
                SendBlePacketNow("E:CLP");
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

    BleTxQueue = xQueueCreate(TX_QUEUE_LEN, sizeof(BleTxMsg_T));
    ButtonSetup.CmdProcessorHandle = AppCmdProcessor;
    SensorSetup.CmdProcessorHandle = AppCmdProcessor;

    Retcode_T rc = (BleTxQueue != NULL) ? RETCODE_OK : RETCODE(RETCODE_SEVERITY_ERROR, RETCODE_OUT_OF_RESOURCES);
    if (rc == RETCODE_OK)
    {
        rc = LED_Setup();
    }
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
