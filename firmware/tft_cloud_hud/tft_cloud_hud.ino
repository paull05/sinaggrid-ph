/*
 * ============================================================================
 * SinagGrid PH — Live 2.4" TFT SPI (240x320 ILI9341) Cloud-Synced Energy HUD
 * ============================================================================
 * Wiring (8 Wires ONLY — Zero Breadboard, Zero Extra Buttons Needed!):
 *   TFT VCC        -> ESP32 3.3V  (or 5V/VIN if your red PCB has a 662K regulator & screen looks dim)
 *   TFT GND        -> ESP32 GND
 *   TFT CS         -> ESP32 GPIO 5  (D5 / 5)
 *   TFT RESET      -> ESP32 GPIO 17 (TX2 / 17)
 *   TFT DC / RS    -> ESP32 GPIO 16 (RX2 / 16)
 *   TFT SDI (MOSI) -> ESP32 GPIO 23 (D23 / 23)
 *   TFT SCK        -> ESP32 GPIO 18 (D18 / 18)
 *   TFT LED        -> ESP32 3.3V
 *   TFT SDO (MISO) -> ESP32 GPIO 19 (optional)
 *
 * Controls:
 *   - Press physical BOOT button (GPIO 0) on ESP32 to switch Screens 1 -> 2 -> 3!
 *   - Automatically connects to your saved Home Wi-Fi from NVS Flash (or setup at 192.168.4.1).
 *   - Syncs LIVE with https://sinaggrid-ph.onrender.com so tapping Sunny / Brownout /
 *     Overheat / Force OFF on your phone updates this physical 2.4" TFT screen in real time!
 * ============================================================================
 */

#include <Arduino.h>
#include <SPI.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <Preferences.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ILI9341.h>

// ===================== 2.4" TFT SPI PINOUT =====================
#define TFT_CS    5
#define TFT_DC    16   // RX2 on 30-pin ESP32
#define TFT_RST   17   // TX2 on 30-pin ESP32
#define BOOT_BTN  0    // Built-in BOOT button -> cycles Screens 1/2/3!

// ===================== EXACT 6-TONE EMERALD PALETTE (RGB565) =====================
#define COL_950   0x00E4  // #051F20 Abyssal Pine (Main Canvas)
#define COL_900   0x0944  // #0B2B26 Deep Forest Slate (Cards)
#define COL_800   0x11C6  // #163832 Canopy Pine (Borders)
#define COL_700   0x22A8  // #235347 Alpine Emerald (Accents)
#define COL_400   0x8DB3  // #8EB69B Mist Sage (Muted Labels)
#define COL_100   0xDF9B  // #DAF1DE Crisp Mint Dew (Primary Text & Bars)
#define COL_RED   0xF208  // #EF4444 Critical Brownout / Shed / Overheat Only

Adafruit_ILI9341 tft = Adafruit_ILI9341(TFT_CS, TFT_DC, TFT_RST);
Preferences prefs;

const char* CLOUD_DASHBOARD_URL = "https://sinaggrid-ph.onrender.com/api/v1/iot/dashboard";
const char* DEVICE_CODE = "SG-HOUSE-01";
const char* DEVICE_KEY = "sinaggrid_dev_esp32_key_2026";

String savedSsid = "";
String savedPass = "";

// Live Microgrid State (synced from Render Cloud!)
struct HudState {
  float solarW     = 5.52f;
  float solarV     = 5.75f;
  float solarA     = 0.96f;
  float loadW      = 3.40f;
  float loadV      = 5.00f;
  float loadA      = 0.68f;
  float battV      = 4.10f;
  float socPct     = 86.0f;
  float tempC      = 33.2f;
  float ldrPct     = 90.0f;
  float netW       = 2.12f;
  float savingsPhp = 19.04f;
  float totalKwh   = 1.52f;
  int   bonusPct   = 0;
  bool  t1On       = true;
  bool  t2On       = true;
  bool  t3On       = true;
  float t2Cut      = 40.0f;
  float t3Cut      = 65.0f;
  String mode      = "SOLAR_SURPLUS";
  bool  cloudOk    = false;
  String syncLabel = "BOOTING...";
};

HudState st;
uint8_t activeScreen = 0; // 0 = Main Energy HUD, 1 = Priority Zones, 2 = Cloud & Health
unsigned long lastFetchMs = 0;
unsigned long lastBtnMs   = 0;
bool needsFullRedraw      = true;

