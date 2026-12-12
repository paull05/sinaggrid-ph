// src/index.ts
import express2 from "express";

// src/app.ts
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import fs2 from "node:fs";
import path3 from "node:path";
import { fileURLToPath } from "node:url";
import helmet from "helmet";

// src/config/env.ts
import crypto from "node:crypto";
import dotenv from "dotenv";
import path from "node:path";
import { z } from "zod";
dotenv.config({ path: path.resolve(process.cwd(), ".env") });
dotenv.config({ path: path.resolve(process.cwd(), "../../.env") });
var envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4001),
  DATABASE_URL: z.string().min(1).default("pglite://./data/pgdata"),
  JWT_ACCESS_SECRET: z.string().min(32).default("dev_only_sinaggrid_access_secret_replace_in_production_64chars_01"),
  JWT_REFRESH_SECRET: z.string().min(32).default("dev_only_sinaggrid_refresh_secret_replace_in_production_64chars_02"),
  CORS_ORIGIN: z.string().default("http://localhost:5174"),
  SERVE_WEB_DIST: z.enum(["true", "false"]).default("true"),
  PUBLIC_APP_URL: z.string().optional().default(""),
  GOOGLE_CLIENT_ID: z.string().optional().default(""),
  GOOGLE_CLIENT_SECRET: z.string().optional().default("")
});
var env = envSchema.parse(process.env);
if (env.NODE_ENV === "production" && (env.JWT_ACCESS_SECRET.startsWith("dev_only_") || env.JWT_REFRESH_SECRET.startsWith("dev_only_"))) {
  if (process.env.VERCEL) {
    const seedMaterial = env.DATABASE_URL || process.env.VERCEL_PROJECT_ID || process.env.VERCEL_URL || "sinaggrid-vercel";
    env.JWT_ACCESS_SECRET = crypto.createHash("sha256").update(`sinaggrid-access:${seedMaterial}`).digest("hex");
    env.JWT_REFRESH_SECRET = crypto.createHash("sha256").update(`sinaggrid-refresh:${seedMaterial}`).digest("hex");
  } else {
    throw new Error(
      "[SinagGrid Security] Refusing to start in production with dev fallback JWT secrets. Set strong JWT_ACCESS_SECRET and JWT_REFRESH_SECRET."
    );
  }
}

// src/middleware/errorHandler.ts
import { ZodError } from "zod";
var AppError = class extends Error {
  status;
  code;
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
};
function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: err.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join("; ")
      }
    });
    return;
  }
  console.error("[SinagGrid API Error]", err);
  res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Internal server error." } });
}

// src/routes/index.ts
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z as z2 } from "zod";

// src/db/client.ts
import fs from "node:fs";
import { createRequire } from "node:module";
import path2 from "node:path";
import { Pool } from "pg";
var PgPoolAdapter = class {
  mode = "postgres";
  pool;
  constructor(connectionString) {
    const isLocalhost = connectionString.includes("localhost") || connectionString.includes("127.0.0.1") || connectionString.includes("@postgres:");
    const needsSsl = connectionString.includes("sslmode=require") || env.NODE_ENV === "production" && !isLocalhost && !connectionString.includes("sslmode=disable");
    this.pool = new Pool({
      connectionString,
      max: env.NODE_ENV === "production" ? 5 : 15,
      idleTimeoutMillis: 2e4,
      ...needsSsl ? { ssl: { rejectUnauthorized: false } } : {}
    });
  }
  async query(sql, params = []) {
    const res = await this.pool.query(sql, params);
    return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length };
  }
  async exec(sql) {
    await this.pool.query(sql);
  }
  async transaction(fn) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const tx = {
        query: async (sql, params = []) => {
          const res = await client.query(sql, params);
          return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length };
        },
        exec: async (sql) => {
          await client.query(sql);
        }
      };
      const result = await fn(tx);
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
  async close() {
    await this.pool.end();
  }
};
var PGliteAdapter = class {
  mode = "pglite";
  db;
  txQueue = Promise.resolve();
  constructor(dataDir) {
    const localReq = createRequire(
      typeof import.meta?.url === "string" ? import.meta.url : path2.join(process.cwd(), "package.json")
    );
    const { PGlite } = localReq("@electric-sql/pglite");
    const isServerless = Boolean(process.env.VERCEL);
    if (dataDir && dataDir !== "memory" && !isServerless) {
      const resolved = path2.resolve(process.cwd(), dataDir);
      fs.mkdirSync(resolved, { recursive: true });
      const staleFiles = ["postmaster.pid", ".s.PGSQL.5432.lock.out", ".s.PGSQL.5432.lock.in"];
      for (const f of staleFiles) {
        const full = path2.join(resolved, f);
        if (fs.existsSync(full)) {
          try {
            fs.unlinkSync(full);
          } catch {
          }
        }
      }
      this.db = new PGlite(resolved);
    } else {
      this.db = new PGlite();
    }
  }
  async query(sql, params = []) {
    const res = await this.db.query(sql, params);
    return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
  }
  async exec(sql) {
    await this.db.exec(sql);
  }
  async transaction(fn) {
    const run = async () => this.db.transaction(async (pgTx) => {
      const tx = {
        query: async (sql, params = []) => {
          const res = await pgTx.query(sql, params);
          return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
        },
        exec: async (sql) => {
          await pgTx.exec(sql);
        }
      };
      return fn(tx);
    });
    const next = this.txQueue.then(run, run);
    this.txQueue = next.then(
      () => void 0,
      () => void 0
    );
    return next;
  }
  async close() {
    await this.db.close();
  }
};
function createDatabaseClient(databaseUrl = env.DATABASE_URL) {
  if (databaseUrl.startsWith("postgres://") || databaseUrl.startsWith("postgresql://")) {
    return new PgPoolAdapter(databaseUrl);
  }
  if (databaseUrl.startsWith("pglite://")) {
    const target = databaseUrl.replace(/^pglite:\/\//, "");
    return new PGliteAdapter(target === "memory" ? "memory" : target);
  }
  return new PGliteAdapter("./data/pgdata");
}
var singletonDb = null;
function getDb() {
  if (!singletonDb) singletonDb = createDatabaseClient(env.DATABASE_URL);
  return singletonDb;
}

// src/routes/index.ts
import jwt3 from "jsonwebtoken";

// src/middleware/auth.ts
import jwt from "jsonwebtoken";
var SESSION_COOKIE_NAME = "sinaggrid_session";
function normalizeRole(raw) {
  if (raw === "ADMIN") return "ADMIN";
  if (raw === "VIEWER") return "VIEWER";
  return "OPERATOR";
}
function normalizePlanTier(raw) {
  if (raw === "ENTERPRISE") return "ENTERPRISE";
  if (raw === "PRO_FLEET") return "PRO_FLEET";
  return "STARTER";
}
function signSessionToken(user) {
  return jwt.sign({ sub: user.id, email: user.email, role: user.role }, env.JWT_ACCESS_SECRET, {
    expiresIn: "7d"
  });
}
function setSessionCookie(res, token) {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    maxAge: 7 * 24 * 60 * 60 * 1e3,
    path: "/"
  });
}
function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/"
  });
}
async function loadAuthUserProfile(userId) {
  const db = getDb();
  const userRes = await db.query(
    `SELECT id, email, full_name, role, organization_name, active_workspace_id, auth_provider, avatar_url, is_active, last_login_at
     FROM users WHERE id = $1`,
    [userId]
  );
  const row = userRes.rows[0];
  if (!row || !row.is_active) return null;
  const wsRes = await db.query(
    `SELECT w.id, w.slug, w.name, w.description, w.plan_tier, wm.role, w.created_at,
            COUNT(d.id)::text AS device_count
     FROM workspace_members wm
     JOIN workspaces w ON w.id = wm.workspace_id
     LEFT JOIN devices d ON d.workspace_id = w.id
     WHERE wm.user_id = $1
     GROUP BY w.id, w.slug, w.name, w.description, w.plan_tier, wm.role, w.created_at
     ORDER BY w.created_at ASC`,
    [row.id]
  );
  const workspaces = wsRes.rows.map((w) => ({
    id: w.id,
    slug: w.slug,
    name: w.name,
    description: w.description || "",
    planTier: normalizePlanTier(w.plan_tier),
    role: normalizeRole(w.role),
    deviceCount: Number(w.device_count || 0),
    createdAt: w.created_at
  }));
  let activeWs = workspaces.find((w) => w.id === row.active_workspace_id) ?? workspaces[0];
  if (!activeWs) {
    const slug = `proj-${row.id.slice(0, 8)}`;
    const ins = await db.query(
      `INSERT INTO workspaces (slug, name, description, plan_tier, created_by)
       VALUES ($1, $2, 'Personal SinagGrid microgrid workspace', 'STARTER', $3)
       RETURNING id, created_at`,
      [slug, row.organization_name || `${row.full_name}'s Microgrid`, row.id]
    );
    const wsId = ins.rows[0].id;
    const role = normalizeRole(row.role);
    await db.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, $3) ON CONFLICT (workspace_id, user_id) DO NOTHING`,
      [wsId, row.id, role]
    );
    await db.query("UPDATE users SET active_workspace_id = $1 WHERE id = $2", [wsId, row.id]);
    activeWs = {
      id: wsId,
      slug,
      name: row.organization_name || `${row.full_name}'s Microgrid`,
      description: "Personal SinagGrid microgrid workspace",
      planTier: "STARTER",
      role,
      deviceCount: 0,
      createdAt: ins.rows[0].created_at
    };
    workspaces.push(activeWs);
  } else if (row.active_workspace_id !== activeWs.id) {
    await db.query("UPDATE users SET active_workspace_id = $1 WHERE id = $2", [activeWs.id, row.id]);
  }
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: activeWs.role,
    organizationName: activeWs.name,
    activeWorkspaceId: activeWs.id,
    activeWorkspaceSlug: activeWs.slug,
    activeWorkspaceName: activeWs.name,
    activeWorkspacePlan: activeWs.planTier,
    workspaces,
    authProvider: row.auth_provider || "LOCAL",
    avatarUrl: row.avatar_url || null,
    lastLoginAt: row.last_login_at
  };
}
async function requireAuth(req, _res, next) {
  try {
    const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
    const authHeader = req.headers.authorization;
    const bearerToken = typeof authHeader === "string" && authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : void 0;
    const token = cookieToken || bearerToken;
    if (!token) {
      return next(new AppError(401, "AUTH_REQUIRED", "Enterprise sign-in required."));
    }
    let decoded;
    try {
      decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
    } catch {
      return next(new AppError(401, "INVALID_SESSION", "Session expired or invalid. Please sign in again."));
    }
    if (!decoded.sub) {
      return next(new AppError(401, "INVALID_SESSION", "Invalid session token."));
    }
    const user = await loadAuthUserProfile(decoded.sub);
    if (!user) {
      return next(new AppError(401, "ACCOUNT_INACTIVE", "Account is suspended or no longer active."));
    }
    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}
function requireRole(...allowed) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, "AUTH_REQUIRED", "Enterprise sign-in required."));
    }
    if (!allowed.includes(req.user.role)) {
      return next(
        new AppError(
          403,
          "FORBIDDEN_ROLE",
          `Access denied: requires ${allowed.join(" or ")} privileges in "${req.user.activeWorkspaceName}" (current role: ${req.user.role}).`
        )
      );
    }
    return next();
  };
}

// src/services/passkey.service.ts
import crypto3 from "node:crypto";
import jwt2 from "jsonwebtoken";

// src/utils/crypto.ts
import crypto2 from "node:crypto";
function scryptAsync(password, salt, keylen) {
  return new Promise((resolve, reject) => {
    crypto2.scrypt(password, salt, keylen, { N: 16384, r: 8, p: 1 }, (err, derived) => {
      if (err) reject(err);
      else resolve(derived);
    });
  });
}
async function hashPassword(password) {
  const salt = crypto2.randomBytes(16).toString("hex");
  const derived = await scryptAsync(password, salt, 64);
  return `scrypt$${salt}$${derived.toString("hex")}`;
}
async function verifyPassword(password, stored) {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hex] = parts;
  const derived = await scryptAsync(password, salt, 64);
  const expected = Buffer.from(hex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto2.timingSafeEqual(derived, expected);
}
function sha256Hex(input) {
  return crypto2.createHash("sha256").update(input).digest("hex");
}
function generateSecureToken(bytes = 24) {
  return crypto2.randomBytes(bytes).toString("hex");
}

