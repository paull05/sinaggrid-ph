import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../config/env.js';
import { getDb } from '../db/client.js';
import {
  clearSessionCookie,
  requireAuth,
  requireRole,
  setSessionCookie,
} from '../middleware/auth.js';
import {
  createTeamUser,
  createWorkspace,
  listTeamUsers,
  loginWithCredentials,
  recordLogoutAudit,
  registerAccount,
  switchActiveWorkspace,
  updateTeamUserStatus,
} from '../services/auth.service.js';
import {
  assertAlertInWorkspace,
  assertDeviceInWorkspace,
  buildExecutiveReport,
  listAuditLogs,
  listFleetDevices,
  provisionNewDevice,
  resolveWorkspaceDeviceCode,
  rotateDeviceApiKey,
} from '../services/enterprise.service.js';
import {
  getDashboardSnapshot,
  ingestOfflineBatch,
  ingestTelemetry,
  resolveAlert,
  runHardwareSimulation,
  updateDeviceSettings,
  updateZoneControl,
} from '../services/microgrid.service.js';
import {
  applyWeatherPolicyToDevice,
  getPhilippineWeatherIntelligence,
  PHILIPPINE_CITIES,
} from '../services/weather.service.js';

export const v1Router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 500 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: { code: 'RATE_LIMITED', message: 'Too many sign-in attempts. Please wait 15 minutes.' },
  },
});

v1Router.get('/health', async (_req, res) => {
  try {
    const db = getDb();
    await db.query('SELECT 1');
    res.json({
      status: 'ok',
      service: 'sinaggrid-ph-api',
      dbEngine: db.mode,
      enterpriseRbac: true,
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({ status: 'degraded' });
  }
});

// ==================== ENTERPRISE AUTH & SESSIONS (JWT HttpOnly Cookie) ====================
const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6).max(128),
});

const registerSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  workspaceName: z.string().min(2).max(120),
  cityId: z.string().min(2).max(32).default('tacloban'),
});

v1Router.post('/auth/register', loginLimiter, async (req, res, next) => {
  try {
    const b = registerSchema.parse(req.body);
    const { user, token, starterDevice } = await registerAccount(b);
    setSessionCookie(res, token);
    res.status(201).json({ data: { user, starterDevice } });
  } catch (err) {
    next(err);
  }
});

v1Router.post('/auth/login', loginLimiter, async (req, res, next) => {
  try {
    const b = loginSchema.parse(req.body);
    const { user, token } = await loginWithCredentials(b.email, b.password);
    setSessionCookie(res, token);
    res.json({ data: { user } });
  } catch (err) {
    next(err);
  }
});

v1Router.post('/auth/logout', async (req, res, next) => {
  try {
    await recordLogoutAudit(req.user);
    clearSessionCookie(res);
    res.json({ data: { signedOut: true } });
  } catch (err) {
    next(err);
  }
});

v1Router.get('/auth/me', requireAuth, (req, res) => {
  res.json({ data: { user: req.user } });
});

// ==================== MULTI-PROJECT WORKSPACES (1 ACCOUNT = MANY PROJECTS) ====================
v1Router.get('/workspaces', requireAuth, (req, res) => {
  res.json({
    data: {
      activeWorkspaceId: req.user!.activeWorkspaceId,
      workspaces: req.user!.workspaces,
    },
  });
});

const createWorkspaceSchema = z.object({
  name: z.string().min(2).max(120),
  description: z.string().max(240).optional(),
  cityId: z.string().min(2).max(32).default('tacloban'),
  planTier: z.enum(['STARTER', 'PRO_FLEET', 'ENTERPRISE']).default('PRO_FLEET'),
});

v1Router.post('/workspaces', requireAuth, async (req, res, next) => {
  try {
    const b = createWorkspaceSchema.parse(req.body);
    const result = await createWorkspace(req.user!, b);
    res.status(201).json({ data: result });
  } catch (err) {
    next(err);
  }
});

v1Router.post('/workspaces/:id/switch', requireAuth, async (req, res, next) => {
  try {
    const user = await switchActiveWorkspace(req.user!, req.params.id);
    res.json({ data: { user } });
  } catch (err) {
    next(err);
  }
});

// ==================== DASHBOARD & TELEMETRY (WORKSPACE-SCOPED) ====================
v1Router.get('/dashboard', requireAuth, async (req, res, next) => {
  try {
    const requested = typeof req.query.device === 'string' ? req.query.device : undefined;
    const code = await resolveWorkspaceDeviceCode(req.user!.activeWorkspaceId, requested);
    res.json({ data: await getDashboardSnapshot(code) });
  } catch (err) {
    next(err);
  }
});

