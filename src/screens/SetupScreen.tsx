import React from 'react';
import {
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
import { COLORS } from '../theme';
import { AppSettings } from '../types';

interface SetupScreenProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetDefaults: () => void;
}

export function SetupScreen({
  settings,
  onUpdateSettings,
  onResetDefaults,
}: SetupScreenProps) {
  const handleConfirmReset = () => {
    Alert.alert(
      'Auf Standardwerte zurücksetzen?',
      'Alle Einstellungen, Regeln und Logs werden zurückgesetzt.',
      [
        { text: 'Abbrechen', style: 'cancel' },
        { text: 'Zurücksetzen', style: 'destructive', onPress: onResetDefaults },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Optional Shortcuts Feature Toggle */}
        <View style={styles.card}>
          <View style={styles.switchRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={styles.cardTitle}>Kurzbefehle aktivieren</Text>
              <Text style={styles.cardSub}>
                Blendet den Tab „Kurzbefehle“ ein und aktiviert die Steuerung von Apple Kurzbefehlen & Webhooks über XDK-Tasten/Sensoren.
              </Text>
            </View>
            <Switch
              value={settings.shortcutsFeatureEnabled}
              onValueChange={(v) =>
                onUpdateSettings({
                  shortcutsFeatureEnabled: v,
                  globalShortcutEnabled: v,
                })
              }
              trackColor={{ false: COLORS.border, true: COLORS.primary }}
            />
          </View>
        </View>

        {/* WLAN Push (ntfy.sh) Guide */}
        <View style={styles.card}>
          <View style={styles.titleRow}>
            <Ionicons name="wifi" size={19} color={COLORS.success} />
            <Text style={styles.cardTitle}>WLAN-Bewegungsalarm (weltweit via ntfy.sh)</Text>
          </View>
          <Text style={styles.cardSub}>
            Dein Bosch XDK 110 kann Bewegungen direkt per 2,4-GHz-WLAN an dein iPhone melden – auch wenn du gar nicht zu Hause bist!
          </Text>

          <Text style={styles.fieldLabel}>Dein ntfy.sh Topic (Notiz)</Text>
          <TextInput
            style={styles.input}
            value={settings.ntfyTopic}
            onChangeText={(v) => onUpdateSettings({ ntfyTopic: v })}
            placeholder="z. B. julius-xdk-alarm-7391"
            placeholderTextColor={COLORS.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
          />

          <View style={styles.stepsList}>
            <Text style={styles.step}>
              1. Installiere die kostenlose App <Text style={styles.bold}>ntfy</Text> aus dem Apple App Store und abonniere genau dein Topic (z. B. <Text style={styles.code}>{settings.ntfyTopic || 'julius-xdk-alarm-7391'}</Text>).
            </Text>
            <Text style={styles.step}>
              2. Trage auf deinem PC in <Text style={styles.code}>xdk-firmware/source/WifiSecrets.h</Text> deinen <Text style={styles.bold}>2,4-GHz-WLAN-Namen</Text>, dein <Text style={styles.bold}>Passwort</Text> sowie dein Topic ein und setze <Text style={styles.code}>WIFI_ENABLED 1</Text>.
            </Text>
            <Text style={styles.step}>
              3. Kurz in der XDK-Workbench auf <Text style={styles.bold}>Flash</Text> klicken – fertig! Der XDK meldet sich ab dann automatisch per WLAN & Bluetooth.
            </Text>
          </View>
        </View>

        {/* Demo Mode Card */}
        <View style={styles.card}>
          <View style={styles.switchRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={styles.cardTitle}>Demo-Modus</Text>
              <Text style={styles.cardSub}>
                Simuliert Sensordaten ohne verbundenen Bosch XDK 110.
              </Text>
            </View>
            <Switch
              value={settings.demoMode}
              onValueChange={(v) => onUpdateSettings({ demoMode: v })}
              trackColor={{ false: COLORS.border, true: COLORS.warning }}
            />
          </View>
        </View>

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
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  cardTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
  cardSub: { color: COLORS.textSecondary, fontSize: 12, marginTop: 3, lineHeight: 18 },
  fieldLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 14,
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
    fontSize: 14,
    marginBottom: 12,
  },
  stepsList: { gap: 8 },
  step: { color: COLORS.textSecondary, fontSize: 13, lineHeight: 19 },
  bold: { color: COLORS.text, fontWeight: '700' },
  code: { color: COLORS.cyan, fontWeight: '700' },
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
