import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const existing = await Notifications.getPermissionsAsync();
    if (existing.status === 'granted') return true;
    const req = await Notifications.requestPermissionsAsync();
    return req.status === 'granted';
  } catch {
    return false;
  }
}

export async function sendMotionAlarmNotification(detail: string): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: '⚠️ Bosch XDK bewegt!',
        body: detail || 'Bewegung am XDK 110 erkannt.',
        sound: true,
      },
      trigger: null,
    });
  } catch {
    // ignore notification errors gracefully
  }
}

export async function sendNoiseAlarmNotification(detail: string): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: '🔊 Lautes Geräusch am XDK!',
        body: detail || 'Geräusch-Schwelle am Bosch XDK 110 überschritten.',
        sound: true,
      },
      trigger: null,
    });
  } catch {
    // ignore
  }
}

export async function sendLightAlarmNotification(
  turnedOn: boolean,
  detail: string
): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: turnedOn ? '💡 Licht wurde eingeschaltet!' : '🌙 Licht wurde ausgeschaltet!',
        body: detail || (turnedOn ? 'Helligkeit am XDK gestiegen.' : 'Es ist dunkel am XDK.'),
        sound: true,
      },
      trigger: null,
    });
  } catch {
    // ignore
  }
}

export async function sendLockscreenShortcutNotification(
  ruleLabel: string,
  shortcutName: string,
  inputText: string
): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `XDK: ${ruleLabel}`,
        body: `Tippen zum Ausführen von „${shortcutName}“`,
        sound: true,
        data: {
          shortcutName,
          inputText,
        },
      },
      trigger: null,
    });
  } catch {
    // ignore notification errors gracefully
  }
}
