# SinagGrid PH — System Architecture, Folder Map & Database ERD

This document provides the complete technical architecture, data flow, normalized PostgreSQL 16 schema, API catalog, and monorepo structure for **Chapter 3 (Methodology)** and **Chapter 4 (Implementation)** of the Capstone Manuscript.

---

## 1. End-to-End System Architecture

```mermaid
flowchart LR
  subgraph Edge["Edge Hardware Layer (ESP32 DevKit v1)"]
    PV["Solar PV & Battery Sensors<br/>(ADC1 GPIO 34/35/32/33)"]
    MCU["ESP32 Controller<br/>Priority Load-Shedding + LittleFS Buffer"]
    REL["2-Ch Relay Module<br/>(GPIO 26 Tier 2 · GPIO 27 Tier 3)"]
    TFT["2.4 in ILI9341 TFT SPI<br/>320x240 Landscape HUD"]
    PV --> MCU
    MCU --> REL
    MCU --> TFT
  end

  subgraph Cloud["Backend API Layer (Express + TypeScript)"]
    IOT["IoT Ingestion Routes<br/>/api/v1/iot/* (SHA-256 Device Key)"]
    AUTH["Auth & Multi-Workspace Layer<br/>scrypt · HttpOnly JWT · Google OAuth 2.0"]
    CORE["Microgrid & Enterprise Services<br/>RBAC · Weather Guard · ESG Reports"]
    WAPI["Open-Meteo Live API<br/>(PH 12h Weather · Free)"]
    IOT --> CORE
    AUTH --> CORE
    WAPI --> CORE
  end

  subgraph DB["Persistence Layer (PostgreSQL 16)"]
    PG["Neon PostgreSQL 16 (Production)<br/>or PGlite (Local Offline Fallback)"]
  end

  subgraph Client["Client App Layer (Installable PWA)"]
    WEB["React 19 + Vite + Tailwind v4<br/>Desktop Command Console & Mobile App"]
    SW["Service Worker (sw.js)<br/>App Shell Cache + Standalone Window"]
    WEB --- SW
  end

  MCU -- "HTTPS POST + X-Device-Key" --> IOT
  CORE <--> PG
  WEB -- "HTTPS JSON + HttpOnly Cookie" --> AUTH
  WEB -- "Workspace-Scoped API Calls" --> CORE
```

---

## 2. Normalized Database Schema (ERD — 9 Tables)

All migrations live sequentially in `apps/api/migrations/` (`001` through `004`) and run idempotently on server boot via `schema_migrations`.

