import { Ionicons } from '@expo/vector-icons';

export type IoniconName = keyof typeof Ionicons.glyphMap;

export type TabKey = 'live' | 'remote' | 'connect' | 'log' | 'setup';

export type XdkEventCode =
  | 'MOV' // Bewegung erkannt (Bewegungsalarm)
  | 'B1S' // Button 1 Kurz
  | 'B1L' // Button 1 Lang
  | 'B2S' // Button 2 Kurz
  | 'B2L' // Button 2 Lang
  | 'SHK' // Schütteln (BMA280)
  | 'TAP' // Klopfen / Tap (BMA280)
  | 'CLP' // Klatschen / Lautstärke (AKU340)
  | 'DRK' // Dunkelheit (MAX44009)
  | 'BRT' // Licht / Hell (MAX44009)
  | 'TMP' // Temperatur-Schwelle (BME280)
  | 'HUM'; // Luftfeuchte-Schwelle (BME280)

export type TriggerCategory = 'button' | 'motion' | 'audio' | 'environment';

export type RuleActionMode = 'shortcut' | 'webhook' | 'both';

export type WebhookMethod = 'GET' | 'POST';

export type HardwareButtonAlarmAction = 'arm' | 'disarm' | 'toggle' | 'none';

export interface ShortcutRule {
  id: string;
  eventCode: XdkEventCode;
  label: string;
  actionMode?: RuleActionMode;
  shortcutName: string;
  inputText: string;
  webhookUrl?: string;
  webhookMethod?: WebhookMethod;
  webhookBody?: string;
  enabled: boolean;
  cooldownSeconds: number;
  ledAck: boolean;
  haptic: boolean;
  icon: IoniconName;
  color: string;
}

export interface SensorTelemetry {
  temperatureC: number | null;
  humidityPct: number | null;
  pressureHpa: number | null;
  lightLux: number | null;
  accelDeltaMg: number | null;
  noiseMv: number | null;
  batteryPct: number | null;
  updatedAt: string | null;
}

export interface SensorThresholds {
  darkBelowLux: number;
  brightAboveLux: number;
  tempAboveC: number;
  humidityAbovePct: number;
  evaluateInApp: boolean;
}

export interface BleDiscoveredDevice {
  id: string;
  name: string;
  rssi: number | null;
  isXdk: boolean;
}

export type BleConnectionState =
  | 'disconnected'
  | 'scanning'
  | 'connecting'
  | 'connected';

export type LogCategory = 'button' | 'sensor' | 'shortcut' | 'webhook' | 'ble' | 'error';

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  category: LogCategory;
  title: string;
  detail: string;
  success: boolean;
}

export interface AppSettings {
  demoMode: boolean;
  autoReconnect: boolean;
  lastDeviceId: string;
  lastDeviceName: string;
  shortcutsFeatureEnabled: boolean; // Default false: hides & disables Shortcuts tab
  globalShortcutEnabled: boolean;
  motionAlarmEnabled: boolean; // Armed on XDK (M:1 / M:0)
  motionNotifyOnPhone: boolean; // Send iPhone push notification on E:MOV
  motionSensitivityMg: number; // 80..1500 mg (lower = more sensitive)
  button1AlarmAction: HardwareButtonAlarmAction; // XDK Button 1 short press
  button2AlarmAction: HardwareButtonAlarmAction; // XDK Button 2 short press
  ntfyTopic: string;
}

export interface LastEventBanner {
  eventCode: XdkEventCode;
  label: string;
  shortcutName: string;
  color: string;
  triggeredAt: number;
}
