import React from 'react';
import {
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
  HardwareButtonAlarmAction,
  SensorTelemetry,
} from '../types';

interface SensorsScreenProps {
  settings: AppSettings;
  connectionState: BleConnectionState;
  connectedDeviceName: string;
  telemetry: SensorTelemetry;
  lastMotionAt: string | null;
  onToggleMotionAlarm: (enabled: boolean) => void;
  onToggleMotionNotify: (enabled: boolean) => void;
  onChangeSensitivity: (mg: number) => void;
  onChangeButtonAlarmAction: (button: 1 | 2, action: HardwareButtonAlarmAction) => void;
  onClearMotionAlert: () => void;
  onRequestPing: () => void;
  onGoConnect: () => void;
}

const BUTTON_ALARM_OPTIONS: {
  key: HardwareButtonAlarmAction;
  label: string;
  activeColor: string;
}[] = [
  { key: 'arm', label: 'Ein', activeColor: COLORS.danger },
  { key: 'disarm', label: 'Aus', activeColor: COLORS.success },
  { key: 'toggle', label: 'Wechsel', activeColor: COLORS.primary },
  { key: 'none', label: 'Inaktiv', activeColor: COLORS.textSecondary },
];

const SENSITIVITY_PRESETS = [
  { label: 'Extrem', mg: 100, hint: 'leichtes Antippen' },
  { label: 'Hoch', mg: 220, hint: 'Anheben / Kippen' },
  { label: 'Mittel', mg: 450, hint: 'Bewegen / Klopfen' },
  { label: 'Grob', mg: 900, hint: 'Schütteln' },
];

function clampPct(val: number, min: number, max: number): number {
  return Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
}

