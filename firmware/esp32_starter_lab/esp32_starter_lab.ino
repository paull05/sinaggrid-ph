/*
 * ============================================================================
 * SinagGrid PH — Bare ESP32 Smart Cloud Controller (BOOT Button + Real LittleFS)
 * ============================================================================
 * ZERO external wires needed — USB cable ONLY!
 *
 * Physical BOOT Button (GPIO 0) Controls:
 *   - Short Click (cycles live on https://sinaggrid-ph.onrender.com!):
 *       1. SUNNY NOON       (88% Batt, 5.82W PV  -> All 3 Tiers ON)
 *       2. CLOUDY AFTERNOON (57% Batt, 1.50W PV  -> Auto-Shed Tier 3)
 *       3. TYPHOON BROWNOUT (32% Batt, 0.12W PV  -> Auto-Shed Tier 2 & 3)
 *       4. THERMAL OVERHEAT (48.6C,    71% Batt  -> Thermal Protect Alert)
 *   - Long Press (Hold 2 seconds):
 *       -> Writes 3 real telemetry snapshots to ESP32 LittleFS Flash, then
 *          batch-uploads them to /api/v1/iot/sync-batch (Zero Data Loss Demo!)
 *
 * Wi-Fi Dual-Mode:
 *   - Uses your already-saved Home Wi-Fi from NVS Flash automatically
 *   - Always keeps backup portal at http://sinaggrid.local & http://192.168.4.1
 * ============================================================================
 */

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <WebServer.h>
#include <Preferences.h>
#include <LittleFS.h>
#include <ESPmDNS.h>

const char* AP_SSID = "SinagGrid-ESP32-Lab";
const char* AP_PASS = "12345678";

const char* DEFAULT_CLOUD_API = "https://sinaggrid-ph.onrender.com/api/v1";
const char* DEVICE_CODE       = "SG-HOUSE-01";
const char* DEVICE_KEY        = "sinaggrid_dev_esp32_key_2026";
const char* OFFLINE_FILE      = "/offline_queue.jsonl";

const int LED_PIN  = 2;
const int BOOT_BTN = 0;

WebServer server(80);
Preferences prefs;

String savedSsid   = "";
String savedPass   = "";
String savedApiUrl = DEFAULT_CLOUD_API;

// 0=Sunny, 1=Cloudy, 2=Brownout, 3=Overheat
uint8_t scenarioIdx      = 0;
String  lastCloudMsg     = "Connecting to Cloud...";
unsigned long lastSyncMs   = 0;
unsigned long lastPortalMs = 0;

// BOOT button short-click vs long-press tracker
bool btnWasDown          = false;
unsigned long btnDownMs  = 0;
bool longPressHandled    = false;

struct ScenarioPreset {
  const char* label;
  float solarV, solarA, loadA, battV, soc, tempC;
  int ldr;
};

const ScenarioPreset SCENARIOS[4] = {
  { "SUNNY NOON (88%)",        5.85f, 1.00f, 0.72f, 4.12f, 88.0f, 33.8f, 94 },
  { "CLOUDY · SHED T3 (57%)",  4.15f, 0.36f, 0.54f, 3.78f, 57.0f, 32.4f, 38 },
  { "BROWNOUT · SHED T2/T3",   1.40f, 0.08f, 0.24f, 3.55f, 32.0f, 29.8f, 12 },
  { "THERMAL OVERHEAT 48.6C",  5.40f, 0.75f, 0.26f, 3.92f, 71.0f, 48.6f, 86 },
};

String buildPayload(const ScenarioPreset& s) {
  String p = "{";
  p += "\"solarVoltageV\":" + String(s.solarV, 2) + ",";
  p += "\"solarCurrentA\":" + String(s.solarA, 2) + ",";
  p += "\"loadVoltageV\":5.00,";
  p += "\"loadCurrentA\":" + String(s.loadA, 2) + ",";
  p += "\"batteryVoltageV\":" + String(s.battV, 2) + ",";
  p += "\"batterySocPct\":" + String(s.soc, 1) + ",";
  p += "\"tempCelsius\":" + String(s.tempC, 1) + ",";
  p += "\"ldrLightPct\":" + String(s.ldr);
  p += "}";
  return p;
}

int postJsonToApi(const String& endpoint, const String& body, String& respOut) {
  if (WiFi.status() != WL_CONNECTED) return -1;
  String url = savedApiUrl;
  while (url.endsWith("/")) url.remove(url.length() - 1);
  url += endpoint;

  HTTPClient http;
  WiFiClientSecure secureClient;
  WiFiClient plainClient;

  bool ok = false;
  if (url.startsWith("https://")) {
    secureClient.setInsecure();
    ok = http.begin(secureClient, url);
  } else {
    ok = http.begin(plainClient, url);
  }
  if (!ok) return -2;

  http.setTimeout(5000);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-code", DEVICE_CODE);
  http.addHeader("x-device-key", DEVICE_KEY);

  int code = http.POST(body);
  if (code > 0) respOut = http.getString();
  http.end();
  return code;
}

