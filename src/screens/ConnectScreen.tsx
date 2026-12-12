import React from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme';
import {
  AppSettings,
  BleConnectionState,
  BleDiscoveredDevice,
} from '../types';

interface ConnectScreenProps {
  settings: AppSettings;
  connectionState: BleConnectionState;
  connectedDeviceName: string;
  discoveredDevices: BleDiscoveredDevice[];
  bleError: string | null;
  onStartScan: () => void;
  onStopScan: () => void;
  onConnectDevice: (dev: BleDiscoveredDevice) => void;
  onDisconnect: () => void;
  onSendXdkCommand: (cmd: string, label: string) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
}

export function ConnectScreen({
  settings,
  connectionState,
  connectedDeviceName,
  discoveredDevices,
  bleError,
  onStartScan,
  onStopScan,
  onConnectDevice,
  onDisconnect,
  onSendXdkCommand,
  onUpdateSettings,
}: ConnectScreenProps) {
  const isScanning = connectionState === 'scanning';
  const isConnected = connectionState === 'connected';
  const isConnecting = connectionState === 'connecting';

  const sortedDevices = [...discoveredDevices].sort((a, b) => {
    if (a.isXdk !== b.isXdk) return a.isXdk ? -1 : 1;
    return (b.rssi ?? -120) - (a.rssi ?? -120);
  });

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Connection Status Card */}
        <View style={styles.card}>
          <View style={styles.statusRow}>
            <View
              style={[
                styles.btIconWrap,
                {
                  backgroundColor: isConnected
                    ? COLORS.successSoft
                    : COLORS.primarySoft,
                },
              ]}
            >
              <Ionicons
                name="bluetooth"
                size={26}
                color={isConnected ? COLORS.success : COLORS.primary}
              />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>
                {isConnected
                  ? connectedDeviceName
                  : isConnecting
                  ? 'Verbinde mit XDK…'
                  : isScanning
                  ? 'Suche Bosch XDK 110…'
                  : 'Kein XDK verbunden'}
              </Text>
              <Text style={styles.cardSub}>
                {settings.demoMode
                  ? 'Demo-Modus aktiv (im Setup ausschalten für echtes BLE)'
                  : isConnected
                  ? 'Direkte Bluetooth-LE-Verbindung aktiv'
                  : 'Schalte den Bosch XDK 110 ein und starte den Scan.'}
              </Text>
            </View>
          </View>

          <View style={styles.actionRow}>
            {isConnected ? (
              <TouchableOpacity onPress={onDisconnect} style={styles.disconnectBtn}>
                <Ionicons name="close-circle-outline" size={18} color="#FFFFFF" />
                <Text style={styles.btnText}>Verbindung trennen</Text>
              </TouchableOpacity>
            ) : isScanning ? (
              <TouchableOpacity onPress={onStopScan} style={styles.stopScanBtn}>
                <ActivityIndicator size="small" color="#FFFFFF" />
                <Text style={styles.btnText}>Scan stoppen</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                onPress={onStartScan}
                disabled={isConnecting}
                style={styles.scanBtn}
              >
                <Ionicons name="search" size={18} color="#FFFFFF" />
                <Text style={styles.btnText}>Nach Bosch XDK scannen</Text>
              </TouchableOpacity>
            )}
          </View>

          {bleError && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={16} color={COLORS.danger} />
              <Text style={styles.errorText}>{bleError}</Text>
            </View>
          )}

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchLabel}>Auto-Reconnect beim App-Start</Text>
              <Text style={styles.switchHint}>
                Verbindet automatisch mit dem zuletzt gekoppelten XDK
              </Text>
            </View>
            <Switch
              value={settings.autoReconnect}
              onValueChange={(v) => onUpdateSettings({ autoReconnect: v })}
              trackColor={{ false: COLORS.border, true: COLORS.primary }}
            />
          </View>
        </View>

        {/* XDK Hardware LED Test */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>XDK LED-Test & Ping</Text>
          <Text style={styles.cardSub}>
            Teste die Rückrichtung (iPhone → Bosch XDK 110) über die eingebauten LEDs.
          </Text>

          <View style={styles.ledBtnGrid}>
            <TouchableOpacity
              onPress={() => onSendXdkCommand('L:OK', 'LED Bestätigung (OK)')}
              style={[styles.ledBtn, { borderColor: COLORS.success }]}
            >
              <Ionicons name="checkmark-circle" size={18} color={COLORS.success} />
              <Text style={styles.ledBtnText}>Blink OK</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => onSendXdkCommand('L:R1', 'Rote LED An')}
              style={[styles.ledBtn, { borderColor: COLORS.danger }]}
            >
              <Ionicons name="bulb" size={18} color={COLORS.danger} />
              <Text style={styles.ledBtnText}>Rot An</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => onSendXdkCommand('L:O1', 'Orange LED An')}
              style={[styles.ledBtn, { borderColor: COLORS.warning }]}
            >
              <Ionicons name="bulb" size={18} color={COLORS.warning} />
              <Text style={styles.ledBtnText}>Orange An</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => onSendXdkCommand('L:Y1', 'Gelbe LED An')}
              style={[styles.ledBtn, { borderColor: '#EAB308' }]}
            >
              <Ionicons name="bulb" size={18} color="#EAB308" />
              <Text style={styles.ledBtnText}>Gelb An</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => onSendXdkCommand('L:OFF', 'Alle LEDs Aus')}
              style={styles.ledBtn}
            >
              <Ionicons name="power" size={18} color={COLORS.textSecondary} />
              <Text style={styles.ledBtnText}>Alle Aus</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => onSendXdkCommand('PING', 'Sensoren anfordern')}
              style={[styles.ledBtn, { borderColor: COLORS.primary }]}
            >
              <Ionicons name="pulse" size={18} color={COLORS.primary} />
              <Text style={styles.ledBtnText}>Sensor-Ping</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Discovered Devices */}
        <Text style={styles.sectionTitle}>
          Gefundene Bluetooth-Geräte ({sortedDevices.length})
        </Text>

        {sortedDevices.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="radio-outline" size={32} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>Noch keine Geräte gefunden</Text>
            <Text style={styles.emptySub}>
              Starte den Scan oben. Dein Bosch XDK 110 meldet sich als „XDK_REMOTE“.
            </Text>
          </View>
        ) : (
          sortedDevices.map((dev) => (
            <TouchableOpacity
              key={dev.id}
              onPress={() => onConnectDevice(dev)}
              style={[
                styles.deviceRow,
                dev.isXdk && {
                  borderColor: COLORS.primary,
                  backgroundColor: COLORS.primarySoft,
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <View style={styles.devTitleRow}>
                  <Text style={styles.devName}>{dev.name}</Text>
                  {dev.isXdk && (
                    <View style={styles.xdkBadge}>
                      <Text style={styles.xdkBadgeText}>BOSCH XDK</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.devMeta}>
                  ID: {dev.id.slice(0, 18)}… {dev.rssi != null ? `• ${dev.rssi} dBm` : ''}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={COLORS.textSecondary} />
            </TouchableOpacity>
          ))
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
    marginBottom: 16,
  },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  btIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
  cardSub: { color: COLORS.textSecondary, fontSize: 12, marginTop: 3 },
  actionRow: { marginTop: 14 },
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 13,
    borderRadius: 12,
  },
  stopScanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.warning,
    paddingVertical: 13,
    borderRadius: 12,
  },
  disconnectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.danger,
    paddingVertical: 13,
    borderRadius: 12,
  },
  btnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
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
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  switchLabel: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
  switchHint: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  ledBtnGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  ledBtn: {
    width: '31%',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 11,
    alignItems: 'center',
    gap: 5,
  },
  ledBtnText: { color: COLORS.text, fontSize: 12, fontWeight: '700' },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 10,
  },
  deviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
    gap: 10,
  },
  devTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  devName: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  xdkBadge: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  xdkBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  devMeta: { color: COLORS.textMuted, fontSize: 11, marginTop: 3 },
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
