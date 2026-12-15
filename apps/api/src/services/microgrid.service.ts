import { getDb, type DbExecutor } from '../db/client.js';
import type { AuthUser } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { sha256Hex } from '../utils/crypto.js';

export type OperatingMode =
  | 'SOLAR_SURPLUS'
  | 'BALANCED'
  | 'ECO_SHED'
  | 'BROWNOUT_CRITICAL'
  | 'THERMAL_PROTECT';

export type SimulationScenario =
  | 'SUNNY_NOON'
  | 'CLOUDY_AFTERNOON'
  | 'TYPHOON_BROWNOUT'
  | 'THERMAL_OVERHEAT'
  | 'OFFLINE_BURST_SYNC';

export interface TelemetryInput {
  solarVoltageV: number;
  solarCurrentA: number;
  loadVoltageV: number;
  loadCurrentA: number;
  batteryVoltageV: number;
  batterySocPct: number;
  tempCelsius: number;
  ldrLightPct?: number;
  syncedFromOffline?: boolean;
  recordedAt?: string;
}

interface ZoneRow {
  id: string;
  device_id: string;
  channel_num: number;
  zone_name: string;
  appliance_hint: string;
  priority_tier: 1 | 2 | 3;
  relay_gpio: number | null;
  current_state: boolean;
  shed_by_automation: boolean;
  manual_override: boolean;
  shed_below_soc_pct: string;
  restore_above_soc_pct: string;
  estimated_watts: string;
}

export function determineOperatingMode(
  solarPowerW: number,
  loadPowerW: number,
  socPct: number,
  tempC: number,
  reserveSocPct: number
): OperatingMode {
  if (tempC >= 46) return 'THERMAL_PROTECT';
  if (socPct <= Math.max(reserveSocPct + 10, 35)) return 'BROWNOUT_CRITICAL';
  if (socPct < 65 && solarPowerW < loadPowerW) return 'ECO_SHED';
  if (solarPowerW >= loadPowerW + 0.5) return 'SOLAR_SURPLUS';
  return 'BALANCED';
}

export function computeRuntimeAnalytics(params: {
  batteryCapacityWh: number;
  reserveSocPct: number;
  batterySocPct: number;
  solarPowerW: number;
  loadPowerW: number;
  totalSolarKwh: number;
  utilityRatePhp: number;
}) {
  const netPowerW = Number((params.solarPowerW - params.loadPowerW).toFixed(2));
  const usablePct = Math.max(0, params.batterySocPct - params.reserveSocPct) / 100;
  const remainingWh = Number((params.batteryCapacityWh * usablePct).toFixed(2));
  const missingWh = Number((params.batteryCapacityWh * ((100 - params.batterySocPct) / 100)).toFixed(2));

  let estimatedRuntimeHours: number | null = null;
  let estimatedTimeToFullHours: number | null = null;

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
    estimatedSavingsPhp,
  };
}

/**
 * Deterministic 3-Tier Priority Load-Shedding Engine with Hysteresis Anti-Chatter.
 * Identical logic to the ESP32 Edge Controller so Web & Hardware stay 100% synchronized.
 */
async function applyPriorityLoadShedding(
  tx: DbExecutor,
  deviceId: string,
  batterySocPct: number,
  tempCelsius: number,
  reserveSocPct: number
) {
  const zRes = await tx.query<ZoneRow>(
    'SELECT * FROM load_zones WHERE device_id = $1 ORDER BY priority_tier ASC, channel_num ASC',
    [deviceId]
  );

  const thermalEmergency = tempCelsius >= 46;
  const updatedZones: Array<ZoneRow & { current_state: boolean; shed_by_automation: boolean }> = [];

  for (const z of zRes.rows) {
    const shedBelow = Number(z.shed_below_soc_pct);
    const restoreAbove = Number(z.restore_above_soc_pct);
    let nextState = z.current_state;
    let shedByAuto = z.shed_by_automation;

    if (z.priority_tier === 1) {
      // Tier 1 Critical: Always ON unless extreme deep-discharge cutoff (<= reserve)
      if (batterySocPct <= reserveSocPct - 5) {
        nextState = false;
        shedByAuto = true;
      } else {
        nextState = true;
        shedByAuto = false;
      }
    } else if (!z.manual_override) {
      if (thermalEmergency || batterySocPct < shedBelow) {
        nextState = false;
        shedByAuto = true;
      } else if (z.shed_by_automation && batterySocPct >= restoreAbove) {
        nextState = true;
        shedByAuto = false;
      } else if (!z.shed_by_automation && batterySocPct >= shedBelow) {
        nextState = true;
      }
    }

    if (nextState !== z.current_state || shedByAuto !== z.shed_by_automation) {
      await tx.query(
        `UPDATE load_zones
         SET current_state = $1, shed_by_automation = $2, updated_at = NOW()
         WHERE id = $3`,
        [nextState, shedByAuto, z.id]
      );
    }

    updatedZones.push({ ...z, current_state: nextState, shed_by_automation: shedByAuto });
  }

  return updatedZones;
}

