import { apiRequest, type AuthUser, type StarterDevicePayload } from './api';

const PASSKEY_STORAGE_KEY = 'sinaggrid_passkey_ids_v1';

function bufferToBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUint8Array(base64url: string): Uint8Array {
  const padded = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function isPasskeySupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.credentials !== 'undefined'
  );
}

export function getRememberedPasskeyIds(): string[] {
  try {
    const raw = localStorage.getItem(PASSKEY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function rememberPasskeyId(credentialId: string): void {
  try {
    const existing = new Set(getRememberedPasskeyIds());
    existing.add(credentialId);
    localStorage.setItem(PASSKEY_STORAGE_KEY, JSON.stringify(Array.from(existing).slice(-10)));
  } catch {
    // ignore storage errors
  }
}

function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Device Passkey';
  const ua = navigator.userAgent;
  if (/Windows/i.test(ua)) return 'Windows Hello Passkey';
  if (/Android/i.test(ua)) return 'Android Biometric Passkey';
  if (/iPhone|iPad/i.test(ua)) return 'Apple Face ID / Touch ID';
  if (/Mac/i.test(ua)) return 'Mac Touch ID Passkey';
  return 'Browser Biometric Passkey';
}

interface RawRegOptionsResponse {
  challengeToken: string;
  options: {
    challenge: string;
    rp: { name: string; id: string };
    user: { id: string; name: string; displayName: string };
    pubKeyCredParams: Array<{ type: 'public-key'; alg: number }>;
    timeout: number;
    attestation: AttestationConveyancePreference;
    excludeCredentials: Array<{ id: string; type: 'public-key' }>;
    authenticatorSelection: AuthenticatorSelectionCriteria;
  };
}

export async function registerPasskeyCredential(newAccount?: {
  fullName: string;
  email: string;
  workspaceName: string;
  cityId?: string;
}): Promise<{ user: AuthUser; starterDevice?: StarterDevicePayload }> {
  if (!isPasskeySupported()) {
    throw new Error('Passkeys are not supported on this browser. Please use Chrome, Edge, or Safari.');
  }

  const { challengeToken, options } = await apiRequest<RawRegOptionsResponse>(
    '/auth/passkey/register-options',
    {
      method: 'POST',
      body: JSON.stringify(newAccount ?? {}),
    }
  );

  const publicKey: PublicKeyCredentialCreationOptions = {
    challenge: base64UrlToUint8Array(options.challenge) as BufferSource,
    rp: options.rp,
    user: {
      id: base64UrlToUint8Array(options.user.id) as BufferSource,
      name: options.user.name,
      displayName: options.user.displayName,
    },
    pubKeyCredParams: options.pubKeyCredParams,
    timeout: options.timeout,
    attestation: options.attestation,
    excludeCredentials: options.excludeCredentials.map((c) => ({
      id: base64UrlToUint8Array(c.id) as BufferSource,
      type: c.type,
    })),
    authenticatorSelection: options.authenticatorSelection,
  };

  const cred = (await navigator.credentials.create({ publicKey })) as PublicKeyCredential | null;
  if (!cred) {
    throw new Error('Passkey creation was cancelled.');
  }

  const attResp = cred.response as AuthenticatorAttestationResponse & {
    getPublicKey?: () => ArrayBuffer | null;
    getAuthenticatorData?: () => ArrayBuffer;
    getPublicKeyAlgorithm?: () => number;
  };

  const spkiBuf = attResp.getPublicKey?.();
  const authDataBuf = attResp.getAuthenticatorData?.();
  if (!spkiBuf || !authDataBuf) {
    throw new Error('This browser version does not expose WebAuthn SPKI keys. Please update Chrome/Edge/Safari.');
  }

  const credentialId = bufferToBase64Url(cred.rawId);
  const verified = await apiRequest<{
    user: AuthUser;
    starterDevice?: StarterDevicePayload;
    credentialId: string;
  }>('/auth/passkey/register-verify', {
    method: 'POST',
    body: JSON.stringify({
      challengeToken,
      credentialId,
      clientDataJSON: bufferToBase64Url(attResp.clientDataJSON),
      authenticatorData: bufferToBase64Url(authDataBuf),
      publicKeySpki: bufferToBase64Url(spkiBuf),
      algorithm: attResp.getPublicKeyAlgorithm?.() ?? -7,
      deviceLabel: detectDeviceLabel(),
    }),
  });

  rememberPasskeyId(credentialId);
  return { user: verified.user, starterDevice: verified.starterDevice };
}

interface RawLoginOptionsResponse {
  challengeToken: string;
  options: {
    challenge: string;
    rpId: string;
    timeout: number;
    userVerification: UserVerificationRequirement;
    allowCredentials: Array<{ id: string; type: 'public-key' }>;
  };
}

export async function signInWithPasskey(email?: string): Promise<AuthUser> {
  if (!isPasskeySupported()) {
    throw new Error('Passkeys are not supported on this browser.');
  }

  const knownCredentialIds = getRememberedPasskeyIds();
  const { challengeToken, options } = await apiRequest<RawLoginOptionsResponse>(
    '/auth/passkey/login-options',
    {
      method: 'POST',
      body: JSON.stringify({
        email: email && email.includes('@') ? email.trim() : undefined,
        knownCredentialIds,
      }),
    }
  );

  const publicKey: PublicKeyCredentialRequestOptions = {
    challenge: base64UrlToUint8Array(options.challenge) as BufferSource,
    rpId: options.rpId,
    timeout: options.timeout,
    userVerification: options.userVerification,
    ...(options.allowCredentials.length > 0
      ? {
          allowCredentials: options.allowCredentials.map((c) => ({
            id: base64UrlToUint8Array(c.id) as BufferSource,
            type: c.type,
          })),
        }
      : {}),
  };

  const cred = (await navigator.credentials.get({ publicKey })) as PublicKeyCredential | null;
  if (!cred) {
    throw new Error('Passkey sign-in was cancelled.');
  }

  const assertResp = cred.response as AuthenticatorAssertionResponse;
  const credentialId = bufferToBase64Url(cred.rawId);

  const res = await apiRequest<{ user: AuthUser }>('/auth/passkey/login-verify', {
    method: 'POST',
    body: JSON.stringify({
      challengeToken,
      credentialId,
      clientDataJSON: bufferToBase64Url(assertResp.clientDataJSON),
      authenticatorData: bufferToBase64Url(assertResp.authenticatorData),
      signature: bufferToBase64Url(assertResp.signature),
    }),
  });

  rememberPasskeyId(credentialId);
  return res.user;
}
