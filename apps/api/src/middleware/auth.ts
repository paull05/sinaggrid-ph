import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { getDb } from '../db/client.js';
import { AppError } from './errorHandler.js';

export type EnterpriseRole = 'ADMIN' | 'OPERATOR' | 'VIEWER';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: EnterpriseRole;
  organizationName: string;
  lastLoginAt: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const SESSION_COOKIE_NAME = 'sinaggrid_session';

export function normalizeRole(raw: string): EnterpriseRole {
  if (raw === 'ADMIN') return 'ADMIN';
  if (raw === 'VIEWER') return 'VIEWER';
  return 'OPERATOR';
}

export function signSessionToken(user: { id: string; email: string; role: EnterpriseRole }): string {
  return jwt.sign({ sub: user.id, email: user.email, role: user.role }, env.JWT_ACCESS_SECRET, {
    expiresIn: '7d',
  });
}

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
  });
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const cookieToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const authHeader = req.headers.authorization;
    const bearerToken =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : undefined;

    const token = cookieToken || bearerToken;
    if (!token) {
      return next(new AppError(401, 'AUTH_REQUIRED', 'Enterprise sign-in required.'));
    }

    let decoded: { sub?: string };
    try {
      decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as { sub?: string };
    } catch {
      return next(new AppError(401, 'INVALID_SESSION', 'Session expired or invalid. Please sign in again.'));
    }

    if (!decoded.sub) {
      return next(new AppError(401, 'INVALID_SESSION', 'Invalid session token.'));
    }

    const db = getDb();
    const res = await db.query<{
      id: string;
      email: string;
      full_name: string;
      role: string;
      organization_name: string;
      is_active: boolean;
      last_login_at: string | null;
    }>(
      `SELECT id, email, full_name, role, organization_name, is_active, last_login_at
       FROM users WHERE id = $1`,
      [decoded.sub]
    );

    const row = res.rows[0];
    if (!row || !row.is_active) {
      return next(new AppError(401, 'ACCOUNT_INACTIVE', 'Account is suspended or no longer active.'));
    }

    req.user = {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      role: normalizeRole(row.role),
      organizationName: row.organization_name,
      lastLoginAt: row.last_login_at,
    };

    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireRole(...allowed: EnterpriseRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError(401, 'AUTH_REQUIRED', 'Enterprise sign-in required.'));
    }
    if (!allowed.includes(req.user.role)) {
      return next(
        new AppError(
          403,
          'FORBIDDEN_ROLE',
          `Access denied: requires ${allowed.join(' or ')} privileges (current role: ${req.user.role}).`
        )
      );
    }
    return next();
  };
}
