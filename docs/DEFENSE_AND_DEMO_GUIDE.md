# SinagGrid PH — Capstone Defense Script, Test Matrix & Panelist Q&A Kit

Everything you need to run a **calm, impressive, bug-free Capstone Defense** in front of instructors and panelists.

---

## 1. Pre-Defense Preparation Checklist (Night Before Defense)

- [ ] **Verify Live Cloud URL:** Open `https://sinaggrid-ph.onrender.com` 10 minutes before your slot (Render free tier wakes up in ~45 seconds after sleep — wake it up BEFORE the panel watches!).
- [ ] **Prepare Local Offline Fallback (CRITICAL):** Run `npm run dev` on your laptop (`http://localhost:5174`) before walking in. Because SinagGrid PH uses local **PGlite**, your entire system works **100% offline** even if school Wi-Fi dies!
- [ ] **Install the App on Both Laptop & Phone:** Click **Install App** so you can show it running as a real fullscreen standalone Desktop App AND Mobile App during your demo.
- [ ] **Run Automated Proof:** Run `npm run verify` once so you can show `0 TypeScript errors`, `7/7 Vitest tests passed`, and a clean production build live in VS Code if a panelist asks to inspect code quality.
- [ ] **Backup Screen Recording:** Record a 2-minute clean walkthrough video on your laptop as a last-resort safety net.
- [ ] **Assign a Note-Taker:** If presenting as a team, one member writes down every panelist comment for the official **Panel Revision Sheet**.

---

## 2. Exact 5-Minute Live Defense Demo Script

1. **Minute 0:00 – 0:45 — Auth, Multi-Project & Installable App**
   - Show the **Installable App** icon launching fullscreen (no browser bar!).
   - Highlight **Real Sign Up**, **Continue with Google (OAuth 2.0)**, and click **Demo Sandbox → Admin** to sign in.
   - Open the **Project Switcher** in the top bar to explain: *"One account can manage multiple completely isolated microgrid projects — Project A can never see or control Project B's ESP32 devices."*
2. **Minute 0:45 – 2:00 — Live Map, Solar House Digital Twin & 2.4" TFT HUD**
   - Show the **Natural Earth 48-island Philippines Live Map** locked accurately to **Tacloban City, Leyte** (mention the 15 km ISP accuracy guard).
   - Switch to **Solar House** view → click Room 2 directly to toggle the live relay on/off.
   - Switch to **2.4" TFT HUD** → show the `320×240` Landscape mirror synchronized with the ESP32 hardware.
3. **Minute 2:00 – 3:15 — Autonomous Brownout Load-Shedding & Typhoon Weather Guard**
   - Open **Simulate → Brownout 32% (Critical)** → point out how **Tier 3 (Porch)** and **Tier 2 (Fan)** automatically shed while **Tier 1 (Emergency Light & Wi-Fi)** stays protected, extending battery runtime (`+runtime bonus %`).
   - Open **Weather Guard** tab → show live **Open-Meteo** 12-hour forecast for Leyte → toggle **Typhoon Simulation** → click **Apply Storm Reserve Policy** to proactively raise battery reserve to `25%` before the storm hits!
4. **Minute 3:15 – 4:15 — Fleet Provisioning, Key Rotation & Signed ESG PDF Report**
   - Open **Fleet & Security** tab → show multi-site fleet (`SG-HOUSE-01` + `SG-CORP-02`).
   - Click **Executive PDF Report** → show the printable boardroom report with **PH DOE `0.7122 kg CO₂e/kWh`** carbon savings and its **SHA-256 integrity hash**.
   - Show **Team Directory** and the **Immutable Audit Log** recording every action.
5. **Minute 4:15 – 5:00 — Security Proof (RBAC Trap Proof!)**
   - Sign out → sign in as **Viewer** (`viewer@sinaggrid.ph`) → show **READ-ONLY** mode where relay controls and admin actions are blocked both in the UI and on the API (`403 Forbidden`).

---

## 3. Automated Test Traceability Matrix (`apps/api/tests/sinaggrid.test.ts`)

| Test ID | Automated Test Scenario | Verified Result |
| --- | --- | --- |
| **TC-01** | ESP32 telemetry rejected (`401`) on invalid `X-Device-Key`, accepted (`201`) with valid SHA-256 key | **PASSED** |
| **TC-02** | Brownout (`32%` SoC) auto-sheds Tier 2 & Tier 3 while preserving Tier 1; hysteresis holds Tier 2 OFF at `45%` SoC (`< 50%` restore) | **PASSED** |
| **TC-03** | LittleFS offline burst buffer syncs multiple readings cleanly via `/api/v1/iot/sync-batch` | **PASSED** |
| **TC-04** | Typhoon Weather Guard computes Storm Reserve (`55%` / `80%` / `25%`), updates DB, raises alert, and queues `WEATHER_POLICY_SYNC` for ESP32 | **PASSED** |
| **TC-05** | RBAC enforces `401` (unauth) and `403` (`VIEWER` write / `OPERATOR` admin); `ADMIN` provisions site, tests & rotates key, signs `SHA-256` ESG report, logs audit trail | **PASSED** |
| **TC-06** | Real Sign Up creates isolated workspace + starter ESP32 key; strict `403` blocks cross-workspace access; 1 account creates & switches between 2 isolated projects | **PASSED** |
| **TC-07** | Google OAuth provider metadata exposed cleanly; new Google account provisions isolated workspace once and links cleanly on repeat sign-in without duplicates | **PASSED** |

