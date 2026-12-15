import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { getDb } from '../db/client.js';
import {
  loadAuthUserProfile,
  signSessionToken,
  type AuthUser,
} from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { generateSecureToken } from '../utils/crypto.js';
import { registerAccount, type StarterDevicePayload } from './auth.service.js';

interface PasskeyChallengeClaims {
  typ: 'webauthn_challenge';
  purpose: 'register' | 'authenticate';
  challengeId: string;
  challenge: string;
  rpId: string;
  existingUserId?: string;
  newAccount?: {
    fullName: string;
    email: string;
    workspaceName: string;
    cityId: string;
  };
}

function toBase64Url(buf: Buffer): string {
  return buf.toString('base64url');
}

function fromBase64Url(input: string): Buffer {
  return Buffer.from(input, 'base64url');
}

function challengeHash(challenge: string): string {
  return crypto.createHash('sha256').update(challenge).digest('hex');
}

async function storePasskeyChallenge(params: {
  challengeId: string;
  purpose: 'register' | 'authenticate';
  rpId: string;
  challenge: string;
}) {
  await getDb().query(
    `INSERT INTO passkey_challenges
       (challenge_id, purpose, rp_id, challenge_hash, expires_at)
     VALUES ($1, $2, $3, $4, NOW() + INTERVAL '5 minutes')`,
    [params.challengeId, params.purpose, params.rpId, challengeHash(params.challenge)]
  );
}

async function consumePasskeyChallenge(params: {
  challengeId: string;
  purpose: 'register' | 'authenticate';
  rpId: string;
  challenge: string;
}) {
  const res = await getDb().query(
    `UPDATE passkey_challenges
     SET consumed_at = NOW()
     WHERE challenge_id = $1
       AND purpose = $2
       AND rp_id = $3
       AND challenge_hash = $4
       AND consumed_at IS NULL
       AND expires_at > NOW()
     RETURNING challenge_id`,
    [params.challengeId, params.purpose, params.rpId, challengeHash(params.challenge)]
  );
  if (res.rows.length === 0) {
    throw new AppError(401, 'CHALLENGE_REUSED', 'Passkey challenge expired or already used.');
  }
}

export function extractRpIdFromHost(rawHost: string | undefined): string {
  const cleaned = (rawHost || 'localhost').split(',')[0].trim().split(':')[0].toLowerCase();
  return cleaned || 'localhost';
}

export async function buildPasskeyRegisterOptions(params: {
  rpId: string;
  existingUser?: AuthUser;
  newAccount?: {
    fullName: string;
    email: string;
    workspaceName: string;
    cityId?: string;
  };
}) {
  const db = getDb();
  const challenge = toBase64Url(crypto.randomBytes(32));
  const challengeId = toBase64Url(crypto.randomBytes(32));

  let userHandle: string;
  let userEmail: string;
  let userDisplayName: string;
  let excludeCredentialIds: string[] = [];

  if (params.existingUser) {
    userHandle = toBase64Url(Buffer.from(params.existingUser.id));
    userEmail = params.existingUser.email;
    userDisplayName = params.existingUser.fullName;
    const existingKeys = await db.query<{ credential_id: string }>(
      'SELECT credential_id FROM user_passkeys WHERE user_id = $1',
      [params.existingUser.id]
    );
    excludeCredentialIds = existingKeys.rows.map((r) => r.credential_id);
  } else if (params.newAccount) {
    const email = params.newAccount.email.trim().toLowerCase();
    const exists = await db.query('SELECT id FROM users WHERE LOWER(email) = $1', [email]);
    if (exists.rows.length > 0) {
      throw new AppError(
        409,
        'EMAIL_EXISTS',
        'This email already has an account. Sign in first, or use Passkey Sign In.'
      );
    }
    userHandle = toBase64Url(crypto.randomBytes(16));
    userEmail = email;
    userDisplayName = params.newAccount.fullName.trim();
  } else {
    throw new AppError(400, 'MISSING_ACCOUNT_INFO', 'Provide account details to register a Passkey.');
  }

  const claims: PasskeyChallengeClaims = {
    typ: 'webauthn_challenge',
    purpose: 'register',
    challengeId,
    challenge,
    rpId: params.rpId,
    existingUserId: params.existingUser?.id,
    newAccount: params.newAccount
      ? {
          fullName: params.newAccount.fullName.trim(),
          email: params.newAccount.email.trim().toLowerCase(),
          workspaceName: params.newAccount.workspaceName.trim(),
          cityId: params.newAccount.cityId || 'tacloban',
        }
      : undefined,
  };

  await storePasskeyChallenge({
    challengeId,
    purpose: 'register',
    rpId: params.rpId,
    challenge,
  });
  const challengeToken = jwt.sign(claims, env.JWT_ACCESS_SECRET, { expiresIn: '5m' });

  return {
    challengeToken,
    options: {
      challenge,
      rp: {
        name: 'SinagGrid PH',
        id: params.rpId,
      },
      user: {
        id: userHandle,
        name: userEmail,
        displayName: userDisplayName,
      },
      pubKeyCredParams: [
        { type: 'public-key' as const, alg: -7 }, // ES256 (P-256)
        { type: 'public-key' as const, alg: -257 }, // RS256 (Windows Hello TPM fallback)
      ],
      timeout: 60000,
      attestation: 'none' as const,
      excludeCredentials: excludeCredentialIds.map((id) => ({
        id,
        type: 'public-key' as const,
      })),
      authenticatorSelection: {
        residentKey: 'preferred' as const,
        userVerification: 'preferred' as const,
      },
    },
  };
}

