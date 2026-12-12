import { getDb } from '../db/client.js';
import type { AuthUser } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { generateSecureToken, sha256Hex } from '../utils/crypto.js';
import { getDashboardSnapshot } from './microgrid.service.js';
import { getPhilippineWeatherIntelligence } from './weather.service.js';

// Philippine DOE Luzon-Visayas Grid Emission Factor (~0.7122 kg CO2e per kWh)
export const PH_DOE_GRID_CO2_KG_PER_KWH = 0.7122;

export async function assertDeviceInWorkspace(deviceCode: string, workspaceId: string): Promise<void> {
  const db = getDb();
  const res = await db.query<{ workspace_id: string | null }>(
    'SELECT workspace_id FROM devices WHERE device_code = $1',
    [deviceCode]
  );
  if (res.rows.length === 0) {
    throw new AppError(404, 'DEVICE_NOT_FOUND', 'Microgrid site not found.');
  }
  if (res.rows[0].workspace_id !== workspaceId) {
    throw new AppError(
      403,
      'WORKSPACE_ACCESS_DENIED',
      'This microgrid device belongs to a different project workspace.'
    );
  }
}

export async function resolveWorkspaceDeviceCode(
  workspaceId: string,
  requestedCode?: string
): Promise<string> {
  if (requestedCode && requestedCode.trim().length > 0) {
    await assertDeviceInWorkspace(requestedCode.trim(), workspaceId);
    return requestedCode.trim();
  }
  const db = getDb();
  const first = await db.query<{ device_code: string }>(
    'SELECT device_code FROM devices WHERE workspace_id = $1 ORDER BY created_at ASC LIMIT 1',
    [workspaceId]
  );
  if (first.rows.length === 0) {
    throw new AppError(
      404,
      'NO_DEVICES_IN_WORKSPACE',
      'No microgrid sites provisioned in this workspace yet.'
    );
  }
  return first.rows[0].device_code;
}

export async function assertAlertInWorkspace(alertId: string, workspaceId: string): Promise<void> {
  const db = getDb();
  const res = await db.query<{ workspace_id: string | null }>(
    `SELECT d.workspace_id
     FROM alerts_events a
     JOIN devices d ON d.id = a.device_id
     WHERE a.id = $1`,
    [alertId]
  );
  if (res.rows.length === 0) {
    throw new AppError(404, 'ALERT_NOT_FOUND', 'Alert not found.');
  }
  if (res.rows[0].workspace_id !== workspaceId) {
    throw new AppError(403, 'WORKSPACE_ACCESS_DENIED', 'Alert belongs to a different project workspace.');
  }
}

export async function listFleetDevices(workspaceId: string) {
  const db = getDb();
  const devRes = await db.query<{
    id: string;
    device_code: string;
    house_name: string;
    location_label: string;
    city_id: string;
    site_tier: string;
    battery_capacity_wh: string;
    reserve_soc_pct: string;
    utility_rate_php: string;
    total_solar_kwh: string;
    firmware_version: string;
    is_online: boolean;
    last_seen_at: string | null;
    created_at: string;
  }>(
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
        db.query<{
          solar_power_w: string;
          load_power_w: string;
          battery_soc_pct: string;
          temp_celsius: string;
          operating_mode: string;
          recorded_at: string;
        }>(
          `SELECT solar_power_w, load_power_w, battery_soc_pct, temp_celsius, operating_mode, recorded_at
           FROM telemetry_readings WHERE device_id = $1 ORDER BY recorded_at DESC LIMIT 1`,
          [d.id]
        ),
        db.query<{ total: string; active: string }>(
          `SELECT COUNT(*)::text AS total,
                  COUNT(*) FILTER (WHERE current_state = TRUE)::text AS active
           FROM load_zones WHERE device_id = $1`,
          [d.id]
        ),
        db.query<{ open_count: string }>(
          `SELECT COUNT(*)::text AS open_count
           FROM alerts_events WHERE device_id = $1 AND resolved = FALSE`,
          [d.id]
        ),
      ]);

      const latest = latestRes.rows[0];
      const totalKwh = Number(d.total_solar_kwh);
      const rate = Number(d.utility_rate_php);
      return {
        id: d.id,
        deviceCode: d.device_code,
        houseName: d.house_name,
        locationLabel: d.location_label,
        cityId: d.city_id || 'manila',
        siteTier: d.site_tier || 'RESIDENTIAL',
        batteryCapacityWh: Number(d.battery_capacity_wh),
        reserveSocPct: Number(d.reserve_soc_pct),
        utilityRatePhp: rate,
        totalSolarKwh: totalKwh,
        estimatedSavingsPhp: Number((totalKwh * rate).toFixed(2)),
        co2AvoidedKg: Number((totalKwh * PH_DOE_GRID_CO2_KG_PER_KWH).toFixed(3)),
        firmwareVersion: d.firmware_version,
        isOnline: d.is_online,
        lastSeenAt: d.last_seen_at,
        latest: latest
          ? {
              solarPowerW: Number(latest.solar_power_w),
              loadPowerW: Number(latest.load_power_w),
              batterySocPct: Number(latest.battery_soc_pct),
              tempCelsius: Number(latest.temp_celsius),
              operatingMode: latest.operating_mode,
              recordedAt: latest.recorded_at,
            }
          : null,
        activeZones: Number(zonesRes.rows[0]?.active ?? 0),
        totalZones: Number(zonesRes.rows[0]?.total ?? 0),
        openAlerts: Number(alertsRes.rows[0]?.open_count ?? 0),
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
    totalOpenAlerts: enriched.reduce((s, d) => s + d.openAlerts, 0),
  };

  return { sites: enriched, totals };
}

