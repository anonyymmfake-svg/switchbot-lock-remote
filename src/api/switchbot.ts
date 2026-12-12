import CryptoJS from 'crypto-js';
import { AppSettings, LockCommand, LockStatus, SwitchBotDevice } from '../types';

const API_BASE = 'https://api.switch-bot.com/v1.1';

/**
 * Pure JavaScript UUIDv4 generator (no native crypto dependency needed).
 */
export function generateUuidV4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Builds SwitchBot Cloud API v1.1 authentication headers:
 * Authorization: token
 * t: timestamp in ms
 * nonce: UUIDv4
 * sign: Base64(HMAC-SHA256(secret, token + t + nonce))
 */
export function buildAuthHeaders(token: string, secret: string): Record<string, string> {
  const cleanToken = token.trim();
  const cleanSecret = secret.trim();
  if (!cleanToken || !cleanSecret) {
    throw new Error('Token und Secret fehlen. Bitte im Setup-Tab eintragen oder Demo-Modus nutzen.');
  }
  const t = Date.now().toString();
  const nonce = generateUuidV4();
  const payload = cleanToken + t + nonce;
  const hmac = CryptoJS.HmacSHA256(payload, cleanSecret);
  const sign = CryptoJS.enc.Base64.stringify(hmac);

  return {
    Authorization: cleanToken,
    t,
    nonce,
    sign,
    'Content-Type': 'application/json; charset=utf8',
  };
}

// Simulated state for Demo Mode
let demoBattery = 84;
let demoLockState = 'jammed';
let demoDoorState = 'closed';

const DEMO_DEVICES: SwitchBotDevice[] = [
  {
    deviceId: 'DEMO-LOCK-GEN1-001',
    deviceName: 'Smart Lock Gen 1 (LED-Mod)',
    deviceType: 'Smart Lock',
    enableCloudService: true,
    hubDeviceId: 'DEMO-HUB-MINI-01',
    group: false,
    master: true,
  },
  {
    deviceId: 'DEMO-HUB-MINI-01',
    deviceName: 'SwitchBot Hub Mini',
    deviceType: 'Hub Mini',
    enableCloudService: true,
  },
  {
    deviceId: 'DEMO-METER-01',
    deviceName: 'Wohnzimmer Sensor',
    deviceType: 'MeterPlus',
    enableCloudService: true,
    hubDeviceId: 'DEMO-HUB-MINI-01',
  },
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isLockDevice(device: SwitchBotDevice): boolean {
  const type = (device.deviceType || '').toLowerCase();
  return type.includes('lock');
}

interface SwitchBotApiResponse<T> {
  statusCode: number;
  message: string;
  body: T;
}

export async function fetchDevices(settings: AppSettings): Promise<SwitchBotDevice[]> {
  if (settings.demoMode) {
    await sleep(350);
    return DEMO_DEVICES;
  }

  const headers = buildAuthHeaders(settings.token, settings.secret);
  const response = await fetch(`${API_BASE}/devices`, {
    method: 'GET',
    headers,
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: Geräteliste konnte nicht geladen werden.`);
  }

  const json = (await response.json()) as SwitchBotApiResponse<{
    deviceList?: SwitchBotDevice[];
  }>;

  if (json.statusCode !== 100) {
    throw new Error(`SwitchBot API Fehler (${json.statusCode}): ${json.message || 'Unbekannt'}`);
  }

  const list = json.body?.deviceList ?? [];
  // Sort Locks to the top
  return [...list].sort((a, b) => {
    const aLock = isLockDevice(a) ? 0 : 1;
    const bLock = isLockDevice(b) ? 0 : 1;
    return aLock - bLock;
  });
}

export async function fetchLockStatus(settings: AppSettings): Promise<LockStatus> {
  if (settings.demoMode) {
    await sleep(280);
    return {
      deviceId: settings.deviceId || 'DEMO-LOCK-GEN1-001',
      deviceType: 'Smart Lock',
      battery: demoBattery,
      lockState: demoLockState,
      doorState: demoDoorState,
      calibrate: false,
      version: 'V6.5 (Demo)',
      fetchedAt: new Date().toISOString(),
    };
  }

  if (!settings.deviceId.trim()) {
    throw new Error('Keine Device ID ausgewählt. Bitte im Setup-Tab ein Gerät wählen.');
  }

  const headers = buildAuthHeaders(settings.token, settings.secret);
  const response = await fetch(
    `${API_BASE}/devices/${encodeURIComponent(settings.deviceId.trim())}/status`,
    {
      method: 'GET',
      headers,
    }
  );

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: Status konnte nicht abgerufen werden.`);
  }

  const json = (await response.json()) as SwitchBotApiResponse<{
    deviceId?: string;
    deviceType?: string;
    battery?: number;
    lockState?: string;
    doorState?: string;
    calibrate?: boolean;
    version?: string;
  }>;

  if (json.statusCode !== 100) {
    throw new Error(`SwitchBot API Fehler (${json.statusCode}): ${json.message || 'Unbekannt'}`);
  }

  const b = json.body || {};
  return {
    deviceId: b.deviceId || settings.deviceId,
    deviceType: b.deviceType || 'Smart Lock',
    battery: typeof b.battery === 'number' ? b.battery : null,
    lockState: b.lockState || 'unknown',
    doorState: b.doorState || 'unknown',
    calibrate: typeof b.calibrate === 'boolean' ? b.calibrate : null,
    version: b.version || '—',
    fetchedAt: new Date().toISOString(),
  };
}

export async function sendLockCommand(
  settings: AppSettings,
  command: LockCommand
): Promise<{ message: string }> {
  if (settings.demoMode) {
    await sleep(320);
    // Simulate typical LED-mod behavior: after pulse without motor encoder, lock often reports jammed
    demoLockState = command === 'unlock' ? 'jammed' : command === 'lock' ? 'jammed' : 'jammed';
    return { message: `Demo: "${command}" erfolgreich simuliert` };
  }

  if (!settings.deviceId.trim()) {
    throw new Error('Keine Device ID ausgewählt. Bitte im Setup-Tab ein Gerät wählen.');
  }

  const headers = buildAuthHeaders(settings.token, settings.secret);
  const response = await fetch(
    `${API_BASE}/devices/${encodeURIComponent(settings.deviceId.trim())}/commands`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        command,
        parameter: 'default',
        commandType: 'command',
      }),
    }
  );

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: Befehl "${command}" fehlgeschlagen.`);
  }

  const json = (await response.json()) as SwitchBotApiResponse<unknown>;
  if (json.statusCode !== 100) {
    throw new Error(`SwitchBot API Fehler (${json.statusCode}): ${json.message || 'Unbekannt'}`);
  }

  return { message: json.message || 'success' };
}
