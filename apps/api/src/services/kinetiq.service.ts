import { createHash } from 'node:crypto';
import { getDb } from '../db/client.js';
import { AppError } from '../middleware/errorHandler.js';

export interface KinetiqTelemetryInput {
  sessionId: string;
  athleteId: string;
  repCount: number;
  accelerationPeakG: number;
  roomTempC: number;
  humidityPct: number;
  batteryPct: number;
  signalStrength: number;
  syncedFromOffline?: boolean;
  recordedAt?: string;
}

function hashApiKey(apiKey: string): string {
  return createHash('sha256').update(apiKey).digest('hex');
}

async function authenticateEdgeDevice(deviceCode: string, apiKey: string) {
  const db = getDb();
  const result = await db.query<{ id: string }>(
    `SELECT id FROM kinetiq_edge_devices
     WHERE device_code = $1 AND api_key_hash = $2`,
    [deviceCode.trim(), hashApiKey(apiKey)]
  );

  if (!result.rows[0]) {
    throw new AppError(401, 'INVALID_EDGE_CREDENTIALS', 'Invalid Kinetiq Edge credentials.');
  }

  return result.rows[0].id;
}

export async function ingestKinetiqTelemetry(
  deviceCode: string,
  apiKey: string,
  input: KinetiqTelemetryInput
) {
  const db = getDb();
  const deviceId = await authenticateEdgeDevice(deviceCode, apiKey);
  const recordedAt = input.recordedAt ? new Date(input.recordedAt) : new Date();

  if (Number.isNaN(recordedAt.getTime())) {
    throw new AppError(400, 'INVALID_RECORDED_AT', 'The hardware timestamp is invalid.');
  }

  const result = await db.query<{
    id: string;
    session_id: string;
    athlete_id: string;
    rep_count: number;
    acceleration_peak_g: number;
    room_temp_c: number;
    humidity_pct: number;
    battery_pct: number;
    signal_strength: number;
    synced_from_offline: boolean;
    recorded_at: string;
  }>(
    `INSERT INTO kinetiq_edge_readings (
       device_id, session_id, athlete_id, rep_count, acceleration_peak_g,
       room_temp_c, humidity_pct, battery_pct, signal_strength,
       synced_from_offline, recorded_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING id::text, session_id, athlete_id, rep_count,
       acceleration_peak_g, room_temp_c, humidity_pct, battery_pct,
       signal_strength, synced_from_offline, recorded_at`,
    [
      deviceId,
      input.sessionId,
      input.athleteId,
      input.repCount,
      input.accelerationPeakG,
      input.roomTempC,
      input.humidityPct,
      input.batteryPct,
      input.signalStrength,
      input.syncedFromOffline ?? false,
      recordedAt,
    ]
  );

  await db.query(
    `UPDATE kinetiq_edge_devices
     SET is_online = TRUE, last_seen_at = NOW(), firmware_version = COALESCE($2, firmware_version)
     WHERE id = $1`,
    [deviceId, null]
  );

  const row = result.rows[0];
  return {
    id: row.id,
    sessionId: row.session_id,
    athleteId: row.athlete_id,
    repCount: row.rep_count,
    accelerationPeakG: Number(row.acceleration_peak_g),
    roomTempC: Number(row.room_temp_c),
    humidityPct: Number(row.humidity_pct),
    batteryPct: Number(row.battery_pct),
    signalStrength: row.signal_strength,
    syncedFromOffline: row.synced_from_offline,
    recordedAt: row.recorded_at,
  };
}

export async function getLatestKinetiqTelemetry(deviceCode: string, apiKey: string) {
  const db = getDb();
  const deviceId = await authenticateEdgeDevice(deviceCode, apiKey);
  const result = await db.query<{
    session_id: string;
    athlete_id: string;
    rep_count: number;
    acceleration_peak_g: number;
    room_temp_c: number;
    humidity_pct: number;
    battery_pct: number;
    signal_strength: number;
    synced_from_offline: boolean;
    recorded_at: string;
  }>(
    `SELECT session_id, athlete_id, rep_count, acceleration_peak_g,
       room_temp_c, humidity_pct, battery_pct, signal_strength,
       synced_from_offline, recorded_at
     FROM kinetiq_edge_readings
     WHERE device_id = $1
     ORDER BY recorded_at DESC
     LIMIT 1`,
    [deviceId]
  );

  if (!result.rows[0]) {
    return null;
  }

  const row = result.rows[0];
  return {
    sessionId: row.session_id,
    athleteId: row.athlete_id,
    repCount: row.rep_count,
    accelerationPeakG: Number(row.acceleration_peak_g),
    roomTempC: Number(row.room_temp_c),
    humidityPct: Number(row.humidity_pct),
    batteryPct: Number(row.battery_pct),
    signalStrength: row.signal_strength,
    syncedFromOffline: row.synced_from_offline,
    recordedAt: row.recorded_at,
  };
}