```mermaid
erDiagram
  users {
    uuid id PK
    varchar email UK
    varchar password_hash
    varchar full_name
    varchar role
    varchar organization_name
    uuid active_workspace_id FK
    varchar google_sub UK
    varchar auth_provider
    text avatar_url
    boolean is_active
    timestamptz last_login_at
    timestamptz created_at
  }

  workspaces {
    uuid id PK
    varchar slug UK
    varchar name
    varchar description
    varchar plan_tier
    uuid created_by FK
    timestamptz created_at
  }

  workspace_members {
    uuid id PK
    uuid workspace_id FK
    uuid user_id FK
    varchar role
    timestamptz created_at
  }

  devices {
    uuid id PK
    uuid owner_id FK
    uuid workspace_id FK
    varchar device_code UK
    char64 api_key_hash
    varchar house_name
    varchar location_label
    varchar city_id
    varchar site_tier
    numeric battery_capacity_wh
    numeric reserve_soc_pct
    numeric utility_rate_php
    numeric total_solar_kwh
    varchar firmware_version
    boolean is_online
    timestamptz last_seen_at
    timestamptz created_at
  }

  load_zones {
    uuid id PK
    uuid device_id FK
    int channel_num
    varchar zone_name
    varchar appliance_hint
    int priority_tier
    int relay_gpio
    boolean current_state
    boolean shed_by_automation
    boolean manual_override
    numeric shed_below_soc_pct
    numeric restore_above_soc_pct
    numeric estimated_watts
    timestamptz updated_at
  }

  telemetry_readings {
    bigserial id PK
    uuid device_id FK
    numeric solar_voltage_v
    numeric solar_current_a
    numeric solar_power_w
    numeric load_voltage_v
    numeric load_current_a
    numeric load_power_w
    numeric battery_voltage_v
    numeric battery_soc_pct
    numeric temp_celsius
    numeric ldr_light_pct
    varchar operating_mode
    boolean synced_from_offline
    timestamptz recorded_at
  }

  alerts_events {
    uuid id PK
    uuid device_id FK
    varchar alert_type
    varchar severity
    text message
    boolean resolved
    timestamptz created_at
    timestamptz resolved_at
  }

  device_commands {
    uuid id PK
    uuid device_id FK
    varchar command_type
    jsonb payload
    varchar status
    timestamptz created_at
    timestamptz acked_at
  }

  audit_logs {
    uuid id PK
    uuid workspace_id FK
    uuid actor_id FK
    varchar actor_email
    varchar action
    varchar entity_type
    varchar entity_id
    jsonb details
    timestamptz created_at
  }

  users ||--o{ workspace_members : "belongs to"
  workspaces ||--o{ workspace_members : "has members"
  workspaces ||--o{ devices : "isolates"
  workspaces ||--o{ audit_logs : "scopes"
  users ||--o{ devices : "owns"
  devices ||--o{ load_zones : "controls 3 tiers"
  devices ||--o{ telemetry_readings : "streams"
  devices ||--o{ alerts_events : "raises"
  devices ||--o{ device_commands : "queues"
```

---

## 3. Clean Monorepo Folder Structure

```text
sinaggrid-ph/
├── apps/
│   ├── api/                           # Backend REST & IoT Server (Express + TypeScript)
│   │   ├── migrations/                # Ordered SQL schema migrations (001–009)
│   │   ├── src/
│   │   │   ├── config/env.ts          # Zod-validated env + production secret guard
│   │   │   ├── db/                    # Dual Postgres/PGlite client, migrator, idempotent seeder
│   │   │   ├── middleware/            # JWT auth, RBAC role guard, global error handler
│   │   │   ├── routes/index.ts        # Rate-limited v1 REST, OAuth & IoT routes
│   │   │   ├── services/              # Auth, Microgrid load-shedding, Weather Guard, Enterprise
│   │   │   ├── utils/crypto.ts        # scrypt password hashing + SHA-256 helpers
│   │   │   ├── app.ts                 # Express app, Helmet CSP, CORS, PWA static serving
│   │   │   └── server.ts              # Boot, migrations, seed, graceful shutdown
│   │   └── tests/sinaggrid.test.ts    # 8 Vitest + Supertest integration tests
│   └── web/                           # Frontend Installable PWA (React 19 + Vite + Tailwind v4)
│       ├── public/
│       │   ├── icons/                 # Custom PNG (180/192/512/maskable) & SVG app icons
│       │   ├── manifest.webmanifest   # Standalone Desktop & Mobile PWA manifest
│       │   └── sw.js                  # Service worker (offline shell, zero private API caching)
│       └── src/
│           ├── components/            # LoginGate, PhilippineGridMap, SolarHouseVisual,
│           │                          # TftHudSimulator, PowerChart, WeatherGuardPanel,
│           │                          # EnterpriseConsole, InstallAppModal, ErrorBoundary
│           └── lib/                   # Typed API client, Natural Earth PH geo, ESG PDF printer, PWA hook
├── docs/                              # Architecture, Security & Defense Documentation Kit
├── firmware/                          # Real ESP32 Arduino/PlatformIO sketches
├── .env.example                       # Complete environment template
├── render.yaml                        # 1-click Render Cloud Blueprint
├── WIRING_GUIDE.md                    # ESP32 hardware pinout & electrical wiring guide
└── package.json                       # Workspace scripts (dev, typecheck, test, build, verify)
```

---

## 4. Complete API Endpoint Catalog (`/api/v1`)

