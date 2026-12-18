# SinagGrid PH: Autonomous Smart Solar Microgrid with 3-Tier Priority Load-Shedding and Typhoon-Aware Weather Intelligence

> **Manuscript Preparation Note:** Replace bracketed placeholders such as `[Author Names]`, `[Institution Name]`, `[Course / Degree]`, `[Adviser Name]`, and `[Month Year]` with your group's official academic details before exporting to Word/PDF.

---

## Title Page Template

- **Title:** SinagGrid PH: Autonomous Smart Solar Microgrid with 3-Tier Priority Load-Shedding and Typhoon-Aware Weather Intelligence
- **Proponents:** `[Author 1]`, `[Author 2]`, `[Author 3]`
- **Degree Program:** `[Bachelor of Science in Information Technology / Computer Engineering]`
- **Institution:** `[Name of College / University]`
- **Capstone Adviser:** `[Name of Adviser]`
- **Date:** `[Month Year]`

---

## Abstract

Unplanned power interruptions and severe tropical weather remain persistent infrastructure challenges across regional Philippine communities, particularly in Eastern Visayas (Region VIII). Households and small facilities that rely on standalone solar-battery setups often lose critical power prematurely because non-essential appliances continue drawing energy alongside essential loads when battery reserves decline. Existing off-the-shelf smart plugs depend heavily on uninterrupted internet access and manual switching, offering limited protection during prolonged brownouts or connectivity blackouts.

This study presents **SinagGrid PH**, an integrated hardware-and-software microgrid management system combining an **ESP32 DevKit v1** edge controller, a **2.4-inch ILI9341 TFT** local status display, a **2-channel optocoupler relay module**, and an installable **Progressive Web Application (PWA)** backed by **Node.js, Express, TypeScript, React 19, and PostgreSQL 16** (with embedded **PGlite** for offline local operation). The system implements a deterministic three-tier priority load-shedding engine (Tier 1 Critical Always-ON Bus, Tier 2 Essential Loads, and Tier 3 Comfort Loads) with a 10% hysteresis deadband and automatic thermal cutoff at `>= 46°C`. When internet connectivity is lost, the ESP32 continues autonomous relay protection locally and buffers telemetry in LittleFS flash memory for batch synchronization (`/api/v1/iot/sync-batch`) upon reconnection. In addition, a weather-intelligence module fetches 12-hour forecasts from Open-Meteo (`Asia/Manila`) to recommend and apply proactive Storm Reserve battery thresholds before severe rain or storm conditions arrive.

Verification through automated integration testing (`Vitest + Supertest`, 9/9 passing), TypeScript static analysis, and hardware-simulation scenarios confirmed accurate load-shedding transitions, anti-chatter hysteresis retention, offline burst synchronization, multi-workspace isolation, role-based access control (`ADMIN`, `OPERATOR`, `VIEWER`), and tamper-evident (`SHA-256`) executive reporting.

**Keywords:** *Solar Microgrid, Priority Load-Shedding, Hysteresis Control, ESP32, Weather Intelligence, Progressive Web App, Role-Based Access Control*

---

## Chapter 1: Introduction

### 1.1 Background of the Study
Reliable electricity is essential for household safety, communications, remote work, and local continuity during severe weather events. In typhoon-prone regions of the Philippines such as Leyte and Samar, distribution lines frequently experience prolonged outages during storms and peak grid faults. While small-scale photovoltaic (PV) and battery backup systems have become more accessible, most entry-level installations operate without automated load prioritization. As a result, comfort appliances—such as exterior lighting or secondary fans—can deplete battery storage within hours, leaving critical loads such as emergency lighting and network routers unpowered overnight.

Commercial hybrid inverters and industrial energy management systems address some of these gaps, but their cost and proprietary cloud dependencies put them out of reach for residential users, schools, and small barangay facilities. There is a clear need for an affordable, open-architecture microgrid controller that combines edge autonomy, proactive weather awareness, and clear operational visibility.

### 1.2 Statement of the Problem
Specifically, this project sought to address the following problems:
1. **Unprioritized Battery Drain:** Conventional small solar installations lack automated tiered load-shedding, causing non-essential appliances to exhaust battery reserves needed for critical devices during outages.
2. **Relay Chatter and Thermal Risk:** Naive voltage thresholds cause relays to switch on and off repeatedly during minor battery voltage fluctuations, while high enclosure temperatures (`>= 46°C`) accelerate battery degradation.
3. **Lack of Weather-Aware Preparation:** Standard solar controllers react only after battery voltage drops rather than adjusting reserve policies ahead of forecasted heavy cloud cover or typhoon conditions.
4. **Connectivity Dependency and Multi-Site Management:** Many IoT energy dashboards stop logging or managing devices when Wi-Fi fails, and lack strict tenant isolation when installers or local administrators oversee multiple sites.

