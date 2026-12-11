# SinagGrid PH — Hardware Wiring & Pinout Guide (ESP32 + 2.4" TFT SPI 240×320 + 2 Relays)

> **SAFETY WARNING:** Build and demonstrate this prototype using your **mini 5V–6V DC solar panel(s)** and a **1S 3.7V 18650 battery + TP4056 charger / 5V buck-boost** ONLY. **NEVER** wire an ESP32 prototype directly to your roof high-voltage solar array or 220V AC household lines.

## 1. Exact ESP32 GPIO Pinout (Zero Wi-Fi / Boot Conflicts)

| Hardware Module | Module Pin | ESP32 Pin | Purpose |
|---|---|---|---|
| **2.4" TFT SPI 240×320 (`ILI9341`)** | `VCC` | `3.3V` | Display logic power |
| **2.4" TFT SPI 240×320 (`ILI9341`)** | `GND` | `GND` | Common ground |
| **2.4" TFT SPI 240×320 (`ILI9341`)** | `LED` | `3.3V` | Backlight |
| **2.4" TFT SPI 240×320 (`ILI9341`)** | `SCK` | `GPIO 18` | Hardware VSPI Clock |
| **2.4" TFT SPI 240×320 (`ILI9341`)** | `SDI (MOSI)` | `GPIO 23` | Hardware VSPI Data |
| **2.4" TFT SPI 240×320 (`ILI9341`)** | `SDO (MISO)` | `GPIO 19` | Hardware VSPI MISO |
| **2.4" TFT SPI 240×320 (`ILI9341`)** | `CS` | `GPIO 5` | Chip Select |
| **2.4" TFT SPI 240×320 (`ILI9341`)** | `DC / RS` | `GPIO 16` | Data/Command (safe non-boot pin) |
| **2.4" TFT SPI 240×320 (`ILI9341`)** | `RESET` | `GPIO 17` | Hardware Reset |
| **2-Channel Relay Module** | `IN1` | `GPIO 26` | **Tier 2 Essential** (Living Room Light / Fan) |
| **2-Channel Relay Module** | `IN2` | `GPIO 27` | **Tier 3 Comfort** (Porch / Outdoor Light) |
| **2-Channel Relay Module** | `VCC` / `GND` | `5V (VIN)` / `GND` | Relay coil power |
| **Solar Voltage Divider** (`2× 10kΩ`) | Midpoint | `GPIO 34` | **ADC1** Solar Voltage (Wi-Fi Safe!) |
| **Battery Voltage Divider** (`2× 10kΩ`) | Midpoint | `GPIO 35` | **ADC1** Battery Voltage (Wi-Fi Safe!) |
| **LDR Light Sensor Module** | `AO` | `GPIO 32` | **ADC1** Sunlight / Shading Detection |
| **DHT11 / DHT22 Temp Sensor** | `DATA` | `GPIO 33` | Battery Thermal Warning (`>= 46°C`) |
| **Active Buzzer** | `+` / `-` | `GPIO 25` / `GND` | Low-Battery & Thermal Alarm |
| **Push Button (Screen Switch)** | Leg 1 / Leg 2 | `GPIO 14` / `GND` | Cycles TFT HUD Screens `1 → 2 → 3` |
| *(Future Optional `INA219` I2C)* | `SDA` / `SCL` | `GPIO 21` / `GPIO 22` | Reserved for precision Watt metering |

## 2. Flashing Options
- **Arduino IDE 2.x:** Open `firmware/sinaggrid_esp32/sinaggrid_esp32.ino`, install `Adafruit GFX`, `Adafruit ILI9341`, `ArduinoJson`, and `DHT sensor library`, select `ESP32 Dev Module`, and click **Upload**.
- **VS Code + PlatformIO:** Open `firmware/sinaggrid_esp32/` in VS Code — `platformio.ini` installs every library automatically!
- Keep `#define SIMULATION_MODE true` to test the full 3-screen color HUD before wiring sensors; flip to `false` once wired.
