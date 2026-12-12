import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_BUTTONS,
  DEFAULT_MACROS,
  DEFAULT_SCHEDULES,
  DEFAULT_SETTINGS,
} from './defaults';
import {
  ActivityLogEntry,
  AppSettings,
  Macro,
  RemoteButton,
  ScheduleItem,
} from './types';

const KEYS = {
  SETTINGS: '@lockled/settings_v1',
  BUTTONS: '@lockled/buttons_v1',
  MACROS: '@lockled/macros_v1',
  SCHEDULES: '@lockled/schedules_v1',
  LOGS: '@lockled/logs_v1',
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
    // Ignore storage write errors gracefully
  }
}

export async function loadAllData(): Promise<{
  settings: AppSettings;
  buttons: RemoteButton[];
  macros: Macro[];
  schedules: ScheduleItem[];
  logs: ActivityLogEntry[];
}> {
  const [settings, buttons, macros, schedules, logs] = await Promise.all([
    readJson<AppSettings>(KEYS.SETTINGS, DEFAULT_SETTINGS),
    readJson<RemoteButton[]>(KEYS.BUTTONS, DEFAULT_BUTTONS),
    readJson<Macro[]>(KEYS.MACROS, DEFAULT_MACROS),
    readJson<ScheduleItem[]>(KEYS.SCHEDULES, DEFAULT_SCHEDULES),
    readJson<ActivityLogEntry[]>(KEYS.LOGS, []),
  ]);

  return {
    settings: { ...DEFAULT_SETTINGS, ...settings },
    buttons: Array.isArray(buttons) ? buttons : DEFAULT_BUTTONS,
    macros: Array.isArray(macros) ? macros : DEFAULT_MACROS,
    schedules: Array.isArray(schedules) ? schedules : DEFAULT_SCHEDULES,
    logs: Array.isArray(logs) ? logs : [],
  };
}

export const saveSettings = (v: AppSettings) => writeJson(KEYS.SETTINGS, v);
export const saveButtons = (v: RemoteButton[]) => writeJson(KEYS.BUTTONS, v);
export const saveMacros = (v: Macro[]) => writeJson(KEYS.MACROS, v);
export const saveSchedules = (v: ScheduleItem[]) => writeJson(KEYS.SCHEDULES, v);
export const saveLogs = (v: ActivityLogEntry[]) => writeJson(KEYS.LOGS, v.slice(0, 200));

export async function resetAllData(): Promise<void> {
  await AsyncStorage.multiRemove(Object.values(KEYS));
}