// ===================== TINY ZERO-DEPENDENCY JSON EXTRACTORS =====================
float extractJsonFloat(const String& json, const String& key, float fallback, int startPos = 0) {
  String needle = "\"" + key + "\":";
  int idx = json.indexOf(needle, startPos);
  if (idx < 0) return fallback;
  idx += needle.length();
  while (idx < (int)json.length() && (json[idx] == ' ' || json[idx] == '\"')) idx++;
  int end = idx;
  while (end < (int)json.length() && (isDigit(json[end]) || json[end] == '.' || json[end] == '-')) end++;
  if (end == idx) return fallback;
  return json.substring(idx, end).toFloat();
}

String extractJsonString(const String& json, const String& key, const String& fallback, int startPos = 0) {
  String needle = "\"" + key + "\":\"";
  int idx = json.indexOf(needle, startPos);
  if (idx < 0) return fallback;
  idx += needle.length();
  int end = json.indexOf("\"", idx);
  if (end < 0) return fallback;
  return json.substring(idx, end);
}

bool extractZoneState(const String& json, int tier, bool fallback) {
  String needle = "\"priorityTier\":" + String(tier);
  int idx = json.indexOf(needle);
  if (idx < 0) return fallback;
  int sIdx = json.indexOf("\"currentState\":", idx);
  if (sIdx < 0) return fallback;
  String sub = json.substring(sIdx + 15, sIdx + 21);
  if (sub.startsWith("true")) return true;
  if (sub.startsWith("false")) return false;
  return fallback;
}

float extractZoneCut(const String& json, int tier, float fallback) {
  String needle = "\"priorityTier\":" + String(tier);
  int idx = json.indexOf(needle);
  if (idx < 0) return fallback;
  return extractJsonFloat(json, "shedBelowSocPct", fallback, idx);
}

// ===================== FETCH LIVE STATE FROM RENDER CLOUD =====================
void fetchCloudDashboard() {
  if (WiFi.status() != WL_CONNECTED) {
    st.cloudOk = false;
    st.syncLabel = "WIFI OFFLINE";
    return;
  }

  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;
  if (!http.begin(client, CLOUD_DASHBOARD_URL)) return;

  http.setTimeout(5000);
  http.addHeader("x-device-code", DEVICE_CODE);
  http.addHeader("x-device-key", DEVICE_KEY);
  int code = http.GET();
  if (code == 200) {
    String body = http.getString();
    int latestIdx = body.indexOf("\"latest\":");
    int anaIdx    = body.indexOf("\"analytics\":");
    int devIdx    = body.indexOf("\"device\":");

    if (latestIdx >= 0) {
      st.solarV = extractJsonFloat(body, "solarVoltageV", st.solarV, latestIdx);
      st.solarA = extractJsonFloat(body, "solarCurrentA", st.solarA, latestIdx);
      st.solarW = extractJsonFloat(body, "solarPowerW",   st.solarW, latestIdx);
      st.loadV  = extractJsonFloat(body, "loadVoltageV",  st.loadV,  latestIdx);
      st.loadA  = extractJsonFloat(body, "loadCurrentA",  st.loadA,  latestIdx);
      st.loadW  = extractJsonFloat(body, "loadPowerW",    st.loadW,  latestIdx);
      st.battV  = extractJsonFloat(body, "batteryVoltageV", st.battV, latestIdx);
      st.socPct = extractJsonFloat(body, "batterySocPct", st.socPct, latestIdx);
      st.tempC  = extractJsonFloat(body, "tempCelsius",   st.tempC,  latestIdx);
      st.ldrPct = extractJsonFloat(body, "ldrLightPct",   st.ldrPct, latestIdx);
      st.mode   = extractJsonString(body, "operatingMode", st.mode,  latestIdx);
    }
    if (anaIdx >= 0) {
      st.netW       = extractJsonFloat(body, "netPowerW",           st.netW,       anaIdx);
      st.savingsPhp = extractJsonFloat(body, "estimatedSavingsPhp", st.savingsPhp, anaIdx);
      st.bonusPct   = (int)extractJsonFloat(body, "runtimeBonusPct", st.bonusPct,  anaIdx);
    }
    if (devIdx >= 0) {
      st.totalKwh = extractJsonFloat(body, "totalSolarKwh", st.totalKwh, devIdx);
    }

    st.t1On  = extractZoneState(body, 1, st.t1On);
    st.t2On  = extractZoneState(body, 2, st.t2On);
    st.t3On  = extractZoneState(body, 3, st.t3On);
    st.t2Cut = extractZoneCut(body, 2, st.t2Cut);
    st.t3Cut = extractZoneCut(body, 3, st.t3Cut);

    st.cloudOk = true;
    st.syncLabel = "CLOUD LIVE";
  } else {
    st.cloudOk = false;
    st.syncLabel = "WAKING CLOUD";
  }
  http.end();
}

