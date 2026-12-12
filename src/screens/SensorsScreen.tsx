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
import { COLORS, XDK_EVENTS } from '../theme';
import {
  SensorTelemetry,
  SensorThresholds,
  XdkEventCode,
} from '../types';

interface SensorsScreenProps {
  demoMode: boolean;
  telemetry: SensorTelemetry;
  thresholds: SensorThresholds;
  onUpdateThresholds: (patch: Partial<SensorThresholds>) => void;
  onSimulateEvent: (code: XdkEventCode) => void;
  onRequestPing: () => void;
}

export function SensorsScreen({
  demoMode,
  telemetry,
  thresholds,
  onUpdateThresholds,
  onSimulateEvent,
  onRequestPing,
}: SensorsScreenProps) {
  const adjust = (
    key: 'darkBelowLux' | 'brightAboveLux' | 'tempAboveC' | 'humidityAbovePct',
    delta: number,
    min: number,
    max: number
  ) => {
    const next = Math.max(min, Math.min(max, thresholds[key] + delta));
    onUpdateThresholds({ [key]: next });
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Live Telemetry Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View>
              <Text style={styles.cardTitle}>Live XDK-Sensoren</Text>
              <Text style={styles.cardSub}>
                {telemetry.updatedAt
                  ? `Aktualisiert: ${new Date(telemetry.updatedAt).toLocaleTimeString('de-DE')}`
                  : 'Wartet auf Daten vom Bosch XDK 110'}
              </Text>
            </View>
            <TouchableOpacity onPress={onRequestPing} style={styles.pingBtn}>
              <Ionicons name="refresh" size={15} color="#FFFFFF" />
              <Text style={styles.pingBtnText}>Ping</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.grid}>
            <View style={styles.metricBox}>
              <Ionicons name="thermometer-outline" size={20} color={COLORS.danger} />
              <Text style={styles.metricVal}>
                {telemetry.temperatureC != null
                  ? `${telemetry.temperatureC.toFixed(1)} °C`
                  : '—'}
              </Text>
              <Text style={styles.metricLabel}>Temperatur (BME280)</Text>
            </View>

            <View style={styles.metricBox}>
              <Ionicons name="water-outline" size={20} color={COLORS.cyan} />
              <Text style={styles.metricVal}>
                {telemetry.humidityPct != null
                  ? `${Math.round(telemetry.humidityPct)} %`
                  : '—'}
              </Text>
              <Text style={styles.metricLabel}>Luftfeuchte (BME280)</Text>
            </View>

            <View style={styles.metricBox}>
              <Ionicons name="sunny-outline" size={20} color={COLORS.warning} />
              <Text style={styles.metricVal}>
                {telemetry.lightLux != null
                  ? `${Math.round(telemetry.lightLux)} lx`
                  : '—'}
              </Text>
              <Text style={styles.metricLabel}>Licht (MAX44009)</Text>
            </View>

            <View style={styles.metricBox}>
              <Ionicons name="battery-half-outline" size={20} color={COLORS.success} />
              <Text style={styles.metricVal}>
                {telemetry.batteryPct != null ? `${telemetry.batteryPct} %` : '—'}
              </Text>
              <Text style={styles.metricLabel}>XDK Akku</Text>
            </View>
          </View>
        </View>

        {/* Threshold Settings */}
        <View style={styles.card}>
          <View style={styles.switchRow}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.cardTitle}>Schwellwerte in App auswerten</Text>
              <Text style={styles.cardSub}>
                Löst DRK / BRT / TMP / HUM automatisch aus, sobald XDK-Telemetrie Grenzwerte überschreitet.
              </Text>
            </View>
            <Switch
              value={thresholds.evaluateInApp}
              onValueChange={(v) => onUpdateThresholds({ evaluateInApp: v })}
              trackColor={{ false: COLORS.border, true: COLORS.primary }}
            />
          </View>

          <View style={styles.thresholdRow}>
            <Text style={styles.thresholdLabel}>Dunkelheit (DRK) unter</Text>
            <View style={styles.stepper}>
              <TouchableOpacity
                onPress={() => adjust('darkBelowLux', -5, 0, 500)}
                style={styles.stepBtn}
              >
                <Ionicons name="remove" size={16} color={COLORS.text} />
              </TouchableOpacity>
              <Text style={styles.stepVal}>{thresholds.darkBelowLux} lx</Text>
              <TouchableOpacity
                onPress={() => adjust('darkBelowLux', 5, 0, 500)}
                style={styles.stepBtn}
              >
                <Ionicons name="add" size={16} color={COLORS.text} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.thresholdRow}>
            <Text style={styles.thresholdLabel}>Hell (BRT) über</Text>
            <View style={styles.stepper}>
              <TouchableOpacity
                onPress={() => adjust('brightAboveLux', -25, 20, 5000)}
                style={styles.stepBtn}
              >
                <Ionicons name="remove" size={16} color={COLORS.text} />
              </TouchableOpacity>
              <Text style={styles.stepVal}>{thresholds.brightAboveLux} lx</Text>
              <TouchableOpacity
                onPress={() => adjust('brightAboveLux', 25, 20, 5000)}
                style={styles.stepBtn}
              >
                <Ionicons name="add" size={16} color={COLORS.text} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.thresholdRow}>
            <Text style={styles.thresholdLabel}>Temperatur (TMP) über</Text>
            <View style={styles.stepper}>
              <TouchableOpacity
                onPress={() => adjust('tempAboveC', -1, 5, 60)}
                style={styles.stepBtn}
              >
                <Ionicons name="remove" size={16} color={COLORS.text} />
              </TouchableOpacity>
              <Text style={styles.stepVal}>{thresholds.tempAboveC} °C</Text>
              <TouchableOpacity
                onPress={() => adjust('tempAboveC', 1, 5, 60)}
                style={styles.stepBtn}
              >
                <Ionicons name="add" size={16} color={COLORS.text} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.thresholdRow}>
            <Text style={styles.thresholdLabel}>Luftfeuchte (HUM) über</Text>
            <View style={styles.stepper}>
              <TouchableOpacity
                onPress={() => adjust('humidityAbovePct', -2, 20, 95)}
                style={styles.stepBtn}
              >
                <Ionicons name="remove" size={16} color={COLORS.text} />
              </TouchableOpacity>
              <Text style={styles.stepVal}>{thresholds.humidityAbovePct} %</Text>
              <TouchableOpacity
                onPress={() => adjust('humidityAbovePct', 2, 20, 95)}
                style={styles.stepBtn}
              >
                <Ionicons name="add" size={16} color={COLORS.text} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Virtual XDK Event Simulator */}
        <View style={styles.card}>
          <View style={styles.simHeader}>
            <Ionicons name="hardware-chip-outline" size={18} color={COLORS.warning} />
            <Text style={styles.cardTitle}>XDK Event-Simulator</Text>
          </View>
          <Text style={styles.cardSub}>
            {demoMode
              ? 'Demo-Modus aktiv: Tippe ein Event an, um sofort den zugeordneten iPhone-Kurzbefehl auszulösen.'
              : 'Auch ohne XDK-Tastendruck kannst du hier jedes Event einmal direkt simulieren.'}
          </Text>

          <View style={styles.simGrid}>
            {XDK_EVENTS.map((ev) => (
              <TouchableOpacity
                key={ev.code}
                onPress={() => onSimulateEvent(ev.code)}
                style={styles.simBtn}
              >
                <Ionicons name={ev.defaultIcon} size={18} color={ev.defaultColor} />
                <Text style={styles.simBtnText} numberOfLines={1}>
                  {ev.shortLabel}
                </Text>
                <Text style={styles.simBtnCode}>{ev.code}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  scrollContent: { padding: 16, paddingBottom: 32 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  cardTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
  cardSub: { color: COLORS.textSecondary, fontSize: 12, marginTop: 3 },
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
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metricBox: {
    width: '48%',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 14,
    padding: 12,
    gap: 4,
  },
  metricVal: { color: COLORS.text, fontSize: 22, fontWeight: '800', marginTop: 4 },
  metricLabel: { color: COLORS.textMuted, fontSize: 11 },
  switchRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  thresholdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  thresholdLabel: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepVal: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '800',
    minWidth: 56,
    textAlign: 'center',
  },
  simHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  simGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  simBtn: {
    width: '31%',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 4,
  },
  simBtnText: { color: COLORS.text, fontSize: 11, fontWeight: '700' },
  simBtnCode: { color: COLORS.textMuted, fontSize: 10 },
});
