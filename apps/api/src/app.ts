import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { v1Router } from './routes/index.js';

const safeDirname =
  typeof import.meta?.url === 'string'
    ? path.dirname(fileURLToPath(import.meta.url))
    : process.cwd();

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (env.NODE_ENV === 'production') app.set('trust proxy', 1);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: [
            "'self'",
            'data:',
            'blob:',
            'https://lh3.googleusercontent.com',
          ],
          connectSrc: [
            "'self'",
            'https://api.open-meteo.com',
            'https://*.onrender.com',
            'https://*.vercel.app',
          ],
        },
      },
    })
  );

  const origins = env.CORS_ORIGIN.split(',').map((s) => s.trim().replace(/\/+$/, ''));
  app.use(
    cors({
      origin: (origin, cb) => {
        if (
          !origin ||
          origins.includes(origin) ||
          env.NODE_ENV !== 'production'
        ) {
          cb(null, true);
        } else {
          cb(new Error('CORS blocked'));
        }
      },
      credentials: true,
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use('/api/v1', v1Router);

  const webDistDir = path.resolve(safeDirname, '../../web/dist');
  if (env.NODE_ENV === 'production' && env.SERVE_WEB_DIST === 'true' && fs.existsSync(path.join(webDistDir, 'index.html'))) {
    app.use(
      express.static(webDistDir, {
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('sw.js') || filePath.endsWith('manifest.webmanifest') || filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.get('/privacy', (_req, res) => {
      res.sendFile(path.join(webDistDir, 'privacy.html'));
    });
    app.get('/terms', (_req, res) => {
      res.sendFile(path.join(webDistDir, 'terms.html'));
    });
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(webDistDir, 'index.html'));
    });
  }

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Endpoint not found.' } });
  });
  app.use(errorHandler);
  return app;
}
