import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fetchDevices, isLockDevice } from '../api/switchbot';
import { COLORS } from '../theme';
import { AppSettings, SwitchBotDevice } from '../types';

interface SetupScreenProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetDefaults: () => void;
  onRefreshStatus: () => void;
}

export function SetupScreen({
  settings,
  onUpdateSettings,
  onResetDefaults,
  onRefreshStatus,
}: SetupScreenProps) {
  const [showToken, setShowToken] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [devices, setDevices] = useState<SwitchBotDevice[]>([]);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const handleFetchDevices = async () => {
    setLoadingDevices(true);
    setFetchError(null);
    try {
      const list = await fetchDevices(settings);
      setDevices(list);
      if (list.length === 0) {
        setFetchError('Keine Geräte im SwitchBot-Account gefunden.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unbekannter Fehler';
      setFetchError(msg);
    } finally {
      setLoadingDevices(false);
    }
  };

  const handleSelectDevice = (dev: SwitchBotDevice) => {
    onUpdateSettings({
      deviceId: dev.deviceId,
      deviceName: dev.deviceName,
    });
    setTimeout(() => onRefreshStatus(), 120);
    Alert.alert('Gerät ausgewählt', `${dev.deviceName} (${dev.deviceId}) ist jetzt aktiv.`);
  };

  const handleConfirmReset = () => {
    Alert.alert(
      'Auf Standardwerte zurücksetzen?',
      'Alle eigenen Buttons, Makros, Zeitpläne, Logs und Zugangsdaten werden zurückgesetzt.',
      [
        { text: 'Abbrechen', style: 'cancel' },
        { text: 'Zurücksetzen', style: 'destructive', onPress: onResetDefaults },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Demo Mode Card */}
        <View style={styles.card}>
          <View style={styles.switchRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={styles.cardTitle}>Demo-Modus (Simulator)</Text>
              <Text style={styles.cardSub}>
                Testet Buttons, LED-Impuls, Makros, Timer & Status sofort ohne API-Token.
              </Text>
            </View>
            <Switch
              value={settings.demoMode}
              onValueChange={(val) => onUpdateSettings({ demoMode: val })}
              trackColor={{ false: COLORS.border, true: COLORS.warning }}
            />
          </View>
        </View>

        {/* Cloud API Credentials */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>SwitchBot Cloud API v1.1</Text>
          <Text style={styles.cardSub}>
            Authentifizierung über HMAC-SHA256 (Token + Timestamp + Nonce).
          </Text>

          <Text style={styles.fieldLabel}>Open Token</Text>
          <View style={styles.secretRow}>
            <TextInput
              style={styles.secretInput}
              value={settings.token}
              onChangeText={(v) => onUpdateSettings({ token: v })}
              placeholder="SwitchBot API Token einfügen"
              placeholderTextColor={COLORS.textMuted}
              secureTextEntry={!showToken}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TouchableOpacity
              onPress={() => setShowToken((v) => !v)}
              style={styles.eyeBtn}
            >
              <Ionicons
                name={showToken ? 'eye-off-outline' : 'eye-outline'}
                size={20}
                color={COLORS.textSecondary}
              />
            </TouchableOpacity>
          </View>

          <Text style={styles.fieldLabel}>Secret Key</Text>
          <View style={styles.secretRow}>
            <TextInput
              style={styles.secretInput}
              value={settings.secret}
              onChangeText={(v) => onUpdateSettings({ secret: v })}
              placeholder="SwitchBot Secret Key einfügen"
              placeholderTextColor={COLORS.textMuted}
              secureTextEntry={!showSecret}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TouchableOpacity
              onPress={() => setShowSecret((v) => !v)}
              style={styles.eyeBtn}
            >
              <Ionicons
                name={showSecret ? 'eye-off-outline' : 'eye-outline'}
                size={20}
                color={COLORS.textSecondary}
              />
            </TouchableOpacity>
          </View>

          <Text style={styles.fieldLabel}>Aktive Device ID</Text>
          <TextInput
            style={styles.input}
            value={settings.deviceId}
            onChangeText={(v) => onUpdateSettings({ deviceId: v })}
            placeholder="z. B. C123456789AB"
            placeholderTextColor={COLORS.textMuted}
            autoCapitalize="characters"
            autoCorrect={false}
          />

          <TouchableOpacity
            onPress={handleFetchDevices}
            disabled={loadingDevices}
            style={styles.primaryBtn}
          >
            {loadingDevices ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="cloud-download-outline" size={18} color="#FFFFFF" />
            )}
            <Text style={styles.primaryBtnText}>
              {loadingDevices ? 'Suche Geräte…' : 'Geräte über Gateway abrufen'}
            </Text>
          </TouchableOpacity>

          {fetchError && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={16} color={COLORS.danger} />
              <Text style={styles.errorText}>{fetchError}</Text>
            </View>
          )}

          {devices.length > 0 && (
            <View style={styles.deviceList}>
              <Text style={styles.subHeader}>Gefundene Geräte ({devices.length})</Text>
              {devices.map((dev) => {
                const isLock = isLockDevice(dev);
                const selected = settings.deviceId === dev.deviceId;
                return (
                  <TouchableOpacity
                    key={dev.deviceId}
                    onPress={() => handleSelectDevice(dev)}
                    style={[
                      styles.deviceRow,
                      selected && {
                        borderColor: COLORS.primary,
                        backgroundColor: COLORS.primarySoft,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <View style={styles.deviceNameRow}>
                        <Text style={styles.deviceName}>{dev.deviceName}</Text>
                        {isLock && (
                          <View style={styles.lockBadge}>
                            <Text style={styles.lockBadgeText}>LOCK</Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.deviceMeta}>
                        {dev.deviceType} • {dev.deviceId}
                      </Text>
                    </View>
                    <Ionicons
                      name={selected ? 'checkmark-circle' : 'chevron-forward'}
                      size={20}
                      color={selected ? COLORS.primary : COLORS.textMuted}
                    />
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        {/* Step-by-Step Setup Guide */}
        <View style={styles.card}>
          <View style={styles.titleIconRow}>
            <Ionicons name="key-outline" size={19} color={COLORS.primary} />
            <Text style={styles.cardTitle}>Anleitung: Token & Secret finden</Text>
          </View>
          <View style={styles.stepsList}>
            <Text style={styles.guideStep}>
              1. Öffne die offizielle <Text style={styles.bold}>SwitchBot App</Text> auf deinem iPhone.
            </Text>
            <Text style={styles.guideStep}>
              2. Tippe unten rechts auf <Text style={styles.bold}>Profil → Einstellungen</Text>.
            </Text>
            <Text style={styles.guideStep}>
              3. Tippe <Text style={styles.bold}>10× schnell auf „App-Version“</Text>, bis die Entwickleroptionen erscheinen.
            </Text>
            <Text style={styles.guideStep}>
              4. Öffne <Text style={styles.bold}>Entwickleroptionen</Text> und kopiere <Text style={styles.bold}>Token</Text> und <Text style={styles.bold}>Secret</Text> hier hinein.
            </Text>
            <Text style={styles.guideStep}>
              5. Aktiviere in den Schloss-Einstellungen unbedingt <Text style={styles.bold}>Cloud-Dienste</Text> (über deinen SwitchBot Hub / Gateway).
            </Text>
            <Text style={styles.guideStep}>
              6. Schalte oben den <Text style={styles.bold}>Demo-Modus aus</Text> und tippe auf „Geräte über Gateway abrufen“.
            </Text>
          </View>
        </View>

        {/* Hardware Cheat Sheet */}
        <View style={styles.card}>
          <View style={styles.titleIconRow}>
            <Ionicons name="hardware-chip-outline" size={19} color={COLORS.warning} />
            <Text style={styles.cardTitle}>Hardware-Spickzettel (LED-Mod)</Text>
          </View>
          <View style={styles.hwBlock}>
            <Text style={styles.hwHeading}>• Vorwiderstand (Pflicht!)</Text>
            <Text style={styles.hwText}>
              Schalte immer einen <Text style={styles.bold}>220–470 Ω</Text> Widerstand in Reihe zur LED (Motorausgang liefert ca. 3–6 V aus den CR123A-Batterien).
            </Text>
          </View>
          <View style={styles.hwBlock}>
            <Text style={styles.hwHeading}>• H-Brücke & antiparallele LEDs</Text>
            <Text style={styles.hwText}>
              Der Motortreiber polt die Spannung um: <Text style={styles.bold}>unlock</Text> = Polarität A, <Text style={styles.bold}>lock</Text> = Polarität B. Mit zwei antiparallelen LEDs (z. B. Grün + Blau) lassen sich beide Richtungen getrennt ansteuern!
            </Text>
          </View>
          <View style={styles.hwBlock}>
            <Text style={styles.hwHeading}>• Impuls-Timeout (~2,8 s) & „jammed“</Text>
            <Text style={styles.hwText}>
              Ohne Motor dreht sich der Positionssensor nicht. Die Firmware schaltet den Ausgang nach ca. 2,5–3 s automatisch ab und meldet „jammed“ – das ist normal und schont die Batterie.
            </Text>
          </View>
        </View>

        {/* Reset */}
        <TouchableOpacity onPress={handleConfirmReset} style={styles.resetBtn}>
          <Ionicons name="refresh-circle-outline" size={20} color={COLORS.danger} />
          <Text style={styles.resetBtnText}>Auf Standardwerte zurücksetzen</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  scrollContent: { padding: 16, paddingBottom: 36 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 16,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center' },
  titleIconRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  cardTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
  cardSub: { color: COLORS.textSecondary, fontSize: 12, marginTop: 3 },
  fieldLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 14,
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  secretRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  secretInput: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: COLORS.text,
    fontSize: 14,
  },
  eyeBtn: { paddingHorizontal: 12, paddingVertical: 10 },
  input: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: COLORS.text,
    fontSize: 14,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 13,
    borderRadius: 12,
    marginTop: 16,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerSoft,
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
  },
  errorText: { flex: 1, color: '#FCA5A5', fontSize: 12 },
  deviceList: { marginTop: 16 },
  subHeader: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  deviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
    gap: 10,
  },
  deviceNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  deviceName: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  lockBadge: {
    backgroundColor: COLORS.successSoft,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  lockBadgeText: { color: COLORS.success, fontSize: 10, fontWeight: '800' },
  deviceMeta: { color: COLORS.textMuted, fontSize: 11, marginTop: 3 },
  stepsList: { gap: 8 },
  guideStep: { color: COLORS.textSecondary, fontSize: 13, lineHeight: 19 },
  bold: { color: COLORS.text, fontWeight: '700' },
  hwBlock: { marginBottom: 10 },
  hwHeading: { color: COLORS.warning, fontSize: 13, fontWeight: '700', marginBottom: 3 },
  hwText: { color: COLORS.textSecondary, fontSize: 13, lineHeight: 19 },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: COLORS.danger,
    paddingVertical: 13,
    borderRadius: 14,
  },
  resetBtnText: { color: COLORS.danger, fontSize: 14, fontWeight: '700' },
});
