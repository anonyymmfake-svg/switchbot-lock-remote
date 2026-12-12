import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_RULES,
  DEFAULT_SETTINGS,
  DEFAULT_THRESHOLDS,
} from './defaults';
import {
  ActivityLogEntry,
  AppSettings,
  SensorThresholds,
  ShortcutRule,
} from './types';

const KEYS = {
  SETTINGS: '@xdkremote/settings_v2',
  RULES: '@xdkremote/rules_v2',
  THRESHOLDS: '@xdkremote/thresholds_v2',
  LOGS: '@xdkremote/logs_v2',
};

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJson<T>(key: string, value: T): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

export async function loadAllData(): Promise<{
  settings: AppSettings;
  rules: ShortcutRule[];
  thresholds: SensorThresholds;
  logs: ActivityLogEntry[];
}> {
  const [settings, rules, thresholds, logs] = await Promise.all([
    readJson<AppSettings>(KEYS.SETTINGS, DEFAULT_SETTINGS),
    readJson<ShortcutRule[]>(KEYS.RULES, DEFAULT_RULES),
    readJson<SensorThresholds>(KEYS.THRESHOLDS, DEFAULT_THRESHOLDS),
    readJson<ActivityLogEntry[]>(KEYS.LOGS, []),
  ]);

  return {
    settings: { ...DEFAULT_SETTINGS, ...settings },
    rules: Array.isArray(rules) ? rules : DEFAULT_RULES,
    thresholds: { ...DEFAULT_THRESHOLDS, ...thresholds },
    logs: Array.isArray(logs) ? logs : [],
  };
}

export const saveSettings = (v: AppSettings) => writeJson(KEYS.SETTINGS, v);
export const saveRules = (v: ShortcutRule[]) => writeJson(KEYS.RULES, v);
export const saveThresholds = (v: SensorThresholds) => writeJson(KEYS.THRESHOLDS, v);
export const saveLogs = (v: ActivityLogEntry[]) => writeJson(KEYS.LOGS, v.slice(0, 200));

export async function resetAllData(): Promise<void> {
  await AsyncStorage.multiRemove(Object.values(KEYS));
}
