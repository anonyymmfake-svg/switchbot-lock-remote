import React, { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme';
import {
  AppSettings,
  BleConnectionState,
  ButtonGestureKey,
  HardwareButtonAlarmAction,
  IoniconName,
  LightAlarmMode,
  SensorTelemetry,
} from '../types';

export interface ActiveAlertBanner {
  title: string;
  subtitle: string;
  color: string;
  icon: IoniconName;
}

interface SensorsScreenProps {
  settings: AppSettings;
  connectionState: BleConnectionState;
  connectedDeviceName: string;
  telemetry: SensorTelemetry;
  activeAlert: ActiveAlertBanner | null;
  onToggleMotionAlarm: (enabled: boolean) => void;
  onToggleMotionNotify: (enabled: boolean) => void;
  onChangeSensitivity: (mg: number) => void;
  onToggleNoiseAlarm: (enabled: boolean) => void;
  onChangeNoiseThreshold: (mv: number) => void;
  onToggleLightAlarm: (enabled: boolean) => void;
  onChangeLightMode: (mode: LightAlarmMode) => void;
  onChangeLightThreshold: (lux: number) => void;
  onChangeButtonGestureAction: (
    gestureKey: ButtonGestureKey,
    action: HardwareButtonAlarmAction
  ) => void;
  onClearAlert: () => void;
  onRequestPing: () => void;
  onGoConnect: () => void;
}

type ControlTab = 'motion' | 'noise' | 'light' | 'buttons';

const MOTION_PRESETS = [
  { label: 'Extrem', mg: 100 },
  { label: 'Hoch', mg: 220 },
  { label: 'Mittel', mg: 450 },
  { label: 'Grob', mg: 900 },
];

const NOISE_PRESETS = [
  { label: 'Leise', mv: 80 },
  { label: 'Normal', mv: 140 },
  { label: 'Laut', mv: 220 },
  { label: 'Extrem', mv: 350 },
];

const LIGHT_PRESETS = [
  { label: 'Dunkel', lux: 25 },
  { label: 'Zimmer', lux: 80 },
  { label: 'Hell', lux: 200 },
  { label: 'Sonne', lux: 500 },
];

const LIGHT_MODES: { key: LightAlarmMode; label: string }[] = [
  { key: 'both', label: 'Ein & Aus' },
  { key: 'on', label: 'Nur Licht AN' },
  { key: 'off', label: 'Nur Licht AUS' },
];

const ACTION_META: {
  key: HardwareButtonAlarmAction;
  label: string;
  shortLabel: string;
  color: string;
  icon: IoniconName;
}[] = [
  {
    key: 'arm',
    label: 'Bewegungsalarm Einschalten',
    shortLabel: 'Bewegung Ein',
    color: COLORS.danger,
    icon: 'shield-checkmark',
  },
  {
    key: 'disarm',
    label: 'Bewegungsalarm Ausschalten',
    shortLabel: 'Bewegung Aus',
    color: COLORS.success,
    icon: 'shield-outline',
  },
  {
    key: 'toggle',
    label: 'Bewegungsalarm Umschalten',
    shortLabel: 'Bewegung Wechsel',
    color: COLORS.primary,
    icon: 'swap-horizontal',
  },
  {
    key: 'toggle_noise',
    label: 'Geräusch-Alarm Umschalten',
    shortLabel: 'Geräusch Wechsel',
    color: COLORS.purple,
    icon: 'mic',
  },
  {
    key: 'toggle_light',
    label: 'Licht-Alarm Umschalten',
    shortLabel: 'Licht Wechsel',
    color: COLORS.warning,
    icon: 'sunny',
  },
  {
    key: 'arm_all',
    label: 'Alle Alarme Einschalten',
    shortLabel: 'Alle Ein',
    color: COLORS.danger,
    icon: 'notifications',
  },
  {
    key: 'disarm_all',
    label: 'Alle Alarme Ausschalten',
    shortLabel: 'Alle Aus',
    color: COLORS.success,
    icon: 'notifications-off',
  },
  {
    key: 'none',
    label: 'Keine Alarm-Aktion',
    shortLabel: 'Inaktiv',
    color: COLORS.textMuted,
    icon: 'close-circle-outline',
  },
];

const GESTURE_GROUPS: {
  title: string;
  badge: string;
  rows: { key: ButtonGestureKey; label: string; hint: string }[];
}[] = [
  {
    title: 'Taste 1',
    badge: 'B1',
    rows: [
      { key: 'button1ShortAction', label: 'Kurz drücken', hint: '1× antippen' },
      { key: 'button1DoubleAction', label: '2× drücken', hint: 'Doppelklick' },
      { key: 'button1LongAction', label: 'Lange drücken', hint: '≥ 0,8 Sek.' },
    ],
  },
  {
    title: 'Taste 2',
    badge: 'B2',
    rows: [
      { key: 'button2ShortAction', label: 'Kurz drücken', hint: '1× antippen' },
      { key: 'button2DoubleAction', label: '2× drücken', hint: 'Doppelklick' },
      { key: 'button2LongAction', label: 'Lange drücken', hint: '≥ 0,8 Sek.' },
    ],
  },
];

function getActionMeta(action: HardwareButtonAlarmAction | undefined) {
  return ACTION_META.find((a) => a.key === action) ?? ACTION_META[ACTION_META.length - 1];
}

function clampPct(val: number, min: number, max: number): number {
  return Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
}

export function SensorsScreen({
  settings,
  connectionState,
  connectedDeviceName,
  telemetry,
  activeAlert,
  onToggleMotionAlarm,
  onToggleMotionNotify,
  onChangeSensitivity,
  onToggleNoiseAlarm,
  onChangeNoiseThreshold,
  onToggleLightAlarm,
  onChangeLightMode,
  onChangeLightThreshold,
  onChangeButtonGestureAction,
  onClearAlert,
  onRequestPing,
  onGoConnect,
}: SensorsScreenProps) {
  const [controlTab, setControlTab] = useState<ControlTab>('motion');
  const [pickingGesture, setPickingGesture] = useState<{
    key: ButtonGestureKey;
    title: string;
  } | null>(null);

  const isConnected = connectionState === 'connected';
  const temp = telemetry.temperatureC;
  const hum = telemetry.humidityPct;
  const press = telemetry.pressureHpa;
  const lux = telemetry.lightLux;
  const accel = telemetry.accelDeltaMg;
  const noise = telemetry.noiseMv;

  const tempColor =
    temp == null
      ? COLORS.textMuted
      : temp >= 28
      ? COLORS.danger
      : temp >= 23
      ? COLORS.warning
      : temp >= 18
      ? COLORS.success
      : COLORS.cyan;

  const noiseThreshold = settings.noiseThresholdMv ?? 140;
  const lightThreshold = settings.lightThresholdLux ?? 80;
  const lightMode = settings.lightAlarmMode ?? 'both';

  const activeAlarmCount =
    (settings.motionAlarmEnabled ? 1 : 0) +
    (settings.noiseAlarmEnabled ? 1 : 0) +
    (settings.lightAlarmEnabled ? 1 : 0);

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Active Alert Banner */}
        {activeAlert && (
          <View
            style={[
              styles.alertBanner,
              {
                backgroundColor: `${activeAlert.color}28`,
                borderColor: activeAlert.color,
              },
            ]}
          >
            <View style={[styles.alertIconWrap, { backgroundColor: activeAlert.color }]}>
              <Ionicons name={activeAlert.icon} size={22} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.alertTitle}>{activeAlert.title}</Text>
              <Text style={styles.alertSub}>{activeAlert.subtitle}</Text>
            </View>
            <TouchableOpacity onPress={onClearAlert} style={styles.alertDismiss}>
              <Text style={styles.alertDismissText}>OK</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Unified, Segmented Alarms & Buttons Control Card */}
        <View style={styles.card}>
          <View style={styles.cardTopHeader}>
            <View>
              <Text style={styles.cardTitle}>Alarme & XDK-Tasten</Text>
              <Text style={styles.cardSub}>
                {activeAlarmCount > 0
                  ? `${activeAlarmCount} von 3 Alarmen aktiv • iPhone & WLAN Push`
                  : 'Alle Alarme aktuell deaktiviert'}
              </Text>
            </View>
            <View style={styles.notifyPill}>
              <Ionicons
                name={settings.motionNotifyOnPhone ? 'notifications' : 'notifications-off'}
                size={13}
                color={settings.motionNotifyOnPhone ? COLORS.primary : COLORS.textMuted}
              />
              <Switch
                value={settings.motionNotifyOnPhone}
                onValueChange={onToggleMotionNotify}
                trackColor={{ false: COLORS.border, true: COLORS.primary }}
                style={{ transform: [{ scaleX: 0.8 }, { scaleY: 0.8 }] }}
              />
            </View>
          </View>

          {/* 4-Segment Switcher */}
          <View style={styles.segmentBar}>
            {(
              [
                {
                  key: 'motion' as ControlTab,
                  label: 'Bewegung',
                  dotColor: settings.motionAlarmEnabled ? COLORS.danger : null,
                },
                {
                  key: 'noise' as ControlTab,
                  label: 'Geräusch',
                  dotColor: settings.noiseAlarmEnabled ? COLORS.purple : null,
                },
                {
                  key: 'light' as ControlTab,
                  label: 'Licht',
                  dotColor: settings.lightAlarmEnabled ? COLORS.warning : null,
                },
                {
                  key: 'buttons' as ControlTab,
                  label: 'Tasten',
                  dotColor: null,
                },
              ]
            ).map((seg) => {
              const active = controlTab === seg.key;
              return (
                <TouchableOpacity
                  key={seg.key}
                  onPress={() => setControlTab(seg.key)}
                  style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                >
                  {seg.dotColor && (
                    <View style={[styles.segDot, { backgroundColor: seg.dotColor }]} />
                  )}
                  <Text
                    style={[styles.segmentText, active && styles.segmentTextActive]}
                    numberOfLines={1}
                  >
                    {seg.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* SEGMENT 1: MOTION */}
          {controlTab === 'motion' && (
            <View style={styles.segmentBody}>
              <View style={styles.switchHeaderRow}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={styles.inlineLabel}>Bewegungsalarm (BMA280)</Text>
                  <Text style={styles.inlineHint}>
                    {settings.motionAlarmEnabled
                      ? `Aktiv • Schwelle ${settings.motionSensitivityMg} mg`
                      : 'Aktuell unscharf'}
                  </Text>
                </View>
                <Switch
                  value={settings.motionAlarmEnabled}
                  onValueChange={onToggleMotionAlarm}
                  trackColor={{ false: COLORS.border, true: COLORS.danger }}
                />
              </View>

              <Text style={styles.subLabel}>Empfindlichkeit</Text>
              <View style={styles.presetRow}>
                {MOTION_PRESETS.map((p) => {
                  const active = settings.motionSensitivityMg === p.mg;
                  return (
                    <TouchableOpacity
                      key={p.label}
                      onPress={() => onChangeSensitivity(p.mg)}
                      style={[
                        styles.presetBtn,
                        active && {
                          backgroundColor: COLORS.dangerSoft,
                          borderColor: COLORS.danger,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetLabel,
                          active && { color: COLORS.danger, fontWeight: '800' },
                        ]}
                      >
                        {p.label}
                      </Text>
                      <Text style={styles.presetSub}>{p.mg} mg</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.fineRow}>
                <TouchableOpacity
                  onPress={() =>
                    onChangeSensitivity(Math.max(60, settings.motionSensitivityMg - 20))
                  }
                  style={styles.fineBtn}
                >
                  <Ionicons name="remove" size={16} color={COLORS.text} />
                  <Text style={styles.fineBtnText}>Empfindlicher</Text>
                </TouchableOpacity>
                <Text style={[styles.fineVal, { color: COLORS.danger }]}>
                  {settings.motionSensitivityMg} mg
                </Text>
                <TouchableOpacity
                  onPress={() =>
                    onChangeSensitivity(Math.min(1800, settings.motionSensitivityMg + 20))
                  }
                  style={styles.fineBtn}
                >
                  <Text style={styles.fineBtnText}>Gröber</Text>
                  <Ionicons name="add" size={16} color={COLORS.text} />
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* SEGMENT 2: NOISE */}
          {controlTab === 'noise' && (
            <View style={styles.segmentBody}>
              <View style={styles.switchHeaderRow}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={styles.inlineLabel}>Geräusch-Alarm (AKU340)</Text>
                  <Text style={styles.inlineHint}>
                    {settings.noiseAlarmEnabled
                      ? `Aktiv • meldet ab ${noiseThreshold} mV (iPhone & WLAN)`
                      : 'Aktuell deaktiviert'}
                  </Text>
                </View>
                <Switch
                  value={Boolean(settings.noiseAlarmEnabled)}
                  onValueChange={onToggleNoiseAlarm}
                  trackColor={{ false: COLORS.border, true: COLORS.purple }}
                />
              </View>

              <Text style={styles.subLabel}>Lautstärke-Schwelle</Text>
              <View style={styles.presetRow}>
                {NOISE_PRESETS.map((p) => {
                  const active = noiseThreshold === p.mv;
                  return (
                    <TouchableOpacity
                      key={p.label}
                      onPress={() => onChangeNoiseThreshold(p.mv)}
                      style={[
                        styles.presetBtn,
                        active && {
                          backgroundColor: COLORS.purpleSoft,
                          borderColor: COLORS.purple,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetLabel,
                          active && { color: COLORS.purple, fontWeight: '800' },
                        ]}
                      >
                        {p.label}
                      </Text>
                      <Text style={styles.presetSub}>{p.mv} mV</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.fineRow}>
                <TouchableOpacity
                  onPress={() => onChangeNoiseThreshold(Math.max(40, noiseThreshold - 20))}
                  style={styles.fineBtn}
                >
                  <Ionicons name="remove" size={16} color={COLORS.text} />
                  <Text style={styles.fineBtnText}>Leiser</Text>
                </TouchableOpacity>
                <Text style={[styles.fineVal, { color: COLORS.purple }]}>
                  {noiseThreshold} mV
                </Text>
                <TouchableOpacity
                  onPress={() => onChangeNoiseThreshold(Math.min(600, noiseThreshold + 20))}
                  style={styles.fineBtn}
                >
                  <Text style={styles.fineBtnText}>Lauter</Text>
                  <Ionicons name="add" size={16} color={COLORS.text} />
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* SEGMENT 3: LIGHT ON / OFF */}
          {controlTab === 'light' && (
            <View style={styles.segmentBody}>
              <View style={styles.switchHeaderRow}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={styles.inlineLabel}>Licht-Alarm (MAX44009)</Text>
                  <Text style={styles.inlineHint}>
                    {settings.lightAlarmEnabled
                      ? `Aktiv • meldet Lichtwechsel bei ${lightThreshold} lx`
                      : 'Aktuell deaktiviert'}
                  </Text>
                </View>
                <Switch
                  value={Boolean(settings.lightAlarmEnabled)}
                  onValueChange={onToggleLightAlarm}
                  trackColor={{ false: COLORS.border, true: COLORS.warning }}
                />
              </View>

              <Text style={styles.subLabel}>Auslösen bei</Text>
              <View style={styles.presetRow}>
                {LIGHT_MODES.map((m) => {
                  const active = lightMode === m.key;
                  return (
                    <TouchableOpacity
                      key={m.key}
                      onPress={() => onChangeLightMode(m.key)}
                      style={[
                        styles.presetBtn,
                        active && {
                          backgroundColor: COLORS.warningSoft,
                          borderColor: COLORS.warning,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetLabel,
                          active && { color: COLORS.warning, fontWeight: '800' },
                        ]}
                      >
                        {m.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.subLabel}>Helligkeits-Grenze</Text>
              <View style={styles.presetRow}>
                {LIGHT_PRESETS.map((p) => {
                  const active = lightThreshold === p.lux;
                  return (
                    <TouchableOpacity
                      key={p.label}
                      onPress={() => onChangeLightThreshold(p.lux)}
                      style={[
                        styles.presetBtn,
                        active && {
                          backgroundColor: COLORS.warningSoft,
                          borderColor: COLORS.warning,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetLabel,
                          active && { color: COLORS.warning, fontWeight: '800' },
                        ]}
                      >
                        {p.label}
                      </Text>
                      <Text style={styles.presetSub}>{p.lux} lx</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.fineRow}>
                <TouchableOpacity
                  onPress={() => onChangeLightThreshold(Math.max(10, lightThreshold - 10))}
                  style={styles.fineBtn}
                >
                  <Ionicons name="remove" size={16} color={COLORS.text} />
                  <Text style={styles.fineBtnText}>Dunkler</Text>
                </TouchableOpacity>
                <Text style={[styles.fineVal, { color: COLORS.warning }]}>
                  {lightThreshold} lx
                </Text>
                <TouchableOpacity
                  onPress={() => onChangeLightThreshold(Math.min(2000, lightThreshold + 10))}
                  style={styles.fineBtn}
                >
                  <Text style={styles.fineBtnText}>Heller</Text>
                  <Ionicons name="add" size={16} color={COLORS.text} />
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* SEGMENT 4: HARDWARE BUTTONS (SHORT / DOUBLE / LONG) */}
          {controlTab === 'buttons' && (
            <View style={styles.segmentBody}>
              <Text style={styles.hwIntro}>
                Tippe auf eine Geste, um die Aktion direkt am XDK (auch ohne iPhone) festzulegen:
              </Text>
              {GESTURE_GROUPS.map((group) => (
                <View key={group.badge} style={styles.hwGroup}>
                  <View style={styles.hwGroupHeader}>
                    <View style={styles.hwBadge}>
                      <Text style={styles.hwBadgeText}>{group.badge}</Text>
                    </View>
                    <Text style={styles.hwGroupTitle}>{group.title}</Text>
                  </View>
                  {group.rows.map((row) => {
                    const current = settings[row.key] as HardwareButtonAlarmAction | undefined;
                    const meta = getActionMeta(current);
                    return (
                      <TouchableOpacity
                        key={row.key}
                        onPress={() =>
                          setPickingGesture({
                            key: row.key,
                            title: `${group.title} • ${row.label}`,
                          })
                        }
                        style={styles.gestureRow}
                      >
                        <View>
                          <Text style={styles.gestureLabel}>{row.label}</Text>
                          <Text style={styles.gestureHint}>{row.hint}</Text>
                        </View>
                        <View
                          style={[
                            styles.gestureValuePill,
                            {
                              backgroundColor: `${meta.color}22`,
                              borderColor: `${meta.color}66`,
                            },
                          ]}
                        >
                          <Ionicons name={meta.icon} size={13} color={meta.color} />
                          <Text style={[styles.gestureValueText, { color: meta.color }]}>
                            {meta.shortLabel}
                          </Text>
                          <Ionicons name="chevron-down" size={13} color={meta.color} />
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Live Sensor Dashboard */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Live-Sensoren</Text>
            <Text style={styles.sectionSub}>
              {telemetry.updatedAt
                ? `Aktualisiert: ${new Date(telemetry.updatedAt).toLocaleTimeString('de-DE')}`
                : isConnected
                ? `Verbunden mit ${connectedDeviceName}`
                : 'Nicht verbunden – XDK im Tab „Verbinden“ koppeln'}
            </Text>
          </View>

          {isConnected ? (
            <TouchableOpacity onPress={onRequestPing} style={styles.pingBtn}>
              <Ionicons name="refresh" size={15} color="#FFFFFF" />
              <Text style={styles.pingBtnText}>Ping</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity onPress={onGoConnect} style={styles.pingBtn}>
              <Ionicons name="bluetooth" size={15} color="#FFFFFF" />
              <Text style={styles.pingBtnText}>Verbinden</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Thermometer Hero Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={styles.titleRow}>
              <Ionicons name="thermometer" size={24} color={tempColor} />
              <Text style={styles.heroLabel}>Thermometer (BME280)</Text>
            </View>
            <Text style={[styles.heroValue, { color: tempColor }]}>
              {temp != null ? `${temp.toFixed(1)} °C` : '— °C'}
            </Text>
          </View>
          <View style={styles.barTrack}>
            <View
              style={[
                styles.barFill,
                {
                  width: `${temp != null ? clampPct(temp, 5, 40) : 0}%`,
                  backgroundColor: tempColor,
                },
              ]}
            />
          </View>
          <View style={styles.scaleRow}>
            <Text style={styles.scaleText}>5 °C</Text>
            <Text style={styles.scaleText}>22 °C</Text>
            <Text style={styles.scaleText}>40 °C</Text>
          </View>
        </View>

        {/* 2-Column Live Sensor Tiles */}
        <View style={styles.grid}>
          {/* Humidity */}
          <View style={styles.tile}>
            <View style={styles.tileHeader}>
              <Ionicons name="water" size={19} color={COLORS.cyan} />
              <Text style={styles.tileName}>Luftfeuchte</Text>
            </View>
            <Text style={styles.tileVal}>
              {hum != null ? `${Math.round(hum)} %` : '—'}
            </Text>
            <View style={styles.barTrack}>
              <View
                style={[
                  styles.barFill,
                  {
                    width: `${hum != null ? clampPct(hum, 0, 100) : 0}%`,
                    backgroundColor: COLORS.cyan,
                  },
                ]}
              />
            </View>
            <Text style={styles.tileMeta}>BME280</Text>
          </View>

          {/* Air Pressure */}
          <View style={styles.tile}>
            <View style={styles.tileHeader}>
              <Ionicons name="speedometer-outline" size={19} color={COLORS.purple} />
              <Text style={styles.tileName}>Luftdruck</Text>
            </View>
            <Text style={styles.tileVal}>
              {press != null ? `${Math.round(press)} hPa` : '—'}
            </Text>
            <View style={styles.barTrack}>
              <View
                style={[
                  styles.barFill,
                  {
                    width: `${press != null ? clampPct(press, 960, 1050) : 0}%`,
                    backgroundColor: COLORS.purple,
                  },
                ]}
              />
            </View>
            <Text style={styles.tileMeta}>BME280 Barometer</Text>
          </View>

          {/* Light */}
          <View style={styles.tile}>
            <View style={styles.tileHeader}>
              <Ionicons name="sunny" size={19} color={COLORS.warning} />
              <Text style={styles.tileName}>Licht</Text>
            </View>
            <Text style={styles.tileVal}>
              {lux != null ? `${Math.round(lux)} lx` : '—'}
            </Text>
            <View style={styles.barTrack}>
              <View
                style={[
                  styles.barFill,
                  {
                    width: `${lux != null ? clampPct(lux, 0, Math.max(400, lightThreshold * 2)) : 0}%`,
                    backgroundColor:
                      lux != null && lux >= lightThreshold ? COLORS.warning : COLORS.textMuted,
                  },
                ]}
              />
            </View>
            <Text style={styles.tileMeta}>Grenze {lightThreshold} lx</Text>
          </View>

          {/* Motion / Acceleration */}
          <View style={styles.tile}>
            <View style={styles.tileHeader}>
              <Ionicons name="pulse" size={19} color={COLORS.danger} />
              <Text style={styles.tileName}>Bewegung</Text>
            </View>
            <Text style={styles.tileVal}>
              {accel != null ? `${Math.round(accel)} mg` : '—'}
            </Text>
            <View style={styles.barTrack}>
              <View
                style={[
                  styles.barFill,
                  {
                    width: `${accel != null ? clampPct(accel, 0, Math.max(500, settings.motionSensitivityMg * 2)) : 0}%`,
                    backgroundColor:
                      accel != null && accel >= settings.motionSensitivityMg
                        ? COLORS.danger
                        : COLORS.success,
                  },
                ]}
              />
            </View>
            <Text style={styles.tileMeta}>Schwelle {settings.motionSensitivityMg} mg</Text>
          </View>

          {/* Noise / Microphone */}
          <View style={styles.tile}>
            <View style={styles.tileHeader}>
              <Ionicons name="mic" size={19} color={COLORS.purple} />
              <Text style={styles.tileName}>Geräusch</Text>
            </View>
            <Text style={styles.tileVal}>
              {noise != null ? `${Math.round(noise)} mV` : '—'}
            </Text>
            <View style={styles.barTrack}>
              <View
                style={[
                  styles.barFill,
                  {
                    width: `${noise != null ? clampPct(noise, 0, Math.max(300, noiseThreshold * 2)) : 0}%`,
                    backgroundColor:
                      noise != null && noise >= noiseThreshold ? COLORS.purple : COLORS.primary,
                  },
                ]}
              />
            </View>
            <Text style={styles.tileMeta}>Schwelle {noiseThreshold} mV</Text>
          </View>

          {/* WLAN Push Info */}
          <View style={styles.tile}>
            <View style={styles.tileHeader}>
              <Ionicons name="wifi" size={19} color={COLORS.success} />
              <Text style={styles.tileName}>WLAN Push</Text>
            </View>
            <Text style={styles.tileValSmall} numberOfLines={1}>
              ntfy.sh
            </Text>
            <Text style={styles.tileTopic} numberOfLines={2}>
              {settings.ntfyTopic || 'Im Setup konfigurieren'}
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Action Picker Modal for Button Gestures */}
      <Modal
        visible={Boolean(pickingGesture)}
        transparent
        animationType="fade"
        onRequestClose={() => setPickingGesture(null)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setPickingGesture(null)}
        >
          <View style={styles.modalSheet} onStartShouldSetResponder={() => true}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{pickingGesture?.title}</Text>
              <TouchableOpacity onPress={() => setPickingGesture(null)}>
                <Ionicons name="close" size={22} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
            {ACTION_META.map((opt) => {
              const current = pickingGesture
                ? (settings[pickingGesture.key] as HardwareButtonAlarmAction | undefined)
                : undefined;
              const selected = current === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  onPress={() => {
                    if (pickingGesture) {
                      onChangeButtonGestureAction(pickingGesture.key, opt.key);
                    }
                    setPickingGesture(null);
                  }}
                  style={[
                    styles.modalOption,
                    selected && {
                      backgroundColor: `${opt.color}22`,
                      borderColor: opt.color,
                    },
                  ]}
                >
                  <Ionicons name={opt.icon} size={18} color={opt.color} />
                  <Text style={styles.modalOptionText}>{opt.label}</Text>
                  {selected && <Ionicons name="checkmark" size={18} color={opt.color} />}
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  scrollContent: { padding: 16, paddingBottom: 32 },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    marginBottom: 14,
  },
  alertIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  alertSub: { color: '#E2E8F0', fontSize: 12, marginTop: 2 },
  alertDismiss: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  alertDismissText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 18,
  },
  cardTopHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  notifyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    paddingLeft: 8,
    paddingRight: 2,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
  cardSub: { color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  segmentBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    padding: 4,
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: 9,
  },
  segmentBtnActive: {
    backgroundColor: COLORS.surfaceElevated,
  },
  segDot: { width: 6, height: 6, borderRadius: 3 },
  segmentText: { color: COLORS.textMuted, fontSize: 12, fontWeight: '700' },
  segmentTextActive: { color: COLORS.text, fontWeight: '800' },
  segmentBody: { marginTop: 14 },
  switchHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  inlineLabel: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  inlineHint: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
  subLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginTop: 8,
    marginBottom: 8,
  },
  presetRow: { flexDirection: 'row', gap: 7 },
  presetBtn: {
    flex: 1,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 9,
    alignItems: 'center',
  },
  presetLabel: { color: COLORS.text, fontSize: 12, fontWeight: '700' },
  presetSub: { color: COLORS.textMuted, fontSize: 10, marginTop: 2 },
  fineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    gap: 8,
  },
  fineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: COLORS.surfaceAlt,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  fineBtnText: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '700' },
  fineVal: { fontSize: 13, fontWeight: '800', minWidth: 66, textAlign: 'center' },
  hwIntro: { color: COLORS.textMuted, fontSize: 12, marginBottom: 10, lineHeight: 17 },
  hwGroup: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 10,
  },
  hwGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  hwBadge: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  hwBadgeText: { color: COLORS.primary, fontSize: 11, fontWeight: '800' },
  hwGroupTitle: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  gestureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  gestureLabel: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
  gestureHint: { color: COLORS.textMuted, fontSize: 10, marginTop: 1 },
  gestureValuePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  gestureValueText: { fontSize: 12, fontWeight: '700' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  sectionSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  pingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  pingBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  heroCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  heroLabel: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  heroValue: { fontSize: 28, fontWeight: '800' },
  barTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.surfaceAlt,
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: 4 },
  scaleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 5,
  },
  scaleText: { color: COLORS.textMuted, fontSize: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    width: '48%',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  tileHeader: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  tileName: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  tileVal: { color: COLORS.text, fontSize: 23, fontWeight: '800', marginTop: 2 },
  tileValSmall: { color: COLORS.success, fontSize: 17, fontWeight: '800', marginTop: 2 },
  tileMeta: { color: COLORS.textMuted, fontSize: 10, marginTop: 2 },
  tileTopic: { color: COLORS.textSecondary, fontSize: 11, lineHeight: 15 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
    padding: 14,
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  modalTitle: { color: COLORS.text, fontSize: 16, fontWeight: '800' },
  modalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalOptionText: { flex: 1, color: COLORS.text, fontSize: 14, fontWeight: '600' },
});
