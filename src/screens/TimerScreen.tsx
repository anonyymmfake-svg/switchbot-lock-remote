import React, { useState } from 'react';
import {
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, WEEKDAY_LABELS } from '../theme';
import {
  CountdownState,
  LockCommand,
  Macro,
  ScheduleItem,
  ScheduleTarget,
} from '../types';

interface TimerScreenProps {
  macros: Macro[];
  countdown: CountdownState | null;
  schedules: ScheduleItem[];
  onStartCountdown: (seconds: number, target: ScheduleTarget, label: string) => void;
  onCancelCountdown: () => void;
  onSaveSchedules: (next: ScheduleItem[]) => void;
}

const PRESETS = [
  { label: '5s', seconds: 5 },
  { label: '15s', seconds: 15 },
  { label: '1m', seconds: 60 },
  { label: '5m', seconds: 300 },
];

function formatTime(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatHHMM(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function TimerScreen({
  macros,
  countdown,
  schedules,
  onStartCountdown,
  onCancelCountdown,
  onSaveSchedules,
}: TimerScreenProps) {
  // Quick countdown inputs
  const [minutesStr, setMinutesStr] = useState('0');
  const [secondsStr, setSecondsStr] = useState('15');
  const [cdTarget, setCdTarget] = useState<ScheduleTarget>({
    type: 'command',
    command: 'unlock',
  });

  // Schedule modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [schedName, setSchedName] = useState('');
  const [timeStr, setTimeStr] = useState('20:00');
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4]);
  const [schedTarget, setSchedTarget] = useState<ScheduleTarget>({
    type: 'command',
    command: 'unlock',
  });

  const describeTarget = (target: ScheduleTarget): string => {
    if (target.type === 'command') {
      return `Befehl: ${target.command.toUpperCase()}`;
    }
    const found = macros.find((m) => m.id === target.macroId);
    return found ? `Makro: ${found.name}` : 'Makro (gelöscht)';
  };

  const handleStartCustomCountdown = () => {
    const mins = Math.max(0, parseInt(minutesStr || '0', 10) || 0);
    const secs = Math.max(0, parseInt(secondsStr || '0', 10) || 0);
    const total = mins * 60 + secs;
    if (total <= 0) {
      Alert.alert('Zeit ungültig', 'Bitte mindestens 1 Sekunde eingeben.');
      return;
    }
    onStartCountdown(total, cdTarget, describeTarget(cdTarget));
  };

  const openCreateSchedule = () => {
    setEditingId(null);
    setSchedName('');
    setTimeStr('20:00');
    setDays([0, 1, 2, 3, 4]);
    setSchedTarget({ type: 'command', command: 'unlock' });
    setModalVisible(true);
  };

  const openEditSchedule = (item: ScheduleItem) => {
    setEditingId(item.id);
    setSchedName(item.name);
    setTimeStr(formatHHMM(item.hour, item.minute));
    setDays([...item.days]);
    setSchedTarget(item.target);
    setModalVisible(true);
  };

  const toggleDay = (d: number) => {
    setDays((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort((a, b) => a - b)
    );
  };

  const handleSaveSchedule = () => {
    const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
    if (!match) {
      Alert.alert('Uhrzeit ungültig', 'Bitte im Format HH:MM eingeben (z. B. 07:30).');
      return;
    }
    const hour = parseInt(match[1], 10);
    const minute = parseInt(match[2], 10);
    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
      Alert.alert('Uhrzeit ungültig', 'Stunde 0–23 und Minute 0–59 erlaubt.');
      return;
    }
    if (days.length === 0) {
      Alert.alert('Wochentage fehlen', 'Bitte mindestens einen Wochentag auswählen.');
      return;
    }

    const nextItem: ScheduleItem = {
      id: editingId ?? `sched-${Date.now()}`,
      name: schedName.trim() || `Zeitplan ${formatHHMM(hour, minute)}`,
      hour,
      minute,
      days,
      enabled: true,
      target: schedTarget,
    };

    if (editingId) {
      onSaveSchedules(schedules.map((s) => (s.id === editingId ? nextItem : s)));
    } else {
      onSaveSchedules([...schedules, nextItem]);
    }
    setModalVisible(false);
  };

  const toggleScheduleEnabled = (id: string, enabled: boolean) => {
    onSaveSchedules(schedules.map((s) => (s.id === id ? { ...s, enabled } : s)));
  };

  const deleteSchedule = (item: ScheduleItem) => {
    Alert.alert('Zeitplan löschen?', `"${item.name}" entfernen?`, [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Löschen',
        style: 'destructive',
        onPress: () => onSaveSchedules(schedules.filter((s) => s.id !== item.id)),
      },
    ]);
  };

  const renderTargetPicker = (
    value: ScheduleTarget,
    onChange: (next: ScheduleTarget) => void
  ) => (
    <View>
      <View style={styles.cmdRow}>
        {(['unlock', 'lock', 'deadbolt'] as LockCommand[]).map((cmd) => {
          const active = value.type === 'command' && value.command === cmd;
          return (
            <TouchableOpacity
              key={cmd}
              onPress={() => onChange({ type: 'command', command: cmd })}
              style={[
                styles.targetChip,
                active && { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary },
              ]}
            >
              <Text
                style={[
                  styles.targetChipText,
                  active && { color: COLORS.primary, fontWeight: '700' },
                ]}
              >
                {cmd}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {macros.length > 0 && (
        <View style={styles.macroTargetWrap}>
          {macros.map((m) => {
            const active = value.type === 'macro' && value.macroId === m.id;
            return (
              <TouchableOpacity
                key={m.id}
                onPress={() => onChange({ type: 'macro', macroId: m.id })}
                style={[
                  styles.macroTargetChip,
                  active && {
                    backgroundColor: COLORS.purpleSoft,
                    borderColor: COLORS.purple,
                  },
                ]}
              >
                <Ionicons
                  name="git-network-outline"
                  size={13}
                  color={active ? COLORS.purple : COLORS.textSecondary}
                />
                <Text
                  style={[
                    styles.targetChipText,
                    active && { color: COLORS.purple, fontWeight: '700' },
                  ]}
                  numberOfLines={1}
                >
                  {m.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Quick Countdown Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Schnell-Countdown</Text>
          <Text style={styles.cardSub}>
            Löst einen Einzelbefehl oder ein Makro nach Ablauf der Zeit aus.
          </Text>

          {countdown?.active ? (
            <View style={styles.activeCountdownBox}>
              <Text style={styles.countdownDigits}>
                {formatTime(countdown.remainingSeconds)}
              </Text>
              <Text style={styles.countdownTarget}>{countdown.label}</Text>
              <TouchableOpacity
                onPress={onCancelCountdown}
                style={styles.cancelCountdownBtn}
              >
                <Ionicons name="close-circle" size={18} color="#FFFFFF" />
                <Text style={styles.cancelCountdownText}>Countdown abbrechen</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <View style={styles.timeInputRow}>
                <View style={styles.timeField}>
                  <Text style={styles.timeLabel}>Minuten</Text>
                  <TextInput
                    style={styles.timeInput}
                    value={minutesStr}
                    onChangeText={setMinutesStr}
                    keyboardType="number-pad"
                    maxLength={3}
                  />
                </View>
                <Text style={styles.colon}>:</Text>
                <View style={styles.timeField}>
                  <Text style={styles.timeLabel}>Sekunden</Text>
                  <TextInput
                    style={styles.timeInput}
                    value={secondsStr}
                    onChangeText={setSecondsStr}
                    keyboardType="number-pad"
                    maxLength={2}
                  />
                </View>
              </View>

              <View style={styles.presetRow}>
                {PRESETS.map((p) => (
                  <TouchableOpacity
                    key={p.label}
                    onPress={() => {
                      setMinutesStr(String(Math.floor(p.seconds / 60)));
                      setSecondsStr(String(p.seconds % 60));
                    }}
                    style={styles.presetBtn}
                  >
                    <Text style={styles.presetText}>{p.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.subLabel}>Ziel-Aktion</Text>
              {renderTargetPicker(cdTarget, setCdTarget)}

              <TouchableOpacity
                onPress={handleStartCustomCountdown}
                style={styles.startBtn}
              >
                <Ionicons name="timer-outline" size={18} color="#FFFFFF" />
                <Text style={styles.startBtnText}>Countdown starten</Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        {/* Recurring Schedules */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Zeitpläne (Mo–So)</Text>
            <Text style={styles.sectionHint}>
              Aktiv solange die App geöffnet ist
            </Text>
          </View>
          <TouchableOpacity onPress={openCreateSchedule} style={styles.addBtn}>
            <Ionicons name="add" size={18} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Neu</Text>
          </TouchableOpacity>
        </View>

        {schedules.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="calendar-outline" size={32} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>Keine Zeitpläne</Text>
            <Text style={styles.emptySub}>
              Lege wiederkehrende Tages- oder Wochenzeitpläne an.
            </Text>
          </View>
        ) : (
          schedules.map((item) => (
            <View key={item.id} style={styles.schedCard}>
              <View style={styles.schedTop}>
                <TouchableOpacity
                  onPress={() => openEditSchedule(item)}
                  style={{ flex: 1 }}
                >
                  <Text style={styles.schedTime}>
                    {formatHHMM(item.hour, item.minute)}
                  </Text>
                  <Text style={styles.schedName}>{item.name}</Text>
                  <Text style={styles.schedTarget}>
                    {describeTarget(item.target)}
                  </Text>
                </TouchableOpacity>

                <View style={styles.schedControls}>
                  <Switch
                    value={item.enabled}
                    onValueChange={(val) => toggleScheduleEnabled(item.id, val)}
                    trackColor={{ false: COLORS.border, true: COLORS.primary }}
                  />
                  <TouchableOpacity
                    onPress={() => deleteSchedule(item)}
                    style={styles.deleteIconBtn}
                  >
                    <Ionicons name="trash-outline" size={17} color={COLORS.danger} />
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.daysRow}>
                {WEEKDAY_LABELS.map((lbl, i) => {
                  const active = item.days.includes(i);
                  return (
                    <View
                      key={lbl}
                      style={[
                        styles.dayDot,
                        active && {
                          backgroundColor: item.enabled
                            ? COLORS.primarySoft
                            : COLORS.surfaceElevated,
                          borderColor: item.enabled ? COLORS.primary : COLORS.borderLight,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayDotText,
                          active && {
                            color: item.enabled ? COLORS.primary : COLORS.textSecondary,
                            fontWeight: '700',
                          },
                        ]}
                      >
                        {lbl}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {/* Schedule Editor Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingId ? 'Zeitplan bearbeiten' : 'Neuer Zeitplan'}
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={24} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.fieldLabel}>Name</Text>
              <TextInput
                style={styles.input}
                value={schedName}
                onChangeText={setSchedName}
                placeholder="z. B. Abend-Signal"
                placeholderTextColor={COLORS.textMuted}
              />

              <Text style={styles.fieldLabel}>Uhrzeit (HH:MM)</Text>
              <TextInput
                style={styles.input}
                value={timeStr}
                onChangeText={setTimeStr}
                placeholder="20:00"
                placeholderTextColor={COLORS.textMuted}
                keyboardType="numbers-and-punctuation"
                maxLength={5}
              />

              <Text style={styles.fieldLabel}>Wochentage</Text>
              <View style={styles.daysPickerRow}>
                {WEEKDAY_LABELS.map((lbl, i) => {
                  const active = days.includes(i);
                  return (
                    <TouchableOpacity
                      key={lbl}
                      onPress={() => toggleDay(i)}
                      style={[
                        styles.dayPickBtn,
                        active && {
                          backgroundColor: COLORS.primary,
                          borderColor: COLORS.primary,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayPickText,
                          active && { color: '#FFFFFF', fontWeight: '700' },
                        ]}
                      >
                        {lbl}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>Ziel-Aktion</Text>
              {renderTargetPicker(schedTarget, setSchedTarget)}

              <View style={styles.modalFooter}>
                <TouchableOpacity
                  onPress={() => setModalVisible(false)}
                  style={styles.cancelBtn}
                >
                  <Text style={styles.cancelBtnText}>Abbrechen</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleSaveSchedule} style={styles.saveBtn}>
                  <Text style={styles.saveBtnText}>Speichern</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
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
    marginBottom: 22,
  },
  cardTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  cardSub: { color: COLORS.textSecondary, fontSize: 12, marginTop: 3, marginBottom: 14 },
  timeInputRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  timeField: { flex: 1 },
  timeLabel: { color: COLORS.textMuted, fontSize: 11, marginBottom: 4 },
  timeInput: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    color: COLORS.text,
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    paddingVertical: 10,
  },
  colon: { color: COLORS.textSecondary, fontSize: 24, fontWeight: '700', marginTop: 16 },
  presetRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  presetBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  presetText: { color: COLORS.text, fontSize: 13, fontWeight: '700' },
  subLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 14,
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  cmdRow: { flexDirection: 'row', gap: 8 },
  targetChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  targetChipText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  macroTargetWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  macroTargetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 13,
    borderRadius: 12,
    marginTop: 16,
  },
  startBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  activeCountdownBox: {
    alignItems: 'center',
    paddingVertical: 16,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 14,
  },
  countdownDigits: {
    color: COLORS.cyan,
    fontSize: 44,
    fontWeight: '800',
    letterSpacing: 2,
  },
  countdownTarget: { color: COLORS.textSecondary, fontSize: 13, marginTop: 4 },
  cancelCountdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.danger,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 16,
  },
  cancelCountdownText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  sectionHint: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
  },
  addBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  schedCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 10,
  },
  schedTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  schedTime: { color: COLORS.text, fontSize: 26, fontWeight: '800' },
  schedName: { color: COLORS.text, fontSize: 14, fontWeight: '600', marginTop: 2 },
  schedTarget: { color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  schedControls: { alignItems: 'flex-end', gap: 10 },
  deleteIconBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceAlt,
  },
  daysRow: { flexDirection: 'row', gap: 6, marginTop: 12 },
  dayDot: {
    flex: 1,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  dayDotText: { color: COLORS.textMuted, fontSize: 11 },
  emptyBox: {
    alignItems: 'center',
    padding: 28,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700', marginTop: 8 },
  emptySub: { color: COLORS.textSecondary, fontSize: 13, marginTop: 4, textAlign: 'center' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '90%',
    borderTopWidth: 1,
    borderColor: COLORS.borderLight,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  fieldLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 12,
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  input: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: COLORS.text,
    fontSize: 15,
  },
  daysPickerRow: { flexDirection: 'row', gap: 6 },
  dayPickBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  dayPickText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  modalFooter: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 20,
    marginBottom: 12,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceAlt,
    alignItems: 'center',
  },
  cancelBtnText: { color: COLORS.textSecondary, fontSize: 15, fontWeight: '600' },
  saveBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
