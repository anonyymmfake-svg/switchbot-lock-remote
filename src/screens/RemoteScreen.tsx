import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BUTTON_ICONS, BUTTON_PALETTE, COLORS, COMMAND_LABELS } from '../theme';
import {
  AppSettings,
  IoniconName,
  LedPulseState,
  LockCommand,
  LockStatus,
  RemoteButton,
} from '../types';

interface RemoteScreenProps {
  settings: AppSettings;
  status: LockStatus | null;
  statusLoading: boolean;
  buttons: RemoteButton[];
  ledPulse: LedPulseState | null;
  sendingButtonId: string | null;
  onTriggerButton: (btn: RemoteButton) => void;
  onSaveButtons: (next: RemoteButton[]) => void;
  onRefreshStatus: () => void;
}

export function RemoteScreen({
  settings,
  status,
  statusLoading,
  buttons,
  ledPulse,
  sendingButtonId,
  onTriggerButton,
  onSaveButtons,
  onRefreshStatus,
}: RemoteScreenProps) {
  const [editMode, setEditMode] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [command, setCommand] = useState<LockCommand>('unlock');
  const [icon, setIcon] = useState<IoniconName>('bulb');
  const [color, setColor] = useState<string>(BUTTON_PALETTE[0]);
  const [confirmBeforeSend, setConfirmBeforeSend] = useState(false);
  const [haptic, setHaptic] = useState(true);

  // LED pulse glow animation
  const pulseAnim = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (ledPulse?.active) {
      pulseAnim.setValue(1);
      progressAnim.setValue(1);
      Animated.parallel([
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: Math.max(200, ledPulse.durationMs - 400),
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 0,
            duration: 400,
            useNativeDriver: true,
          }),
        ]),
        Animated.timing(progressAnim, {
          toValue: 0,
          duration: ledPulse.durationMs,
          useNativeDriver: false,
        }),
      ]).start();
    } else {
      pulseAnim.setValue(0);
      progressAnim.setValue(0);
    }
  }, [ledPulse, pulseAnim, progressAnim]);

  const openCreateModal = () => {
    setEditingId(null);
    setName('');
    setSubtitle('');
    setCommand('unlock');
    setIcon('bulb');
    setColor(BUTTON_PALETTE[0]);
    setConfirmBeforeSend(false);
    setHaptic(true);
    setModalVisible(true);
  };

  const openEditModal = (btn: RemoteButton) => {
    setEditingId(btn.id);
    setName(btn.name);
    setSubtitle(btn.subtitle);
    setCommand(btn.command);
    setIcon(btn.icon);
    setColor(btn.color);
    setConfirmBeforeSend(btn.confirmBeforeSend);
    setHaptic(btn.haptic);
    setModalVisible(true);
  };

  const handleSaveButton = () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      Alert.alert('Name fehlt', 'Bitte gib dem Button einen Namen.');
      return;
    }

    const nextBtn: RemoteButton = {
      id: editingId ?? `btn-${Date.now()}`,
      name: trimmedName,
      subtitle: subtitle.trim() || COMMAND_LABELS[command],
      command,
      icon,
      color,
      confirmBeforeSend,
      haptic,
    };

    if (editingId) {
      onSaveButtons(buttons.map((b) => (b.id === editingId ? nextBtn : b)));
    } else {
      onSaveButtons([...buttons, nextBtn]);
    }
    setModalVisible(false);
  };

  const handleDeleteButton = (btn: RemoteButton) => {
    Alert.alert(
      'Button löschen?',
      `Soll "${btn.name}" wirklich entfernt werden?`,
      [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Löschen',
          style: 'destructive',
          onPress: () => onSaveButtons(buttons.filter((b) => b.id !== btn.id)),
        },
      ]
    );
  };

  const moveButton = (index: number, delta: -1 | 1) => {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= buttons.length) return;
    const copy = [...buttons];
    const [item] = copy.splice(index, 1);
    copy.splice(targetIndex, 0, item);
    onSaveButtons(copy);
  };

  const handlePressButton = (btn: RemoteButton) => {
    if (editMode) {
      openEditModal(btn);
      return;
    }
    if (btn.confirmBeforeSend) {
      Alert.alert(
        btn.name,
        `Befehl "${btn.command}" jetzt an das Schloss senden?`,
        [
          { text: 'Abbrechen', style: 'cancel' },
          { text: 'Senden', onPress: () => onTriggerButton(btn) },
        ]
      );
    } else {
      onTriggerButton(btn);
    }
  };

  const ledActive = Boolean(ledPulse?.active);
  const ledColor = ledPulse?.color || COLORS.success;
  const lockStateLower = (status?.lockState || '').toLowerCase();

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Status & LED Pulse Card */}
        <View style={styles.statusCard}>
          <View style={styles.statusTopRow}>
            <View
              style={[
                styles.badge,
                {
                  backgroundColor: settings.demoMode
                    ? COLORS.warningSoft
                    : COLORS.successSoft,
                  borderColor: settings.demoMode ? COLORS.warning : COLORS.success,
                },
              ]}
            >
              <View
                style={[
                  styles.badgeDot,
                  { backgroundColor: settings.demoMode ? COLORS.warning : COLORS.success },
                ]}
              />
              <Text
                style={[
                  styles.badgeText,
                  { color: settings.demoMode ? COLORS.warning : COLORS.success },
                ]}
              >
                {settings.demoMode ? 'DEMO-MODUS' : 'GATEWAY CLOUD'}
              </Text>
            </View>

            <TouchableOpacity
              onPress={onRefreshStatus}
              style={styles.refreshChip}
              disabled={statusLoading}
            >
              <Ionicons
                name="refresh"
                size={15}
                color={statusLoading ? COLORS.textMuted : COLORS.textSecondary}
              />
              <Text style={styles.refreshChipText}>
                {statusLoading ? 'Lade…' : 'Status'}
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.deviceTitle} numberOfLines={1}>
            {settings.deviceName || 'SwitchBot Smart Lock'}
          </Text>

          {/* Virtual LED Indicator */}
          <View style={styles.ledRow}>
            <View style={styles.ledHousing}>
              <Animated.View
                style={[
                  styles.ledHalo,
                  {
                    backgroundColor: ledColor,
                    opacity: pulseAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, 0.35],
                    }),
                    transform: [
                      {
                        scale: pulseAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.8, 1.35],
                        }),
                      },
                    ],
                  },
                ]}
              />
              <View
                style={[
                  styles.ledCore,
                  {
                    backgroundColor: ledActive ? ledColor : '#1E293B',
                    borderColor: ledActive ? '#FFFFFF' : COLORS.borderLight,
                    shadowColor: ledActive ? ledColor : 'transparent',
                    shadowOpacity: ledActive ? 0.95 : 0,
                    shadowRadius: ledActive ? 14 : 0,
                  },
                ]}
              >
                <Ionicons
                  name={ledActive ? 'bulb' : 'bulb-outline'}
                  size={22}
                  color={ledActive ? '#0B0F17' : COLORS.textMuted}
                />
              </View>
            </View>

            <View style={styles.ledInfo}>
              <Text style={styles.ledTitle}>
                {ledActive
                  ? `LED-Impuls aktiv: ${ledPulse?.label}`
                  : 'LED-Ausgang im Standby'}
              </Text>
              <Text style={styles.ledSub}>
                {ledActive
                  ? `Befehl "${ledPulse?.command}" (~2,8 s Motor-Impuls)`
                  : 'Tippe auf einen Button, um einen Impuls auszulösen'}
              </Text>
              <View style={styles.ledBarTrack}>
                <Animated.View
                  style={[
                    styles.ledBarFill,
                    {
                      backgroundColor: ledColor,
                      width: progressAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['0%', '100%'],
                      }),
                    },
                  ]}
                />
              </View>
            </View>
          </View>

          {/* Compact Telemetry Row */}
          <View style={styles.telemetryRow}>
            <View style={styles.telemetryPill}>
              <Ionicons
                name="battery-half"
                size={16}
                color={
                  status?.battery != null && status.battery < 25
                    ? COLORS.danger
                    : COLORS.success
                }
              />
              <Text style={styles.telemetryLabel}>Akku</Text>
              <Text style={styles.telemetryValue}>
                {status?.battery != null ? `${status.battery}%` : '—'}
              </Text>
            </View>

            <View style={styles.telemetryPill}>
              <Ionicons
                name="lock-closed-outline"
                size={16}
                color={lockStateLower === 'jammed' ? COLORS.warning : COLORS.primary}
              />
              <Text style={styles.telemetryLabel}>Schloss</Text>
              <Text style={styles.telemetryValue}>
                {status?.lockState || 'unbekannt'}
              </Text>
            </View>
          </View>

          {lockStateLower === 'jammed' && (
            <View style={styles.jammedHint}>
              <Ionicons name="information-circle" size={16} color={COLORS.warning} />
              <Text style={styles.jammedHintText}>
                Hinweis: „jammed“ ist ohne Motor völlig normal, da das Schloss keine mechanische Endposition erkennt.
              </Text>
            </View>
          )}
        </View>

        {/* Section Header */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Fernbedienung</Text>
            <Text style={styles.sectionHint}>
              Lang drücken zum Bearbeiten • {buttons.length} Buttons
            </Text>
          </View>

          <View style={styles.headerActions}>
            <TouchableOpacity
              onPress={() => setEditMode((v) => !v)}
              style={[
                styles.smallActionBtn,
                editMode && { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary },
              ]}
            >
              <Ionicons
                name={editMode ? 'checkmark' : 'create-outline'}
                size={16}
                color={editMode ? COLORS.primary : COLORS.textSecondary}
              />
              <Text
                style={[
                  styles.smallActionText,
                  editMode && { color: COLORS.primary },
                ]}
              >
                {editMode ? 'Fertig' : 'Sortieren'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={openCreateModal} style={styles.addBtn}>
              <Ionicons name="add" size={18} color="#FFFFFF" />
              <Text style={styles.addBtnText}>Neu</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Remote Buttons List */}
        {buttons.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="apps-outline" size={34} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>Noch keine Buttons</Text>
            <Text style={styles.emptySub}>
              Tippe auf „Neu“, um deinen ersten LED-Button anzulegen.
            </Text>
          </View>
        ) : (
          buttons.map((btn, idx) => {
            const isSending = sendingButtonId === btn.id;
            return (
              <Pressable
                key={btn.id}
                onPress={() => handlePressButton(btn)}
                onLongPress={() => openEditModal(btn)}
                style={({ pressed }) => [
                  styles.remoteBtn,
                  {
                    borderColor: isSending ? btn.color : COLORS.border,
                    opacity: pressed ? 0.88 : 1,
                    transform: [{ scale: pressed ? 0.985 : 1 }],
                  },
                ]}
              >
                <View
                  style={[
                    styles.remoteBtnIconWrap,
                    { backgroundColor: `${btn.color}24`, borderColor: `${btn.color}66` },
                  ]}
                >
                  <Ionicons name={btn.icon} size={26} color={btn.color} />
                </View>

                <View style={styles.remoteBtnBody}>
                  <View style={styles.remoteBtnTitleRow}>
                    <Text style={styles.remoteBtnTitle} numberOfLines={1}>
                      {btn.name}
                    </Text>
                    {btn.confirmBeforeSend && (
                      <Ionicons
                        name="shield-checkmark-outline"
                        size={14}
                        color={COLORS.textMuted}
                      />
                    )}
                  </View>
                  <Text style={styles.remoteBtnSub} numberOfLines={1}>
                    {btn.subtitle}
                  </Text>
                  <View style={styles.cmdTagRow}>
                    <View style={[styles.cmdTag, { backgroundColor: `${btn.color}1A` }]}>
                      <Text style={[styles.cmdTagText, { color: btn.color }]}>
                        {btn.command.toUpperCase()}
                      </Text>
                    </View>
                    {btn.haptic && (
                      <Text style={styles.metaChip}>Haptik</Text>
                    )}
                  </View>
                </View>

                {editMode ? (
                  <View style={styles.reorderControls}>
                    <TouchableOpacity
                      onPress={() => moveButton(idx, -1)}
                      disabled={idx === 0}
                      style={[styles.iconTinyBtn, idx === 0 && { opacity: 0.3 }]}
                    >
                      <Ionicons name="chevron-up" size={18} color={COLORS.text} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => moveButton(idx, 1)}
                      disabled={idx === buttons.length - 1}
                      style={[
                        styles.iconTinyBtn,
                        idx === buttons.length - 1 && { opacity: 0.3 },
                      ]}
                    >
                      <Ionicons name="chevron-down" size={18} color={COLORS.text} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => openEditModal(btn)}
                      style={styles.iconTinyBtn}
                    >
                      <Ionicons name="pencil" size={16} color={COLORS.primary} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleDeleteButton(btn)}
                      style={styles.iconTinyBtn}
                    >
                      <Ionicons name="trash-outline" size={16} color={COLORS.danger} />
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View
                    style={[
                      styles.sendIndicator,
                      { backgroundColor: isSending ? btn.color : COLORS.surfaceAlt },
                    ]}
                  >
                    <Ionicons
                      name={isSending ? 'radio' : 'play'}
                      size={18}
                      color={isSending ? '#0B0F17' : btn.color}
                    />
                  </View>
                )}
              </Pressable>
            );
          })
        )}
      </ScrollView>

      {/* Button Create / Edit Modal */}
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
                {editingId ? 'Button bearbeiten' : 'Neuer Remote-Button'}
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
                placeholder="z. B. LED Grün An"
                placeholderTextColor={COLORS.textMuted}
              />

              <Text style={styles.fieldLabel}>Untertitel</Text>
              <TextInput
                style={styles.input}
                value={subtitle}
                onChangeText={setSubtitle}
                placeholder="z. B. Vorwärts-Impuls (~2,8 s)"
                placeholderTextColor={COLORS.textMuted}
              />

              <Text style={styles.fieldLabel}>SwitchBot Befehl</Text>
              <View style={styles.segmentRow}>
                {(['unlock', 'lock', 'deadbolt'] as LockCommand[]).map((cmd) => (
                  <TouchableOpacity
                    key={cmd}
                    onPress={() => setCommand(cmd)}
                    style={[
                      styles.segmentBtn,
                      command === cmd && {
                        backgroundColor: COLORS.primarySoft,
                        borderColor: COLORS.primary,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        command === cmd && { color: COLORS.primary, fontWeight: '700' },
                      ]}
                    >
                      {cmd}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>Farbe</Text>
              <View style={styles.paletteRow}>
                {BUTTON_PALETTE.map((hex) => (
                  <TouchableOpacity
                    key={hex}
                    onPress={() => setColor(hex)}
                    style={[
                      styles.colorSwatch,
                      { backgroundColor: hex },
                      color === hex && styles.colorSwatchActive,
                    ]}
                  >
                    {color === hex && (
                      <Ionicons name="checkmark" size={16} color="#0B0F17" />
                    )}
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>Icon</Text>
              <View style={styles.iconGrid}>
                {BUTTON_ICONS.map((ic) => (
                  <TouchableOpacity
                    key={ic}
                    onPress={() => setIcon(ic)}
                    style={[
                      styles.iconOption,
                      icon === ic && {
                        borderColor: color,
                        backgroundColor: `${color}22`,
                      },
                    ]}
                  >
                    <Ionicons
                      name={ic}
                      size={22}
                      color={icon === ic ? color : COLORS.textSecondary}
                    />
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchLabel}>Sicherheitsabfrage</Text>
                  <Text style={styles.switchHint}>
                    Vor dem Senden kurz bestätigen lassen
                  </Text>
                </View>
                <Switch
                  value={confirmBeforeSend}
                  onValueChange={setConfirmBeforeSend}
                  trackColor={{ false: COLORS.border, true: COLORS.primary }}
                />
              </View>

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchLabel}>Haptisches Feedback</Text>
                  <Text style={styles.switchHint}>
                    Kurze Vibration beim Auslösen
                  </Text>
                </View>
                <Switch
                  value={haptic}
                  onValueChange={setHaptic}
                  trackColor={{ false: COLORS.border, true: COLORS.primary }}
                />
              </View>

              <View style={styles.modalFooter}>
                {editingId && (
                  <TouchableOpacity
                    onPress={() => {
                      const found = buttons.find((b) => b.id === editingId);
                      setModalVisible(false);
                      if (found) handleDeleteButton(found);
                    }}
                    style={styles.deleteBtn}
                  >
                    <Ionicons name="trash-outline" size={18} color={COLORS.danger} />
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  onPress={() => setModalVisible(false)}
                  style={styles.cancelBtn}
                >
                  <Text style={styles.cancelBtnText}>Abbrechen</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleSaveButton} style={styles.saveBtn}>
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
  statusCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 20,
  },
  statusTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    gap: 6,
  },
  badgeDot: { width: 7, height: 7, borderRadius: 4 },
  badgeText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  refreshChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceAlt,
  },
  refreshChipText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  deviceTitle: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: '700',
    marginBottom: 14,
  },
  ledRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
  },
  ledHousing: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ledHalo: {
    position: 'absolute',
    width: 54,
    height: 54,
    borderRadius: 27,
  },
  ledCore: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ledInfo: { flex: 1 },
  ledTitle: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  ledSub: { color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  ledBarTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: COLORS.border,
    marginTop: 8,
    overflow: 'hidden',
  },
  ledBarFill: { height: '100%', borderRadius: 3 },
  telemetryRow: { flexDirection: 'row', gap: 10 },
  telemetryPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  telemetryLabel: { color: COLORS.textMuted, fontSize: 12 },
  telemetryValue: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
    marginLeft: 'auto',
  },
  jammedHint: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.warningSoft,
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
  },
  jammedHintText: { flex: 1, color: '#FDE68A', fontSize: 12, lineHeight: 17 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  sectionHint: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  smallActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  smallActionText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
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
  remoteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    marginBottom: 12,
    gap: 14,
  },
  remoteBtnIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  remoteBtnBody: { flex: 1 },
  remoteBtnTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  remoteBtnTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  remoteBtnSub: { color: COLORS.textSecondary, fontSize: 13, marginTop: 2 },
  cmdTagRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  cmdTag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  cmdTagText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  metaChip: { color: COLORS.textMuted, fontSize: 11 },
  sendIndicator: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reorderControls: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconTinyBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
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
  emptySub: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
  },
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
    marginBottom: 14,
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
  segmentRow: { flexDirection: 'row', gap: 8 },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  segmentText: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600' },
  paletteRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  colorSwatch: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorSwatchActive: { borderWidth: 2.5, borderColor: '#FFFFFF' },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconOption: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingVertical: 6,
  },
  switchLabel: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
  switchHint: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  modalFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 20,
    marginBottom: 12,
  },
  deleteBtn: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: COLORS.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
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
