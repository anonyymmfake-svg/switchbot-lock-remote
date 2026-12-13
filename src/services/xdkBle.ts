import { BleManager, Characteristic, Device, Subscription } from 'react-native-ble-plx';
import { Platform } from 'react-native';
import {
  AppSettings,
  BleDiscoveredDevice,
  HardwareButtonAlarmAction,
  LightAlarmMode,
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
  'MOV',
  'B1S',
  'B1D',
  'B1L',
  'B2S',
  'B2D',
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
  | {
      kind: 'alarmState';
      motionArmed: boolean;
      noiseArmed?: boolean;
      lightArmed?: boolean;
      raw: string;
    }
  | { kind: 'unknown'; raw: string };

const BUTTON_ACTION_TO_CODE: Record<HardwareButtonAlarmAction, number> = {
  none: 0,
  arm: 1,
  disarm: 2,
  toggle: 3,
  toggle_noise: 4,
  toggle_light: 5,
  arm_all: 6,
  disarm_all: 7,
};

export function encodeButtonAlarmCommand(s: AppSettings): string {
  const c = (a: HardwareButtonAlarmAction | undefined, fallback: HardwareButtonAlarmAction) =>
    BUTTON_ACTION_TO_CODE[a ?? fallback] ?? 0;
  return `K:${c(s.button1ShortAction, 'arm')},${c(s.button1DoubleAction, 'toggle_noise')},${c(
    s.button1LongAction,
    'arm_all'
  )},${c(s.button2ShortAction, 'disarm')},${c(s.button2DoubleAction, 'toggle_light')},${c(
    s.button2LongAction,
    'disarm_all'
  )}`;
}

export function encodeNoiseAlarmCommand(enabled: boolean, thresholdMv: number): string {
  return `N:${enabled ? 1 : 0},${Math.round(thresholdMv)}`;
}

export function encodeLightAlarmCommand(
  enabled: boolean,
  mode: LightAlarmMode,
  thresholdLux: number
): string {
  const modeCode = !enabled ? 0 : mode === 'on' ? 1 : mode === 'off' ? 2 : 3;
  return `C:${modeCode},${Math.round(thresholdLux)}`;
}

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

  if (raw.startsWith('P:')) {
    const parts = raw.slice(2).split(',');
    const p = parts[0] !== undefined ? parseFloat(parts[0]) : NaN;
    const m = parts[1] !== undefined ? parseFloat(parts[1]) : NaN;
    const n = parts[2] !== undefined ? parseFloat(parts[2]) : NaN;
    return {
      kind: 'telemetry',
      patch: {
        pressureHpa: Number.isFinite(p) ? p : null,
        accelDeltaMg: Number.isFinite(m) ? m : null,
        noiseMv: Number.isFinite(n) ? n : null,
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

  if (raw.startsWith('A:')) {
    const parts = raw.slice(2).trim().split(',');
    const m = parts[0]?.trim();
    if (m === '1' || m === '0') {
      const n = parts[1]?.trim();
      const l = parts[2]?.trim();
      return {
        kind: 'alarmState',
        motionArmed: m === '1',
        noiseArmed: n === '1' ? true : n === '0' ? false : undefined,
        lightArmed: l === '1' ? true : l === '0' ? false : undefined,
        raw,
      };
    }
  }

  return { kind: 'unknown', raw };
}

class XdkBleClient {
  private manager: BleManager | null = null;
  private device: Device | null = null;
  private monitorSubs: Subscription[] = [];
  private disconnectSub: Subscription | null = null;
  private activeServiceUuid: string = XDK_BLE_SERVICE_UUID;
  private activeRxCharUuid: string = XDK_BLE_RX_CHAR_UUID;
  private activeRxSupportsNoResp: boolean = false;
  private writeChain: Promise<void> = Promise.resolve();

  private ensureManager(): BleManager {
    if (Platform.OS === 'web') {
      throw new Error('Bluetooth LE ist nur auf iOS/Android verfügbar (nutze den Demo-Modus).');
    }
    if (!this.manager) {
      this.manager = new BleManager({
        restoreStateIdentifier: 'com.pottsau.xdkshortcutremote.ble',
        restoreStateFunction: () => {
          // Allows iOS CoreBluetooth to keep & wake BLE peripheral sessions in the background
        },
      });
    }
    return this.manager;
  }

  public async waitForPoweredOn(timeoutMs = 6000): Promise<void> {
    const mgr = this.ensureManager();
    const current = await mgr.state();
    if (current === 'PoweredOn') return;

    await new Promise<void>((resolve, reject) => {
      let done = false;
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        sub.remove();
        reject(new Error('Bluetooth ist nicht bereit (PoweredOn Timeout).'));
      }, timeoutMs);

      const sub = mgr.onStateChange((state) => {
        if (state === 'PoweredOn' && !done) {
          done = true;
          clearTimeout(timer);
          sub.remove();
          resolve();
        } else if (state === 'PoweredOff' && !done) {
          done = true;
          clearTimeout(timer);
          sub.remove();
          reject(new Error('Bluetooth ist am iPhone ausgeschaltet.'));
        }
      }, true);
    });
  }

  public async findXdkDevice(
    preferredId?: string,
    preferredName?: string,
    timeoutMs = 8000
  ): Promise<{ id: string; name: string } | null> {
    await this.waitForPoweredOn(5000);
    const mgr = this.ensureManager();
    mgr.stopDeviceScan();

    return new Promise((resolve) => {
      let settled = false;
      const finish = (found: { id: string; name: string } | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try {
          mgr.stopDeviceScan();
        } catch {
          // ignore
        }
        resolve(found);
      };

      const timer = setTimeout(() => finish(null), timeoutMs);

      mgr.startDeviceScan(null, { allowDuplicates: false }, (error, device) => {
        if (error) {
          finish(null);
          return;
        }
        if (!device) return;
        const name = device.name || device.localName || '';
        const uuids = (device.serviceUUIDs || []).map((u) => u.toLowerCase());
        const isPreferredId = Boolean(preferredId && device.id === preferredId);
        const isPreferredName = Boolean(
          preferredName && name.toUpperCase() === preferredName.toUpperCase()
        );
        const isXdk =
          name.toUpperCase().includes('XDK') ||
          uuids.includes(XDK_BLE_SERVICE_UUID.toLowerCase());

        if (isPreferredId || isPreferredName || isXdk) {
          finish({ id: device.id, name: name || preferredName || 'XDK_REMOTE' });
        }
      });
    });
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
    onDisconnect: () => void,
    onDebug?: (msg: string, isError?: boolean) => void
  ): Promise<{ id: string; name: string }> {
    const mgr = this.ensureManager();
    await this.waitForPoweredOn(5000);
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

    // Discover the Bidirectional Service and its characteristics dynamically
    const services = await connected.services();
    const matchedService =
      services.find((s) => s.uuid.toLowerCase() === XDK_BLE_SERVICE_UUID.toLowerCase()) ||
      services.find((s) => s.uuid.toLowerCase().includes('b9e875c0'));

    const serviceUuid = matchedService ? matchedService.uuid : XDK_BLE_SERVICE_UUID;
    this.activeServiceUuid = serviceUuid;

    let chars: Characteristic[] = [];
    try {
      chars = await connected.characteristicsForService(serviceUuid);
    } catch (err) {
      onDebug?.(
        `Characteristics-Abruf fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`,
        true
      );
    }

    const rxChar =
      chars.find((c) => c.uuid.toLowerCase() === XDK_BLE_RX_CHAR_UUID.toLowerCase()) ||
      chars.find((c) => c.isWritableWithResponse || c.isWritableWithoutResponse);
    if (rxChar) {
      this.activeRxCharUuid = rxChar.uuid;
      this.activeRxSupportsNoResp = Boolean(rxChar.isWritableWithoutResponse);
    }

    // Monitor all notifiable/indicatable characteristics (including TX 1ed9e2c0)
    const notifyChars = chars.filter((c) => c.isNotifiable || c.isIndicatable);
    const txUuids =
      notifyChars.length > 0
        ? notifyChars.map((c) => c.uuid)
        : [XDK_BLE_TX_CHAR_UUID];

    onDebug?.(
      `BLE Service aktiv (${txUuids.length} Notify-Kanal${txUuids.length === 1 ? '' : 'e'})`,
      false
    );

    for (const txUuid of txUuids) {
      const sub = connected.monitorCharacteristicForService(
        serviceUuid,
        txUuid,
        (error, characteristic) => {
          if (error) {
            onDebug?.(`BLE Notify Fehler (${txUuid.slice(0, 8)}): ${error.message}`, true);
            return;
          }
          if (!characteristic?.value) return;
          const text = decodeBase64(characteristic.value);
          if (!text) return;
          const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
          for (const line of lines) {
            onPacket(parseXdkPacket(line));
          }
        }
      );
      this.monitorSubs.push(sub);
    }

    // Give iOS CoreBluetooth & XDK EM9301 time to finish CCCD Notify enable before any GATT write
    await new Promise((resolve) => setTimeout(resolve, 600));

    return {
      id: connected.id,
      name: connected.name || connected.localName || 'Bosch XDK 110',
    };
  }

  public async sendCommand(command: string): Promise<void> {
    if (!this.device) {
      throw new Error('Kein Bosch XDK per Bluetooth verbunden.');
    }
    const task = this.writeChain.then(async () => {
      if (!this.device) {
        throw new Error('Kein Bosch XDK per Bluetooth verbunden.');
      }
      const b64 = encodeBase64(command);
      if (this.activeRxSupportsNoResp) {
        try {
          await this.device.writeCharacteristicWithoutResponseForService(
            this.activeServiceUuid,
            this.activeRxCharUuid,
            b64
          );
        } catch {
          await this.device.writeCharacteristicWithResponseForService(
            this.activeServiceUuid,
            this.activeRxCharUuid,
            b64
          );
        }
      } else {
        await this.device.writeCharacteristicWithResponseForService(
          this.activeServiceUuid,
          this.activeRxCharUuid,
          b64
        );
      }
      // Pace writes gently so EM9301 BLE controller on XDK 110 never overflows
      await new Promise((r) => setTimeout(r, 110));
    });
    this.writeChain = task.catch(() => {});
    return task;
  }

  private cleanupSubscriptions(): void {
    for (const sub of this.monitorSubs) {
      try {
        sub.remove();
      } catch {
        // ignore
      }
    }
    this.monitorSubs = [];
    try {
      this.disconnectSub?.remove();
    } catch {
      // ignore
    }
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
