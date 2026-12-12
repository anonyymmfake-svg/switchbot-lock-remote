import { IoniconName, TriggerCategory, XdkEventCode } from './types';

export const COLORS = {
  bg: '#0B0F17',
  surface: '#131A26',
  surfaceAlt: '#1A2333',
  surfaceElevated: '#1F2A3D',
  border: '#243047',
  borderLight: '#2F3F5C',
  text: '#F1F5F9',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  primary: '#3B82F6',
  primarySoft: 'rgba(59, 130, 246, 0.16)',
  success: '#22C55E',
  successSoft: 'rgba(34, 197, 94, 0.16)',
  warning: '#F59E0B',
  warningSoft: 'rgba(245, 158, 11, 0.16)',
  danger: '#EF4444',
  dangerSoft: 'rgba(239, 68, 68, 0.16)',
  purple: '#A855F7',
  purpleSoft: 'rgba(168, 85, 247, 0.16)',
  cyan: '#06B6D4',
  cyanSoft: 'rgba(6, 182, 212, 0.16)',
};

export const RULE_PALETTE = [
  '#3B82F6',
  '#22C55E',
  '#F59E0B',
  '#A855F7',
  '#06B6D4',
  '#EF4444',
  '#EC4899',
  '#10B981',
  '#F97316',
  '#6366F1',
];

export const RULE_ICONS: IoniconName[] = [
  'radio-button-on',
  'hand-left',
  'musical-notes',
  'bulb',
  'moon',
  'sunny',
  'mic',
  'phone-portrait',
  'flash',
  'thermometer',
  'water',
  'timer',
  'home',
  'play',
  'notifications',
  'rocket',
];

export interface XdkEventMeta {
  code: XdkEventCode;
  title: string;
  shortLabel: string;
  sensorName: string;
  category: TriggerCategory;
  defaultIcon: IoniconName;
  defaultColor: string;
}

export const XDK_EVENTS: XdkEventMeta[] = [
  {
    code: 'MOV',
    title: 'Bewegung erkannt (Alarm)',
    shortLabel: 'Bewegung',
    sensorName: 'BMA280 Bewegungsalarm',
    category: 'motion',
    defaultIcon: 'notifications',
    defaultColor: '#EF4444',
  },
  {
    code: 'B1S',
    title: 'Button 1 (Kurz)',
    shortLabel: 'Btn 1 Kurz',
    sensorName: 'XDK Taster 1',
    category: 'button',
    defaultIcon: 'radio-button-on',
    defaultColor: '#3B82F6',
  },
  {
    code: 'B1D',
    title: 'Button 1 (2× Druck)',
    shortLabel: 'Btn 1 (2×)',
    sensorName: 'XDK Taster 1 (Doppelklick)',
    category: 'button',
    defaultIcon: 'radio-button-on',
    defaultColor: '#38BDF8',
  },
  {
    code: 'B1L',
    title: 'Button 1 (Lang)',
    shortLabel: 'Btn 1 Lang',
    sensorName: 'XDK Taster 1 (≥ 0,8 s)',
    category: 'button',
    defaultIcon: 'play',
    defaultColor: '#6366F1',
  },
  {
    code: 'B2S',
    title: 'Button 2 (Kurz)',
    shortLabel: 'Btn 2 Kurz',
    sensorName: 'XDK Taster 2',
    category: 'button',
    defaultIcon: 'bulb',
    defaultColor: '#22C55E',
  },
  {
    code: 'B2D',
    title: 'Button 2 (2× Druck)',
    shortLabel: 'Btn 2 (2×)',
    sensorName: 'XDK Taster 2 (Doppelklick)',
    category: 'button',
    defaultIcon: 'bulb',
    defaultColor: '#34D399',
  },
  {
    code: 'B2L',
    title: 'Button 2 (Lang)',
    shortLabel: 'Btn 2 Lang',
    sensorName: 'XDK Taster 2 (≥ 0,8 s)',
    category: 'button',
    defaultIcon: 'moon',
    defaultColor: '#10B981',
  },
  {
    code: 'SHK',
    title: 'Schütteln',
    shortLabel: 'Schütteln',
    sensorName: 'BMA280 Beschleunigung',
    category: 'motion',
    defaultIcon: 'phone-portrait',
    defaultColor: '#F59E0B',
  },
  {
    code: 'TAP',
    title: 'Klopfen (Tap)',
    shortLabel: 'Klopfen',
    sensorName: 'BMA280 Beschleunigung',
    category: 'motion',
    defaultIcon: 'hand-left',
    defaultColor: '#F97316',
  },
  {
    code: 'CLP',
    title: 'Klatschen / Lautstärke',
    shortLabel: 'Klatschen',
    sensorName: 'AKU340 Mikrofon',
    category: 'audio',
    defaultIcon: 'mic',
    defaultColor: '#A855F7',
  },
  {
    code: 'DRK',
    title: 'Dunkelheit erkannt',
    shortLabel: 'Dunkel',
    sensorName: 'MAX44009 Lichtsensor',
    category: 'environment',
    defaultIcon: 'moon',
    defaultColor: '#06B6D4',
  },
  {
    code: 'BRT',
    title: 'Licht / Hell erkannt',
    shortLabel: 'Hell',
    sensorName: 'MAX44009 Lichtsensor',
    category: 'environment',
    defaultIcon: 'sunny',
    defaultColor: '#F59E0B',
  },
  {
    code: 'TMP',
    title: 'Temperatur-Alarm',
    shortLabel: 'Temperatur',
    sensorName: 'BME280 Umweltsensor',
    category: 'environment',
    defaultIcon: 'thermometer',
    defaultColor: '#EF4444',
  },
  {
    code: 'HUM',
    title: 'Luftfeuchte-Alarm',
    shortLabel: 'Luftfeuchte',
    sensorName: 'BME280 Umweltsensor',
    category: 'environment',
    defaultIcon: 'water',
    defaultColor: '#06B6D4',
  },
];

export function getEventMeta(code: XdkEventCode): XdkEventMeta {
  return XDK_EVENTS.find((e) => e.code === code) ?? XDK_EVENTS[0];
}