// ===================== 2.4" TFT 240x320 RENDERER =====================
void drawTopBar() {
  tft.fillRect(0, 0, 240, 30, COL_900);
  tft.drawFastHLine(0, 30, 240, COL_700);

  tft.setTextSize(1);
  tft.setCursor(10, 11);
  tft.setTextColor(COL_100);
  tft.print("SINAGGRID");
  tft.setTextColor(COL_400);
  tft.print(".PH");

  uint16_t badgeBg = COL_100;
  uint16_t badgeFg = COL_950;
  const char* lbl  = "SURPLUS";
  if (st.mode == "THERMAL_PROTECT")      { badgeBg = COL_RED; badgeFg = 0xFFFF; lbl = "THERMAL!"; }
  else if (st.mode == "BROWNOUT_CRITICAL"){ badgeBg = COL_RED; badgeFg = 0xFFFF; lbl = "BROWNOUT"; }
  else if (st.mode == "ECO_SHED")        { badgeBg = COL_400; badgeFg = COL_950; lbl = "ECO SHED"; }
  else if (st.mode == "BALANCED")        { badgeBg = COL_100; badgeFg = COL_950; lbl = "BALANCED"; }

  tft.fillRoundRect(156, 6, 74, 18, 4, badgeBg);
  tft.setTextColor(badgeFg);
  tft.setCursor(164, 11);
  tft.print(lbl);
}

void drawBottomBar() {
  tft.fillRect(0, 296, 240, 24, COL_900);
  tft.drawFastHLine(0, 296, 240, COL_800);

  tft.setTextSize(1);
  tft.setCursor(10, 304);
  tft.setTextColor(COL_400);
  tft.printf("0%d/03", activeScreen + 1);

  // Page Indicator Dots
  for (int i = 0; i < 3; i++) {
    int x = 96 + i * 18;
    if (i == activeScreen) tft.fillRoundRect(x, 305, 14, 5, 2, COL_100);
    else                   tft.fillRoundRect(x + 3, 305, 6, 5, 2, COL_700);
  }

  tft.setCursor(164, 304);
  tft.setTextColor(st.cloudOk ? COL_100 : COL_400);
  tft.print(st.cloudOk ? "LIVE" : "SYNC...");
}

