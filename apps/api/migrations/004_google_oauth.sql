-- SinagGrid PH — Google OAuth 2.0 Account Linking & Profile Metadata

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS google_sub VARCHAR(128);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub
  ON users(google_sub)
  WHERE google_sub IS NOT NULL;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS auth_provider VARCHAR(24) NOT NULL DEFAULT 'LOCAL';

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS avatar_url TEXT;
