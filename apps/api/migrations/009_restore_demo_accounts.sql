-- Restore the dedicated browser-test accounts for the public demo sandbox.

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