// src/services/auth.service.ts
function slugifyWorkspace(name) {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 36);
  const suffix = generateSecureToken(2).toLowerCase();
  return `${base || "project"}-${suffix}`;
}
async function seedStarterDeviceForWorkspace(tx, params) {
  const suffix = generateSecureToken(2).toUpperCase();
  const deviceCode = `SG-PRJ-${suffix}`;
  const oneTimeApiKey = `sg_live_${generateSecureToken(16)}`;
  const keyHash = sha256Hex(oneTimeApiKey);
  const houseName = `${params.workspaceName} \xB7 Primary Node`;
  const devRes = await tx.query(
    `INSERT INTO devices (
       owner_id, workspace_id, device_code, api_key_hash, house_name, location_label,
       city_id, site_tier, battery_capacity_wh, reserve_soc_pct, utility_rate_php,
       total_solar_kwh, firmware_version, is_online, last_seen_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'RESIDENTIAL', 1280.00, 15.00, 12.50, 0.0000, '2.1.0-esp32-cloud', TRUE, NOW())
     RETURNING id`,
    [
      params.ownerId,
      params.workspaceId,
      deviceCode,
      keyHash,
      houseName.slice(0, 120),
      "ESP32 Microgrid Node \xB7 Ready to Pair",
      params.cityId || "tacloban"
    ]
  );
  const deviceId = devRes.rows[0].id;
  await tx.query(
    `INSERT INTO load_zones (
       device_id, channel_num, zone_name, appliance_hint, priority_tier,
       relay_gpio, current_state, shed_by_automation, manual_override,
       shed_below_soc_pct, restore_above_soc_pct, estimated_watts
     ) VALUES
       ($1, 0, 'Tier 1 \xB7 Emergency Bus', 'Wi-Fi Router, Emergency Light & Core Comms (Always-ON)', 1, NULL, TRUE, FALSE, FALSE, 15, 25, 18.00),
       ($1, 1, 'Tier 2 \xB7 Essential Zone', 'Primary Indoor Lights & Fan (Relay 1 \xB7 GPIO 26)', 2, 26, TRUE, FALSE, FALSE, 40, 50, 45.00),
       ($1, 2, 'Tier 3 \xB7 Comfort Zone', 'Porch / Exterior / Secondary Loads (Relay 2 \xB7 GPIO 27)', 3, 27, TRUE, FALSE, FALSE, 65, 75, 35.00)`,
    [deviceId]
  );
  const now = Date.now();
  const points = [
    { minsAgo: 45, sv: 17.6, sa: 3.2, lv: 12.6, la: 2.1, bv: 13.1, soc: 74, temp: 30.2, ldr: 72, mode: "SOLAR_SURPLUS" },
    { minsAgo: 30, sv: 18.1, sa: 4.1, lv: 12.6, la: 2.4, bv: 13.3, soc: 78, temp: 31.1, ldr: 81, mode: "SOLAR_SURPLUS" },
    { minsAgo: 15, sv: 18.4, sa: 4.6, lv: 12.6, la: 2.5, bv: 13.4, soc: 82, temp: 31.8, ldr: 87, mode: "SOLAR_SURPLUS" },
    { minsAgo: 1, sv: 18.6, sa: 4.9, lv: 12.6, la: 2.6, bv: 13.5, soc: 85, temp: 32, ldr: 90, mode: "SOLAR_SURPLUS" }
  ];
  for (const p of points) {
    await tx.query(
      `INSERT INTO telemetry_readings (
         device_id, solar_voltage_v, solar_current_a, solar_power_w,
         load_voltage_v, load_current_a, load_power_w,
         battery_voltage_v, battery_soc_pct, temp_celsius, ldr_light_pct,
         operating_mode, synced_from_offline, recorded_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,FALSE,$13)`,
      [
        deviceId,
        p.sv,
        p.sa,
        Number((p.sv * p.sa).toFixed(2)),
        p.lv,
        p.la,
        Number((p.lv * p.la).toFixed(2)),
        p.bv,
        p.soc,
        p.temp,
        p.ldr,
        p.mode,
        new Date(now - p.minsAgo * 6e4).toISOString()
      ]
    );
  }
  await tx.query(
    `INSERT INTO alerts_events (device_id, alert_type, severity, message, resolved)
     VALUES ($1, 'WORKSPACE_INITIALIZED', 'INFO', $2, FALSE)`,
    [
      deviceId,
      `Project workspace "${params.workspaceName}" created by ${params.actorEmail}. Copy your one-time ESP32 API key to start streaming live hardware telemetry.`
    ]
  );
  return { deviceCode, houseName: houseName.slice(0, 120), oneTimeApiKey };
}
async function registerAccount(input) {
  const db = getDb();
  const normalizedEmail = input.email.trim().toLowerCase();
  const cleanName = input.fullName.trim();
  const cleanWsName = input.workspaceName.trim();
  const existing = await db.query("SELECT id FROM users WHERE LOWER(email) = $1", [normalizedEmail]);
  if (existing.rows.length > 0) {
    throw new AppError(409, "EMAIL_EXISTS", "An account with this email already exists. Please sign in instead.");
  }
  const pwHash = await hashPassword(input.password);
  const slug = slugifyWorkspace(cleanWsName);
  const { userId, starterDevice } = await db.transaction(async (tx) => {
    const userRes = await tx.query(
      `INSERT INTO users (email, password_hash, full_name, role, organization_name, is_active, last_login_at)
       VALUES ($1, $2, $3, 'ADMIN', $4, TRUE, NOW())
       RETURNING id`,
      [normalizedEmail, pwHash, cleanName, cleanWsName]
    );
    const uid = userRes.rows[0].id;
    const wsRes = await tx.query(
      `INSERT INTO workspaces (slug, name, description, plan_tier, created_by)
       VALUES ($1, $2, $3, 'STARTER', $4)
       RETURNING id`,
      [slug, cleanWsName, `Isolated solar microgrid project workspace for ${cleanWsName}`, uid]
    );
    const wsId = wsRes.rows[0].id;
    await tx.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, 'ADMIN')`,
      [wsId, uid]
    );
    await tx.query("UPDATE users SET active_workspace_id = $1 WHERE id = $2", [wsId, uid]);
    const starter = await seedStarterDeviceForWorkspace(tx, {
      ownerId: uid,
      workspaceId: wsId,
      workspaceName: cleanWsName,
      cityId: input.cityId || "tacloban",
      actorEmail: normalizedEmail
    });
    await tx.query(
      `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, 'ACCOUNT_REGISTERED', 'workspaces', $4, $5)`,
      [
        wsId,
        uid,
        normalizedEmail,
        slug,
        JSON.stringify({ workspaceName: cleanWsName, starterDeviceCode: starter.deviceCode })
      ]
    );
    return { userId: uid, starterDevice: starter };
  });
  const user = await loadAuthUserProfile(userId);
  if (!user) throw new AppError(500, "REGISTRATION_FAILED", "Account created but profile failed to load.");
  const token = signSessionToken(user);
  return { user, token, starterDevice };
}
function isGoogleOAuthConfigured() {
  return Boolean(env.GOOGLE_CLIENT_ID.trim() && env.GOOGLE_CLIENT_SECRET.trim());
}
async function loginOrRegisterWithGoogle(profile) {
  const db = getDb();
  const normalizedEmail = profile.email.trim().toLowerCase();
  const cleanName = (profile.fullName || normalizedEmail.split("@")[0] || "SinagGrid User").trim().slice(0, 120);
  const avatarUrl = profile.avatarUrl?.trim() || null;
  const existingRes = await db.query(
    `SELECT id, is_active, google_sub
     FROM users
     WHERE google_sub = $1 OR LOWER(email) = $2
     LIMIT 1`,
    [profile.googleSub, normalizedEmail]
  );
  if (existingRes.rows.length > 0) {
    const existing = existingRes.rows[0];
    if (!existing.is_active) {
      throw new AppError(403, "ACCOUNT_SUSPENDED", "This account has been suspended by an administrator.");
    }
    await db.query(
      `UPDATE users
       SET google_sub = COALESCE(google_sub, $1),
           avatar_url = COALESCE($2, avatar_url),
           last_login_at = NOW()
       WHERE id = $3`,
      [profile.googleSub, avatarUrl, existing.id]
    );
    const user2 = await loadAuthUserProfile(existing.id);
    if (!user2) throw new AppError(401, "ACCOUNT_INACTIVE", "Account is not active.");
    await db.query(
      `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, 'USER_GOOGLE_LOGIN', 'users', $4, $5)`,
      [
        user2.activeWorkspaceId,
        user2.id,
        user2.email,
        user2.id,
        JSON.stringify({ role: user2.role, workspace: user2.activeWorkspaceName })
      ]
    );
    return { user: user2, token: signSessionToken(user2), isNewUser: false };
  }
  const firstName = cleanName.split(/\s+/)[0] || "My";
  const defaultWorkspaceName = `${firstName}'s Solar Microgrid`.slice(0, 120);
  const slug = slugifyWorkspace(defaultWorkspaceName);
  const unguessableHash = await hashPassword(generateSecureToken(24));
  const { userId, starterDevice } = await db.transaction(async (tx) => {
    const userRes = await tx.query(
      `INSERT INTO users (
         email, password_hash, full_name, role, organization_name,
         google_sub, auth_provider, avatar_url, is_active, last_login_at
       ) VALUES ($1, $2, $3, 'ADMIN', $4, $5, 'GOOGLE', $6, TRUE, NOW())
       RETURNING id`,
      [normalizedEmail, unguessableHash, cleanName, defaultWorkspaceName, profile.googleSub, avatarUrl]
    );
    const uid = userRes.rows[0].id;
    const wsRes = await tx.query(
      `INSERT INTO workspaces (slug, name, description, plan_tier, created_by)
       VALUES ($1, $2, $3, 'STARTER', $4)
       RETURNING id`,
      [slug, defaultWorkspaceName, `Personal Google-linked SinagGrid project workspace`, uid]
    );
    const wsId = wsRes.rows[0].id;
    await tx.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, 'ADMIN')`,
      [wsId, uid]
    );
    await tx.query("UPDATE users SET active_workspace_id = $1 WHERE id = $2", [wsId, uid]);
    const starter = await seedStarterDeviceForWorkspace(tx, {
      ownerId: uid,
      workspaceId: wsId,
      workspaceName: defaultWorkspaceName,
      cityId: "tacloban",
      actorEmail: normalizedEmail
    });
    await tx.query(
      `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, 'USER_GOOGLE_REGISTERED', 'workspaces', $4, $5)`,
      [
        wsId,
        uid,
        normalizedEmail,
        slug,
        JSON.stringify({ workspaceName: defaultWorkspaceName, starterDeviceCode: starter.deviceCode })
      ]
    );
    return { userId: uid, starterDevice: starter };
  });
  const user = await loadAuthUserProfile(userId);
  if (!user) throw new AppError(500, "REGISTRATION_FAILED", "Google account created but profile failed to load.");
  return { user, token: signSessionToken(user), isNewUser: true, starterDevice };
}
async function loginWithCredentials(email, password) {
  const db = getDb();
  const normalizedEmail = email.trim().toLowerCase();
  const res = await db.query(
    `SELECT id, email, password_hash, is_active
     FROM users WHERE LOWER(email) = $1`,
    [normalizedEmail]
  );
  const row = res.rows[0];
  if (!row) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
  }
  if (!row.is_active) {
    throw new AppError(403, "ACCOUNT_SUSPENDED", "This account has been suspended by an administrator.");
  }
  const valid = await verifyPassword(password, row.password_hash);
  if (!valid) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
  }
  await db.query("UPDATE users SET last_login_at = NOW() WHERE id = $1", [row.id]);
  const user = await loadAuthUserProfile(row.id);
  if (!user) {
    throw new AppError(403, "ACCOUNT_INACTIVE", "Account is not active.");
  }
  await db.query(
    `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
     VALUES ($1, $2, $3, 'USER_LOGIN', 'users', $4, $5)`,
    [
      user.activeWorkspaceId,
      user.id,
      user.email,
      user.id,
      JSON.stringify({ role: user.role, workspace: user.activeWorkspaceName })
    ]
  );
  const token = signSessionToken(user);
  return { user, token };
}
async function createWorkspace(actor, input) {
  const db = getDb();
  const cleanName = input.name.trim();
  const cleanDesc = (input.description ?? "").trim().slice(0, 240);
  const slug = slugifyWorkspace(cleanName);
  const planTier = input.planTier ?? "PRO_FLEET";
  const { workspaceId, starterDevice } = await db.transaction(async (tx) => {
    const wsRes = await tx.query(
      `INSERT INTO workspaces (slug, name, description, plan_tier, created_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [slug, cleanName, cleanDesc || `Isolated SinagGrid project workspace`, planTier, actor.id]
    );
    const wsId = wsRes.rows[0].id;
    await tx.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, 'ADMIN')`,
      [wsId, actor.id]
    );
    await tx.query("UPDATE users SET active_workspace_id = $1, organization_name = $2 WHERE id = $3", [
      wsId,
      cleanName,
      actor.id
    ]);
    const starter = await seedStarterDeviceForWorkspace(tx, {
      ownerId: actor.id,
      workspaceId: wsId,
      workspaceName: cleanName,
      cityId: input.cityId || "tacloban",
      actorEmail: actor.email
    });
    await tx.query(
      `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, 'WORKSPACE_CREATED', 'workspaces', $4, $5)`,
      [
        wsId,
        actor.id,
        actor.email,
        slug,
        JSON.stringify({ workspaceName: cleanName, planTier, starterDeviceCode: starter.deviceCode })
      ]
    );
    return { workspaceId: wsId, starterDevice: starter };
  });
  const user = await loadAuthUserProfile(actor.id);
  if (!user) throw new AppError(500, "PROFILE_LOAD_ERROR", "Failed to refresh profile.");
  return { user, workspaceId, slug, starterDevice };
}
async function switchActiveWorkspace(actor, workspaceId) {
  const db = getDb();
  const memberRes = await db.query(
    `SELECT wm.workspace_id, w.name
     FROM workspace_members wm
     JOIN workspaces w ON w.id = wm.workspace_id
     WHERE wm.workspace_id = $1 AND wm.user_id = $2`,
    [workspaceId, actor.id]
  );
  if (memberRes.rows.length === 0) {
    throw new AppError(403, "WORKSPACE_ACCESS_DENIED", "You do not have access to this project workspace.");
  }
  await db.query("UPDATE users SET active_workspace_id = $1, organization_name = $2 WHERE id = $3", [
    workspaceId,
    memberRes.rows[0].name,
    actor.id
  ]);
  const updated = await loadAuthUserProfile(actor.id);
  if (!updated) throw new AppError(401, "ACCOUNT_INACTIVE", "Account is not active.");
  return updated;
}
async function recordLogoutAudit(user) {
  if (!user) return;
  const db = getDb();
  await db.query(
    `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
     VALUES ($1, $2, $3, 'USER_LOGOUT', 'users', $4, $5)`,
    [user.activeWorkspaceId, user.id, user.email, user.id, JSON.stringify({ role: user.role })]
  );
}
async function listTeamUsers(actor) {
  const db = getDb();
  const res = await db.query(
    `SELECT u.id, u.email, u.full_name, wm.role AS member_role, u.is_active, u.last_login_at, wm.created_at
     FROM workspace_members wm
     JOIN users u ON u.id = wm.user_id
     WHERE wm.workspace_id = $1
     ORDER BY wm.created_at ASC`,
    [actor.activeWorkspaceId]
  );
  return res.rows.map((u) => ({
    id: u.id,
    email: u.email,
    fullName: u.full_name,
    role: normalizeRole(u.member_role),
    organizationName: actor.activeWorkspaceName,
    isActive: u.is_active,
    lastLoginAt: u.last_login_at,
    createdAt: u.created_at
  }));
}
async function createTeamUser(actor, input) {
  const db = getDb();
  const email = input.email.trim().toLowerCase();
  const existing = await db.query("SELECT id, email, full_name, is_active, last_login_at, created_at FROM users WHERE LOWER(email) = $1", [
    email
  ]);
  if (existing.rows.length > 0) {
    const existingUser = existing.rows[0];
    const alreadyMember = await db.query(
      "SELECT id FROM workspace_members WHERE workspace_id = $1 AND user_id = $2",
      [actor.activeWorkspaceId, existingUser.id]
    );
    if (alreadyMember.rows.length > 0) {
      throw new AppError(409, "MEMBER_EXISTS", "This user is already a member of this project workspace.");
    }
    await db.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, $3)`,
      [actor.activeWorkspaceId, existingUser.id, input.role]
    );
    await db.query(
      `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, 'WORKSPACE_MEMBER_ADDED', 'users', $4, $5)`,
      [
        actor.activeWorkspaceId,
        actor.id,
        actor.email,
        existingUser.id,
        JSON.stringify({ addedEmail: existingUser.email, assignedRole: input.role })
      ]
    );
    return {
      id: existingUser.id,
      email: existingUser.email,
      fullName: existingUser.full_name,
      role: input.role,
      organizationName: actor.activeWorkspaceName,
      isActive: existingUser.is_active,
      lastLoginAt: existingUser.last_login_at,
      createdAt: existingUser.created_at
    };
  }
  const pwHash = await hashPassword(input.password);
  const created = await db.transaction(async (tx) => {
    const res = await tx.query(
      `INSERT INTO users (email, password_hash, full_name, role, organization_name, active_workspace_id, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE)
       RETURNING id, email, full_name, is_active, created_at`,
      [
        email,
        pwHash,
        input.fullName.trim(),
        input.role,
        actor.activeWorkspaceName,
        actor.activeWorkspaceId
      ]
    );
    const u = res.rows[0];
    await tx.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, $3)`,
      [actor.activeWorkspaceId, u.id, input.role]
    );
    await tx.query(
      `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, 'TEAM_USER_CREATED', 'users', $4, $5)`,
      [
        actor.activeWorkspaceId,
        actor.id,
        actor.email,
        u.id,
        JSON.stringify({ createdEmail: u.email, assignedRole: input.role })
      ]
    );
    return u;
  });
  return {
    id: created.id,
    email: created.email,
    fullName: created.full_name,
    role: input.role,
    organizationName: actor.activeWorkspaceName,
    isActive: created.is_active,
    lastLoginAt: null,
    createdAt: created.created_at
  };
}
async function updateTeamUserStatus(actor, targetUserId, updates) {
  if (targetUserId === actor.id && updates.isActive === false) {
    throw new AppError(400, "CANNOT_SELF_SUSPEND", "You cannot suspend your own active admin account.");
  }
  const db = getDb();
  const existing = await db.query(
    `SELECT u.id, u.email, wm.role AS member_role, u.is_active
     FROM workspace_members wm
     JOIN users u ON u.id = wm.user_id
     WHERE wm.workspace_id = $1 AND u.id = $2`,
    [actor.activeWorkspaceId, targetUserId]
  );
  const row = existing.rows[0];
  if (!row) throw new AppError(404, "USER_NOT_FOUND", "Team member not found in this project workspace.");
  const nextActive = updates.isActive ?? row.is_active;
  const nextRole = updates.role ?? normalizeRole(row.member_role);
  await db.query("UPDATE workspace_members SET role = $1 WHERE workspace_id = $2 AND user_id = $3", [
    nextRole,
    actor.activeWorkspaceId,
    targetUserId
  ]);
  await db.query("UPDATE users SET is_active = $1 WHERE id = $2", [nextActive, targetUserId]);
  await db.query(
    `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
     VALUES ($1, $2, $3, 'TEAM_USER_UPDATED', 'users', $4, $5)`,
    [
      actor.activeWorkspaceId,
      actor.id,
      actor.email,
      targetUserId,
      JSON.stringify({ targetEmail: row.email, isActive: nextActive, role: nextRole })
    ]
  );
  return { id: targetUserId, email: row.email, role: nextRole, isActive: nextActive };
}

// src/services/passkey.service.ts
function toBase64Url(buf) {
  return buf.toString("base64url");
}
function fromBase64Url(input) {
  return Buffer.from(input, "base64url");
}
function extractRpIdFromHost(rawHost) {
  const cleaned = (rawHost || "localhost").split(",")[0].trim().split(":")[0].toLowerCase();
  return cleaned || "localhost";
}
async function buildPasskeyRegisterOptions(params) {
  const db = getDb();
  const challenge = toBase64Url(crypto3.randomBytes(32));
  let userHandle;
  let userEmail;
  let userDisplayName;
  let excludeCredentialIds = [];
  if (params.existingUser) {
    userHandle = toBase64Url(Buffer.from(params.existingUser.id));
    userEmail = params.existingUser.email;
    userDisplayName = params.existingUser.fullName;
    const existingKeys = await db.query(
      "SELECT credential_id FROM user_passkeys WHERE user_id = $1",
      [params.existingUser.id]
    );
    excludeCredentialIds = existingKeys.rows.map((r) => r.credential_id);
  } else if (params.newAccount) {
    const email = params.newAccount.email.trim().toLowerCase();
    const exists = await db.query("SELECT id FROM users WHERE LOWER(email) = $1", [email]);
    if (exists.rows.length > 0) {
      throw new AppError(
        409,
        "EMAIL_EXISTS",
        "This email already has an account. Sign in first, or use Passkey Sign In."
      );
    }
    userHandle = toBase64Url(crypto3.randomBytes(16));
    userEmail = email;
    userDisplayName = params.newAccount.fullName.trim();
  } else {
    throw new AppError(400, "MISSING_ACCOUNT_INFO", "Provide account details to register a Passkey.");
  }
  const claims = {
    typ: "webauthn_challenge",
    purpose: "register",
    challenge,
    rpId: params.rpId,
    existingUserId: params.existingUser?.id,
    newAccount: params.newAccount ? {
      fullName: params.newAccount.fullName.trim(),
      email: params.newAccount.email.trim().toLowerCase(),
      workspaceName: params.newAccount.workspaceName.trim(),
      cityId: params.newAccount.cityId || "tacloban"
    } : void 0
  };
  const challengeToken = jwt2.sign(claims, env.JWT_ACCESS_SECRET, { expiresIn: "5m" });
  return {
    challengeToken,
    options: {
      challenge,
      rp: {
        name: "SinagGrid PH",
        id: params.rpId
      },
      user: {
        id: userHandle,
        name: userEmail,
        displayName: userDisplayName
      },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 },
        // ES256 (P-256)
        { type: "public-key", alg: -257 }
        // RS256 (Windows Hello TPM fallback)
      ],
      timeout: 6e4,
      attestation: "none",
      excludeCredentials: excludeCredentialIds.map((id) => ({
        id,
        type: "public-key"
      })),
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "preferred"
      }
    }
  };
}
function verifyClientDataAndAuthData(params) {
  const clientDataBuf = fromBase64Url(params.clientDataJSON);
  const authDataBuf = fromBase64Url(params.authenticatorData);
  let parsed;
  try {
    parsed = JSON.parse(clientDataBuf.toString("utf8"));
  } catch {
    throw new AppError(400, "INVALID_CLIENT_DATA", "Malformed WebAuthn clientDataJSON.");
  }
  if (parsed.type !== params.expectedType) {
    throw new AppError(401, "WEBAUTHN_TYPE_MISMATCH", "Invalid WebAuthn ceremony type.");
  }
  if (parsed.challenge !== params.expectedChallenge) {
    throw new AppError(401, "WEBAUTHN_CHALLENGE_MISMATCH", "WebAuthn challenge mismatch.");
  }
  let originHost = "";
  try {
    originHost = new URL(parsed.origin || "").hostname.toLowerCase();
  } catch {
    throw new AppError(401, "WEBAUTHN_INVALID_ORIGIN", "Invalid WebAuthn origin.");
  }
  const rp = params.expectedRpId.toLowerCase();
  if (originHost !== rp && !originHost.endsWith(`.${rp}`)) {
    throw new AppError(401, "WEBAUTHN_ORIGIN_MISMATCH", "WebAuthn origin does not match RP ID.");
  }
  if (authDataBuf.length < 37) {
    throw new AppError(400, "INVALID_AUTH_DATA", "Authenticator data too short.");
  }
  const expectedRpHash = crypto3.createHash("sha256").update(rp).digest();
  const actualRpHash = authDataBuf.subarray(0, 32);
  if (!crypto3.timingSafeEqual(expectedRpHash, actualRpHash)) {
    throw new AppError(401, "WEBAUTHN_RP_HASH_MISMATCH", "RP ID hash verification failed.");
  }
  const flags = authDataBuf[32];
  const userPresent = (flags & 1) !== 0;
  if (!userPresent) {
    throw new AppError(401, "WEBAUTHN_USER_NOT_PRESENT", "User presence flag missing.");
  }
  const signCount = authDataBuf.readUInt32BE(33);
  return { clientDataBuf, authDataBuf, signCount };
}
async function verifyPasskeyRegistration(input) {
  let claims;
  try {
    claims = jwt2.verify(input.challengeToken, env.JWT_ACCESS_SECRET);
  } catch {
    throw new AppError(401, "CHALLENGE_EXPIRED", "Passkey setup timed out. Please try again.");
  }
  if (claims.typ !== "webauthn_challenge" || claims.purpose !== "register") {
    throw new AppError(401, "INVALID_CHALLENGE", "Invalid Passkey registration token.");
  }
  const { signCount } = verifyClientDataAndAuthData({
    clientDataJSON: input.clientDataJSON,
    authenticatorData: input.authenticatorData,
    expectedType: "webauthn.create",
    expectedChallenge: claims.challenge,
    expectedRpId: claims.rpId
  });
  try {
    const spkiDer = fromBase64Url(input.publicKeySpki);
    crypto3.createPublicKey({ key: spkiDer, format: "der", type: "spki" });
  } catch {
    throw new AppError(400, "INVALID_PUBLIC_KEY", "Unsupported or malformed Passkey public key.");
  }
  const db = getDb();
  const dup = await db.query("SELECT id FROM user_passkeys WHERE credential_id = $1", [
    input.credentialId
  ]);
  if (dup.rows.length > 0) {
    throw new AppError(409, "PASSKEY_ALREADY_REGISTERED", "This Passkey is already registered.");
  }
  let user;
  let token;
  let starterDevice;
  if (claims.existingUserId) {
    const loaded = await loadAuthUserProfile(claims.existingUserId);
    if (!loaded) throw new AppError(401, "ACCOUNT_INACTIVE", "Account not active.");
    user = loaded;
    token = signSessionToken(user);
  } else if (claims.newAccount) {
    const reg = await registerAccount({
      fullName: claims.newAccount.fullName,
      email: claims.newAccount.email,
      password: `Pk_${generateSecureToken(20)}!`,
      workspaceName: claims.newAccount.workspaceName,
      cityId: claims.newAccount.cityId
    });
    user = reg.user;
    token = reg.token;
    starterDevice = reg.starterDevice;
  } else {
    throw new AppError(400, "INVALID_CHALLENGE", "Missing target account in challenge.");
  }
  await db.query(
    `INSERT INTO user_passkeys (user_id, credential_id, public_key_spki, algorithm, sign_count, device_label, last_used_at)
     VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
    [
      user.id,
      input.credentialId,
      input.publicKeySpki,
      input.algorithm ?? -7,
      signCount,
      (input.deviceLabel || "Biometric Passkey").slice(0, 120)
    ]
  );
  await db.query(
    `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
     VALUES ($1, $2, $3, 'PASSKEY_REGISTERED', 'user_passkeys', $4, $5)`,
    [
      user.activeWorkspaceId,
      user.id,
      user.email,
      input.credentialId.slice(0, 48),
      JSON.stringify({ algorithm: input.algorithm ?? -7, rpId: claims.rpId })
    ]
  );
  return { user, token, starterDevice, credentialId: input.credentialId };
}
async function buildPasskeyLoginOptions(params) {
  const db = getDb();
  const challenge = toBase64Url(crypto3.randomBytes(32));
  const credIds = new Set(params.knownCredentialIds?.filter(Boolean) ?? []);
  if (params.email && params.email.trim()) {
    const res = await db.query(
      `SELECT pk.credential_id
       FROM user_passkeys pk
       JOIN users u ON u.id = pk.user_id
       WHERE LOWER(u.email) = $1 AND u.is_active = TRUE`,
      [params.email.trim().toLowerCase()]
    );
    for (const r of res.rows) credIds.add(r.credential_id);
  }
  const claims = {
    typ: "webauthn_challenge",
    purpose: "authenticate",
    challenge,
    rpId: params.rpId
  };
  const challengeToken = jwt2.sign(claims, env.JWT_ACCESS_SECRET, { expiresIn: "5m" });
  return {
    challengeToken,
    options: {
      challenge,
      rpId: params.rpId,
      timeout: 6e4,
      userVerification: "preferred",
      allowCredentials: Array.from(credIds).map((id) => ({
        id,
        type: "public-key"
      }))
    }
  };
}
async function verifyPasskeyAuthentication(input) {
  let claims;
  try {
    claims = jwt2.verify(input.challengeToken, env.JWT_ACCESS_SECRET);
  } catch {
    throw new AppError(401, "CHALLENGE_EXPIRED", "Passkey sign-in timed out. Please try again.");
  }
  if (claims.typ !== "webauthn_challenge" || claims.purpose !== "authenticate") {
    throw new AppError(401, "INVALID_CHALLENGE", "Invalid Passkey sign-in token.");
  }
  const db = getDb();
  const keyRes = await db.query(
    `SELECT pk.id, pk.user_id, pk.public_key_spki, pk.sign_count::text AS sign_count, u.is_active
     FROM user_passkeys pk
     JOIN users u ON u.id = pk.user_id
     WHERE pk.credential_id = $1`,
    [input.credentialId]
  );
  const row = keyRes.rows[0];
  if (!row) {
    throw new AppError(
      404,
      "PASSKEY_NOT_FOUND",
      "No SinagGrid Passkey found for this credential. Create a Passkey first."
    );
  }
  if (!row.is_active) {
    throw new AppError(403, "ACCOUNT_SUSPENDED", "This account has been suspended.");
  }
  const { clientDataBuf, authDataBuf, signCount } = verifyClientDataAndAuthData({
    clientDataJSON: input.clientDataJSON,
    authenticatorData: input.authenticatorData,
    expectedType: "webauthn.get",
    expectedChallenge: claims.challenge,
    expectedRpId: claims.rpId
  });
  const clientDataHash = crypto3.createHash("sha256").update(clientDataBuf).digest();
  const signedPayload = Buffer.concat([authDataBuf, clientDataHash]);
  const publicKey = crypto3.createPublicKey({
    key: fromBase64Url(row.public_key_spki),
    format: "der",
    type: "spki"
  });
  const sigBuf = fromBase64Url(input.signature);
  const validSignature = crypto3.verify("sha256", signedPayload, publicKey, sigBuf);
  if (!validSignature) {
    throw new AppError(401, "INVALID_PASSKEY_SIGNATURE", "Cryptographic Passkey signature invalid.");
  }
  const prevCount = Number(row.sign_count || 0);
  const nextCount = signCount > prevCount ? signCount : prevCount;
  await db.query(
    "UPDATE user_passkeys SET sign_count = $1, last_used_at = NOW() WHERE id = $2",
    [nextCount, row.id]
  );
  await db.query("UPDATE users SET last_login_at = NOW() WHERE id = $1", [row.user_id]);
  const user = await loadAuthUserProfile(row.user_id);
  if (!user) throw new AppError(401, "ACCOUNT_INACTIVE", "Account is not active.");
  await db.query(
    `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
     VALUES ($1, $2, $3, 'USER_PASSKEY_LOGIN', 'user_passkeys', $4, $5)`,
    [
      user.activeWorkspaceId,
      user.id,
      user.email,
      input.credentialId.slice(0, 48),
      JSON.stringify({ rpId: claims.rpId, workspace: user.activeWorkspaceName })
    ]
  );
  return { user, token: signSessionToken(user) };
}