function verifyClientDataAndAuthData(params: {
  clientDataJSON: string;
  authenticatorData: string;
  expectedType: 'webauthn.create' | 'webauthn.get';
  expectedChallenge: string;
  expectedRpId: string;
}): { clientDataBuf: Buffer; authDataBuf: Buffer; signCount: number } {
  const clientDataBuf = fromBase64Url(params.clientDataJSON);
  const authDataBuf = fromBase64Url(params.authenticatorData);

  let parsed: { type?: string; challenge?: string; origin?: string };
  try {
    parsed = JSON.parse(clientDataBuf.toString('utf8')) as {
      type?: string;
      challenge?: string;
      origin?: string;
    };
  } catch {
    throw new AppError(400, 'INVALID_CLIENT_DATA', 'Malformed WebAuthn clientDataJSON.');
  }

  if (parsed.type !== params.expectedType) {
    throw new AppError(401, 'WEBAUTHN_TYPE_MISMATCH', 'Invalid WebAuthn ceremony type.');
  }
  if (parsed.challenge !== params.expectedChallenge) {
    throw new AppError(401, 'WEBAUTHN_CHALLENGE_MISMATCH', 'WebAuthn challenge mismatch.');
  }

  let originHost = '';
  try {
    originHost = new URL(parsed.origin || '').hostname.toLowerCase();
  } catch {
    throw new AppError(401, 'WEBAUTHN_INVALID_ORIGIN', 'Invalid WebAuthn origin.');
  }

  const rp = params.expectedRpId.toLowerCase();
  if (originHost !== rp && !originHost.endsWith(`.${rp}`)) {
    throw new AppError(401, 'WEBAUTHN_ORIGIN_MISMATCH', 'WebAuthn origin does not match RP ID.');
  }

  if (authDataBuf.length < 37) {
    throw new AppError(400, 'INVALID_AUTH_DATA', 'Authenticator data too short.');
  }

  const expectedRpHash = crypto.createHash('sha256').update(rp).digest();
  const actualRpHash = authDataBuf.subarray(0, 32);
  if (!crypto.timingSafeEqual(expectedRpHash, actualRpHash)) {
    throw new AppError(401, 'WEBAUTHN_RP_HASH_MISMATCH', 'RP ID hash verification failed.');
  }

  const flags = authDataBuf[32];
  const userPresent = (flags & 0x01) !== 0;
  if (!userPresent) {
    throw new AppError(401, 'WEBAUTHN_USER_NOT_PRESENT', 'User presence flag missing.');
  }

  const signCount = authDataBuf.readUInt32BE(33);
  return { clientDataBuf, authDataBuf, signCount };
}