async function emitAlertIfNeeded(
  tx: DbExecutor,
  deviceId: string,
  alertType: string,
  severity: 'INFO' | 'WARNING' | 'CRITICAL',
  message: string
) {
  const existing = await tx.query<{ id: string }>(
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

async function authenticateDevice(tx: DbExecutor, deviceCode: string, apiKey: string) {
  const res = await tx.query<{
    id: string;
    device_code: string;
    api_key_hash: string;
    battery_capacity_wh: string;
    reserve_soc_pct: string;
    utility_rate_php: string;
    total_solar_kwh: string;
  }>('SELECT * FROM devices WHERE device_code = $1', [deviceCode.trim()]);
  const dev = res.rows[0];
  if (!dev || sha256Hex(apiKey.trim()) !== dev.api_key_hash) {
    throw new AppError(401, 'INVALID_DEVICE_CREDENTIALS', 'Invalid ESP32 device code or API key.');
  }
  return dev;
}

async function recordTelemetryTx(
  tx: DbExecutor,
  device: {
    id: string;
    reserve_soc_pct: string;
    total_solar_kwh: string;
  },
  input: TelemetryInput
) {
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

  const inserted = await tx.query<{ id: string }>(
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
      input.recordedAt ?? null,
    ]
  );

  // Increment cumulative solar kWh harvest (approx 5-min equivalent energy slice per reading for realistic demo/telemetry)
  const deltaKwh = Number(((solarPowerW * (5 / 60)) / 1000).toFixed(5));
  await tx.query(
    `UPDATE devices
     SET total_solar_kwh = total_solar_kwh + $1, is_online = TRUE, last_seen_at = NOW()
     WHERE id = $2`,
    [deltaKwh, device.id]
  );

  // Smart Anomaly & Protection Alerts
  if (input.tempCelsius >= 46) {
    await emitAlertIfNeeded(
      tx,
      device.id,
      'THERMAL_OVERHEAT',
      'CRITICAL',
      `Battery enclosure reached ${input.tempCelsius.toFixed(1)}°C! Non-critical relays shed automatically.`
    );
  }
  if (input.batterySocPct <= 35) {
    await emitAlertIfNeeded(
      tx,
      device.id,
      'BROWNOUT_LOW_BATTERY',
      'CRITICAL',
      `Battery dropped to ${input.batterySocPct.toFixed(0)}%. Tier 2 & Tier 3 loads shed to preserve Tier 1 Emergency power.`
    );
  } else if (input.batterySocPct < 65 && solarPowerW < loadPowerW) {
    await emitAlertIfNeeded(
      tx,
      device.id,
      'ECO_LOAD_SHED',
      'WARNING',
      `Solar generation (${solarPowerW}W) below load (${loadPowerW}W) at ${input.batterySocPct.toFixed(0)}% SoC. Tier 3 Comfort shed.`
    );
  }
  if ((input.ldrLightPct ?? 0) >= 70 && solarPowerW < 0.8) {
    await emitAlertIfNeeded(
      tx,
      device.id,
      'SOLAR_SHADING_FAULT',
      'WARNING',
      `High ambient sunlight (${input.ldrLightPct}%) detected by LDR, but solar output is only ${solarPowerW}W. Check panel shading or wiring.`
    );
  }

  return { readingId: inserted.rows[0].id, operatingMode: mode, zones };
}

export async function ingestTelemetry(deviceCode: string, apiKey: string, input: TelemetryInput) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const dev = await authenticateDevice(tx, deviceCode, apiKey);
    const result = await recordTelemetryTx(tx, dev, input);

    // Deliver pending remote commands to ESP32 and mark ACKED
    const cmdRes = await tx.query<{ id: string; command_type: string; payload: unknown }>(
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
      zones: result.zones.map((z) => ({
        channelNum: z.channel_num,
        priorityTier: z.priority_tier,
        relayGpio: z.relay_gpio,
        desiredState: z.current_state,
        manualOverride: z.manual_override,
        shedBelowSocPct: Number(z.shed_below_soc_pct),
        restoreAboveSocPct: Number(z.restore_above_soc_pct),
      })),
    };
  });
}