### 1.3 Objectives of the Study

#### General Objective
To design, develop, and evaluate **SinagGrid PH**, an autonomous smart solar microgrid controller and web-based monitoring platform featuring three-tier priority load-shedding, offline edge buffering, typhoon-aware weather policy synchronization, and multi-workspace fleet security.

#### Specific Objectives
1. To develop an ESP32-based hardware controller equipped with voltage/temperature sensing, a two-channel relay driver, a local `320×240` ILI9341 TFT status display, and LittleFS offline telemetry buffering.
2. To implement a deterministic three-tier priority load-shedding engine with a `10%` hysteresis deadband and `>= 46°C` thermal protection across both edge firmware and cloud backend services.
3. To integrate live 12-hour Philippine weather forecasting (`Open-Meteo`) capable of recommending and applying proactive Storm Reserve settings (`25%` reserve SoC and adjusted shed thresholds).
4. To build a responsive installable PWA dashboard with an interactive Philippine grid map, clickable solar house twin, live telemetry charts, and printable `SHA-256`-verified ESG reports using the Philippine DOE grid emission factor (`0.7122 kg CO₂e/kWh`).
5. To enforce security controls including salted `scrypt` password hashing, `HttpOnly` JWT session cookies, Google OAuth 2.0, WebAuthn passkeys, three-role RBAC, strict workspace isolation, and immutable audit logging.

### 1.4 Scope and Delimitations
- **Hardware Scope:** Designed around an ESP32 DevKit v1 microcontroller, resistor voltage dividers (`ADC1` pins), an LDR irradiance sensor, a DHT11/DHT22 temperature sensor, a 2-channel optocoupler relay module, and a `2.4"` SPI TFT display (`ILI9341`). For classroom and laboratory safety, physical relay prototypes drive low-voltage DC loads (`5V–12V`) rather than exposed `220V` AC mains.
- **Software Scope:** Covers the React 19 + TypeScript PWA frontend, Express + TypeScript REST API, PostgreSQL 16 cloud persistence (`Neon`), and embedded `PGlite` local offline database.
- **Delimitations:** The system uses open-source weather forecasts (`Open-Meteo`) for advisory reserve tuning rather than proprietary satellite feeds. Energy savings and avoided CO₂ estimates are computed from measured/simulated solar harvest (`kWh`), configured tariff (`₱/kWh`), and the Philippine DOE Luzon-Visayas reference factor (`0.7122 kg CO₂e/kWh`).

### 1.5 Significance of the Study
- **Off-Grid and Brownout-Prone Households:** Extends critical backup runtime during outages without manual breaker switching.
- **LGUs, Schools, and Microgrid Installers:** Provides isolated multi-project workspaces, device API key lifecycle management, and auditable ESG/resilience reports.
- **Future Researchers and Students:** Offers a documented, modular TypeScript and C++ reference architecture for edge-cloud energy management.

---

## Chapter 2: Review of Related Literature and Studies

### 2.1 Solar Microgrids and Priority Load-Shedding
Decentralized solar microgrids improve energy resilience in island and rural grids by decoupling critical local loads from utility distribution faults. Prior studies on demand-side management show that dividing loads into critical, essential, and deferrable tiers significantly extends autonomy hours during low-irradiance periods compared to binary whole-house cutoffs.

### 2.2 Hysteresis Control and Edge Autonomy
Direct threshold switching often suffers from relay chatter caused by voltage sag under load and immediate voltage recovery once disconnected. Control engineering literature addresses this through dual-threshold hysteresis bands (separate cut-off and restoration points), reducing mechanical wear on relay contacts and stabilizing connected electronics.

### 2.3 Weather-Informed Energy Reserve Scheduling
Forecast-assisted battery management adjusts state-of-charge (SoC) reserves ahead of low-solar intervals. By pairing short-horizon (12-hour) precipitation and solar radiation forecasts with automatic reserve adjustments, small battery systems retain higher usable capacity prior to typhoon landfall.