// src/services/microgrid.service.ts
function determineOperatingMode(solarPowerW, loadPowerW, socPct, tempC, reserveSocPct) {
  if (tempC >= 46) return "THERMAL_PROTECT";
  if (socPct <= Math.max(reserveSocPct + 10, 35)) return "BROWNOUT_CRITICAL";
  if (socPct < 65 && solarPowerW < loadPowerW) return "ECO_SHED";
  if (solarPowerW >= loadPowerW + 0.5) return "SOLAR_SURPLUS";
  return "BALANCED";
}
function computeRuntimeAnalytics(params) {
  const netPowerW = Number((params.solarPowerW - params.loadPowerW).toFixed(2));
  const usablePct = Math.max(0, params.batterySocPct - params.reserveSocPct) / 100;
  const remainingWh = Number((params.batteryCapacityWh * usablePct).toFixed(2));
  const missingWh = Number((params.batteryCapacityWh * ((100 - params.batterySocPct) / 100)).toFixed(2));
  let estimatedRuntimeHours = null;
  let estimatedTimeToFullHours = null;
  if (netPowerW < -0.05) {
    estimatedRuntimeHours = Number((remainingWh / Math.abs(netPowerW)).toFixed(1));
  } else if (netPowerW > 0.05 && missingWh > 0.1) {
    estimatedTimeToFullHours = Number((missingWh / netPowerW).toFixed(1));
  }
  const estimatedSavingsPhp = Number((params.totalSolarKwh * params.utilityRatePhp).toFixed(2));
  return {
    netPowerW,
    remainingWh,
    estimatedRuntimeHours,
    estimatedTimeToFullHours,
    estimatedSavingsPhp
  };
}
async function applyPriorityLoadShedding(tx, deviceId, batterySocPct, tempCelsius, reserveSocPct) {
  const zRes = await tx.query(
    "SELECT * FROM load_zones WHERE device_id = $1 ORDER BY priority_tier ASC, channel_num ASC",
    [deviceId]
  );
  const thermalEmergency = tempCelsius >= 46;
  const updatedZones = [];
  for (const z3 of zRes.rows) {
    const shedBelow = Number(z3.shed_below_soc_pct);
    const restoreAbove = Number(z3.restore_above_soc_pct);
    let nextState = z3.current_state;
    let shedByAuto = z3.shed_by_automation;
    if (z3.priority_tier === 1) {
      if (batterySocPct <= reserveSocPct - 5) {
        nextState = false;
        shedByAuto = true;
      } else {
        nextState = true;
        shedByAuto = false;
      }
    } else if (!z3.manual_override) {
      if (thermalEmergency || batterySocPct < shedBelow) {
        nextState = false;
        shedByAuto = true;
      } else if (z3.shed_by_automation && batterySocPct >= restoreAbove) {
        nextState = true;
        shedByAuto = false;
      } else if (!z3.shed_by_automation && batterySocPct >= shedBelow) {
        nextState = true;
      }
    }
    if (nextState !== z3.current_state || shedByAuto !== z3.shed_by_automation) {
      await tx.query(
        `UPDATE load_zones
         SET current_state = $1, shed_by_automation = $2, updated_at = NOW()
         WHERE id = $3`,
        [nextState, shedByAuto, z3.id]
      );
    }
    updatedZones.push({ ...z3, current_state: nextState, shed_by_automation: shedByAuto });
  }
  return updatedZones;
}
async function emitAlertIfNeeded(tx, deviceId, alertType, severity, message) {
  const existing = await tx.query(
    `SELECT id FROM alerts_events
     WHERE device_id = $1 AND alert_type = $2 AND resolved = FALSE
     LIMIT 1`,
    [deviceId, alertType]
  );
  if (existing.rows.length > 0) return;
  await tx.query(
    `INSERT INTO alerts_events (device_id, alert_type, severity, message)
     VALUES ($1, $2, $3, $4)`,
    [deviceId, alertType, severity, message]
  );
}
async function authenticateDevice(tx, deviceCode, apiKey) {
  const res = await tx.query("SELECT * FROM devices WHERE device_code = $1", [deviceCode.trim()]);
  const dev = res.rows[0];
  if (!dev || sha256Hex(apiKey.trim()) !== dev.api_key_hash) {
    throw new AppError(401, "INVALID_DEVICE_CREDENTIALS", "Invalid ESP32 device code or API key.");
  }
  return dev;
}
async function recordTelemetryTx(tx, device, input) {
  const solarPowerW = Number((input.solarVoltageV * input.solarCurrentA).toFixed(2));
  const loadPowerW = Number((input.loadVoltageV * input.loadCurrentA).toFixed(2));
  const reserve = Number(device.reserve_soc_pct);
  const zones = await applyPriorityLoadShedding(
    tx,
    device.id,
    input.batterySocPct,
    input.tempCelsius,
    reserve
  );
  const mode = determineOperatingMode(
    solarPowerW,
    loadPowerW,
    input.batterySocPct,
    input.tempCelsius,
    reserve
  );
  const inserted = await tx.query(
    `INSERT INTO telemetry_readings (
       device_id, solar_voltage_v, solar_current_a, solar_power_w,
       load_voltage_v, load_current_a, load_power_w,
       battery_voltage_v, battery_soc_pct, temp_celsius, ldr_light_pct,
       operating_mode, synced_from_offline, recorded_at
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,COALESCE($14::timestamptz, NOW()))
     RETURNING id`,
    [
      device.id,
      input.solarVoltageV,
      input.solarCurrentA,
      solarPowerW,
      input.loadVoltageV,
      input.loadCurrentA,
      loadPowerW,
      input.batteryVoltageV,
      input.batterySocPct,
      input.tempCelsius,
      input.ldrLightPct ?? 50,
      mode,
      Boolean(input.syncedFromOffline),
      input.recordedAt ?? null
    ]
  );
  const deltaKwh = Number((solarPowerW * (5 / 60) / 1e3).toFixed(5));
  await tx.query(
    `UPDATE devices
     SET total_solar_kwh = total_solar_kwh + $1, is_online = TRUE, last_seen_at = NOW()
     WHERE id = $2`,
    [deltaKwh, device.id]
  );
  if (input.tempCelsius >= 46) {
    await emitAlertIfNeeded(
      tx,
      device.id,
      "THERMAL_OVERHEAT",
      "CRITICAL",
      `Battery enclosure reached ${input.tempCelsius.toFixed(1)}\xB0C! Non-critical relays shed automatically.`
    );
  }
  if (input.batterySocPct <= 35) {
    await emitAlertIfNeeded(
      tx,
      device.id,
      "BROWNOUT_LOW_BATTERY",
      "CRITICAL",
      `Battery dropped to ${input.batterySocPct.toFixed(0)}%. Tier 2 & Tier 3 loads shed to preserve Tier 1 Emergency power.`
    );
  } else if (input.batterySocPct < 65 && solarPowerW < loadPowerW) {
    await emitAlertIfNeeded(
      tx,
      device.id,
      "ECO_LOAD_SHED",
      "WARNING",
      `Solar generation (${solarPowerW}W) below load (${loadPowerW}W) at ${input.batterySocPct.toFixed(0)}% SoC. Tier 3 Comfort shed.`
    );
  }
  if ((input.ldrLightPct ?? 0) >= 70 && solarPowerW < 0.8) {
    await emitAlertIfNeeded(
      tx,
      device.id,
      "SOLAR_SHADING_FAULT",
      "WARNING",
      `High ambient sunlight (${input.ldrLightPct}%) detected by LDR, but solar output is only ${solarPowerW}W. Check panel shading or wiring.`
    );
  }
  return { readingId: inserted.rows[0].id, operatingMode: mode, zones };
}
async function ingestTelemetry(deviceCode, apiKey, input) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const dev = await authenticateDevice(tx, deviceCode, apiKey);
    const result = await recordTelemetryTx(tx, dev, input);
    const cmdRes = await tx.query(
      `SELECT id, command_type, payload
       FROM device_commands
       WHERE device_id = $1 AND status = 'PENDING'
       ORDER BY created_at ASC LIMIT 10`,
      [dev.id]
    );
    if (cmdRes.rows.length > 0) {
      const ids = cmdRes.rows.map((c) => c.id);
      await tx.query(
        `UPDATE device_commands SET status = 'ACKED', acked_at = NOW() WHERE id = ANY($1::uuid[])`,
        [ids]
      );
    }
    return {
      readingId: result.readingId,
      operatingMode: result.operatingMode,
      pendingCommands: cmdRes.rows,
      zones: result.zones.map((z3) => ({
        channelNum: z3.channel_num,
        priorityTier: z3.priority_tier,
        relayGpio: z3.relay_gpio,
        desiredState: z3.current_state,
        manualOverride: z3.manual_override,
        shedBelowSocPct: Number(z3.shed_below_soc_pct),
        restoreAboveSocPct: Number(z3.restore_above_soc_pct)
      }))
    };
  });
}
async function ingestOfflineBatch(deviceCode, apiKey, readings) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const dev = await authenticateDevice(tx, deviceCode, apiKey);
    let syncedCount = 0;
    for (const r of readings) {
      await recordTelemetryTx(tx, dev, { ...r, syncedFromOffline: true });
      syncedCount++;
    }
    await emitAlertIfNeeded(
      tx,
      dev.id,
      "OFFLINE_BUFFER_SYNCED",
      "INFO",
      `ESP32 reconnected to Wi-Fi and synced ${syncedCount} buffered LittleFS telemetry snapshot(s) with zero data loss.`
    );
    return { syncedCount };
  });
}
async function getDashboardSnapshot(deviceCode = "SG-HOUSE-01") {
  const db = getDb();
  const devRes = await db.query("SELECT * FROM devices WHERE device_code = $1", [deviceCode]);
  const dev = devRes.rows[0];
  if (!dev) throw new AppError(404, "DEVICE_NOT_FOUND", "SinagGrid device not found.");
  const [historyRes, zonesRes, alertsRes, cmdsRes] = await Promise.all([
    db.query(
      `SELECT * FROM telemetry_readings
       WHERE device_id = $1
       ORDER BY recorded_at DESC, id DESC
       LIMIT 24`,
      [dev.id]
    ),
    db.query(
      `SELECT * FROM load_zones
       WHERE device_id = $1
       ORDER BY priority_tier ASC, channel_num ASC`,
      [dev.id]
    ),
    db.query(
      `SELECT id, alert_type, severity, message, resolved, created_at
       FROM alerts_events
       WHERE device_id = $1
       ORDER BY resolved ASC, created_at DESC
       LIMIT 15`,
      [dev.id]
    ),
    db.query(
      `SELECT id, command_type, payload, status, created_at
       FROM device_commands
       WHERE device_id = $1
       ORDER BY created_at DESC
       LIMIT 10`,
      [dev.id]
    )
  ]);
  const history = historyRes.rows.reverse().map((r) => ({
    id: r.id,
    solarVoltageV: Number(r.solar_voltage_v),
    solarCurrentA: Number(r.solar_current_a),
    solarPowerW: Number(r.solar_power_w),
    loadVoltageV: Number(r.load_voltage_v),
    loadCurrentA: Number(r.load_current_a),
    loadPowerW: Number(r.load_power_w),
    batteryVoltageV: Number(r.battery_voltage_v),
    batterySocPct: Number(r.battery_soc_pct),
    tempCelsius: Number(r.temp_celsius),
    ldrLightPct: Number(r.ldr_light_pct),
    operatingMode: r.operating_mode,
    syncedFromOffline: r.synced_from_offline,
    recordedAt: r.recorded_at
  }));
  const latest = history[history.length - 1] ?? {
    solarVoltageV: 0,
    solarCurrentA: 0,
    solarPowerW: 0,
    loadVoltageV: 0,
    loadCurrentA: 0,
    loadPowerW: 0,
    batteryVoltageV: 3.7,
    batterySocPct: 50,
    tempCelsius: 30,
    ldrLightPct: 50,
    operatingMode: "BALANCED",
    syncedFromOffline: false,
    recordedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  const analytics = computeRuntimeAnalytics({
    batteryCapacityWh: Number(dev.battery_capacity_wh),
    reserveSocPct: Number(dev.reserve_soc_pct),
    batterySocPct: latest.batterySocPct,
    solarPowerW: latest.solarPowerW,
    loadPowerW: latest.loadPowerW,
    totalSolarKwh: Number(dev.total_solar_kwh),
    utilityRatePhp: Number(dev.utility_rate_php)
  });
  const allZonesTotalW = zonesRes.rows.reduce((sum, z3) => sum + Number(z3.estimated_watts), 0);
  const activeZonesW = zonesRes.rows.filter((z3) => z3.current_state).reduce((sum, z3) => sum + Number(z3.estimated_watts), 0);
  const unoptimizedRuntimeHrs = allZonesTotalW > 0 ? Number((analytics.remainingWh / allZonesTotalW).toFixed(1)) : 0;
  const protectedRuntimeHrs = activeZonesW > 0 ? Number((analytics.remainingWh / activeZonesW).toFixed(1)) : 0;
  return {
    device: {
      id: dev.id,
      deviceCode: dev.device_code,
      houseName: dev.house_name,
      locationLabel: dev.location_label,
      batteryCapacityWh: Number(dev.battery_capacity_wh),
      reserveSocPct: Number(dev.reserve_soc_pct),
      utilityRatePhp: Number(dev.utility_rate_php),
      totalSolarKwh: Number(dev.total_solar_kwh),
      firmwareVersion: dev.firmware_version,
      isOnline: dev.is_online,
      lastSeenAt: dev.last_seen_at
    },
    latest,
    analytics: {
      ...analytics,
      unoptimizedRuntimeHrs,
      protectedRuntimeHrs,
      runtimeBonusPct: unoptimizedRuntimeHrs > 0 ? Math.max(0, Math.round((protectedRuntimeHrs - unoptimizedRuntimeHrs) / unoptimizedRuntimeHrs * 100)) : 0
    },
    zones: zonesRes.rows.map((z3) => ({
      id: z3.id,
      channelNum: z3.channel_num,
      zoneName: z3.zone_name,
      applianceHint: z3.appliance_hint,
      priorityTier: z3.priority_tier,
      relayGpio: z3.relay_gpio,
      currentState: z3.current_state,
      shedByAutomation: z3.shed_by_automation,
      manualOverride: z3.manual_override,
      shedBelowSocPct: Number(z3.shed_below_soc_pct),
      restoreAboveSocPct: Number(z3.restore_above_soc_pct),
      estimatedWatts: Number(z3.estimated_watts)
    })),
    history,
    alerts: alertsRes.rows,
    recentCommands: cmdsRes.rows
  };
}
async function updateZoneControl(deviceCode, channelNum, updates) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const devRes = await tx.query(
      "SELECT id FROM devices WHERE device_code = $1",
      [deviceCode]
    );
    const dev = devRes.rows[0];
    if (!dev) throw new AppError(404, "DEVICE_NOT_FOUND", "Device not found.");
    const zRes = await tx.query(
      "SELECT * FROM load_zones WHERE device_id = $1 AND channel_num = $2 FOR UPDATE",
      [dev.id, channelNum]
    );
    const zone = zRes.rows[0];
    if (!zone) throw new AppError(404, "ZONE_NOT_FOUND", "Load zone not found.");
    const nextState = updates.currentState ?? zone.current_state;
    const nextManual = updates.manualOverride ?? zone.manual_override;
    const nextShed = updates.shedBelowSocPct ?? Number(zone.shed_below_soc_pct);
    const nextRestore = Math.max(
      nextShed + 5,
      updates.restoreAboveSocPct ?? Number(zone.restore_above_soc_pct)
    );
    await tx.query(
      `UPDATE load_zones
       SET current_state = $1,
           manual_override = $2,
           shed_by_automation = CASE WHEN $2 THEN FALSE ELSE shed_by_automation END,
           shed_below_soc_pct = $3,
           restore_above_soc_pct = $4,
           updated_at = NOW()
       WHERE id = $5`,
      [nextState, nextManual, nextShed, nextRestore, zone.id]
    );
    await tx.query(
      `INSERT INTO device_commands (device_id, command_type, payload, status)
       VALUES ($1, 'ZONE_UPDATE', $2, 'PENDING')`,
      [
        dev.id,
        JSON.stringify({
          channelNum,
          relayGpio: zone.relay_gpio,
          currentState: nextState,
          manualOverride: nextManual,
          shedBelowSocPct: nextShed,
          restoreAboveSocPct: nextRestore
        })
      ]
    );
    await tx.query(
      `INSERT INTO audit_logs (actor_email, action, entity_type, entity_id, details)
       VALUES ('homeowner@sinaggrid.ph', 'ZONE_CONTROL_UPDATED', 'load_zones', $1, $2)`,
      [zone.id, JSON.stringify({ channelNum, nextState, nextManual, nextShed, nextRestore })]
    );
    return { updated: true };
  });
}
async function updateDeviceSettings(deviceCode, updates) {
  const db = getDb();
  const res = await db.query(
    `UPDATE devices
     SET house_name = COALESCE($1, house_name),
         city_id = COALESCE($2, city_id),
         utility_rate_php = COALESCE($3, utility_rate_php),
         battery_capacity_wh = COALESCE($4, battery_capacity_wh),
         reserve_soc_pct = COALESCE($5, reserve_soc_pct)
     WHERE device_code = $6
     RETURNING id`,
    [
      updates.houseName ?? null,
      updates.cityId ?? null,
      updates.utilityRatePhp ?? null,
      updates.batteryCapacityWh ?? null,
      updates.reserveSocPct ?? null,
      deviceCode
    ]
  );
  if (res.rows.length === 0) throw new AppError(404, "DEVICE_NOT_FOUND", "Device not found.");
  return { updated: true };
}
async function resolveAlert(alertId) {
  const db = getDb();
  const res = await db.query(
    `UPDATE alerts_events SET resolved = TRUE, resolved_at = NOW() WHERE id = $1 RETURNING id`,
    [alertId]
  );
  if (res.rows.length === 0) throw new AppError(404, "ALERT_NOT_FOUND", "Alert not found.");
  return { resolved: true };
}
async function runHardwareSimulation(deviceCode, scenario) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const devRes = await tx.query("SELECT id, reserve_soc_pct, total_solar_kwh FROM devices WHERE device_code = $1", [deviceCode]);
    const dev = devRes.rows[0];
    if (!dev) throw new AppError(404, "DEVICE_NOT_FOUND", "Device not found.");
    await tx.query("UPDATE load_zones SET manual_override = FALSE WHERE device_id = $1", [dev.id]);
    if (scenario === "OFFLINE_BURST_SYNC") {
      const now = Date.now();
      const batch = [
        { solarVoltageV: 4.1, solarCurrentA: 0.35, loadVoltageV: 5, loadCurrentA: 0.52, batteryVoltageV: 3.84, batterySocPct: 68, tempCelsius: 33.4, ldrLightPct: 48, syncedFromOffline: true, recordedAt: new Date(now - 18e4).toISOString() },
        { solarVoltageV: 2.9, solarCurrentA: 0.18, loadVoltageV: 5, loadCurrentA: 0.48, batteryVoltageV: 3.79, batterySocPct: 62, tempCelsius: 34, ldrLightPct: 26, syncedFromOffline: true, recordedAt: new Date(now - 12e4).toISOString() },
        { solarVoltageV: 2.4, solarCurrentA: 0.12, loadVoltageV: 5, loadCurrentA: 0.34, batteryVoltageV: 3.76, batterySocPct: 58, tempCelsius: 33.8, ldrLightPct: 20, syncedFromOffline: true, recordedAt: new Date(now - 6e4).toISOString() },
        { solarVoltageV: 4.9, solarCurrentA: 0.55, loadVoltageV: 5, loadCurrentA: 0.42, batteryVoltageV: 3.81, batterySocPct: 64, tempCelsius: 33.2, ldrLightPct: 65, syncedFromOffline: true, recordedAt: new Date(now).toISOString() }
      ];
      for (const r of batch) {
        await recordTelemetryTx(tx, dev, r);
      }
      await emitAlertIfNeeded(
        tx,
        dev.id,
        "OFFLINE_BUFFER_SYNCED",
        "INFO",
        "Simulated Typhoon Wi-Fi Drop: 4 LittleFS offline snapshots batch-synced cleanly with zero data loss."
      );
      return { scenario, syncedCount: batch.length };
    }
    const presets = {
      SUNNY_NOON: {
        solarVoltageV: 5.85,
        solarCurrentA: 1.02,
        loadVoltageV: 5.02,
        loadCurrentA: 0.72,
        batteryVoltageV: 4.12,
        batterySocPct: 88,
        tempCelsius: 34.2,
        ldrLightPct: 94
      },
      CLOUDY_AFTERNOON: {
        solarVoltageV: 4.15,
        solarCurrentA: 0.36,
        loadVoltageV: 5,
        loadCurrentA: 0.54,
        batteryVoltageV: 3.78,
        batterySocPct: 57,
        tempCelsius: 32.6,
        ldrLightPct: 38
      },
      TYPHOON_BROWNOUT: {
        solarVoltageV: 1.4,
        solarCurrentA: 0.05,
        loadVoltageV: 4.96,
        loadCurrentA: 0.24,
        batteryVoltageV: 3.56,
        batterySocPct: 32,
        tempCelsius: 29.8,
        ldrLightPct: 12
      },
      THERMAL_OVERHEAT: {
        solarVoltageV: 5.4,
        solarCurrentA: 0.75,
        loadVoltageV: 4.98,
        loadCurrentA: 0.26,
        batteryVoltageV: 3.92,
        batterySocPct: 71,
        tempCelsius: 48.6,
        ldrLightPct: 86
      }
    };
    const p = presets[scenario];
    if (scenario === "SUNNY_NOON") {
      await tx.query("UPDATE alerts_events SET resolved = TRUE, resolved_at = NOW() WHERE device_id = $1 AND resolved = FALSE", [dev.id]);
    }
    const res = await recordTelemetryTx(tx, dev, p);
    return { scenario, operatingMode: res.operatingMode };
  });
}

