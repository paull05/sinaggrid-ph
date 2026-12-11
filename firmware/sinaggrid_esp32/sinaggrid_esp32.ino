/*
 * ============================================================================
 * SinagGrid PH — Autonomous Smart Solar Microgrid Edge Firmware (ESP32)
 * ============================================================================
 * Hardware Target:
 *   - ESP32 DevKit V1
 *   - 2.4" TFT SPI 240x320 (ILI9341) using Adafruit_GFX + Adafruit_ILI9341
 *   - 2-Channel Relay Module (Relay 1 = Tier 2 Essential, Relay 2 = Tier 3 Comfort)
 *   - Arduino Kit Sensors: Voltage Dividers (ADC1), LDR, DHT11/22, Buzzer, Push Button
 *
 * Works in BOTH Arduino IDE 2.x AND VS Code PlatformIO!
 * Required Libraries:
 *   1. Adafruit GFX Library
 *   2. Adafruit ILI9341
 *   3. ArduinoJson (v7)
 *   4. DHT sensor library (Adafruit)
 * ============================================================================
 */

#include <Arduino.h>
#include <SPI.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <LittleFS.h>
#include <ArduinoJson.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ILI9341.h>
#include <DHT.h>

// ===================== USER CONFIGURATION =====================
#define SIMULATION_MODE   true          // Set to false once physical sensors are wired!
#define RELAY_ACTIVE_LOW  true          // Most 2-ch Arduino relay modules trigger on LOW

const char* WIFI_SSID     = "YOUR_WIFI_SSID";
const char* WIFI_PASS     = "YOUR_WIFI_PASSWORD";
const char* API_BASE_URL  = "http://192.168.0.22:4001/api/v1"; // Change to Render HTTPS URL when deployed!
const char* DEVICE_CODE   = "SG-HOUSE-01";
const char* DEVICE_KEY    = "sinaggrid_dev_esp32_key_2026";

// ===================== SAFE ESP32 PINOUT =====================
// 2.4" TFT SPI 240x320 (Hardware VSPI: SCK=18, MOSI=23, MISO=19)
#define TFT_CS    5
#define TFT_DC    16
#define TFT_RST   17

// 2-Channel Relays
#define PIN_RELAY_T2  26   // Tier 2 Essential (Living Room / Fan)
#define PIN_RELAY_T3  27   // Tier 3 Comfort (Porch / Outdoor Lights)

// Sensors (ADC1 pins ONLY — Wi-Fi safe!)
#define PIN_SOLAR_V   34   // Solar voltage divider
#define PIN_BATT_V    35   // Battery voltage divider
#define PIN_LDR       32   // LDR irradiance / shading sensor
#define PIN_DHT       33   // DHT11 or DHT22 temperature sensor
#define DHT_TYPE      DHT11

// Controls & Alerts
#define PIN_BUZZER    25
#define PIN_BTN_SCR   14   // Screen switch push button (INPUT_PULLUP)

// ===================== COLOR PALETTE (RGB565 — Exact 6-Tone Emerald Palette) =====================
#define COL_BG        0x00E4  // #051F20 Abyssal Pine
#define COL_CARD      0x0944  // #0B2B26 Deep Forest Slate
#define COL_BORDER    0x11C6  // #163832 Canopy Pine
#define COL_EMERALD   0x22A8  // #235347 Alpine Emerald
#define COL_GOLD      0xDF9B  // #DAF1DE Mint Dew Highlight
#define COL_RED       0xF208  // #EF4444 Critical Fault Only
#define COL_WHITE     0xDF9B  // #DAF1DE Crisp Mint Text
#define COL_MUTED     0x8DB3  // #8EB69B Mist Sage Labels

Adafruit_ILI9341 tft = Adafruit_ILI9341(TFT_CS, TFT_DC, TFT_RST);
DHT dht(PIN_DHT, DHT_TYPE);

// ===================== STATE VARIABLES =====================
struct TelemetryState {
  float solarV = 5.80f;
  float solarA = 0.95f;
  float solarW = 5.51f;
  float loadV  = 5.00f;
  float loadA  = 0.70f;
  float loadW  = 3.50f;
  float battV  = 4.10f;
  float socPct = 88.0f;
  float tempC  = 33.5f;
  float ldrPct = 90.0f;
  String mode  = "SOLAR_SURPLUS";
};

TelemetryState st;
bool tier2On = true;
bool tier3On = true;
bool tier2Manual = false;
bool tier3Manual = false;
float tier2ShedBelow = 40.0f;
float tier2RestoreAbove = 50.0f;
float tier3ShedBelow = 65.0f;
float tier3RestoreAbove = 75.0f;