export function SensorsScreen({
  settings,
  connectionState,
  connectedDeviceName,
  telemetry,
  lastMotionAt,
  onToggleMotionAlarm,
  onToggleMotionNotify,
  onChangeSensitivity,
  onChangeButtonAlarmAction,
  onClearMotionAlert,
  onRequestPing,
  onGoConnect,
}: SensorsScreenProps) {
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

  const adjustSensitivity = (delta: number) => {
    const next = Math.max(60, Math.min(1800, settings.motionSensitivityMg + delta));
    onChangeSensitivity(next);
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Motion Alert Banner (if triggered) */}
        {lastMotionAt && (
          <View style={styles.alertBanner}>
            <View style={styles.alertIconWrap}>
              <Ionicons name="warning" size={22} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.alertTitle}>Bewegung am XDK erkannt!</Text>
              <Text style={styles.alertSub}>
                Ausgelöst um {new Date(lastMotionAt).toLocaleTimeString('de-DE')}
              </Text>
            </View>
            <TouchableOpacity onPress={onClearMotionAlert} style={styles.alertDismiss}>
              <Text style={styles.alertDismissText}>OK</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Motion Alarm Card */}
        <View
          style={[
            styles.card,
            settings.motionAlarmEnabled && { borderColor: `${COLORS.danger}66` },
          ]}
        >
          <View style={styles.cardHeader}>
            <View style={styles.titleRow}>
              <View
                style={[
                  styles.iconCircle,
                  {
                    backgroundColor: settings.motionAlarmEnabled
                      ? COLORS.dangerSoft
                      : COLORS.surfaceAlt,
                  },
                ]}
              >
                <Ionicons
                  name={settings.motionAlarmEnabled ? 'shield-checkmark' : 'shield-outline'}
                  size={20}
                  color={settings.motionAlarmEnabled ? COLORS.danger : COLORS.textMuted}
                />
              </View>
              <View>
                <Text style={styles.cardTitle}>Bewegungsalarm</Text>
                <Text style={styles.cardSub}>
                  {settings.motionAlarmEnabled
                    ? `Scharf • Schwelle ${settings.motionSensitivityMg} mg`
                    : 'Aktuell unscharf (deaktiviert)'}
                </Text>
              </View>
            </View>

            <Switch
              value={settings.motionAlarmEnabled}
              onValueChange={onToggleMotionAlarm}
              trackColor={{ false: COLORS.border, true: COLORS.danger }}
            />
          </View>

          <View style={styles.inlineSwitchRow}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.inlineLabel}>iPhone-Nachricht bei Bewegung</Text>
              <Text style={styles.inlineHint}>
                Sofortige Mitteilung (auch im Hintergrund / Sperrbildschirm)
              </Text>
            </View>
            <Switch
              value={settings.motionNotifyOnPhone}
              onValueChange={onToggleMotionNotify}
              trackColor={{ false: COLORS.border, true: COLORS.primary }}
            />
          </View>

          {/* Sensitivity Presets */}
          <Text style={styles.subLabel}>Empfindlichkeit (live am XDK anpassbar)</Text>
          <View style={styles.presetRow}>
            {SENSITIVITY_PRESETS.map((p) => {
              const active = settings.motionSensitivityMg === p.mg;
              return (
                <TouchableOpacity
                  key={p.label}
                  onPress={() => onChangeSensitivity(p.mg)}
                  style={[
                    styles.presetBtn,
                    active && {
                      backgroundColor: COLORS.primarySoft,
                      borderColor: COLORS.primary,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.presetLabel,
                      active && { color: COLORS.primary, fontWeight: '800' },
                    ]}
                  >
                    {p.label}
                  </Text>
                  <Text style={styles.presetSub}>{p.mg} mg</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Fine tuning */}
          <View style={styles.fineRow}>
            <TouchableOpacity
              onPress={() => adjustSensitivity(-20)}
              style={styles.fineBtn}
            >
              <Ionicons name="remove" size={16} color={COLORS.text} />
              <Text style={styles.fineBtnText}>Empfindlicher</Text>
            </TouchableOpacity>
            <Text style={styles.fineVal}>{settings.motionSensitivityMg} mg</Text>
            <TouchableOpacity
              onPress={() => adjustSensitivity(20)}
              style={styles.fineBtn}
            >
              <Text style={styles.fineBtnText}>Unempfindlicher</Text>
              <Ionicons name="add" size={16} color={COLORS.text} />
            </TouchableOpacity>
          </View>

          {/* Hardware Buttons (B1 & B2) Alarm Mapping */}
          <View style={styles.hwSection}>
            <Text style={styles.subLabel}>XDK-Tasten (Alarm direkt am Gerät)</Text>

            <View style={styles.hwRow}>
              <View style={styles.hwBadge}>
                <Text style={styles.hwBadgeText}>B1</Text>
              </View>
              <View style={styles.hwPills}>
                {BUTTON_ALARM_OPTIONS.map((opt) => {
                  const active = (settings.button1AlarmAction ?? 'arm') === opt.key;
                  return (
                    <TouchableOpacity
                      key={`b1-${opt.key}`}
                      onPress={() => onChangeButtonAlarmAction(1, opt.key)}
                      style={[
                        styles.hwPill,
                        active && {
                          backgroundColor: `${opt.activeColor}26`,
                          borderColor: opt.activeColor,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.hwPillText,
                          active && { color: opt.activeColor, fontWeight: '800' },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={styles.hwRow}>
              <View style={styles.hwBadge}>
                <Text style={styles.hwBadgeText}>B2</Text>
              </View>
              <View style={styles.hwPills}>
                {BUTTON_ALARM_OPTIONS.map((opt) => {
                  const active = (settings.button2AlarmAction ?? 'disarm') === opt.key;
                  return (
                    <TouchableOpacity
                      key={`b2-${opt.key}`}
                      onPress={() => onChangeButtonAlarmAction(2, opt.key)}
                      style={[
                        styles.hwPill,
                        active && {
                          backgroundColor: `${opt.activeColor}26`,
                          borderColor: opt.activeColor,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.hwPillText,
                          active && { color: opt.activeColor, fontWeight: '800' },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <Text style={styles.hwHint}>
              Kurz drücken am XDK steuert den Alarm direkt (auch ohne iPhone-Verbindung).
            </Text>
          </View>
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
                    width: `${lux != null ? clampPct(lux, 0, 1000) : 0}%`,
                    backgroundColor: COLORS.warning,
                  },
                ]}
              />
            </View>
            <Text style={styles.tileMeta}>MAX44009 Lux</Text>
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
            <Text style={styles.tileMeta}>BMA280 (Schwelle {settings.motionSensitivityMg})</Text>
          </View>

          {/* Noise / Microphone */}
          <View style={styles.tile}>
            <View style={styles.tileHeader}>
              <Ionicons name="mic" size={19} color={COLORS.primary} />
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
                    width: `${noise != null ? clampPct(noise, 0, 300) : 0}%`,
                    backgroundColor: COLORS.primary,
                  },
                ]}
              />
            </View>
            <Text style={styles.tileMeta}>AKU340 Mikrofon</Text>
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
    backgroundColor: '#7F1D1D',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.danger,
    marginBottom: 14,
  },
  alertIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  alertSub: { color: '#FECACA', fontSize: 12, marginTop: 2 },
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
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
  cardSub: { color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  inlineSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  inlineLabel: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
  inlineHint: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
  subLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginTop: 10,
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
  fineVal: { color: COLORS.primary, fontSize: 13, fontWeight: '800', minWidth: 64, textAlign: 'center' },
  hwSection: {
    marginTop: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  hwRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  hwBadge: {
    width: 34,
    height: 30,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hwBadgeText: { color: COLORS.text, fontSize: 12, fontWeight: '800' },
  hwPills: { flex: 1, flexDirection: 'row', gap: 6 },
  hwPill: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  hwPillText: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '700' },
  hwHint: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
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
});
