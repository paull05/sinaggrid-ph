import dotenv from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4001),
  DATABASE_URL: z.string().min(1).default('pglite://./data/pgdata'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(32)
    .default('dev_only_sinaggrid_access_secret_replace_in_production_64chars_01'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(32)
    .default('dev_only_sinaggrid_refresh_secret_replace_in_production_64chars_02'),
  CORS_ORIGIN: z.string().default('http://localhost:5174'),
  SERVE_WEB_DIST: z.enum(['true', 'false']).default('true'),
  PUBLIC_APP_URL: z.string().optional().default(''),
  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(''),
});

export const env = envSchema.parse(process.env);