uint8_t activeScreen = 0; // 0 = Main HUD, 1 = Zones, 2 = Health/Sync
unsigned long lastSampleMs = 0;
unsigned long lastSyncMs   = 0;
unsigned long lastBtnMs    = 0;
int offlineBufferedCount   = 0;
const char* OFFLINE_LOG    = "/offline_buffer.jsonl";

void writeRelay(int pin, bool on) {
  if (RELAY_ACTIVE_LOW) {
    digitalWrite(pin, on ? LOW : HIGH);
  } else {
    digitalWrite(pin, on ? HIGH : LOW);
  }
}

void applyEdgeLoadShedding() {
  bool thermalFault = st.tempC >= 46.0f;

  // Tier 3 (Comfort — Relay 2)
  if (!tier3Manual) {
    if (thermalFault || st.socPct < tier3ShedBelow) tier3On = false;
    else if (!tier3On && st.socPct >= tier3RestoreAbove) tier3On = true;
  }

  // Tier 2 (Essential — Relay 1)
  if (!tier2Manual) {
    if (thermalFault || st.socPct < tier2ShedBelow) tier2On = false;
    else if (!tier2On && st.socPct >= tier2RestoreAbove) tier2On = true;
  }

  writeRelay(PIN_RELAY_T2, tier2On);
  writeRelay(PIN_RELAY_T3, tier3On);

  // Determine operating mode
  if (thermalFault) st.mode = "THERMAL_PROTECT";
  else if (st.socPct <= 35.0f) st.mode = "BROWNOUT_CRITICAL";
  else if (st.socPct < 65.0f && st.solarW < st.loadW) st.mode = "ECO_SHED";
  else if (st.solarW >= st.loadW + 0.5f) st.mode = "SOLAR_SURPLUS";
  else st.mode = "BALANCED";

  // Short warning beep on critical thermal/brownout state
  if (thermalFault || st.socPct <= 25.0f) {
    digitalWrite(PIN_BUZZER, HIGH);
    delay(60);
    digitalWrite(PIN_BUZZER, LOW);
  }
}

void readSensors() {
#if SIMULATION_MODE
  // Smooth realistic cycling simulation so you can preview the 2.4" TFT HUD before wiring!
  static float phase = 0.0f;
  phase += 0.25f;
  st.socPct = 55.0f + 35.0f * sinf(phase);
  st.battV  = 3.30f + (st.socPct / 100.0f) * 0.90f;
  st.ldrPct = max(8.0f, 50.0f + 45.0f * cosf(phase));
  st.solarV = 1.5f + (st.ldrPct / 100.0f) * 4.5f;
  st.solarA = (st.ldrPct / 100.0f) * 1.0f;
  st.solarW = st.solarV * st.solarA;
  st.tempC  = 31.0f + 4.0f * sinf(phase * 0.5f);
  st.loadV  = 5.00f;
  st.loadA  = 0.24f + (tier2On ? 0.33f : 0.0f) + (tier3On ? 0.27f : 0.0f);
  st.loadW  = st.loadV * st.loadA;
#else
  // Voltage Divider Calibration (assuming 2x 10kOhm divider = factor 2.0)
  const float DIV_FACTOR = 2.0f;
  int rawSolar = analogRead(PIN_SOLAR_V);
  int rawBatt  = analogRead(PIN_BATT_V);
  int rawLdr   = analogRead(PIN_LDR);

  st.solarV = (rawSolar / 4095.0f) * 3.3f * DIV_FACTOR;
  st.battV  = (rawBatt / 4095.0f) * 3.3f * DIV_FACTOR;
  st.ldrPct = constrain((rawLdr / 4095.0f) * 100.0f, 0.0f, 100.0f);

  // Map 1S Li-ion 3.30V (0%) -> 4.20V (100%)
  st.socPct = constrain(((st.battV - 3.30f) / 0.90f) * 100.0f, 0.0f, 100.0f);

  float tRead = dht.readTemperature();
  if (!isnan(tRead)) st.tempC = tRead;

  // Estimate current until optional INA219 is attached
  st.solarA = (st.solarV > 3.0f) ? (st.ldrPct / 100.0f) * 0.95f : 0.02f;
  st.solarW = st.solarV * st.solarA;
  st.loadV  = 5.00f;
  st.loadA  = 0.24f + (tier2On ? 0.33f : 0.0f) + (tier3On ? 0.27f : 0.0f);
  st.loadW  = st.loadV * st.loadA;
#endif
}

