import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  DEFAULT_RULES,
  DEFAULT_SETTINGS,
  DEFAULT_THRESHOLDS,
} from './src/defaults';
import {
  requestNotificationPermission,
  sendLightAlarmNotification,
  sendLockscreenShortcutNotification,
  sendMotionAlarmNotification,
  sendNoiseAlarmNotification,
} from './src/services/notifications';
import {
  formatShortcutInput,
  runAppleShortcut,
  triggerWebhook,
} from './src/services/shortcuts';
import {
  encodeButtonAlarmCommand,
  encodeLightAlarmCommand,
  encodeNoiseAlarmCommand,
  ParsedXdkPacket,
  xdkBle,
} from './src/services/xdkBle';
import {
  loadAllData,
  resetAllData,
  saveLogs,
  saveRules,
  saveSettings,
} from './src/storage';
import { COLORS, getEventMeta } from './src/theme';
import {
  ActivityLogEntry,
  AppSettings,
  BleConnectionState,
  BleDiscoveredDevice,
  ButtonGestureKey,
  HardwareButtonAlarmAction,
  IoniconName,
  LastEventBanner,
  LightAlarmMode,
  LogCategory,
  SensorTelemetry,
  SensorThresholds,
  ShortcutRule,
  TabKey,
  XdkEventCode,
} from './src/types';
import { RemoteScreen } from './src/screens/RemoteScreen';
import { ActiveAlertBanner, SensorsScreen } from './src/screens/SensorsScreen';
import { ConnectScreen } from './src/screens/ConnectScreen';
import { LogScreen } from './src/screens/LogScreen';
import { SetupScreen } from './src/screens/SetupScreen';

const ALL_TABS: { key: TabKey; label: string; icon: IoniconName; activeIcon: IoniconName }[] = [
  { key: 'live', label: 'Live', icon: 'pulse-outline', activeIcon: 'pulse' },
  { key: 'remote', label: 'Kurzbefehle', icon: 'layers-outline', activeIcon: 'layers' },
  { key: 'connect', label: 'Verbinden', icon: 'bluetooth-outline', activeIcon: 'bluetooth' },
  { key: 'log', label: 'Log', icon: 'document-text-outline', activeIcon: 'document-text' },
  { key: 'setup', label: 'Setup', icon: 'settings-outline', activeIcon: 'settings' },
];

