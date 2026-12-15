-- SinagGrid PH — Security hardening for revocable sessions and one-time WebAuthn challenges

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
