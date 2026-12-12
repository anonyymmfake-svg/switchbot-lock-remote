BCDS_BASE_DIR ?= C:/XDK-Workbench/XDK/SDK

export BCDS_SYSTEM_STARTUP_METHOD = DEFAULT_STARTUP
export BCDS_APP_NAME = XDKShortcutRemote
export BCDS_APP_DIR = $(CURDIR)
export BCDS_APP_SOURCE_DIR = $(BCDS_APP_DIR)/source

export BCDS_XDK_INCLUDES = \
	-I$(BCDS_APP_SOURCE_DIR)

export XDK_FEATURE_SET='ALL'

export BCDS_XDK_APP_SOURCE_FILES = \
	$(wildcard $(BCDS_APP_SOURCE_DIR)/*.c)

.PHONY: clean debug release flash_debug_bin flash_release_bin

clean:
	$(MAKE) -C $(BCDS_BASE_DIR)/xdk110/Common -f application.mk clean

debug:
	$(MAKE) -C $(BCDS_BASE_DIR)/xdk110/Common -f application.mk debug

release:
	$(MAKE) -C $(BCDS_BASE_DIR)/xdk110/Common -f application.mk release

flash_debug_bin:
	$(MAKE) -C $(BCDS_BASE_DIR)/xdk110/Common -f application.mk flash_debug_bin

flash_release_bin:
	$(MAKE) -C $(BCDS_BASE_DIR)/xdk110/Common -f application.mk flash_release_bin