// ==================== OPERATIONAL CONTROLS (ADMIN & OPERATOR ONLY) ====================
const zoneUpdateSchema = z.object({
  currentState: z.boolean().optional(),
  manualOverride: z.boolean().optional(),
  shedBelowSocPct: z.coerce.number().min(10).max(90).optional(),
  restoreAboveSocPct: z.coerce.number().min(15).max(95).optional(),
});

v1Router.patch(
  '/devices/:code/zones/:channel',
  requireAuth,
  requireRole('ADMIN', 'OPERATOR'),
  async (req, res, next) => {
    try {
      await assertDeviceInWorkspace(req.params.code, req.user!.activeWorkspaceId);
      const b = zoneUpdateSchema.parse(req.body);
      const channel = Number.parseInt(req.params.channel, 10);
      res.json({ data: await updateZoneControl(req.params.code, channel, b) });
    } catch (err) {
      next(err);
    }
  }
);

const settingsSchema = z.object({
  houseName: z.string().min(2).max(120).optional(),
  cityId: z.string().min(2).max(32).optional(),
  utilityRatePhp: z.coerce.number().min(0).max(100).optional(),
  batteryCapacityWh: z.coerce.number().min(5).max(50000).optional(),
  reserveSocPct: z.coerce.number().min(5).max(40).optional(),
});

v1Router.patch(
  '/devices/:code/settings',
  requireAuth,
  requireRole('ADMIN', 'OPERATOR'),
  async (req, res, next) => {
    try {
      await assertDeviceInWorkspace(req.params.code, req.user!.activeWorkspaceId);
      const b = settingsSchema.parse(req.body);
      res.json({ data: await updateDeviceSettings(req.params.code, b) });
    } catch (err) {
      next(err);
    }
  }
);

const simSchema = z.object({
  scenario: z.enum([
    'SUNNY_NOON',
    'CLOUDY_AFTERNOON',
    'TYPHOON_BROWNOUT',
    'THERMAL_OVERHEAT',
    'OFFLINE_BURST_SYNC',
  ]),
});

v1Router.post(
  '/devices/:code/simulate',
  requireAuth,
  requireRole('ADMIN', 'OPERATOR'),
  async (req, res, next) => {
    try {
      await assertDeviceInWorkspace(req.params.code, req.user!.activeWorkspaceId);
      const b = simSchema.parse(req.body);
      res.json({ data: await runHardwareSimulation(req.params.code, b.scenario) });
    } catch (err) {
      next(err);
    }
  }
);

v1Router.post(
  '/alerts/:id/resolve',
  requireAuth,
  requireRole('ADMIN', 'OPERATOR'),
  async (req, res, next) => {
    try {
      await assertAlertInWorkspace(req.params.id, req.user!.activeWorkspaceId);
      res.json({ data: await resolveAlert(req.params.id) });
    } catch (err) {
      next(err);
    }
  }
);

// ==================== LIVE PHILIPPINE TYPHOON-AWARE WEATHER INTELLIGENCE ====================
v1Router.get('/weather/cities', (_req, res) => {
  res.json({ data: PHILIPPINE_CITIES });
});

v1Router.get('/weather', requireAuth, async (req, res, next) => {
  try {
    const city = typeof req.query.city === 'string' ? req.query.city : 'tacloban';
    const simulateTyphoon = req.query.simulateTyphoon === 'true';
    res.json({ data: await getPhilippineWeatherIntelligence(city, simulateTyphoon) });
  } catch (err) {
    next(err);
  }
});

const applyWeatherSchema = z.object({
  city: z.string().min(2).max(40).default('tacloban'),
  simulateTyphoon: z.boolean().default(false),
});

v1Router.post(
  '/devices/:code/apply-weather-policy',
  requireAuth,
  requireRole('ADMIN', 'OPERATOR'),
  async (req, res, next) => {
    try {
      await assertDeviceInWorkspace(req.params.code, req.user!.activeWorkspaceId);
      const b = applyWeatherSchema.parse(req.body ?? {});
      res.json({ data: await applyWeatherPolicyToDevice(req.params.code, b.city, b.simulateTyphoon) });
    } catch (err) {
      next(err);
    }
  }
);

// ==================== MULTI-SITE FLEET, EXECUTIVE REPORT & ADMIN RBAC (WORKSPACE-SCOPED) ====================
v1Router.get('/fleet', requireAuth, async (req, res, next) => {
  try {
    res.json({ data: await listFleetDevices(req.user!.activeWorkspaceId) });
  } catch (err) {
    next(err);
  }
});

