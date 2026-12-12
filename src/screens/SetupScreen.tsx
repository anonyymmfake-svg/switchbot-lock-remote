import React from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  XDK_BLE_RX_CHAR_UUID,
  XDK_BLE_SERVICE_UUID,
  XDK_BLE_TX_CHAR_UUID,
} from '../services/xdkBle';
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
      'Alle Kurzbefehl-Zuordnungen, Schwellwerte und Logs werden zurückgesetzt.',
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
              <Text style={styles.cardTitle}>Demo-Modus (XDK-Simulator)</Text>
              <Text style={styles.cardSub}>
                Teste alle Kurzbefehl-Auslöser sofort im Tab „Sensoren“, auch ohne verbundenen Bosch XDK 110.
              </Text>
            </View>
            <Switch
              value={settings.demoMode}
              onValueChange={(v) => onUpdateSettings({ demoMode: v })}
              trackColor={{ false: COLORS.border, true: COLORS.warning }}
            />
          </View>
        </View>

        {/* Apple Shortcuts Guide */}
        <View style={styles.card}>
          <View style={styles.titleRow}>
            <Ionicons name="layers-outline" size={19} color={COLORS.cyan} />
            <Text style={styles.cardTitle}>Apple Kurzbefehle einrichten</Text>
          </View>
          <View style={styles.stepsList}>
            <Text style={styles.step}>
              1. Öffne die vorinstallierte <Text style={styles.bold}>Kurzbefehle</Text>-App auf deinem iPhone und erstelle einen Kurzbefehl (z. B. <Text style={styles.bold}>Musik Play/Pause</Text>, HomeKit-Szene, Timer, Nachricht, etc.).
            </Text>
            <Text style={styles.step}>
              2. Tippe hier im Tab <Text style={styles.bold}>Remote</Text> auf eine XDK-Aktion (z. B. <Text style={styles.bold}>Button 1 Kurz</Text>) und trage den <Text style={styles.bold}>exakten Namen</Text> deines Kurzbefehls ein.
            </Text>
            <Text style={styles.step}>
              3. Optional kannst du unter „Eingabetext“ Platzhalter wie <Text style={styles.code}>{'{{temp}}'}</Text>, <Text style={styles.code}>{'{{hum}}'}</Text> oder <Text style={styles.code}>{'{{lux}}'}</Text> an den Kurzbefehl übergeben.
            </Text>
            <Text style={styles.step}>
              4. <Text style={styles.bold}>Wichtig (iOS):</Text> Damit Apple Kurzbefehle vollautomatisch ohne Rückfrage startet, muss diese App im Vordergrund geöffnet sein.
            </Text>
          </View>
        </View>

        {/* Bosch XDK 110 Firmware Guide */}
        <View style={styles.card}>
          <View style={styles.titleRow}>
            <Ionicons name="hardware-chip-outline" size={19} color={COLORS.primary} />
            <Text style={styles.cardTitle}>Bosch XDK 110 flashen</Text>
          </View>
          <View style={styles.stepsList}>
            <Text style={styles.step}>
              1. Öffne die <Text style={styles.bold}>Bosch XDK-Workbench</Text> auf deinem PC und verbinde den XDK per Micro-USB.
            </Text>
            <Text style={styles.step}>
              2. Im Repository liegt im Ordner <Text style={styles.code}>xdk-firmware/</Text> der fertige C-Quellcode (<Text style={styles.code}>AppController.c</Text>, <Text style={styles.code}>AppController.h</Text>, <Text style={styles.code}>Main.c</Text>, <Text style={styles.code}>Makefile</Text>).
            </Text>
            <Text style={styles.step}>
              3. Importiere das Projekt (oder kopiere die Dateien in ein XDK-Template), klicke auf <Text style={styles.bold}>Build</Text> und danach auf <Text style={styles.bold}>Flash</Text>.
            </Text>
            <Text style={styles.step}>
              4. Schalte hier den Demo-Modus aus, gehe in den Tab <Text style={styles.bold}>Verbinden</Text> und kopple dich mit <Text style={styles.bold}>XDK_REMOTE</Text>.
            </Text>
          </View>
        </View>

        {/* BLE Protocol Cheat Sheet */}
        <View style={styles.card}>
          <View style={styles.titleRow}>
            <Ionicons name="bluetooth" size={19} color={COLORS.success} />
            <Text style={styles.cardTitle}>BLE-Protokoll (XDK Bidirectional)</Text>
          </View>
          <Text style={styles.protoLabel}>Service UUID</Text>
          <Text style={styles.protoVal}>{XDK_BLE_SERVICE_UUID}</Text>
          <Text style={styles.protoLabel}>TX Notify (XDK → iPhone)</Text>
          <Text style={styles.protoVal}>{XDK_BLE_TX_CHAR_UUID}</Text>
          <Text style={styles.protoLabel}>RX Write (iPhone → XDK)</Text>
          <Text style={styles.protoVal}>{XDK_BLE_RX_CHAR_UUID}</Text>
          <Text style={styles.protoLabel}>Pakete (≤ 20 Bytes ASCII)</Text>
          <Text style={styles.protoVal}>
            E:B1S | E:B1L | E:B2S | E:B2L | E:SHK | E:TAP | E:CLP | E:DRK | E:BRT | E:TMP | E:HUM{'\n'}
            T:&lt;temp&gt;,&lt;hum&gt;,&lt;lux&gt;  •  B:&lt;akku%&gt;  •  L:OK / L:R1 / L:O1 / L:Y1 / L:OFF / PING
          </Text>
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
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  cardTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
  cardSub: { color: COLORS.textSecondary, fontSize: 12, marginTop: 3 },
  stepsList: { gap: 8 },
  step: { color: COLORS.textSecondary, fontSize: 13, lineHeight: 19 },
  bold: { color: COLORS.text, fontWeight: '700' },
  code: { color: COLORS.cyan, fontWeight: '700' },
  protoLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 8,
    textTransform: 'uppercase',
  },
  protoVal: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 2,
    lineHeight: 18,
  },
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