void drawScreen0_MainHud() {
  // 1. BATTERY SOC CARD
  uint16_t socCol = (st.socPct <= 35.0f) ? COL_RED : (st.socPct < 65.0f ? COL_400 : COL_100);
  tft.fillRoundRect(10, 40, 220, 76, 8, COL_900);
  tft.drawRoundRect(10, 40, 220, 76, 8, COL_800);

  tft.setTextSize(1);
  tft.setTextColor(COL_400);
  tft.setCursor(20, 49);
  tft.print("BATTERY STATE OF CHARGE");

  tft.setTextSize(3);
  tft.setTextColor(socCol);
  tft.setCursor(20, 64);
  tft.printf("%d%%", (int)roundf(st.socPct));

  tft.setTextSize(1);
  tft.setTextColor(COL_100);
  tft.setCursor(148, 66);
  tft.printf("%.2f V", st.battV);
  tft.setTextColor(st.tempC >= 45.0f ? COL_RED : COL_400);
  tft.setCursor(148, 80);
  tft.printf("%.1f C", st.tempC);

  // Progress Bar
  tft.fillRoundRect(20, 98, 200, 9, 4, COL_950);
  int barW = (int)constrain((st.socPct / 100.0f) * 200.0f, 6.0f, 200.0f);
  tft.fillRoundRect(20, 98, barW, 9, 4, socCol);

  // 2. DUAL POWER CARDS: SOLAR IN vs HOUSE LOAD
  tft.fillRoundRect(10, 126, 106, 74, 8, COL_900);
  tft.drawRoundRect(10, 126, 106, 74, 8, COL_700);
  tft.setTextSize(1);
  tft.setTextColor(COL_400);
  tft.setCursor(19, 136);
  tft.print("SOLAR INPUT");
  tft.setTextSize(2);
  tft.setTextColor(COL_100);
  tft.setCursor(19, 152);
  tft.printf("%.2fW", st.solarW);
  tft.setTextSize(1);
  tft.setTextColor(COL_400);
  tft.setCursor(19, 178);
  tft.printf("%.1fV %.2fA", st.solarV, st.solarA);

  tft.fillRoundRect(124, 126, 106, 74, 8, COL_900);
  tft.drawRoundRect(124, 126, 106, 74, 8, COL_800);
  tft.setTextSize(1);
  tft.setTextColor(COL_400);
  tft.setCursor(133, 136);
  tft.print("HOUSE LOAD");
  tft.setTextSize(2);
  tft.setTextColor(COL_100);
  tft.setCursor(133, 152);
  tft.printf("%.2fW", st.loadW);
  tft.setTextSize(1);
  tft.setTextColor(COL_400);
  tft.setCursor(133, 178);
  tft.printf("%.1fV %.2fA", st.loadV, st.loadA);

  // 3. 3-TIER RELAY STATUS STRIP
  const char* titles[3] = { "T1 CRIT", "T2 RLY1", "T3 RLY2" };
  bool states[3]        = { st.t1On, st.t2On, st.t3On };
  for (int i = 0; i < 3; i++) {
    int x = 10 + i * 75;
    uint16_t border = states[i] ? COL_700 : COL_RED;
    uint16_t txtCol = states[i] ? COL_100 : COL_RED;
    tft.fillRoundRect(x, 210, 70, 52, 8, states[i] ? COL_800 : COL_950);
    tft.drawRoundRect(x, 210, 70, 52, 8, border);
    tft.setTextSize(1);
    tft.setTextColor(COL_400);
    tft.setCursor(x + 13, 220);
    tft.print(titles[i]);
    tft.setTextSize(2);
    tft.setTextColor(txtCol);
    tft.setCursor(x + (states[i] ? 22 : 10), 237);
    tft.print(states[i] ? "ON" : "SHED");
  }

  // 4. NET BALANCE LINE
  tft.setTextSize(1);
  tft.setCursor(12, 274);
  tft.setTextColor(COL_400);
  tft.print("NET: ");
  tft.setTextColor(st.netW >= 0 ? COL_100 : COL_RED);
  tft.printf("%+.2fW", st.netW);
  tft.setTextColor(COL_400);
  tft.setCursor(128, 274);
  tft.printf("LDR: %d%%", (int)st.ldrPct);
}

void drawScreen1_Zones() {
  tft.setTextSize(1);
  tft.setTextColor(COL_400);
  tft.setCursor(12, 42);
  tft.print("PRIORITY LOAD-SHEDDING ZONES");

  struct ZItem { const char* name; const char* pin; bool on; float cut; };
  ZItem items[3] = {
    { "T1 Emergency Bus",  "PROTECTED BUS",   st.t1On, 10.0f },
    { "T2 Essential Zone", "RELAY 1 GPIO 26", st.t2On, st.t2Cut },
    { "T3 Comfort Porch",  "RELAY 2 GPIO 27", st.t3On, st.t3Cut }
  };

  for (int i = 0; i < 3; i++) {
    int y = 60 + i * 72;
    tft.fillRoundRect(10, y, 220, 62, 8, COL_900);
    tft.drawRoundRect(10, y, 220, 62, 8, items[i].on ? COL_700 : COL_RED);

    tft.setTextSize(1);
    tft.setTextColor(COL_100);
    tft.setCursor(18, y + 12);
    tft.print(items[i].name);

    tft.fillRoundRect(172, y + 8, 48, 16, 4, items[i].on ? COL_100 : COL_RED);
    tft.setTextColor(items[i].on ? COL_950 : 0xFFFF);
    tft.setCursor(items[i].on ? 188 : 182, y + 12);
    tft.print(items[i].on ? "ON" : "SHED");

    tft.setTextColor(COL_400);
    tft.setCursor(18, y + 32);
    tft.print(items[i].pin);
    tft.setCursor(18, y + 46);
    tft.printf("Auto-Shed < %.0f%% SoC", items[i].cut);
  }

  tft.setCursor(14, 278);
  tft.setTextColor(COL_100);
  tft.printf("RUNTIME BONUS: +%d%% EMERGENCY", st.bonusPct);
}