export async function provisionNewDevice(
  actor: AuthUser,
  input: {
    houseName: string;
    locationLabel: string;
    cityId: string;
    siteTier: 'RESIDENTIAL' | 'COMMERCIAL' | 'ENTERPRISE';
    batteryCapacityWh: number;
    utilityRatePhp: number;
  }
) {
  const db = getDb();
  const suffix = generateSecureToken(2).toUpperCase();
  const prefix =
    input.siteTier === 'ENTERPRISE' ? 'SG-ENT' : input.siteTier === 'COMMERCIAL' ? 'SG-COM' : 'SG-RES';
  const deviceCode = `${prefix}-${suffix}`;
  const oneTimeApiKey = `sg_live_${generateSecureToken(16)}`;
  const keyHash = sha256Hex(oneTimeApiKey);

  const isLarge = input.batteryCapacityWh >= 500;
  const t1W = isLarge ? 120 : 1.2;
  const t2W = isLarge ? 280 : 1.65;
  const t3W = isLarge ? 200 : 1.35;

  return db.transaction(async (tx) => {
    const devRes = await tx.query<{ id: string }>(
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
        input.utilityRatePhp,
      ]
    );
    const deviceId = devRes.rows[0].id;

    await tx.query(
      `INSERT INTO load_zones (
         device_id, channel_num, zone_name, appliance_hint, priority_tier,
         relay_gpio, current_state, shed_by_automation, manual_override,
         shed_below_soc_pct, restore_above_soc_pct, estimated_watts
       ) VALUES
         ($1, 0, 'Tier 1 · Critical Bus', 'Emergency Light, Router & Security Core (Always-ON)', 1, NULL, TRUE, FALSE, FALSE, 15, 25, $2),
         ($1, 1, 'Tier 2 · Essential Zone', 'Primary Indoor Appliances / Workstations (Relay 1 · GPIO 26)', 2, 26, TRUE, FALSE, FALSE, 40, 50, $3),
         ($1, 2, 'Tier 3 · Comfort Zone', 'Exterior / Porch / Non-Critical Loads (Relay 2 · GPIO 27)', 3, 27, TRUE, FALSE, FALSE, 65, 75, $4)`,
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
        isLarge ? 14.0 : 0.85,
        isLarge ? 679.0 : 4.76,
        isLarge ? 48.0 : 5.0,
        isLarge ? 8.5 : 0.62,
        isLarge ? 408.0 : 3.1,
        isLarge ? 52.8 : 4.08,
      ]
    );

    await tx.query(
      `INSERT INTO alerts_events (device_id, alert_type, severity, message, resolved)
       VALUES ($1, 'SITE_PROVISIONED', 'INFO', $2, FALSE)`,
      [
        deviceId,
        `Provisioned by ${actor.email}. Paste the one-time API key into your ESP32 Wi-Fi portal to begin live telemetry.`,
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
          batteryCapacityWh: input.batteryCapacityWh,
        }),
      ]
    );

    return {
      deviceCode,
      houseName: input.houseName.trim(),
      siteTier: input.siteTier,
      oneTimeApiKey,
      warning: 'Store this ESP32 API key securely — only its SHA-256 hash is saved and it will not be shown again.',
    };
  });
}