// src/services/weather.service.ts
var PHILIPPINE_CITIES = [
  { id: "tacloban", name: "Tacloban City, Leyte", region: "Eastern Visayas (Region VIII)", lat: 11.2447, lon: 125.0038 },
  { id: "ormoc", name: "Ormoc City, Leyte", region: "Eastern Visayas (Region VIII)", lat: 11.005, lon: 124.6075 },
  { id: "baybay", name: "Baybay City, Leyte", region: "Eastern Visayas (Region VIII)", lat: 10.6785, lon: 124.8006 },
  { id: "palo", name: "Palo / Tanauan, Leyte", region: "Eastern Visayas (Region VIII)", lat: 11.1575, lon: 124.9908 },
  { id: "maasin", name: "Maasin City, Southern Leyte", region: "Eastern Visayas (Region VIII)", lat: 10.1335, lon: 124.8447 },
  { id: "manila", name: "Metro Manila", region: "NCR", lat: 14.5995, lon: 120.9842 },
  { id: "bulacan", name: "Malolos, Bulacan", region: "Central Luzon", lat: 14.8433, lon: 120.8114 },
  { id: "cavite", name: "Dasmari\xF1as, Cavite", region: "CALABARZON", lat: 14.3294, lon: 120.9367 },
  { id: "cebu", name: "Cebu City", region: "Central Visayas", lat: 10.3157, lon: 123.8854 },
  { id: "davao", name: "Davao City", region: "Davao Region", lat: 7.1907, lon: 125.4553 },
  { id: "iloilo", name: "Iloilo City", region: "Western Visayas", lat: 10.7202, lon: 122.5621 },
  { id: "baguio", name: "Baguio City", region: "CAR", lat: 16.4023, lon: 120.596 },
  { id: "cdo", name: "Cagayan de Oro", region: "Northern Mindanao", lat: 8.4542, lon: 124.6319 }
];
function describeWmoCode(code) {
  if (code === 0) return "Clear Sky";
  if (code <= 3) return "Partly Cloudy";
  if (code <= 48) return "Overcast / Fog";
  if (code <= 57) return "Light Drizzle";
  if (code <= 67) return "Moderate to Heavy Rain";
  if (code <= 82) return "Rain Showers";
  if (code >= 95) return "Thunderstorm / Squall";
  return "Tropical Cloud Cover";
}
function assessWeatherPolicy(params) {
  const isStorm = params.peakRainProbPct >= 75 || params.windKmh >= 42 || params.precipitationMm >= 6;
  const isCloudy = !isStorm && (params.peakRainProbPct >= 45 || params.avgCloudCoverPct >= 70);
  if (isStorm) {
    return {
      riskLevel: "STORM_ALERT",
      solarOutlook: "TYPHOON_RISK",
      stormReserveRecommended: true,
      recommendedTier2ShedPct: 55,
      recommendedTier3ShedPct: 80,
      recommendedReservePct: 25,
      adviceFil: "Mataas ang tsansa ng malakas na ulan o bagyo sa susunod na 12 oras. I-activate na ang Storm Reserve Mode para mas maagang makapag-ipon ng battery bago mag-brownout!",
      adviceEn: "High probability of heavy rain or tropical storm in the next 12 hours. Activate Storm Reserve Mode now to preserve maximum battery before a grid outage hits."
    };
  }
  if (isCloudy) {
    return {
      riskLevel: "CLOUDY_WATCH",
      solarOutlook: "POOR_RAINY",
      stormReserveRecommended: false,
      recommendedTier2ShedPct: 45,
      recommendedTier3ShedPct: 70,
      recommendedReservePct: 18,
      adviceFil: "Maulap o may posibleng pag-ulan ngayong araw \u2014 bahagyang hihina ang solar charging. Mainam ang bahagyang tipid threshold sa Porch Light (70%).",
      adviceEn: "Cloudy sky or scattered rain expected \u2014 solar harvest may dip. A slightly conservative Porch cutoff (70%) helps maintain full evening reserves."
    };
  }
  return {
    riskLevel: "CLEAR_HARVEST",
    solarOutlook: params.avgCloudCoverPct <= 35 ? "EXCELLENT" : "MODERATE",
    stormReserveRecommended: false,
    recommendedTier2ShedPct: 40,
    recommendedTier3ShedPct: 65,
    recommendedReservePct: 15,
    adviceFil: "Maganda ang panahon para sa solar charging! Pwedeng manatili sa Normal Balanced Mode (Porch 65%, Sala/Fan 40%).",
    adviceEn: "Favorable Philippine sunlight window for solar harvesting. Normal Balanced Mode (Porch 65%, Living/Fan 40%) is optimal."
  };
}
var weatherCache = /* @__PURE__ */ new Map();
function buildSimulatedTyphoonWeather(city) {
  const now = /* @__PURE__ */ new Date();
  const hourly = Array.from({ length: 12 }, (_, i) => {
    const dt = new Date(now.getTime() + i * 36e5);
    const hr = String(dt.getHours()).padStart(2, "0") + ":00";
    return {
      timeIso: dt.toISOString(),
      hourLabel: hr,
      rainProbPct: Math.min(98, 72 + Math.round(Math.sin(i / 2.2) * 18 + i)),
      cloudCoverPct: Math.min(100, 90 + i % 10),
      solarRadiationWm2: Math.max(25, Math.round(130 - i * 8))
    };
  });
  const peakRainProbPct = Math.max(...hourly.map((h) => h.rainProbPct));
  const avgCloudCoverPct = Math.round(hourly.reduce((s, h) => s + h.cloudCoverPct, 0) / hourly.length);
  const peakSolarWm2 = Math.max(...hourly.map((h) => h.solarRadiationWm2));
  return {
    source: "typhoon-simulation",
    city,
    fetchedAt: now.toISOString(),
    current: {
      tempC: 26.4,
      cloudCoverPct: 96,
      precipitationMm: 11.4,
      windKmh: 58.2,
      weatherLabel: "Simulated Tropical Storm / Heavy Rain"
    },
    next12h: { peakRainProbPct, avgCloudCoverPct, peakSolarWm2, hourly },
    assessment: assessWeatherPolicy({
      peakRainProbPct,
      avgCloudCoverPct,
      windKmh: 58.2,
      precipitationMm: 11.4
    })
  };
}
async function getPhilippineWeatherIntelligence(cityId = "manila", simulateTyphoon = false) {
  const city = PHILIPPINE_CITIES.find((c) => c.id === cityId.toLowerCase()) ?? PHILIPPINE_CITIES[0];
  if (simulateTyphoon) {
    return buildSimulatedTyphoonWeather(city);
  }
  const cached = weatherCache.get(city.id);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.report;
  }
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,cloud_cover,precipitation,wind_speed_10m,weather_code&hourly=precipitation_probability,cloud_cover,shortwave_radiation&forecast_days=2&timezone=Asia%2FManila`;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5e3);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
    const json = await res.json();
    const cur = json.current ?? {};
    const times = json.hourly?.time ?? [];
    const rains = json.hourly?.precipitation_probability ?? [];
    const clouds = json.hourly?.cloud_cover ?? [];
    const rads = json.hourly?.shortwave_radiation ?? [];
    const currentPrefix = (cur.time ?? "").slice(0, 13);
    let startIdx = times.findIndex((t) => t.startsWith(currentPrefix));
    if (startIdx < 0) startIdx = 0;
    const hourly = [];
    for (let i = startIdx; i < Math.min(times.length, startIdx + 12); i++) {
      hourly.push({
        timeIso: times[i],
        hourLabel: times[i].slice(11, 16),
        rainProbPct: Number(rains[i] ?? 0),
        cloudCoverPct: Number(clouds[i] ?? 0),
        solarRadiationWm2: Math.round(Number(rads[i] ?? 0))
      });
    }
    const peakRainProbPct = hourly.length ? Math.max(...hourly.map((h) => h.rainProbPct)) : 0;
    const avgCloudCoverPct = hourly.length ? Math.round(hourly.reduce((s, h) => s + h.cloudCoverPct, 0) / hourly.length) : Number(cur.cloud_cover ?? 40);
    const peakSolarWm2 = hourly.length ? Math.max(...hourly.map((h) => h.solarRadiationWm2)) : 500;
    const report = {
      source: "open-meteo-live",
      city,
      fetchedAt: (/* @__PURE__ */ new Date()).toISOString(),
      current: {
        tempC: Number(cur.temperature_2m ?? 30),
        cloudCoverPct: Number(cur.cloud_cover ?? 40),
        precipitationMm: Number(cur.precipitation ?? 0),
        windKmh: Number(cur.wind_speed_10m ?? 10),
        weatherLabel: describeWmoCode(Number(cur.weather_code ?? 1))
      },
      next12h: { peakRainProbPct, avgCloudCoverPct, peakSolarWm2, hourly },
      assessment: assessWeatherPolicy({
        peakRainProbPct,
        avgCloudCoverPct,
        windKmh: Number(cur.wind_speed_10m ?? 10),
        precipitationMm: Number(cur.precipitation ?? 0)
      })
    };
    weatherCache.set(city.id, { expiresAt: Date.now() + 10 * 6e4, report });
    return report;
  } catch {
    const now = /* @__PURE__ */ new Date();
    const hourly = Array.from({ length: 12 }, (_, i) => {
      const dt = new Date(now.getTime() + i * 36e5);
      return {
        timeIso: dt.toISOString(),
        hourLabel: String(dt.getHours()).padStart(2, "0") + ":00",
        rainProbPct: 25 + i % 4 * 5,
        cloudCoverPct: 45,
        solarRadiationWm2: Math.max(50, Math.round(580 - Math.abs(i - 4) * 90))
      };
    });
    return {
      source: "offline-fallback",
      city,
      fetchedAt: now.toISOString(),
      current: {
        tempC: 30.5,
        cloudCoverPct: 45,
        precipitationMm: 0,
        windKmh: 12,
        weatherLabel: "Partly Cloudy (Offline Fallback)"
      },
      next12h: { peakRainProbPct: 40, avgCloudCoverPct: 45, peakSolarWm2: 580, hourly },
      assessment: assessWeatherPolicy({
        peakRainProbPct: 40,
        avgCloudCoverPct: 45,
        windKmh: 12,
        precipitationMm: 0
      })
    };
  }
}
async function applyWeatherPolicyToDevice(deviceCode, cityId = "manila", simulateTyphoon = false) {
  const weather = await getPhilippineWeatherIntelligence(cityId, simulateTyphoon);
  const a = weather.assessment;
  const db = getDb();
  return db.transaction(async (tx) => {
    const devRes = await tx.query(
      "SELECT id FROM devices WHERE device_code = $1",
      [deviceCode]
    );
    const dev = devRes.rows[0];
    if (!dev) throw new AppError(404, "DEVICE_NOT_FOUND", "Device not found.");
    await tx.query("UPDATE devices SET reserve_soc_pct = $1 WHERE id = $2", [
      a.recommendedReservePct,
      dev.id
    ]);
    await tx.query(
      `UPDATE load_zones
       SET shed_below_soc_pct = $1, restore_above_soc_pct = $2, manual_override = FALSE, updated_at = NOW()
       WHERE device_id = $3 AND channel_num = 1`,
      [a.recommendedTier2ShedPct, Math.min(95, a.recommendedTier2ShedPct + 10), dev.id]
    );
    await tx.query(
      `UPDATE load_zones
       SET shed_below_soc_pct = $1, restore_above_soc_pct = $2, manual_override = FALSE, updated_at = NOW()
       WHERE device_id = $3 AND channel_num = 2`,
      [a.recommendedTier3ShedPct, Math.min(95, a.recommendedTier3ShedPct + 10), dev.id]
    );
    await tx.query(
      `INSERT INTO device_commands (device_id, command_type, payload, status)
       VALUES ($1, 'WEATHER_POLICY_SYNC', $2, 'PENDING')`,
      [
        dev.id,
        JSON.stringify({
          city: weather.city.name,
          riskLevel: a.riskLevel,
          tier2ShedBelow: a.recommendedTier2ShedPct,
          tier3ShedBelow: a.recommendedTier3ShedPct,
          reserveSocPct: a.recommendedReservePct
        })
      ]
    );
    const severity = a.riskLevel === "STORM_ALERT" ? "WARNING" : "INFO";
    const alertType = a.riskLevel === "STORM_ALERT" ? "TYPHOON_RESERVE_ACTIVATED" : "WEATHER_POLICY_APPLIED";
    await tx.query(
      `INSERT INTO alerts_events (device_id, alert_type, severity, message, resolved)
       VALUES ($1, $2, $3, $4, FALSE)`,
      [
        dev.id,
        alertType,
        severity,
        `[${weather.city.name} \xB7 ${a.riskLevel}] Proactive thresholds synced to ESP32: Porch <${a.recommendedTier3ShedPct}%, Living/Fan <${a.recommendedTier2ShedPct}%, Reserve ${a.recommendedReservePct}%.`
      ]
    );
    await tx.query(
      `INSERT INTO audit_logs (actor_email, action, entity_type, entity_id, details)
       VALUES ('weather-engine@sinaggrid.ph', 'WEATHER_POLICY_APPLIED', 'devices', $1, $2)`,
      [
        String(dev.id),
        JSON.stringify({ city: weather.city.id, simulateTyphoon, riskLevel: a.riskLevel })
      ]
    );
    return { applied: true, weather };
  });
}

// src/services/enterprise.service.ts
var PH_DOE_GRID_CO2_KG_PER_KWH = 0.7122;
async function assertDeviceInWorkspace(deviceCode, workspaceId) {
  const db = getDb();
  const res = await db.query(
    "SELECT workspace_id FROM devices WHERE device_code = $1",
    [deviceCode]
  );
  if (res.rows.length === 0) {
    throw new AppError(404, "DEVICE_NOT_FOUND", "Microgrid site not found.");
  }
  if (res.rows[0].workspace_id !== workspaceId) {
    throw new AppError(
      403,
      "WORKSPACE_ACCESS_DENIED",
      "This microgrid device belongs to a different project workspace."
    );
  }
}
async function resolveWorkspaceDeviceCode(workspaceId, requestedCode) {
  if (requestedCode && requestedCode.trim().length > 0) {
    await assertDeviceInWorkspace(requestedCode.trim(), workspaceId);
    return requestedCode.trim();
  }
  const db = getDb();
  const first = await db.query(
    "SELECT device_code FROM devices WHERE workspace_id = $1 ORDER BY created_at ASC LIMIT 1",
    [workspaceId]
  );
  if (first.rows.length === 0) {
    throw new AppError(
      404,
      "NO_DEVICES_IN_WORKSPACE",
      "No microgrid sites provisioned in this workspace yet."
    );
  }
  return first.rows[0].device_code;
}
async function assertAlertInWorkspace(alertId, workspaceId) {
  const db = getDb();
  const res = await db.query(
    `SELECT d.workspace_id
     FROM alerts_events a
     JOIN devices d ON d.id = a.device_id
     WHERE a.id = $1`,
    [alertId]
  );
  if (res.rows.length === 0) {
    throw new AppError(404, "ALERT_NOT_FOUND", "Alert not found.");
  }
  if (res.rows[0].workspace_id !== workspaceId) {
    throw new AppError(403, "WORKSPACE_ACCESS_DENIED", "Alert belongs to a different project workspace.");
  }
}
async function listFleetDevices(workspaceId) {
  const db = getDb();
  const devRes = await db.query(
    `SELECT id, device_code, house_name, location_label, city_id, site_tier,
            battery_capacity_wh, reserve_soc_pct, utility_rate_php, total_solar_kwh,
            firmware_version, is_online, last_seen_at, created_at
     FROM devices
     WHERE workspace_id = $1
     ORDER BY created_at ASC`,
    [workspaceId]
  );
  const enriched = await Promise.all(
    devRes.rows.map(async (d) => {
      const [latestRes, zonesRes, alertsRes] = await Promise.all([
        db.query(
          `SELECT solar_power_w, load_power_w, battery_soc_pct, temp_celsius, operating_mode, recorded_at
           FROM telemetry_readings WHERE device_id = $1 ORDER BY recorded_at DESC LIMIT 1`,
          [d.id]
        ),
        db.query(
          `SELECT COUNT(*)::text AS total,
                  COUNT(*) FILTER (WHERE current_state = TRUE)::text AS active
           FROM load_zones WHERE device_id = $1`,
          [d.id]
        ),
        db.query(
          `SELECT COUNT(*)::text AS open_count
           FROM alerts_events WHERE device_id = $1 AND resolved = FALSE`,
          [d.id]
        )
      ]);
      const latest = latestRes.rows[0];
      const totalKwh = Number(d.total_solar_kwh);
      const rate = Number(d.utility_rate_php);
      return {
        id: d.id,
        deviceCode: d.device_code,
        houseName: d.house_name,
        locationLabel: d.location_label,
        cityId: d.city_id || "manila",
        siteTier: d.site_tier || "RESIDENTIAL",
        batteryCapacityWh: Number(d.battery_capacity_wh),
        reserveSocPct: Number(d.reserve_soc_pct),
        utilityRatePhp: rate,
        totalSolarKwh: totalKwh,
        estimatedSavingsPhp: Number((totalKwh * rate).toFixed(2)),
        co2AvoidedKg: Number((totalKwh * PH_DOE_GRID_CO2_KG_PER_KWH).toFixed(3)),
        firmwareVersion: d.firmware_version,
        isOnline: d.is_online,
        lastSeenAt: d.last_seen_at,
        latest: latest ? {
          solarPowerW: Number(latest.solar_power_w),
          loadPowerW: Number(latest.load_power_w),
          batterySocPct: Number(latest.battery_soc_pct),
          tempCelsius: Number(latest.temp_celsius),
          operatingMode: latest.operating_mode,
          recordedAt: latest.recorded_at
        } : null,
        activeZones: Number(zonesRes.rows[0]?.active ?? 0),
        totalZones: Number(zonesRes.rows[0]?.total ?? 0),
        openAlerts: Number(alertsRes.rows[0]?.open_count ?? 0)
      };
    })
  );
  const totals = {
    totalSites: enriched.length,
    onlineSites: enriched.filter((s) => s.isOnline).length,
    totalCapacityWh: Number(enriched.reduce((s, d) => s + d.batteryCapacityWh, 0).toFixed(1)),
    totalSolarKwh: Number(enriched.reduce((s, d) => s + d.totalSolarKwh, 0).toFixed(3)),
    totalSavingsPhp: Number(enriched.reduce((s, d) => s + d.estimatedSavingsPhp, 0).toFixed(2)),
    totalCo2AvoidedKg: Number(enriched.reduce((s, d) => s + d.co2AvoidedKg, 0).toFixed(3)),
    totalOpenAlerts: enriched.reduce((s, d) => s + d.openAlerts, 0)
  };
  return { sites: enriched, totals };
}
async function provisionNewDevice(actor, input) {
  const db = getDb();
  const suffix = generateSecureToken(2).toUpperCase();
  const prefix = input.siteTier === "ENTERPRISE" ? "SG-ENT" : input.siteTier === "COMMERCIAL" ? "SG-COM" : "SG-RES";
  const deviceCode = `${prefix}-${suffix}`;
  const oneTimeApiKey = `sg_live_${generateSecureToken(16)}`;
  const keyHash = sha256Hex(oneTimeApiKey);
  const isLarge = input.batteryCapacityWh >= 500;
  const t1W = isLarge ? 120 : 1.2;
  const t2W = isLarge ? 280 : 1.65;
  const t3W = isLarge ? 200 : 1.35;
  return db.transaction(async (tx) => {
    const devRes = await tx.query(
      `INSERT INTO devices (
         owner_id, workspace_id, device_code, api_key_hash, house_name, location_label,
         city_id, site_tier, battery_capacity_wh, reserve_soc_pct, utility_rate_php,
         total_solar_kwh, firmware_version, is_online, last_seen_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 15.00, $10, 0.0000, '2.1.0-esp32-provisioned', TRUE, NOW())
       RETURNING id`,
      [
        actor.id,
        actor.activeWorkspaceId,
        deviceCode,
        keyHash,
        input.houseName.trim(),
        input.locationLabel.trim(),
        input.cityId,
        input.siteTier,
        input.batteryCapacityWh,
        input.utilityRatePhp
      ]
    );
    const deviceId = devRes.rows[0].id;
    await tx.query(
      `INSERT INTO load_zones (
         device_id, channel_num, zone_name, appliance_hint, priority_tier,
         relay_gpio, current_state, shed_by_automation, manual_override,
         shed_below_soc_pct, restore_above_soc_pct, estimated_watts
       ) VALUES
         ($1, 0, 'Tier 1 \xB7 Critical Bus', 'Emergency Light, Router & Security Core (Always-ON)', 1, NULL, TRUE, FALSE, FALSE, 15, 25, $2),
         ($1, 1, 'Tier 2 \xB7 Essential Zone', 'Primary Indoor Appliances / Workstations (Relay 1 \xB7 GPIO 26)', 2, 26, TRUE, FALSE, FALSE, 40, 50, $3),
         ($1, 2, 'Tier 3 \xB7 Comfort Zone', 'Exterior / Porch / Non-Critical Loads (Relay 2 \xB7 GPIO 27)', 3, 27, TRUE, FALSE, FALSE, 65, 75, $4)`,
      [deviceId, t1W, t2W, t3W]
    );
    await tx.query(
      `INSERT INTO telemetry_readings (
         device_id, solar_voltage_v, solar_current_a, solar_power_w,
         load_voltage_v, load_current_a, load_power_w,
         battery_voltage_v, battery_soc_pct, temp_celsius, ldr_light_pct,
         operating_mode, synced_from_offline
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 84.00, 31.50, 82.00, 'SOLAR_SURPLUS', FALSE)`,
      [
        deviceId,
        isLarge ? 48.5 : 5.6,
        isLarge ? 14 : 0.85,
        isLarge ? 679 : 4.76,
        isLarge ? 48 : 5,
        isLarge ? 8.5 : 0.62,
        isLarge ? 408 : 3.1,
        isLarge ? 52.8 : 4.08
      ]
    );
    await tx.query(
      `INSERT INTO alerts_events (device_id, alert_type, severity, message, resolved)
       VALUES ($1, 'SITE_PROVISIONED', 'INFO', $2, FALSE)`,
      [
        deviceId,
        `Provisioned by ${actor.email}. Paste the one-time API key into your ESP32 Wi-Fi portal to begin live telemetry.`
      ]
    );
    await tx.query(
      `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, 'DEVICE_PROVISIONED', 'devices', $4, $5)`,
      [
        actor.activeWorkspaceId,
        actor.id,
        actor.email,
        deviceCode,
        JSON.stringify({
          houseName: input.houseName,
          siteTier: input.siteTier,
          cityId: input.cityId,
          batteryCapacityWh: input.batteryCapacityWh
        })
      ]
    );
    return {
      deviceCode,
      houseName: input.houseName.trim(),
      siteTier: input.siteTier,
      oneTimeApiKey,
      warning: "Store this ESP32 API key securely \u2014 only its SHA-256 hash is saved and it will not be shown again."
    };
  });
}
async function rotateDeviceApiKey(actor, deviceCode) {
  const db = getDb();
  const oneTimeApiKey = `sg_live_${generateSecureToken(16)}`;
  const keyHash = sha256Hex(oneTimeApiKey);
  return db.transaction(async (tx) => {
    const res = await tx.query(
      "SELECT id, house_name, workspace_id FROM devices WHERE device_code = $1",
      [deviceCode]
    );
    const dev = res.rows[0];
    if (!dev) throw new AppError(404, "DEVICE_NOT_FOUND", "Microgrid site not found.");
    if (dev.workspace_id !== actor.activeWorkspaceId) {
      throw new AppError(403, "WORKSPACE_ACCESS_DENIED", "Device belongs to a different project workspace.");
    }
    await tx.query("UPDATE devices SET api_key_hash = $1 WHERE id = $2", [keyHash, dev.id]);
    await tx.query(
      `INSERT INTO alerts_events (device_id, alert_type, severity, message, resolved)
       VALUES ($1, 'API_KEY_ROTATED', 'WARNING', $2, FALSE)`,
      [dev.id, `ESP32 API key rotated by ${actor.email}. Previous hardware credentials were immediately revoked.`]
    );
    await tx.query(
      `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, 'DEVICE_API_KEY_ROTATED', 'devices', $4, $5)`,
      [actor.activeWorkspaceId, actor.id, actor.email, deviceCode, JSON.stringify({ houseName: dev.house_name })]
    );
    return {
      deviceCode,
      oneTimeApiKey,
      rotatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
  });
}
async function listAuditLogs(workspaceId, limit = 60) {
  const db = getDb();
  const safeLimit = Math.min(150, Math.max(10, limit));
  const res = await db.query(
    `SELECT id, actor_email, action, entity_type, entity_id, details, created_at
     FROM audit_logs
     WHERE workspace_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [workspaceId, safeLimit]
  );
  return res.rows.map((r) => ({
    id: r.id,
    actorEmail: r.actor_email ?? "system@sinaggrid.ph",
    action: r.action,
    entityType: r.entity_type,
    entityId: r.entity_id,
    details: r.details,
    createdAt: r.created_at
  }));
}
async function buildExecutiveReport(deviceCode, actor) {
  await assertDeviceInWorkspace(deviceCode, actor.activeWorkspaceId);
  const db = getDb();
  const devMeta = await db.query(
    "SELECT city_id, site_tier FROM devices WHERE device_code = $1",
    [deviceCode]
  );
  const cityId = devMeta.rows[0]?.city_id || "manila";
  const siteTier = devMeta.rows[0]?.site_tier || "RESIDENTIAL";
  const [snapshot, weather] = await Promise.all([
    getDashboardSnapshot(deviceCode),
    getPhilippineWeatherIntelligence(cityId, false)
  ]);
  const co2AvoidedKg = Number(
    (snapshot.device.totalSolarKwh * PH_DOE_GRID_CO2_KG_PER_KWH).toFixed(3)
  );
  const generatedAt = (/* @__PURE__ */ new Date()).toISOString();
  const corePayload = {
    reportId: `SGR-${deviceCode}-${generatedAt.slice(0, 10).replace(/-/g, "")}`,
    generatedAt,
    generatedBy: {
      fullName: actor.fullName,
      email: actor.email,
      role: actor.role,
      organization: actor.organizationName
    },
    site: {
      ...snapshot.device,
      cityId,
      siteTier
    },
    esgAndFinancial: {
      totalSolarKwh: snapshot.device.totalSolarKwh,
      utilityRatePhp: snapshot.device.utilityRatePhp,
      estimatedSavingsPhp: snapshot.analytics.estimatedSavingsPhp,
      co2AvoidedKg,
      emissionFactorLabel: "0.7122 kg CO2e/kWh (Philippine DOE Grid Reference)",
      unoptimizedRuntimeHrs: snapshot.analytics.unoptimizedRuntimeHrs,
      protectedRuntimeHrs: snapshot.analytics.protectedRuntimeHrs,
      runtimeBonusPct: snapshot.analytics.runtimeBonusPct
    },
    latestTelemetry: snapshot.latest,
    zones: snapshot.zones,
    weatherOutlook: {
      city: weather.city.name,
      source: weather.source,
      riskLevel: weather.assessment.riskLevel,
      tempC: weather.current.tempC,
      peakRainProbPct: weather.next12h.peakRainProbPct,
      peakSolarWm2: weather.next12h.peakSolarWm2,
      adviceEn: weather.assessment.adviceEn
    },
    recentAlerts: snapshot.alerts.slice(0, 8)
  };
  const integritySha256 = sha256Hex(JSON.stringify(corePayload));
  await db.query(
    `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
     VALUES ($1, $2, $3, 'EXECUTIVE_REPORT_GENERATED', 'devices', $4, $5)`,
    [
      actor.activeWorkspaceId,
      actor.id,
      actor.email,
      deviceCode,
      JSON.stringify({ reportId: corePayload.reportId, integritySha256: integritySha256.slice(0, 16) })
    ]
  );
  return { ...corePayload, integritySha256 };
}