void syncCurrentScenario() {
  if (WiFi.status() != WL_CONNECTED) {
    lastCloudMsg = "Home Wi-Fi disconnected";
    return;
  }
  const ScenarioPreset& s = SCENARIOS[scenarioIdx];
  String resp;
  int code = postJsonToApi("/iot/telemetry", buildPayload(s), resp);
  if (code == 201 || code == 200) {
    lastCloudMsg = String("SYNCED OK -> ") + s.label;
    // Reflect Tier 2 state on GPIO 2 if board has LED
    int idx = resp.indexOf("\"priorityTier\":2");
    if (idx >= 0) {
      int stIdx = resp.indexOf("\"desiredState\":", idx);
      if (stIdx >= 0) {
        bool on = resp.substring(stIdx + 15, stIdx + 20).startsWith("true");
        analogWrite(LED_PIN, on ? 255 : 0);
      }
    }
  } else if (code > 0) {
    lastCloudMsg = "Cloud HTTP " + String(code);
  } else {
    lastCloudMsg = "Waking Render Cloud... retrying";
  }
}

// REAL LittleFS Offline Flash Buffer + Cloud Batch Sync Demo!
void runRealLittleFsBurstSync() {
  lastCloudMsg = "Writing 3 snapshots to ESP32 LittleFS...";

  File fw = LittleFS.open(OFFLINE_FILE, FILE_WRITE);
  if (fw) {
    fw.println(buildPayload(SCENARIOS[1])); // Cloudy 57%
    fw.println(buildPayload(SCENARIOS[2])); // Brownout 32%
    fw.println(buildPayload(SCENARIOS[0])); // Recovery Sunny 88%
    fw.close();
  }

  File fr = LittleFS.open(OFFLINE_FILE, FILE_READ);
  if (!fr) {
    lastCloudMsg = "LittleFS read failed";
    return;
  }

  String batch = "{\"readings\":[";
  bool first = true;
  while (fr.available()) {
    String line = fr.readStringUntil('\n');
    line.trim();
    if (line.length() > 2) {
      if (!first) batch += ",";
      batch += line;
      first = false;
    }
  }
  fr.close();
  batch += "]}";

  String resp;
  int code = postJsonToApi("/iot/sync-batch", batch, resp);
  if (code == 201 || code == 200) {
    LittleFS.remove(OFFLINE_FILE);
    scenarioIdx = 0;
    lastCloudMsg = "LITTLEFS BATCH SYNCED! (3 Flash pts uploaded)";
  } else {
    lastCloudMsg = "LittleFS queued (Cloud HTTP " + String(code) + ")";
  }
}

void connectHomeWifi() {
  if (savedSsid.length() == 0) return;
  WiFi.setAutoReconnect(true);
  WiFi.begin(savedSsid.c_str(), savedPass.c_str());
  lastCloudMsg = "Connecting to " + savedSsid + "...";
}

