# SinagGrid PH — Software Security, Privacy & Electrical Safety Dossier

Use this checklist when instructors or capstone panelists inspect your **Security Architecture**, **ISO/IEC 25010 Software Quality**, **Philippine Data Privacy compliance**, and **Hardware Electrical Safety**.

---

## 1. Software Security Controls (OWASP Top 10 Alignment)

| Risk / Category | Implemented Protection in SinagGrid PH | Source Reference |
| --- | --- | --- |
| **Broken Access Control (A01)** | Strict 3-role RBAC (`ADMIN`, `OPERATOR`, `VIEWER`) enforced on backend middleware (`401`/`403`) + **strict multi-tenant workspace isolation** (`assertDeviceInWorkspace`, `assertAlertInWorkspace`) preventing any cross-project read/write. | `apps/api/src/middleware/auth.ts`, `apps/api/src/services/enterprise.service.ts` |
| **Cryptographic Failures (A02)** | Passwords hashed with salted `scrypt` (`crypto.scrypt` + `timingSafeEqual`); ESP32 API keys stored strictly as one-way `SHA-256` hashes (plaintext displayed once on creation/rotation). Production fail-closed boot guard blocks dev fallback JWT secrets. | `apps/api/src/utils/crypto.ts`, `apps/api/src/config/env.ts` |
| **Injection (A03)** | 100% parameterized PostgreSQL queries (`$1, $2, ...`) — zero string-concatenated SQL. All request payloads validated via strict **Zod** schemas with min/max numeric bounds. | `apps/api/src/routes/index.ts`, `apps/api/src/services/*.ts` |
| **Session & OAuth Security (A07)** | JWT stored in `HttpOnly`, `SameSite=Lax`, `Secure` (production) cookies (inaccessible to XSS JavaScript). Logout increments the server-side session version to revoke existing JWTs. Google OAuth 2.0 validates cryptographic `state` cookie against CSRF and requires `email_verified === true`. Password accounts are blocked until the same email is verified through Google OAuth. | `apps/api/src/middleware/auth.ts`, `apps/api/src/routes/index.ts` |
| **Passkey Replay Protection** | WebAuthn registration and authentication challenges are stored server-side, expire after 5 minutes, and are atomically consumed before verification so a challenge cannot be replayed. | `apps/api/src/services/passkey.service.ts`, `apps/api/migrations/006_security_hardening.sql` |
| **Security Misconfiguration (A05)** | **Helmet** security headers with strict Content Security Policy (CSP), `x-powered-by` disabled, explicit CORS allowlist, and generic `500` error responses (no stack trace leaks). | `apps/api/src/app.ts`, `apps/api/src/middleware/errorHandler.ts` |
| **DoS / Brute-Force Protection** | Dual-layer **Express Rate Limit**: strict `30 req / 15 min` on `/auth/login` & `/auth/register`, plus `240 req / min` API-wide limiter. | `apps/api/src/routes/index.ts` |
| **Logging & Non-Repudiation (A09)** | Immutable PostgreSQL `audit_logs` table records logins, registrations, workspace creation, device provisioning, key rotations, team changes, and signed ESG reports. Executive PDF reports embed a `SHA-256` integrity fingerprint. | `apps/api/src/services/enterprise.service.ts` |
| **Client-Side Reliability** | React `ErrorBoundary` prevents blank-screen UI crashes; Service Worker (`sw.js`) **never caches `/api/*`** so private user telemetry cannot leak across sessions. | `apps/web/src/components/ErrorBoundary.tsx`, `apps/web/public/sw.js` |

---

## 2. Philippine Data Privacy Readiness (RA 10173 — Data Privacy Act of 2012)

