# SinagGrid PH

**Autonomous Smart Solar Microgrid, 3-Tier Priority Brownout Load-Shedding, Typhoon-Aware Weather Intelligence & Multi-Project IoT Fleet Platform**

Built for Philippine off-grid & brownout-prone communities (Eastern Visayas / Region VIII & nationwide), combining physical **ESP32 + 2.4" ILI9341 TFT + 2-Channel Relay** hardware with a production-grade **Installable Desktop & Mobile App (PWA)** backed by **Node.js, Express, TypeScript, React 19, and PostgreSQL 16**.

- **Live Production App:** `https://sinaggrid-ph.onrender.com`
- **Free Vercel + Neon App:** `https://sinaggrid-ph-free.vercel.app`
- **Documentation Kit:**
  - [Complete Capstone Flow Guide (Title to Hardbound)](docs/CAPSTONE_FLOW_GUIDE.md)
  - [Ready-to-Print Manuscript (HTML -> PDF)](docs/printable/CAPSTONE_MANUSCRIPT_PRINT.html)
  - [Ready-to-Print Forms Packet (ISO 25010 Survey, Revision Sheet, Demo Checklist)](docs/printable/ISO_25010_EVALUATION_AND_FORMS.html)
  - [Full Capstone Manuscript (Markdown)](docs/CAPSTONE_MANUSCRIPT.md)
  - [Setup, Handoff & Cloud Deployment Guide](docs/HANDOFF_AND_DEPLOYMENT_GUIDE.md)
  - [System Architecture, Folder Map & Database ERD](docs/ARCHITECTURE_AND_ERD.md)
  - [Software Security, Privacy & Electrical Safety Dossier](docs/SECURITY_AND_SAFETY.md)
  - [Capstone Defense Script, Test Matrix & Panelist Q&A Guide](docs/DEFENSE_AND_DEMO_GUIDE.md)
  - [Physical ESP32 Hardware Wiring & Pinout Guide](WIRING_GUIDE.md)

---

## Core Capabilities

| Module | What It Delivers |
| --- | --- |
| **3-Tier Priority Load-Shedding** | Deterministic hysteresis anti-chatter engine (`Tier 1 Critical Always-ON`, `Tier 2 Essential Relay 1`, `Tier 3 Comfort Relay 2`) + `>= 46°C` thermal protection. |
| **Philippine Typhoon Weather Guard** | Live zero-API-key **Open-Meteo** 12-hour forecast (`Asia/Manila`) with Leyte & nationwide cities + 1-click **Storm Reserve Sync** to DB and ESP32. |
| **Multi-Project Workspaces & RBAC** | 1 account manages multiple isolated projects/clients (`ADMIN`, `OPERATOR`, `VIEWER`) with strict cross-workspace access enforcement (`403`). |
| **Real Auth + Google OAuth 2.0** | Sign Up, Sign In (`scrypt` + `HttpOnly` JWT cookies), `Continue with Google` OAuth 2.0 (CSRF `state`-protected), and isolated Demo Sandbox roles. |
| **Installable Desktop & Mobile App** | Full PWA (`manifest.webmanifest`, PNG/SVG icons, Service Worker `sw.js`, in-app `Install App` prompt) + native mobile bottom tab bar. |
| **Live Map, Digital Twin & TFT HUD** | Natural Earth 50m 48-island Philippines live map (with 15 km ISP accuracy guard), interactive clickable Solar House twin, and `320×240` Landscape TFT simulator. |
| **Executive ESG Reports & Audit Log** | Printable boardroom PDF & JSON reports using PH DOE `0.7122 kg CO₂e/kWh` emission factor, cryptographic `SHA-256` integrity hash, and immutable PostgreSQL audit trail. |
| **ESP32 Edge Resilience** | `SHA-256` hashed one-time device API keys, instant key rotation, and LittleFS offline batch sync (`/api/v1/iot/sync-batch`) when Wi-Fi drops. |

---

## Tech Stack (100% Open-Source & VS Code Portable)

- **Frontend (`apps/web`):** React 19, TypeScript 5.7, Vite 6, Tailwind CSS v4, Lucide Icons, Custom Natural Earth SVG Geo Engine, PWA Service Worker
- **Backend (`apps/api`):** Node.js 22+, Express 4, TypeScript, Zod Validation, Helmet CSP, Express Rate Limit, `scrypt` + `jsonwebtoken`
- **Database:** PostgreSQL 16 — zero-install **PGlite** for local offline development/defense fallback; **Neon Singapore PostgreSQL 16** for cloud production
- **Firmware (`firmware/`):** Arduino C++ / PlatformIO for ESP32 DevKit v1 (Wi-Fi telemetry, LittleFS offline buffering, GPIO 26/27 relays, 2.4" TFT SPI)
- **Testing & CI Verification:** Vitest + Supertest (8 end-to-end automated API & security integration tests)

---

## Quickstart (Local VS Code — Zero Database Setup Required)

```bash
git clone https://github.com/spaull05/sinaggrid-ph.git
cd sinaggrid-ph
cp .env.example .env
npm install
npm run dev
```

- **Web & Mobile Local Preview:** `http://localhost:5174`
- **REST & IoT API Health Check:** `http://localhost:4001/api/v1/health`

### Verification Commands

```bash
npm run typecheck   # Strict TypeScript check across API + Web
npm run test        # Run all 8 automated Vitest + Supertest integration tests
npm run build       # Compile API dist/ + Web production PWA bundle
npm run verify      # Run typecheck + test + build in one command
```

### Free Production Deployment

The free production setup uses:

- **Vercel Hobby** for the React PWA and serverless Express API
- **Neon Free PostgreSQL** for persistent multi-project data
- **Google OAuth** for verified-email sign-in

The app is deployed at `https://sinaggrid-ph-free.vercel.app`.

For local account registration, the app requires Google to verify the same email address
before password sign-in is allowed. Google accounts can sign in directly.

---

## Account Access

- Use **Continue with Google** for Google-verified sign-in.
- Use **Create account** for a password account, then verify the same email through Google.
- A newly created account receives an isolated workspace and starter ESP32 device.

### Browser Test Sandbox

The login page includes one-click test accounts for browser testing:

| Role | Email | Password |
| --- | --- | --- |
| **Admin** | `admin@sinaggrid.ph` | `Admin@2026!` |
| **Operator** | `operator@sinaggrid.ph` | `Operator@2026!` |
| **Viewer** | `viewer@sinaggrid.ph` | `Viewer@2026!` |

These accounts are dedicated to the public demo sandbox and should not be used for production customer data.