export async function ingestOfflineBatch(
  deviceCode: string,
  apiKey: string,
  readings: TelemetryInput[]
) {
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
      'OFFLINE_BUFFER_SYNCED',
      'INFO',
      `ESP32 reconnected to Wi-Fi and synced ${syncedCount} buffered LittleFS telemetry snapshot(s) with zero data loss.`
    );
    return { syncedCount };
  });
}

export async function getIoTDashboard(deviceCode: string, apiKey: string) {
  const db = getDb();
  await db.transaction(async (tx) => {
    await authenticateDevice(tx, deviceCode, apiKey);
  });
  return getDashboardSnapshot(deviceCode.trim());
}

export async function getDashboardSnapshot(deviceCode = 'SG-HOUSE-01') {
  const db = getDb();
  const devRes = await db.query<{
    id: string;
    device_code: string;
    house_name: string;
    location_label: string;
    city_id: string | null;
    battery_capacity_wh: string;
    reserve_soc_pct: string;
    utility_rate_php: string;
    total_solar_kwh: string;
    firmware_version: string;
    is_online: boolean;
    last_seen_at: string | null;
  }>('SELECT * FROM devices WHERE device_code = $1', [deviceCode]);

  const dev = devRes.rows[0];
  if (!dev) throw new AppError(404, 'DEVICE_NOT_FOUND', 'SinagGrid device not found.');

  const [historyRes, zonesRes, alertsRes, cmdsRes] = await Promise.all([
    db.query<{
      id: string;
      solar_voltage_v: string;
      solar_current_a: string;
      solar_power_w: string;
      load_voltage_v: string;
      load_current_a: string;
      load_power_w: string;
      battery_voltage_v: string;
      battery_soc_pct: string;
      temp_celsius: string;
      ldr_light_pct: string;
      operating_mode: OperatingMode;
      synced_from_offline: boolean;
      recorded_at: string;
    }>(
      `SELECT * FROM telemetry_readings
       WHERE device_id = $1
       ORDER BY recorded_at DESC, id DESC
       LIMIT 24`,
      [dev.id]
    ),
    db.query<ZoneRow>(
      `SELECT * FROM load_zones
       WHERE device_id = $1
       ORDER BY priority_tier ASC, channel_num ASC`,
      [dev.id]
    ),
    db.query<{
      id: string;
      alert_type: string;
      severity: string;
      message: string;
      resolved: boolean;
      created_at: string;
    }>(
      `SELECT id, alert_type, severity, message, resolved, created_at
       FROM alerts_events
       WHERE device_id = $1
       ORDER BY resolved ASC, created_at DESC
       LIMIT 15`,
      [dev.id]
    ),
    db.query<{
      id: string;
      command_type: string;
      payload: unknown;
      status: string;
      created_at: string;
    }>(
      `SELECT id, command_type, payload, status, created_at
       FROM device_commands
       WHERE device_id = $1
       ORDER BY created_at DESC
       LIMIT 10`,
      [dev.id]
    ),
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
    recordedAt: r.recorded_at,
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
    operatingMode: 'BALANCED' as OperatingMode,
    syncedFromOffline: false,
    recordedAt: new Date().toISOString(),
  };

  const analytics = computeRuntimeAnalytics({
    batteryCapacityWh: Number(dev.battery_capacity_wh),
    reserveSocPct: Number(dev.reserve_soc_pct),
    batterySocPct: latest.batterySocPct,
    solarPowerW: latest.solarPowerW,
    loadPowerW: latest.loadPowerW,
    totalSolarKwh: Number(dev.total_solar_kwh),
    utilityRatePhp: Number(dev.utility_rate_php),
  });

  // Compute simulated runtime comparison (With vs Without Load Shedding) for Capstone Defense Metric!
  const allZonesTotalW = zonesRes.rows.reduce((sum, z) => sum + Number(z.estimated_watts), 0);
  const activeZonesW = zonesRes.rows
    .filter((z) => z.current_state)
    .reduce((sum, z) => sum + Number(z.estimated_watts), 0);
  const unoptimizedRuntimeHrs =
    allZonesTotalW > 0 ? Number((analytics.remainingWh / allZonesTotalW).toFixed(1)) : 0;
  const protectedRuntimeHrs =
    activeZonesW > 0 ? Number((analytics.remainingWh / activeZonesW).toFixed(1)) : 0;

  return {
    device: {
      id: dev.id,
      deviceCode: dev.device_code,
      houseName: dev.house_name,
      locationLabel: dev.location_label,
      cityId: dev.city_id || 'tacloban',
      batteryCapacityWh: Number(dev.battery_capacity_wh),
      reserveSocPct: Number(dev.reserve_soc_pct),
      utilityRatePhp: Number(dev.utility_rate_php),
      totalSolarKwh: Number(dev.total_solar_kwh),
      firmwareVersion: dev.firmware_version,
      isOnline: dev.is_online,
      lastSeenAt: dev.last_seen_at,
    },
    latest,
    analytics: {
      ...analytics,
      unoptimizedRuntimeHrs,
      protectedRuntimeHrs,
      runtimeBonusPct:
        unoptimizedRuntimeHrs > 0
          ? Math.max(0, Math.round(((protectedRuntimeHrs - unoptimizedRuntimeHrs) / unoptimizedRuntimeHrs) * 100))
          : 0,
    },
    zones: zonesRes.rows.map((z) => ({
      id: z.id,
      channelNum: z.channel_num,
      zoneName: z.zone_name,
      applianceHint: z.appliance_hint,
      priorityTier: z.priority_tier,
      relayGpio: z.relay_gpio,
      currentState: z.current_state,
      shedByAutomation: z.shed_by_automation,
      manualOverride: z.manual_override,
      shedBelowSocPct: Number(z.shed_below_soc_pct),
      restoreAboveSocPct: Number(z.restore_above_soc_pct),
      estimatedWatts: Number(z.estimated_watts),
    })),
    history,
    alerts: alertsRes.rows,
    recentCommands: cmdsRes.rows,
  };
}

export async function updateZoneControl(
  deviceCode: string,
  channelNum: number,
  updates: {
    currentState?: boolean;
    manualOverride?: boolean;
    shedBelowSocPct?: number;
    restoreAboveSocPct?: number;
  },
  actor?: AuthUser
) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const devRes = await tx.query<{ id: string; workspace_id: string | null }>(
      'SELECT id, workspace_id FROM devices WHERE device_code = $1',
      [deviceCode]
    );
    const dev = devRes.rows[0];
    if (!dev) throw new AppError(404, 'DEVICE_NOT_FOUND', 'Device not found.');

    const zRes = await tx.query<ZoneRow>(
      'SELECT * FROM load_zones WHERE device_id = $1 AND channel_num = $2 FOR UPDATE',
      [dev.id, channelNum]
    );
    const zone = zRes.rows[0];
    if (!zone) throw new AppError(404, 'ZONE_NOT_FOUND', 'Load zone not found.');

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
          restoreAboveSocPct: nextRestore,
        }),
      ]
    );

    await tx.query(
      `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, 'ZONE_CONTROL_UPDATED', 'load_zones', $4, $5)`,
      [
        actor?.activeWorkspaceId ?? dev.workspace_id,
        actor?.id ?? null,
        actor?.email ?? 'operator@sinaggrid.ph',
        zone.id,
        JSON.stringify({ deviceCode, channelNum, nextState, nextManual, nextShed, nextRestore }),
      ]
    );

    return { updated: true };
  });
}

