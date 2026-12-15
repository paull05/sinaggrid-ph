import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { getDb } from '../db/client.js';
import { AppError } from './errorHandler.js';

export type EnterpriseRole = 'ADMIN' | 'OPERATOR' | 'VIEWER';
export type WorkspacePlanTier = 'STARTER' | 'PRO_FLEET' | 'ENTERPRISE';

export interface UserWorkspaceSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  planTier: WorkspacePlanTier;
  role: EnterpriseRole;
  deviceCount: number;
  createdAt: string;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: EnterpriseRole;
  organizationName: string;
  activeWorkspaceId: string;
  activeWorkspaceSlug: string;
  activeWorkspaceName: string;
  activeWorkspacePlan: WorkspacePlanTier;
  workspaces: UserWorkspaceSummary[];
  authProvider: string;
  avatarUrl: string | null;
  lastLoginAt: string | null;
  sessionVersion: number;
  emailVerified: boolean;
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

export function normalizePlanTier(raw: string): WorkspacePlanTier {
  if (raw === 'ENTERPRISE') return 'ENTERPRISE';
  if (raw === 'PRO_FLEET') return 'PRO_FLEET';
  return 'STARTER';
}

export function signSessionToken(user: {
  id: string;
  email: string;
  role: EnterpriseRole;
  sessionVersion: number;
}): string {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      sessionVersion: user.sessionVersion,
    },
    env.JWT_ACCESS_SECRET,
    {
    expiresIn: '7d',
    }
  );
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

export async function loadAuthUserProfile(userId: string): Promise<AuthUser | null> {
  const db = getDb();
  const userRes = await db.query<{
    id: string;
    email: string;
    full_name: string;
    role: string;
    organization_name: string;
    active_workspace_id: string | null;
    auth_provider: string | null;
    avatar_url: string | null;
    is_active: boolean;
    last_login_at: string | null;
    session_version: string;
    email_verified: boolean;
  }>(
    `SELECT id, email, full_name, role, organization_name, active_workspace_id, auth_provider, avatar_url, is_active, last_login_at, session_version, email_verified
     FROM users WHERE id = $1`,
    [userId]
  );

  const row = userRes.rows[0];
  if (!row || !row.is_active) return null;

  const wsRes = await db.query<{
    id: string;
    slug: string;
    name: string;
    description: string;
    plan_tier: string;
    role: string;
    created_at: string;
    device_count: string;
  }>(
    `SELECT w.id, w.slug, w.name, w.description, w.plan_tier, wm.role, w.created_at,
            COUNT(d.id)::text AS device_count
     FROM workspace_members wm
     JOIN workspaces w ON w.id = wm.workspace_id
     LEFT JOIN devices d ON d.workspace_id = w.id
     WHERE wm.user_id = $1
     GROUP BY w.id, w.slug, w.name, w.description, w.plan_tier, wm.role, w.created_at
     ORDER BY w.created_at ASC`,
    [row.id]
  );

  const workspaces: UserWorkspaceSummary[] = wsRes.rows.map((w) => ({
    id: w.id,
    slug: w.slug,
    name: w.name,
    description: w.description || '',
    planTier: normalizePlanTier(w.plan_tier),
    role: normalizeRole(w.role),
    deviceCount: Number(w.device_count || 0),
    createdAt: w.created_at,
  }));

  let activeWs = workspaces.find((w) => w.id === row.active_workspace_id) ?? workspaces[0];

  // Safety net: if a legacy user somehow has no workspace yet, create a personal workspace automatically
  if (!activeWs) {
    const slug = `proj-${row.id.slice(0, 8)}`;
    const ins = await db.query<{ id: string; created_at: string }>(
      `INSERT INTO workspaces (slug, name, description, plan_tier, created_by)
       VALUES ($1, $2, 'Personal SinagGrid microgrid workspace', 'STARTER', $3)
       RETURNING id, created_at`,
      [slug, row.organization_name || `${row.full_name}'s Microgrid`, row.id]
    );
    const wsId = ins.rows[0].id;
    const role = normalizeRole(row.role);
    await db.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, $3) ON CONFLICT (workspace_id, user_id) DO NOTHING`,
      [wsId, row.id, role]
    );
    await db.query('UPDATE users SET active_workspace_id = $1 WHERE id = $2', [wsId, row.id]);
    activeWs = {
      id: wsId,
      slug,
      name: row.organization_name || `${row.full_name}'s Microgrid`,
      description: 'Personal SinagGrid microgrid workspace',
      planTier: 'STARTER',
      role,
      deviceCount: 0,
      createdAt: ins.rows[0].created_at,
    };
    workspaces.push(activeWs);
  } else if (row.active_workspace_id !== activeWs.id) {
    await db.query('UPDATE users SET active_workspace_id = $1 WHERE id = $2', [activeWs.id, row.id]);
  }

  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: activeWs.role,
    organizationName: activeWs.name,
    activeWorkspaceId: activeWs.id,
    activeWorkspaceSlug: activeWs.slug,
    activeWorkspaceName: activeWs.name,
    activeWorkspacePlan: activeWs.planTier,
    workspaces,
    authProvider: row.auth_provider || 'LOCAL',
    avatarUrl: row.avatar_url || null,
    lastLoginAt: row.last_login_at,
    sessionVersion: Number(row.session_version || 0),
    emailVerified: Boolean(row.email_verified),
  };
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

    let decoded: { sub?: string; sessionVersion?: number };
    try {
      decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as { sub?: string };
    } catch {
      return next(new AppError(401, 'INVALID_SESSION', 'Session expired or invalid. Please sign in again.'));
    }

    if (!decoded.sub) {
      return next(new AppError(401, 'INVALID_SESSION', 'Invalid session token.'));
    }

    const user = await loadAuthUserProfile(decoded.sub);
    if (!user) {
      return next(new AppError(401, 'ACCOUNT_INACTIVE', 'Account is suspended or no longer active.'));
    }
    if ((decoded.sessionVersion ?? 0) !== user.sessionVersion) {
      return next(new AppError(401, 'SESSION_REVOKED', 'Session revoked. Please sign in again.'));
    }

    req.user = user;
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
          `Access denied: requires ${allowed.join(' or ')} privileges in "${req.user.activeWorkspaceName}" (current role: ${req.user.role}).`
        )
      );
    }
    return next();
  };
}
