/**
 * XDK Live & Motion Alarm Firmware for Bosch XDK 110 (XDK-Workbench SDK 3.7.0)
 *
 * Features:
 * - Custom iOS-compliant BLE GATT Service (with real 0x2902 CCCD on TX Notify)
 * - Full live sensor telemetry over BLE every 2s:
 *     T:<tempC>,<humPct>,<lux>
 *     P:<pressureHpa>,<accelDeltaMg>,<noiseMv>
 * - Live configurable Motion Alarm via BLE:
 *     M:1 / M:0   Arm / Disarm motion alarm
 *     S:<mg>      Set sensitivity threshold (60..1800 mg, default 220 mg)
 *     E:MOV       Motion alert event sent to iPhone
 * - Optional direct Wi-Fi Push via ntfy.sh (configure WifiSecrets.h & set WIFI_ENABLED 1)
 * - Existing buttons (E:B1S/B1L/B2S/B2L), shake/tap/clap, and LED control (L:OK/R1/O1/Y1/OFF)
 */

#include "XdkAppInfo.h"
#undef BCDS_MODULE_ID
#define BCDS_MODULE_ID XDK_APP_MODULE_ID_APP_CONTROLLER

#include "AppController.h"
#include "WifiSecrets.h"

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

#if WIFI_ENABLED
#include "XDK_WLAN.h"
#include "XDK_ServalPAL.h"
#include "XDK_HTTPRestClient.h"
#endif

#include "BCDS_BlePeripheral.h"
#include "BleTypes.h"
#include "BleConfig.h"
#include "BleGap.h"
#include "attserver.h"

extern BleStatus BleGap_Add128bitsServiceUUID(uint8_t *serviceUuid);

#define TX_QUEUE_LEN            16U
#define TX_MSG_MAX_LEN          21U
#define LIVE_TELEMETRY_MS       2000U
#define MOTION_ALARM_COOLDOWN   5000U
#define NOISE_ALARM_COOLDOWN    5000U
#define LIGHT_ALARM_COOLDOWN    5000U
#define DOUBLE_CLICK_WINDOW_MS  380U

typedef struct {
    char text[TX_MSG_MAX_LEN];
} BleTxMsg_T;

static CmdProcessor_T *AppCmdProcessor = NULL;
static xTaskHandle AppTaskHandle = NULL;
static QueueHandle_t BleTxQueue = NULL;

static TickType_t Button1PressedAt = 0;
static TickType_t Button2PressedAt = 0;
static TickType_t Button1ReleasedAt = 0;
static TickType_t Button2ReleasedAt = 0;
static volatile bool Button1SinglePending = false;
static volatile bool Button2SinglePending = false;
static TickType_t LastMotionAlarmAt = 0;
static TickType_t LastClapEventAt = 0;
static TickType_t LastLightAlarmAt = 0;

static volatile bool SendTelemetryNow = false;
static volatile bool BlinkOkPending = false;
static volatile uint8_t AlarmLedFeedback = 0; /* 1=red, 2=yellow, 3=orange */
static volatile bool MotionAlarmArmed = true;
static volatile int32_t MotionThresholdMg = 220;
static volatile bool NoiseAlarmEnabled = true;
static volatile int32_t NoiseThresholdMv = 140;
static volatile uint8_t LightAlarmMode = 3; /* 0=off, 1=on-only, 2=off-only, 3=both */
static volatile int32_t LightThresholdLux = 80;

/* Button gesture actions:
 * 0=none, 1=arm, 2=disarm, 3=toggle, 4=toggle_noise, 5=toggle_light, 6=arm_all, 7=disarm_all */
static volatile uint8_t Btn1ShortAction = 1;
static volatile uint8_t Btn1DoubleAction = 4;
static volatile uint8_t Btn1LongAction = 6;
static volatile uint8_t Btn2ShortAction = 2;
static volatile uint8_t Btn2DoubleAction = 5;
static volatile uint8_t Btn2LongAction = 7;

#if WIFI_ENABLED
typedef struct {
    char titleHeader[48];
    char bodyText[96];
} WifiPushMsg_T;

