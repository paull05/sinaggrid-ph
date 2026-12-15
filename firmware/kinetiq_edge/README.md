# Kinetiq Edge

ESP32 smart training station for Kinetiq.

## Hardware

- ESP32 DevKit V1
- MPU6050 accelerometer/gyroscope
- DHT22 temperature and humidity sensor
- 128x64 I2C OLED
- Optional 3.7V battery with voltage divider
- Built-in BOOT button

## Wiring

| Component | ESP32 pin |
|---|---|
| MPU6050 SDA / SCL | GPIO 21 / GPIO 22 |
| DHT22 data | GPIO 33 |
| OLED SDA / SCL | GPIO 21 / GPIO 22 |
| Status LED | GPIO 2 |
| Battery divider | GPIO 34 |
| Manual rep / pause button | BOOT / GPIO 0 |

## Behavior

- Motion above the configured acceleration threshold is counted as a rep.
- Short BOOT press adds a manual rep.
- Hold BOOT for 1.2 seconds to pause/resume the session.
- Readings are sent to `/api/v1/kinetiq/telemetry`.
- If Wi-Fi is unavailable, readings are saved to ESP32 LittleFS and retried later.

Update Wi-Fi, API URL, device credentials, session ID, and athlete ID in `kinetiq_edge.ino` before flashing.
