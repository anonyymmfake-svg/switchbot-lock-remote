# Bosch XDK-Workbench Makefile for XDK Shortcut Remote
export BCDS_APP_NAME = XDKShortcutRemote
export BCDS_APP_DIR = $(CURDIR)
export BCDS_APP_SOURCE_DIR = $(BCDS_APP_DIR)/source

export BCDS_APP_SOURCE_FILES = \
	$(BCDS_APP_SOURCE_DIR)/Main.c \
	$(BCDS_APP_SOURCE_DIR)/AppController.c

export BCDS_APP_INCLUDE_DIRS = \
	$(BCDS_APP_SOURCE_DIR)

# Path to XDK SDK inside XDK-Workbench
BCDS_BASE_DIR ?= ../../SDK
include $(BCDS_BASE_DIR)/xdk110/Common/application.mk
