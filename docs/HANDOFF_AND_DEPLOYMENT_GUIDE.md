# SinagGrid PH — Setup, Handoff & Deployment Guide

This guide covers everything needed to hand off, configure, customize, reset, and deploy **SinagGrid PH** on a new machine or cloud account.

---

## 1. Prerequisites
- **Node.js 22 or newer** (`node -v`) and **npm** (`npm -v`)
- **Git** (optional if transferring via folder/ZIP)
- **VS Code** (recommended editor)
- **Optional for physical hardware:** Arduino IDE 2.x or PlatformIO VS Code extension + ESP32 DevKit v1

---

## 2. Clean First-Time Setup on a New Computer

```powershell
cd sinaggrid-ph
Copy-Item .env.example .env
npm install
npm run verify
npm run dev
```

Once `npm run dev` starts:
- **Web App (Local Preview):** `http://localhost:5174`
- **API Health Check:** `http://localhost:4001/api/v1/health`

No external database installation is required for local development or defense demos—the API automatically creates and seeds an embedded **PGlite** PostgreSQL instance inside `apps/api/data/pgdata/`.

---

## 3. Resetting the Local Database Cleanly (Before Handoff or Demo)

If you want to wipe test accounts/telemetry and start fresh with clean seeded demo data:
1. Stop `npm run dev` (`Ctrl+C`).
2. Delete the local `apps/api/data/pgdata` folder.
3. Run `npm run dev` again — migrations (`001`–`009`) and clean demo seed data will rebuild automatically.

---

## 4. Customizing for Your Group or Client

| Item to Customize | Where to Edit |
| --- | --- |
| **JWT & Security Secrets** | Set strong random strings for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` in `.env` (required in `NODE_ENV=production`) |
| **Default Demo City / Location** | `apps/web/src/App.tsx` (`tacloban` default) and `apps/api/src/db/seed.ts` |
| **Utility Rate & Battery Capacity** | Configurable directly in the UI under **Power Control → Site Settings** |
| **Google OAuth 2.0 (Optional)** | Add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_CALLBACK_URL` in `.env` (or leave blank to use Email/Password + Passkey + Demo Sandbox) |
| **Manuscript Group Details** | Replace `[Author Names]`, `[Institution Name]`, `[Adviser Name]` in `docs/CAPSTONE_MANUSCRIPT.md` |

---

## 5. Connecting a Physical ESP32 Hardware Unit

1. Sign in to the web app as **Admin** (`admin@sinaggrid.ph` / `Admin@2026!`) or create a new project workspace.
2. Go to **Fleet & Security → Provision New Site**, enter the site name and city, and copy the generated `deviceCode` and one-time `sg_live_...` API key.
3. Open `firmware/sinaggrid_esp32/sinaggrid_esp32.ino` (see `WIRING_GUIDE.md` for exact pinout).
4. Set your Wi-Fi credentials, server URL/host, `DEVICE_CODE`, and `DEVICE_API_KEY`, then upload to your ESP32 DevKit v1.
5. Keep `#define SIMULATION_MODE true` to test the 3-screen TFT HUD and cloud sync without sensors wired, or set `false` once voltage dividers and sensors are connected.

---

## 6. Cloud Deployment Options

### Option A: Vercel (Frontend + Serverless API) + Neon Free PostgreSQL
1. Create a free database project at **Neon** (Singapore region recommended) and copy the pooled connection string into `DATABASE_URL`.
2. Deploy the repository to **Vercel** (uses `vercel.json` and `api/`).
3. Configure Environment Variables in Vercel Project Settings:
   - `NODE_ENV=production`
   - `DATABASE_URL=<your Neon connection string>`
   - `JWT_ACCESS_SECRET=<random 64-char hex>`
   - `JWT_REFRESH_SECRET=<random 64-char hex>`
   - `CORS_ORIGIN=https://<your-vercel-domain>.vercel.app`
   - Optional Google OAuth: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL=https://<your-vercel-domain>.vercel.app/api/v1/auth/google/callback`

### Option B: Render Blueprint (`render.yaml`)
1. Push the repository to your GitHub account.
2. In Render, choose **New → Blueprint** and select the repo (`render.yaml` configures the Node build and start commands).
3. Set `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `CORS_ORIGIN` in Render's Environment tab.

---

## 7. Quick Troubleshooting

- **Port `4001` or `5174` already in use:** Close any leftover `node` terminals or restart your terminal before running `npm run dev`.
- **PGlite lock error on boot:** Ensure no second instance of the API server is already running against `apps/api/data/pgdata`.
- **`npm run verify` command:** Always run `npm run verify` after any change—this confirms TypeScript compilation (`typecheck`), all 8 backend integration tests (`test`), and the production bundle (`build`).
