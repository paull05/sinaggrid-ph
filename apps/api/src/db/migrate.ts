import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDb, type DatabaseClient } from './client.js';

const safeFile = typeof import.meta?.url === 'string' ? fileURLToPath(import.meta.url) : '';
const safeDir = safeFile ? path.dirname(safeFile) : process.cwd();

// Embedded fallback SQL migrations for serverless bundlers (e.g. Vercel Express service)
const EMBEDDED_MIGRATIONS: ReadonlyArray<readonly [string, string]> = [
  [
    '001_initial_schema.sql',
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
    `,
  ],
  [
    '002_enterprise_platform.sql',
    `
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('ADMIN', 'OPERATOR', 'VIEWER', 'HOMEOWNER'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS organization_name VARCHAR(120) NOT NULL DEFAULT 'SinagGrid PH Enterprise';
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS city_id VARCHAR(32) NOT NULL DEFAULT 'manila';
ALTER TABLE devices ADD COLUMN IF NOT EXISTS site_tier VARCHAR(24) NOT NULL DEFAULT 'RESIDENTIAL';
    `,
  ],
  [
    '003_multi_workspace_saas.sql',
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
    `,
  ],
  [
    '004_google_oauth.sql',
    `
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub VARCHAR(128);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub) WHERE google_sub IS NOT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_provider VARCHAR(24) NOT NULL DEFAULT 'LOCAL';
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
    `,
  ],
  [
    '005_webauthn_passkeys.sql',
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
    `,
  ],
  [
    '006_security_hardening.sql',
    `
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS session_version BIGINT NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS passkey_challenges (
  challenge_id VARCHAR(64) PRIMARY KEY,
  purpose VARCHAR(24) NOT NULL CHECK (purpose IN ('register', 'authenticate')),
  rp_id VARCHAR(255) NOT NULL,
  challenge_hash CHAR(64) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_passkey_challenges_expiry
  ON passkey_challenges(expires_at);
    `,
  ],
  [
    '007_email_verification.sql',
    `
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE users
SET email_verified = TRUE
WHERE auth_provider = 'GOOGLE'
   OR google_sub IS NOT NULL;
    `,
  ],
  [
    '008_kinetiq_edge.sql',
    `
CREATE TABLE IF NOT EXISTS kinetiq_edge_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_code VARCHAR(40) NOT NULL UNIQUE,
  api_key_hash CHAR(64) NOT NULL,
  label VARCHAR(120) NOT NULL DEFAULT 'Kinetiq Edge',
  firmware_version VARCHAR(32) NOT NULL DEFAULT '1.0.0-edge',
  is_online BOOLEAN NOT NULL DEFAULT FALSE,
  last_seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kinetiq_edge_readings (
  id BIGSERIAL PRIMARY KEY,
  device_id UUID NOT NULL REFERENCES kinetiq_edge_devices(id) ON DELETE CASCADE,
  session_id VARCHAR(64) NOT NULL,
  athlete_id VARCHAR(64) NOT NULL,
  rep_count INT NOT NULL CHECK (rep_count >= 0),
  acceleration_peak_g NUMERIC(6, 3) NOT NULL CHECK (acceleration_peak_g >= 0),
  room_temp_c NUMERIC(5, 2) NOT NULL,
  humidity_pct NUMERIC(5, 2) NOT NULL CHECK (humidity_pct BETWEEN 0 AND 100),
  battery_pct NUMERIC(5, 2) NOT NULL CHECK (battery_pct BETWEEN 0 AND 100),
  signal_strength INT NOT NULL,
  synced_from_offline BOOLEAN NOT NULL DEFAULT FALSE,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kinetiq_edge_device_time
  ON kinetiq_edge_readings(device_id, recorded_at DESC);

INSERT INTO kinetiq_edge_devices (device_code, api_key_hash, label)
VALUES (
  'KINETIQ-EDGE-01',
  '92076490a20e3daafac9ce95ab154f7b9af9b85ae8d145d71b79210c202730e1',
  'Kinetiq Edge · Capstone Demo'
)
ON CONFLICT (device_code) DO NOTHING;
    `,
  ],
  [
    '008_disable_seed_accounts.sql',
    `
UPDATE users
SET is_active = FALSE,
    password_hash = 'disabled$' || gen_random_uuid()::text
WHERE LOWER(email) IN (
  'admin@sinaggrid.ph',
  'operator@sinaggrid.ph',
  'viewer@sinaggrid.ph',
  'homeowner@sinaggrid.ph'
);
    `,
  ],
  [
    '009_restore_demo_accounts.sql',
    `
UPDATE users
SET is_active = TRUE,
    email_verified = TRUE,
    password_hash = CASE LOWER(email)
      WHEN 'admin@sinaggrid.ph'
        THEN 'scrypt$c87af7d0455fe494beeed60342298a34$2eae4b8bcabb2c93e2a962707a2035fae3b29cf25ec3c47ab229100d1a924eba983d3d9c4bff602acedfcf71305da33c3e36d9a9d08e7b0e4e07c75c0aa9bab6'
      WHEN 'operator@sinaggrid.ph'
        THEN 'scrypt$71893ba31567d50c87671182482f800f$b88efcb4570c190f11636a732af8df72b42a8a5872669cd4131f0798a81318a1b3bfa15846ed93e70cbdf9a07f447fc5bf0ca11138a7df07400e56437470bfca'
      WHEN 'viewer@sinaggrid.ph'
        THEN 'scrypt$8893a38269e9d7aa638197cf92f573eb$f2faa7a10ffb87ce745be35a7b1a75b20d359a27af506499153c98454faf4d59c45b8439bf7a7d85b087278d96873e554b0f2a245066d29aa8febeb7705a7aa2'
      ELSE password_hash
    END
WHERE LOWER(email) IN (
  'admin@sinaggrid.ph',
  'operator@sinaggrid.ph',
  'viewer@sinaggrid.ph'
);
    `,
  ],
];

function loadMigrationEntries(): Array<[string, string]> {
  const candidates = [
    path.resolve(safeDir, '../../migrations'),
    path.resolve(process.cwd(), 'migrations'),
    path.resolve(process.cwd(), 'apps/api/migrations'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) {
      const files = fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.sql'))
        .sort();
      if (files.length > 0) {
        return files.map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]);
      }
    }
  }
  return EMBEDDED_MIGRATIONS.map(([ver, sql]) => [ver, sql]);
}

export async function runMigrations(db: DatabaseClient = getDb()): Promise<string[]> {
  const entries = loadMigrationEntries();

  await db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(64) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const appliedRes = await db.query<{ version: string }>('SELECT version FROM schema_migrations');
  const applied = new Set(appliedRes.rows.map((r) => r.version));
  const newlyApplied: string[] = [];

  for (const [version, sql] of entries) {
    if (applied.has(version)) continue;
    await db.exec(sql);
    await db.query('INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT DO NOTHING', [
      version,
    ]);
    newlyApplied.push(version);
  }
  return newlyApplied;
}

if (safeFile && process.argv[1] && path.resolve(process.argv[1]) === path.resolve(safeFile)) {
  const db = getDb();
  runMigrations(db)
    .then(async (applied) => {
      console.log(
        applied.length > 0
          ? `[SinagGrid DB] Applied: ${applied.join(', ')}`
          : '[SinagGrid DB] Up to date.'
      );
      await db.close();
    })
    .catch(async (err) => {
      console.error(err);
      await db.close();
      process.exit(1);
    });
}
