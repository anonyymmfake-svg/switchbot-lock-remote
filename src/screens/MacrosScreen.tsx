import React, { useState } from 'react';
import {
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme';
import { LockCommand, Macro, MacroRunProgress, MacroStep } from '../types';

interface MacrosScreenProps {
  macros: Macro[];
  runningMacro: MacroRunProgress | null;
  onSaveMacros: (next: Macro[]) => void;
  onRunMacro: (macro: Macro) => void;
  onStopMacro: () => void;
}

export function MacrosScreen({
  macros,
  runningMacro,
  onSaveMacros,
  onRunMacro,
  onStopMacro,
}: MacrosScreenProps) {
  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [repeatCount, setRepeatCount] = useState(1);
  const [steps, setSteps] = useState<MacroStep[]>([]);

  const openCreateModal = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setRepeatCount(2);
    setSteps([
      { id: `step-${Date.now()}-1`, type: 'command', command: 'unlock' },
      { id: `step-${Date.now()}-2`, type: 'delay', delaySeconds: 4 },
    ]);
    setModalVisible(true);
  };

  const openEditModal = (macro: Macro) => {
    setEditingId(macro.id);
    setName(macro.name);
    setDescription(macro.description);
    setRepeatCount(macro.repeatCount);
    setSteps(macro.steps.map((s) => ({ ...s })));
    setModalVisible(true);
  };

  const addCommandStep = (cmd: LockCommand) => {
    setSteps((prev) => [
      ...prev,
      { id: `step-${Date.now()}-${Math.random()}`, type: 'command', command: cmd },
    ]);
  };

  const addDelayStep = (seconds = 3) => {
    setSteps((prev) => [
      ...prev,
      { id: `step-${Date.now()}-${Math.random()}`, type: 'delay', delaySeconds: seconds },
    ]);
  };

  const updateStepDelay = (id: string, delta: number) => {
    setSteps((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const next = Math.max(0.5, Math.min(120, Number(((s.delaySeconds ?? 3) + delta).toFixed(1))));
        return { ...s, delaySeconds: next };
      })
    );
  };

  const cycleStepCommand = (id: string) => {
    const order: LockCommand[] = ['unlock', 'lock', 'deadbolt'];
    setSteps((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const idx = order.indexOf(s.command ?? 'unlock');
        return { ...s, command: order[(idx + 1) % order.length] };
      })
    );
  };

  const removeStep = (id: string) => {
    setSteps((prev) => prev.filter((s) => s.id !== id));
  };

  const handleSave = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert('Name fehlt', 'Bitte gib dem Makro einen Namen.');
      return;
    }
    if (steps.length === 0) {
      Alert.alert('Schritte fehlen', 'Füge mindestens einen Befehl oder eine Pause hinzu.');
      return;
    }

    const nextMacro: Macro = {
      id: editingId ?? `macro-${Date.now()}`,
      name: trimmed,
      description: description.trim() || `${steps.length} Schritte × ${repeatCount}`,
      repeatCount: Math.max(1, Math.min(20, repeatCount)),
      steps,
    };

    if (editingId) {
      onSaveMacros(macros.map((m) => (m.id === editingId ? nextMacro : m)));
    } else {
      onSaveMacros([...macros, nextMacro]);
    }
    setModalVisible(false);
  };

  const handleDelete = (macro: Macro) => {
    Alert.alert('Makro löschen?', `"${macro.name}" dauerhaft entfernen?`, [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Löschen',
        style: 'destructive',
        onPress: () => onSaveMacros(macros.filter((m) => m.id !== macro.id)),
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Live Progress Banner */}
        {runningMacro && (
          <View style={styles.runningCard}>
            <View style={styles.runningHeader}>
              <View style={styles.runningTitleRow}>
                <Ionicons name="pulse" size={20} color={COLORS.cyan} />
                <Text style={styles.runningTitle} numberOfLines={1}>
                  {runningMacro.macroName}
                </Text>
              </View>
              <TouchableOpacity onPress={onStopMacro} style={styles.stopBtn}>
                <Ionicons name="stop" size={14} color="#FFFFFF" />
                <Text style={styles.stopBtnText}>Stopp</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.runningSub}>
              Durchlauf {runningMacro.currentRepeat}/{runningMacro.totalRepeats} •{' '}
              {runningMacro.statusText}
            </Text>

            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${Math.round(runningMacro.progress * 100)}%` },
                ]}
              />
            </View>
          </View>
        )}

        {/* Section Header */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Impuls-Makros</Text>
            <Text style={styles.sectionHint}>
              Sequenzen aus Befehlen, Pausen & Wiederholungen
            </Text>
          </View>
          <TouchableOpacity onPress={openCreateModal} style={styles.addBtn}>
            <Ionicons name="add" size={18} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Neu</Text>
          </TouchableOpacity>
        </View>

        {macros.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="git-network-outline" size={34} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>Keine Makros vorhanden</Text>
            <Text style={styles.emptySub}>
              Erstelle eine Blink- oder Wechsel-Sequenz über „Neu“.
            </Text>
          </View>
        ) : (
          macros.map((macro) => {
            const isThisRunning = runningMacro?.macroId === macro.id;
            return (
              <View
                key={macro.id}
                style={[
                  styles.macroCard,
                  isThisRunning && { borderColor: COLORS.cyan },
                ]}
              >
                <View style={styles.macroTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.macroName}>{macro.name}</Text>
                    <Text style={styles.macroDesc}>{macro.description}</Text>
                  </View>
                  <View style={styles.repeatBadge}>
                    <Text style={styles.repeatBadgeText}>{macro.repeatCount}×</Text>
                  </View>
                </View>

                {/* Step chips */}
                <View style={styles.stepChipsWrap}>
                  {macro.steps.map((st, idx) => (
                    <View
                      key={st.id}
                      style={[
                        styles.stepChip,
                        st.type === 'command'
                          ? {
                              backgroundColor:
                                st.command === 'unlock'
                                  ? COLORS.successSoft
                                  : st.command === 'lock'
                                  ? COLORS.primarySoft
                                  : COLORS.warningSoft,
                            }
                          : { backgroundColor: COLORS.surfaceAlt },
                      ]}
                    >
                      <Text
                        style={[
                          styles.stepChipText,
                          st.type === 'command'
                            ? {
                                color:
                                  st.command === 'unlock'
                                    ? COLORS.success
                                    : st.command === 'lock'
                                    ? COLORS.primary
                                    : COLORS.warning,
                              }
                            : { color: COLORS.textSecondary },
                        ]}
                      >
                        {idx + 1}.{' '}
                        {st.type === 'command'
                          ? (st.command ?? 'unlock').toUpperCase()
                          : `Pause ${st.delaySeconds ?? 1}s`}
                      </Text>
                    </View>
                  ))}
                </View>

                <View style={styles.macroActions}>
                  {isThisRunning ? (
                    <TouchableOpacity onPress={onStopMacro} style={styles.stopMacroBtn}>
                      <Ionicons name="stop" size={16} color="#FFFFFF" />
                      <Text style={styles.runBtnText}>Stoppen</Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      onPress={() => onRunMacro(macro)}
                      disabled={Boolean(runningMacro)}
                      style={[
                        styles.runBtn,
                        Boolean(runningMacro) && { opacity: 0.45 },
                      ]}
                    >
                      <Ionicons name="play" size={16} color="#FFFFFF" />
                      <Text style={styles.runBtnText}>Starten</Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    onPress={() => openEditModal(macro)}
                    style={styles.iconActionBtn}
                  >
                    <Ionicons name="pencil" size={17} color={COLORS.textSecondary} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => handleDelete(macro)}
                    style={styles.iconActionBtn}
                  >
                    <Ionicons name="trash-outline" size={17} color={COLORS.danger} />
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Macro Editor Modal */}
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
                {editingId ? 'Makro bearbeiten' : 'Neues Makro'}
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={24} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.fieldLabel}>Name</Text>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                placeholder="z. B. 3× Blink-Signal"
                placeholderTextColor={COLORS.textMuted}
              />

              <Text style={styles.fieldLabel}>Beschreibung</Text>
              <TextInput
                style={styles.input}
                value={description}
                onChangeText={setDescription}
                placeholder="Kurze Notiz zur Sequenz"
                placeholderTextColor={COLORS.textMuted}
              />

              <Text style={styles.fieldLabel}>Wiederholungen (1–20)</Text>
              <View style={styles.stepperRow}>
                <TouchableOpacity
                  onPress={() => setRepeatCount((c) => Math.max(1, c - 1))}
                  style={styles.stepperBtn}
                >
                  <Ionicons name="remove" size={20} color={COLORS.text} />
                </TouchableOpacity>
                <Text style={styles.stepperValue}>{repeatCount}×</Text>
                <TouchableOpacity
                  onPress={() => setRepeatCount((c) => Math.min(20, c + 1))}
                  style={styles.stepperBtn}
                >
                  <Ionicons name="add" size={20} color={COLORS.text} />
                </TouchableOpacity>
              </View>

              <Text style={styles.fieldLabel}>Schritte ({steps.length})</Text>
              {steps.map((st, idx) => (
                <View key={st.id} style={styles.stepEditRow}>
                  <Text style={styles.stepIndex}>{idx + 1}.</Text>
                  {st.type === 'command' ? (
                    <TouchableOpacity
                      onPress={() => cycleStepCommand(st.id)}
                      style={styles.stepCmdPill}
                    >
                      <Ionicons name="flash" size={14} color={COLORS.primary} />
                      <Text style={styles.stepCmdText}>
                        {(st.command ?? 'unlock').toUpperCase()} (tippen zum Wechseln)
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={styles.stepDelayControls}>
                      <TouchableOpacity
                        onPress={() => updateStepDelay(st.id, -1)}
                        style={styles.miniBtn}
                      >
                        <Text style={styles.miniBtnText}>-1s</Text>
                      </TouchableOpacity>
                      <Text style={styles.stepDelayText}>
                        Pause: {st.delaySeconds ?? 1} s
                      </Text>
                      <TouchableOpacity
                        onPress={() => updateStepDelay(st.id, 1)}
                        style={styles.miniBtn}
                      >
                        <Text style={styles.miniBtnText}>+1s</Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  <TouchableOpacity
                    onPress={() => removeStep(st.id)}
                    style={styles.removeStepBtn}
                  >
                    <Ionicons name="close-circle" size={20} color={COLORS.danger} />
                  </TouchableOpacity>
                </View>
              ))}

              <View style={styles.addStepRow}>
                <TouchableOpacity
                  onPress={() => addCommandStep('unlock')}
                  style={styles.addStepBtn}
                >
                  <Ionicons name="bulb-outline" size={15} color={COLORS.success} />
                  <Text style={[styles.addStepText, { color: COLORS.success }]}>
                    + Unlock
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => addCommandStep('lock')}
                  style={styles.addStepBtn}
                >
                  <Ionicons name="swap-horizontal" size={15} color={COLORS.primary} />
                  <Text style={[styles.addStepText, { color: COLORS.primary }]}>
                    + Lock
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => addDelayStep(4)}
                  style={styles.addStepBtn}
                >
                  <Ionicons name="time-outline" size={15} color={COLORS.warning} />
                  <Text style={[styles.addStepText, { color: COLORS.warning }]}>
                    + Pause
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.modalFooter}>
                <TouchableOpacity
                  onPress={() => setModalVisible(false)}
                  style={styles.cancelBtn}
                >
                  <Text style={styles.cancelBtnText}>Abbrechen</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleSave} style={styles.saveBtn}>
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
  runningCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: COLORS.cyan,
    marginBottom: 18,
  },
  runningHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  runningTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  runningTitle: { color: COLORS.text, fontSize: 15, fontWeight: '700', flex: 1 },
  stopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.danger,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9,
  },
  stopBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  runningSub: { color: COLORS.textSecondary, fontSize: 12, marginTop: 8 },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.surfaceAlt,
    marginTop: 10,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: COLORS.cyan, borderRadius: 3 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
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
  macroCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  macroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  macroName: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  macroDesc: { color: COLORS.textSecondary, fontSize: 12, marginTop: 3 },
  repeatBadge: {
    backgroundColor: COLORS.purpleSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  repeatBadgeText: { color: COLORS.purple, fontSize: 12, fontWeight: '800' },
  stepChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 12,
    marginBottom: 12,
  },
  stepChip: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  stepChipText: { fontSize: 11, fontWeight: '700' },
  macroActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  runBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingVertical: 10,
    borderRadius: 10,
  },
  stopMacroBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.danger,
    paddingVertical: 10,
    borderRadius: 10,
  },
  runBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  iconActionBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    alignItems: 'center',
    padding: 32,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700', marginTop: 10 },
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
    letterSpacing: 0.5,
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
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    padding: 8,
    alignSelf: 'flex-start',
  },
  stepperBtn: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValue: { color: COLORS.text, fontSize: 17, fontWeight: '800', minWidth: 36, textAlign: 'center' },
  stepEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 10,
    padding: 9,
    marginBottom: 8,
  },
  stepIndex: { color: COLORS.textMuted, fontSize: 12, fontWeight: '700', width: 20 },
  stepCmdPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepCmdText: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
  stepDelayControls: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  miniBtn: {
    backgroundColor: COLORS.surfaceElevated,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  miniBtnText: { color: COLORS.text, fontSize: 12, fontWeight: '700' },
  stepDelayText: { color: COLORS.text, fontSize: 13, fontWeight: '600', flex: 1, textAlign: 'center' },
  removeStepBtn: { padding: 2 },
  addStepRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  addStepBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  addStepText: { fontSize: 12, fontWeight: '700' },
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
