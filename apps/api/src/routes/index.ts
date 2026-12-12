import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/client.js';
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

v1Router.get('/health', async (_req, res) => {
  try {
    const db = getDb();
    await db.query('SELECT 1');
    res.json({ status: 'ok', service: 'sinaggrid-ph-api', dbEngine: db.mode, timestamp: new Date().toISOString() });
  } catch {
    res.status(503).json({ status: 'degraded' });
  }
});

// Dashboard live snapshot
v1Router.get('/dashboard', async (req, res, next) => {
  try {
    const code = typeof req.query.device === 'string' ? req.query.device : 'SG-HOUSE-01';
    res.json({ data: await getDashboardSnapshot(code) });
  } catch (err) {
    next(err);
  }
});

// Zone manual override & priority threshold controls
const zoneUpdateSchema = z.object({
  currentState: z.boolean().optional(),
  manualOverride: z.boolean().optional(),
  shedBelowSocPct: z.coerce.number().min(10).max(90).optional(),
  restoreAboveSocPct: z.coerce.number().min(15).max(95).optional(),
});

v1Router.patch('/devices/:code/zones/:channel', async (req, res, next) => {
  try {
    const b = zoneUpdateSchema.parse(req.body);
    const channel = Number.parseInt(req.params.channel, 10);
    res.json({ data: await updateZoneControl(req.params.code, channel, b) });
  } catch (err) {
    next(err);
  }
});

// Device settings (Utility Rate PHP/kWh, Battery Wh, Reserve %)
const settingsSchema = z.object({
  houseName: z.string().min(2).max(120).optional(),
  utilityRatePhp: z.coerce.number().min(0).max(100).optional(),
  batteryCapacityWh: z.coerce.number().min(5).max(50000).optional(),
  reserveSocPct: z.coerce.number().min(5).max(40).optional(),
});

v1Router.patch('/devices/:code/settings', async (req, res, next) => {
  try {
    const b = settingsSchema.parse(req.body);
    res.json({ data: await updateDeviceSettings(req.params.code, b) });
  } catch (err) {
    next(err);
  }
});

// Interactive Philippine Hardware & Weather Scenario Simulator
const simSchema = z.object({
  scenario: z.enum([
    'SUNNY_NOON',
    'CLOUDY_AFTERNOON',
    'TYPHOON_BROWNOUT',
    'THERMAL_OVERHEAT',
    'OFFLINE_BURST_SYNC',
  ]),
});

v1Router.post('/devices/:code/simulate', async (req, res, next) => {
  try {
    const b = simSchema.parse(req.body);
    res.json({ data: await runHardwareSimulation(req.params.code, b.scenario) });
  } catch (err) {
    next(err);
  }
});

// Resolve alert
v1Router.post('/alerts/:id/resolve', async (req, res, next) => {
  try {
    res.json({ data: await resolveAlert(req.params.id) });
  } catch (err) {
    next(err);
  }
});

// --- LIVE PHILIPPINE TYPHOON-AWARE WEATHER INTELLIGENCE (OPEN-METEO, FREE, ZERO API KEY) ---
v1Router.get('/weather/cities', (_req, res) => {
  res.json({ data: PHILIPPINE_CITIES });
});

v1Router.get('/weather', async (req, res, next) => {
  try {
    const city = typeof req.query.city === 'string' ? req.query.city : 'manila';
    const simulateTyphoon = req.query.simulateTyphoon === 'true';
    res.json({ data: await getPhilippineWeatherIntelligence(city, simulateTyphoon) });
  } catch (err) {
    next(err);
  }
});

const applyWeatherSchema = z.object({
  city: z.string().min(2).max(40).default('manila'),
  simulateTyphoon: z.boolean().default(false),
});

v1Router.post('/devices/:code/apply-weather-policy', async (req, res, next) => {
  try {
    const b = applyWeatherSchema.parse(req.body ?? {});
    res.json({ data: await applyWeatherPolicyToDevice(req.params.code, b.city, b.simulateTyphoon) });
  } catch (err) {
    next(err);
  }
});

// --- REAL ESP32 EDGE TELEMETRY INGESTION (DEVICE API KEY AUTHENTICATED) ---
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
