-- SinagGrid PH — Autonomous Smart Solar Microgrid & Priority Load-Shedding Schema (PostgreSQL 16)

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
