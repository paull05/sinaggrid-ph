import { Router, type Request } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../config/env.js';
import { getDb } from '../db/client.js';
import jwt from 'jsonwebtoken';
import {
  clearSessionCookie,
  loadAuthUserProfile,
  requireAuth,
  requireRole,
  SESSION_COOKIE_NAME,
  setSessionCookie,
} from '../middleware/auth.js';
import {
  buildPasskeyLoginOptions,
  buildPasskeyRegisterOptions,
  extractRpIdFromHost,
  verifyPasskeyAuthentication,
  verifyPasskeyRegistration,
} from '../services/passkey.service.js';
import {
  createTeamUser,
  createWorkspace,
  isGoogleOAuthConfigured,
  listTeamUsers,
  loginOrRegisterWithGoogle,
  loginWithCredentials,
  recordLogoutAudit,
  registerAccount,
  switchActiveWorkspace,
  updateTeamUserStatus,
} from '../services/auth.service.js';
import { generateSecureToken } from '../utils/crypto.js';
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
  getIoTDashboard,
  resolveAlert,
  runCustomSimulation,
  runHardwareSimulation,
  updateDeviceSettings,
  updateZoneControl,
} from '../services/microgrid.service.js';
import {
  applyWeatherPolicyToDevice,
  getPhilippineWeatherIntelligence,
  PHILIPPINE_CITIES,
} from '../services/weather.service.js';
import {
  getLatestKinetiqTelemetry,
  ingestKinetiqTelemetry,
} from '../services/kinetiq.service.js';

export const v1Router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 500 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  message: {
    error: { code: 'RATE_LIMITED', message: 'Too many sign-in attempts. Please wait 15 minutes.' },
  },
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.NODE_ENV === 'test' ? 2000 : 240,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  message: {
    error: { code: 'RATE_LIMITED', message: 'Too many API requests. Please slow down briefly.' },
  },
});

v1Router.use(apiLimiter);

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
    const { user, starterDevice } = await registerAccount(b);
    res.status(201).json({
      data: {
        verificationRequired: true,
        email: user.email,
        starterDevice,
      },
    });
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

v1Router.post('/auth/logout', requireAuth, async (req, res, next) => {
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

// ==================== W3C WEBAUTHN PASSKEY / BIOMETRIC AUTH (ZERO API KEYS!) ====================
function resolveRequestRpId(req: Request): string {
  const originHeader = req.headers.origin;
  if (typeof originHeader === 'string' && originHeader.startsWith('http')) {
    try {
      return new URL(originHeader).hostname.toLowerCase();
    } catch {
      // fall through
    }
  }
  const fwdHost = req.headers['x-forwarded-host']?.toString();
  return extractRpIdFromHost(fwdHost || req.get('host') || req.hostname);
}

const passkeyRegOptionsSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  email: z.string().email().optional(),
  workspaceName: z.string().min(2).max(120).optional(),
  cityId: z.string().min(2).max(32).default('tacloban'),
});

v1Router.post('/auth/passkey/register-options', loginLimiter, async (req, res, next) => {
  try {
    const b = passkeyRegOptionsSchema.parse(req.body ?? {});
    const rpId = resolveRequestRpId(req);

    // Check if caller already has an active session cookie (linking Passkey to existing account)
    let existingUser = undefined;
    const cookieToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    if (cookieToken && !b.email) {
      try {
        const decoded = jwt.verify(cookieToken, env.JWT_ACCESS_SECRET) as { sub?: string };
        if (decoded.sub) existingUser = (await loadAuthUserProfile(decoded.sub)) ?? undefined;
      } catch {
        // ignore invalid cookie when registering fresh
      }
    }

    const out = await buildPasskeyRegisterOptions({
      rpId,
      existingUser,
      newAccount:
        !existingUser && b.email && b.fullName && b.workspaceName
          ? {
              fullName: b.fullName,
              email: b.email,
              workspaceName: b.workspaceName,
              cityId: b.cityId,
            }
          : undefined,
    });
    res.json({ data: out });
  } catch (err) {
    next(err);
  }
});