- **Data Minimization:** Collects only essential operational fields (`full_name`, `email`, password hash / Google subject ID, and microgrid site metadata). No sensitive personal IDs, government numbers, or precise personal home GPS coordinates are stored without explicit user action.
- **Transparency & Control:** Geolocation on the Live Map is **strictly opt-in** (never runs silently on mount) and rejects inaccurate `>15 km` laptop ISP IP estimates.
- **Access Segregation:** Workspace isolation ensures Client A can never view Client B's users, electricity consumption patterns, or hardware keys.

---

## 3. ISO/IEC 25010 Software Quality Mapping (For Chapter 4 Evaluation)

| ISO/IEC 25010 Characteristic | How SinagGrid PH Demonstrates It |
| --- | --- |
| **Functional Suitability** | Complete telemetry ingestion, deterministic 3-tier load-shedding, weather policy automation, fleet management, and signed ESG reporting. |
| **Performance Efficiency** | Lightweight Vite bundle (`~121 kB` gzipped), indexed PostgreSQL time-series queries (`idx_telemetry_device_time`), 10-min weather API cache, and PWA app shell caching. |
| **Compatibility** | Runs on Windows Desktop (Chrome/Edge PWA), Android & iOS phones (responsive native bottom-bar PWA), and ESP32 microcontrollers over standard HTTPS JSON. |
| **Usability** | Clean Obsidian Graphite visual hierarchy, bilingual English/Filipino (`EN`/`FIL`) toggle, 1-click Smart Presets (`Normal` / `Typhoon` / `Comfort`), and clickable Solar House digital twin. |
| **Reliability** | Dual DB engine (`Neon PostgreSQL` + local `PGlite` offline fallback), LittleFS ESP32 offline burst sync, Open-Meteo offline weather fallback, and React `ErrorBoundary`. |
| **Security** | `scrypt`, `HttpOnly` JWT, Google OAuth 2.0 CSRF protection, RBAC `401`/`403`, multi-workspace isolation, and `SHA-256` device keys with instant rotation. |
| **Maintainability** | Modular TypeScript monorepo (`apps/api`, `apps/web`), strict `tsc --noEmit`, versioned SQL migrations, and 8 automated Vitest integration tests. |
| **Portability** | 100% open-source, zero proprietary cloud lock-in; clones and runs directly in VS Code (`npm install && npm run dev`) or deploys in 1 click via `render.yaml`. |

---

## 4. Physical Electrical & ESP32 Hardware Safety Rules

When demonstrating physical hardware (ESP32 + Solar Panel + Battery + 2-Channel Relay):

1. **ADC 3.3V Pin Limit (CRITICAL):** ESP32 GPIO pins are strictly **3.3V max**. Never connect a `5V`, `12V`, or `18V` solar panel/battery directly to `GPIO 34` or `GPIO 35` — always step down through a calibrated resistor voltage divider (e.g., `100kΩ / 22kΩ` for up to `18V`).
2. **Use ADC1 Pins Only While Wi-Fi Is Active:** Always keep analog sensors on **ADC1** (`GPIO 32, 33, 34, 35, 36, 39`) — never ADC2, which conflicts with the ESP32 Wi-Fi radio.
3. **Low-Voltage DC Prototype Rule:** For classroom/tabletop defense demos, drive **5V–12V DC LED bulbs / mini fans** through the 2-channel optocoupler relay module — **do not wire exposed 220V AC mains** on an open breadboard without a licensed electrician and enclosed DIN-rail breaker box.
4. **Thermal Overheat Protection (`>= 46°C`):** Firmware and backend both enforce automatic thermal load shedding to protect Li-ion / LiFePO4 cells from overheating.
5. **Hysteresis Anti-Chatter (`10%` Deadband):** Relays shed at e.g. `< 40%` SoC and only restore at `>= 50%` SoC, preventing rapid mechanical relay clicking that damages relays and connected appliances.
6. **Common Ground (`GND`):** Ensure the ESP32, voltage dividers, and relay module share a clean common ground, while using a dedicated stable 5V supply if driving both relays + TFT backlight simultaneously to avoid ESP32 brownout resets.