export async function verifyPasskeyRegistration(input: {
  challengeToken: string;
  credentialId: string;
  clientDataJSON: string;
  authenticatorData: string;
  publicKeySpki: string;
  algorithm?: number;
  deviceLabel?: string;
}): Promise<{
  user: AuthUser;
  token: string;
  starterDevice?: StarterDevicePayload;
  credentialId: string;
}> {
  let claims: PasskeyChallengeClaims;
  try {
    claims = jwt.verify(input.challengeToken, env.JWT_ACCESS_SECRET) as PasskeyChallengeClaims;
  } catch {
    throw new AppError(401, 'CHALLENGE_EXPIRED', 'Passkey setup timed out. Please try again.');
  }

  if (claims.typ !== 'webauthn_challenge' || claims.purpose !== 'register') {
    throw new AppError(401, 'INVALID_CHALLENGE', 'Invalid Passkey registration token.');
  }

  await consumePasskeyChallenge({
    challengeId: claims.challengeId,
    purpose: 'register',
    rpId: claims.rpId,
    challenge: claims.challenge,
  });

  const { signCount } = verifyClientDataAndAuthData({
    clientDataJSON: input.clientDataJSON,
    authenticatorData: input.authenticatorData,
    expectedType: 'webauthn.create',
    expectedChallenge: claims.challenge,
    expectedRpId: claims.rpId,
  });

  // Validate SPKI public key can be parsed cleanly by Node OpenSSL
  try {
    const spkiDer = fromBase64Url(input.publicKeySpki);
    crypto.createPublicKey({ key: spkiDer, format: 'der', type: 'spki' });
  } catch {
    throw new AppError(400, 'INVALID_PUBLIC_KEY', 'Unsupported or malformed Passkey public key.');
  }

  const db = getDb();
  const dup = await db.query('SELECT id FROM user_passkeys WHERE credential_id = $1', [
    input.credentialId,
  ]);
  if (dup.rows.length > 0) {
    throw new AppError(409, 'PASSKEY_ALREADY_REGISTERED', 'This Passkey is already registered.');
  }

  let user: AuthUser;
  let token: string;
  let starterDevice: StarterDevicePayload | undefined;

  if (claims.existingUserId) {
    const loaded = await loadAuthUserProfile(claims.existingUserId);
    if (!loaded) throw new AppError(401, 'ACCOUNT_INACTIVE', 'Account not active.');
    user = loaded;
    token = signSessionToken(user);
  } else if (claims.newAccount) {
    const reg = await registerAccount({
      fullName: claims.newAccount.fullName,
      email: claims.newAccount.email,
      password: `Pk_${generateSecureToken(20)}!`,
      workspaceName: claims.newAccount.workspaceName,
      cityId: claims.newAccount.cityId,
      emailVerified: true,
    });
    user = reg.user;
    token = reg.token;
    starterDevice = reg.starterDevice;
  } else {
    throw new AppError(400, 'INVALID_CHALLENGE', 'Missing target account in challenge.');
  }

  await db.query(
    `INSERT INTO user_passkeys (user_id, credential_id, public_key_spki, algorithm, sign_count, device_label, last_used_at)
     VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
    [
      user.id,
      input.credentialId,
      input.publicKeySpki,
      input.algorithm ?? -7,
      signCount,
      (input.deviceLabel || 'Biometric Passkey').slice(0, 120),
    ]
  );

  await db.query(
    `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
     VALUES ($1, $2, $3, 'PASSKEY_REGISTERED', 'user_passkeys', $4, $5)`,
    [
      user.activeWorkspaceId,
      user.id,
      user.email,
      input.credentialId.slice(0, 48),
      JSON.stringify({ algorithm: input.algorithm ?? -7, rpId: claims.rpId }),
    ]
  );

  return { user, token, starterDevice, credentialId: input.credentialId };
}

export async function buildPasskeyLoginOptions(params: {
  rpId: string;
  email?: string;
  knownCredentialIds?: string[];
}) {
  const db = getDb();
  const challenge = toBase64Url(crypto.randomBytes(32));
  const challengeId = toBase64Url(crypto.randomBytes(32));
  const credIds = new Set<string>(params.knownCredentialIds?.filter(Boolean) ?? []);

  if (params.email && params.email.trim()) {
    const res = await db.query<{ credential_id: string }>(
      `SELECT pk.credential_id
       FROM user_passkeys pk
       JOIN users u ON u.id = pk.user_id
       WHERE LOWER(u.email) = $1 AND u.is_active = TRUE`,
      [params.email.trim().toLowerCase()]
    );
    for (const r of res.rows) credIds.add(r.credential_id);
  }

  const claims: PasskeyChallengeClaims = {
    typ: 'webauthn_challenge',
    purpose: 'authenticate',
    challengeId,
    challenge,
    rpId: params.rpId,
  };
  await storePasskeyChallenge({
    challengeId,
    purpose: 'authenticate',
    rpId: params.rpId,
    challenge,
  });
  const challengeToken = jwt.sign(claims, env.JWT_ACCESS_SECRET, { expiresIn: '5m' });

  return {
    challengeToken,
    options: {
      challenge,
      rpId: params.rpId,
      timeout: 60000,
      userVerification: 'preferred' as const,
      allowCredentials: Array.from(credIds).map((id) => ({
        id,
        type: 'public-key' as const,
      })),
    },
  };
}

export async function verifyPasskeyAuthentication(input: {
  challengeToken: string;
  credentialId: string;
  clientDataJSON: string;
  authenticatorData: string;
  signature: string;
}): Promise<{ user: AuthUser; token: string }> {
  let claims: PasskeyChallengeClaims;
  try {
    claims = jwt.verify(input.challengeToken, env.JWT_ACCESS_SECRET) as PasskeyChallengeClaims;
  } catch {
    throw new AppError(401, 'CHALLENGE_EXPIRED', 'Passkey sign-in timed out. Please try again.');
  }

  if (claims.typ !== 'webauthn_challenge' || claims.purpose !== 'authenticate') {
    throw new AppError(401, 'INVALID_CHALLENGE', 'Invalid Passkey sign-in token.');
  }

  await consumePasskeyChallenge({
    challengeId: claims.challengeId,
    purpose: 'authenticate',
    rpId: claims.rpId,
    challenge: claims.challenge,
  });

  const db = getDb();
  const keyRes = await db.query<{
    id: string;
    user_id: string;
    public_key_spki: string;
    sign_count: string;
    is_active: boolean;
  }>(
    `SELECT pk.id, pk.user_id, pk.public_key_spki, pk.sign_count::text AS sign_count, u.is_active
     FROM user_passkeys pk
     JOIN users u ON u.id = pk.user_id
     WHERE pk.credential_id = $1`,
    [input.credentialId]
  );

  const row = keyRes.rows[0];
  if (!row) {
    throw new AppError(
      404,
      'PASSKEY_NOT_FOUND',
      'No SinagGrid Passkey found for this credential. Create a Passkey first.'
    );
  }
  if (!row.is_active) {
    throw new AppError(403, 'ACCOUNT_SUSPENDED', 'This account has been suspended.');
  }

  const { clientDataBuf, authDataBuf, signCount } = verifyClientDataAndAuthData({
    clientDataJSON: input.clientDataJSON,
    authenticatorData: input.authenticatorData,
    expectedType: 'webauthn.get',
    expectedChallenge: claims.challenge,
    expectedRpId: claims.rpId,
  });

  const clientDataHash = crypto.createHash('sha256').update(clientDataBuf).digest();
  const signedPayload = Buffer.concat([authDataBuf, clientDataHash]);
  const publicKey = crypto.createPublicKey({
    key: fromBase64Url(row.public_key_spki),
    format: 'der',
    type: 'spki',
  });
  const sigBuf = fromBase64Url(input.signature);

  const validSignature = crypto.verify('sha256', signedPayload, publicKey, sigBuf);
  if (!validSignature) {
    throw new AppError(401, 'INVALID_PASSKEY_SIGNATURE', 'Cryptographic Passkey signature invalid.');
  }

  const prevCount = Number(row.sign_count || 0);
  const nextCount = signCount > prevCount ? signCount : prevCount;

  await db.query(
    'UPDATE user_passkeys SET sign_count = $1, last_used_at = NOW() WHERE id = $2',
    [nextCount, row.id]
  );
  await db.query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [row.user_id]);

  const user = await loadAuthUserProfile(row.user_id);
  if (!user) throw new AppError(401, 'ACCOUNT_INACTIVE', 'Account is not active.');

  await db.query(
    `INSERT INTO audit_logs (workspace_id, actor_id, actor_email, action, entity_type, entity_id, details)
     VALUES ($1, $2, $3, 'USER_PASSKEY_LOGIN', 'user_passkeys', $4, $5)`,
    [
      user.activeWorkspaceId,
      user.id,
      user.email,
      input.credentialId.slice(0, 48),
      JSON.stringify({ rpId: claims.rpId, workspace: user.activeWorkspaceName }),
    ]
  );

  return { user, token: signSessionToken(user) };
}
