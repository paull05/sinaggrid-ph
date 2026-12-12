import crypto from 'node:crypto';
import dotenv from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

try {
  dotenv.config({ path: path.resolve(process.cwd(), '.env') });
  dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
} catch {
  // ignore in read-only serverless environments
}

const cleanStr = (fallback: string) =>
  z.preprocess((v) => (typeof v === 'string' ? v.trim() : v), z.string().default(fallback));

const envSchema = z.object({
  NODE_ENV: z.preprocess(
    (v) => (typeof v === 'string' ? v.trim().toLowerCase() : v),
    z.enum(['development', 'test', 'production']).catch('production')
  ),
  PORT: z.coerce.number().int().positive().catch(4001),
  DATABASE_URL: z.preprocess(
    (v) => (typeof v === 'string' && v.trim().length > 0 ? v.trim() : undefined),
    z.string().default('pglite://./data/pgdata')
  ),
  JWT_ACCESS_SECRET: cleanStr('dev_only_sinaggrid_access_secret_replace_in_production_64chars_01'),
  JWT_REFRESH_SECRET: cleanStr('dev_only_sinaggrid_refresh_secret_replace_in_production_64chars_02'),
  CORS_ORIGIN: cleanStr('http://localhost:5174'),
  SERVE_WEB_DIST: z.preprocess(
    (v) => (typeof v === 'string' ? v.trim().toLowerCase() : v),
    z.enum(['true', 'false']).catch('true')
  ),
  PUBLIC_APP_URL: cleanStr(''),
  GOOGLE_CLIENT_ID: cleanStr(''),
  GOOGLE_CLIENT_SECRET: cleanStr(''),
});

export const env = envSchema.parse(process.env);

const needsDerivedSecret =
  env.JWT_ACCESS_SECRET.length < 32 ||
  env.JWT_REFRESH_SECRET.length < 32 ||
  env.JWT_ACCESS_SECRET.startsWith('dev_only_') ||
  env.JWT_REFRESH_SECRET.startsWith('dev_only_');

if (env.NODE_ENV === 'production' && needsDerivedSecret) {
  if (process.env.VERCEL) {
    const seedMaterial =
      env.DATABASE_URL || process.env.VERCEL_PROJECT_ID || process.env.VERCEL_URL || 'sinaggrid-vercel';
    env.JWT_ACCESS_SECRET = crypto
      .createHash('sha256')
      .update(`sinaggrid-access:${seedMaterial}`)
      .digest('hex');
    env.JWT_REFRESH_SECRET = crypto
      .createHash('sha256')
      .update(`sinaggrid-refresh:${seedMaterial}`)
      .digest('hex');
  } else if (
    env.JWT_ACCESS_SECRET.startsWith('dev_only_') ||
    env.JWT_REFRESH_SECRET.startsWith('dev_only_')
  ) {
    throw new Error(
      '[SinagGrid Security] Refusing to start in production with dev fallback JWT secrets. Set strong JWT_ACCESS_SECRET and JWT_REFRESH_SECRET.'
    );
  }
}