// ===================== 2.4" TFT 240x320 MAANGAS HUD RENDERER =====================
void drawHeader() {
  tft.fillRect(0, 0, 240, 28, COL_CARD);
  tft.drawFastHLine(0, 28, 240, COL_BORDER);
  tft.setTextSize(1);
  tft.setCursor(8, 10);
  tft.setTextColor(COL_EMERALD);
  tft.print("SINAGGRID ");
  tft.setTextColor(COL_GOLD);
  tft.print("PH");

  uint16_t badgeCol = COL_EMERALD;
  const char* badgeTxt = "SURPLUS";
  if (st.mode == "THERMAL_PROTECT") { badgeCol = COL_RED; badgeTxt = "THERMAL!"; }
  else if (st.mode == "BROWNOUT_CRITICAL") { badgeCol = COL_RED; badgeTxt = "BROWNOUT"; }
  else if (st.mode == "ECO_SHED") { badgeCol = COL_GOLD; badgeTxt = "ECO SHED"; }
  else if (st.mode == "BALANCED") { badgeCol = COL_EMERALD; badgeTxt = "BALANCED"; }

  tft.fillRoundRect(160, 5, 72, 18, 4, badgeCol);
  tft.setTextColor(0x0000);
  tft.setCursor(168, 10);
  tft.print(badgeTxt);
}

void drawFooter() {
  tft.fillRect(0, 298, 240, 22, COL_CARD);
  tft.drawFastHLine(0, 298, 240, COL_BORDER);
  tft.setTextSize(1);
  tft.setTextColor(COL_MUTED);
  tft.setCursor(8, 305);
  tft.printf("SCR %d/3", activeScreen + 1);
  tft.setCursor(148, 305);
  tft.setTextColor(WiFi.status() == WL_CONNECTED ? COL_EMERALD : COL_GOLD);
  tft.print(WiFi.status() == WL_CONNECTED ? "WIFI:OK" : "OFFLINE");
}