| Category | Method & Path | Auth / Role | Purpose |
| --- | --- | --- | --- |
| **Health** | `GET /health` | Public | Database ping + service readiness check |
| **Auth** | `POST /auth/register` | Public (Rate-limited) | Create real user + isolated project workspace + starter ESP32 key |
| **Auth** | `POST /auth/login` | Public (Rate-limited) | Verify `scrypt` password + issue `HttpOnly` JWT session cookie |
| **Auth** | `POST /auth/logout` | Session | Record logout audit event + clear session cookie |
| **Auth** | `GET /auth/me` | Authenticated | Return active user, active workspace, dynamic role, and workspace list |
| **Google OAuth** | `GET /auth/providers` | Public | Report Google OAuth availability + active callback URI |
| **Google OAuth** | `GET /auth/google` | Public | Generate CSRF `state` cookie + redirect to Google OAuth 2.0 |
| **Google OAuth** | `GET /auth/google/callback` | OAuth State | Verify `state`, exchange code, link/provision workspace, set session |
| **Workspaces** | `GET /workspaces` | Authenticated | List all isolated projects belonging to the signed-in user |
| **Workspaces** | `POST /workspaces` | Authenticated | Create a new isolated project workspace + starter ESP32 device |
| **Workspaces** | `POST /workspaces/:id/switch` | Member | Switch active project workspace cleanly |
| **Dashboard** | `GET /dashboard?device=` | Workspace Member | Workspace-scoped snapshot (telemetry, zones, runtime analytics, alerts) |
| **Control** | `PATCH /devices/:code/zones/:ch` | `ADMIN` / `OPERATOR` | Toggle relays, manual override, and shed/restore hysteresis thresholds |
| **Control** | `PATCH /devices/:code/settings` | `ADMIN` / `OPERATOR` | Update house name, `cityId`, utility rate, capacity, reserve SoC |
| **Control** | `POST /devices/:code/simulate` | `ADMIN` / `OPERATOR` | Trigger realistic sunny/cloudy/typhoon/overheat/offline-sync demos |
| **Alerts** | `POST /alerts/:id/resolve` | `ADMIN` / `OPERATOR` | Resolve active alert (strictly verified inside active workspace) |
| **Weather** | `GET /weather/cities` | Public | List supported Philippine cities (Leyte prioritized) |
| **Weather** | `GET /weather?city=&simulateTyphoon=` | Authenticated | Live 12h Open-Meteo solar/rain forecast + Storm Reserve advice |
| **Weather** | `POST /devices/:code/apply-weather-policy` | `ADMIN` / `OPERATOR` | Sync Storm Reserve thresholds to DB & queue ESP32 command |
| **Fleet** | `GET /fleet` | Workspace Member | List all sites, kWh, PHP savings, and CO₂ avoided in active workspace |
| **Fleet** | `POST /fleet/devices` | `ADMIN` | Provision new ESP32 site with one-time `sg_live_...` API key |
| **Fleet** | `POST /fleet/devices/:code/rotate-key` | `ADMIN` | Revoke old ESP32 key and issue new SHA-256 hashed key |
| **ESG Report** | `GET /devices/:code/executive-report` | Workspace Member | Generate signed ESG & resilience payload with SHA-256 fingerprint |
| **Team & Audit** | `GET/POST/PATCH /admin/users` | `ADMIN` | Manage workspace members and roles (`ADMIN`/`OPERATOR`/`VIEWER`) |
| **Team & Audit** | `GET /admin/audit-logs` | `ADMIN` | Query workspace-scoped immutable security & operations audit trail |
| **IoT Edge** | `POST /iot/telemetry` | `X-Device-Code` + `X-Device-Key` | Ingest live ESP32 readings, run load-shedding, return desired relay states |
| **IoT Edge** | `POST /iot/sync-batch` | `X-Device-Code` + `X-Device-Key` | Ingest buffered LittleFS offline readings (up to 100 per burst) |
| **IoT Edge** | `GET /iot/dashboard` | `X-Device-Code` + `X-Device-Key` | Return device-authenticated dashboard state for ESP32 displays |