const passkeyRegVerifySchema = z.object({
  challengeToken: z.string().min(10),
  credentialId: z.string().min(8).max(512),
  clientDataJSON: z.string().min(16),
  authenticatorData: z.string().min(32),
  publicKeySpki: z.string().min(32),
  algorithm: z.number().int().optional(),
  deviceLabel: z.string().max(120).optional(),
});

v1Router.post('/auth/passkey/register-verify', loginLimiter, async (req, res, next) => {
  try {
    const b = passkeyRegVerifySchema.parse(req.body);
    const { user, token, starterDevice, credentialId } = await verifyPasskeyRegistration(b);
    setSessionCookie(res, token);
    res.status(201).json({ data: { user, starterDevice, credentialId } });
  } catch (err) {
    next(err);
  }
});

const passkeyLoginOptionsSchema = z.object({
  email: z.string().email().optional(),
  knownCredentialIds: z.array(z.string().max(512)).max(10).optional(),
});

v1Router.post('/auth/passkey/login-options', loginLimiter, async (req, res, next) => {
  try {
    const b = passkeyLoginOptionsSchema.parse(req.body ?? {});
    const rpId = resolveRequestRpId(req);
    const out = await buildPasskeyLoginOptions({
      rpId,
      email: b.email,
      knownCredentialIds: b.knownCredentialIds,
    });
    res.json({ data: out });
  } catch (err) {
    next(err);
  }
});

const passkeyLoginVerifySchema = z.object({
  challengeToken: z.string().min(10),
  credentialId: z.string().min(8).max(512),
  clientDataJSON: z.string().min(16),
  authenticatorData: z.string().min(32),
  signature: z.string().min(16),
});

v1Router.post('/auth/passkey/login-verify', loginLimiter, async (req, res, next) => {
  try {
    const b = passkeyLoginVerifySchema.parse(req.body);
    const { user, token } = await verifyPasskeyAuthentication(b);
    setSessionCookie(res, token);
    res.json({ data: { user } });
  } catch (err) {
    next(err);
  }
});

// ==================== GOOGLE OAUTH 2.0 ("CONTINUE WITH GOOGLE") ====================
const OAUTH_STATE_COOKIE = 'sinaggrid_oauth_state';

function resolvePublicAppOrigin(): string {
  if (env.PUBLIC_APP_URL.trim()) {
    return env.PUBLIC_APP_URL.trim().replace(/\/+$/, '');
  }
  return env.CORS_ORIGIN.split(',')[0].trim().replace(/\/+$/, '');
}

v1Router.get('/auth/providers', (_req, res) => {
  const origin = resolvePublicAppOrigin();
  res.json({
    data: {
      googleEnabled: isGoogleOAuthConfigured(),
      callbackUrl: `${origin}/api/v1/auth/google/callback`,
    },
  });
});