const char INDEX_HTML[] PROGMEM = R"rawliteral(
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>SinagGrid ESP32 Cloud Node</title>
  <style>
    * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 0; background: #EDF5EF; color: #051F20; padding: 16px; }
    .wrap { max-width: 460px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
    .hdr { background: #0B2B26; color: #DAF1DE; padding: 16px 18px; border-radius: 16px; display: flex; justify-content: space-between; align-items: center; }
    .hdr h1 { margin: 0; font-size: 15px; }
    .badge { background: #235347; color: #DAF1DE; font-family: monospace; font-size: 10px; padding: 4px 8px; border-radius: 6px; }
    .card { background: #fff; border: 1px solid #8EB69B; border-radius: 16px; padding: 16px; }
    .title { font-size: 13px; font-weight: 700; margin: 0 0 6px 0; }
    .sub { font-size: 11.5px; color: #235347; margin: 0 0 12px 0; line-height: 1.45; }
    label { display: block; font-size: 11px; font-weight: 600; color: #163832; margin: 8px 0 4px; }
    input[type=text], input[type=password] { width: 100%; padding: 9px 11px; border-radius: 9px; border: 1px solid #8EB69B; font-size: 13px; background: #F6FAF7; color: #051F20; }
    .row { display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
    button { flex: 1; min-width: 120px; border: none; border-radius: 10px; padding: 10px; font-weight: 700; font-size: 12px; cursor: pointer; }
    .btn-dark { background: #0B2B26; color: #DAF1DE; }
    .btn-light { background: #F4FAF5; color: #051F20; border: 1px solid #8EB69B; }
    .pill { padding: 8px 10px; border-radius: 9px; font-family: monospace; font-size: 11px; font-weight: 700; background: #DAF1DE; color: #051F20; text-align: center; margin-top: 10px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-family: monospace; font-size: 11.5px; }
    .stat { background: #F6FAF7; border: 1px solid #D4E6D9; border-radius: 10px; padding: 9px; }
    .stat span { display: block; font-size: 9.5px; color: #235347; }
    .stat strong { font-size: 12px; color: #051F20; word-break: break-all; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="hdr">
      <h1>SinagGrid ESP32 Node</h1>
      <span class="badge" id="wifiBadge">BOOT</span>
    </div>

    <div class="card">
      <p class="title">Physical BOOT Button Guide (Zero Wires!)</p>
      <p class="sub">
        • <b>Short Click BOOT:</b> Cycles Sunny (88%) → Cloudy (57%) → Brownout (32%) → Overheat (48.6°C)<br/>
        • <b>Hold BOOT (2 sec):</b> Writes 3 snapshots to <b>LittleFS Flash</b> &amp; batch-syncs to Render Cloud!
      </p>
      <div class="pill" id="cloudStatus">Checking...</div>
      <div class="row">
        <button class="btn-dark" onclick="triggerNext()">Next Scenario</button>
        <button class="btn-light" onclick="triggerLittleFs()">Test LittleFS Sync</button>
      </div>
    </div>

    <div class="card">
      <p class="title">Wi-Fi &amp; Cloud Config (Saved in NVS Flash)</p>
      <label>2.4 GHz Home Wi-Fi SSID</label>
      <input id="ssid" type="text" placeholder="Home Wi-Fi Name" />
      <label>Wi-Fi Password</label>
      <input id="pass" type="password" placeholder="Leave blank to keep saved password" />
      <label>SinagGrid Cloud API URL</label>
      <input id="apiUrl" type="text" value="https://sinaggrid-ph.onrender.com/api/v1" />
      <div class="row">
        <button class="btn-dark" onclick="saveConfig()">Save &amp; Connect</button>
      </div>
    </div>

    <div class="card">
      <p class="title">Live ESP32 Hardware Status</p>
      <div class="grid">
        <div class="stat"><span>HOME WI-FI IP</span><strong id="staIp">--</strong></div>
        <div class="stat"><span>SIGNAL RSSI</span><strong id="rssi">--</strong></div>
        <div class="stat"><span>ACTIVE MODE</span><strong id="mode">--</strong></div>
        <div class="stat"><span>FREE RAM / UP</span><strong id="ram">--</strong></div>
      </div>
    </div>
  </div>

  <script>
    let cfgLoaded = false;
    const triggerNext = async () => { await fetch('/api/next', { method: 'POST' }); setTimeout(poll, 700); };
    const triggerLittleFs = async () => {
      document.getElementById('cloudStatus').textContent = 'Running LittleFS Flash Batch Sync...';
      await fetch('/api/littlefs', { method: 'POST' });
      setTimeout(poll, 1000);
    };
    const saveConfig = async () => {
      const ssid = document.getElementById('ssid').value.trim();
      const pass = document.getElementById('pass').value;
      const apiUrl = document.getElementById('apiUrl').value.trim();
      await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'ssid=' + encodeURIComponent(ssid) + '&pass=' + encodeURIComponent(pass) + '&apiUrl=' + encodeURIComponent(apiUrl)
      });
      setTimeout(poll, 1500);
    };
    const poll = async () => {
      try {
        const r = await fetch('/api/status');
        const d = await r.json();
        if (!cfgLoaded) {
          document.getElementById('ssid').value = d.ssid || '';
          document.getElementById('apiUrl').value = d.apiUrl || '';
          cfgLoaded = true;
        }
        document.getElementById('wifiBadge').textContent = d.staConnected ? 'CLOUD ONLINE' : 'AP ONLY';
        document.getElementById('staIp').textContent = d.staConnected ? d.staIp : 'Not connected';
        document.getElementById('rssi').textContent = d.staConnected ? (d.rssi + ' dBm') : '--';
        document.getElementById('mode').textContent = d.scenarioLabel;
        document.getElementById('ram').textContent = d.freeRamKb + 'KB / ' + d.uptimeSec + 's';
        document.getElementById('cloudStatus').textContent = d.cloudMsg;
      } catch (e) {}
    };
    poll();
    setInterval(poll, 1500);
  </script>
</body>
</html>
)rawliteral";

void handleRoot() { lastPortalMs = millis(); server.send_P(200, "text/html", INDEX_HTML); }

void handleNext() {
  lastPortalMs = millis();
  scenarioIdx = (scenarioIdx + 1) % 4;
  syncCurrentScenario();
  server.send(200, "application/json", "{\"ok\":true}");
}

void handleLittleFs() {
  lastPortalMs = millis();
  runRealLittleFsBurstSync();
  server.send(200, "application/json", "{\"ok\":true}");
}

void handleSaveConfig() {
  lastPortalMs = millis();
  if (server.hasArg("ssid") && server.arg("ssid").length() > 0) savedSsid = server.arg("ssid");
  if (server.hasArg("pass") && server.arg("pass").length() > 0) savedPass = server.arg("pass");
  if (server.hasArg("apiUrl") && server.arg("apiUrl").length() > 0) savedApiUrl = server.arg("apiUrl");

  prefs.begin("sinaggrid", false);
  prefs.putString("ssid", savedSsid);
  prefs.putString("pass", savedPass);
  prefs.putString("apiUrl", savedApiUrl);
  prefs.end();

  connectHomeWifi();
  server.send(200, "application/json", "{\"saved\":true}");
}

void handleStatus() {
  bool sta = (WiFi.status() == WL_CONNECTED);
  String msg = lastCloudMsg; msg.replace("\"", "'");
  String sid = savedSsid;    sid.replace("\"", "'");
  String url = savedApiUrl;  url.replace("\"", "'");

  String j = "{";
  j += "\"staConnected\":" + String(sta ? "true" : "false") + ",";
  j += "\"staIp\":\"" + (sta ? WiFi.localIP().toString() : String("")) + "\",";
  j += "\"rssi\":" + String(sta ? WiFi.RSSI() : 0) + ",";
  j += "\"ssid\":\"" + sid + "\",";
  j += "\"apiUrl\":\"" + url + "\",";
  j += "\"scenarioLabel\":\"" + String(SCENARIOS[scenarioIdx].label) + "\",";
  j += "\"cloudMsg\":\"" + msg + "\",";
  j += "\"freeRamKb\":" + String(ESP.getFreeHeap() / 1024) + ",";
  j += "\"uptimeSec\":" + String(millis() / 1000);
  j += "}";
  server.send(200, "application/json", j);
}

void setup() {
  Serial.begin(115200);
  pinMode(BOOT_BTN, INPUT_PULLUP);
  LittleFS.begin(true);

  prefs.begin("sinaggrid", false);
  savedSsid   = prefs.getString("ssid", "");
  savedPass   = prefs.getString("pass", "");
  savedApiUrl = prefs.getString("apiUrl", DEFAULT_CLOUD_API);
  // Auto-upgrade old local PC IP to live Render Cloud URL so Mobile Data works immediately!
  if (savedApiUrl.startsWith("http://192.168.")) {
    savedApiUrl = DEFAULT_CLOUD_API;
    prefs.putString("apiUrl", savedApiUrl);
  }
  prefs.end();

  WiFi.mode(WIFI_AP_STA);
  WiFi.softAP(AP_SSID, AP_PASS);
  connectHomeWifi();

  server.on("/", handleRoot);
  server.on("/api/next", HTTP_POST, handleNext);
  server.on("/api/littlefs", HTTP_POST, handleLittleFs);
  server.on("/api/config", HTTP_POST, handleSaveConfig);
  server.on("/api/status", handleStatus);
  server.onNotFound(handleRoot);
  server.begin();
  MDNS.begin("sinaggrid");
}

void loop() {
  server.handleClient();

  // Smart BOOT Button: Short Click = Cycle 4 Scenarios | Hold 2s = Real LittleFS Flash Batch Sync!
  bool isDown = (digitalRead(BOOT_BTN) == LOW);
  if (isDown && !btnWasDown) {
    btnWasDown = true;
    btnDownMs = millis();
    longPressHandled = false;
  } else if (isDown && btnWasDown && !longPressHandled && (millis() - btnDownMs >= 2000)) {
    longPressHandled = true;
    lastSyncMs = millis();
    runRealLittleFsBurstSync();
  } else if (!isDown && btnWasDown) {
    unsigned long held = millis() - btnDownMs;
    btnWasDown = false;
    if (!longPressHandled && held >= 40) {
      scenarioIdx = (scenarioIdx + 1) % 4;
      lastSyncMs = millis();
      syncCurrentScenario();
    }
  }

  // Heartbeat sync every 6 seconds when portal is idle
  bool portalIdle = (lastPortalMs == 0) || (millis() - lastPortalMs > 8000);
  if (portalIdle && millis() - lastSyncMs >= 6000) {
    lastSyncMs = millis();
    syncCurrentScenario();
  }
}
