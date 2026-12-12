import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createDatabaseClient, setDb, type DatabaseClient } from '../src/db/client.js';
import { runMigrations } from '../src/db/migrate.js';
import { DEMO_DEVICE_API_KEY, DEMO_DEVICE_CODE, seedDatabase } from '../src/db/seed.js';

describe('SinagGrid PH — ESP32 Telemetry Auth, Priority Load-Shedding & Offline Sync', () => {
  let db: DatabaseClient;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    db = createDatabaseClient('pglite://memory');
    setDb(db);
    await runMigrations(db);
    await seedDatabase(db);
    app = createApp();
  });

  afterAll(async () => {
    await db.close();
  });

  it('rejects unauthenticated ESP32 telemetry with 401 and accepts valid device API key', async () => {
    const bad = await request(app)
      .post('/api/v1/iot/telemetry')
      .set('x-device-code', DEMO_DEVICE_CODE)
      .set('x-device-key', 'wrong_key')
      .send({
        solarVoltageV: 5.5,
        solarCurrentA: 0.8,
        loadVoltageV: 5.0,
        loadCurrentA: 0.5,
        batteryVoltageV: 4.0,
        batterySocPct: 82,
        tempCelsius: 33,
      });
    expect(bad.status).toBe(401);

    const ok = await request(app)
      .post('/api/v1/iot/telemetry')
      .set('x-device-code', DEMO_DEVICE_CODE)
      .set('x-device-key', DEMO_DEVICE_API_KEY)
      .send({
        solarVoltageV: 5.8,
        solarCurrentA: 0.9,
        loadVoltageV: 5.0,
        loadCurrentA: 0.6,
        batteryVoltageV: 4.1,
        batterySocPct: 86,
        tempCelsius: 33.5,
        ldrLightPct: 90,
      });
    expect(ok.status).toBe(201);
    expect(ok.body.data.operatingMode).toBe('SOLAR_SURPLUS');
  });

  it('automatically sheds Tier 3 (<65%) and Tier 2 (<40%) during brownout while keeping Tier 1 Critical ON', async () => {
    const brownout = await request(app)
      .post('/api/v1/iot/telemetry')
      .set('x-device-code', DEMO_DEVICE_CODE)
      .set('x-device-key', DEMO_DEVICE_API_KEY)
      .send({
        solarVoltageV: 1.1,
        solarCurrentA: 0.04,
        loadVoltageV: 4.95,
        loadCurrentA: 0.25,
        batteryVoltageV: 3.55,
        batterySocPct: 32,
        tempCelsius: 30,
        ldrLightPct: 10,
      });
    expect(brownout.status).toBe(201);
    expect(brownout.body.data.operatingMode).toBe('BROWNOUT_CRITICAL');

    const zones = brownout.body.data.zones as Array<{ priorityTier: number; desiredState: boolean }>;
    expect(zones.find((z) => z.priorityTier === 1)?.desiredState).toBe(true);
    expect(zones.find((z) => z.priorityTier === 2)?.desiredState).toBe(false);
    expect(zones.find((z) => z.priorityTier === 3)?.desiredState).toBe(false);

    // Hysteresis test: at 45% SoC (above 40% shed but below 50% restore), Tier 2 must stay OFF!
    const hysteresis = await request(app)
      .post('/api/v1/iot/telemetry')
      .set('x-device-code', DEMO_DEVICE_CODE)
      .set('x-device-key', DEMO_DEVICE_API_KEY)
      .send({
        solarVoltageV: 4.2,
        solarCurrentA: 0.4,
        loadVoltageV: 5.0,
        loadCurrentA: 0.25,
        batteryVoltageV: 3.72,
        batterySocPct: 45,
        tempCelsius: 31,
      });
    const hZones = hysteresis.body.data.zones as Array<{ priorityTier: number; desiredState: boolean }>;
    expect(hZones.find((z) => z.priorityTier === 2)?.desiredState).toBe(false);
  });

  it('syncs buffered LittleFS offline readings cleanly via /iot/sync-batch', async () => {
    const batchRes = await request(app)
      .post('/api/v1/iot/sync-batch')
      .set('x-device-code', DEMO_DEVICE_CODE)
      .set('x-device-key', DEMO_DEVICE_API_KEY)
      .send({
        readings: [
          { solarVoltageV: 5.1, solarCurrentA: 0.6, loadVoltageV: 5.0, loadCurrentA: 0.4, batteryVoltageV: 3.9, batterySocPct: 76, tempCelsius: 32 },
          { solarVoltageV: 5.4, solarCurrentA: 0.7, loadVoltageV: 5.0, loadCurrentA: 0.4, batteryVoltageV: 3.95, batterySocPct: 79, tempCelsius: 32.5 },
        ],
      });
    expect(batchRes.status).toBe(201);
    expect(batchRes.body.data.syncedCount).toBe(2);
  });

  it('evaluates Philippine Typhoon Weather Intelligence and proactively syncs Storm Reserve policy to DB & ESP32', async () => {
    const citiesRes = await request(app).get('/api/v1/weather/cities');
    expect(citiesRes.status).toBe(200);
    expect(citiesRes.body.data.length).toBeGreaterThanOrEqual(8);

    const stormForecast = await request(app).get('/api/v1/weather?city=manila&simulateTyphoon=true');
    expect(stormForecast.status).toBe(200);
    expect(stormForecast.body.data.source).toBe('typhoon-simulation');
    expect(stormForecast.body.data.next12h.hourly).toHaveLength(12);
    expect(stormForecast.body.data.assessment.riskLevel).toBe('STORM_ALERT');
    expect(stormForecast.body.data.assessment.stormReserveRecommended).toBe(true);
    expect(stormForecast.body.data.assessment.recommendedTier2ShedPct).toBe(55);
    expect(stormForecast.body.data.assessment.recommendedTier3ShedPct).toBe(80);

    const applyRes = await request(app)
      .post(`/api/v1/devices/${DEMO_DEVICE_CODE}/apply-weather-policy`)
      .send({ city: 'bulacan', simulateTyphoon: true });
    expect(applyRes.status).toBe(200);
    expect(applyRes.body.data.applied).toBe(true);

    const dashRes = await request(app).get(`/api/v1/dashboard?device=${DEMO_DEVICE_CODE}`);
    expect(dashRes.status).toBe(200);
    expect(Number(dashRes.body.data.device.reserveSocPct)).toBe(25);

    const zones = dashRes.body.data.zones as Array<{
      channelNum: number;
      shedBelowSocPct: number;
      manualOverride: boolean;
    }>;
    expect(Number(zones.find((z) => z.channelNum === 1)?.shedBelowSocPct)).toBe(55);
    expect(Number(zones.find((z) => z.channelNum === 2)?.shedBelowSocPct)).toBe(80);
    expect(zones.find((z) => z.channelNum === 1)?.manualOverride).toBe(false);

    const alerts = dashRes.body.data.alerts as Array<{ alert_type: string }>;
    expect(alerts.some((a) => a.alert_type === 'TYPHOON_RESERVE_ACTIVATED')).toBe(true);

    const commands = dashRes.body.data.recentCommands as Array<{ command_type: string; status: string }>;
    expect(commands.some((c) => c.command_type === 'WEATHER_POLICY_SYNC' && c.status === 'PENDING')).toBe(true);
  });
});