v1Router.get('/devices/:code/executive-report', requireAuth, async (req, res, next) => {
  try {
    res.json({ data: await buildExecutiveReport(req.params.code, req.user!) });
  } catch (err) {
    next(err);
  }
});

const provisionDeviceSchema = z.object({
  houseName: z.string().min(3).max(120),
  locationLabel: z.string().min(3).max(120),
  cityId: z.string().min(2).max(32).default('manila'),
  siteTier: z.enum(['RESIDENTIAL', 'COMMERCIAL', 'ENTERPRISE']).default('COMMERCIAL'),
  batteryCapacityWh: z.coerce.number().min(10).max(100000).default(2560),
  utilityRatePhp: z.coerce.number().min(1).max(60).default(12.8),
});

v1Router.post(
  '/fleet/devices',
  requireAuth,
  requireRole('ADMIN'),
  async (req, res, next) => {
    try {
      const b = provisionDeviceSchema.parse(req.body);
      res.status(201).json({ data: await provisionNewDevice(req.user!, b) });
    } catch (err) {
      next(err);
    }
  }
);

v1Router.post(
  '/fleet/devices/:code/rotate-key',
  requireAuth,
  requireRole('ADMIN'),
  async (req, res, next) => {
    try {
      res.json({ data: await rotateDeviceApiKey(req.user!, req.params.code) });
    } catch (err) {
      next(err);
    }
  }
);

v1Router.get('/admin/users', requireAuth, requireRole('ADMIN'), async (req, res, next) => {
  try {
    res.json({ data: await listTeamUsers(req.user!) });
  } catch (err) {
    next(err);
  }
});

const createUserSchema = z.object({
  email: z.string().email(),
  fullName: z.string().min(2).max(120),
  password: z.string().min(8).max(128),
  role: z.enum(['ADMIN', 'OPERATOR', 'VIEWER']),
  organizationName: z.string().min(2).max(120).optional(),
});

v1Router.post('/admin/users', requireAuth, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const b = createUserSchema.parse(req.body);
    res.status(201).json({ data: await createTeamUser(req.user!, b) });
  } catch (err) {
    next(err);
  }
});

const updateUserSchema = z.object({
  isActive: z.boolean().optional(),
  role: z.enum(['ADMIN', 'OPERATOR', 'VIEWER']).optional(),
});

v1Router.patch('/admin/users/:id', requireAuth, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const b = updateUserSchema.parse(req.body);
    res.json({ data: await updateTeamUserStatus(req.user!, req.params.id, b) });
  } catch (err) {
    next(err);
  }
});

v1Router.get('/admin/audit-logs', requireAuth, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const limit = Number.parseInt(String(req.query.limit ?? '60'), 10) || 60;
    res.json({ data: await listAuditLogs(req.user!.activeWorkspaceId, limit) });
  } catch (err) {
    next(err);
  }
});

// ==================== REAL ESP32 EDGE TELEMETRY INGESTION (DEVICE API KEY AUTH) ====================
const telemetrySchema = z.object({
  solarVoltageV: z.coerce.number().min(0).max(100),
  solarCurrentA: z.coerce.number().min(0).max(100),
  loadVoltageV: z.coerce.number().min(0).max(100),
  loadCurrentA: z.coerce.number().min(0).max(100),
  batteryVoltageV: z.coerce.number().min(0).max(100),
  batterySocPct: z.coerce.number().min(0).max(100),
  tempCelsius: z.coerce.number().min(-20).max(120),
  ldrLightPct: z.coerce.number().min(0).max(100).optional(),
  syncedFromOffline: z.boolean().optional(),
  recordedAt: z.string().optional(),
});

v1Router.post('/iot/telemetry', async (req, res, next) => {
  try {
    const code = String(req.headers['x-device-code'] ?? '');
    const apiKey = String(req.headers['x-device-key'] ?? '');
    const parsed = telemetrySchema.parse(req.body);
    const out = await ingestTelemetry(code, apiKey, parsed);
    res.status(201).json({ data: out });
  } catch (err) {
    next(err);
  }
});

v1Router.post('/iot/sync-batch', async (req, res, next) => {
  try {
    const code = String(req.headers['x-device-code'] ?? '');
    const apiKey = String(req.headers['x-device-key'] ?? '');
    const schema = z.object({ readings: z.array(telemetrySchema).min(1).max(100) });
    const parsed = schema.parse(req.body);
    const out = await ingestOfflineBatch(code, apiKey, parsed.readings);
    res.status(201).json({ data: out });
  } catch (err) {
    next(err);
  }
});