export async function updateDeviceSettings(
  deviceCode: string,
  updates: {
    houseName?: string;
    cityId?: string;
    utilityRatePhp?: number;
    batteryCapacityWh?: number;
    reserveSocPct?: number;
  }
) {
  const db = getDb();
  const res = await db.query<{ id: string }>(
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
      deviceCode,
    ]
  );
  if (res.rows.length === 0) throw new AppError(404, 'DEVICE_NOT_FOUND', 'Device not found.');
  return { updated: true };
}

export async function resolveAlert(alertId: string) {
  const db = getDb();
  const res = await db.query(
    `UPDATE alerts_events SET resolved = TRUE, resolved_at = NOW() WHERE id = $1 RETURNING id`,
    [alertId]
  );
  if (res.rows.length === 0) throw new AppError(404, 'ALERT_NOT_FOUND', 'Alert not found.');
  return { resolved: true };
}

export async function runHardwareSimulation(deviceCode: string, scenario: SimulationScenario) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const devRes = await tx.query<{
      id: string;
      reserve_soc_pct: string;
      total_solar_kwh: string;
    }>('SELECT id, reserve_soc_pct, total_solar_kwh FROM devices WHERE device_code = $1', [deviceCode]);
    const dev = devRes.rows[0];
    if (!dev) throw new AppError(404, 'DEVICE_NOT_FOUND', 'Device not found.');

    // Reset manual overrides during scenario simulation so automation can clearly demonstrate!
    await tx.query('UPDATE load_zones SET manual_override = FALSE WHERE device_id = $1', [dev.id]);

    if (scenario === 'OFFLINE_BURST_SYNC') {
      const now = Date.now();
      const batch: TelemetryInput[] = [
        { solarVoltageV: 4.1, solarCurrentA: 0.35, loadVoltageV: 5.0, loadCurrentA: 0.52, batteryVoltageV: 3.84, batterySocPct: 68, tempCelsius: 33.4, ldrLightPct: 48, syncedFromOffline: true, recordedAt: new Date(now - 180000).toISOString() },
        { solarVoltageV: 2.9, solarCurrentA: 0.18, loadVoltageV: 5.0, loadCurrentA: 0.48, batteryVoltageV: 3.79, batterySocPct: 62, tempCelsius: 34.0, ldrLightPct: 26, syncedFromOffline: true, recordedAt: new Date(now - 120000).toISOString() },
        { solarVoltageV: 2.4, solarCurrentA: 0.12, loadVoltageV: 5.0, loadCurrentA: 0.34, batteryVoltageV: 3.76, batterySocPct: 58, tempCelsius: 33.8, ldrLightPct: 20, syncedFromOffline: true, recordedAt: new Date(now - 60000).toISOString() },
        { solarVoltageV: 4.9, solarCurrentA: 0.55, loadVoltageV: 5.0, loadCurrentA: 0.42, batteryVoltageV: 3.81, batterySocPct: 64, tempCelsius: 33.2, ldrLightPct: 65, syncedFromOffline: true, recordedAt: new Date(now).toISOString() },
      ];
      for (const r of batch) {
        await recordTelemetryTx(tx, dev, r);
      }
      await emitAlertIfNeeded(
        tx,
        dev.id,
        'OFFLINE_BUFFER_SYNCED',
        'INFO',
        'Simulated Typhoon Wi-Fi Drop: 4 LittleFS offline snapshots batch-synced cleanly with zero data loss.'
      );
      return { scenario, syncedCount: batch.length };
    }

    const presets: Record<Exclude<SimulationScenario, 'OFFLINE_BURST_SYNC'>, TelemetryInput> = {
      SUNNY_NOON: {
        solarVoltageV: 5.85,
        solarCurrentA: 1.02,
        loadVoltageV: 5.02,
        loadCurrentA: 0.72,
        batteryVoltageV: 4.12,
        batterySocPct: 88,
        tempCelsius: 34.2,
        ldrLightPct: 94,
      },
      CLOUDY_AFTERNOON: {
        solarVoltageV: 4.15,
        solarCurrentA: 0.36,
        loadVoltageV: 5.0,
        loadCurrentA: 0.54,
        batteryVoltageV: 3.78,
        batterySocPct: 57,
        tempCelsius: 32.6,
        ldrLightPct: 38,
      },
      TYPHOON_BROWNOUT: {
        solarVoltageV: 1.4,
        solarCurrentA: 0.05,
        loadVoltageV: 4.96,
        loadCurrentA: 0.24,
        batteryVoltageV: 3.56,
        batterySocPct: 32,
        tempCelsius: 29.8,
        ldrLightPct: 12,
      },
      THERMAL_OVERHEAT: {
        solarVoltageV: 5.4,
        solarCurrentA: 0.75,
        loadVoltageV: 4.98,
        loadCurrentA: 0.26,
        batteryVoltageV: 3.92,
        batterySocPct: 71,
        tempCelsius: 48.6,
        ldrLightPct: 86,
      },
    };

    const p = presets[scenario];
    if (scenario === 'SUNNY_NOON') {
      await tx.query('UPDATE alerts_events SET resolved = TRUE, resolved_at = NOW() WHERE device_id = $1 AND resolved = FALSE', [dev.id]);
    }
    const res = await recordTelemetryTx(tx, dev, p);
    return { scenario, operatingMode: res.operatingMode };
  });
}

