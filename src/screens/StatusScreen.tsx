import React, { useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme';
import {
  ActivityLogEntry,
  AutoRefreshInterval,
  LockStatus,
  LogCategory,
} from '../types';

interface StatusScreenProps {
  status: LockStatus | null;
  statusLoading: boolean;
  autoRefreshSeconds: AutoRefreshInterval;
  logs: ActivityLogEntry[];
  onRefreshStatus: () => void;
  onChangeAutoRefresh: (sec: AutoRefreshInterval) => void;
  onClearLogs: () => void;
}

type LogFilter = 'all' | LogCategory;

const FILTER_OPTIONS: { key: LogFilter; label: string }[] = [
  { key: 'all', label: 'Alle' },
  { key: 'button', label: 'Buttons' },
  { key: 'macro', label: 'Makros' },
  { key: 'timer', label: 'Timer' },
  { key: 'error', label: 'Fehler' },
];

const REFRESH_OPTIONS: { value: AutoRefreshInterval; label: string }[] = [
  { value: 0, label: 'Aus' },
  { value: 15, label: '15s' },
  { value: 30, label: '30s' },
  { value: 60, label: '60s' },
];

function formatTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString('de-DE', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function StatusScreen({
  status,
  statusLoading,
  autoRefreshSeconds,
  logs,
  onRefreshStatus,
  onChangeAutoRefresh,
  onClearLogs,
}: StatusScreenProps) {
  const [filter, setFilter] = useState<LogFilter>('all');

  const filteredLogs = useMemo(() => {
    if (filter === 'all') return logs;
    return logs.filter((l) => l.category === filter);
  }, [logs, filter]);

  const handleConfirmClear = () => {
    Alert.alert('Log leeren?', 'Alle Einträge im Aktivitäts-Log werden gelöscht.', [
      { text: 'Abbrechen', style: 'cancel' },
      { text: 'Leeren', style: 'destructive', onPress: onClearLogs },
    ]);
  };

  const battery = status?.battery;
  const batteryColor =
    battery == null
      ? COLORS.textMuted
      : battery < 20
      ? COLORS.danger
      : battery < 45
      ? COLORS.warning
      : COLORS.success;

  const lockStateLower = (status?.lockState || '').toLowerCase();

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Live Status Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View>
              <Text style={styles.cardTitle}>Live-Status</Text>
              <Text style={styles.cardSub}>
                {status?.fetchedAt
                  ? `Zuletzt aktualisiert: ${formatTimestamp(status.fetchedAt)}`
                  : 'Noch nicht abgerufen'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onRefreshStatus}
              disabled={statusLoading}
              style={styles.refreshBtn}
            >
              <Ionicons
                name="refresh"
                size={16}
                color="#FFFFFF"
              />
              <Text style={styles.refreshBtnText}>
                {statusLoading ? 'Lade…' : 'Aktualisieren'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Battery Bar */}
          <View style={styles.batteryBox}>
            <View style={styles.batteryRow}>
              <View style={styles.rowLeft}>
                <Ionicons name="battery-charging" size={18} color={batteryColor} />
                <Text style={styles.metricLabel}>Batteriestand</Text>
              </View>
              <Text style={[styles.batteryValue, { color: batteryColor }]}>
                {battery != null ? `${battery}%` : '—'}
              </Text>
            </View>
            <View style={styles.batteryTrack}>
              <View
                style={[
                  styles.batteryFill,
                  {
                    width: `${Math.max(0, Math.min(100, battery ?? 0))}%`,
                    backgroundColor: batteryColor,
                  },
                ]}
              />
            </View>
          </View>

          {/* Detail Rows */}
          <View style={styles.grid}>
            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>Schloss-Status</Text>
              <Text
                style={[
                  styles.gridValue,
                  lockStateLower === 'jammed' && { color: COLORS.warning },
                ]}
              >
                {status?.lockState || '—'}
              </Text>
            </View>
            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>Türsensor</Text>
              <Text style={styles.gridValue}>{status?.doorState || '—'}</Text>
            </View>
            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>Kalibrierung</Text>
              <Text style={styles.gridValue}>
                {status?.calibrate == null
                  ? '—'
                  : status.calibrate
                  ? 'Kalibriert'
                  : 'Nicht kalibriert'}
              </Text>
            </View>
            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>Firmware</Text>
              <Text style={styles.gridValue}>{status?.version || '—'}</Text>
            </View>
          </View>

          {lockStateLower === 'jammed' && (
            <View style={styles.jammedNote}>
              <Ionicons name="information-circle" size={16} color={COLORS.warning} />
              <Text style={styles.jammedNoteText}>
                „jammed“ tritt bei LED-Umbauten standardmäßig auf, weil der fehlende Motor keinen Endanschlag erreicht.
              </Text>
            </View>
          )}

          {/* Auto-Refresh Selector */}
          <Text style={styles.subLabel}>Auto-Refresh Intervall</Text>
          <View style={styles.refreshRow}>
            {REFRESH_OPTIONS.map((opt) => {
              const active = autoRefreshSeconds === opt.value;
              return (
                <TouchableOpacity
                  key={opt.value}
                  onPress={() => onChangeAutoRefresh(opt.value)}
                  style={[
                    styles.intervalBtn,
                    active && {
                      backgroundColor: COLORS.primarySoft,
                      borderColor: COLORS.primary,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.intervalText,
                      active && { color: COLORS.primary, fontWeight: '700' },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Activity Log */}
        <View style={styles.logHeader}>
          <View>
            <Text style={styles.sectionTitle}>Aktivitäts-Log</Text>
            <Text style={styles.sectionHint}>
              {filteredLogs.length} von {logs.length} Einträgen
            </Text>
          </View>
          {logs.length > 0 && (
            <TouchableOpacity onPress={handleConfirmClear} style={styles.clearBtn}>
              <Ionicons name="trash-outline" size={15} color={COLORS.danger} />
              <Text style={styles.clearBtnText}>Leeren</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {FILTER_OPTIONS.map((f) => {
            const active = filter === f.key;
            return (
              <TouchableOpacity
                key={f.key}
                onPress={() => setFilter(f.key)}
                style={[
                  styles.filterChip,
                  active && {
                    backgroundColor: COLORS.primary,
                    borderColor: COLORS.primary,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    active && { color: '#FFFFFF', fontWeight: '700' },
                  ]}
                >
                  {f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {filteredLogs.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="document-text-outline" size={30} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>Keine Log-Einträge</Text>
            <Text style={styles.emptySub}>
              Sobald du Buttons, Makros oder Timer auslöst, erscheinen sie hier.
            </Text>
          </View>
        ) : (
          filteredLogs.map((entry) => {
            const color = !entry.success
              ? COLORS.danger
              : entry.category === 'macro'
              ? COLORS.purple
              : entry.category === 'timer'
              ? COLORS.cyan
              : COLORS.success;

            const icon = !entry.success
              ? 'alert-circle'
              : entry.category === 'macro'
              ? 'git-network'
              : entry.category === 'timer'
              ? 'timer'
              : 'bulb';

            return (
              <View key={entry.id} style={styles.logItem}>
                <View style={[styles.logIconWrap, { backgroundColor: `${color}22` }]}>
                  <Ionicons name={icon} size={18} color={color} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.logTopRow}>
                    <Text style={styles.logTitle} numberOfLines={1}>
                      {entry.title}
                    </Text>
                    <Text style={styles.logTime}>{formatTimestamp(entry.timestamp)}</Text>
                  </View>
                  <Text style={styles.logDetail}>{entry.detail}</Text>
                </View>
              </View>
            );
          })
        )}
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
    marginBottom: 20,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  cardTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  cardSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  refreshBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  batteryBox: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  batteryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metricLabel: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600' },
  batteryValue: { fontSize: 17, fontWeight: '800' },
  batteryTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.border,
    overflow: 'hidden',
  },
  batteryFill: { height: '100%', borderRadius: 4 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  gridItem: {
    width: '48%',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    padding: 12,
  },
  gridLabel: { color: COLORS.textMuted, fontSize: 11, marginBottom: 4 },
  gridValue: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  jammedNote: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: COLORS.warningSoft,
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
  },
  jammedNoteText: { flex: 1, color: '#FDE68A', fontSize: 12, lineHeight: 17 },
  subLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 16,
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  refreshRow: { flexDirection: 'row', gap: 8 },
  intervalBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  intervalText: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600' },
  logHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  sectionHint: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: COLORS.dangerSoft,
  },
  clearBtnText: { color: COLORS.danger, fontSize: 12, fontWeight: '700' },
  filterRow: { gap: 8, paddingBottom: 12 },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  logItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
  },
  logIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  logTitle: { color: COLORS.text, fontSize: 14, fontWeight: '700', flex: 1 },
  logTime: { color: COLORS.textMuted, fontSize: 11 },
  logDetail: { color: COLORS.textSecondary, fontSize: 12, marginTop: 3 },
  emptyBox: {
    alignItems: 'center',
    padding: 28,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyTitle: { color: COLORS.text, fontSize: 15, fontWeight: '700', marginTop: 8 },
  emptySub: { color: COLORS.textSecondary, fontSize: 12, textAlign: 'center', marginTop: 4 },
});