async function triggerHaptic(type: 'light' | 'medium' | 'error' = 'medium') {
  try {
    if (type === 'error') {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } else if (type === 'light') {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } else {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
  } catch {
    // ignore on unsupported platforms
  }
}

function MainApp() {
  const [hydrated, setHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('live');

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [rules, setRules] = useState<ShortcutRule[]>(DEFAULT_RULES);
  const [thresholds, setThresholds] = useState<SensorThresholds>(DEFAULT_THRESHOLDS);
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);

  const [connectionState, setConnectionState] = useState<BleConnectionState>('disconnected');
  const [connectedDeviceName, setConnectedDeviceName] = useState('XDK_REMOTE');
  const [discoveredDevices, setDiscoveredDevices] = useState<BleDiscoveredDevice[]>([]);
  const [bleError, setBleError] = useState<string | null>(null);
  const [lastEvent, setLastEvent] = useState<LastEventBanner | null>(null);
  const [activeAlert, setActiveAlert] = useState<ActiveAlertBanner | null>(null);

  const [telemetry, setTelemetry] = useState<SensorTelemetry>({
    temperatureC: null,
    humidityPct: null,
    pressureHpa: null,
    lightLux: null,
    accelDeltaMg: null,
    noiseMv: null,
    batteryPct: null,
    updatedAt: null,
  });

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const rulesRef = useRef(rules);
  rulesRef.current = rules;
  const thresholdsRef = useRef(thresholds);
  thresholdsRef.current = thresholds;
  const telemetryRef = useRef(telemetry);
  telemetryRef.current = telemetry;
  const connectionStateRef = useRef(connectionState);
  connectionStateRef.current = connectionState;

  const cooldownMapRef = useRef<Record<string, number>>({});
  const lastMotionNotifAtRef = useRef<number>(0);
  const lastNoiseNotifAtRef = useRef<number>(0);
  const lastLightNotifAtRef = useRef<number>(0);
  const lastXdkAlarmSyncAtRef = useRef<number>(0);
  const manualDisconnectRef = useRef<boolean>(false);
  const autoReconnectingRef = useRef<boolean>(false);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const debounceTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const tryAutoReconnectRef = useRef<() => Promise<void>>(async () => {});
  const appStateRef = useRef(AppState.currentState);

  const visibleTabs = useMemo(
    () =>
      ALL_TABS.filter((t) =>
        t.key === 'remote' ? settings.shortcutsFeatureEnabled : true
      ),
    [settings.shortcutsFeatureEnabled]
  );

  // If Shortcuts feature gets turned off while on remote tab, return to Live
  useEffect(() => {
    if (!settings.shortcutsFeatureEnabled && activeTab === 'remote') {
      setActiveTab('live');
    }
  }, [settings.shortcutsFeatureEnabled, activeTab]);

  useEffect(() => {
    void requestNotificationPermission();
    const stateSub = AppState.addEventListener('change', (nextState) => {
      appStateRef.current = nextState;
    });
    const notifSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as
        | { shortcutName?: string; inputText?: string }
        | undefined;
      if (data?.shortcutName && settingsRef.current.shortcutsFeatureEnabled) {
        void runAppleShortcut(data.shortcutName, data.inputText);
      }
    });
    return () => {
      stateSub.remove();
      notifSub.remove();
    };
  }, []);

  const appendLog = useCallback(
    (category: LogCategory, title: string, detail: string, success: boolean) => {
      const entry: ActivityLogEntry = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        category: success ? category : 'error',
        title,
        detail,
        success,
      };
      setLogs((prev) => {
        const next = [entry, ...prev].slice(0, 200);
        void saveLogs(next);
        return next;
      });
    },
    []
  );

  const executeRule = useCallback(
    async (rule: ShortcutRule, isManualTest: boolean) => {
      const now = Date.now();
      if (!isManualTest && rule.cooldownSeconds > 0) {
        const lastTs = cooldownMapRef.current[rule.id] ?? 0;
        if (now - lastTs < rule.cooldownSeconds * 1000) {
          return;
        }
      }
      cooldownMapRef.current[rule.id] = now;

      if (rule.haptic) void triggerHaptic('medium');

      const formattedInput = formatShortcutInput(
        rule.inputText,
        rule.eventCode,
        telemetryRef.current
      );

      const mode = rule.actionMode ?? 'shortcut';
      const wantsWebhook = mode === 'webhook' || mode === 'both';
      const wantsShortcut = mode === 'shortcut' || mode === 'both';

      setLastEvent({
        eventCode: rule.eventCode,
        label: rule.label,
        shortcutName:
          mode === 'webhook'
            ? rule.webhookUrl || 'HTTP-Webhook'
            : rule.shortcutName || 'Kurzbefehl',
        color: rule.color,
        triggeredAt: now,
      });

      let anySuccess = false;

      if (wantsWebhook && rule.webhookUrl?.trim()) {
        const whRes = await triggerWebhook(
          rule.webhookUrl,
          rule.webhookMethod ?? 'GET',
          rule.webhookBody,
          rule.eventCode,
          telemetryRef.current
        );
        if (whRes.ok) {
          anySuccess = true;
          appendLog(
            'webhook',
            `Webhook OK (${whRes.status ?? 200})`,
            `${rule.webhookMethod ?? 'GET'} ${rule.webhookUrl}`,
            true
          );
        } else {
          appendLog(
            'error',
            'Webhook fehlgeschlagen',
            whRes.error || 'Unbekannter Fehler',
            false
          );
          if (isManualTest && !wantsShortcut) {
            Alert.alert('Webhook fehlgeschlagen', whRes.error || 'Unbekannter Fehler');
          }
        }
      }

      if (wantsShortcut && rule.shortcutName.trim()) {
        const isForeground = isManualTest || appStateRef.current === 'active';
        if (isForeground) {
          const res = await runAppleShortcut(rule.shortcutName, formattedInput);
          if (res.ok) {
            anySuccess = true;
            appendLog(
              'shortcut',
              `Kurzbefehl: ${rule.shortcutName}`,
              `${isManualTest ? 'Manueller Test' : `XDK Event ${rule.eventCode}`}${
                formattedInput ? ` • Input: "${formattedInput}"` : ''
              }`,
              true
            );
          } else {
            if (rule.haptic) void triggerHaptic('error');
            appendLog(
              'error',
              `Kurzbefehl fehlgeschlagen: ${rule.shortcutName}`,
              res.error || 'Unbekannter Fehler',
              false
            );
            if (isManualTest) {
              Alert.alert(
                'Kurzbefehl konnte nicht geöffnet werden',
                res.error || 'Unbekannter Fehler'
              );
            }
          }
        } else {
          anySuccess = true;
          await sendLockscreenShortcutNotification(
            rule.label,
            rule.shortcutName,
            formattedInput
          );
          appendLog(
            'shortcut',
            `Sperrbildschirm-Mitteilung: ${rule.shortcutName}`,
            `Hintergrund-Event ${rule.eventCode} → Tippen startet Kurzbefehl`,
            true
          );
        }
      }

      if (anySuccess && rule.ledAck && connectionStateRef.current === 'connected') {
        try {
          await xdkBle.sendCommand('L:OK');
        } catch {
          // ignore LED ack failure
        }
      }
    },
    [appendLog]
  );

  const handleIncomingEvent = useCallback(
    (code: XdkEventCode, sourceLabel: string) => {
      const meta = getEventMeta(code);
      const logCat: LogCategory = meta.category === 'button' ? 'button' : 'sensor';
      appendLog(logCat, `XDK Event: ${meta.title}`, `${sourceLabel} (${code})`, true);

      const now = Date.now();
      const timeStr = new Date(now).toLocaleTimeString('de-DE');

      // 1. Motion Alarm handling
      if (
        (code === 'MOV' || code === 'SHK' || code === 'TAP') &&
        settingsRef.current.motionAlarmEnabled
      ) {
        setActiveAlert({
          title: 'Bewegung am XDK erkannt!',
          subtitle: `Ausgelöst um ${timeStr}`,
          color: COLORS.danger,
          icon: 'warning',
        });
        void triggerHaptic('error');
        if (
          settingsRef.current.motionNotifyOnPhone &&
          now - lastMotionNotifAtRef.current >= 4000
        ) {
          lastMotionNotifAtRef.current = now;
          const t = telemetryRef.current;
          const extra =
            t.temperatureC != null ? ` (${t.temperatureC.toFixed(1)} °C)` : '';
          void sendMotionAlarmNotification(
            `Bewegung am Bosch XDK 110 erkannt${extra}`
          );
        }
      }

      // 2. Loud Noise Alarm handling
      if (code === 'CLP' && settingsRef.current.noiseAlarmEnabled) {
        const mv = telemetryRef.current.noiseMv;
        setActiveAlert({
          title: 'Lautes Geräusch erkannt!',
          subtitle: `Ausgelöst um ${timeStr}${mv != null ? ` • ${Math.round(mv)} mV` : ''}`,
          color: COLORS.purple,
          icon: 'mic',
        });
        void triggerHaptic('error');
        if (
          settingsRef.current.motionNotifyOnPhone &&
          now - lastNoiseNotifAtRef.current >= 4000
        ) {
          lastNoiseNotifAtRef.current = now;
          void sendNoiseAlarmNotification(
            `Lautes Geräusch am Bosch XDK 110 erkannt${mv != null ? ` (${Math.round(mv)} mV)` : ''}`
          );
        }
      }

      // 3. Light ON / OFF Alarm handling
      if ((code === 'BRT' || code === 'DRK') && settingsRef.current.lightAlarmEnabled) {
        const turnedOn = code === 'BRT';
        const mode = settingsRef.current.lightAlarmMode ?? 'both';
        const allowed =
          mode === 'both' || (mode === 'on' && turnedOn) || (mode === 'off' && !turnedOn);
        if (allowed) {
          const lx = telemetryRef.current.lightLux;
          setActiveAlert({
            title: turnedOn ? 'Licht wurde eingeschaltet!' : 'Licht wurde ausgeschaltet!',
            subtitle: `Erkannt um ${timeStr}${lx != null ? ` • ${Math.round(lx)} lx` : ''}`,
            color: turnedOn ? COLORS.warning : COLORS.cyan,
            icon: turnedOn ? 'sunny' : 'moon',
          });
          void triggerHaptic('medium');
          if (
            settingsRef.current.motionNotifyOnPhone &&
            now - lastLightNotifAtRef.current >= 4000
          ) {
            lastLightNotifAtRef.current = now;
            void sendLightAlarmNotification(
              turnedOn,
              `${turnedOn ? 'Licht AN' : 'Licht AUS'} am XDK 110${lx != null ? ` (${Math.round(lx)} lx)` : ''}`
            );
          }
        }
      }

      // 4. Hardware Button gesture fallback (for Demo mode or before XDK sends A:m,n,l)
      if (
        code === 'B1S' ||
        code === 'B1D' ||
        code === 'B1L' ||
        code === 'B2S' ||
        code === 'B2D' ||
        code === 'B2L'
      ) {
        const recentXdkSync = now - lastXdkAlarmSyncAtRef.current < 800;
        if (!recentXdkSync) {
          const s = settingsRef.current;
          const gestureMap: Record<string, HardwareButtonAlarmAction | undefined> = {
            B1S: s.button1ShortAction,
            B1D: s.button1DoubleAction,
            B1L: s.button1LongAction,
            B2S: s.button2ShortAction,
            B2D: s.button2DoubleAction,
            B2L: s.button2LongAction,
          };
          const action = gestureMap[code] ?? 'none';
          if (action !== 'none') {
            let nextM = s.motionAlarmEnabled;
            let nextN = s.noiseAlarmEnabled;
            let nextL = s.lightAlarmEnabled;
            if (action === 'arm') nextM = true;
            else if (action === 'disarm') nextM = false;
            else if (action === 'toggle') nextM = !nextM;
            else if (action === 'toggle_noise') nextN = !nextN;
            else if (action === 'toggle_light') nextL = !nextL;
            else if (action === 'arm_all') {
              nextM = true;
              nextN = true;
              nextL = true;
            } else if (action === 'disarm_all') {
              nextM = false;
              nextN = false;
              nextL = false;
            }

            setSettings((prev) => {
              const next = {
                ...prev,
                motionAlarmEnabled: nextM,
                noiseAlarmEnabled: nextN,
                lightAlarmEnabled: nextL,
              };
              void saveSettings(next);
              return next;
            });
            void triggerHaptic('medium');
          }
        }
      }

      // Shortcuts/Webhooks only run when the user enabled the Shortcuts feature in Setup
      if (
        !settingsRef.current.shortcutsFeatureEnabled ||
        !settingsRef.current.globalShortcutEnabled
      ) {
        return;
      }

      const matching = rulesRef.current.filter((r) => {
        if (!r.enabled || r.eventCode !== code) return false;
        const m = r.actionMode ?? 'shortcut';
        const hasShortcut = r.shortcutName.trim().length > 0;
        const hasWebhook = Boolean(r.webhookUrl?.trim());
        if (m === 'webhook') return hasWebhook;
        if (m === 'both') return hasShortcut || hasWebhook;
        return hasShortcut;
      });

      for (const rule of matching) {
        void executeRule(rule, false);
      }
    },
    [appendLog, executeRule]
  );

  const handlePacket = useCallback(
    (packet: ParsedXdkPacket) => {
      if (packet.kind === 'event') {
        handleIncomingEvent(packet.code, 'BLE');
        return;
      }

      if (packet.kind === 'telemetry') {
        setTelemetry((prev) => {
          const next: SensorTelemetry = { ...prev, ...packet.patch };
          telemetryRef.current = next;
          return next;
        });
        return;
      }

      if (packet.kind === 'battery') {
        setTelemetry((prev) => ({
          ...prev,
          batteryPct: packet.batteryPct,
          updatedAt: new Date().toISOString(),
        }));
        return;
      }

      if (packet.kind === 'alarmState') {
        lastXdkAlarmSyncAtRef.current = Date.now();
        const prev = settingsRef.current;
        const nextM = packet.motionArmed;
        const nextN = packet.noiseArmed ?? prev.noiseAlarmEnabled;
        const nextL = packet.lightArmed ?? prev.lightAlarmEnabled;
        if (
          prev.motionAlarmEnabled !== nextM ||
          prev.noiseAlarmEnabled !== nextN ||
          prev.lightAlarmEnabled !== nextL
        ) {
          setSettings((cur) => {
            const next = {
              ...cur,
              motionAlarmEnabled: nextM,
              noiseAlarmEnabled: nextN,
              lightAlarmEnabled: nextL,
            };
            void saveSettings(next);
            return next;
          });
          void triggerHaptic('medium');
          appendLog(
            'button',
            'Alarm-Status per XDK-Taste geändert',
            `Bewegung: ${nextM ? 'AN' : 'AUS'} • Geräusch: ${nextN ? 'AN' : 'AUS'} • Licht: ${
              nextL ? 'AN' : 'AUS'
            }`,
            true
          );
        }
      }
    },
    [appendLog, handleIncomingEvent]
  );

  const syncAlarmConfigToXdk = useCallback(async (s: AppSettings) => {
    if (connectionStateRef.current !== 'connected') return;
    try {
      await xdkBle.sendCommand(s.motionAlarmEnabled ? 'M:1' : 'M:0');
      await new Promise((r) => setTimeout(r, 120));
      await xdkBle.sendCommand(`S:${Math.round(s.motionSensitivityMg)}`);
      await new Promise((r) => setTimeout(r, 120));
      await xdkBle.sendCommand(
        encodeNoiseAlarmCommand(Boolean(s.noiseAlarmEnabled), s.noiseThresholdMv ?? 140)
      );
      await new Promise((r) => setTimeout(r, 120));
      await xdkBle.sendCommand(
        encodeLightAlarmCommand(
          Boolean(s.lightAlarmEnabled),
          s.lightAlarmMode ?? 'both',
          s.lightThresholdLux ?? 80
        )
      );
      await new Promise((r) => setTimeout(r, 120));
      await xdkBle.sendCommand(encodeButtonAlarmCommand(s));
    } catch {
      // ignore sync errors
    }
  }, []);

  const connectToDevice = useCallback(
    async (deviceId: string, fallbackName: string, isAuto = false): Promise<boolean> => {
      manualDisconnectRef.current = false;
      setBleError(null);
      setConnectionState('connecting');
      connectionStateRef.current = 'connecting';
      try {
        const res = await xdkBle.connect(
          deviceId,
          handlePacket,
          () => {
            setConnectionState('disconnected');
            connectionStateRef.current = 'disconnected';
            appendLog('ble', 'XDK getrennt', 'Bluetooth-Verbindung wurde beendet.', true);
            if (!manualDisconnectRef.current && settingsRef.current.autoReconnect) {
              if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
              reconnectTimerRef.current = setTimeout(() => {
                void tryAutoReconnectRef.current();
              }, 2200);
            }
          },
          (debugMsg, isErr) => {
            appendLog(
              isErr ? 'error' : 'ble',
              isErr ? 'BLE Hinweis' : 'BLE Notify',
              debugMsg,
              !isErr
            );
          }
        );
        setConnectedDeviceName(res.name || fallbackName);
        setConnectionState('connected');
        connectionStateRef.current = 'connected';
        setSettings((prev) => {
          const next = {
            ...prev,
            demoMode: false,
            lastDeviceId: res.id,
            lastDeviceName: res.name || fallbackName,
          };
          void saveSettings(next);
          return next;
        });
        appendLog('ble', `Verbunden: ${res.name}`, `BLE ID: ${res.id}`, true);
        // Sync all alarm states, thresholds & button gesture mappings & request fresh sensors
        await syncAlarmConfigToXdk(settingsRef.current);
        try {
          await xdkBle.sendCommand('PING');
        } catch {
          // ignore
        }
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Verbindung fehlgeschlagen';
        if (!isAuto) {
          setBleError(msg);
          appendLog('error', 'BLE-Verbindung fehlgeschlagen', msg, false);
        }
        setConnectionState('disconnected');
        connectionStateRef.current = 'disconnected';
        return false;
      }
    },
    [appendLog, handlePacket, syncAlarmConfigToXdk]
  );

  const tryAutoReconnect = useCallback(async () => {
    const s = settingsRef.current;
    if (
      s.demoMode ||
      !s.autoReconnect ||
      manualDisconnectRef.current ||
      autoReconnectingRef.current ||
      connectionStateRef.current === 'connected' ||
      connectionStateRef.current === 'connecting'
    ) {
      return;
    }

    autoReconnectingRef.current = true;
    try {
      await xdkBle.waitForPoweredOn(6000);

      // 1. Direct reconnect to last known device ID
      if (s.lastDeviceId) {
        const directOk = await connectToDevice(
          s.lastDeviceId,
          s.lastDeviceName || 'XDK_REMOTE',
          true
        );
        if (directOk) return;
      }

      // 2. Fallback: quick BLE scan to rediscover XDK_REMOTE automatically
      if (
        manualDisconnectRef.current ||
        (connectionStateRef.current as BleConnectionState) === 'connected'
      ) {
        return;
      }
      setConnectionState('scanning');
      connectionStateRef.current = 'scanning';
      const found = await xdkBle.findXdkDevice(
        s.lastDeviceId || undefined,
        s.lastDeviceName || 'XDK_REMOTE',
        8000
      );
      if (found && !manualDisconnectRef.current) {
        await connectToDevice(found.id, found.name, true);
      } else if (connectionStateRef.current === 'scanning') {
        setConnectionState('disconnected');
        connectionStateRef.current = 'disconnected';
      }
    } catch {
      if ((connectionStateRef.current as BleConnectionState) !== 'connected') {
        setConnectionState('disconnected');
        connectionStateRef.current = 'disconnected';
      }
    } finally {
      autoReconnectingRef.current = false;
    }
  }, [connectToDevice]);

  tryAutoReconnectRef.current = tryAutoReconnect;

  useEffect(() => {
    let mounted = true;
    (async () => {
      const data = await loadAllData();
      if (!mounted) return;
      setSettings(data.settings);
      setRules(data.rules);
      setThresholds(data.thresholds);
      setLogs(data.logs);
      setConnectedDeviceName(data.settings.lastDeviceName || 'XDK_REMOTE');
      settingsRef.current = data.settings;
      rulesRef.current = data.rules;
      thresholdsRef.current = data.thresholds;
      setHydrated(true);

      if (!data.settings.demoMode && data.settings.autoReconnect) {
        void tryAutoReconnect();
      }
    })();

    return () => {
      mounted = false;
      xdkBle.stopScan();
      void xdkBle.disconnect();
    };
  }, [tryAutoReconnect]);

  // Also auto-reconnect whenever the user brings the app back to the foreground
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && hydrated) {
        void tryAutoReconnect();
      }
    });
    return () => sub.remove();
  }, [hydrated, tryAutoReconnect]);

  const handleStartScan = useCallback(() => {
    setBleError(null);
    setDiscoveredDevices([]);
    setConnectionState('scanning');
    xdkBle.startScan(
      (dev) => {
        setDiscoveredDevices((prev) => {
          const exists = prev.some((d) => d.id === dev.id);
          if (exists) {
            return prev.map((d) => (d.id === dev.id ? dev : d));
          }
          return [...prev, dev];
        });
      },
      (errMsg) => {
        setBleError(errMsg);
        setConnectionState('disconnected');
        appendLog('error', 'BLE-Scan Fehler', errMsg, false);
      }
    );
  }, [appendLog]);

  const handleStopScan = useCallback(() => {
    xdkBle.stopScan();
    setConnectionState('disconnected');
  }, []);

  const handleDisconnect = useCallback(async () => {
    manualDisconnectRef.current = true;
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    await xdkBle.disconnect();
    setConnectionState('disconnected');
    connectionStateRef.current = 'disconnected';
  }, []);

  const handleSendXdkCommand = useCallback(
    async (cmd: string, label: string, silentError = false) => {
      if (settingsRef.current.demoMode && connectionStateRef.current !== 'connected') {
        void triggerHaptic('light');
        if (cmd === 'PING') {
          setTelemetry({
            temperatureC: Number((21.8 + Math.random() * 4).toFixed(1)),
            humidityPct: Math.round(42 + Math.random() * 18),
            pressureHpa: Math.round(1008 + Math.random() * 14),
            lightLux: Math.round(40 + Math.random() * 380),
            accelDeltaMg: Math.round(Math.random() * 90),
            noiseMv: Math.round(12 + Math.random() * 60),
            batteryPct: 88,
            updatedAt: new Date().toISOString(),
          });
        }
        appendLog('ble', `Demo: ${label}`, `Befehl "${cmd}" simuliert`, true);
        return;
      }

      try {
        await xdkBle.sendCommand(cmd);
        void triggerHaptic('light');
        appendLog('ble', `XDK Befehl: ${label}`, `Gesendet: "${cmd}"`, true);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Senden fehlgeschlagen';
        appendLog('error', 'XDK Befehl fehlgeschlagen', msg, false);
        if (!silentError) {
          Alert.alert('Nicht verbunden', msg);
        }
      }
    },
    [appendLog]
  );

  const scheduleDebouncedCommand = useCallback(
    (key: string, cmd: string, label: string, delayMs = 260) => {
      const existing = debounceTimersRef.current[key];
      if (existing) clearTimeout(existing);
      debounceTimersRef.current[key] = setTimeout(() => {
        delete debounceTimersRef.current[key];
        if (connectionStateRef.current === 'connected') {
          void handleSendXdkCommand(cmd, label, true);
        }
      }, delayMs);
    },
    [handleSendXdkCommand]
  );

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      void saveSettings(next);
      return next;
    });
  }, []);

  const handleToggleMotionAlarm = useCallback(
    (enabled: boolean) => {
      handleUpdateSettings({ motionAlarmEnabled: enabled });
      if (connectionStateRef.current === 'connected') {
        void handleSendXdkCommand(
          enabled ? 'M:1' : 'M:0',
          enabled ? 'Bewegungsalarm scharf' : 'Bewegungsalarm aus',
          true
        );
      }
    },
    [handleSendXdkCommand, handleUpdateSettings]
  );

  const handleChangeSensitivity = useCallback(
    (mg: number) => {
      handleUpdateSettings({ motionSensitivityMg: mg });
      scheduleDebouncedCommand('motion_sens', `S:${mg}`, `Empfindlichkeit ${mg} mg`);
    },
    [handleUpdateSettings, scheduleDebouncedCommand]
  );

  const handleToggleNoiseAlarm = useCallback(
    (enabled: boolean) => {
      const mv = settingsRef.current.noiseThresholdMv ?? 140;
      handleUpdateSettings({ noiseAlarmEnabled: enabled });
      if (connectionStateRef.current === 'connected') {
        void handleSendXdkCommand(
          encodeNoiseAlarmCommand(enabled, mv),
          enabled ? 'Geräusch-Alarm aktiv' : 'Geräusch-Alarm aus',
          true
        );
      }
    },
    [handleSendXdkCommand, handleUpdateSettings]
  );

  const handleChangeNoiseThreshold = useCallback(
    (mv: number) => {
      const enabled = Boolean(settingsRef.current.noiseAlarmEnabled);
      handleUpdateSettings({ noiseThresholdMv: mv });
      scheduleDebouncedCommand(
        'noise_thresh',
        encodeNoiseAlarmCommand(enabled, mv),
        `Geräusch-Schwelle ${mv} mV`
      );
    },
    [handleUpdateSettings, scheduleDebouncedCommand]
  );

  const handleToggleLightAlarm = useCallback(
    (enabled: boolean) => {
      const mode = settingsRef.current.lightAlarmMode ?? 'both';
      const lux = settingsRef.current.lightThresholdLux ?? 80;
      handleUpdateSettings({ lightAlarmEnabled: enabled });
      if (connectionStateRef.current === 'connected') {
        void handleSendXdkCommand(
          encodeLightAlarmCommand(enabled, mode, lux),
          enabled ? 'Licht-Alarm aktiv' : 'Licht-Alarm aus',
          true
        );
      }
    },
    [handleSendXdkCommand, handleUpdateSettings]
  );

  const handleChangeLightMode = useCallback(
    (mode: LightAlarmMode) => {
      const enabled = Boolean(settingsRef.current.lightAlarmEnabled);
      const lux = settingsRef.current.lightThresholdLux ?? 80;
      handleUpdateSettings({ lightAlarmMode: mode });
      if (connectionStateRef.current === 'connected') {
        void handleSendXdkCommand(
          encodeLightAlarmCommand(enabled, mode, lux),
          `Licht-Alarm Modus: ${mode}`,
          true
        );
      }
    },
    [handleSendXdkCommand, handleUpdateSettings]
  );

  const handleChangeLightThreshold = useCallback(
    (lux: number) => {
      const enabled = Boolean(settingsRef.current.lightAlarmEnabled);
      const mode = settingsRef.current.lightAlarmMode ?? 'both';
      handleUpdateSettings({ lightThresholdLux: lux });
      scheduleDebouncedCommand(
        'light_thresh',
        encodeLightAlarmCommand(enabled, mode, lux),
        `Licht-Grenze ${lux} lx`
      );
    },
    [handleUpdateSettings, scheduleDebouncedCommand]
  );

  const handleChangeButtonGestureAction = useCallback(
    (gestureKey: ButtonGestureKey, action: HardwareButtonAlarmAction) => {
      const nextSettings: AppSettings = {
        ...settingsRef.current,
        [gestureKey]: action,
      };
      handleUpdateSettings({ [gestureKey]: action });
      scheduleDebouncedCommand(
        'btn_gestures',
        encodeButtonAlarmCommand(nextSettings),
        `Tasten-Geste aktualisiert`,
        150
      );
    },
    [handleUpdateSettings, scheduleDebouncedCommand]
  );

  const handleSaveRules = useCallback((next: ShortcutRule[]) => {
    setRules(next);
    void saveRules(next);
  }, []);

  const handleClearLogs = useCallback(() => {
    setLogs([]);
    void saveLogs([]);
  }, []);

  const handleResetDefaults = useCallback(async () => {
    await xdkBle.disconnect();
    await resetAllData();
    setConnectionState('disconnected');
    setSettings(DEFAULT_SETTINGS);
    setRules(DEFAULT_RULES);
    setThresholds(DEFAULT_THRESHOLDS);
    setLogs([]);
    setLastEvent(null);
    setActiveAlert(null);
  }, []);

  if (!hydrated) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <StatusBar style="light" />
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>XDK Monitor wird geladen…</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <StatusBar style="light" />

      {/* Top Header */}
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          <View style={styles.brandIcon}>
            <Ionicons name="hardware-chip" size={18} color={COLORS.primary} />
          </View>
          <View>
            <Text style={styles.brandTitle}>XDK Live & Alarm</Text>
            <Text style={styles.brandSub}>
              {settings.demoMode
                ? 'Demo-Modus'
                : connectionState === 'connected'
                ? `BLE: ${connectedDeviceName}`
                : 'Bosch XDK 110 • Getrennt'}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.statusDotPill,
            {
              backgroundColor:
                connectionState === 'connected'
                  ? COLORS.successSoft
                  : settings.demoMode
                  ? COLORS.warningSoft
                  : COLORS.surfaceAlt,
            },
          ]}
        >
          <View
            style={[
              styles.statusDot,
              {
                backgroundColor:
                  connectionState === 'connected'
                    ? COLORS.success
                    : settings.demoMode
                    ? COLORS.warning
                    : COLORS.textMuted,
              },
            ]}
          />
          <Text style={styles.statusDotText}>
            {connectionState === 'connected'
              ? 'Live'
              : settings.demoMode
              ? 'Demo'
              : 'Offline'}
          </Text>
        </View>
      </View>

      {/* Active Screen */}
      <View style={styles.content}>
        {activeTab === 'live' && (
          <SensorsScreen
            settings={settings}
            connectionState={connectionState}
            connectedDeviceName={connectedDeviceName}
            telemetry={telemetry}
            activeAlert={activeAlert}
            onToggleMotionAlarm={handleToggleMotionAlarm}
            onToggleMotionNotify={(v) => handleUpdateSettings({ motionNotifyOnPhone: v })}
            onChangeSensitivity={handleChangeSensitivity}
            onToggleNoiseAlarm={handleToggleNoiseAlarm}
            onChangeNoiseThreshold={handleChangeNoiseThreshold}
            onToggleLightAlarm={handleToggleLightAlarm}
            onChangeLightMode={handleChangeLightMode}
            onChangeLightThreshold={handleChangeLightThreshold}
            onChangeButtonGestureAction={handleChangeButtonGestureAction}
            onClearAlert={() => setActiveAlert(null)}
            onRequestPing={() => void handleSendXdkCommand('PING', 'Sensor-Ping')}
            onGoConnect={() => setActiveTab('connect')}
          />
        )}
        {activeTab === 'remote' && settings.shortcutsFeatureEnabled && (
          <RemoteScreen
            settings={settings}
            connectionState={connectionState}
            connectedDeviceName={connectedDeviceName}
            rules={rules}
            lastEvent={lastEvent}
            onSaveRules={handleSaveRules}
            onTestRule={(rule) => void executeRule(rule, true)}
            onToggleGlobal={(v) => handleUpdateSettings({ globalShortcutEnabled: v })}
            onGoConnect={() => setActiveTab('connect')}
          />
        )}
        {activeTab === 'connect' && (
          <ConnectScreen
            settings={settings}
            connectionState={connectionState}
            connectedDeviceName={connectedDeviceName}
            discoveredDevices={discoveredDevices}
            bleError={bleError}
            onStartScan={handleStartScan}
            onStopScan={handleStopScan}
            onConnectDevice={(dev) => void connectToDevice(dev.id, dev.name)}
            onDisconnect={() => void handleDisconnect()}
            onSendXdkCommand={(cmd, lbl) => void handleSendXdkCommand(cmd, lbl)}
            onUpdateSettings={handleUpdateSettings}
          />
        )}
        {activeTab === 'log' && (
          <LogScreen logs={logs} onClearLogs={handleClearLogs} />
        )}
        {activeTab === 'setup' && (
          <SetupScreen
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onResetDefaults={() => void handleResetDefaults()}
          />
        )}
      </View>

      {/* Bottom Tab Bar (4 tabs by default; 5th tab "Kurzbefehle" appears when enabled in Setup) */}
      <View style={styles.tabBar}>
        {visibleTabs.map((t) => {
          const active = activeTab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              onPress={() => {
                void triggerHaptic('light');
                setActiveTab(t.key);
              }}
              style={styles.tabItem}
              activeOpacity={0.75}
            >
              <Ionicons
                name={active ? t.activeIcon : t.icon}
                size={22}
                color={active ? COLORS.primary : COLORS.textMuted}
              />
              <Text
                style={[
                  styles.tabLabel,
                  active && { color: COLORS.primary, fontWeight: '700' },
                ]}
              >
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <MainApp />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  loadingScreen: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: { color: COLORS.textSecondary, fontSize: 14 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: { color: COLORS.text, fontSize: 16, fontWeight: '800' },
  brandSub: { color: COLORS.textMuted, fontSize: 11 },
  statusDotPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusDotText: { color: COLORS.text, fontSize: 11, fontWeight: '700' },
  content: { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 8,
    paddingBottom: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabLabel: { color: COLORS.textMuted, fontSize: 11, fontWeight: '600' },
});
