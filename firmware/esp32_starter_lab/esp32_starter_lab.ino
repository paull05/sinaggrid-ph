/*
 * ============================================================================
 * SinagGrid PH — ESP32 Long-Range Cloud & Dual-Mode Wi-Fi Lab (Zero Wiring!)
 * ============================================================================
 * Features on a BARE ESP32 (USB cable only):
 *   1. Dual-Mode Wi-Fi (AP + STA):
 *      - Local Setup & Backup Hotspot: "SinagGrid-ESP32-Lab" (http://192.168.4.1)
 *      - Connects simultaneously to your Home Wi-Fi Router for Internet / Cloud!
 *   2. Persistent NVS Flash Storage (Preferences):
 *      - Enter your Home Wi-Fi & Cloud API URL directly on http://192.168.4.1
 *      - Survives unplugging/reboots — zero re-uploading needed!
 *   3. Bi-Directional Cloud Sync (HTTP + HTTPS Render Supported):
 *      - Connects to SinagGrid PH API (/api/v1/iot/telemetry)
 *      - Controlling Tier 2 (Relay 1) or triggering Brownout Auto-Shed on the
 *        Web Dashboard physically turns your ESP32 Built-in Blue LED ON/OFF!
 *   4. Built-in Pin D4 Touch Sensor + PWM Dimmer + Dual-Core Chip Monitor
 * ============================================================================
 */

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <WebServer.h>
#include <Preferences.h>
#include <ESPmDNS.h>

const char* AP_SSID = "SinagGrid-ESP32-Lab";
const char* AP_PASS = "12345678";

const char* DEVICE_CODE = "SG-HOUSE-01";
const char* DEVICE_KEY  = "sinaggrid_dev_esp32_key_2026";

const int LED_PIN   = 2;
const int TOUCH_PIN = 4;
const int BOOT_BTN  = 0;   // Built-in physical BOOT button on every ESP32!

WebServer server(80);
Preferences prefs;

// Saved configuration (persisted in ESP32 NVS Flash)
String savedSsid   = "";
String savedPass   = "";
String savedApiUrl = "http://192.168.0.22:4001/api/v1";
bool   cloudSyncOn = true;

// Runtime state
int  ledBrightness   = 255;
bool ledPower        = true;
bool brownoutToggle  = false;
int  lastTouchVal    = 0;
String lastCloudMsg  = "Ready (tap Save & Connect Wi-Fi)";
int  lastHttpCode    = 0;
unsigned long lastSyncMs   = 0;
unsigned long lastBtnMs    = 0;
unsigned long lastPortalMs = 0; // Pauses background cloud sync briefly while you use 192.168.4.1!

void applyLed() {
  int pwm = ledPower ? ledBrightness : 0;
  analogWrite(LED_PIN, pwm);
}

void connectHomeWifi() {
  if (savedSsid.length() == 0) return;
  WiFi.disconnect(false);
  WiFi.begin(savedSsid.c_str(), savedPass.c_str());
  lastCloudMsg = "Connecting to " + savedSsid + "...";
}

// Lightweight JSON boolean parser for Tier 2 desiredState from SinagGrid API response
void parseZonesFromResponse(const String& body) {
  int idx = body.indexOf("\"priorityTier\":2");
  if (idx < 0) return;
  int stateIdx = body.indexOf("\"desiredState\":", idx);
  if (stateIdx < 0) return;
  String sub = body.substring(stateIdx + 15, stateIdx + 22);
  if (sub.startsWith("true")) {
    ledPower = true;
    if (ledBrightness < 20) ledBrightness = 255;
    applyLed();
  } else if (sub.startsWith("false")) {
    ledPower = false;
    applyLed();
  }
}