// src/routes/index.ts
var v1Router = Router();
var loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1e3,
  max: env.NODE_ENV === "test" ? 500 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  message: {
    error: { code: "RATE_LIMITED", message: "Too many sign-in attempts. Please wait 15 minutes." }
  }
});
var apiLimiter = rateLimit({
  windowMs: 60 * 1e3,
  max: env.NODE_ENV === "test" ? 2e3 : 240,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  message: {
    error: { code: "RATE_LIMITED", message: "Too many API requests. Please slow down briefly." }
  }
});
v1Router.use(apiLimiter);
v1Router.get("/health", async (_req, res) => {
  try {
    const db = getDb();
    await db.query("SELECT 1");
    res.json({
      status: "ok",
      service: "sinaggrid-ph-api",
      dbEngine: db.mode,
      enterpriseRbac: true,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
  } catch {
    res.status(503).json({ status: "degraded" });
  }
});
var loginSchema = z2.object({
  email: z2.string().email(),
  password: z2.string().min(6).max(128)
});
var registerSchema = z2.object({
  fullName: z2.string().min(2).max(120),
  email: z2.string().email(),
  password: z2.string().min(8).max(128),
  workspaceName: z2.string().min(2).max(120),
  cityId: z2.string().min(2).max(32).default("tacloban")
});
v1Router.post("/auth/register", loginLimiter, async (req, res, next) => {
  try {
    const b = registerSchema.parse(req.body);
    const { user, token, starterDevice } = await registerAccount(b);
    setSessionCookie(res, token);
    res.status(201).json({ data: { user, starterDevice } });
  } catch (err) {
    next(err);
  }
});
v1Router.post("/auth/login", loginLimiter, async (req, res, next) => {
  try {
    const b = loginSchema.parse(req.body);
    const { user, token } = await loginWithCredentials(b.email, b.password);
    setSessionCookie(res, token);
    res.json({ data: { user } });
  } catch (err) {
    next(err);
  }
});
v1Router.post("/auth/logout", async (req, res, next) => {
  try {
    await recordLogoutAudit(req.user);
    clearSessionCookie(res);
    res.json({ data: { signedOut: true } });
  } catch (err) {
    next(err);
  }
});
v1Router.get("/auth/me", requireAuth, (req, res) => {
  res.json({ data: { user: req.user } });
});
function resolveRequestRpId(req) {
  const originHeader = req.headers.origin;
  if (typeof originHeader === "string" && originHeader.startsWith("http")) {
    try {
      return new URL(originHeader).hostname.toLowerCase();
    } catch {
    }
  }
  const fwdHost = req.headers["x-forwarded-host"]?.toString();
  return extractRpIdFromHost(fwdHost || req.get("host") || req.hostname);
}
var passkeyRegOptionsSchema = z2.object({
  fullName: z2.string().min(2).max(120).optional(),
  email: z2.string().email().optional(),
  workspaceName: z2.string().min(2).max(120).optional(),
  cityId: z2.string().min(2).max(32).default("tacloban")
});
v1Router.post("/auth/passkey/register-options", loginLimiter, async (req, res, next) => {
  try {
    const b = passkeyRegOptionsSchema.parse(req.body ?? {});
    const rpId = resolveRequestRpId(req);
    let existingUser = void 0;
    const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (cookieToken && !b.email) {
      try {
        const decoded = jwt3.verify(cookieToken, env.JWT_ACCESS_SECRET);
        if (decoded.sub) existingUser = await loadAuthUserProfile(decoded.sub) ?? void 0;
      } catch {
      }
    }
    const out = await buildPasskeyRegisterOptions({
      rpId,
      existingUser,
      newAccount: !existingUser && b.email && b.fullName && b.workspaceName ? {
        fullName: b.fullName,
        email: b.email,
        workspaceName: b.workspaceName,
        cityId: b.cityId
      } : void 0
    });
    res.json({ data: out });
  } catch (err) {
    next(err);
  }
});
var passkeyRegVerifySchema = z2.object({
  challengeToken: z2.string().min(10),
  credentialId: z2.string().min(8).max(512),
  clientDataJSON: z2.string().min(16),
  authenticatorData: z2.string().min(32),
  publicKeySpki: z2.string().min(32),
  algorithm: z2.number().int().optional(),
  deviceLabel: z2.string().max(120).optional()
});
v1Router.post("/auth/passkey/register-verify", loginLimiter, async (req, res, next) => {
  try {
    const b = passkeyRegVerifySchema.parse(req.body);
    const { user, token, starterDevice, credentialId } = await verifyPasskeyRegistration(b);
    setSessionCookie(res, token);
    res.status(201).json({ data: { user, starterDevice, credentialId } });
  } catch (err) {
    next(err);
  }
});
var passkeyLoginOptionsSchema = z2.object({
  email: z2.string().email().optional(),
  knownCredentialIds: z2.array(z2.string().max(512)).max(10).optional()
});
v1Router.post("/auth/passkey/login-options", loginLimiter, async (req, res, next) => {
  try {
    const b = passkeyLoginOptionsSchema.parse(req.body ?? {});
    const rpId = resolveRequestRpId(req);
    const out = await buildPasskeyLoginOptions({
      rpId,
      email: b.email,
      knownCredentialIds: b.knownCredentialIds
    });
    res.json({ data: out });
  } catch (err) {
    next(err);
  }
});
var passkeyLoginVerifySchema = z2.object({
  challengeToken: z2.string().min(10),
  credentialId: z2.string().min(8).max(512),
  clientDataJSON: z2.string().min(16),
  authenticatorData: z2.string().min(32),
  signature: z2.string().min(16)
});
v1Router.post("/auth/passkey/login-verify", loginLimiter, async (req, res, next) => {
  try {
    const b = passkeyLoginVerifySchema.parse(req.body);
    const { user, token } = await verifyPasskeyAuthentication(b);
    setSessionCookie(res, token);
    res.json({ data: { user } });
  } catch (err) {
    next(err);
  }
});
var OAUTH_STATE_COOKIE = "sinaggrid_oauth_state";
function resolvePublicAppOrigin(req) {
  if (env.PUBLIC_APP_URL.trim()) {
    return env.PUBLIC_APP_URL.trim().replace(/\/+$/, "");
  }
  if (env.NODE_ENV === "production") {
    const proto = req.headers["x-forwarded-proto"]?.toString().split(",")[0]?.trim() || req.protocol;
    const host = req.headers["x-forwarded-host"]?.toString().split(",")[0]?.trim() || req.get("host");
    return `${proto}://${host}`;
  }
  return env.CORS_ORIGIN.split(",")[0].trim().replace(/\/+$/, "");
}
v1Router.get("/auth/providers", (req, res) => {
  const origin = resolvePublicAppOrigin(req);
  res.json({
    data: {
      googleEnabled: isGoogleOAuthConfigured(),
      callbackUrl: `${origin}/api/v1/auth/google/callback`
    }
  });
});
v1Router.get("/auth/google", (req, res) => {
  const origin = resolvePublicAppOrigin(req);
  if (!isGoogleOAuthConfigured()) {
    res.redirect(`${origin}/?auth_error=google_not_configured`);
    return;
  }
  const state = generateSecureToken(24);
  res.cookie(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    maxAge: 10 * 60 * 1e3,
    path: "/"
  });
  const redirectUri = `${origin}/api/v1/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID.trim(),
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account"
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});
v1Router.get("/auth/google/callback", async (req, res) => {
  const origin = resolvePublicAppOrigin(req);
  const clearState = () => res.clearCookie(OAUTH_STATE_COOKIE, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/"
  });
  try {
    if (!isGoogleOAuthConfigured()) {
      clearState();
      res.redirect(`${origin}/?auth_error=google_not_configured`);
      return;
    }
    if (typeof req.query.error === "string") {
      clearState();
      res.redirect(`${origin}/?auth_error=google_cancelled`);
      return;
    }
    const code = typeof req.query.code === "string" ? req.query.code : "";
    const state = typeof req.query.state === "string" ? req.query.state : "";
    const cookieState = req.cookies?.[OAUTH_STATE_COOKIE];
    clearState();
    if (!code || !state || !cookieState || state !== cookieState) {
      res.redirect(`${origin}/?auth_error=oauth_state_mismatch`);
      return;
    }
    const redirectUri = `${origin}/api/v1/auth/google/callback`;
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID.trim(),
        client_secret: env.GOOGLE_CLIENT_SECRET.trim(),
        redirect_uri: redirectUri,
        grant_type: "authorization_code"
      }).toString()
    });
    if (!tokenRes.ok) {
      res.redirect(`${origin}/?auth_error=google_token_exchange_failed`);
      return;
    }
    const tokenJson = await tokenRes.json();
    if (!tokenJson.access_token) {
      res.redirect(`${origin}/?auth_error=google_missing_token`);
      return;
    }
    const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` }
    });
    if (!profileRes.ok) {
      res.redirect(`${origin}/?auth_error=google_profile_failed`);
      return;
    }
    const profile = await profileRes.json();
    if (!profile.sub || !profile.email || profile.email_verified === false) {
      res.redirect(`${origin}/?auth_error=google_unverified_email`);
      return;
    }
    const { token } = await loginOrRegisterWithGoogle({
      googleSub: profile.sub,
      email: profile.email,
      fullName: profile.name || profile.email.split("@")[0],
      avatarUrl: profile.picture || null
    });
    setSessionCookie(res, token);
    res.redirect(`${origin}/`);
  } catch {
    clearState();
    res.redirect(`${origin}/?auth_error=google_auth_failed`);
  }
});
v1Router.get("/workspaces", requireAuth, (req, res) => {
  res.json({
    data: {
      activeWorkspaceId: req.user.activeWorkspaceId,
      workspaces: req.user.workspaces
    }
  });
});
var createWorkspaceSchema = z2.object({
  name: z2.string().min(2).max(120),
  description: z2.string().max(240).optional(),
  cityId: z2.string().min(2).max(32).default("tacloban"),
  planTier: z2.enum(["STARTER", "PRO_FLEET", "ENTERPRISE"]).default("PRO_FLEET")
});
v1Router.post("/workspaces", requireAuth, async (req, res, next) => {
  try {
    const b = createWorkspaceSchema.parse(req.body);
    const result = await createWorkspace(req.user, b);
    res.status(201).json({ data: result });
  } catch (err) {
    next(err);
  }
});
v1Router.post("/workspaces/:id/switch", requireAuth, async (req, res, next) => {
  try {
    const user = await switchActiveWorkspace(req.user, req.params.id);
    res.json({ data: { user } });
  } catch (err) {
    next(err);
  }
});
v1Router.get("/dashboard", requireAuth, async (req, res, next) => {
  try {
    const requested = typeof req.query.device === "string" ? req.query.device : void 0;
    const code = await resolveWorkspaceDeviceCode(req.user.activeWorkspaceId, requested);
    res.json({ data: await getDashboardSnapshot(code) });
  } catch (err) {
    next(err);
  }
});
var zoneUpdateSchema = z2.object({
  currentState: z2.boolean().optional(),
  manualOverride: z2.boolean().optional(),
  shedBelowSocPct: z2.coerce.number().min(10).max(90).optional(),
  restoreAboveSocPct: z2.coerce.number().min(15).max(95).optional()
});
v1Router.patch(
  "/devices/:code/zones/:channel",
  requireAuth,
  requireRole("ADMIN", "OPERATOR"),
  async (req, res, next) => {
    try {
      await assertDeviceInWorkspace(req.params.code, req.user.activeWorkspaceId);
      const b = zoneUpdateSchema.parse(req.body);
      const channel = Number.parseInt(req.params.channel, 10);
      res.json({ data: await updateZoneControl(req.params.code, channel, b) });
    } catch (err) {
      next(err);
    }
  }
);
var settingsSchema = z2.object({
  houseName: z2.string().min(2).max(120).optional(),
  cityId: z2.string().min(2).max(32).optional(),
  utilityRatePhp: z2.coerce.number().min(0).max(100).optional(),
  batteryCapacityWh: z2.coerce.number().min(5).max(5e4).optional(),
  reserveSocPct: z2.coerce.number().min(5).max(40).optional()
});
v1Router.patch(
  "/devices/:code/settings",
  requireAuth,
  requireRole("ADMIN", "OPERATOR"),
  async (req, res, next) => {
    try {
      await assertDeviceInWorkspace(req.params.code, req.user.activeWorkspaceId);
      const b = settingsSchema.parse(req.body);
      res.json({ data: await updateDeviceSettings(req.params.code, b) });
    } catch (err) {
      next(err);
    }
  }
);
var simSchema = z2.object({
  scenario: z2.enum([
    "SUNNY_NOON",
    "CLOUDY_AFTERNOON",
    "TYPHOON_BROWNOUT",
    "THERMAL_OVERHEAT",
    "OFFLINE_BURST_SYNC"
  ])
});
v1Router.post(
  "/devices/:code/simulate",
  requireAuth,
  requireRole("ADMIN", "OPERATOR"),
  async (req, res, next) => {
    try {
      await assertDeviceInWorkspace(req.params.code, req.user.activeWorkspaceId);
      const b = simSchema.parse(req.body);
      res.json({ data: await runHardwareSimulation(req.params.code, b.scenario) });
    } catch (err) {
      next(err);
    }
  }
);
v1Router.post(
  "/alerts/:id/resolve",
  requireAuth,
  requireRole("ADMIN", "OPERATOR"),
  async (req, res, next) => {
    try {
      await assertAlertInWorkspace(req.params.id, req.user.activeWorkspaceId);
      res.json({ data: await resolveAlert(req.params.id) });
    } catch (err) {
      next(err);
    }
  }
);
v1Router.get("/weather/cities", (_req, res) => {
  res.json({ data: PHILIPPINE_CITIES });
});
v1Router.get("/weather", requireAuth, async (req, res, next) => {
  try {
    const city = typeof req.query.city === "string" ? req.query.city : "tacloban";
    const simulateTyphoon = req.query.simulateTyphoon === "true";
    res.json({ data: await getPhilippineWeatherIntelligence(city, simulateTyphoon) });
  } catch (err) {
    next(err);
  }
});
var applyWeatherSchema = z2.object({
  city: z2.string().min(2).max(40).default("tacloban"),
  simulateTyphoon: z2.boolean().default(false)
});
v1Router.post(
  "/devices/:code/apply-weather-policy",
  requireAuth,
  requireRole("ADMIN", "OPERATOR"),
  async (req, res, next) => {
    try {
      await assertDeviceInWorkspace(req.params.code, req.user.activeWorkspaceId);
      const b = applyWeatherSchema.parse(req.body ?? {});
      res.json({ data: await applyWeatherPolicyToDevice(req.params.code, b.city, b.simulateTyphoon) });
    } catch (err) {
      next(err);
    }
  }
);
v1Router.get("/fleet", requireAuth, async (req, res, next) => {
  try {
    res.json({ data: await listFleetDevices(req.user.activeWorkspaceId) });
  } catch (err) {
    next(err);
  }
});
v1Router.get("/devices/:code/executive-report", requireAuth, async (req, res, next) => {
  try {
    res.json({ data: await buildExecutiveReport(req.params.code, req.user) });
  } catch (err) {
    next(err);
  }
});
var provisionDeviceSchema = z2.object({
  houseName: z2.string().min(3).max(120),
  locationLabel: z2.string().min(3).max(120),
  cityId: z2.string().min(2).max(32).default("manila"),
  siteTier: z2.enum(["RESIDENTIAL", "COMMERCIAL", "ENTERPRISE"]).default("COMMERCIAL"),
  batteryCapacityWh: z2.coerce.number().min(10).max(1e5).default(2560),
  utilityRatePhp: z2.coerce.number().min(1).max(60).default(12.8)
});
v1Router.post(
  "/fleet/devices",
  requireAuth,
  requireRole("ADMIN"),
  async (req, res, next) => {
    try {
      const b = provisionDeviceSchema.parse(req.body);
      res.status(201).json({ data: await provisionNewDevice(req.user, b) });
    } catch (err) {
      next(err);
    }
  }
);
v1Router.post(
  "/fleet/devices/:code/rotate-key",
  requireAuth,
  requireRole("ADMIN"),
  async (req, res, next) => {
    try {
      res.json({ data: await rotateDeviceApiKey(req.user, req.params.code) });
    } catch (err) {
      next(err);
    }
  }
);
v1Router.get("/admin/users", requireAuth, requireRole("ADMIN"), async (req, res, next) => {
  try {
    res.json({ data: await listTeamUsers(req.user) });
  } catch (err) {
    next(err);
  }
});
var createUserSchema = z2.object({
  email: z2.string().email(),
  fullName: z2.string().min(2).max(120),
  password: z2.string().min(8).max(128),
  role: z2.enum(["ADMIN", "OPERATOR", "VIEWER"]),
  organizationName: z2.string().min(2).max(120).optional()
});
v1Router.post("/admin/users", requireAuth, requireRole("ADMIN"), async (req, res, next) => {
  try {
    const b = createUserSchema.parse(req.body);
    res.status(201).json({ data: await createTeamUser(req.user, b) });
  } catch (err) {
    next(err);
  }
});
var updateUserSchema = z2.object({
  isActive: z2.boolean().optional(),
  role: z2.enum(["ADMIN", "OPERATOR", "VIEWER"]).optional()
});
v1Router.patch("/admin/users/:id", requireAuth, requireRole("ADMIN"), async (req, res, next) => {
  try {
    const b = updateUserSchema.parse(req.body);
    res.json({ data: await updateTeamUserStatus(req.user, req.params.id, b) });
  } catch (err) {
    next(err);
  }
});
v1Router.get("/admin/audit-logs", requireAuth, requireRole("ADMIN"), async (req, res, next) => {
  try {
    const limit = Number.parseInt(String(req.query.limit ?? "60"), 10) || 60;
    res.json({ data: await listAuditLogs(req.user.activeWorkspaceId, limit) });
  } catch (err) {
    next(err);
  }
});
var telemetrySchema = z2.object({
  solarVoltageV: z2.coerce.number().min(0).max(100),
  solarCurrentA: z2.coerce.number().min(0).max(100),
  loadVoltageV: z2.coerce.number().min(0).max(100),
  loadCurrentA: z2.coerce.number().min(0).max(100),
  batteryVoltageV: z2.coerce.number().min(0).max(100),
  batterySocPct: z2.coerce.number().min(0).max(100),
  tempCelsius: z2.coerce.number().min(-20).max(120),
  ldrLightPct: z2.coerce.number().min(0).max(100).optional(),
  syncedFromOffline: z2.boolean().optional(),
  recordedAt: z2.string().optional()
});
v1Router.post("/iot/telemetry", async (req, res, next) => {
  try {
    const code = String(req.headers["x-device-code"] ?? "");
    const apiKey = String(req.headers["x-device-key"] ?? "");
    const parsed = telemetrySchema.parse(req.body);
    const out = await ingestTelemetry(code, apiKey, parsed);
    res.status(201).json({ data: out });
  } catch (err) {
    next(err);
  }
});
v1Router.post("/iot/sync-batch", async (req, res, next) => {
  try {
    const code = String(req.headers["x-device-code"] ?? "");
    const apiKey = String(req.headers["x-device-key"] ?? "");
    const schema = z2.object({ readings: z2.array(telemetrySchema).min(1).max(100) });
    const parsed = schema.parse(req.body);
    const out = await ingestOfflineBatch(code, apiKey, parsed.readings);
    res.status(201).json({ data: out });
  } catch (err) {
    next(err);
  }
});

