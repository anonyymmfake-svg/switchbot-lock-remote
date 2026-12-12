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
import { ActivityLogEntry, LogCategory } from '../types';

interface LogScreenProps {
  logs: ActivityLogEntry[];
  onClearLogs: () => void;
}

type LogFilter = 'all' | LogCategory;

const FILTERS: { key: LogFilter; label: string }[] = [
  { key: 'all', label: 'Alle' },
  { key: 'button', label: 'Taster' },
  { key: 'sensor', label: 'Sensoren' },
  { key: 'shortcut', label: 'Kurzbefehle' },
  { key: 'webhook', label: 'Webhooks' },
  { key: 'ble', label: 'BLE' },
  { key: 'error', label: 'Fehler' },
];

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('de-DE', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function LogScreen({ logs, onClearLogs }: LogScreenProps) {
  const [filter, setFilter] = useState<LogFilter>('all');

  const filtered = useMemo(() => {
    if (filter === 'all') return logs;
    return logs.filter((l) => l.category === filter);
  }, [logs, filter]);

  const confirmClear = () => {
    Alert.alert('Log leeren?', 'Alle Einträge im Aktivitäts-Log löschen?', [
      { text: 'Abbrechen', style: 'cancel' },
      { text: 'Leeren', style: 'destructive', onPress: onClearLogs },
    ]);
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Aktivitäts-Log</Text>
            <Text style={styles.sub}>
              {filtered.length} von {logs.length} Einträgen
            </Text>
          </View>
          {logs.length > 0 && (
            <TouchableOpacity onPress={confirmClear} style={styles.clearBtn}>
              <Ionicons name="trash-outline" size={15} color={COLORS.danger} />
              <Text style={styles.clearBtnText}>Leeren</Text>
            </TouchableOpacity>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <TouchableOpacity
                key={f.key}
                onPress={() => setFilter(f.key)}
                style={[
                  styles.filterChip,
                  active && { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    active && { color: '#FFFFFF', fontWeight: '700' },
                  ]}
                >
                  {f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {filtered.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="document-text-outline" size={32} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>Noch keine Einträge</Text>
            <Text style={styles.emptySub}>
              Sobald der XDK ein Event sendet oder ein Kurzbefehl startet, erscheint es hier.
            </Text>
          </View>
        ) : (
          filtered.map((entry) => {
            const color = !entry.success
              ? COLORS.danger
              : entry.category === 'shortcut' || entry.category === 'webhook'
              ? COLORS.success
              : entry.category === 'ble'
              ? COLORS.primary
              : entry.category === 'sensor'
              ? COLORS.warning
              : COLORS.cyan;

            const icon = !entry.success
              ? 'alert-circle'
              : entry.category === 'shortcut'
              ? 'layers'
              : entry.category === 'webhook'
              ? 'globe'
              : entry.category === 'ble'
              ? 'bluetooth'
              : entry.category === 'sensor'
              ? 'pulse'
              : 'radio-button-on';

            return (
              <View key={entry.id} style={styles.logItem}>
                <View style={[styles.iconWrap, { backgroundColor: `${color}22` }]}>
                  <Ionicons name={icon} size={18} color={color} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.topRow}>
                    <Text style={styles.logTitle} numberOfLines={1}>
                      {entry.title}
                    </Text>
                    <Text style={styles.logTime}>{formatTime(entry.timestamp)}</Text>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  title: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  sub: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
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
  filterText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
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
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topRow: {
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