---

## 4. Top 15 Philippine Capstone Panelist Questions & Confident Answers

1. **"What real problem in the Philippines does your system solve?"**
   - *Answer:* Frequent typhoons and brownouts in regions like Eastern Visayas (Leyte) drain home solar batteries rapidly when non-essential loads stay on. SinagGrid PH automates 3-tier priority load-shedding and prepares battery reserves *before* typhoons arrive using live 12-hour weather intelligence.
2. **"How is this different from ordinary smart plugs or standard solar inverter apps?"**
   - *Answer:* Ordinary smart plugs only do manual on/off over Wi-Fi and fail when internet drops. SinagGrid PH runs deterministic load-shedding with hysteresis on the edge, buffers data offline in ESP32 LittleFS flash, integrates Philippine typhoon forecasting, and scales to multi-project enterprise fleets with signed ESG reports.
3. **"What happens if the internet or Wi-Fi goes down during a typhoon?"**
   - *Answer:* The ESP32 continues autonomous 3-tier load-shedding locally using its voltage/temperature sensors, buffers readings into LittleFS flash memory, and automatically uploads them via `/api/v1/iot/sync-batch` once connectivity returns.
4. **"How do you prevent relays from clicking on and off rapidly when battery voltage fluctuates?"**
   - *Answer:* We implemented a **10% hysteresis deadband** (anti-chatter algorithm). For example, Tier 2 sheds below `40%` SoC and does not turn back on until the battery recovers above `50%` SoC.
5. **"How do you secure user passwords and sessions?"**
   - *Answer:* Passwords are salted and hashed using Node's native `scrypt` with timing-safe verification. Sessions use signed JWTs stored in `HttpOnly`, `SameSite=Lax`, `Secure` cookies so client-side JavaScript cannot steal tokens.
6. **"What if someone tries to hack your API by sending fake sensor data or accessing another project's ESP32?"**
   - *Answer:* Every ESP32 authenticates via a cryptographic `sg_live_...` key stored only as a `SHA-256` hash (with 1-click key rotation). Every dashboard & control route checks both the user's RBAC role (`403`) and strict workspace ownership (`assertDeviceInWorkspace`), proven by automated tests TC-01, TC-05, and TC-06.
7. **"How do you prevent SQL Injection and invalid inputs?"**
   - *Answer:* Every database query uses parameterized PostgreSQL placeholders (`$1, $2`)—zero string concatenation—and every request body is strictly validated by **Zod** schemas before touching the database.
8. **"What SDLC model did you follow?"**
   - *Answer:* **Agile Iterative Prototyping**, allowing us to validate hardware wiring, load-shedding logic, UI/UX ergonomics, weather API integration, and security hardening across incremental tested releases.
9. **"Where is your database hosted, and what if the cloud server crashes right now?"**
   - *Answer:* Cloud production runs on **Render** backed by managed **Neon PostgreSQL 16 (Singapore region)** with automatic SSL and point-in-time recovery. Locally, our dual-driver database client seamlessly runs embedded **PGlite** so we have an instant offline fallback.
10. **"How did you compute the CO₂ savings in your Executive Report?"**
    - *Answer:* We apply the **Philippine Department of Energy (DOE)** Luzon-Visayas grid emission reference factor (`0.7122 kg CO₂e per kWh`) multiplied by harvested solar kWh, and sign the report payload with a `SHA-256` integrity hash.
11. **"Why did you build a PWA instead of a separate Android-only app?"**
    - *Answer:* A PWA gives 1-click native installation on **Windows Desktop, Android, and iPhone** from one single TypeScript codebase with zero app store fees and instant auto-updates—while staying 100% ready to wrap into `.apk` (Capacitor) or `.exe` (Tauri) in Phase 2.
12. **"What happens if a VIEWER tries to turn off a relay using Postman or curl?"**
    - *Answer:* Even if they bypass the UI, our Express backend middleware (`requireRole('ADMIN', 'OPERATOR')`) rejects the request with `HTTP 403 FORBIDDEN_ROLE`. This is continuously verified in automated test TC-05.
13. **"Why are there multiple workspaces under one account?"**
    - *Answer:* Real microgrid installers or LGUs manage multiple separate sites or clients. Our `workspaces` + `workspace_members` schema gives each project isolated devices, alerts, team roles, and audit logs under one clean login.
14. **"How do you protect the ESP32 from getting burned by a 12V solar panel?"**
    - *Answer:* ESP32 ADC1 pins are capped at 3.3V, so all solar and battery voltage readings pass through calibrated voltage dividers, and tabletop prototype relays drive safe low-voltage DC loads rather than exposed 220V mains.
15. **"What are your recommendations for future enhancements (Chapter 5)?"**
    - *Answer:* (1) Native WebPush notifications for real-time typhoon/brownout mobile alerts, (2) Over-the-Air (OTA) ESP32 firmware updates, (3) MPPT charge controller Modbus/RS485 integration for commercial kW inverters, and (4) Capacitor `.apk` / Tauri `.exe` store packages.
