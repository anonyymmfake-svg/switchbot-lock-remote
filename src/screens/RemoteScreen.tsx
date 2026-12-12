import React, { useMemo, useState } from 'react';
import {
  Alert,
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
import {
  COLORS,
  getEventMeta,
  RULE_ICONS,
  RULE_PALETTE,
  XDK_EVENTS,
} from '../theme';
import {
  AppSettings,
  BleConnectionState,
  IoniconName,
  LastEventBanner,
  RuleActionMode,
  ShortcutRule,
  TriggerCategory,
  WebhookMethod,
  XdkEventCode,
} from '../types';

interface RemoteScreenProps {
  settings: AppSettings;
  connectionState: BleConnectionState;
  connectedDeviceName: string;
  rules: ShortcutRule[];
  lastEvent: LastEventBanner | null;
  onSaveRules: (next: ShortcutRule[]) => void;
  onTestRule: (rule: ShortcutRule) => void;
  onToggleGlobal: (enabled: boolean) => void;
  onGoConnect: () => void;
}

type CategoryFilter = 'all' | TriggerCategory;

const CATEGORIES: { key: CategoryFilter; label: string }[] = [
  { key: 'all', label: 'Alle' },
  { key: 'button', label: 'Taster' },
  { key: 'motion', label: 'Bewegung' },
  { key: 'audio', label: 'Audio' },
  { key: 'environment', label: 'Umwelt' },
];

export function RemoteScreen({
  settings,
  connectionState,
  connectedDeviceName,
  rules,
  lastEvent,
  onSaveRules,
  onTestRule,
  onToggleGlobal,
  onGoConnect,
}: RemoteScreenProps) {
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Modal fields
  const [eventCode, setEventCode] = useState<XdkEventCode>('B1S');
  const [label, setLabel] = useState('');
  const [actionMode, setActionMode] = useState<RuleActionMode>('shortcut');
  const [shortcutName, setShortcutName] = useState('');
  const [inputText, setInputText] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookMethod, setWebhookMethod] = useState<WebhookMethod>('GET');
  const [webhookBody, setWebhookBody] = useState('');
  const [cooldownStr, setCooldownStr] = useState('2');
  const [enabled, setEnabled] = useState(true);
  const [ledAck, setLedAck] = useState(true);
  const [haptic, setHaptic] = useState(true);
  const [icon, setIcon] = useState<IoniconName>('radio-button-on');
  const [color, setColor] = useState<string>(RULE_PALETTE[0]);

  const filteredRules = useMemo(() => {
    if (filter === 'all') return rules;
    return rules.filter((r) => getEventMeta(r.eventCode).category === filter);
  }, [rules, filter]);

  const activeCount = useMemo(
    () => rules.filter((r) => r.enabled && r.shortcutName.trim().length > 0).length,
    [rules]
  );

  const openCreateModal = () => {
    const meta = getEventMeta('B1S');
    setEditingId(null);
    setEventCode('B1S');
    setLabel(meta.title);
    setActionMode('shortcut');
    setShortcutName('');
    setInputText('');
    setWebhookUrl('');
    setWebhookMethod('GET');
    setWebhookBody('');
    setCooldownStr('2');
    setEnabled(true);
    setLedAck(true);
    setHaptic(true);
    setIcon(meta.defaultIcon);
    setColor(meta.defaultColor);
    setModalVisible(true);
  };

  const openEditModal = (rule: ShortcutRule) => {
    setEditingId(rule.id);
    setEventCode(rule.eventCode);
    setLabel(rule.label);
    setActionMode(rule.actionMode ?? 'shortcut');
    setShortcutName(rule.shortcutName);
    setInputText(rule.inputText);
    setWebhookUrl(rule.webhookUrl ?? '');
    setWebhookMethod(rule.webhookMethod ?? 'GET');
    setWebhookBody(rule.webhookBody ?? '');
    setCooldownStr(String(rule.cooldownSeconds));
    setEnabled(rule.enabled);
    setLedAck(rule.ledAck);
    setHaptic(rule.haptic);
    setIcon(rule.icon);
    setColor(rule.color);
    setModalVisible(true);
  };

  const handleSelectEventCode = (code: XdkEventCode) => {
    const meta = getEventMeta(code);
    setEventCode(code);
    if (!editingId) {
      setLabel(meta.title);
      setIcon(meta.defaultIcon);
      setColor(meta.defaultColor);
    }
  };

  const handleSave = () => {
    const cleanShortcut = shortcutName.trim();
    const cleanUrl = webhookUrl.trim();
    if ((actionMode === 'shortcut' || actionMode === 'both') && !cleanShortcut) {
      Alert.alert(
        'Kurzbefehl-Name fehlt',
        'Gib den exakten Namen deines Apple Kurzbefehls ein (z. B. „Musik Play/Pause“).'
      );
      return;
    }
    if ((actionMode === 'webhook' || actionMode === 'both') && !/^https?:\/\//i.test(cleanUrl)) {
      Alert.alert(
        'Webhook-URL fehlt',
        'Gib eine gültige URL ein (beginnend mit http:// oder https://).'
      );
      return;
    }
    const cd = Math.max(0, Math.min(3600, parseInt(cooldownStr || '0', 10) || 0));
    const nextRule: ShortcutRule = {
      id: editingId ?? `rule-${Date.now()}`,
      eventCode,
      label: label.trim() || getEventMeta(eventCode).title,
      actionMode,
      shortcutName: cleanShortcut,
      inputText: inputText.trim(),
      webhookUrl: cleanUrl,
      webhookMethod,
      webhookBody: webhookBody.trim(),
      enabled,
      cooldownSeconds: cd,
      ledAck,
      haptic,
      icon,
      color,
    };

    if (editingId) {
      onSaveRules(rules.map((r) => (r.id === editingId ? nextRule : r)));
    } else {
      onSaveRules([...rules, nextRule]);
    }
    setModalVisible(false);
  };

  const handleToggleRule = (id: string, val: boolean) => {
    onSaveRules(rules.map((r) => (r.id === id ? { ...r, enabled: val } : r)));
  };

  const handleDelete = (rule: ShortcutRule) => {
    Alert.alert('Zuordnung löschen?', `„${rule.label}“ → „${rule.shortcutName}“ entfernen?`, [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Löschen',
        style: 'destructive',
        onPress: () => onSaveRules(rules.filter((r) => r.id !== rule.id)),
      },
    ]);
  };

  const badgeColor = settings.demoMode
    ? COLORS.warning
    : connectionState === 'connected'
    ? COLORS.success
    : COLORS.danger;

  const badgeBg = settings.demoMode
    ? COLORS.warningSoft
    : connectionState === 'connected'
    ? COLORS.successSoft
    : COLORS.dangerSoft;

  const badgeLabel = settings.demoMode
    ? 'DEMO-SIMULATOR'
    : connectionState === 'connected'
    ? 'BLE VERBUNDEN'
    : connectionState === 'connecting'
    ? 'VERBINDE…'
    : 'NICHT VERBUNDEN';

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Connection & Last Trigger Card */}
        <View style={styles.statusCard}>
          <View style={styles.statusTopRow}>
            <View style={[styles.badge, { backgroundColor: badgeBg, borderColor: badgeColor }]}>
              <View style={[styles.badgeDot, { backgroundColor: badgeColor }]} />
              <Text style={[styles.badgeText, { color: badgeColor }]}>{badgeLabel}</Text>
            </View>

            <TouchableOpacity onPress={onGoConnect} style={styles.connectChip}>
              <Ionicons name="bluetooth" size={14} color={COLORS.primary} />
              <Text style={styles.connectChipText}>
                {connectionState === 'connected' ? connectedDeviceName : 'XDK koppeln'}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.masterRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.masterTitle}>Kurzbefehl-Auslösung aktiv</Text>
              <Text style={styles.masterSub}>
                {activeCount} aktive Regeln • Empfängt XDK-Events per BLE
              </Text>
            </View>
            <Switch
              value={settings.globalShortcutEnabled}
              onValueChange={onToggleGlobal}
              trackColor={{ false: COLORS.border, true: COLORS.success }}
            />
          </View>

          {lastEvent && (
            <View style={[styles.lastEventBox, { borderColor: `${lastEvent.color}66` }]}>
              <View style={[styles.lastEventDot, { backgroundColor: lastEvent.color }]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.lastEventTitle} numberOfLines={1}>
                  Zuletzt: {lastEvent.label} ({lastEvent.eventCode})
                </Text>
                <Text style={styles.lastEventSub} numberOfLines={1}>
                  Kurzbefehl: „{lastEvent.shortcutName}“
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* Section Header */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>XDK → Kurzbefehle</Text>
            <Text style={styles.sectionHint}>
              Tippen zum Bearbeiten • ▶ zum sofortigen Testen
            </Text>
          </View>
          <TouchableOpacity onPress={openCreateModal} style={styles.addBtn}>
            <Ionicons name="add" size={18} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Neu</Text>
          </TouchableOpacity>
        </View>

        {/* Category Filters */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {CATEGORIES.map((c) => {
            const active = filter === c.key;
            return (
              <TouchableOpacity
                key={c.key}
                onPress={() => setFilter(c.key)}
                style={[
                  styles.filterChip,
                  active && { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    active && { color: '#FFFFFF', fontWeight: '700' },
                  ]}
                >
                  {c.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Rules List */}
        {filteredRules.map((rule) => {
          const meta = getEventMeta(rule.eventCode);
          return (
            <Pressable
              key={rule.id}
              onPress={() => openEditModal(rule)}
              style={({ pressed }) => [
                styles.ruleCard,
                !rule.enabled && { opacity: 0.58 },
                pressed && { opacity: 0.85 },
              ]}
            >
              <View
                style={[
                  styles.ruleIconWrap,
                  { backgroundColor: `${rule.color}22`, borderColor: `${rule.color}55` },
                ]}
              >
                <Ionicons name={rule.icon} size={22} color={rule.color} />
              </View>

              <View style={styles.ruleBody}>
                <View style={styles.ruleTopLine}>
                  <Text style={styles.ruleLabel} numberOfLines={1}>
                    {rule.label}
                  </Text>
                  <View style={[styles.codeTag, { backgroundColor: `${rule.color}1C` }]}>
                    <Text style={[styles.codeTagText, { color: rule.color }]}>
                      {rule.eventCode}
                    </Text>
                  </View>
                </View>

                <View style={styles.shortcutLine}>
                  <Ionicons
                    name={(rule.actionMode ?? 'shortcut') === 'webhook' ? 'globe-outline' : 'layers-outline'}
                    size={13}
                    color={(rule.actionMode ?? 'shortcut') === 'webhook' ? COLORS.success : COLORS.cyan}
                  />
                  <Text style={styles.shortcutName} numberOfLines={1}>
                    {(rule.actionMode ?? 'shortcut') === 'webhook'
                      ? `Webhook (Hintergrund): ${rule.webhookUrl || '—'}`
                      : (rule.actionMode ?? 'shortcut') === 'both'
                      ? `${rule.shortcutName} + Webhook`
                      : rule.shortcutName || 'Kein Kurzbefehl gesetzt'}
                  </Text>
                </View>

                <Text style={styles.ruleMeta} numberOfLines={1}>
                  {meta.sensorName} • Cooldown {rule.cooldownSeconds}s
                  {rule.inputText ? ` • Input aktiv` : ''}
                </Text>
              </View>

              <View style={styles.ruleRight}>
                <Switch
                  value={rule.enabled}
                  onValueChange={(v) => handleToggleRule(rule.id, v)}
                  trackColor={{ false: COLORS.border, true: rule.color }}
                />
                <TouchableOpacity
                  onPress={() => onTestRule(rule)}
                  style={styles.testBtn}
                >
                  <Ionicons name="play" size={14} color={COLORS.text} />
                  <Text style={styles.testBtnText}>Test</Text>
                </TouchableOpacity>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Rule Editor Modal */}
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
                {editingId ? 'Zuordnung bearbeiten' : 'Neue Kurzbefehl-Regel'}
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={24} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.fieldLabel}>XDK-Auslöser (Event)</Text>
              <View style={styles.eventGrid}>
                {XDK_EVENTS.map((ev) => {
                  const active = eventCode === ev.code;
                  return (
                    <TouchableOpacity
                      key={ev.code}
                      onPress={() => handleSelectEventCode(ev.code)}
                      style={[
                        styles.eventOption,
                        active && {
                          borderColor: ev.defaultColor,
                          backgroundColor: `${ev.defaultColor}22`,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.eventOptionCode,
                          active && { color: ev.defaultColor },
                        ]}
                      >
                        {ev.code}
                      </Text>
                      <Text style={styles.eventOptionTitle} numberOfLines={1}>
                        {ev.shortLabel}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>Anzeigename in der App</Text>
              <TextInput
                style={styles.input}
                value={label}
                onChangeText={setLabel}
                placeholder="z. B. Button 1 (Kurz)"
                placeholderTextColor={COLORS.textMuted}
              />

              <Text style={styles.fieldLabel}>Aktionstyp</Text>
              <View style={styles.modeRow}>
                {(
                  [
                    { key: 'shortcut', label: 'Kurzbefehl' },
                    { key: 'webhook', label: 'Webhook (BG)' },
                    { key: 'both', label: 'Beides' },
                  ] as { key: RuleActionMode; label: string }[]
                ).map((m) => (
                  <TouchableOpacity
                    key={m.key}
                    onPress={() => setActionMode(m.key)}
                    style={[
                      styles.modeBtn,
                      actionMode === m.key && {
                        backgroundColor: COLORS.primarySoft,
                        borderColor: COLORS.primary,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeBtnText,
                        actionMode === m.key && { color: COLORS.primary, fontWeight: '700' },
                      ]}
                    >
                      {m.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {(actionMode === 'shortcut' || actionMode === 'both') && (
                <>
                  <Text style={styles.fieldLabel}>Apple Kurzbefehl-Name (exakt!)</Text>
                  <TextInput
                    style={styles.input}
                    value={shortcutName}
                    onChangeText={setShortcutName}
                    placeholder="z. B. Musik Play/Pause"
                    placeholderTextColor={COLORS.textMuted}
                    autoCorrect={false}
                  />

                  <Text style={styles.fieldLabel}>
                    Optionaler Eingabetext (Platzhalter: {'{{temp}}'}, {'{{hum}}'}, {'{{lux}}'}, {'{{event}}'})
                  </Text>
                  <TextInput
                    style={styles.input}
                    value={inputText}
                    onChangeText={setInputText}
                    placeholder="Leer lassen oder z. B. {{temp}} °C"
                    placeholderTextColor={COLORS.textMuted}
                  />
                </>
              )}

              {(actionMode === 'webhook' || actionMode === 'both') && (
                <>
                  <Text style={styles.fieldLabel}>
                    HTTP-Webhook URL (läuft 100 % im Hintergrund & gesperrt!)
                  </Text>
                  <TextInput
                    style={styles.input}
                    value={webhookUrl}
                    onChangeText={setWebhookUrl}
                    placeholder="https://maker.ifttt.com/... oder http://192.168.1.x/..."
                    placeholderTextColor={COLORS.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />

                  <Text style={styles.fieldLabel}>HTTP-Methode</Text>
                  <View style={styles.modeRow}>
                    {(['GET', 'POST'] as WebhookMethod[]).map((m) => (
                      <TouchableOpacity
                        key={m}
                        onPress={() => setWebhookMethod(m)}
                        style={[
                          styles.modeBtn,
                          webhookMethod === m && {
                            backgroundColor: COLORS.successSoft,
                            borderColor: COLORS.success,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.modeBtnText,
                            webhookMethod === m && { color: COLORS.success, fontWeight: '700' },
                          ]}
                        >
                          {m}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {webhookMethod === 'POST' && (
                    <>
                      <Text style={styles.fieldLabel}>POST Body (optional JSON/Text)</Text>
                      <TextInput
                        style={styles.input}
                        value={webhookBody}
                        onChangeText={setWebhookBody}
                        placeholder='{"event":"{{event}}","temp":{{temp}}}'
                        placeholderTextColor={COLORS.textMuted}
                        autoCapitalize="none"
                        autoCorrect={false}
                      />
                    </>
                  )}
                </>
              )}

              <Text style={styles.fieldLabel}>Cooldown (Sekunden)</Text>
              <TextInput
                style={styles.input}
                value={cooldownStr}
                onChangeText={setCooldownStr}
                keyboardType="number-pad"
                placeholder="2"
                placeholderTextColor={COLORS.textMuted}
              />

              <Text style={styles.fieldLabel}>Farbe</Text>
              <View style={styles.paletteRow}>
                {RULE_PALETTE.map((hex) => (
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
                {RULE_ICONS.map((ic) => (
                  <TouchableOpacity
                    key={ic}
                    onPress={() => setIcon(ic)}
                    style={[
                      styles.iconOption,
                      icon === ic && { borderColor: color, backgroundColor: `${color}22` },
                    ]}
                  >
                    <Ionicons
                      name={ic}
                      size={20}
                      color={icon === ic ? color : COLORS.textSecondary}
                    />
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchLabel}>Regel aktiv</Text>
                </View>
                <Switch
                  value={enabled}
                  onValueChange={setEnabled}
                  trackColor={{ false: COLORS.border, true: COLORS.primary }}
                />
              </View>

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchLabel}>XDK LED-Bestätigung (L:OK)</Text>
                  <Text style={styles.switchHint}>Lässt die XDK-LED kurz aufblinken</Text>
                </View>
                <Switch
                  value={ledAck}
                  onValueChange={setLedAck}
                  trackColor={{ false: COLORS.border, true: COLORS.primary }}
                />
              </View>

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchLabel}>Haptik auf dem iPhone</Text>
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
                      const found = rules.find((r) => r.id === editingId);
                      setModalVisible(false);
                      if (found) handleDelete(found);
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
  statusCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 18,
  },
  statusTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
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
  badgeText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  connectChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: COLORS.primarySoft,
  },
  connectChipText: { color: COLORS.primary, fontSize: 12, fontWeight: '700' },
  masterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    padding: 12,
  },
  masterTitle: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  masterSub: { color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  lastEventBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
  },
  lastEventDot: { width: 10, height: 10, borderRadius: 5 },
  lastEventTitle: { color: COLORS.text, fontSize: 13, fontWeight: '700' },
  lastEventSub: { color: COLORS.cyan, fontSize: 12, marginTop: 1 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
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
  ruleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 10,
    gap: 12,
  },
  ruleIconWrap: {
    width: 46,
    height: 46,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ruleBody: { flex: 1 },
  ruleTopLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ruleLabel: { color: COLORS.text, fontSize: 15, fontWeight: '700', flexShrink: 1 },
  codeTag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5 },
  codeTagText: { fontSize: 10, fontWeight: '800' },
  shortcutLine: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  shortcutName: { color: COLORS.cyan, fontSize: 13, fontWeight: '600', flex: 1 },
  ruleMeta: { color: COLORS.textMuted, fontSize: 11, marginTop: 3 },
  ruleRight: { alignItems: 'flex-end', gap: 8 },
  testBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surfaceElevated,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  testBtnText: { color: COLORS.text, fontSize: 11, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '92%',
    borderTopWidth: 1,
    borderColor: COLORS.borderLight,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  fieldLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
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
  eventGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  eventOption: {
    width: '31%',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 8,
    alignItems: 'center',
  },
  eventOptionCode: { color: COLORS.text, fontSize: 12, fontWeight: '800' },
  eventOptionTitle: { color: COLORS.textSecondary, fontSize: 11, marginTop: 2 },
  modeRow: { flexDirection: 'row', gap: 8 },
  modeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  modeBtnText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  paletteRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  colorSwatch: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorSwatchActive: { borderWidth: 2.5, borderColor: '#FFFFFF' },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconOption: {
    width: 42,
    height: 42,
    borderRadius: 11,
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
    marginTop: 12,
    paddingVertical: 4,
  },
  switchLabel: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
  switchHint: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  modalFooter: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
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
