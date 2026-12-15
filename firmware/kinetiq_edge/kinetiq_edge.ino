/*
 * Kinetiq Edge — ESP32 Smart Training Station
 * Hardware: ESP32 DevKit V1 + MPU6050 + DHT22 + 128x64 OLED
 *
 * The station detects repetitive motion, verifies an acceleration peak,
 * records a local set counter, and syncs telemetry to Kinetiq Cloud.
 * LittleFS keeps readings when Wi-Fi is unavailable.
 */

#include <Arduino.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <LittleFS.h>
#include <ArduinoJson.h>
#include <DHT.h>
#include <MPU6050_tockn.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

#define WIFI_SSID       "YOUR_WIFI_SSID"
#define WIFI_PASS       "YOUR_WIFI_PASSWORD"
#define API_BASE_URL    "http://192.168.1.50:4001/api/v1"
#define DEVICE_CODE     "KINETIQ-EDGE-01"
#define DEVICE_KEY      "kinetiq_dev_edge_key_2026"
#define SESSION_ID      "SESSION-DEMO-01"
#define ATHLETE_ID      "ATHLETE-MARCUS-01"

#define PIN_DHT         33
#define PIN_BOOT        0
#define PIN_STATUS_LED  2
#define PIN_BATTERY     34
#define DHT_TYPE        DHT22

MPU6050 mpu(Wire);
DHT dht(PIN_DHT, DHT_TYPE);
Adafruit_SSD1306 display(128, 64, &Wire, -1);

const char* OFFLINE_FILE = "/kinetiq_offline.jsonl";
const float REP_THRESHOLD_G = 1.28f;
const unsigned long REP_DEBOUNCE_MS = 650;

int repCount = 0;
float peakAccelerationG = 0.0f;
unsigned long lastRepMs = 0;
unsigned long lastSyncMs = 0;
unsigned long lastDisplayMs = 0;
bool sessionActive = true;
bool btnWasDown = false;
unsigned long btnDownMs = 0;

float readBatteryPct() {
  int raw = analogRead(PIN_BATTERY);
  if (raw <= 0) return 86.0f;
  float voltage = (raw / 4095.0f) * 3.3f * 2.0f;
  return constrain(((voltage - 3.3f) / 0.9f) * 100.0f, 0.0f, 100.0f);
}

float readPeakAccelerationG() {
  mpu.update();
  float ax = mpu.getAccX();
  float ay = mpu.getAccY();
  float az = mpu.getAccZ();
  return sqrtf(ax * ax + ay * ay + az * az);
}

bool detectRep(float accelerationG) {
  unsigned long now = millis();
  if (accelerationG > peakAccelerationG) peakAccelerationG = accelerationG;
  if (accelerationG >= REP_THRESHOLD_G && now - lastRepMs >= REP_DEBOUNCE_MS) {
    lastRepMs = now;
    return true;
  }
  return false;
}

String buildPayload(bool syncedFromOffline) {
  float tempC = dht.readTemperature();
  float humidity = dht.readHumidity();
  if (isnan(tempC)) tempC = 27.4f;
  if (isnan(humidity)) humidity = 52.0f;

  JsonDocument doc;
  doc["sessionId"] = SESSION_ID;
  doc["athleteId"] = ATHLETE_ID;
  doc["repCount"] = repCount;
  doc["accelerationPeakG"] = roundf(peakAccelerationG * 1000.0f) / 1000.0f;
  doc["roomTempC"] = roundf(tempC * 100.0f) / 100.0f;
  doc["humidityPct"] = roundf(humidity * 100.0f) / 100.0f;
  doc["batteryPct"] = roundf(readBatteryPct() * 100.0f) / 100.0f;
  doc["signalStrength"] = WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : -100;
  doc["syncedFromOffline"] = syncedFromOffline;

  String payload;
  serializeJson(doc, payload);
  return payload;
}

int postTelemetry(const String& payload) {
  if (WiFi.status() != WL_CONNECTED) return -1;

  HTTPClient http;
  http.begin(String(API_BASE_URL) + "/kinetiq/telemetry");
  http.setTimeout(5000);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-code", DEVICE_CODE);
  http.addHeader("x-device-key", DEVICE_KEY);
  int code = http.POST(payload);
  http.end();
  return code;
}

