import { getDb } from '../db/client.js';
import {
  normalizeRole,
  signSessionToken,
  type AuthUser,
  type EnterpriseRole,
} from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { hashPassword, verifyPassword } from '../utils/crypto.js';

export async function loginWithCredentials(email: string, password: string): Promise<{
  user: AuthUser;
  token: string;
}> {
  const db = getDb();
  const normalizedEmail = email.trim().toLowerCase();

  const res = await db.query<{
    id: string;
    email: string;
    password_hash: string;
    full_name: string;
    role: string;
    organization_name: string;
    is_active: boolean;
    last_login_at: string | null;
  }>(
    `SELECT id, email, password_hash, full_name, role, organization_name, is_active, last_login_at
     FROM users WHERE LOWER(email) = $1`,
    [normalizedEmail]
  );

  const row = res.rows[0];
  if (!row) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }
  if (!row.is_active) {
    throw new AppError(403, 'ACCOUNT_SUSPENDED', 'This enterprise account has been suspended by an administrator.');
  }

  const valid = await verifyPassword(password, row.password_hash);
  if (!valid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const nowIso = new Date().toISOString();
  await db.query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [row.id]);

  const role = normalizeRole(row.role);
  await db.query(
    `INSERT INTO audit_logs (actor_id, actor_email, action, entity_type, entity_id, details)
     VALUES ($1, $2, 'USER_LOGIN', 'users', $3, $4)`,
    [row.id, row.email, row.id, JSON.stringify({ role, organization: row.organization_name })]
  );

  const user: AuthUser = {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role,
    organizationName: row.organization_name,
    lastLoginAt: nowIso,
  };
  const token = signSessionToken(user);
  return { user, token };
}

export async function recordLogoutAudit(user?: AuthUser): Promise<void> {
  if (!user) return;
  const db = getDb();
  await db.query(
    `INSERT INTO audit_logs (actor_id, actor_email, action, entity_type, entity_id, details)
     VALUES ($1, $2, 'USER_LOGOUT', 'users', $3, $4)`,
    [user.id, user.email, user.id, JSON.stringify({ role: user.role })]
  );
}

export async function listTeamUsers() {
  const db = getDb();
  const res = await db.query<{
    id: string;
    email: string;
    full_name: string;
    role: string;
    organization_name: string;
    is_active: boolean;
    last_login_at: string | null;
    created_at: string;
  }>(
    `SELECT id, email, full_name, role, organization_name, is_active, last_login_at, created_at
     FROM users ORDER BY created_at ASC`
  );
  return res.rows.map((u) => ({
    id: u.id,
    email: u.email,
    fullName: u.full_name,
    role: normalizeRole(u.role),
    organizationName: u.organization_name,
    isActive: u.is_active,
    lastLoginAt: u.last_login_at,
    createdAt: u.created_at,
  }));
}

export async function createTeamUser(
  actor: AuthUser,
  input: {
    email: string;
    fullName: string;
    password: string;
    role: EnterpriseRole;
    organizationName?: string;
  }
) {
  const db = getDb();
  const email = input.email.trim().toLowerCase();
  const existing = await db.query('SELECT id FROM users WHERE LOWER(email) = $1', [email]);
  if (existing.rows.length > 0) {
    throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
  }

  const pwHash = await hashPassword(input.password);
  const res = await db.query<{
    id: string;
    email: string;
    full_name: string;
    role: string;
    organization_name: string;
    is_active: boolean;
    created_at: string;
  }>(
    `INSERT INTO users (email, password_hash, full_name, role, organization_name, is_active)
     VALUES ($1, $2, $3, $4, $5, TRUE)
     RETURNING id, email, full_name, role, organization_name, is_active, created_at`,
    [
      email,
      pwHash,
      input.fullName.trim(),
      input.role,
      input.organizationName?.trim() || actor.organizationName,
    ]
  );

  const created = res.rows[0];
  await db.query(
    `INSERT INTO audit_logs (actor_id, actor_email, action, entity_type, entity_id, details)
     VALUES ($1, $2, 'TEAM_USER_CREATED', 'users', $3, $4)`,
    [
      actor.id,
      actor.email,
      created.id,
      JSON.stringify({ createdEmail: created.email, assignedRole: created.role }),
    ]
  );

  return {
    id: created.id,
    email: created.email,
    fullName: created.full_name,
    role: normalizeRole(created.role),
    organizationName: created.organization_name,
    isActive: created.is_active,
    lastLoginAt: null,
    createdAt: created.created_at,
  };
}

export async function updateTeamUserStatus(
  actor: AuthUser,
  targetUserId: string,
  updates: { isActive?: boolean; role?: EnterpriseRole }
) {
  if (targetUserId === actor.id && updates.isActive === false) {
    throw new AppError(400, 'CANNOT_SELF_SUSPEND', 'You cannot suspend your own active admin account.');
  }

  const db = getDb();
  const existing = await db.query<{ id: string; email: string; role: string; is_active: boolean }>(
    'SELECT id, email, role, is_active FROM users WHERE id = $1',
    [targetUserId]
  );
  const row = existing.rows[0];
  if (!row) throw new AppError(404, 'USER_NOT_FOUND', 'Team member not found.');

  const nextActive = updates.isActive ?? row.is_active;
  const nextRole = updates.role ?? normalizeRole(row.role);

  await db.query('UPDATE users SET is_active = $1, role = $2 WHERE id = $3', [
    nextActive,
    nextRole,
    targetUserId,
  ]);

  await db.query(
    `INSERT INTO audit_logs (actor_id, actor_email, action, entity_type, entity_id, details)
     VALUES ($1, $2, 'TEAM_USER_UPDATED', 'users', $3, $4)`,
    [
      actor.id,
      actor.email,
      targetUserId,
      JSON.stringify({ targetEmail: row.email, isActive: nextActive, role: nextRole }),
    ]
  );

  return { id: targetUserId, email: row.email, role: nextRole, isActive: nextActive };
}
