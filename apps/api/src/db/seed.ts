import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDb, type DatabaseClient } from './client.js';
import { runMigrations } from './migrate.js';
import { hashPassword, sha256Hex } from '../utils/crypto.js';

const __filename = fileURLToPath(import.meta.url);

export const DEMO_DEVICE_CODE = 'SG-HOUSE-01';
export const DEMO_DEVICE_API_KEY = 'sinaggrid_dev_esp32_key_2026';

export async function seedDatabase(db: DatabaseClient = getDb()): Promise<boolean> {
  await runMigrations(db);
  const existing = await db.query<{ c: string }>('SELECT COUNT(*)::text AS c FROM devices');
  if (Number(existing.rows[0].c) > 0) return false;

  const pwHash = await hashPassword('SinagGrid@2026!');
  const userRes = await db.query<{ id: string }>(
    `INSERT INTO users (email, password_hash, full_name, role)
     VALUES ('homeowner@sinaggrid.ph', $1, 'John Paul (Prototype Owner)', 'HOMEOWNER')
     RETURNING id`,
    [pwHash]
  );

  const devRes = await db.query<{ id: string }>(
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
      'SinagGrid Smart Solar House',
      'BSIT Prototype · 2.4" TFT + 2-Ch Relay',
    ]
  );
  const deviceId = devRes.rows[0].id;

  // 3-Tier Priority Load Architecture tailored to Paul's 2-Relay Hardware!
  await db.query(
    `INSERT INTO load_zones (
       device_id, channel_num, zone_name, appliance_hint, priority_tier,
       relay_gpio, current_state, shed_by_automation, manual_override,
       shed_below_soc_pct, restore_above_soc_pct, estimated_watts
     ) VALUES
       ($1, 0, 'Tier 1 · Emergency Bus', 'Emergency Light & Wi-Fi / USB Port (Always-On Protected)', 1, NULL, TRUE, FALSE, FALSE, 10, 20, 1.20),
       ($1, 1, 'Tier 2 · Essential Zone', 'Living Room Main Light / Mini Fan (Relay 1 · GPIO 26)', 2, 26, TRUE, FALSE, FALSE, 40, 50, 1.65),
       ($1, 2, 'Tier 3 · Comfort Zone', 'Porch & Outdoor Garden Lights (Relay 2 · GPIO 27)', 3, 27, TRUE, FALSE, FALSE, 65, 75, 1.35)`,
    [deviceId]
  );

  // Realistic 14-point diurnal Philippine solar + battery curve (Morning -> Sunny Midday)
  const curve = [
    { minsAgo: 130, sv: 3.6, sa: 0.18, lv: 5.0, la: 0.42, bv: 3.74, soc: 56, temp: 28.4, ldr: 30, mode: 'ECO_SHED' },
    { minsAgo: 120, sv: 4.3, sa: 0.34, lv: 5.0, la: 0.46, bv: 3.77, soc: 59, temp: 29.1, ldr: 44, mode: 'ECO_SHED' },
    { minsAgo: 110, sv: 4.8, sa: 0.52, lv: 5.0, la: 0.52, bv: 3.82, soc: 63, temp: 30.0, ldr: 58, mode: 'BALANCED' },
    { minsAgo: 100, sv: 5.2, sa: 0.68, lv: 5.0, la: 0.60, bv: 3.88, soc: 68, temp: 31.2, ldr: 70, mode: 'SOLAR_SURPLUS' },
    { minsAgo: 90, sv: 5.5, sa: 0.82, lv: 5.0, la: 0.68, bv: 3.94, soc: 73, temp: 32.0, ldr: 79, mode: 'SOLAR_SURPLUS' },
    { minsAgo: 80, sv: 5.7, sa: 0.91, lv: 5.0, la: 0.72, bv: 3.99, soc: 78, temp: 32.8, ldr: 85, mode: 'SOLAR_SURPLUS' },
    { minsAgo: 70, sv: 4.6, sa: 0.44, lv: 5.0, la: 0.68, bv: 3.96, soc: 76, temp: 32.1, ldr: 51, mode: 'BALANCED' },
    { minsAgo: 60, sv: 5.6, sa: 0.88, lv: 5.0, la: 0.70, bv: 4.01, soc: 80, temp: 33.1, ldr: 84, mode: 'SOLAR_SURPLUS' },
    { minsAgo: 50, sv: 5.8, sa: 0.96, lv: 5.0, la: 0.72, bv: 4.05, soc: 83, temp: 33.6, ldr: 90, mode: 'SOLAR_SURPLUS' },
    { minsAgo: 40, sv: 5.9, sa: 1.04, lv: 5.0, la: 0.74, bv: 4.09, soc: 86, temp: 34.0, ldr: 94, mode: 'SOLAR_SURPLUS' },
    { minsAgo: 30, sv: 5.85, sa: 1.00, lv: 5.0, la: 0.74, bv: 4.11, soc: 87, temp: 34.2, ldr: 92, mode: 'SOLAR_SURPLUS' },
    { minsAgo: 20, sv: 5.8, sa: 0.98, lv: 5.0, la: 0.72, bv: 4.12, soc: 88, temp: 34.1, ldr: 91, mode: 'SOLAR_SURPLUS' },
    { minsAgo: 10, sv: 5.78, sa: 0.96, lv: 5.0, la: 0.70, bv: 4.12, soc: 89, temp: 33.9, ldr: 90, mode: 'SOLAR_SURPLUS' },
    { minsAgo: 1, sv: 5.82, sa: 0.99, lv: 5.01, la: 0.72, bv: 4.13, soc: 89, temp: 33.8, ldr: 92, mode: 'SOLAR_SURPLUS' },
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
        new Date(now - c.minsAgo * 60000).toISOString(),
      ]
    );
  }

  await db.query(
    `INSERT INTO alerts_events (device_id, alert_type, severity, message, resolved)
     VALUES ($1, 'SYSTEM_READY', 'INFO', 'SinagGrid PH ESP32 Microgrid online. Use the Simulation Controls to preview live Brownout Load-Shedding & 2.4" TFT HUD!', FALSE)`,
    [deviceId]
  );

  return true;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  const db = getDb();
  seedDatabase(db)
    .then(async (seeded) => {
      console.log(seeded ? '[SinagGrid DB] Seeded prototype house.' : '[SinagGrid DB] Already seeded.');
      await db.close();
    })
    .catch(async (err) => {
      console.error(err);
      await db.close();
      process.exit(1);
    });
}