// src/app.ts
var safeDirname = typeof import.meta?.url === "string" ? path3.dirname(fileURLToPath(import.meta.url)) : process.cwd();
function createApp() {
  const app = express();
  app.disable("x-powered-by");
  if (env.NODE_ENV === "production") app.set("trust proxy", 1);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
          fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
          imgSrc: [
            "'self'",
            "data:",
            "blob:",
            "https://lh3.googleusercontent.com"
          ],
          connectSrc: [
            "'self'",
            "https://api.open-meteo.com",
            "https://*.onrender.com",
            "https://*.vercel.app"
          ]
        }
      }
    })
  );
  const origins = env.CORS_ORIGIN.split(",").map((s) => s.trim().replace(/\/+$/, ""));
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || origins.includes(origin) || origin.endsWith(".onrender.com") || origin.endsWith(".vercel.app") || env.NODE_ENV !== "production") {
          cb(null, true);
        } else {
          cb(new Error("CORS blocked"));
        }
      },
      credentials: true
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: "2mb" }));
  app.use("/api/v1", v1Router);
  const webDistDir = path3.resolve(safeDirname, "../../web/dist");
  if (env.NODE_ENV === "production" && env.SERVE_WEB_DIST === "true" && fs2.existsSync(path3.join(webDistDir, "index.html"))) {
    app.use(
      express.static(webDistDir, {
        maxAge: "1h",
        setHeaders: (res, filePath) => {
          if (filePath.endsWith("sw.js") || filePath.endsWith("manifest.webmanifest") || filePath.endsWith("index.html")) {
            res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
          }
        }
      })
    );
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api")) return next();
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile(path3.join(webDistDir, "index.html"));
    });
  }
  app.use((_req, res) => {
    res.status(404).json({ error: { code: "NOT_FOUND", message: "Endpoint not found." } });
  });
  app.use(errorHandler);
  return app;
}