### 2.4 Synthesis
Existing consumer smart plugs lack autonomous offline control and hysteresis protection, whereas industrial SCADA systems require costly hardware and specialized licensing. SinagGrid PH bridges this gap by combining low-cost ESP32 edge execution, LittleFS store-and-forward buffering, live weather policy sync, and modern web security standards in a single unified platform.

---

## Chapter 3: Methodology

### 3.1 Software Development Methodology
The project followed an **Agile Iterative Prototyping** approach divided into five incremental cycles:
1. **Cycle 1 — Core Schema & Load-Shedding Engine:** PostgreSQL migrations, hysteresis state machine, and runtime estimator.
2. **Cycle 2 — ESP32 Firmware & Edge Resilience:** ADC1 voltage sensing, SPI TFT HUD, relay control, and LittleFS offline batch queue.
3. **Cycle 3 — Web Command Console & Visualizations:** Natural Earth Philippine map, interactive solar house digital twin, power charts, and PWA service worker.
4. **Cycle 4 — Weather Intelligence & Enterprise RBAC:** Open-Meteo integration, multi-workspace isolation, key rotation, audit logs, and signed ESG reports.
5. **Cycle 5 — Security Hardening & Automated Testing:** Rate limiting, Helmet CSP, WebAuthn replay protection, Google OAuth verification, and Vitest integration suite.

### 3.2 System Architecture & Data Flow
The system is organized into four layers (detailed diagram in `docs/ARCHITECTURE_AND_ERD.md`):
1. **Edge Layer (`firmware/`):** ESP32 reads PV/battery voltages (`GPIO 34/35`), ambient light (`GPIO 32`), and temperature (`GPIO 33`), updates the `320×240` TFT HUD, drives Relays 1 & 2 (`GPIO 26/27`), and posts JSON telemetry via `X-Device-Code` and `X-Device-Key` headers.
2. **Backend API Layer (`apps/api/`):** Express + TypeScript service validating inputs with Zod, enforcing `scrypt` / JWT / OAuth / Passkey authentication, running load-shedding evaluation, and writing audit records.
3. **Persistence Layer:** Normalized 9-table PostgreSQL 16 schema managed via ordered SQL migrations (`001` through `009`), running on `Neon` in production or embedded `PGlite` locally.
4. **Client Layer (`apps/web/`):** React 19 + Vite + Tailwind CSS v4 installable PWA with responsive desktop and mobile bottom-bar navigation.

### 3.3 Priority Load-Shedding & Thermal Policy
| Tier | Zone | Hardware Pin | Default Auto-OFF | Default Auto-ON | Behavior |
| --- | --- | --- | --- | --- | --- |
| **Tier 1** | Critical Bus | Protected Bus | `15%` (Reserve floor) | `25%` | Emergency light, router, security core remain protected |
| **Tier 2** | Essential Zone | `GPIO 26` (Relay 1) | `< 40%` SoC | `>= 50%` SoC | Sheds during brownout reserve; `10%` hysteresis prevents chatter |
| **Tier 3** | Comfort Zone | `GPIO 27` (Relay 2) | `< 65%` SoC | `>= 75%` SoC | First zone shed during cloudy/evening discharge |
| **Thermal** | Overheat Guard | `GPIO 33` (DHT) | `>= 46°C` | `< 43°C` | Forces non-critical relay shedding and triggers critical alert |

### 3.4 Prototype Bill of Materials (BOM — Reference Estimate)
| Qty | Component | Purpose | Est. Cost (PHP) |
| --- | --- | --- | --- |
| 1 | ESP32 DevKit v1 (30/38-pin) | Main Wi-Fi microcontroller & edge logic | ₱280 – ₱380 |
| 1 | 2.4" SPI TFT Display (`ILI9341` `240×320`) | Local 3-screen color telemetry HUD | ₱350 – ₱480 |
| 1 | 2-Channel 5V Optocoupler Relay Module | Switches Tier 2 and Tier 3 DC loads | ₱95 – ₱140 |
| 1 | Mini 5V–6V Solar Panel + TP4056 + 18650 Cell | Tabletop PV generation & battery storage | ₱300 – ₱450 |
| 1 | DHT11 / DHT22 Temperature Sensor | Battery thermal monitoring (`>= 46°C`) | ₱75 – ₱180 |
| 1 | LDR Photoresistor Module + Resistors (`10kΩ`) | Shading detection & ADC1 voltage dividers | ₱60 – ₱100 |
| 1 | Active Buzzer + Tactile Push Button + Jumpers | Audible alarm, screen cycle button, wiring | ₱120 – ₱180 |
| **Total** | **Complete Tabletop Hardware Prototype** | *(Software stack uses 100% open-source tools)* | **~₱1,280 – ₱1,910** |

