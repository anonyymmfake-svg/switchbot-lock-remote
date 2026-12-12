import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  sendLockscreenShortcutNotification,
} from './src/services/notifications';
import {
  formatShortcutInput,
  runAppleShortcut,
  triggerWebhook,
} from './src/services/shortcuts';
import { ParsedXdkPacket, xdkBle } from './src/services/xdkBle';
import {
  loadAllData,
  resetAllData,
  saveLogs,
  saveRules,
  saveSettings,
  saveThresholds,
} from './src/storage';
import { COLORS, getEventMeta } from './src/theme';
import {
  ActivityLogEntry,
  AppSettings,
  BleConnectionState,
  BleDiscoveredDevice,
  IoniconName,
  LastEventBanner,
  LogCategory,
  SensorTelemetry,
  SensorThresholds,
  ShortcutRule,
  TabKey,
  XdkEventCode,
} from './src/types';
import { RemoteScreen } from './src/screens/RemoteScreen';
import { SensorsScreen } from './src/screens/SensorsScreen';
import { ConnectScreen } from './src/screens/ConnectScreen';
import { LogScreen } from './src/screens/LogScreen';
import { SetupScreen } from './src/screens/SetupScreen';

const TABS: { key: TabKey; label: string; icon: IoniconName; activeIcon: IoniconName }[] = [
  { key: 'remote', label: 'Remote', icon: 'layers-outline', activeIcon: 'layers' },
  { key: 'sensors', label: 'Sensoren', icon: 'pulse-outline', activeIcon: 'pulse' },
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
  const [activeTab, setActiveTab] = useState<TabKey>('remote');

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [rules, setRules] = useState<ShortcutRule[]>(DEFAULT_RULES);
  const [thresholds, setThresholds] = useState<SensorThresholds>(DEFAULT_THRESHOLDS);
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);

  const [connectionState, setConnectionState] = useState<BleConnectionState>('disconnected');
  const [connectedDeviceName, setConnectedDeviceName] = useState('XDK_REMOTE');
  const [discoveredDevices, setDiscoveredDevices] = useState<BleDiscoveredDevice[]>([]);
  const [bleError, setBleError] = useState<string | null>(null);
  const [lastEvent, setLastEvent] = useState<LastEventBanner | null>(null);

  const [telemetry, setTelemetry] = useState<SensorTelemetry>({
    temperatureC: 22.8,
    humidityPct: 47,
    lightLux: 185,
    batteryPct: 92,
    updatedAt: null,
  });

  // Refs for BLE callbacks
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
  const appStateRef = useRef(AppState.currentState);

  useEffect(() => {
    void requestNotificationPermission();
    const stateSub = AppState.addEventListener('change', (nextState) => {
      appStateRef.current = nextState;
    });
    const notifSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as
        | { shortcutName?: string; inputText?: string }
        | undefined;
      if (data?.shortcutName) {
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

      // 1) HTTP Webhook (works 100% in background even with locked iPhone!)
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
            `Webhook fehlgeschlagen`,
            whRes.error || 'Unbekannter Fehler',
            false
          );
          if (isManualTest && !wantsShortcut) {
            Alert.alert('Webhook fehlgeschlagen', whRes.error || 'Unbekannter Fehler');
          }
        }
      }

      // 2) Apple Shortcut (foreground: instant; background/locked: lockscreen tap notification)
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

      if (!settingsRef.current.globalShortcutEnabled) return;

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

          // Optional in-app threshold evaluation
          const th = thresholdsRef.current;
          if (th.evaluateInApp) {
            if (next.lightLux != null && next.lightLux < th.darkBelowLux) {
              handleIncomingEvent('DRK', `Licht ${Math.round(next.lightLux)} lx`);
            } else if (next.lightLux != null && next.lightLux > th.brightAboveLux) {
              handleIncomingEvent('BRT', `Licht ${Math.round(next.lightLux)} lx`);
            }
            if (next.temperatureC != null && next.temperatureC > th.tempAboveC) {
              handleIncomingEvent('TMP', `Temp ${next.temperatureC.toFixed(1)} °C`);
            }
            if (next.humidityPct != null && next.humidityPct > th.humidityAbovePct) {
              handleIncomingEvent('HUM', `Feuchte ${Math.round(next.humidityPct)} %`);
            }
          }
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
      }
    },
    [handleIncomingEvent]
  );

  const connectToDevice = useCallback(
    async (deviceId: string, fallbackName: string) => {
      setBleError(null);
      setConnectionState('connecting');
      try {
        const res = await xdkBle.connect(
          deviceId,
          handlePacket,
          () => {
            setConnectionState('disconnected');
            appendLog('ble', 'XDK getrennt', 'Bluetooth-Verbindung wurde beendet.', true);
          },
          (debugMsg, isErr) => {
            appendLog(isErr ? 'error' : 'ble', isErr ? 'BLE Hinweis' : 'BLE Notify', debugMsg, !isErr);
          }
        );
        setConnectedDeviceName(res.name || fallbackName);
        setConnectionState('connected');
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
        // Request initial sensor reading
        try {
          await xdkBle.sendCommand('PING');
        } catch {
          // ignore
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Verbindung fehlgeschlagen';
        setBleError(msg);
        setConnectionState('disconnected');
        appendLog('error', 'BLE-Verbindung fehlgeschlagen', msg, false);
      }
    },
    [appendLog, handlePacket]
  );

  // Initial load from AsyncStorage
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

      if (
        !data.settings.demoMode &&
        data.settings.autoReconnect &&
        data.settings.lastDeviceId
      ) {
        void connectToDevice(
          data.settings.lastDeviceId,
          data.settings.lastDeviceName || 'XDK_REMOTE'
        );
      }
    })();

    return () => {
      mounted = false;
      xdkBle.stopScan();
      void xdkBle.disconnect();
    };
  }, [connectToDevice]);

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
    await xdkBle.disconnect();
    setConnectionState('disconnected');
  }, []);

  const handleSendXdkCommand = useCallback(
    async (cmd: string, label: string) => {
      if (settingsRef.current.demoMode && connectionStateRef.current !== 'connected') {
        void triggerHaptic('light');
        if (cmd === 'PING') {
          setTelemetry({
            temperatureC: Number((21.5 + Math.random() * 4).toFixed(1)),
            humidityPct: Math.round(42 + Math.random() * 18),
            lightLux: Math.round(50 + Math.random() * 350),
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
        appendLog('error', `XDK Befehl fehlgeschlagen`, msg, false);
        Alert.alert('Nicht verbunden', msg);
      }
    },
    [appendLog]
  );

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      void saveSettings(next);
      return next;
    });
  }, []);

  const handleSaveRules = useCallback((next: ShortcutRule[]) => {
    setRules(next);
    void saveRules(next);
  }, []);

  const handleUpdateThresholds = useCallback((patch: Partial<SensorThresholds>) => {
    setThresholds((prev) => {
      const next = { ...prev, ...patch };
      void saveThresholds(next);
      return next;
    });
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
  }, []);

  if (!hydrated) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <StatusBar style="light" />
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>XDK Shortcut Remote wird geladen…</Text>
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
            <Text style={styles.brandTitle}>XDK Shortcut Remote</Text>
            <Text style={styles.brandSub}>
              {settings.demoMode
                ? 'Demo-Simulator'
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
        {activeTab === 'remote' && (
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
        {activeTab === 'sensors' && (
          <SensorsScreen
            demoMode={settings.demoMode}
            telemetry={telemetry}
            thresholds={thresholds}
            onUpdateThresholds={handleUpdateThresholds}
            onSimulateEvent={(code) => handleIncomingEvent(code, 'Simulator')}
            onRequestPing={() => void handleSendXdkCommand('PING', 'Sensor-Ping')}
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

      {/* Bottom 5-Tab Bar */}
      <View style={styles.tabBar}>
        {TABS.map((t) => {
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
