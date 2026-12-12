import { Linking } from 'react-native';
import { SensorTelemetry, XdkEventCode } from '../types';

export function formatShortcutInput(
  template: string,
  eventCode: XdkEventCode,
  telemetry: SensorTelemetry
): string {
  if (!template.trim()) return '';
  return template
    .replace(/\{\{event\}\}/gi, eventCode)
    .replace(
      /\{\{temp\}\}/gi,
      telemetry.temperatureC != null ? telemetry.temperatureC.toFixed(1) : '—'
    )
    .replace(
      /\{\{hum\}\}/gi,
      telemetry.humidityPct != null ? String(Math.round(telemetry.humidityPct)) : '—'
    )
    .replace(
      /\{\{lux\}\}/gi,
      telemetry.lightLux != null ? String(Math.round(telemetry.lightLux)) : '—'
    );
}

export function buildShortcutUrl(shortcutName: string, inputText?: string): string {
  const cleanName = shortcutName.trim();
  const base = `shortcuts://run-shortcut?name=${encodeURIComponent(cleanName)}`;
  if (inputText && inputText.trim().length > 0) {
    return `${base}&input=text&text=${encodeURIComponent(inputText.trim())}`;
  }
  return base;
}

export async function runAppleShortcut(
  shortcutName: string,
  inputText?: string
): Promise<{ ok: boolean; url: string; error?: string }> {
  const cleanName = shortcutName.trim();
  if (!cleanName) {
    return {
      ok: false,
      url: '',
      error: 'Kein Kurzbefehl-Name hinterlegt.',
    };
  }

  const url = buildShortcutUrl(cleanName, inputText);
  try {
    const supported = await Linking.canOpenURL(url);
    if (!supported) {
      return {
        ok: false,
        url,
        error: 'Apple Kurzbefehle-App konnte nicht geöffnet werden (nur auf iOS verfügbar).',
      };
    }
    await Linking.openURL(url);
    return { ok: true, url };
  } catch (err) {
    return {
      ok: false,
      url,
      error: err instanceof Error ? err.message : 'Fehler beim Öffnen von Kurzbefehle',
    };
  }
}
