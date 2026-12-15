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
