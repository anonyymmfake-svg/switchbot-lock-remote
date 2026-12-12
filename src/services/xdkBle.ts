import { BleManager, Device, Subscription } from 'react-native-ble-plx';
import { Platform } from 'react-native';
import {
  BleDiscoveredDevice,
  SensorTelemetry,
  XdkEventCode,
} from '../types';
import { decodeBase64, encodeBase64 } from '../utils/base64';

/**
 * Official Bosch XDK 110 Bidirectional BLE Service UUIDs.
 * Matches xdk-firmware/source/AppController.c.
 */
export const XDK_BLE_SERVICE_UUID = 'b9e875c0-1cfa-11e6-b797-0002a5d5c51b';
export const XDK_BLE_TX_CHAR_UUID = '1ed9e2c0-266f-11e6-850b-0002a5d5c51b'; // Notify (XDK -> iPhone)
export const XDK_BLE_RX_CHAR_UUID = '0c68d100-266f-11e6-b388-0002a5d5c51b'; // Write  (iPhone -> XDK)

const VALID_EVENTS = new Set<XdkEventCode>([
  'B1S',
  'B1L',
  'B2S',
  'B2L',
  'SHK',
  'TAP',
  'CLP',
  'DRK',
  'BRT',
  'TMP',
  'HUM',
]);

export type ParsedXdkPacket =
  | { kind: 'event'; code: XdkEventCode; raw: string }
  | { kind: 'telemetry'; patch: Partial<SensorTelemetry>; raw: string }
  | { kind: 'battery'; batteryPct: number; raw: string }
  | { kind: 'unknown'; raw: string };

/**
 * Compact <=20 byte ASCII protocol for XDK 110 BLE 4.0:
 * - "E:B1S"          -> Event code
 * - "T:23.4,48,312"  -> Temperature C, Humidity %, Light Lux
 * - "B:85"           -> Battery %
 */
export function parseXdkPacket(rawInput: string): ParsedXdkPacket {
  const raw = rawInput.replace(/\0/g, '').trim();
  if (raw.startsWith('E:')) {
    const code = raw.slice(2).trim().toUpperCase() as XdkEventCode;
    if (VALID_EVENTS.has(code)) {
      return { kind: 'event', code, raw };
    }
  }

  if (raw.startsWith('T:')) {
    const parts = raw.slice(2).split(',');
    const t = parts[0] !== undefined ? parseFloat(parts[0]) : NaN;
    const h = parts[1] !== undefined ? parseFloat(parts[1]) : NaN;
    const l = parts[2] !== undefined ? parseFloat(parts[2]) : NaN;
    return {
      kind: 'telemetry',
      patch: {
        temperatureC: Number.isFinite(t) ? t : null,
        humidityPct: Number.isFinite(h) ? h : null,
        lightLux: Number.isFinite(l) ? l : null,
        updatedAt: new Date().toISOString(),
      },
      raw,
    };
  }

  if (raw.startsWith('B:')) {
    const pct = parseInt(raw.slice(2).trim(), 10);
    if (Number.isFinite(pct)) {
      return {
        kind: 'battery',
        batteryPct: Math.max(0, Math.min(100, pct)),
        raw,
      };
    }
  }

  return { kind: 'unknown', raw };
}

class XdkBleClient {
  private manager: BleManager | null = null;
  private device: Device | null = null;
  private monitorSub: Subscription | null = null;
  private disconnectSub: Subscription | null = null;

  private ensureManager(): BleManager {
    if (Platform.OS === 'web') {
      throw new Error('Bluetooth LE ist nur auf iOS/Android verfügbar (nutze den Demo-Modus).');
    }
    if (!this.manager) {
      this.manager = new BleManager();
    }
    return this.manager;
  }

  public startScan(
    onDevice: (dev: BleDiscoveredDevice) => void,
    onError: (message: string) => void
  ): void {
    try {
      const mgr = this.ensureManager();
      mgr.stopDeviceScan();
      mgr.startDeviceScan(null, { allowDuplicates: false }, (error, device) => {
        if (error) {
          onError(error.message || 'BLE-Scan fehlgeschlagen');
          return;
        }
        if (!device) return;
        const name = device.name || device.localName || '';
        const uuids = (device.serviceUUIDs || []).map((u) => u.toLowerCase());
        const isXdk =
          name.toUpperCase().includes('XDK') ||
          uuids.includes(XDK_BLE_SERVICE_UUID.toLowerCase());

        if (!name && !isXdk) return;

        onDevice({
          id: device.id,
          name: name || 'Unbekanntes BLE-Gerät',
          rssi: device.rssi ?? null,
          isXdk,
        });
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Bluetooth nicht verfügbar');
    }
  }

  public stopScan(): void {
    try {
      this.manager?.stopDeviceScan();
    } catch {
      // ignore
    }
  }

  public async connect(
    deviceId: string,
    onPacket: (packet: ParsedXdkPacket) => void,
    onDisconnect: () => void
  ): Promise<{ id: string; name: string }> {
    const mgr = this.ensureManager();
    this.stopScan();
    await this.disconnect();

    const connected = await mgr.connectToDevice(deviceId, { timeout: 12000 });
    await connected.discoverAllServicesAndCharacteristics();
    this.device = connected;

    this.disconnectSub = connected.onDisconnected(() => {
      this.cleanupSubscriptions();
      this.device = null;
      onDisconnect();
    });

    this.monitorSub = connected.monitorCharacteristicForService(
      XDK_BLE_SERVICE_UUID,
      XDK_BLE_TX_CHAR_UUID,
      (error, characteristic) => {
        if (error || !characteristic?.value) return;
        const text = decodeBase64(characteristic.value);
        if (!text) return;
        // Support multiple newline-separated frames if bundled
        const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
        for (const line of lines) {
          onPacket(parseXdkPacket(line));
        }
      }
    );

    return {
      id: connected.id,
      name: connected.name || connected.localName || 'Bosch XDK 110',
    };
  }

  public async sendCommand(command: string): Promise<void> {
    if (!this.device) {
      throw new Error('Kein Bosch XDK per Bluetooth verbunden.');
    }
    const b64 = encodeBase64(command);
    await this.device.writeCharacteristicWithResponseForService(
      XDK_BLE_SERVICE_UUID,
      XDK_BLE_RX_CHAR_UUID,
      b64
    );
  }

  private cleanupSubscriptions(): void {
    try {
      this.monitorSub?.remove();
    } catch {
      // ignore
    }
    try {
      this.disconnectSub?.remove();
    } catch {
      // ignore
    }
    this.monitorSub = null;
    this.disconnectSub = null;
  }

  public async disconnect(): Promise<void> {
    this.cleanupSubscriptions();
    if (this.device) {
      try {
        await this.device.cancelConnection();
      } catch {
        // ignore
      }
      this.device = null;
    }
  }
}

export const xdkBle = new XdkBleClient();
