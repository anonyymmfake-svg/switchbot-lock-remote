# Bosch XDK 110 Firmware – XDK Shortcut Remote

Diese C-Firmware verwandelt deinen **Bosch XDK 110** in eine direkte **Bluetooth-LE-Fernbedienung** für die iPhone-App **XDK Shortcut Remote** (Apple Kurzbefehle).

## Unterstützte Auslöser
| Event-Code | Auslöser am XDK 110 | Sensor / Hardware |
|---|---|---|
| `E:B1S` | Button 1 kurz drücken (< 0,8 s) | Taster 1 |
| `E:B1L` | Button 1 lang drücken (≥ 0,8 s) | Taster 1 |
| `E:B2S` | Button 2 kurz drücken (< 0,8 s) | Taster 2 |
| `E:B2L` | Button 2 lang drücken (≥ 0,8 s) | Taster 2 |
| `E:SHK` | Kräftig schütteln | Beschleunigungssensor (BMA280) |
| `E:TAP` | Klopfen / Antippen | Beschleunigungssensor (BMA280) |
| `E:CLP` | Klatschen / lautes Geräusch | Mikrofon (AKU340) |
| `T:<t>,<h>,<l>` | Temperatur (°C), Luftfeuchte (%), Licht (Lux) alle 3 s | BME280 + MAX44009 |

*(Dunkelheit `DRK`, Hell `BRT`, Temperatur `TMP` und Luftfeuchte `HUM` werden automatisch anhand deiner in der iPhone-App eingestellten Schwellwerte ausgelöst!)*

## Flashen mit der Bosch XDK-Workbench (Schritt für Schritt)
1. Öffne die **Bosch XDK-Workbench** auf deinem PC und schließe den XDK 110 per Micro-USB-Kabel an (Einschalter am XDK auf `ON`).
2. Erstelle in der Workbench ein neues Projekt aus dem Template **`XdkApplicationTemplate`** (oder **`SendDataOverBLE`**).
3. Ersetze im Projektordner unter `source/` die Dateien **`AppController.c`**, **`AppController.h`** und **`Main.c`** durch die Dateien aus diesem Ordner `xdk-firmware/source/`.
4. Klicke in der Workbench auf **Build** (Hammer-Symbol) und anschließend auf **Flash** (Blitz-Symbol).
5. Nach dem Neustart blinkt der XDK kurz **Orange → Gelb** und meldet sich per Bluetooth LE als **`XDK_REMOTE`**.
6. Öffne auf deinem iPhone **XDK Shortcut Remote** → **Setup** → Demo-Modus aus → **Verbinden** → **Nach Bosch XDK scannen** → **`XDK_REMOTE`** auswählen!