void syncWithSinagGridCloud() {
  if (!cloudSyncOn || WiFi.status() != WL_CONNECTED || savedApiUrl.length() < 8) return;

  String url = savedApiUrl;
  while (url.endsWith("/")) url.remove(url.length() - 1);
  url += "/iot/telemetry";

  // Press physical BOOT button (GPIO 0) to toggle Sunny (86%) <-> Typhoon Brownout (32%)!
  lastTouchVal = touchRead(TOUCH_PIN);
  bool fingerTouch = (lastTouchVal > 0 && lastTouchVal < 35);
  bool isBrownout = brownoutToggle || fingerTouch;
  float simSoc = isBrownout ? 32.0f : 86.0f;
  float simSolarV = isBrownout ? 1.50f : 5.75f;
  float simSolarA = isBrownout ? 0.08f : 0.96f;

  String payload = "{";
  payload += "\"solarVoltageV\":" + String(simSolarV, 2) + ",";
  payload += "\"solarCurrentA\":" + String(simSolarA, 2) + ",";
  payload += "\"loadVoltageV\":5.00,";
  payload += "\"loadCurrentA\":" + String(isBrownout ? 0.24f : 0.68f, 2) + ",";
  payload += "\"batteryVoltageV\":" + String(isBrownout ? 3.55f : 4.10f, 2) + ",";
  payload += "\"batterySocPct\":" + String(simSoc, 1) + ",";
  payload += "\"tempCelsius\":33.2,";
  payload += "\"ldrLightPct\":" + String(isBrownout ? 14 : 90);
  payload += "}";

  HTTPClient http;
  WiFiClientSecure secureClient;
  WiFiClient plainClient;

  bool begun = false;
  if (url.startsWith("https://")) {
    secureClient.setInsecure(); // Works with Render / Cloudflare HTTPS certificates cleanly
    begun = http.begin(secureClient, url);
  } else {
    begun = http.begin(plainClient, url);
  }

  if (!begun) {
    lastCloudMsg = "Invalid API URL";
    return;
  }

  http.setTimeout(2000);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-code", DEVICE_CODE);
  http.addHeader("x-device-key", DEVICE_KEY);

  int code = http.POST(payload);
  lastHttpCode = code;
  if (code == 201 || code == 200) {
    String resp = http.getString();
    parseZonesFromResponse(resp);
    lastCloudMsg = "SYNCED OK (HTTP " + String(code) + ")";
  } else if (code > 0) {
    lastCloudMsg = "Server HTTP " + String(code);
  } else {
    lastCloudMsg = "Cannot reach server (" + http.errorToString(code) + ")";
  }
  http.end();
}

