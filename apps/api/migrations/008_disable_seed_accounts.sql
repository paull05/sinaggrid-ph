-- Disable legacy demo credentials that were created by the capstone seed.

UPDATE users
SET is_active = FALSE,
    password_hash = 'disabled$' || gen_random_uuid()::text
WHERE LOWER(email) IN (
  'admin@sinaggrid.ph',
  'operator@sinaggrid.ph',
  'viewer@sinaggrid.ph',
  'homeowner@sinaggrid.ph'
);