static bool WifiReady = false;
static QueueHandle_t WifiPushQueue = NULL;
static xTaskHandle WifiPushTaskHandle = NULL;
static char NtfyUrlBuf[96] = { 0 };

static WLAN_Setup_T WLANSetupInfo = {
    .IsEnterprise = false,
    .IsHostPgmEnabled = false,
    .SSID = WIFI_SSID,
    .Username = WIFI_SSID,
    .Password = WIFI_PSK,
    .IsStatic = false,
    .IpAddr = 0UL,
    .GwAddr = 0UL,
    .DnsAddr = 0UL,
    .Mask = 0UL,
};

static HTTPRestClient_Setup_T HttpSetupInfo = {
    .IsSecure = false,
};

static HTTPRestClient_Config_T HttpConfigInfo = {
    .IsSecure = false,
    .DestinationServerUrl = NTFY_HOST,
    .DestinationServerPort = NTFY_PORT,
    .RequestMaxDownloadSize = 256U,
};

static void WifiPushTask(void *pvParameters)
{
    BCDS_UNUSED(pvParameters);
    WifiPushMsg_T msg;

    for (;;)
    {
        if (xQueueReceive(WifiPushQueue, &msg, portMAX_DELAY) == pdTRUE)
        {
            if (!WifiReady)
            {
                continue;
            }

            if (NTFY_TOPIC[0] == '/')
            {
                snprintf(NtfyUrlBuf, sizeof(NtfyUrlBuf), "%s", NTFY_TOPIC);
            }
            else
            {
                snprintf(NtfyUrlBuf, sizeof(NtfyUrlBuf), "/%s", NTFY_TOPIC);
            }

            HTTPRestClient_Post_T postInfo = {
                .Payload = msg.bodyText,
                .PayloadLength = (uint32_t)strlen(msg.bodyText),
                .Url = NtfyUrlBuf,
                .RequestCustomHeader0 = msg.titleHeader,
                .RequestCustomHeader1 = "Priority: high\r\n",
            };

            Retcode_T rc = HTTPRestClient_Post(&HttpConfigInfo, &postInfo, 5000U);
            if (rc == RETCODE_OK)
            {
                printf("WIFI PUSH OK -> http://%s%s\r\n", NTFY_HOST, NtfyUrlBuf);
            }
            else
            {
                printf("WIFI PUSH FAIL: 0x%08X\r\n", (unsigned int)rc);
            }
        }
    }
}

static void SendWifiAlertPush(const char *titleHeader, const char *bodyText)
{
    if (!WifiReady || WifiPushQueue == NULL || titleHeader == NULL || bodyText == NULL)
    {
        return;
    }

    WifiPushMsg_T msg;
    memset(&msg, 0, sizeof(msg));
    strncpy(msg.titleHeader, titleHeader, sizeof(msg.titleHeader) - 1);
    strncpy(msg.bodyText, bodyText, sizeof(msg.bodyText) - 1);
    (void)xQueueSend(WifiPushQueue, &msg, 0);
}

static void SendWifiMotionPush(float tempC, int lux, int32_t deltaMg)
{
    char buf[96];
    int n = snprintf(
        buf,
        sizeof(buf),
        "Bosch XDK bewegt! (%ld mg) | %.1f C | %d lx",
        (long)deltaMg,
        tempC,
        lux
    );
    if (n > 0)
    {
        SendWifiAlertPush("Title: Bosch XDK Bewegungsalarm\r\n", buf);
    }
}

static void SendWifiNoisePush(int mv)
{
    char buf[96];
    int n = snprintf(
        buf,
        sizeof(buf),
        "Lautes Geraeusch am Bosch XDK! (%d mV)",
        mv
    );
    if (n > 0)
    {
        SendWifiAlertPush("Title: Bosch XDK Geraeusch-Alarm\r\n", buf);
    }
}

static void SendWifiLightPush(bool turnedOn, int lux)
{
    char buf[96];
    int n = snprintf(
        buf,
        sizeof(buf),
        turnedOn ? "Licht wurde EINGESCHALTET (%d lx)" : "Licht wurde AUSGESCHALTET (%d lx)",
        lux
    );
    if (n > 0)
    {
        SendWifiAlertPush(
            turnedOn ? "Title: Bosch XDK Licht AN\r\n" : "Title: Bosch XDK Licht AUS\r\n",
            buf
        );
    }
}
#endif