void drawScreen2_Health() {
  tft.setTextSize(1);
  tft.setTextColor(COL_400);
  tft.setCursor(12, 42);
  tft.print("CLOUD SYNC & SYSTEM HEALTH");

  tft.fillRoundRect(10, 60, 220, 178, 8, COL_900);
  tft.drawRoundRect(10, 60, 220, 178, 8, COL_800);

  tft.setTextColor(COL_400);
  tft.setCursor(20, 76);  tft.print("NODE   :");
  tft.setCursor(20, 98);  tft.print("WI-FI  :");
  tft.setCursor(20, 120); tft.print("CLOUD  :");
  tft.setCursor(20, 142); tft.print("RSSI   :");
  tft.setCursor(20, 164); tft.print("HARVEST:");
  tft.setCursor(20, 186); tft.print("SAVED  :");
  tft.setCursor(20, 208); tft.print("RAM    :");

  tft.setTextColor(COL_100);
  tft.setCursor(80, 76);  tft.print("SG-HOUSE-01");
  tft.setCursor(80, 98);  tft.print(WiFi.status() == WL_CONNECTED ? WiFi.localIP().toString() : "Disconnected");
  tft.setCursor(80, 120); tft.print(st.syncLabel);
  tft.setCursor(80, 142); tft.printf("%d dBm", WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0);
  tft.setCursor(80, 164); tft.printf("%.3f kWh", st.totalKwh);
  tft.setCursor(80, 186); tft.printf("PHP %.2f", st.savingsPhp);
  tft.setCursor(80, 208); tft.printf("%d KB Free", ESP.getFreeHeap() / 1024);

  tft.fillRoundRect(10, 248, 220, 38, 8, COL_800);
  tft.setTextColor(COL_100);
  tft.setCursor(20, 256);
  tft.print("Press BOOT btn -> Next Screen");
  tft.setTextColor(COL_400);
  tft.setCursor(20, 270);
  tft.print("sinaggrid-ph.onrender.com");
}

void renderHud() {
  tft.fillScreen(COL_950);
  drawTopBar();
  if (activeScreen == 0)      drawScreen0_MainHud();
  else if (activeScreen == 1) drawScreen1_Zones();
  else                        drawScreen2_Health();
  drawBottomBar();
  needsFullRedraw = false;
}

void drawBootSplash() {
  tft.fillScreen(COL_950);
  tft.drawRoundRect(16, 86, 208, 120, 12, COL_700);
  tft.fillRoundRect(17, 87, 206, 118, 11, COL_900);
  tft.setTextSize(2);
  tft.setTextColor(COL_100);
  tft.setCursor(44, 114);
  tft.print("SINAGGRID PH");
  tft.setTextSize(1);
  tft.setTextColor(COL_400);
  tft.setCursor(42, 144);
  tft.print("Autonomous Solar Microgrid");
  tft.setCursor(54, 168);
  tft.setTextColor(COL_100);
  tft.print("Connecting Wi-Fi...");
}

void setup() {
  Serial.begin(115200);
  pinMode(BOOT_BTN, INPUT_PULLUP);

  // Initialize 2.4" SPI TFT at crisp 40MHz Hardware VSPI
  tft.begin(40000000);
  tft.setRotation(0); // Portrait 240x320
  drawBootSplash();

  // Reuse your already-saved Home Wi-Fi from NVS Flash!
  prefs.begin("sinaggrid", true);
  savedSsid = prefs.getString("ssid", "");
  savedPass = prefs.getString("pass", "");
  prefs.end();

  if (savedSsid.length() > 0) {
    WiFi.mode(WIFI_STA);
    WiFi.begin(savedSsid.c_str(), savedPass.c_str());
    unsigned long t0 = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - t0 < 8000) {
      delay(250);
    }
  }

  fetchCloudDashboard();
  renderHud();
}

void loop() {
  // Press physical BOOT button on ESP32 to cycle Screens 1 -> 2 -> 3!
  if (digitalRead(BOOT_BTN) == LOW && millis() - lastBtnMs > 350) {
    lastBtnMs = millis();
    activeScreen = (activeScreen + 1) % 3;
    renderHud();
  }

  // Pull live updates from https://sinaggrid-ph.onrender.com every 4 seconds!
  if (millis() - lastFetchMs >= 4000) {
    lastFetchMs = millis();
    String prevMode = st.mode;
    float  prevSoc  = st.socPct;
    bool   prevT2   = st.t2On;
    bool   prevT3   = st.t3On;
    bool   prevOk   = st.cloudOk;

    fetchCloudDashboard();

    // Redraw ONLY when live state actually changed (zero flicker!)
    if (needsFullRedraw || prevMode != st.mode || fabsf(prevSoc - st.socPct) >= 0.5f ||
        prevT2 != st.t2On || prevT3 != st.t3On || prevOk != st.cloudOk) {
      renderHud();
    }
  }
}