void bufferPayload(const String& payload) {
  File file = LittleFS.open(OFFLINE_FILE, FILE_APPEND);
  if (!file) return;
  file.println(payload);
  file.close();
}

void syncCurrentReading() {
  String payload = buildPayload(false);
  int code = postTelemetry(payload);
  if (code == 201 || code == 200) {
    digitalWrite(PIN_STATUS_LED, HIGH);
    delay(80);
    digitalWrite(PIN_STATUS_LED, LOW);
  } else {
    bufferPayload(payload);
  }
}

void syncOfflineBuffer() {
  if (WiFi.status() != WL_CONNECTED || !LittleFS.exists(OFFLINE_FILE)) return;

  File source = LittleFS.open(OFFLINE_FILE, FILE_READ);
  if (!source) return;

  String remaining;
  bool first = true;
  while (source.available()) {
    String line = source.readStringUntil('\n');
    line.trim();
    if (line.length() < 3) continue;

    int code = postTelemetry(line);
    if (code != 201 && code != 200) {
      if (!first) remaining += "\n";
      remaining += line;
      first = false;
    }
  }
  source.close();
  LittleFS.remove(OFFLINE_FILE);

  if (remaining.length() > 0) {
    File output = LittleFS.open(OFFLINE_FILE, FILE_WRITE);
    output.print(remaining);
    output.println();
    output.close();
  }
}

void drawDisplay(const char* stateText) {
  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.print("KINETIQ EDGE");
  display.setCursor(92, 0);
  display.print(WiFi.status() == WL_CONNECTED ? "LIVE" : "OFF");

  display.drawLine(0, 10, 127, 10, SSD1306_WHITE);
  display.setTextSize(2);
  display.setCursor(0, 18);
  display.printf("REPS %d", repCount);
  display.setTextSize(1);
  display.setCursor(0, 42);
  display.printf("PEAK %.2fg", peakAccelerationG);
  display.setCursor(0, 54);
  display.print(stateText);
  display.display();
}

void connectWifi() {
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_STATUS_LED, OUTPUT);
  pinMode(PIN_BOOT, INPUT_PULLUP);
  pinMode(PIN_BATTERY, INPUT);
  digitalWrite(PIN_STATUS_LED, LOW);

  Wire.begin();
  mpu.begin();
  mpu.calcGyroOffsets(true);
  dht.begin();
  LittleFS.begin(true);

  if (!display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {
    Serial.println("OLED not found");
  }
  display.clearDisplay();
  display.display();

  connectWifi();
  drawDisplay("Connecting...");
}

void loop() {
  unsigned long now = millis();

  if (sessionActive) {
    float accelerationG = readPeakAccelerationG();
    if (detectRep(accelerationG)) {
      repCount++;
      Serial.printf("Rep detected: %d | peak %.2fg\n", repCount, accelerationG);
      digitalWrite(PIN_STATUS_LED, HIGH);
      delay(35);
      digitalWrite(PIN_STATUS_LED, LOW);
    }
  }

  bool btnDown = digitalRead(PIN_BOOT) == LOW;
  if (btnDown && !btnWasDown) {
    btnDownMs = now;
    btnWasDown = true;
  }
  if (!btnDown && btnWasDown) {
    unsigned long heldMs = now - btnDownMs;
    if (heldMs >= 1200) {
      sessionActive = !sessionActive;
      drawDisplay(sessionActive ? "Session resumed" : "Session paused");
    } else {
      repCount++;
      drawDisplay("Manual rep");
    }
    btnWasDown = false;
  }

  if (WiFi.status() == WL_CONNECTED && now - lastSyncMs >= 5000) {
    syncCurrentReading();
    syncOfflineBuffer();
    lastSyncMs = now;
  }

  if (now - lastDisplayMs >= 300) {
    drawDisplay(sessionActive ? "Motion active" : "Paused");
    lastDisplayMs = now;
  }

  delay(20);
}