---

## Chapter 4: Results and Discussion

### 4.1 Implemented System Capabilities
- **Autonomous Edge & Cloud Dashboard:** Real-time telemetry overview displaying battery SoC sparkline, active relay states, brownout runtime bonus (`%`), Philippine regional map (`48` islands via Natural Earth geometry), interactive Solar House digital twin, and `320×240` TFT simulator.
- **Typhoon-Aware Weather Guard:** Fetches 12-hour forecast data (`Asia/Manila`) and enables one-click **Storm Reserve Policy** synchronization to both database settings and the ESP32 command queue.
- **Multi-Project Fleet & Executive Reporting:** Supports isolated workspaces, one-time `SHA-256` hashed device keys with instant rotation, immutable audit logs, and printable boardroom ESG PDF reports.

### 4.2 Automated Integration Test Results
Automated verification (`apps/api/tests/sinaggrid.test.ts`) was executed using Vitest and Supertest against an isolated database instance:

| Test ID | Verification Scope | Expected Outcome | Status |
| --- | --- | --- | --- |
| **TC-01** | Device key authentication | Reject invalid key (`401`); accept valid `SHA-256` key (`201`) | **Passed** |
| **TC-02** | Load-shedding & hysteresis | `32%` SoC sheds Tier 2 & 3 while holding Tier 1; `45%` holds Tier 2 OFF | **Passed** |
| **TC-03** | LittleFS offline burst sync | `/api/v1/iot/sync-batch` ingests buffered offline readings cleanly | **Passed** |
| **TC-04** | Typhoon Weather Guard | Computes Storm Reserve, updates DB, and queues `WEATHER_POLICY_SYNC` | **Passed** |
| **TC-05** | RBAC, key rotation & ESG PDF | Enforces `401`/`403`, rotates keys, and signs `SHA-256` ESG report | **Passed** |
| **TC-06** | Multi-workspace isolation | Blocks cross-workspace access (`403`) and switches projects safely | **Passed** |
| **TC-07** | Google OAuth & account linking | Provisions isolated workspace once and links repeat logins cleanly | **Passed** |
| **TC-08** | WebAuthn Passkey lifecycle | Verifies replay-protected challenge consumption and biometric login | **Passed** |

### 4.3 ISO/IEC 25010 Software Quality Evaluation
Evaluators may rate the system using a 5-point Likert scale across the eight ISO/IEC 25010 characteristics mapped in `docs/SECURITY_AND_SAFETY.md` (`Functional Suitability`, `Performance Efficiency`, `Compatibility`, `Usability`, `Reliability`, `Security`, `Maintainability`, and `Portability`).

*(Insert your group's actual respondent survey tally table—e.g., IT experts, faculty evaluators, and target household users—once your final evaluation sheets are collected.)*

---

## Chapter 5: Summary, Conclusions, and Recommendations

### 5.1 Summary
SinagGrid PH successfully integrates ESP32 edge control with a secure multi-workspace PWA to protect critical residential and community loads during brownouts and severe weather. Automated testing confirmed reliable three-tier load-shedding with anti-chatter hysteresis, offline burst synchronization, weather-guided battery reserve adjustment, and strict role- and workspace-scoped security.

### 5.2 Conclusions
1. Deterministic three-tier load-shedding paired with a `10%` hysteresis band prevents premature critical-bus depletion and avoids mechanical relay chatter.
2. Combining LittleFS local buffering on the ESP32 with embedded `PGlite` and cloud PostgreSQL ensures continuity even under intermittent connectivity.
3. Enforcing `scrypt`, `HttpOnly` JWT cookies, WebAuthn passkeys, `SHA-256` device keys, and workspace isolation makes the platform suitable for multi-site deployment beyond a single-device prototype.

### 5.3 Recommendations
1. **Push Alerts:** Add WebPush / SMS gateway notifications when critical brownout or thermal events occur.
2. **OTA Firmware Updates:** Implement signed Over-the-Air (OTA) firmware rollouts for deployed ESP32 fleets.
3. **Commercial Inverter Integration:** Add RS485/Modbus RTU telemetry drivers to interface directly with commercial MPPT charge controllers and kW-scale hybrid inverters.
4. **Native Store Packaging:** Package the PWA using Capacitor (`.apk`) or Tauri (`.exe`) if offline OS-level distribution is required by partner LGUs.
