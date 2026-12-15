-- SinagGrid PH — Google-verified email status for password and Passkey accounts

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE users
SET email_verified = TRUE
WHERE auth_provider = 'GOOGLE'
   OR google_sub IS NOT NULL;