// src/db/migrate.ts
import fs3 from "node:fs";
import path4 from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";
var safeFile = typeof import.meta?.url === "string" ? fileURLToPath2(import.meta.url) : "";
var safeDir = safeFile ? path4.dirname(safeFile) : process.cwd();
var EMBEDDED_MIGRATIONS = [
  [
    "001_initial_schema.sql",
    `
CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(64) PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  role VARCHAR(24) NOT NULL CHECK (role IN ('HOMEOWNER', 'VIEWER')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES users(id),
  device_code VARCHAR(40) NOT NULL UNIQUE,
  api_key_hash CHAR(64) NOT NULL,
  house_name VARCHAR(120) NOT NULL,
  location_label VARCHAR(120) NOT NULL DEFAULT 'Prototype Model House',
  battery_capacity_wh NUMERIC(10, 2) NOT NULL DEFAULT 37.00 CHECK (battery_capacity_wh > 0),
  reserve_soc_pct NUMERIC(5, 2) NOT NULL DEFAULT 15.00 CHECK (reserve_soc_pct BETWEEN 5 AND 50),
  utility_rate_php NUMERIC(8, 2) NOT NULL DEFAULT 12.50 CHECK (utility_rate_php >= 0),
  total_solar_kwh NUMERIC(12, 4) NOT NULL DEFAULT 0,
  firmware_version VARCHAR(32) NOT NULL DEFAULT '1.0.0-esp32-tft',
  is_online BOOLEAN NOT NULL DEFAULT TRUE,
  last_seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS load_zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  channel_num INT NOT NULL CHECK (channel_num BETWEEN 0 AND 4),
  zone_name VARCHAR(80) NOT NULL,
  appliance_hint VARCHAR(120) NOT NULL,
  priority_tier INT NOT NULL CHECK (priority_tier IN (1, 2, 3)),
  relay_gpio INT,
  current_state BOOLEAN NOT NULL DEFAULT TRUE,
  shed_by_automation BOOLEAN NOT NULL DEFAULT FALSE,
  manual_override BOOLEAN NOT NULL DEFAULT FALSE,
  shed_below_soc_pct NUMERIC(5, 2) NOT NULL CHECK (shed_below_soc_pct BETWEEN 0 AND 100),
  restore_above_soc_pct NUMERIC(5, 2) NOT NULL CHECK (restore_above_soc_pct BETWEEN 0 AND 100),
  estimated_watts NUMERIC(8, 2) NOT NULL DEFAULT 1.50,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (device_id, channel_num)
);
CREATE TABLE IF NOT EXISTS telemetry_readings (
  id BIGSERIAL PRIMARY KEY,
  device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  solar_voltage_v NUMERIC(6, 2) NOT NULL,
  solar_current_a NUMERIC(6, 3) NOT NULL,
  solar_power_w NUMERIC(8, 2) NOT NULL,
  load_voltage_v NUMERIC(6, 2) NOT NULL,
  load_current_a NUMERIC(6, 3) NOT NULL,
  load_power_w NUMERIC(8, 2) NOT NULL,
  battery_voltage_v NUMERIC(6, 2) NOT NULL,
  battery_soc_pct NUMERIC(5, 2) NOT NULL CHECK (battery_soc_pct BETWEEN 0 AND 100),
  temp_celsius NUMERIC(5, 2) NOT NULL,
  ldr_light_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  operating_mode VARCHAR(32) NOT NULL CHECK (operating_mode IN ('SOLAR_SURPLUS', 'BALANCED', 'ECO_SHED', 'BROWNOUT_CRITICAL', 'THERMAL_PROTECT')),
  synced_from_offline BOOLEAN NOT NULL DEFAULT FALSE,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_telemetry_device_time ON telemetry_readings(device_id, recorded_at DESC);
CREATE TABLE IF NOT EXISTS alerts_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  alert_type VARCHAR(48) NOT NULL,
  severity VARCHAR(16) NOT NULL CHECK (severity IN ('INFO', 'WARNING', 'CRITICAL')),
  message TEXT NOT NULL,
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_alerts_device_created ON alerts_events(device_id, created_at DESC);
CREATE TABLE IF NOT EXISTS device_commands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  command_type VARCHAR(40) NOT NULL,
  payload JSONB NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACKED', 'EXPIRED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  acked_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_commands_device_status ON device_commands(device_id, status, created_at ASC);
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES users(id),
  actor_email VARCHAR(255),
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(64) NOT NULL,
  entity_id VARCHAR(64) NOT NULL,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
    `
  ],
  [
    "002_enterprise_platform.sql",
    `
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('ADMIN', 'OPERATOR', 'VIEWER', 'HOMEOWNER'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS organization_name VARCHAR(120) NOT NULL DEFAULT 'SinagGrid PH Enterprise';
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS city_id VARCHAR(32) NOT NULL DEFAULT 'manila';
ALTER TABLE devices ADD COLUMN IF NOT EXISTS site_tier VARCHAR(24) NOT NULL DEFAULT 'RESIDENTIAL';
    `
  ],
  [
    "003_multi_workspace_saas.sql",
    `
CREATE TABLE IF NOT EXISTS workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(240) NOT NULL DEFAULT '',
  plan_tier VARCHAR(24) NOT NULL DEFAULT 'STARTER' CHECK (plan_tier IN ('STARTER', 'PRO_FLEET', 'ENTERPRISE')),
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS workspace_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(24) NOT NULL CHECK (role IN ('ADMIN', 'OPERATOR', 'VIEWER')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (workspace_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_workspace_members_user ON workspace_members(user_id);
ALTER TABLE users ADD COLUMN IF NOT EXISTS active_workspace_id UUID REFERENCES workspaces(id) ON DELETE SET NULL;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES workspaces(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_devices_workspace ON devices(workspace_id);
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES workspaces(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_audit_workspace_created ON audit_logs(workspace_id, created_at DESC);
    `
  ],
  [
    "004_google_oauth.sql",
    `
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub VARCHAR(128);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub) WHERE google_sub IS NOT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_provider VARCHAR(24) NOT NULL DEFAULT 'LOCAL';
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
    `
  ],
  [
    "005_webauthn_passkeys.sql",
    `
CREATE TABLE IF NOT EXISTS user_passkeys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  credential_id VARCHAR(512) NOT NULL UNIQUE,
  public_key_spki TEXT NOT NULL,
  algorithm INT NOT NULL DEFAULT -7,
  sign_count BIGINT NOT NULL DEFAULT 0,
  device_label VARCHAR(120) NOT NULL DEFAULT 'Device Passkey',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_user_passkeys_user ON user_passkeys(user_id);
    `
  ]
];
function loadMigrationEntries() {
  const candidates = [
    path4.resolve(safeDir, "../../migrations"),
    path4.resolve(process.cwd(), "migrations"),
    path4.resolve(process.cwd(), "apps/api/migrations")
  ];
  for (const dir of candidates) {
    if (fs3.existsSync(dir)) {
      const files = fs3.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
      if (files.length > 0) {
        return files.map((f) => [f, fs3.readFileSync(path4.join(dir, f), "utf8")]);
      }
    }
  }
  return EMBEDDED_MIGRATIONS.map(([ver, sql]) => [ver, sql]);
}
async function runMigrations(db = getDb()) {
  const entries = loadMigrationEntries();
  await db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(64) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  const appliedRes = await db.query("SELECT version FROM schema_migrations");
  const applied = new Set(appliedRes.rows.map((r) => r.version));
  const newlyApplied = [];
  for (const [version, sql] of entries) {
    if (applied.has(version)) continue;
    await db.exec(sql);
    await db.query("INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT DO NOTHING", [
      version
    ]);
    newlyApplied.push(version);
  }
  return newlyApplied;
}
if (safeFile && process.argv[1] && path4.resolve(process.argv[1]) === path4.resolve(safeFile)) {
  const db = getDb();
  runMigrations(db).then(async (applied) => {
    console.log(
      applied.length > 0 ? `[SinagGrid DB] Applied: ${applied.join(", ")}` : "[SinagGrid DB] Up to date."
    );
    await db.close();
  }).catch(async (err) => {
    console.error(err);
    await db.close();
    process.exit(1);
  });
}