export async function runCustomSimulation(
  deviceCode: string,
  input: {
    batterySocPct: number;
    solarPowerW: number;
    tempCelsius: number;
    ldrLightPct: number;
    resetOverrides?: boolean;
  },
  actor?: AuthUser
) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const devRes = await tx.query<{
      id: string;
      workspace_id: string | null;
      reserve_soc_pct: string;
      total_solar_kwh: string;
      battery_capacity_wh: string;
    }>(
      'SELECT id, workspace_id, reserve_soc_pct, total_solar_kwh, battery_capacity_wh FROM devices WHERE device_code = $1',
      [deviceCode]
    );
    const dev = devRes.rows[0];
    if (!dev) throw new AppError(404, 'DEVICE_NOT_FOUND', 'Device not found.');

    if (input.resetOverrides !== false) {
      await tx.query('UPDATE load_zones SET manual_override = FALSE WHERE device_id = $1', [dev.id]);
    }

    const isLarge = Number(dev.battery_capacity_wh) >= 500;
    const nominalSolarV = isLarge ? 48.0 : 5.6;
    const solarVoltageV = input.solarPowerW <= 0.1 ? 0.5 : nominalSolarV;
    const solarCurrentA = Number((input.solarPowerW / solarVoltageV).toFixed(2));

    // Estimate active load power from zones that will remain ON after shedding
    const zonesAfterShed = await applyPriorityLoadShedding(
      tx,
      dev.id,
      input.batterySocPct,
      input.tempCelsius,
      Number(dev.reserve_soc_pct)
    );
    const activeWatts = Math.max(
      0.8,
      zonesAfterShed.filter((z) => z.current_state).reduce((s, z) => s + Number(z.estimated_watts), 0)
    );
    const loadVoltageV = isLarge ? 48.0 : 5.0;
    const loadCurrentA = Number((activeWatts / loadVoltageV).toFixed(2));
    const batteryVoltageV = isLarge
      ? Number((46.0 + (input.batterySocPct / 100) * 8.0).toFixed(2))
      : Number((3.3 + (input.batterySocPct / 100) * 0.9).toFixed(2));

    if (input.batterySocPct >= 75 && input.tempCelsius < 45) {
      await tx.query(
        'UPDATE alerts_events SET resolved = TRUE, resolved_at = NOW() WHERE device_id = $1 AND resolved = FALSE',
        [dev.id]
      );
    }

    const res = await recordTelemetryTx(tx, dev, {
      solarVoltageV,
      solarCurrentA,
      loadVoltageV,
      loadCurrentA,
      batteryVoltageV,
      batterySocPct: input.batterySocPct,
      tempCelsius: input.tempCelsius,
      ldrLightPct: input.ldrLightPct,
    });

    if (actor) {
      await tx.query(
        `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
         VALUES ($1, $2, $3, 'CUSTOM_SIMULATION_APPLIED', 'devices', $4, $5)`,
        [
          actor.activeWorkspaceId ?? dev.workspace_id,
          actor.id,
          actor.email,
          deviceCode,
          JSON.stringify({
            batterySocPct: input.batterySocPct,
            solarPowerW: input.solarPowerW,
            tempCelsius: input.tempCelsius,
            operatingMode: res.operatingMode,
          }),
        ]
      );
    }

    return {
      operatingMode: res.operatingMode,
      zones: res.zones.map((z) => ({
        channelNum: z.channel_num,
        priorityTier: z.priority_tier,
        currentState: z.current_state,
        shedByAutomation: z.shed_by_automation,
      })),
    };
  });
}
