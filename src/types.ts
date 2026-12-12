import { Ionicons } from '@expo/vector-icons';

export type LockCommand = 'unlock' | 'lock' | 'deadbolt';

export type IoniconName = keyof typeof Ionicons.glyphMap;

export type TabKey = 'remote' | 'macros' | 'timer' | 'status' | 'setup';

export interface RemoteButton {
  id: string;
  name: string;
  subtitle: string;
  command: LockCommand;
  icon: IoniconName;
  color: string;
  confirmBeforeSend: boolean;
  haptic: boolean;
}

export interface MacroStep {
  id: string;
  type: 'command' | 'delay';
  command?: LockCommand;
  delaySeconds?: number;
}

export interface Macro {
  id: string;
  name: string;
  description: string;
  repeatCount: number; // 1..20
  steps: MacroStep[];
}

export type ScheduleTarget =
  | { type: 'command'; command: LockCommand }
  | { type: 'macro'; macroId: string };

export interface ScheduleItem {
  id: string;
  name: string;
  hour: number; // 0..23
  minute: number; // 0..59
  days: number[]; // 0 = Mo, 1 = Di, ..., 6 = So
  enabled: boolean;
  target: ScheduleTarget;
  lastTriggeredKey?: string;
}

export type LogCategory = 'button' | 'macro' | 'timer' | 'error';

export interface ActivityLogEntry {
  id: string;
  timestamp: string; // ISO string
  category: LogCategory;
  title: string;
  detail: string;
  success: boolean;
}

export interface SwitchBotDevice {
  deviceId: string;
  deviceName: string;
  deviceType: string;
  enableCloudService?: boolean;
  hubDeviceId?: string;
  group?: boolean;
  master?: boolean;
}

export interface LockStatus {
  deviceId: string;
  deviceType: string;
  battery: number | null;
  lockState: string;
  doorState: string;
  calibrate: boolean | null;
  version: string;
  fetchedAt: string;
}

export type AutoRefreshInterval = 0 | 15 | 30 | 60;

export interface AppSettings {
  demoMode: boolean;
  token: string;
  secret: string;
  deviceId: string;
  deviceName: string;
  autoRefreshSeconds: AutoRefreshInterval;
}

export interface LedPulseState {
  active: boolean;
  color: string;
  label: string;
  command: LockCommand;
  startedAt: number;
  durationMs: number;
}

export interface MacroRunProgress {
  macroId: string;
  macroName: string;
  currentRepeat: number;
  totalRepeats: number;
  currentStepIndex: number;
  totalSteps: number;
  statusText: string;
  progress: number; // 0..1
}

export interface CountdownState {
  active: boolean;
  remainingSeconds: number;
  totalSeconds: number;
  target: ScheduleTarget;
  label: string;
}