v1Router.get('/auth/google', (_req, res) => {
  const origin = resolvePublicAppOrigin();
  if (!isGoogleOAuthConfigured()) {
    res.redirect(`${origin}/?auth_error=google_not_configured`);
    return;
  }

  const state = generateSecureToken(24);
  res.cookie(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    maxAge: 10 * 60 * 1000,
    path: '/',
  });

  const redirectUri = `${origin}/api/v1/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID.trim(),
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });

  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

v1Router.get('/auth/google/callback', async (req, res) => {
  const origin = resolvePublicAppOrigin();
  const clearState = () =>
    res.clearCookie(OAUTH_STATE_COOKIE, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      path: '/',
    });

  try {
    if (!isGoogleOAuthConfigured()) {
      clearState();
      res.redirect(`${origin}/?auth_error=google_not_configured`);
      return;
    }

    if (typeof req.query.error === 'string') {
      clearState();
      res.redirect(`${origin}/?auth_error=google_cancelled`);
      return;
    }

    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const cookieState = req.cookies?.[OAUTH_STATE_COOKIE] as string | undefined;
    clearState();

    if (!code || !state || !cookieState || state !== cookieState) {
      res.redirect(`${origin}/?auth_error=oauth_state_mismatch`);
      return;
    }

    const redirectUri = `${origin}/api/v1/auth/google/callback`;
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID.trim(),
        client_secret: env.GOOGLE_CLIENT_SECRET.trim(),
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }).toString(),
    });

    if (!tokenRes.ok) {
      res.redirect(`${origin}/?auth_error=google_token_exchange_failed`);
      return;
    }

    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      res.redirect(`${origin}/?auth_error=google_missing_token`);
      return;
    }

    const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    if (!profileRes.ok) {
      res.redirect(`${origin}/?auth_error=google_profile_failed`);
      return;
    }

    const profile = (await profileRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!profile.sub || !profile.email || profile.email_verified === false) {
      res.redirect(`${origin}/?auth_error=google_unverified_email`);
      return;
    }

    const { token } = await loginOrRegisterWithGoogle({
      googleSub: profile.sub,
      email: profile.email,
      fullName: profile.name || profile.email.split('@')[0],
      avatarUrl: profile.picture || null,
    });

    setSessionCookie(res, token);
    res.redirect(`${origin}/`);
  } catch {
    clearState();
    res.redirect(`${origin}/?auth_error=google_auth_failed`);
  }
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
      res.json({ data: await updateZoneControl(req.params.code, channel, b, req.user) });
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

const customSimSchema = z.object({
  batterySocPct: z.coerce.number().min(0).max(100),
  solarPowerW: z.coerce.number().min(0).max(5000),
  tempCelsius: z.coerce.number().min(10).max(75),
  ldrLightPct: z.coerce.number().min(0).max(100).default(50),
  resetOverrides: z.boolean().optional(),
});

v1Router.post(
  '/devices/:code/simulate-custom',
  requireAuth,
  requireRole('ADMIN', 'OPERATOR'),
  async (req, res, next) => {
    try {
      await assertDeviceInWorkspace(req.params.code, req.user!.activeWorkspaceId);
      const b = customSimSchema.parse(req.body);
      res.json({ data: await runCustomSimulation(req.params.code, b, req.user) });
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

v1Router.get('/iot/dashboard', async (req, res, next) => {
  try {
    const code = String(req.headers['x-device-code'] ?? '');
    const apiKey = String(req.headers['x-device-key'] ?? '');
    res.json({ data: await getIoTDashboard(code, apiKey) });
  } catch (err) {
    next(err);
  }
});

// ==================== KINETIQ EDGE HARDWARE TELEMETRY ====================
const kinetiqTelemetrySchema = z.object({
  sessionId: z.string().min(1).max(64),
  athleteId: z.string().min(1).max(64),
  repCount: z.coerce.number().int().min(0).max(1000),
  accelerationPeakG: z.coerce.number().min(0).max(20),
  roomTempC: z.coerce.number().min(-20).max(120),
  humidityPct: z.coerce.number().min(0).max(100),
  batteryPct: z.coerce.number().min(0).max(100),
  signalStrength: z.coerce.number().int().min(-100).max(0),
  syncedFromOffline: z.boolean().optional(),
  recordedAt: z.string().optional(),
});

v1Router.post('/kinetiq/telemetry', async (req, res, next) => {
  try {
    const code = String(req.headers['x-device-code'] ?? '');
    const apiKey = String(req.headers['x-device-key'] ?? '');
    const parsed = kinetiqTelemetrySchema.parse(req.body);
    res.status(201).json({
      data: await ingestKinetiqTelemetry(code, apiKey, parsed),
    });
  } catch (err) {
    next(err);
  }
});

v1Router.get('/kinetiq/edge/latest', async (req, res, next) => {
  try {
    const code = String(req.headers['x-device-code'] ?? '');
    const apiKey = String(req.headers['x-device-key'] ?? '');
    res.json({ data: await getLatestKinetiqTelemetry(code, apiKey) });
  } catch (err) {
    next(err);
  }
});
