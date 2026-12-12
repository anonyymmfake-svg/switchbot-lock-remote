import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { fetchLockStatus, sendLockCommand } from './src/api/switchbot';
import {
  DEFAULT_BUTTONS,
  DEFAULT_MACROS,
  DEFAULT_SCHEDULES,
  DEFAULT_SETTINGS,
} from './src/defaults';
import {
  loadAllData,
  resetAllData,
  saveButtons,
  saveLogs,
  saveMacros,
  saveSchedules,
  saveSettings,
} from './src/storage';
import { COLORS } from './src/theme';
import {
  ActivityLogEntry,
  AppSettings,
  AutoRefreshInterval,
  CountdownState,
  IoniconName,
  LedPulseState,
  LockCommand,
  LockStatus,
  LogCategory,
  Macro,
  MacroRunProgress,
  RemoteButton,
  ScheduleItem,
  ScheduleTarget,
  TabKey,
} from './src/types';
import { RemoteScreen } from './src/screens/RemoteScreen';
import { MacrosScreen } from './src/screens/MacrosScreen';
import { TimerScreen } from './src/screens/TimerScreen';
import { StatusScreen } from './src/screens/StatusScreen';
import { SetupScreen } from './src/screens/SetupScreen';

const LED_PULSE_MS = 2800;

const TABS: { key: TabKey; label: string; icon: IoniconName; activeIcon: IoniconName }[] = [
  { key: 'remote', label: 'Remote', icon: 'bulb-outline', activeIcon: 'bulb' },
  { key: 'macros', label: 'Makros', icon: 'git-network-outline', activeIcon: 'git-network' },
  { key: 'timer', label: 'Timer', icon: 'timer-outline', activeIcon: 'timer' },
  { key: 'status', label: 'Status', icon: 'pulse-outline', activeIcon: 'pulse' },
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
    // Ignore on platforms without haptics
  }
}

function getCommandColor(cmd: LockCommand): string {
  if (cmd === 'unlock') return COLORS.success;
  if (cmd === 'lock') return COLORS.primary;
  return COLORS.warning;
}

