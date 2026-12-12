#include "XdkAppInfo.h"
#undef BCDS_MODULE_ID
#define BCDS_MODULE_ID XDK_APP_MODULE_ID_MAIN

#include <stdio.h>
#include "BCDS_Basics.h"
#include "XdkSystemStartup.h"
#include "BCDS_Assert.h"
#include "AppController.h"
#include "BCDS_CmdProcessor.h"
#include "FreeRTOS.h"
#include "task.h"

static CmdProcessor_T MainCmdProcessor;

int main(void)
{
    Retcode_T returnValue = systemStartup();
    if (RETCODE_OK == returnValue)
    {
        returnValue = CmdProcessor_Initialize(&MainCmdProcessor, (char *)"MainCmdProcessor", 2, 1024, 16);
    }
    if (RETCODE_OK == returnValue)
    {
        returnValue = CmdProcessor_Enqueue(&MainCmdProcessor, AppController_Init, &MainCmdProcessor, UINT32_C(0));
    }
    if (RETCODE_OK != returnValue)
    {
        printf("System Startup failed\r\n");
        assert(false);
    }
    vTaskStartScheduler();
    return 0;
}