const char INDEX_HTML[] PROGMEM = R"rawliteral(
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>ESP32 Cloud & Dual-Mode Lab</title>
  <style>
    * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 0; background: #EDF5EF; color: #051F20; padding: 16px; }
    .wrap { max-width: 460px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
    .hdr { background: #0B2B26; color: #DAF1DE; padding: 16px 18px; border-radius: 16px; display: flex; justify-content: space-between; align-items: center; }
    .hdr h1 { margin: 0; font-size: 15px; }
    .badge { background: #235347; color: #DAF1DE; font-family: monospace; font-size: 10px; padding: 4px 8px; border-radius: 6px; }
    .card { background: #fff; border: 1px solid #8EB69B; border-radius: 16px; padding: 16px; }
    .title { font-size: 13px; font-weight: 700; margin: 0 0 6px 0; color: #051F20; }
    .sub { font-size: 11.5px; color: #235347; margin: 0 0 12px 0; line-height: 1.45; }
    label { display: block; font-size: 11px; font-weight: 600; color: #163832; margin: 8px 0 4px; }
    input[type=text], input[type=password] { width: 100%; padding: 9px 11px; border-radius: 9px; border: 1px solid #8EB69B; font-size: 13px; background: #F6FAF7; color: #051F20; }
    .row { display: flex; gap: 8px; margin-top: 10px; }
    button { flex: 1; border: none; border-radius: 10px; padding: 10px; font-weight: 700; font-size: 12.5px; cursor: pointer; }
    .btn-dark { background: #0B2B26; color: #DAF1DE; }
    .btn-light { background: #F4FAF5; color: #051F20; border: 1px solid #8EB69B; }
    input[type=range] { width: 100%; accent-color: #235347; margin-top: 8px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-family: monospace; font-size: 11.5px; }
    .stat { background: #F6FAF7; border: 1px solid #D4E6D9; border-radius: 10px; padding: 9px; }
    .stat span { display: block; font-size: 9.5px; color: #235347; }
    .stat strong { font-size: 12.5px; color: #051F20; word-break: break-all; }
    .pill { display: inline-block; padding: 5px 10px; border-radius: 8px; font-family: monospace; font-size: 11px; font-weight: 700; background: #DAF1DE; color: #051F20; width: 100%; text-align: center; margin-top: 8px; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="hdr">
      <h1>ESP32 Cloud Remote Lab</h1>
      <span class="badge" id="wifiBadge">AP+STA</span>
    </div>

    <!-- 1. Home Wi-Fi & Cloud Server Config (Saved in NVS Flash!) -->
    <div class="card">
      <p class="title">1. Home Wi-Fi &amp; Cloud Setup (Saved in Flash)</p>
      <p class="sub">Ilagay ang <b>2.4 GHz Home Wi-Fi</b> mo at SinagGrid API URL. Kahit hugutin ang USB, naka-save na ito sa ESP32!</p>
      <label>Home Wi-Fi Name (SSID — 2.4 GHz)</label>
      <input id="ssid" type="text" placeholder="e.g. PLDT_Home_2.4G" />
      <label>Home Wi-Fi Password</label>
      <input id="pass" type="password" placeholder="Wi-Fi Password" />
      <label>SinagGrid API URL (Local PC or Live Render HTTPS)</label>
      <input id="apiUrl" type="text" placeholder="https://sinaggrid-ph.onrender.com/api/v1" />
      <div class="row">
        <button class="btn-dark" onclick="saveConfig()">Save &amp; Connect</button>
        <button class="btn-light" onclick="useRenderUrl()">Use Render Cloud</button>
      </div>
      <div class="pill" id="cloudStatus">Checking connection...</div>
    </div>

    <!-- 2. Local + Cloud LED Control -->
    <div class="card">
      <p class="title">2. Blue LED (GPIO 2) · Synced with Tier 2 Relay</p>
      <p class="sub">Pag naka-sync sa SinagGrid Cloud, gagana ang ON/OFF kahit nasa malayo ka at naka-Mobile Data!</p>
      <div class="row">
        <button class="btn-dark" onclick="setLed(1)">LED ON</button>
        <button class="btn-light" onclick="setLed(0)">LED OFF</button>
      </div>
      <div style="margin-top:10px;font-size:12px;display:flex;justify-content:space-between;">
        <span>PWM Brightness</span>
        <strong id="pct" style="font-family:monospace">100%</strong>
      </div>
      <input id="slider" type="range" min="0" max="255" value="255" oninput="setPwm(this.value)" />
    </div>

    <!-- 3. Live Dual-Mode Status -->
    <div class="card">
      <p class="title">3. Live ESP32 Telemetry &amp; Touch (Pin D4)</p>
      <div class="grid">
        <div class="stat"><span>HOME WI-FI IP</span><strong id="staIp">--</strong></div>
        <div class="stat"><span>SIGNAL (RSSI)</span><strong id="rssi">--</strong></div>
        <div class="stat"><span>PIN D4 TOUCH</span><strong id="touch">--</strong></div>
        <div class="stat"><span>FREE RAM / UP</span><strong id="ram">--</strong></div>
      </div>
    </div>
  </div>

  <script>
    let cfgLoaded = false;
    const useRenderUrl = () => {
      document.getElementById('apiUrl').value = 'https://sinaggrid-ph.onrender.com/api/v1';
      saveConfig();
    };
    const saveConfig = async () => {
      const ssid = document.getElementById('ssid').value.trim();
      const pass = document.getElementById('pass').value;
      const apiUrl = document.getElementById('apiUrl').value.trim();
      document.getElementById('cloudStatus').textContent = 'Saving to ESP32 Flash & Connecting...';
      await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'ssid=' + encodeURIComponent(ssid) + '&pass=' + encodeURIComponent(pass) + '&apiUrl=' + encodeURIComponent(apiUrl)
      });
      setTimeout(poll, 1500);
    };
    const setLed = async (on) => { await fetch('/api/led?on=' + on); poll(); };
    const setPwm = async (val) => {
      document.getElementById('pct').textContent = Math.round((val / 255) * 100) + '%';
      await fetch('/api/led?pwm=' + val);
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
        document.getElementById('wifiBadge').textContent = d.staConnected ? 'ONLINE' : 'AP ONLY';
        document.getElementById('staIp').textContent = d.staConnected ? d.staIp : 'Not connected';
        document.getElementById('rssi').textContent = d.staConnected ? (d.rssi + ' dBm') : '--';
        document.getElementById('touch').textContent = d.touched ? 'TOUCHED!' : ('Idle (' + d.touchVal + ')');
        document.getElementById('ram').textContent = d.freeRamKb + 'KB / ' + d.uptimeSec + 's';
        document.getElementById('cloudStatus').textContent = d.cloudMsg;
        document.getElementById('slider').value = d.pwm;
        document.getElementById('pct').textContent = Math.round((d.pwm / 255) * 100) + '%';
      } catch (e) {}
    };
    poll();
    setInterval(poll, 1200);
  </script>
</body>
</html>
)rawliteral";

void handleRoot() {
  lastPortalMs = millis();
  server.send_P(200, "text/html", INDEX_HTML);
}

void handleLed() {
  lastPortalMs = millis();
  if (server.hasArg("on")) {
    ledPower = server.arg("on").toInt() == 1;
    if (ledPower && ledBrightness < 15) ledBrightness = 255;
  }
  if (server.hasArg("pwm")) {
    ledBrightness = constrain(server.arg("pwm").toInt(), 0, 255);
    ledPower = (ledBrightness > 0);
  }
  applyLed();
  server.send(200, "application/json", "{\"ok\":true}");
}

void handleSaveConfig() {
  if (server.hasArg("ssid")) savedSsid = server.arg("ssid");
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
  lastTouchVal = touchRead(TOUCH_PIN);
  bool touched = (lastTouchVal > 0 && lastTouchVal < 35);
  bool staConnected = (WiFi.status() == WL_CONNECTED);
  int effectivePwm = ledPower ? ledBrightness : 0;

  String escapedMsg = lastCloudMsg;
  escapedMsg.replace("\"", "'");
  String escapedSsid = savedSsid;
  escapedSsid.replace("\"", "'");
  String escapedUrl = savedApiUrl;
  escapedUrl.replace("\"", "'");

  String json = "{";
  json += "\"staConnected\":" + String(staConnected ? "true" : "false") + ",";
  json += "\"staIp\":\"" + (staConnected ? WiFi.localIP().toString() : String("")) + "\",";
  json += "\"rssi\":" + String(staConnected ? WiFi.RSSI() : 0) + ",";
  json += "\"ssid\":\"" + escapedSsid + "\",";
  json += "\"apiUrl\":\"" + escapedUrl + "\",";
  json += "\"cloudMsg\":\"" + escapedMsg + "\",";
  json += "\"freeRamKb\":" + String(ESP.getFreeHeap() / 1024) + ",";
  json += "\"uptimeSec\":" + String(millis() / 1000) + ",";
  json += "\"pwm\":" + String(effectivePwm) + ",";
  json += "\"touchVal\":" + String(lastTouchVal) + ",";
  json += "\"touched\":" + String(touched ? "true" : "false");
  json += "}";
  server.send(200, "application/json", json);
}

void setup() {
  Serial.begin(115200);
  pinMode(BOOT_BTN, INPUT_PULLUP);
  for (int i = 0; i < 3; i++) {
    analogWrite(LED_PIN, 255); delay(120);
    analogWrite(LED_PIN, 0);   delay(120);
  }
  ledBrightness = 255;
  ledPower = true;
  applyLed();

  // Load saved Home Wi-Fi & Cloud API URL from NVS Flash!
  prefs.begin("sinaggrid", true);
  savedSsid   = prefs.getString("ssid", "");
  savedPass   = prefs.getString("pass", "");
  savedApiUrl = prefs.getString("apiUrl", "http://192.168.0.22:4001/api/v1");
  prefs.end();

  // Dual-Mode: Always keep local AP up + connect to Home Wi-Fi router!
  WiFi.mode(WIFI_AP_STA);
  WiFi.softAP(AP_SSID, AP_PASS);
  connectHomeWifi();

  server.on("/", handleRoot);
  server.on("/api/led", handleLed);
  server.on("/api/config", HTTP_POST, handleSaveConfig);
  server.on("/api/status", handleStatus);
  server.onNotFound(handleRoot);
  server.begin();
  MDNS.begin("sinaggrid");
}

void loop() {
  server.handleClient();

  // Single click on physical BOOT button (GPIO 0) toggles Sunny <-> Brownout and syncs IMMEDIATELY!
  if (digitalRead(BOOT_BTN) == LOW && millis() - lastBtnMs > 450) {
    lastBtnMs = millis();
    brownoutToggle = !brownoutToggle;
    lastCloudMsg = brownoutToggle ? "BOOT BTN -> BROWNOUT (32%)" : "BOOT BTN -> SUNNY (86%)";
    lastSyncMs = millis();
    syncWithSinagGridCloud();
  }

  // Sync every 5 seconds — paused for 8s while user actively opens 192.168.4.1 so AP stays instant!
  bool portalIdle = (lastPortalMs == 0) || (millis() - lastPortalMs > 8000);
  if (portalIdle && millis() - lastSyncMs >= 5000) {
    lastSyncMs = millis();
    syncWithSinagGridCloud();
  }
}
