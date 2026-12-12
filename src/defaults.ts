import { AppSettings, Macro, RemoteButton, ScheduleItem } from './types';

export const DEFAULT_SETTINGS: AppSettings = {
  demoMode: true,
  token: '',
  secret: '',
  deviceId: 'DEMO-LOCK-GEN1-001',
  deviceName: 'Smart Lock Gen 1 (LED-Mod)',
  autoRefreshSeconds: 30,
};

export const DEFAULT_BUTTONS: RemoteButton[] = [
  {
    id: 'btn-led-unlock',
    name: 'LED An (Unlock)',
    subtitle: 'Vorwärts-Impuls (~2,8 s)',
    command: 'unlock',
    icon: 'bulb',
    color: '#22C55E',
    confirmBeforeSend: false,
    haptic: true,
  },
  {
    id: 'btn-led-lock',
    name: 'Gegenrichtung (Lock)',
    subtitle: 'Rückwärts-Impuls (H-Brücke / 2. LED)',
    command: 'lock',
    icon: 'swap-horizontal',
    color: '#3B82F6',
    confirmBeforeSend: false,
    haptic: true,
  },
  {
    id: 'btn-led-test',
    name: 'Test-Impuls',
    subtitle: 'Funktions-Check (Deadbolt)',
    command: 'deadbolt',
    icon: 'flash',
    color: '#F59E0B',
    confirmBeforeSend: false,
    haptic: true,
  },
];

export const DEFAULT_MACROS: Macro[] = [
  {
    id: 'macro-blink-3x',
    name: '3× LED Blink-Sequenz',
    description: 'Sendet 3× hintereinander einen Unlock-Impuls mit Pause dazwischen.',
    repeatCount: 3,
    steps: [
      { id: 'st-1', type: 'command', command: 'unlock' },
      { id: 'st-2', type: 'delay', delaySeconds: 4 },
    ],
  },
  {
    id: 'macro-alternating',
    name: 'Wechsel-Test (A ↔ B)',
    description: 'Wechselt zwischen Unlock (LED A) und Lock (LED B) für antiparallele LEDs.',
    repeatCount: 2,
    steps: [
      { id: 'st-a1', type: 'command', command: 'unlock' },
      { id: 'st-a2', type: 'delay', delaySeconds: 4 },
      { id: 'st-a3', type: 'command', command: 'lock' },
      { id: 'st-a4', type: 'delay', delaySeconds: 4 },
    ],
  },
];

export const DEFAULT_SCHEDULES: ScheduleItem[] = [
  {
    id: 'sched-evening-pulse',
    name: 'Abend-Signal',
    hour: 20,
    minute: 0,
    days: [0, 1, 2, 3, 4],
    enabled: false,
    target: { type: 'command', command: 'unlock' },
  },
];