// src/db/seed.ts
import path5 from "node:path";
import { fileURLToPath as fileURLToPath3 } from "node:url";
var safeFile2 = typeof import.meta?.url === "string" ? fileURLToPath3(import.meta.url) : "";
var DEMO_DEVICE_CODE = "SG-HOUSE-01";
var DEMO_DEVICE_API_KEY = "sinaggrid_dev_esp32_key_2026";
async function ensureEnterpriseAccountsAndFleet(db) {
  const accounts = [
    {
      email: "admin@sinaggrid.ph",
      pw: "Admin@2026!",
      name: "John Paul \xB7 Operations Director",
      role: "ADMIN",
      org: "SinagGrid PH Energy Systems"
    },
    {
      email: "operator@sinaggrid.ph",
      pw: "Operator@2026!",
      name: "Site Microgrid Engineer",
      role: "OPERATOR",
      org: "SinagGrid PH Energy Systems"
    },
    {
      email: "viewer@sinaggrid.ph",
      pw: "Viewer@2026!",
      name: "Executive Stakeholder (Read-Only)",
      role: "VIEWER",
      org: "SinagGrid PH Advisory Board"
    }
  ];
  let adminId = null;
  for (const a of accounts) {
    const exists = await db.query("SELECT id FROM users WHERE LOWER(email) = $1", [
      a.email
    ]);
    if (exists.rows.length > 0) {
      if (a.role === "ADMIN") adminId = exists.rows[0].id;
      continue;
    }
    const pwHash = await hashPassword(a.pw);
    const ins = await db.query(
      `INSERT INTO users (email, password_hash, full_name, role, organization_name, is_active)
       VALUES ($1, $2, $3, $4, $5, TRUE)
       RETURNING id`,
      [a.email, pwHash, a.name, a.role, a.org]
    );
    if (a.role === "ADMIN") adminId = ins.rows[0].id;
  }
  const corpExists = await db.query(
    "SELECT id FROM devices WHERE device_code = $1",
    ["SG-CORP-02"]
  );
  if (corpExists.rows.length === 0) {
    const corpRes = await db.query(
      `INSERT INTO devices (
         owner_id, device_code, api_key_hash, house_name, location_label,
         city_id, site_tier, battery_capacity_wh, reserve_soc_pct, utility_rate_php,
         total_solar_kwh, firmware_version, is_online, last_seen_at
       ) VALUES ($1, $2, $3, $4, $5, 'manila', 'ENTERPRISE', 5120.00, 20.00, 13.20, 48.6500, '2.0.0-esp32-enterprise', TRUE, NOW())
       RETURNING id`,
      [
        adminId,
        "SG-CORP-02",
        sha256Hex("sinaggrid_corp_makati_demo_2026"),
        "Makati Executive Villa & Command Node",
        "Ayala Commercial LiFePO4 \xB7 5.12 kWh Array"
      ]
    );
    const corpId = corpRes.rows[0].id;
    await db.query(
      `INSERT INTO load_zones (
         device_id, channel_num, zone_name, appliance_hint, priority_tier,
         relay_gpio, current_state, shed_by_automation, manual_override,
         shed_below_soc_pct, restore_above_soc_pct, estimated_watts
       ) VALUES
         ($1, 0, 'Tier 1 \xB7 Server & Fiber Core', 'Starlink / Fiber Router, CCTV NVR & Medical Backup', 1, NULL, TRUE, FALSE, FALSE, 15, 25, 145.00),
         ($1, 1, 'Tier 2 \xB7 Executive Office HVAC', 'Inverter Workstation & Lighting Bus (Relay 1 \xB7 GPIO 26)', 2, 26, TRUE, FALSE, FALSE, 45, 55, 320.00),
         ($1, 2, 'Tier 3 \xB7 Perimeter & Pool Deck', 'Architectural Landscape & Signage Lights (Relay 2 \xB7 GPIO 27)', 3, 27, TRUE, FALSE, FALSE, 65, 75, 240.00)`,
      [corpId]
    );
    const corpCurve = [
      { minsAgo: 70, sv: 46.2, sa: 12.4, lv: 48, la: 9.8, bv: 52.4, soc: 74, temp: 31.2, ldr: 68, mode: "SOLAR_SURPLUS" },
      { minsAgo: 55, sv: 48, sa: 15.6, lv: 48, la: 10.4, bv: 52.8, soc: 79, temp: 32, ldr: 78, mode: "SOLAR_SURPLUS" },
      { minsAgo: 40, sv: 49.4, sa: 18.2, lv: 48, la: 11.2, bv: 53.1, soc: 84, temp: 32.6, ldr: 86, mode: "SOLAR_SURPLUS" },
      { minsAgo: 25, sv: 50.1, sa: 19.5, lv: 48, la: 11.5, bv: 53.4, soc: 88, temp: 33.1, ldr: 91, mode: "SOLAR_SURPLUS" },
      { minsAgo: 10, sv: 49.8, sa: 18.9, lv: 48, la: 11, bv: 53.5, soc: 91, temp: 32.9, ldr: 89, mode: "SOLAR_SURPLUS" },
      { minsAgo: 1, sv: 50.2, sa: 19.8, lv: 48, la: 10.8, bv: 53.6, soc: 92, temp: 32.7, ldr: 93, mode: "SOLAR_SURPLUS" }
    ];
    const now = Date.now();
    for (const c of corpCurve) {
      await db.query(
        `INSERT INTO telemetry_readings (
           device_id, solar_voltage_v, solar_current_a, solar_power_w,
           load_voltage_v, load_current_a, load_power_w,
           battery_voltage_v, battery_soc_pct, temp_celsius, ldr_light_pct,
           operating_mode, synced_from_offline, recorded_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,FALSE,$13)`,
        [
          corpId,
          c.sv,
          c.sa,
          Number((c.sv * c.sa).toFixed(2)),
          c.lv,
          c.la,
          Number((c.lv * c.la).toFixed(2)),
          c.bv,
          c.soc,
          c.temp,
          c.ldr,
          c.mode,
          new Date(now - c.minsAgo * 6e4).toISOString()
        ]
      );
    }
    await db.query(
      `INSERT INTO alerts_events (device_id, alert_type, severity, message, resolved)
       VALUES ($1, 'SYSTEM_READY', 'INFO', 'Enterprise 5.12 kWh LiFePO4 node active \u2014 telemetry streaming in balanced surplus mode.', FALSE)`,
      [corpId]
    );
  }
  let demoWsId;
  const wsRes = await db.query(
    `SELECT id FROM workspaces WHERE slug = 'sinaggrid-demo' LIMIT 1`
  );
  if (wsRes.rows.length > 0) {
    demoWsId = wsRes.rows[0].id;
  } else {
    const insWs = await db.query(
      `INSERT INTO workspaces (slug, name, description, plan_tier, created_by)
       VALUES ('sinaggrid-demo', 'SinagGrid PH \xB7 Leyte Prototype', 'Default demonstration & physical ESP32 prototype workspace', 'ENTERPRISE', $1)
       RETURNING id`,
      [adminId]
    );
    demoWsId = insWs.rows[0].id;
  }
  const seededUsers = await db.query(
    `SELECT id, email, role, active_workspace_id FROM users
     WHERE LOWER(email) IN ('admin@sinaggrid.ph', 'operator@sinaggrid.ph', 'viewer@sinaggrid.ph', 'homeowner@sinaggrid.ph')`
  );
  for (const u of seededUsers.rows) {
    const memberRole = u.role === "ADMIN" || u.role === "HOMEOWNER" ? "ADMIN" : u.role === "VIEWER" ? "VIEWER" : "OPERATOR";
    await db.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, $3)
       ON CONFLICT (workspace_id, user_id) DO NOTHING`,
      [demoWsId, u.id, memberRole]
    );
    if (!u.active_workspace_id) {
      await db.query("UPDATE users SET active_workspace_id = $1 WHERE id = $2", [demoWsId, u.id]);
    }
  }
  await db.query("UPDATE devices SET workspace_id = $1 WHERE workspace_id IS NULL", [demoWsId]);
  await db.query("UPDATE devices SET city_id = 'tacloban' WHERE device_code = $1 AND city_id = 'manila'", [
    DEMO_DEVICE_CODE
  ]);
  await db.query("UPDATE audit_logs SET workspace_id = $1 WHERE workspace_id IS NULL", [demoWsId]);
}
async function seedDatabase(db = getDb()) {
  await runMigrations(db);
  const existing = await db.query("SELECT COUNT(*)::text AS c FROM devices");
  if (Number(existing.rows[0].c) > 0) {
    await ensureEnterpriseAccountsAndFleet(db);
    return false;
  }
  const pwHash = await hashPassword("SinagGrid@2026!");
  const userRes = await db.query(
    `INSERT INTO users (email, password_hash, full_name, role)
     VALUES ('homeowner@sinaggrid.ph', $1, 'John Paul (Prototype Owner)', 'HOMEOWNER')
     RETURNING id`,
    [pwHash]
  );
  const devRes = await db.query(
    `INSERT INTO devices (
       owner_id, device_code, api_key_hash, house_name, location_label,
       battery_capacity_wh, reserve_soc_pct, utility_rate_php, total_solar_kwh,
       firmware_version, is_online, last_seen_at
     ) VALUES ($1, $2, $3, $4, $5, 37.00, 15.00, 12.50, 1.4820, '1.0.0-esp32-ili9341', TRUE, NOW())
     RETURNING id`,
    [
      userRes.rows[0].id,
      DEMO_DEVICE_CODE,
      sha256Hex(DEMO_DEVICE_API_KEY),
      "SinagGrid Smart Solar House",
      'BSIT Prototype \xB7 2.4" TFT + 2-Ch Relay'
    ]
  );
  const deviceId = devRes.rows[0].id;
  await db.query(
    `INSERT INTO load_zones (
       device_id, channel_num, zone_name, appliance_hint, priority_tier,
       relay_gpio, current_state, shed_by_automation, manual_override,
       shed_below_soc_pct, restore_above_soc_pct, estimated_watts
     ) VALUES
       ($1, 0, 'Tier 1 \xB7 Emergency Bus', 'Emergency Light & Wi-Fi / USB Port (Always-On Protected)', 1, NULL, TRUE, FALSE, FALSE, 10, 20, 1.20),
       ($1, 1, 'Tier 2 \xB7 Essential Zone', 'Living Room Main Light / Mini Fan (Relay 1 \xB7 GPIO 26)', 2, 26, TRUE, FALSE, FALSE, 40, 50, 1.65),
       ($1, 2, 'Tier 3 \xB7 Comfort Zone', 'Porch & Outdoor Garden Lights (Relay 2 \xB7 GPIO 27)', 3, 27, TRUE, FALSE, FALSE, 65, 75, 1.35)`,
    [deviceId]
  );
  const curve = [
    { minsAgo: 130, sv: 3.6, sa: 0.18, lv: 5, la: 0.42, bv: 3.74, soc: 56, temp: 28.4, ldr: 30, mode: "ECO_SHED" },
    { minsAgo: 120, sv: 4.3, sa: 0.34, lv: 5, la: 0.46, bv: 3.77, soc: 59, temp: 29.1, ldr: 44, mode: "ECO_SHED" },
    { minsAgo: 110, sv: 4.8, sa: 0.52, lv: 5, la: 0.52, bv: 3.82, soc: 63, temp: 30, ldr: 58, mode: "BALANCED" },
    { minsAgo: 100, sv: 5.2, sa: 0.68, lv: 5, la: 0.6, bv: 3.88, soc: 68, temp: 31.2, ldr: 70, mode: "SOLAR_SURPLUS" },
    { minsAgo: 90, sv: 5.5, sa: 0.82, lv: 5, la: 0.68, bv: 3.94, soc: 73, temp: 32, ldr: 79, mode: "SOLAR_SURPLUS" },
    { minsAgo: 80, sv: 5.7, sa: 0.91, lv: 5, la: 0.72, bv: 3.99, soc: 78, temp: 32.8, ldr: 85, mode: "SOLAR_SURPLUS" },
    { minsAgo: 70, sv: 4.6, sa: 0.44, lv: 5, la: 0.68, bv: 3.96, soc: 76, temp: 32.1, ldr: 51, mode: "BALANCED" },
    { minsAgo: 60, sv: 5.6, sa: 0.88, lv: 5, la: 0.7, bv: 4.01, soc: 80, temp: 33.1, ldr: 84, mode: "SOLAR_SURPLUS" },
    { minsAgo: 50, sv: 5.8, sa: 0.96, lv: 5, la: 0.72, bv: 4.05, soc: 83, temp: 33.6, ldr: 90, mode: "SOLAR_SURPLUS" },
    { minsAgo: 40, sv: 5.9, sa: 1.04, lv: 5, la: 0.74, bv: 4.09, soc: 86, temp: 34, ldr: 94, mode: "SOLAR_SURPLUS" },
    { minsAgo: 30, sv: 5.85, sa: 1, lv: 5, la: 0.74, bv: 4.11, soc: 87, temp: 34.2, ldr: 92, mode: "SOLAR_SURPLUS" },
    { minsAgo: 20, sv: 5.8, sa: 0.98, lv: 5, la: 0.72, bv: 4.12, soc: 88, temp: 34.1, ldr: 91, mode: "SOLAR_SURPLUS" },
    { minsAgo: 10, sv: 5.78, sa: 0.96, lv: 5, la: 0.7, bv: 4.12, soc: 89, temp: 33.9, ldr: 90, mode: "SOLAR_SURPLUS" },
    { minsAgo: 1, sv: 5.82, sa: 0.99, lv: 5.01, la: 0.72, bv: 4.13, soc: 89, temp: 33.8, ldr: 92, mode: "SOLAR_SURPLUS" }
  ];
  const now = Date.now();
  for (const c of curve) {
    const sp = Number((c.sv * c.sa).toFixed(2));
    const lp = Number((c.lv * c.la).toFixed(2));
    await db.query(
      `INSERT INTO telemetry_readings (
         device_id, solar_voltage_v, solar_current_a, solar_power_w,
         load_voltage_v, load_current_a, load_power_w,
         battery_voltage_v, battery_soc_pct, temp_celsius, ldr_light_pct,
         operating_mode, synced_from_offline, recorded_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,FALSE,$13)`,
      [
        deviceId,
        c.sv,
        c.sa,
        sp,
        c.lv,
        c.la,
        lp,
        c.bv,
        c.soc,
        c.temp,
        c.ldr,
        c.mode,
        new Date(now - c.minsAgo * 6e4).toISOString()
      ]
    );
  }
  await db.query(
    `INSERT INTO alerts_events (device_id, alert_type, severity, message, resolved)
     VALUES ($1, 'SYSTEM_READY', 'INFO', 'SinagGrid PH ESP32 Microgrid online. Use the Simulation Controls to preview live Brownout Load-Shedding & 2.4" TFT HUD!', FALSE)`,
    [deviceId]
  );
  await ensureEnterpriseAccountsAndFleet(db);
  return true;
}
if (safeFile2 && process.argv[1] && path5.resolve(process.argv[1]) === path5.resolve(safeFile2)) {
  const db = getDb();
  seedDatabase(db).then(async (seeded) => {
    console.log(seeded ? "[SinagGrid DB] Seeded prototype house." : "[SinagGrid DB] Already seeded.");
    await db.close();
  }).catch(async (err) => {
    console.error(err);
    await db.close();
    process.exit(1);
  });
}

// src/index.ts
var coreApp = createApp();
var vercelApp = express2();
var initPromise = null;
function ensureInitialized() {
  if (!initPromise) {
    initPromise = (async () => {
      const db = getDb();
      await runMigrations(db);
      await seedDatabase(db);
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}
vercelApp.use(async (_req, _res, next) => {
  try {
    await ensureInitialized();
    next();
  } catch (err) {
    next(err);
  }
});
vercelApp.use(coreApp);
var index_default = vercelApp;
export {
  index_default as default
};