function MainApp() {
  const [hydrated, setHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('remote');

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [buttons, setButtons] = useState<RemoteButton[]>(DEFAULT_BUTTONS);
  const [macros, setMacros] = useState<Macro[]>(DEFAULT_MACROS);
  const [schedules, setSchedules] = useState<ScheduleItem[]>(DEFAULT_SCHEDULES);
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);

  const [status, setStatus] = useState<LockStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [sendingButtonId, setSendingButtonId] = useState<string | null>(null);
  const [ledPulse, setLedPulse] = useState<LedPulseState | null>(null);
  const [runningMacro, setRunningMacro] = useState<MacroRunProgress | null>(null);
  const [countdown, setCountdown] = useState<CountdownState | null>(null);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const macrosRef = useRef(macros);
  macrosRef.current = macros;
  const schedulesRef = useRef(schedules);
  schedulesRef.current = schedules;

  const ledTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const macroCancelRef = useRef(false);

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

  const triggerLedIndicator = useCallback(
    (command: LockCommand, label: string, color?: string) => {
      if (ledTimerRef.current) clearTimeout(ledTimerRef.current);
      setLedPulse({
        active: true,
        color: color || getCommandColor(command),
        label,
        command,
        startedAt: Date.now(),
        durationMs: LED_PULSE_MS,
      });
      ledTimerRef.current = setTimeout(() => {
        setLedPulse(null);
      }, LED_PULSE_MS);
    },
    []
  );

  const refreshStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const next = await fetchLockStatus(settingsRef.current);
      setStatus(next);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Status-Abruf fehlgeschlagen';
      appendLog('error', 'Status-Abruf fehlgeschlagen', msg, false);
    } finally {
      setStatusLoading(false);
    }
  }, [appendLog]);

  // Initial load from AsyncStorage
  useEffect(() => {
    let mounted = true;
    (async () => {
      const data = await loadAllData();
      if (!mounted) return;
      setSettings(data.settings);
      setButtons(data.buttons);
      setMacros(data.macros);
      setSchedules(data.schedules);
      setLogs(data.logs);
      settingsRef.current = data.settings;
      setHydrated(true);
    })();
    return () => {
      mounted = false;
      if (ledTimerRef.current) clearTimeout(ledTimerRef.current);
    };
  }, []);

  // Fetch status once hydrated or when device/mode changes
  useEffect(() => {
    if (!hydrated) return;
    void refreshStatus();
  }, [hydrated, settings.demoMode, settings.deviceId, refreshStatus]);

  // Auto-refresh interval
  useEffect(() => {
    if (!hydrated || settings.autoRefreshSeconds <= 0) return;
    const id = setInterval(() => {
      void refreshStatus();
    }, settings.autoRefreshSeconds * 1000);
    return () => clearInterval(id);
  }, [hydrated, settings.autoRefreshSeconds, refreshStatus]);

  const executeCommand = useCallback(
    async (
      command: LockCommand,
      sourceCategory: LogCategory,
      label: string,
      color?: string,
      withHaptic = true
    ): Promise<boolean> => {
      if (withHaptic) void triggerHaptic('medium');
      try {
        const res = await sendLockCommand(settingsRef.current, command);
        triggerLedIndicator(command, label, color);
        appendLog(
          sourceCategory,
          label,
          `Befehl "${command}" gesendet (${res.message})`,
          true
        );
        return true;
      } catch (err) {
        if (withHaptic) void triggerHaptic('error');
        const msg = err instanceof Error ? err.message : 'Unbekannter Fehler';
        appendLog('error', `${label} fehlgeschlagen`, msg, false);
        return false;
      }
    },
    [appendLog, triggerLedIndicator]
  );

  const handleTriggerButton = useCallback(
    async (btn: RemoteButton) => {
      setSendingButtonId(btn.id);
      await executeCommand(btn.command, 'button', btn.name, btn.color, btn.haptic);
      setSendingButtonId(null);
    },
    [executeCommand]
  );

  const stopMacro = useCallback(() => {
    macroCancelRef.current = true;
    setRunningMacro(null);
    appendLog('macro', 'Makro gestoppt', 'Ausführung vom Benutzer abgebrochen.', true);
  }, [appendLog]);

  const runMacro = useCallback(
    async (macro: Macro) => {
      if (macro.steps.length === 0) return;
      macroCancelRef.current = false;
      const totalOps = macro.repeatCount * macro.steps.length;
      let completedOps = 0;

      for (let r = 1; r <= macro.repeatCount; r++) {
        for (let sIdx = 0; sIdx < macro.steps.length; sIdx++) {
          if (macroCancelRef.current) {
            setRunningMacro(null);
            return;
          }
          const step = macro.steps[sIdx];
          const progress = totalOps > 0 ? completedOps / totalOps : 0;

          if (step.type === 'command') {
            const cmd = step.command ?? 'unlock';
            setRunningMacro({
              macroId: macro.id,
              macroName: macro.name,
              currentRepeat: r,
              totalRepeats: macro.repeatCount,
              currentStepIndex: sIdx,
              totalSteps: macro.steps.length,
              statusText: `Sende ${cmd.toUpperCase()}…`,
              progress,
            });
            const ok = await executeCommand(
              cmd,
              'macro',
              `${macro.name} (${r}/${macro.repeatCount})`,
              getCommandColor(cmd),
              true
            );
            if (!ok) {
              setRunningMacro(null);
              return;
            }
          } else {
            const totalDelayMs = Math.max(200, (step.delaySeconds ?? 1) * 1000);
            const sliceMs = 200;
            let elapsed = 0;
            while (elapsed < totalDelayMs) {
              if (macroCancelRef.current) {
                setRunningMacro(null);
                return;
              }
              const leftSec = Math.max(0, (totalDelayMs - elapsed) / 1000);
              setRunningMacro({
                macroId: macro.id,
                macroName: macro.name,
                currentRepeat: r,
                totalRepeats: macro.repeatCount,
                currentStepIndex: sIdx,
                totalSteps: macro.steps.length,
                statusText: `Pause (${leftSec.toFixed(1)} s)…`,
                progress: (completedOps + elapsed / totalDelayMs) / totalOps,
              });
              await new Promise((res) => setTimeout(res, Math.min(sliceMs, totalDelayMs - elapsed)));
              elapsed += sliceMs;
            }
          }
          completedOps += 1;
        }
      }

      if (!macroCancelRef.current) {
        setRunningMacro(null);
        appendLog(
          'macro',
          `Makro fertig: ${macro.name}`,
          `${macro.repeatCount}× Durchläufe abgeschlossen.`,
          true
        );
      }
    },
    [appendLog, executeCommand]
  );

  const executeTarget = useCallback(
    async (target: ScheduleTarget, label: string) => {
      if (target.type === 'command') {
        await executeCommand(
          target.command,
          'timer',
          label,
          getCommandColor(target.command),
          true
        );
      } else {
        const found = macrosRef.current.find((m) => m.id === target.macroId);
        if (found) {
          appendLog('timer', `Timer startet Makro`, `${label} → ${found.name}`, true);
          void runMacro(found);
        } else {
          appendLog('error', `Timer-Makro fehlt`, `Makro für "${label}" wurde nicht gefunden.`, false);
        }
      }
    },
    [appendLog, executeCommand, runMacro]
  );

  // Countdown tick (every 1s)
  useEffect(() => {
    if (!countdown?.active) return;
    const id = setInterval(() => {
      setCountdown((prev) => {
        if (!prev || !prev.active) return null;
        if (prev.remainingSeconds <= 1) {
          void executeTarget(prev.target, `Countdown: ${prev.label}`);
          return null;
        }
        return { ...prev, remainingSeconds: prev.remainingSeconds - 1 };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [countdown?.active, executeTarget]);

  // Recurring schedules checker (every 1s)
  useEffect(() => {
    if (!hydrated) return;
    const id = setInterval(() => {
      const now = new Date();
      // JS getDay(): 0=Sun..6=Sat -> convert to 0=Mo..6=So
      const dayIdx = (now.getDay() + 6) % 7;
      const h = now.getHours();
      const m = now.getMinutes();
      const triggerKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}-${h}:${m}`;

      let changed = false;
      const nextSchedules = schedulesRef.current.map((item) => {
        if (
          item.enabled &&
          item.hour === h &&
          item.minute === m &&
          item.days.includes(dayIdx) &&
          item.lastTriggeredKey !== triggerKey
        ) {
          changed = true;
          void executeTarget(item.target, `Zeitplan: ${item.name}`);
          return { ...item, lastTriggeredKey: triggerKey };
        }
        return item;
      });

      if (changed) {
        setSchedules(nextSchedules);
        void saveSchedules(nextSchedules);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [hydrated, executeTarget]);

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      void saveSettings(next);
      return next;
    });
  }, []);

  const handleSaveButtons = useCallback((next: RemoteButton[]) => {
    setButtons(next);
    void saveButtons(next);
  }, []);

  const handleSaveMacros = useCallback((next: Macro[]) => {
    setMacros(next);
    void saveMacros(next);
  }, []);

  const handleSaveSchedules = useCallback((next: ScheduleItem[]) => {
    setSchedules(next);
    void saveSchedules(next);
  }, []);

  const handleClearLogs = useCallback(() => {
    setLogs([]);
    void saveLogs([]);
  }, []);

  const handleResetDefaults = useCallback(async () => {
    macroCancelRef.current = true;
    setRunningMacro(null);
    setCountdown(null);
    await resetAllData();
    setSettings(DEFAULT_SETTINGS);
    setButtons(DEFAULT_BUTTONS);
    setMacros(DEFAULT_MACROS);
    setSchedules(DEFAULT_SCHEDULES);
    setLogs([]);
    settingsRef.current = DEFAULT_SETTINGS;
    void refreshStatus();
  }, [refreshStatus]);

  if (!hydrated) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <StatusBar style="light" />
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>LockLED Remote wird geladen…</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <StatusBar style="light" />

      {/* App Header */}
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          <View style={styles.brandIcon}>
            <Ionicons name="bulb" size={18} color={COLORS.success} />
          </View>
          <View>
            <Text style={styles.brandTitle}>LockLED Remote</Text>
            <Text style={styles.brandSub}>
              {settings.demoMode ? 'Demo-Simulator' : settings.deviceName || 'SwitchBot Cloud'}
            </Text>
          </View>
        </View>

        {(runningMacro || countdown?.active) && (
          <View style={styles.activePill}>
            <View style={styles.activePillDot} />
            <Text style={styles.activePillText}>
              {runningMacro ? 'Makro aktiv' : 'Timer aktiv'}
            </Text>
          </View>
        )}
      </View>

      {/* Active Screen */}
      <View style={styles.content}>
        {activeTab === 'remote' && (
          <RemoteScreen
            settings={settings}
            status={status}
            statusLoading={statusLoading}
            buttons={buttons}
            ledPulse={ledPulse}
            sendingButtonId={sendingButtonId}
            onTriggerButton={handleTriggerButton}
            onSaveButtons={handleSaveButtons}
            onRefreshStatus={refreshStatus}
          />
        )}
        {activeTab === 'macros' && (
          <MacrosScreen
            macros={macros}
            runningMacro={runningMacro}
            onSaveMacros={handleSaveMacros}
            onRunMacro={runMacro}
            onStopMacro={stopMacro}
          />
        )}
        {activeTab === 'timer' && (
          <TimerScreen
            macros={macros}
            countdown={countdown}
            schedules={schedules}
            onStartCountdown={(seconds, target, label) =>
              setCountdown({
                active: true,
                remainingSeconds: seconds,
                totalSeconds: seconds,
                target,
                label,
              })
            }
            onCancelCountdown={() => setCountdown(null)}
            onSaveSchedules={handleSaveSchedules}
          />
        )}
        {activeTab === 'status' && (
          <StatusScreen
            status={status}
            statusLoading={statusLoading}
            autoRefreshSeconds={settings.autoRefreshSeconds}
            logs={logs}
            onRefreshStatus={refreshStatus}
            onChangeAutoRefresh={(sec: AutoRefreshInterval) =>
              handleUpdateSettings({ autoRefreshSeconds: sec })
            }
            onClearLogs={handleClearLogs}
          />
        )}
        {activeTab === 'setup' && (
          <SetupScreen
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onResetDefaults={handleResetDefaults}
            onRefreshStatus={refreshStatus}
          />
        )}
      </View>

      {/* Bottom Tab Bar (5 Tabs) */}
      <View style={styles.tabBar}>
        {TABS.map((t) => {
          const active = activeTab === t.key;
          const showDot =
            (t.key === 'macros' && Boolean(runningMacro)) ||
            (t.key === 'timer' && Boolean(countdown?.active));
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
              <View style={styles.tabIconWrap}>
                <Ionicons
                  name={active ? t.activeIcon : t.icon}
                  size={22}
                  color={active ? COLORS.primary : COLORS.textMuted}
                />
                {showDot && <View style={styles.tabBadgeDot} />}
              </View>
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
    backgroundColor: COLORS.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: { color: COLORS.text, fontSize: 16, fontWeight: '800' },
  brandSub: { color: COLORS.textMuted, fontSize: 11 },
  activePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  activePillDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.cyan,
  },
  activePillText: { color: COLORS.cyan, fontSize: 11, fontWeight: '700' },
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
  tabIconWrap: { position: 'relative' },
  tabBadgeDot: {
    position: 'absolute',
    top: -2,
    right: -4,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.cyan,
  },
  tabLabel: { color: COLORS.textMuted, fontSize: 11, fontWeight: '600' },
});
