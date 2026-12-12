-- SinagGrid PH — Enterprise RBAC, Multi-Site Fleet & Audit Readiness Migration

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users
  ADD CONSTRAINT users_role_check
  CHECK (role IN ('ADMIN', 'OPERATOR', 'VIEWER', 'HOMEOWNER'));

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS organization_name VARCHAR(120) NOT NULL DEFAULT 'SinagGrid PH Enterprise';

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;

ALTER TABLE devices
  ADD COLUMN IF NOT EXISTS city_id VARCHAR(32) NOT NULL DEFAULT 'manila';

ALTER TABLE devices
  ADD COLUMN IF NOT EXISTS site_tier VARCHAR(24) NOT NULL DEFAULT 'RESIDENTIAL';
