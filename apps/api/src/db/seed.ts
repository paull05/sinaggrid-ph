import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../config/env.js';
import { getDb, type DatabaseClient } from './client.js';
import { runMigrations } from './migrate.js';
import { hashPassword, sha256Hex } from '../utils/crypto.js';

const safeFile = typeof import.meta?.url === 'string' ? fileURLToPath(import.meta.url) : '';

export const DEMO_DEVICE_CODE = 'SG-HOUSE-01';
export const DEMO_DEVICE_API_KEY = 'sinaggrid_dev_esp32_key_2026';

async function ensureEnterpriseAccountsAndFleet(db: DatabaseClient): Promise<void> {
  const accounts = [
    {
      email: 'admin@sinaggrid.ph',
      pw: 'Admin@2026!',
      name: 'John Paul · Operations Director',
      role: 'ADMIN',
      org: 'SinagGrid PH Energy Systems',
    },
    {
      email: 'operator@sinaggrid.ph',
      pw: 'Operator@2026!',
      name: 'Site Microgrid Engineer',
      role: 'OPERATOR',
      org: 'SinagGrid PH Energy Systems',
    },
    {
      email: 'viewer@sinaggrid.ph',
      pw: 'Viewer@2026!',
      name: 'Executive Stakeholder (Read-Only)',
      role: 'VIEWER',
      org: 'SinagGrid PH Advisory Board',
    },
  ];

  let adminId: string | null = null;
  for (const a of accounts) {
    const exists = await db.query<{ id: string }>('SELECT id FROM users WHERE LOWER(email) = $1', [
      a.email,
    ]);
    if (exists.rows.length > 0) {
      if (a.role === 'ADMIN') adminId = exists.rows[0].id;
      continue;
    }
    const pwHash = await hashPassword(a.pw);
    const ins = await db.query<{ id: string }>(
      `INSERT INTO users (email, password_hash, full_name, role, organization_name, is_active)
       VALUES ($1, $2, $3, $4, $5, TRUE)
       RETURNING id`,
      [a.email, pwHash, a.name, a.role, a.org]
    );
    if (a.role === 'ADMIN') adminId = ins.rows[0].id;
  }

  await db.query(
    `UPDATE users SET email_verified = TRUE
     WHERE LOWER(email) IN (
       'admin@sinaggrid.ph',
       'operator@sinaggrid.ph',
       'viewer@sinaggrid.ph',
       'homeowner@sinaggrid.ph'
     )`
  );

  // Ensure a 2nd commercial showcase site exists alongside Paul's physical SG-HOUSE-01 ESP32!
  const corpExists = await db.query<{ id: string }>(
    'SELECT id FROM devices WHERE device_code = $1',
    ['SG-CORP-02']
  );
  if (corpExists.rows.length === 0) {
    const corpRes = await db.query<{ id: string }>(
      `INSERT INTO devices (
         owner_id, device_code, api_key_hash, house_name, location_label,
         city_id, site_tier, battery_capacity_wh, reserve_soc_pct, utility_rate_php,
         total_solar_kwh, firmware_version, is_online, last_seen_at
       ) VALUES ($1, $2, $3, $4, $5, 'manila', 'ENTERPRISE', 5120.00, 20.00, 13.20, 48.6500, '2.0.0-esp32-enterprise', TRUE, NOW())
       RETURNING id`,
      [
        adminId,
        'SG-CORP-02',
        sha256Hex('sinaggrid_corp_makati_demo_2026'),
        'Makati Executive Villa & Command Node',
        'Ayala Commercial LiFePO4 · 5.12 kWh Array',
      ]
    );
    const corpId = corpRes.rows[0].id;

    await db.query(
      `INSERT INTO load_zones (
         device_id, channel_num, zone_name, appliance_hint, priority_tier,
         relay_gpio, current_state, shed_by_automation, manual_override,
         shed_below_soc_pct, restore_above_soc_pct, estimated_watts
       ) VALUES
         ($1, 0, 'Tier 1 · Server & Fiber Core', 'Starlink / Fiber Router, CCTV NVR & Medical Backup', 1, NULL, TRUE, FALSE, FALSE, 15, 25, 145.00),
         ($1, 1, 'Tier 2 · Executive Office HVAC', 'Inverter Workstation & Lighting Bus (Relay 1 · GPIO 26)', 2, 26, TRUE, FALSE, FALSE, 45, 55, 320.00),
         ($1, 2, 'Tier 3 · Perimeter & Pool Deck', 'Architectural Landscape & Signage Lights (Relay 2 · GPIO 27)', 3, 27, TRUE, FALSE, FALSE, 65, 75, 240.00)`,
      [corpId]
    );

    const corpCurve = [
      { minsAgo: 70, sv: 46.2, sa: 12.4, lv: 48.0, la: 9.8, bv: 52.4, soc: 74, temp: 31.2, ldr: 68, mode: 'SOLAR_SURPLUS' },
      { minsAgo: 55, sv: 48.0, sa: 15.6, lv: 48.0, la: 10.4, bv: 52.8, soc: 79, temp: 32.0, ldr: 78, mode: 'SOLAR_SURPLUS' },
      { minsAgo: 40, sv: 49.4, sa: 18.2, lv: 48.0, la: 11.2, bv: 53.1, soc: 84, temp: 32.6, ldr: 86, mode: 'SOLAR_SURPLUS' },
      { minsAgo: 25, sv: 50.1, sa: 19.5, lv: 48.0, la: 11.5, bv: 53.4, soc: 88, temp: 33.1, ldr: 91, mode: 'SOLAR_SURPLUS' },
      { minsAgo: 10, sv: 49.8, sa: 18.9, lv: 48.0, la: 11.0, bv: 53.5, soc: 91, temp: 32.9, ldr: 89, mode: 'SOLAR_SURPLUS' },
      { minsAgo: 1, sv: 50.2, sa: 19.8, lv: 48.0, la: 10.8, bv: 53.6, soc: 92, temp: 32.7, ldr: 93, mode: 'SOLAR_SURPLUS' },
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
          new Date(now - c.minsAgo * 60000).toISOString(),
        ]
      );
    }

    await db.query(
      `INSERT INTO alerts_events (device_id, alert_type, severity, message, resolved)
       VALUES ($1, 'SYSTEM_READY', 'INFO', 'Enterprise 5.12 kWh LiFePO4 node active — telemetry streaming in balanced surplus mode.', FALSE)`,
      [corpId]
    );
  }

  // Ensure default Multi-Project Demo Workspace exists and backfill any legacy rows idempotently
  let demoWsId: string;
  const wsRes = await db.query<{ id: string }>(
    `SELECT id FROM workspaces WHERE slug = 'sinaggrid-demo' LIMIT 1`
  );
  if (wsRes.rows.length > 0) {
    demoWsId = wsRes.rows[0].id;
  } else {
    const insWs = await db.query<{ id: string }>(
      `INSERT INTO workspaces (slug, name, description, plan_tier, created_by)
       VALUES ('sinaggrid-demo', 'SinagGrid PH · Leyte Prototype', 'Default demonstration & physical ESP32 prototype workspace', 'ENTERPRISE', $1)
       RETURNING id`,
      [adminId]
    );
    demoWsId = insWs.rows[0].id;
  }

  // Attach seeded accounts to the demo workspace if not already members
  const seededUsers = await db.query<{ id: string; email: string; role: string; active_workspace_id: string | null }>(
    `SELECT id, email, role, active_workspace_id FROM users
     WHERE LOWER(email) IN ('admin@sinaggrid.ph', 'operator@sinaggrid.ph', 'viewer@sinaggrid.ph', 'homeowner@sinaggrid.ph')`
  );
  for (const u of seededUsers.rows) {
    const memberRole = u.role === 'ADMIN' || u.role === 'HOMEOWNER' ? 'ADMIN' : u.role === 'VIEWER' ? 'VIEWER' : 'OPERATOR';
    await db.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, $3)
       ON CONFLICT (workspace_id, user_id) DO NOTHING`,
      [demoWsId, u.id, memberRole]
    );
    if (!u.active_workspace_id) {
      await db.query('UPDATE users SET active_workspace_id = $1 WHERE id = $2', [demoWsId, u.id]);
    }
  }

  // Backfill any pre-migration devices & audit logs that don't yet have a workspace_id
  await db.query('UPDATE devices SET workspace_id = $1 WHERE workspace_id IS NULL', [demoWsId]);
  await db.query("UPDATE devices SET city_id = 'tacloban' WHERE device_code = $1 AND city_id = 'manila'", [
    DEMO_DEVICE_CODE,
  ]);
  await db.query('UPDATE audit_logs SET workspace_id = $1 WHERE workspace_id IS NULL', [demoWsId]);
}

export async function seedDatabase(db: DatabaseClient = getDb()): Promise<boolean> {
  await runMigrations(db);
  const existing = await db.query<{ c: string }>('SELECT COUNT(*)::text AS c FROM devices');
  if (Number(existing.rows[0].c) > 0) {
    if (env.NODE_ENV !== 'production') {
      await ensureEnterpriseAccountsAndFleet(db);
    }
    return false;
  }

  if (env.NODE_ENV === 'production') return false;

  const pwHash = await hashPassword('SinagGrid@2026!');
  const userRes = await db.query<{ id: string }>(
    `INSERT INTO users (email, password_hash, full_name, role, email_verified)
     VALUES ('homeowner@sinaggrid.ph', $1, 'John Paul (Prototype Owner)', 'HOMEOWNER', TRUE)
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

  await ensureEnterpriseAccountsAndFleet(db);
  return true;
}

if (safeFile && process.argv[1] && path.resolve(process.argv[1]) === path.resolve(safeFile)) {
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