/* --------------------------------------------------------------------------
 * Custom iOS-compliant GATT Service (with real 0x2902 CCCD on TX!)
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

static AttInstantiatedAttribute TxCccdAttr;
static U8 TxCccdMem[16] = { 0 };

static void EnqueueBlePacket(const char *msg);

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

    if (strncmp(cmd, "M:1", 3) == 0)
    {
        MotionAlarmArmed = true;
        printf("Motion Alarm ARMED\r\n");
    }
    else if (strncmp(cmd, "M:0", 3) == 0)
    {
        MotionAlarmArmed = false;
        printf("Motion Alarm DISARMED\r\n");
    }
    else if (strncmp(cmd, "S:", 2) == 0)
    {
        int val = atoi(cmd + 2);
        if (val >= 60 && val <= 1800)
        {
            MotionThresholdMg = val;
            printf("Motion Threshold set to %ld mg\r\n", (long)MotionThresholdMg);
        }
    }
    else if (strncmp(cmd, "N:", 2) == 0)
    {
        int en = -1, mv = -1;
        if (sscanf(cmd + 2, "%d,%d", &en, &mv) == 2)
        {
            NoiseAlarmEnabled = (en != 0);
            if (mv >= 40 && mv <= 600) { NoiseThresholdMv = mv; }
            printf("Noise Alarm: %s (%ld mV)\r\n", NoiseAlarmEnabled ? "ON" : "OFF", (long)NoiseThresholdMv);
        }
    }
    else if (strncmp(cmd, "C:", 2) == 0)
    {
        int mode = -1, lx = -1;
        if (sscanf(cmd + 2, "%d,%d", &mode, &lx) == 2)
        {
            if (mode >= 0 && mode <= 3) { LightAlarmMode = (uint8_t)mode; }
            if (lx >= 10 && lx <= 2000) { LightThresholdLux = lx; }
            printf("Light Alarm: mode=%u (%ld lx)\r\n", (unsigned)LightAlarmMode, (long)LightThresholdLux);
        }
    }
    else if (strncmp(cmd, "K:", 2) == 0)
    {
        int a1 = -1, a2 = -1, a3 = -1, a4 = -1, a5 = -1, a6 = -1;
        int parsed = sscanf(cmd + 2, "%d,%d,%d,%d,%d,%d", &a1, &a2, &a3, &a4, &a5, &a6);
        if (parsed == 6)
        {
            if (a1 >= 0 && a1 <= 7) { Btn1ShortAction = (uint8_t)a1; }
            if (a2 >= 0 && a2 <= 7) { Btn1DoubleAction = (uint8_t)a2; }
            if (a3 >= 0 && a3 <= 7) { Btn1LongAction = (uint8_t)a3; }
            if (a4 >= 0 && a4 <= 7) { Btn2ShortAction = (uint8_t)a4; }
            if (a5 >= 0 && a5 <= 7) { Btn2DoubleAction = (uint8_t)a5; }
            if (a6 >= 0 && a6 <= 7) { Btn2LongAction = (uint8_t)a6; }
            printf("Button Gestures: B1(%u,%u,%u) B2(%u,%u,%u)\r\n",
                (unsigned)Btn1ShortAction, (unsigned)Btn1DoubleAction, (unsigned)Btn1LongAction,
                (unsigned)Btn2ShortAction, (unsigned)Btn2DoubleAction, (unsigned)Btn2LongAction);
        }
    }
    else if (strncmp(cmd, "L:OK", 4) == 0)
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
        char stateBuf[16];
        snprintf(stateBuf, sizeof(stateBuf), "A:%d,%d,%d",
            MotionAlarmArmed ? 1 : 0,
            NoiseAlarmEnabled ? 1 : 0,
            LightAlarmMode != 0 ? 1 : 0);
        EnqueueBlePacket(stateBuf);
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
    if (msg == NULL || !BLE_IsConnected())
    {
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

static void EnqueueAlarmStatePacket(void)
{
    char stateBuf[16];
    snprintf(stateBuf, sizeof(stateBuf), "A:%d,%d,%d",
        MotionAlarmArmed ? 1 : 0,
        NoiseAlarmEnabled ? 1 : 0,
        LightAlarmMode != 0 ? 1 : 0);
    EnqueueBlePacket(stateBuf);
}

static void ApplyButtonAlarmAction(uint8_t action)
{
    if (action == 0)
    {
        return;
    }
    else if (action == 1)
    {
        MotionAlarmArmed = true;
        AlarmLedFeedback = 1U;
    }
    else if (action == 2)
    {
        MotionAlarmArmed = false;
        AlarmLedFeedback = 2U;
    }
    else if (action == 3)
    {
        MotionAlarmArmed = !MotionAlarmArmed;
        AlarmLedFeedback = MotionAlarmArmed ? 1U : 2U;
    }
    else if (action == 4)
    {
        NoiseAlarmEnabled = !NoiseAlarmEnabled;
        AlarmLedFeedback = NoiseAlarmEnabled ? 3U : 2U;
    }
    else if (action == 5)
    {
        LightAlarmMode = (LightAlarmMode == 0) ? 3U : 0U;
        AlarmLedFeedback = (LightAlarmMode != 0) ? 3U : 2U;
    }
    else if (action == 6)
    {
        MotionAlarmArmed = true;
        NoiseAlarmEnabled = true;
        if (LightAlarmMode == 0) { LightAlarmMode = 3U; }
        AlarmLedFeedback = 1U;
    }
    else if (action == 7)
    {
        MotionAlarmArmed = false;
        NoiseAlarmEnabled = false;
        LightAlarmMode = 0U;
        AlarmLedFeedback = 2U;
    }

    EnqueueAlarmStatePacket();
    printf("Button Gesture -> M=%d N=%d L=%d\r\n",
        MotionAlarmArmed ? 1 : 0,
        NoiseAlarmEnabled ? 1 : 0,
        LightAlarmMode != 0 ? 1 : 0);
}

static void Button1Callback(ButtonEvent_T buttonEvent)
{
    TickType_t now = xTaskGetTickCount();
    if (buttonEvent == BUTTON_EVENT_PRESSED)
    {
        Button1PressedAt = now;
        (void)LED_On(LED_INBUILT_ORANGE);
    }
    else if (buttonEvent == BUTTON_EVENT_RELEASED)
    {
        (void)LED_Off(LED_INBUILT_ORANGE);
        uint32_t heldMs = (uint32_t)((now - Button1PressedAt) * portTICK_PERIOD_MS);
        if (heldMs >= BUTTON_LONG_PRESS_MS)
        {
            Button1SinglePending = false;
            ApplyButtonAlarmAction(Btn1LongAction);
            EnqueueBlePacket("E:B1L");
        }
        else if (Button1SinglePending &&
                 ((uint32_t)((now - Button1ReleasedAt) * portTICK_PERIOD_MS) <= DOUBLE_CLICK_WINDOW_MS))
        {
            Button1SinglePending = false;
            ApplyButtonAlarmAction(Btn1DoubleAction);
            EnqueueBlePacket("E:B1D");
        }
        else
        {
            Button1SinglePending = true;
            Button1ReleasedAt = now;
        }
    }
}

static void Button2Callback(ButtonEvent_T buttonEvent)
{
    TickType_t now = xTaskGetTickCount();
    if (buttonEvent == BUTTON_EVENT_PRESSED)
    {
        Button2PressedAt = now;
        (void)LED_On(LED_INBUILT_YELLOW);
    }
    else if (buttonEvent == BUTTON_EVENT_RELEASED)
    {
        (void)LED_Off(LED_INBUILT_YELLOW);
        uint32_t heldMs = (uint32_t)((now - Button2PressedAt) * portTICK_PERIOD_MS);
        if (heldMs >= BUTTON_LONG_PRESS_MS)
        {
            Button2SinglePending = false;
            ApplyButtonAlarmAction(Btn2LongAction);
            EnqueueBlePacket("E:B2L");
        }
        else if (Button2SinglePending &&
                 ((uint32_t)((now - Button2ReleasedAt) * portTICK_PERIOD_MS) <= DOUBLE_CLICK_WINDOW_MS))
        {
            Button2SinglePending = false;
            ApplyButtonAlarmAction(Btn2DoubleAction);
            EnqueueBlePacket("E:B2D");
        }
        else
        {
            Button2SinglePending = true;
            Button2ReleasedAt = now;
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
        .SoftwareRevision = (uint8_t *)"2.2.0",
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
        .Pressure = true,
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

    int32_t prevAx = 0, prevAy = 0, prevAz = 1000;
    bool firstAccel = true;
    bool firstLight = true;
    bool lightIsOn = false;
    int32_t peakDeltaMg = 0;
    int peakNoiseMv = 0;
    uint32_t elapsedTelemetryMs = LIVE_TELEMETRY_MS;
    BleTxMsg_T txMsg;

    printf("XDK Live & Motion Alarm Task started\r\n");

    for (;;)
    {
        TickType_t now = xTaskGetTickCount();

        /* Resolve pending single clicks once double-click window expires */
        if (Button1SinglePending &&
            ((uint32_t)((now - Button1ReleasedAt) * portTICK_PERIOD_MS) > DOUBLE_CLICK_WINDOW_MS))
        {
            Button1SinglePending = false;
            ApplyButtonAlarmAction(Btn1ShortAction);
            EnqueueBlePacket("E:B1S");
        }
        if (Button2SinglePending &&
            ((uint32_t)((now - Button2ReleasedAt) * portTICK_PERIOD_MS) > DOUBLE_CLICK_WINDOW_MS))
        {
            Button2SinglePending = false;
            ApplyButtonAlarmAction(Btn2ShortAction);
            EnqueueBlePacket("E:B2S");
        }

        if (BlinkOkPending)
        {
            BlinkOkPending = false;
            (void)LED_On(LED_INBUILT_YELLOW);
            (void)LED_On(LED_INBUILT_ORANGE);
            vTaskDelay(pdMS_TO_TICKS(150));
            (void)LED_Off(LED_INBUILT_YELLOW);
            (void)LED_Off(LED_INBUILT_ORANGE);
        }

        if (AlarmLedFeedback != 0)
        {
            uint8_t fb = AlarmLedFeedback;
            AlarmLedFeedback = 0;
            LED_T led = (fb == 1U) ? LED_INBUILT_RED : (fb == 3U ? LED_INBUILT_ORANGE : LED_INBUILT_YELLOW);
            for (int i = 0; i < 2; i++)
            {
                (void)LED_On(led);
                vTaskDelay(pdMS_TO_TICKS(110));
                (void)LED_Off(led);
                vTaskDelay(pdMS_TO_TICKS(80));
            }
        }

        while (xQueueReceive(BleTxQueue, &txMsg, 0) == pdTRUE)
        {
            SendBlePacketNow(txMsg.text);
        }

        now = xTaskGetTickCount();
        Sensor_Value_T sensorValue;
        memset(&sensorValue, 0, sizeof(sensorValue));

        float rmsVolt = 0.0f;
        if (NoiseSensor_ReadRmsValue(&rmsVolt, 10U) == RETCODE_OK)
        {
            int mv = (int)(rmsVolt * 1000.0f);
            if (mv > peakNoiseMv)
            {
                peakNoiseMv = mv;
            }
            uint32_t sinceClap = (uint32_t)((now - LastClapEventAt) * portTICK_PERIOD_MS);
            if (NoiseAlarmEnabled && mv >= NoiseThresholdMv && sinceClap >= NOISE_ALARM_COOLDOWN)
            {
                LastClapEventAt = now;
                printf("NOISE ALARM TRIGGERED! %d mV (thresh=%ld)\r\n", mv, (long)NoiseThresholdMv);
                (void)LED_On(LED_INBUILT_ORANGE);
                SendBlePacketNow("E:CLP");
#if WIFI_ENABLED
                SendWifiNoisePush(mv);
#endif
                vTaskDelay(pdMS_TO_TICKS(150));
                (void)LED_Off(LED_INBUILT_ORANGE);
            }
        }

        if (Sensor_GetData(&sensorValue) == RETCODE_OK)
        {
            int32_t ax = (int32_t)sensorValue.Accel.X;
            int32_t ay = (int32_t)sensorValue.Accel.Y;
            int32_t az = (int32_t)sensorValue.Accel.Z;

            int32_t delta = 0;
            if (!firstAccel)
            {
                int32_t dx = ax - prevAx;
                int32_t dy = ay - prevAy;
                int32_t dz = az - prevAz;
                delta = (int32_t)sqrt((double)(dx * dx + dy * dy + dz * dz));
            }
            firstAccel = false;
            prevAx = ax;
            prevAy = ay;
            prevAz = az;

            if (delta > peakDeltaMg)
            {
                peakDeltaMg = delta;
            }

            /* Motion Alarm check (detects lifting, tilting, moving, knocking) */
            uint32_t sinceAlarm = (uint32_t)((now - LastMotionAlarmAt) * portTICK_PERIOD_MS);
            if (MotionAlarmArmed && delta >= MotionThresholdMg && sinceAlarm >= MOTION_ALARM_COOLDOWN)
            {
                LastMotionAlarmAt = now;
                printf("MOTION ALARM TRIGGERED! delta=%ld mg (thresh=%ld)\r\n", (long)delta, (long)MotionThresholdMg);
                (void)LED_On(LED_INBUILT_RED);
                SendBlePacketNow("E:MOV");
#if WIFI_ENABLED
                SendWifiMotionPush(
                    ((float)sensorValue.Temp) / 1000.0f,
                    (int)(sensorValue.Light / 1000UL),
                    delta
                );
#endif
                vTaskDelay(pdMS_TO_TICKS(180));
                (void)LED_Off(LED_INBUILT_RED);
            }

            /* Light ON / OFF transition alarm with hysteresis */
            int curLux = (int)(sensorValue.Light / 1000UL);
            if (firstLight)
            {
                lightIsOn = (curLux >= LightThresholdLux);
                firstLight = false;
            }
            else if (LightAlarmMode != 0)
            {
                int32_t hyst = LightThresholdLux / 10;
                if (hyst < 8) { hyst = 8; }
                int32_t onThresh = LightThresholdLux + hyst;
                int32_t offThresh = LightThresholdLux - hyst;
                if (offThresh < 2) { offThresh = 2; }

                uint32_t sinceLight = (uint32_t)((now - LastLightAlarmAt) * portTICK_PERIOD_MS);
                if (!lightIsOn && curLux >= onThresh)
                {
                    lightIsOn = true;
                    if ((LightAlarmMode == 1U || LightAlarmMode == 3U) && sinceLight >= LIGHT_ALARM_COOLDOWN)
                    {
                        LastLightAlarmAt = now;
                        printf("LIGHT ON ALARM! %d lx (thresh=%ld)\r\n", curLux, (long)LightThresholdLux);
                        (void)LED_On(LED_INBUILT_YELLOW);
                        SendBlePacketNow("E:BRT");
#if WIFI_ENABLED
                        SendWifiLightPush(true, curLux);
#endif
                        vTaskDelay(pdMS_TO_TICKS(150));
                        (void)LED_Off(LED_INBUILT_YELLOW);
                    }
                }
                else if (lightIsOn && curLux <= offThresh)
                {
                    lightIsOn = false;
                    if ((LightAlarmMode == 2U || LightAlarmMode == 3U) && sinceLight >= LIGHT_ALARM_COOLDOWN)
                    {
                        LastLightAlarmAt = now;
                        printf("LIGHT OFF ALARM! %d lx (thresh=%ld)\r\n", curLux, (long)LightThresholdLux);
                        (void)LED_On(LED_INBUILT_YELLOW);
                        SendBlePacketNow("E:DRK");
#if WIFI_ENABLED
                        SendWifiLightPush(false, curLux);
#endif
                        vTaskDelay(pdMS_TO_TICKS(150));
                        (void)LED_Off(LED_INBUILT_YELLOW);
                    }
                }
            }

            /* Periodic full live telemetry over BLE */
            elapsedTelemetryMs += MOTION_POLL_INTERVAL_MS;
            if (SendTelemetryNow || elapsedTelemetryMs >= LIVE_TELEMETRY_MS)
            {
                SendTelemetryNow = false;
                elapsedTelemetryMs = 0;

                float tempC = ((float)sensorValue.Temp) / 1000.0f;
                int humPct = (int)sensorValue.RH;
                int lux = (int)(sensorValue.Light / 1000UL);
                int hPa = (int)(sensorValue.Pressure / 100UL);

                char payloadT[24];
                char payloadP[24];
                snprintf(payloadT, sizeof(payloadT), "T:%.1f,%d,%d", tempC, humPct, lux);
                snprintf(payloadP, sizeof(payloadP), "P:%d,%ld,%d", hPa, (long)peakDeltaMg, peakNoiseMv);

                SendBlePacketNow(payloadT);
                vTaskDelay(pdMS_TO_TICKS(40));
                SendBlePacketNow(payloadP);

                peakDeltaMg = 0;
                peakNoiseMv = 0;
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
    if (rc == RETCODE_OK) { rc = Button_Enable(); }
    if (rc == RETCODE_OK) { rc = Sensor_Enable(); }
    if (rc == RETCODE_OK) { rc = NoiseSensor_Enable(); }
    if (rc == RETCODE_OK) { rc = BLE_Enable(); }

#if WIFI_ENABLED
    if (rc == RETCODE_OK)
    {
        Retcode_T wrc = WLAN_Enable();
        if (wrc == RETCODE_OK) { wrc = ServalPAL_Enable(); }
        if (wrc == RETCODE_OK) { wrc = HTTPRestClient_Enable(); }
        if (wrc == RETCODE_OK)
        {
            WifiPushQueue = xQueueCreate(4U, sizeof(WifiPushMsg_T));
            if (WifiPushQueue != NULL)
            {
                (void)xTaskCreate(WifiPushTask, "WifiPushTask", 1024, NULL, 1, &WifiPushTaskHandle);
            }
            WifiReady = true;
            printf("WLAN + ntfy.sh Push READY!\r\n");
        }
        else
        {
            printf("WLAN Enable failed (BLE continues): 0x%08X\r\n", (unsigned int)wrc);
        }
    }
#endif

    if (rc == RETCODE_OK)
    {
        (void)LED_On(LED_INBUILT_ORANGE);
        vTaskDelay(pdMS_TO_TICKS(150));
        (void)LED_Off(LED_INBUILT_ORANGE);
        (void)LED_On(LED_INBUILT_YELLOW);
        vTaskDelay(pdMS_TO_TICKS(150));
        (void)LED_Off(LED_INBUILT_YELLOW);

        if (xTaskCreate(AppControllerFire, "XDKLiveTask", 1536, NULL, 2, &AppTaskHandle) != pdPASS)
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
    if (rc == RETCODE_OK) { rc = LED_Setup(); }
    if (rc == RETCODE_OK) { rc = Button_Setup(&ButtonSetup); }
    if (rc == RETCODE_OK) { rc = Sensor_Setup(&SensorSetup); }
    if (rc == RETCODE_OK) { rc = NoiseSensor_Setup(22050U); }
    if (rc == RETCODE_OK) { rc = BLE_Setup(&BleSetupInfo); }

#if WIFI_ENABLED
    if (rc == RETCODE_OK)
    {
        HttpSetupInfo.CmdProcessor = AppCmdProcessor;
        Retcode_T wrc = WLAN_Setup(&WLANSetupInfo);
        if (wrc == RETCODE_OK) { wrc = ServalPAL_Setup(AppCmdProcessor); }
        if (wrc == RETCODE_OK) { wrc = HTTPRestClient_Setup(&HttpSetupInfo); }
        if (wrc != RETCODE_OK)
        {
            printf("WLAN Setup failed (BLE continues): 0x%08X\r\n", (unsigned int)wrc);
        }
    }
#endif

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