void drawTftHud() {
  tft.fillScreen(COL_BG);
  drawHeader();

  if (activeScreen == 0) {
    // BATTERY CARD
    uint16_t socCol = st.socPct <= 35 ? COL_RED : (st.socPct < 65 ? COL_GOLD : COL_EMERALD);
    tft.fillRoundRect(10, 38, 220, 74, 6, COL_CARD);
    tft.drawRoundRect(10, 38, 220, 74, 6, COL_BORDER);
    tft.setTextSize(1);
    tft.setTextColor(COL_MUTED);
    tft.setCursor(20, 46);
    tft.print("BATTERY STATE OF CHARGE");

    tft.setTextSize(3);
    tft.setTextColor(socCol);
    tft.setCursor(20, 60);
    tft.printf("%d%%", (int)roundf(st.socPct));

    tft.setTextSize(1);
    tft.setTextColor(COL_WHITE);
    tft.setCursor(140, 64);
    tft.printf("%.2f V", st.battV);
    tft.setTextColor(COL_MUTED);
    tft.setCursor(140, 78);
    tft.printf("TEMP %.1fC", st.tempC);

    tft.fillRect(20, 94, 200, 10, 0x10A2);
    int barW = (int)constrain((st.socPct / 100.0f) * 200.0f, 4.0f, 200.0f);
    tft.fillRect(20, 94, barW, 10, socCol);

    // DUAL POWER CARDS: SOLAR IN vs HOUSE LOAD
    tft.fillRoundRect(10, 122, 106, 72, 6, COL_CARD);
    tft.drawRoundRect(10, 122, 106, 72, 6, COL_GOLD);
    tft.setTextSize(1);
    tft.setTextColor(COL_GOLD);
    tft.setCursor(18, 132);
    tft.print("SOLAR INPUT");
    tft.setTextSize(2);
    tft.setCursor(18, 148);
    tft.printf("%.2fW", st.solarW);
    tft.setTextSize(1);
    tft.setTextColor(COL_MUTED);
    tft.setCursor(18, 174);
    tft.printf("%.1fV %.2fA", st.solarV, st.solarA);

    tft.fillRoundRect(124, 122, 106, 72, 6, COL_CARD);
    tft.drawRoundRect(124, 122, 106, 72, 6, COL_EMERALD);
    tft.setTextSize(1);
    tft.setTextColor(COL_EMERALD);
    tft.setCursor(132, 132);
    tft.print("HOUSE LOAD");
    tft.setTextSize(2);
    tft.setCursor(132, 148);
    tft.printf("%.2fW", st.loadW);
    tft.setTextSize(1);
    tft.setTextColor(COL_MUTED);
    tft.setCursor(132, 174);
    tft.printf("%.1fV %.2fA", st.loadV, st.loadA);

    // 3-TIER RELAY PILL STRIP
    const char* labels[3] = { "T1 CRIT", "T2 RLY1", "T3 RLY2" };
    bool states[3]        = { true, tier2On, tier3On };
    for (int i = 0; i < 3; i++) {
      int x = 10 + i * 75;
      uint16_t c = states[i] ? COL_EMERALD : COL_RED;
      tft.fillRoundRect(x, 206, 70, 50, 6, COL_CARD);
      tft.drawRoundRect(x, 206, 70, 50, 6, c);
      tft.setTextSize(1);
      tft.setTextColor(COL_MUTED);
      tft.setCursor(x + 12, 215);
      tft.print(labels[i]);
      tft.setTextSize(2);
      tft.setTextColor(c);
      tft.setCursor(x + (states[i] ? 22 : 10), 232);
      tft.print(states[i] ? "ON" : "SHED");
    }

    // NET POWER LINE
    float netW = st.solarW - st.loadW;
    tft.setTextSize(1);
    tft.setCursor(12, 272);
    tft.setTextColor(COL_MUTED);
    tft.print("NET FLOW: ");
    tft.setTextColor(netW >= 0 ? COL_GOLD : COL_RED);
    tft.printf("%+.2f W  |  LDR: %d%%", netW, (int)st.ldrPct);

  } else if (activeScreen == 1) {
    tft.setTextSize(1);
    tft.setTextColor(COL_GOLD);
    tft.setCursor(12, 40);
    tft.print("PRIORITY LOAD-SHEDDING ZONES");

    struct ZoneInfo { const char* name; const char* pin; bool on; float cut; float rest; };
    ZoneInfo zs[3] = {
      { "T1 Emergency Bus", "PROTECTED", true, 10, 20 },
      { "T2 Essential Load", "RELAY GPIO26", tier2On, tier2ShedBelow, tier2RestoreAbove },
      { "T3 Comfort Porch", "RELAY GPIO27", tier3On, tier3ShedBelow, tier3RestoreAbove }
    };
    for (int i = 0; i < 3; i++) {
      int y = 60 + i * 74;
      tft.fillRoundRect(10, y, 220, 64, 6, COL_CARD);
      tft.drawRoundRect(10, y, 220, 64, 6, zs[i].on ? COL_EMERALD : COL_RED);
      tft.setTextColor(COL_WHITE);
      tft.setCursor(18, y + 10);
      tft.print(zs[i].name);
      tft.setTextColor(zs[i].on ? COL_EMERALD : COL_RED);
      tft.setCursor(172, y + 10);
      tft.print(zs[i].on ? "[ ON ]" : "[SHED]");
      tft.setTextColor(COL_MUTED);
      tft.setCursor(18, y + 30);
      tft.print(zs[i].pin);
      tft.setCursor(18, y + 46);
      tft.printf("Shed < %.0f%%  |  Restore >= %.0f%%", zs[i].cut, zs[i].rest);
    }

  } else {
    tft.setTextSize(1);
    tft.setTextColor(COL_GOLD);
    tft.setCursor(12, 40);
    tft.print("EDGE HEALTH & OFFLINE SYNC");

    tft.fillRoundRect(10, 58, 220, 175, 6, COL_CARD);
    tft.drawRoundRect(10, 58, 220, 175, 6, COL_BORDER);
    tft.setTextColor(COL_WHITE);
    tft.setCursor(20, 72);  tft.printf("DEVICE : %s", DEVICE_CODE);
    tft.setCursor(20, 94);  tft.printf("MODE   : %s", SIMULATION_MODE ? "SIMULATION" : "LIVE SENSORS");
    tft.setCursor(20, 116); tft.printf("WIFI   : %s", WiFi.status() == WL_CONNECTED ? "CONNECTED" : "DISCONNECTED");
    tft.setCursor(20, 138); tft.printf("BUFFER : %d LittleFS pts", offlineBufferedCount);
    tft.setCursor(20, 160); tft.printf("TEMP   : %.1f C", st.tempC);
    tft.setCursor(20, 182); tft.printf("LDR    : %.0f%% Sunlight", st.ldrPct);
    tft.setCursor(20, 204); tft.printf("IP     : %s", WiFi.localIP().toString().c_str());
  }

  drawFooter();
}

