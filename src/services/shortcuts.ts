import { Linking } from 'react-native';
import { SensorTelemetry, WebhookMethod, XdkEventCode } from '../types';

export function formatTemplate(
  template: string,
  eventCode: XdkEventCode,
  telemetry: SensorTelemetry
): string {
  if (!template.trim()) return '';
  return template
    .replace(/\{\{event\}\}/gi, eventCode)
    .replace(
      /\{\{temp\}\}/gi,
      telemetry.temperatureC != null ? telemetry.temperatureC.toFixed(1) : '0'
    )
    .replace(
      /\{\{hum\}\}/gi,
      telemetry.humidityPct != null ? String(Math.round(telemetry.humidityPct)) : '0'
    )
    .replace(
      /\{\{lux\}\}/gi,
      telemetry.lightLux != null ? String(Math.round(telemetry.lightLux)) : '0'
    );
}

export const formatShortcutInput = formatTemplate;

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

/**
 * Executes an HTTP webhook (GET or POST).
 * Works 100% in the background on iOS even when the screen is locked!
 */
export async function triggerWebhook(
  urlTemplate: string,
  method: WebhookMethod,
  bodyTemplate: string | undefined,
  eventCode: XdkEventCode,
  telemetry: SensorTelemetry
): Promise<{ ok: boolean; status?: number; error?: string }> {
  const url = formatTemplate(urlTemplate, eventCode, telemetry).trim();
  if (!url || !/^https?:\/\//i.test(url)) {
    return { ok: false, error: 'Ungültige Webhook-URL (muss mit http:// oder https:// beginnen).' };
  }

  try {
    const init: RequestInit = { method };
    if (method === 'POST') {
      const formattedBody = bodyTemplate
        ? formatTemplate(bodyTemplate, eventCode, telemetry)
        : JSON.stringify({
            event: eventCode,
            temp: telemetry.temperatureC,
            hum: telemetry.humidityPct,
            lux: telemetry.lightLux,
          });
      const isJson = formattedBody.trim().startsWith('{') || formattedBody.trim().startsWith('[');
      init.headers = {
        'Content-Type': isJson ? 'application/json' : 'text/plain; charset=utf-8',
      };
      init.body = formattedBody;
    }

    const response = await fetch(url, init);
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        error: `HTTP ${response.status} ${response.statusText || ''}`.trim(),
      };
    }
    return { ok: true, status: response.status };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Webhook-Anfrage fehlgeschlagen',
    };
  }
}
