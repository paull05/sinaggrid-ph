import { env } from '../config/env.js';
import { getDb, type DatabaseClient } from '../db/client.js';
import {
  loadAuthUserProfile,
  normalizeRole,
  signSessionToken,
  type AuthUser,
  type EnterpriseRole,
} from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { generateSecureToken, hashPassword, sha256Hex, verifyPassword } from '../utils/crypto.js';

function slugifyWorkspace(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  const suffix = generateSecureToken(2).toLowerCase();
  return `${base || 'project'}-${suffix}`;
}

export interface StarterDevicePayload {
  deviceCode: string;
  houseName: string;
  oneTimeApiKey: string;
}

async function seedStarterDeviceForWorkspace(
  tx: Pick<DatabaseClient, 'query'>,
  params: {
    ownerId: string;
    workspaceId: string;
    workspaceName: string;
    cityId: string;
    actorEmail: string;
  }
): Promise<StarterDevicePayload> {
  const suffix = generateSecureToken(2).toUpperCase();
  const deviceCode = `SG-PRJ-${suffix}`;
  const oneTimeApiKey = `sg_live_${generateSecureToken(16)}`;
  const keyHash = sha256Hex(oneTimeApiKey);
  const houseName = `${params.workspaceName} · Primary Node`;

  const devRes = await tx.query<{ id: string }>(
    `INSERT INTO devices (
       owner_id, workspace_id, device_code, api_key_hash, house_name, location_label,
       city_id, site_tier, battery_capacity_wh, reserve_soc_pct, utility_rate_php,
       total_solar_kwh, firmware_version, is_online, last_seen_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'RESIDENTIAL', 1280.00, 15.00, 12.50, 0.0000, '2.1.0-esp32-cloud', TRUE, NOW())
     RETURNING id`,
    [
      params.ownerId,
      params.workspaceId,
      deviceCode,
      keyHash,
      houseName.slice(0, 120),
      'ESP32 Microgrid Node · Ready to Pair',
      params.cityId || 'tacloban',
    ]
  );
  const deviceId = devRes.rows[0].id;

  await tx.query(
    `INSERT INTO load_zones (
       device_id, channel_num, zone_name, appliance_hint, priority_tier,
       relay_gpio, current_state, shed_by_automation, manual_override,
       shed_below_soc_pct, restore_above_soc_pct, estimated_watts
     ) VALUES
       ($1, 0, 'Tier 1 · Emergency Bus', 'Wi-Fi Router, Emergency Light & Core Comms (Always-ON)', 1, NULL, TRUE, FALSE, FALSE, 15, 25, 18.00),
       ($1, 1, 'Tier 2 · Essential Zone', 'Primary Indoor Lights & Fan (Relay 1 · GPIO 26)', 2, 26, TRUE, FALSE, FALSE, 40, 50, 45.00),
       ($1, 2, 'Tier 3 · Comfort Zone', 'Porch / Exterior / Secondary Loads (Relay 2 · GPIO 27)', 3, 27, TRUE, FALSE, FALSE, 65, 75, 35.00)`,
    [deviceId]
  );

  // Seed clean initial telemetry curve so charts & digital twin render immediately
  const now = Date.now();
  const points = [
    { minsAgo: 45, sv: 17.6, sa: 3.2, lv: 12.6, la: 2.1, bv: 13.1, soc: 74, temp: 30.2, ldr: 72, mode: 'SOLAR_SURPLUS' },
    { minsAgo: 30, sv: 18.1, sa: 4.1, lv: 12.6, la: 2.4, bv: 13.3, soc: 78, temp: 31.1, ldr: 81, mode: 'SOLAR_SURPLUS' },
    { minsAgo: 15, sv: 18.4, sa: 4.6, lv: 12.6, la: 2.5, bv: 13.4, soc: 82, temp: 31.8, ldr: 87, mode: 'SOLAR_SURPLUS' },
    { minsAgo: 1, sv: 18.6, sa: 4.9, lv: 12.6, la: 2.6, bv: 13.5, soc: 85, temp: 32.0, ldr: 90, mode: 'SOLAR_SURPLUS' },
  ];
  for (const p of points) {
    await tx.query(
      `INSERT INTO telemetry_readings (
         device_id, solar_voltage_v, solar_current_a, solar_power_w,
         load_voltage_v, load_current_a, load_power_w,
         battery_voltage_v, battery_soc_pct, temp_celsius, ldr_light_pct,
         operating_mode, synced_from_offline, recorded_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,FALSE,$13)`,
      [
        deviceId,
        p.sv,
        p.sa,
        Number((p.sv * p.sa).toFixed(2)),
        p.lv,
        p.la,
        Number((p.lv * p.la).toFixed(2)),
        p.bv,
        p.soc,
        p.temp,
        p.ldr,
        p.mode,
        new Date(now - p.minsAgo * 60000).toISOString(),
      ]
    );
  }

  await tx.query(
    `INSERT INTO alerts_events (device_id, alert_type, severity, message, resolved)
     VALUES ($1, 'WORKSPACE_INITIALIZED', 'INFO', $2, FALSE)`,
    [
      deviceId,
      `Project workspace "${params.workspaceName}" created by ${params.actorEmail}. Copy your one-time ESP32 API key to start streaming live hardware telemetry.`,
    ]
  );

  return { deviceCode, houseName: houseName.slice(0, 120), oneTimeApiKey };
}