export async function rotateDeviceApiKey(actor: AuthUser, deviceCode: string) {
  const db = getDb();
  const oneTimeApiKey = `sg_live_${generateSecureToken(16)}`;
  const keyHash = sha256Hex(oneTimeApiKey);

  return db.transaction(async (tx) => {
    const res = await tx.query<{ id: string; house_name: string; workspace_id: string | null }>(
      'SELECT id, house_name, workspace_id FROM devices WHERE device_code = $1',
      [deviceCode]
    );
    const dev = res.rows[0];
    if (!dev) throw new AppError(404, 'DEVICE_NOT_FOUND', 'Microgrid site not found.');
    if (dev.workspace_id !== actor.activeWorkspaceId) {
      throw new AppError(403, 'WORKSPACE_ACCESS_DENIED', 'Device belongs to a different project workspace.');
    }

    await tx.query('UPDATE devices SET api_key_hash = $1 WHERE id = $2', [keyHash, dev.id]);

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
      rotatedAt: new Date().toISOString(),
    };
  });
}

export async function listAuditLogs(workspaceId: string, limit = 60) {
  const db = getDb();
  const safeLimit = Math.min(150, Math.max(10, limit));
  const res = await db.query<{
    id: string;
    actor_email: string | null;
    action: string;
    entity_type: string;
    entity_id: string;
    details: unknown;
    created_at: string;
  }>(
    `SELECT id, actor_email, action, entity_type, entity_id, details, created_at
     FROM audit_logs
     WHERE workspace_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [workspaceId, safeLimit]
  );

  return res.rows.map((r) => ({
    id: r.id,
    actorEmail: r.actor_email ?? 'system@sinaggrid.ph',
    action: r.action,
    entityType: r.entity_type,
    entityId: r.entity_id,
    details: r.details,
    createdAt: r.created_at,
  }));
}

export async function buildExecutiveReport(deviceCode: string, actor: AuthUser) {
  await assertDeviceInWorkspace(deviceCode, actor.activeWorkspaceId);
  const db = getDb();
  const devMeta = await db.query<{ city_id: string; site_tier: string }>(
    'SELECT city_id, site_tier FROM devices WHERE device_code = $1',
    [deviceCode]
  );
  const cityId = devMeta.rows[0]?.city_id || 'manila';
  const siteTier = devMeta.rows[0]?.site_tier || 'RESIDENTIAL';

  const [snapshot, weather] = await Promise.all([
    getDashboardSnapshot(deviceCode),
    getPhilippineWeatherIntelligence(cityId, false),
  ]);

  const co2AvoidedKg = Number(
    (snapshot.device.totalSolarKwh * PH_DOE_GRID_CO2_KG_PER_KWH).toFixed(3)
  );
  const generatedAt = new Date().toISOString();

  const corePayload = {
    reportId: `SGR-${deviceCode}-${generatedAt.slice(0, 10).replace(/-/g, '')}`,
    generatedAt,
    generatedBy: {
      fullName: actor.fullName,
      email: actor.email,
      role: actor.role,
      organization: actor.organizationName,
    },
    site: {
      ...snapshot.device,
      cityId,
      siteTier,
    },
    esgAndFinancial: {
      totalSolarKwh: snapshot.device.totalSolarKwh,
      utilityRatePhp: snapshot.device.utilityRatePhp,
      estimatedSavingsPhp: snapshot.analytics.estimatedSavingsPhp,
      co2AvoidedKg,
      emissionFactorLabel: '0.7122 kg CO2e/kWh (Philippine DOE Grid Reference)',
      unoptimizedRuntimeHrs: snapshot.analytics.unoptimizedRuntimeHrs,
      protectedRuntimeHrs: snapshot.analytics.protectedRuntimeHrs,
      runtimeBonusPct: snapshot.analytics.runtimeBonusPct,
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
      adviceEn: weather.assessment.adviceEn,
    },
    recentAlerts: snapshot.alerts.slice(0, 8),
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
      JSON.stringify({ reportId: corePayload.reportId, integritySha256: integritySha256.slice(0, 16) }),
    ]
  );

  return { ...corePayload, integritySha256 };
}