// ===================== OFFLINE LITTLEFS BUFFER + CLOUD SYNC =====================
String buildTelemetryJson() {
  JsonDocument doc;
  doc["solarVoltageV"] = st.solarV;
  doc["solarCurrentA"] = st.solarA;
  doc["loadVoltageV"]  = st.loadV;
  doc["loadCurrentA"]  = st.loadA;
  doc["batteryVoltageV"] = st.battV;
  doc["batterySocPct"] = st.socPct;
  doc["tempCelsius"]   = st.tempC;
  doc["ldrLightPct"]   = st.ldrPct;
  String out;
  serializeJson(doc, out);
  return out;
}

void saveOfflineSnapshot(const String& line) {
  File f = LittleFS.open(OFFLINE_LOG, FILE_APPEND);
  if (f) {
    f.println(line);
    f.close();
    offlineBufferedCount++;
  }
}

void flushOfflineBuffer() {
  if (offlineBufferedCount <= 0 || !LittleFS.exists(OFFLINE_LOG)) return;
  File f = LittleFS.open(OFFLINE_LOG, FILE_READ);
  if (!f) return;

  String body = "{\"readings\":[";
  bool first = true;
  while (f.available()) {
    String line = f.readStringUntil('\n');
    line.trim();
    if (line.length() > 2) {
      if (!first) body += ",";
      body += line;
      first = false;
    }
  }
  f.close();
  body += "]}";
  if (first) return;

  HTTPClient http;
  http.begin(String(API_BASE_URL) + "/iot/sync-batch");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-code", DEVICE_CODE);
  http.addHeader("x-device-key", DEVICE_KEY);
  int code = http.POST(body);
  http.end();

  if (code == 201) {
    LittleFS.remove(OFFLINE_LOG);
    offlineBufferedCount = 0;
  }
}

void syncToCloud() {
  String payload = buildTelemetryJson();
  if (WiFi.status() != WL_CONNECTED) {
    saveOfflineSnapshot(payload);
    return;
  }

  flushOfflineBuffer();

  HTTPClient http;
  http.begin(String(API_BASE_URL) + "/iot/telemetry");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-code", DEVICE_CODE);
  http.addHeader("x-device-key", DEVICE_KEY);
  int code = http.POST(payload);
  if (code == 201) {
    String resp = http.getString();
    JsonDocument doc;
    if (!deserializeJson(doc, resp)) {
      JsonArray zones = doc["data"]["zones"].as<JsonArray>();
      for (JsonObject z : zones) {
        int tier = z["priorityTier"] | 0;
        if (tier == 2) {
          tier2ShedBelow = z["shedBelowSocPct"] | 40.0f;
          tier2RestoreAbove = z["restoreAboveSocPct"] | 50.0f;
          tier2Manual = z["manualOverride"] | false;
          if (tier2Manual) tier2On = z["desiredState"] | tier2On;
        } else if (tier == 3) {
          tier3ShedBelow = z["shedBelowSocPct"] | 65.0f;
          tier3RestoreAbove = z["restoreAboveSocPct"] | 75.0f;
          tier3Manual = z["manualOverride"] | false;
          if (tier3Manual) tier3On = z["desiredState"] | tier3On;
        }
      }
    }
  } else {
    saveOfflineSnapshot(payload);
  }
  http.end();
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_RELAY_T2, OUTPUT);
  pinMode(PIN_RELAY_T3, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_BTN_SCR, INPUT_PULLUP);
  writeRelay(PIN_RELAY_T2, true);
  writeRelay(PIN_RELAY_T3, true);

  LittleFS.begin(true);
  dht.begin();

  tft.begin(40000000); // 40MHz Hardware VSPI for crisp fast updates
  tft.setRotation(0);  // Portrait 240x320
  tft.fillScreen(COL_BG);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);

  readSensors();
  applyEdgeLoadShedding();
  drawTftHud();
}

void loop() {
  // Tactile Screen Switcher (GPIO 14)
  if (digitalRead(PIN_BTN_SCR) == LOW && millis() - lastBtnMs > 300) {
    lastBtnMs = millis();
    activeScreen = (activeScreen + 1) % 3;
    drawTftHud();
  }

  // Edge Sense + Autonomous Load-Shedding every 2 seconds
  if (millis() - lastSampleMs >= 2000) {
    lastSampleMs = millis();
    readSensors();
    applyEdgeLoadShedding();
    drawTftHud();
  }

  // Cloud Telemetry & Command Sync every 10 seconds
  if (millis() - lastSyncMs >= 10000) {
    lastSyncMs = millis();
    syncToCloud();
  }
}