export async function registerAccount(input: {
  fullName: string;
  email: string;
  password: string;
  workspaceName: string;
  cityId?: string;
  emailVerified?: boolean;
}): Promise<{
  user: AuthUser;
  token: string;
  starterDevice: StarterDevicePayload;
}> {
  const db = getDb();
  const normalizedEmail = input.email.trim().toLowerCase();
  const cleanName = input.fullName.trim();
  const cleanWsName = input.workspaceName.trim();

  const existing = await db.query('SELECT id FROM users WHERE LOWER(email) = $1', [normalizedEmail]);
  if (existing.rows.length > 0) {
    throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists. Please sign in instead.');
  }

  const pwHash = await hashPassword(input.password);
  const slug = slugifyWorkspace(cleanWsName);

  const { userId, starterDevice } = await db.transaction(async (tx) => {
    const userRes = await tx.query<{ id: string }>(
      `INSERT INTO users (email, password_hash, full_name, role, organization_name, is_active, email_verified, last_login_at)
       VALUES ($1, $2, $3, 'ADMIN', $4, TRUE, $5, NOW())
       RETURNING id`,
      [normalizedEmail, pwHash, cleanName, cleanWsName, input.emailVerified ?? false]
    );
    const uid = userRes.rows[0].id;

    const wsRes = await tx.query<{ id: string }>(
      `INSERT INTO workspaces (slug, name, description, plan_tier, created_by)
       VALUES ($1, $2, $3, 'STARTER', $4)
       RETURNING id`,
      [slug, cleanWsName, `Isolated solar microgrid project workspace for ${cleanWsName}`, uid]
    );
    const wsId = wsRes.rows[0].id;

    await tx.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, 'ADMIN')`,
      [wsId, uid]
    );

    await tx.query('UPDATE users SET active_workspace_id = $1 WHERE id = $2', [wsId, uid]);

    const starter = await seedStarterDeviceForWorkspace(tx, {
      ownerId: uid,
      workspaceId: wsId,
      workspaceName: cleanWsName,
      cityId: input.cityId || 'tacloban',
      actorEmail: normalizedEmail,
    });

    await tx.query(
      `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, 'ACCOUNT_REGISTERED', 'workspaces', $4, $5)`,
      [
        wsId,
        uid,
        normalizedEmail,
        slug,
        JSON.stringify({ workspaceName: cleanWsName, starterDeviceCode: starter.deviceCode }),
      ]
    );

    return { userId: uid, starterDevice: starter };
  });

  const user = await loadAuthUserProfile(userId);
  if (!user) throw new AppError(500, 'REGISTRATION_FAILED', 'Account created but profile failed to load.');
  const token = signSessionToken(user);
  return { user, token, starterDevice };
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID.trim() && env.GOOGLE_CLIENT_SECRET.trim());
}

export async function loginOrRegisterWithGoogle(profile: {
  googleSub: string;
  email: string;
  fullName: string;
  avatarUrl?: string | null;
}): Promise<{
  user: AuthUser;
  token: string;
  isNewUser: boolean;
  starterDevice?: StarterDevicePayload;
}> {
  const db = getDb();
  const normalizedEmail = profile.email.trim().toLowerCase();
  const cleanName = (profile.fullName || normalizedEmail.split('@')[0] || 'SinagGrid User').trim().slice(0, 120);
  const avatarUrl = profile.avatarUrl?.trim() || null;

  const existingRes = await db.query<{
    id: string;
    is_active: boolean;
    google_sub: string | null;
  }>(
    `SELECT id, is_active, google_sub
     FROM users
     WHERE google_sub = $1 OR LOWER(email) = $2
     LIMIT 1`,
    [profile.googleSub, normalizedEmail]
  );

  if (existingRes.rows.length > 0) {
    const existing = existingRes.rows[0];
    if (!existing.is_active) {
      throw new AppError(403, 'ACCOUNT_SUSPENDED', 'This account has been suspended by an administrator.');
    }

    await db.query(
      `UPDATE users
       SET google_sub = COALESCE(google_sub, $1),
           avatar_url = COALESCE($2, avatar_url),
           email_verified = TRUE,
           auth_provider = CASE WHEN auth_provider = 'LOCAL' THEN 'GOOGLE' ELSE auth_provider END,
           last_login_at = NOW()
       WHERE id = $3`,
      [profile.googleSub, avatarUrl, existing.id]
    );

    const user = await loadAuthUserProfile(existing.id);
    if (!user) throw new AppError(401, 'ACCOUNT_INACTIVE', 'Account is not active.');

    await db.query(
      `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, 'USER_GOOGLE_LOGIN', 'users', $4, $5)`,
      [
        user.activeWorkspaceId,
        user.id,
        user.email,
        user.id,
        JSON.stringify({ role: user.role, workspace: user.activeWorkspaceName }),
      ]
    );

    return { user, token: signSessionToken(user), isNewUser: false };
  }

  // Brand-new Google user -> create account + isolated Project Workspace + starter ESP32 node!
  const firstName = cleanName.split(/\s+/)[0] || 'My';
  const defaultWorkspaceName = `${firstName}'s Solar Microgrid`.slice(0, 120);
  const slug = slugifyWorkspace(defaultWorkspaceName);
  const unguessableHash = await hashPassword(generateSecureToken(24));

  const { userId, starterDevice } = await db.transaction(async (tx) => {
    const userRes = await tx.query<{ id: string }>(
      `INSERT INTO users (
         email, password_hash, full_name, role, organization_name,
         google_sub, auth_provider, avatar_url, is_active, email_verified, last_login_at
       ) VALUES ($1, $2, $3, 'ADMIN', $4, $5, 'GOOGLE', $6, TRUE, TRUE, NOW())
       RETURNING id`,
      [normalizedEmail, unguessableHash, cleanName, defaultWorkspaceName, profile.googleSub, avatarUrl]
    );
    const uid = userRes.rows[0].id;

    const wsRes = await tx.query<{ id: string }>(
      `INSERT INTO workspaces (slug, name, description, plan_tier, created_by)
       VALUES ($1, $2, $3, 'STARTER', $4)
       RETURNING id`,
      [slug, defaultWorkspaceName, `Personal Google-linked SinagGrid project workspace`, uid]
    );
    const wsId = wsRes.rows[0].id;

    await tx.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, 'ADMIN')`,
      [wsId, uid]
    );

    await tx.query('UPDATE users SET active_workspace_id = $1 WHERE id = $2', [wsId, uid]);

    const starter = await seedStarterDeviceForWorkspace(tx, {
      ownerId: uid,
      workspaceId: wsId,
      workspaceName: defaultWorkspaceName,
      cityId: 'tacloban',
      actorEmail: normalizedEmail,
    });

    await tx.query(
      `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, 'USER_GOOGLE_REGISTERED', 'workspaces', $4, $5)`,
      [
        wsId,
        uid,
        normalizedEmail,
        slug,
        JSON.stringify({ workspaceName: defaultWorkspaceName, starterDeviceCode: starter.deviceCode }),
      ]
    );

    return { userId: uid, starterDevice: starter };
  });

  const user = await loadAuthUserProfile(userId);
  if (!user) throw new AppError(500, 'REGISTRATION_FAILED', 'Google account created but profile failed to load.');
  return { user, token: signSessionToken(user), isNewUser: true, starterDevice };
}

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
    is_active: boolean;
    email_verified: boolean;
  }>(
    `SELECT id, email, password_hash, is_active, email_verified
     FROM users WHERE LOWER(email) = $1`,
    [normalizedEmail]
  );

  const row = res.rows[0];
  if (!row) {
    throw new AppError(401, 'ACCOUNT_NOT_FOUND', 'No account found for this email. Please sign up first.');
  }
  if (!row.is_active) {
    throw new AppError(403, 'ACCOUNT_SUSPENDED', 'This account has been suspended by an administrator.');
  }
  if (!row.email_verified) {
    throw new AppError(
      403,
      'EMAIL_NOT_VERIFIED',
      'Verify your email with Google before signing in.'
    );
  }

  const valid = await verifyPassword(password, row.password_hash);
  if (!valid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Incorrect password. Please try again.');
  }

  await db.query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [row.id]);

  const user = await loadAuthUserProfile(row.id);
  if (!user) {
    throw new AppError(403, 'ACCOUNT_INACTIVE', 'Account is not active.');
  }

  await db.query(
    `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
     VALUES ($1, $2, $3, 'USER_LOGIN', 'users', $4, $5)`,
    [
      user.activeWorkspaceId,
      user.id,
      user.email,
      user.id,
      JSON.stringify({ role: user.role, workspace: user.activeWorkspaceName }),
    ]
  );

  const token = signSessionToken(user);
  return { user, token };
}

export async function createWorkspace(
  actor: AuthUser,
  input: {
    name: string;
    description?: string;
    cityId?: string;
    planTier?: 'STARTER' | 'PRO_FLEET' | 'ENTERPRISE';
  }
): Promise<{
  user: AuthUser;
  workspaceId: string;
  slug: string;
  starterDevice: StarterDevicePayload;
}> {
  const db = getDb();
  const cleanName = input.name.trim();
  const cleanDesc = (input.description ?? '').trim().slice(0, 240);
  const slug = slugifyWorkspace(cleanName);
  const planTier = input.planTier ?? 'PRO_FLEET';

  const { workspaceId, starterDevice } = await db.transaction(async (tx) => {
    const wsRes = await tx.query<{ id: string }>(
      `INSERT INTO workspaces (slug, name, description, plan_tier, created_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [slug, cleanName, cleanDesc || `Isolated SinagGrid project workspace`, planTier, actor.id]
    );
    const wsId = wsRes.rows[0].id;

    await tx.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, 'ADMIN')`,
      [wsId, actor.id]
    );

    await tx.query('UPDATE users SET active_workspace_id = $1, organization_name = $2 WHERE id = $3', [
      wsId,
      cleanName,
      actor.id,
    ]);

    const starter = await seedStarterDeviceForWorkspace(tx, {
      ownerId: actor.id,
      workspaceId: wsId,
      workspaceName: cleanName,
      cityId: input.cityId || 'tacloban',
      actorEmail: actor.email,
    });

    await tx.query(
      `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, 'WORKSPACE_CREATED', 'workspaces', $4, $5)`,
      [
        wsId,
        actor.id,
        actor.email,
        slug,
        JSON.stringify({ workspaceName: cleanName, planTier, starterDeviceCode: starter.deviceCode }),
      ]
    );

    return { workspaceId: wsId, starterDevice: starter };
  });

  const user = await loadAuthUserProfile(actor.id);
  if (!user) throw new AppError(500, 'PROFILE_LOAD_ERROR', 'Failed to refresh profile.');
  return { user, workspaceId, slug, starterDevice };
}

export async function switchActiveWorkspace(actor: AuthUser, workspaceId: string): Promise<AuthUser> {
  const db = getDb();
  const memberRes = await db.query<{ workspace_id: string; name: string }>(
    `SELECT wm.workspace_id, w.name
     FROM workspace_members wm
     JOIN workspaces w ON w.id = wm.workspace_id
     WHERE wm.workspace_id = $1 AND wm.user_id = $2`,
    [workspaceId, actor.id]
  );
  if (memberRes.rows.length === 0) {
    throw new AppError(403, 'WORKSPACE_ACCESS_DENIED', 'You do not have access to this project workspace.');
  }

  await db.query('UPDATE users SET active_workspace_id = $1, organization_name = $2 WHERE id = $3', [
    workspaceId,
    memberRes.rows[0].name,
    actor.id,
  ]);

  const updated = await loadAuthUserProfile(actor.id);
  if (!updated) throw new AppError(401, 'ACCOUNT_INACTIVE', 'Account is not active.');
  return updated;
}

export async function recordLogoutAudit(user?: AuthUser): Promise<void> {
  if (!user) return;
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.query('UPDATE users SET session_version = session_version + 1 WHERE id = $1', [user.id]);
    await tx.query(
      `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, 'USER_LOGOUT', 'users', $4, $5)`,
      [user.activeWorkspaceId, user.id, user.email, user.id, JSON.stringify({ role: user.role })]
    );
  });
}

export async function listTeamUsers(actor: AuthUser) {
  const db = getDb();
  const res = await db.query<{
    id: string;
    email: string;
    full_name: string;
    member_role: string;
    is_active: boolean;
    last_login_at: string | null;
    created_at: string;
  }>(
    `SELECT u.id, u.email, u.full_name, wm.role AS member_role, u.is_active, u.last_login_at, wm.created_at
     FROM workspace_members wm
     JOIN users u ON u.id = wm.user_id
     WHERE wm.workspace_id = $1
     ORDER BY wm.created_at ASC`,
    [actor.activeWorkspaceId]
  );
  return res.rows.map((u) => ({
    id: u.id,
    email: u.email,
    fullName: u.full_name,
    role: normalizeRole(u.member_role),
    organizationName: actor.activeWorkspaceName,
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
  const existing = await db.query<{
    id: string;
    email: string;
    full_name: string;
    is_active: boolean;
    last_login_at: string | null;
    created_at: string;
  }>('SELECT id, email, full_name, is_active, last_login_at, created_at FROM users WHERE LOWER(email) = $1', [
    email,
  ]);

  if (existing.rows.length > 0) {
    const existingUser = existing.rows[0];
    const alreadyMember = await db.query(
      'SELECT id FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
      [actor.activeWorkspaceId, existingUser.id]
    );
    if (alreadyMember.rows.length > 0) {
      throw new AppError(409, 'MEMBER_EXISTS', 'This user is already a member of this project workspace.');
    }

    await db.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, $3)`,
      [actor.activeWorkspaceId, existingUser.id, input.role]
    );

    await db.query(
      `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, 'WORKSPACE_MEMBER_ADDED', 'users', $4, $5)`,
      [
        actor.activeWorkspaceId,
        actor.id,
        actor.email,
        existingUser.id,
        JSON.stringify({ addedEmail: existingUser.email, assignedRole: input.role }),
      ]
    );

    return {
      id: existingUser.id,
      email: existingUser.email,
      fullName: existingUser.full_name,
      role: input.role,
      organizationName: actor.activeWorkspaceName,
      isActive: existingUser.is_active,
      lastLoginAt: existingUser.last_login_at,
      createdAt: existingUser.created_at,
    };
  }

  const pwHash = await hashPassword(input.password);
  const created = await db.transaction(async (tx) => {
    const res = await tx.query<{
      id: string;
      email: string;
      full_name: string;
      is_active: boolean;
      created_at: string;
    }>(
      `INSERT INTO users (email, password_hash, full_name, role, organization_name, active_workspace_id, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE)
       RETURNING id, email, full_name, is_active, created_at`,
      [
        email,
        pwHash,
        input.fullName.trim(),
        input.role,
        actor.activeWorkspaceName,
        actor.activeWorkspaceId,
      ]
    );
    const u = res.rows[0];

    await tx.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, $3)`,
      [actor.activeWorkspaceId, u.id, input.role]
    );

    await tx.query(
      `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, 'TEAM_USER_CREATED', 'users', $4, $5)`,
      [
        actor.activeWorkspaceId,
        actor.id,
        actor.email,
        u.id,
        JSON.stringify({ createdEmail: u.email, assignedRole: input.role }),
      ]
    );

    return u;
  });

  return {
    id: created.id,
    email: created.email,
    fullName: created.full_name,
    role: input.role,
    organizationName: actor.activeWorkspaceName,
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
  const existing = await db.query<{ id: string; email: string; member_role: string; is_active: boolean }>(
    `SELECT u.id, u.email, wm.role AS member_role, u.is_active
     FROM workspace_members wm
     JOIN users u ON u.id = wm.user_id
     WHERE wm.workspace_id = $1 AND u.id = $2`,
    [actor.activeWorkspaceId, targetUserId]
  );
  const row = existing.rows[0];
  if (!row) throw new AppError(404, 'USER_NOT_FOUND', 'Team member not found in this project workspace.');

  const nextActive = updates.isActive ?? row.is_active;
  const nextRole = updates.role ?? normalizeRole(row.member_role);

  await db.query('UPDATE workspace_members SET role = $1 WHERE workspace_id = $2 AND user_id = $3', [
    nextRole,
    actor.activeWorkspaceId,
    targetUserId,
  ]);
  await db.query('UPDATE users SET is_active = $1 WHERE id = $2', [nextActive, targetUserId]);

  await db.query(
    `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
     VALUES ($1, $2, $3, 'TEAM_USER_UPDATED', 'users', $4, $5)`,
    [
      actor.activeWorkspaceId,
      actor.id,
      actor.email,
      targetUserId,
      JSON.stringify({ targetEmail: row.email, isActive: nextActive, role: nextRole }),
    ]
  );

  return { id: targetUserId, email: row.email, role: nextRole, isActive: nextActive };
}
