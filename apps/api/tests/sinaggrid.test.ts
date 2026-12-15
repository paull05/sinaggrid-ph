import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createDatabaseClient, setDb, type DatabaseClient } from '../src/db/client.js';
import { runMigrations } from '../src/db/migrate.js';
import { DEMO_DEVICE_API_KEY, DEMO_DEVICE_CODE, seedDatabase } from '../src/db/seed.js';
import { loginOrRegisterWithGoogle } from '../src/services/auth.service.js';

describe('SinagGrid PH — ESP32 Telemetry Auth, Priority Load-Shedding & Offline Sync', () => {
  let db: DatabaseClient;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    db = createDatabaseClient('pglite://memory');
    setDb(db);
    await runMigrations(db);
    await seedDatabase(db);
    app = createApp();
  });

  afterAll(async () => {
    await db.close();
  });

  it('rejects unauthenticated ESP32 telemetry with 401 and accepts valid device API key', async () => {
    const bad = await request(app)
      .post('/api/v1/iot/telemetry')
      .set('x-device-code', DEMO_DEVICE_CODE)
      .set('x-device-key', 'wrong_key')
      .send({
        solarVoltageV: 5.5,
        solarCurrentA: 0.8,
        loadVoltageV: 5.0,
        loadCurrentA: 0.5,
        batteryVoltageV: 4.0,
        batterySocPct: 82,
        tempCelsius: 33,
      });
    expect(bad.status).toBe(401);

    const ok = await request(app)
      .post('/api/v1/iot/telemetry')
      .set('x-device-code', DEMO_DEVICE_CODE)
      .set('x-device-key', DEMO_DEVICE_API_KEY)
      .send({
        solarVoltageV: 5.8,
        solarCurrentA: 0.9,
        loadVoltageV: 5.0,
        loadCurrentA: 0.6,
        batteryVoltageV: 4.1,
        batterySocPct: 86,
        tempCelsius: 33.5,
        ldrLightPct: 90,
      });
    expect(ok.status).toBe(201);
    expect(ok.body.data.operatingMode).toBe('SOLAR_SURPLUS');

    const dashboard = await request(app)
      .get('/api/v1/iot/dashboard')
      .set('x-device-code', DEMO_DEVICE_CODE)
      .set('x-device-key', DEMO_DEVICE_API_KEY);
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.data.device.deviceCode).toBe(DEMO_DEVICE_CODE);
  });

  it('automatically sheds Tier 3 (<65%) and Tier 2 (<40%) during brownout while keeping Tier 1 Critical ON', async () => {
    const brownout = await request(app)
      .post('/api/v1/iot/telemetry')
      .set('x-device-code', DEMO_DEVICE_CODE)
      .set('x-device-key', DEMO_DEVICE_API_KEY)
      .send({
        solarVoltageV: 1.1,
        solarCurrentA: 0.04,
        loadVoltageV: 4.95,
        loadCurrentA: 0.25,
        batteryVoltageV: 3.55,
        batterySocPct: 32,
        tempCelsius: 30,
        ldrLightPct: 10,
      });
    expect(brownout.status).toBe(201);
    expect(brownout.body.data.operatingMode).toBe('BROWNOUT_CRITICAL');

    const zones = brownout.body.data.zones as Array<{ priorityTier: number; desiredState: boolean }>;
    expect(zones.find((z) => z.priorityTier === 1)?.desiredState).toBe(true);
    expect(zones.find((z) => z.priorityTier === 2)?.desiredState).toBe(false);
    expect(zones.find((z) => z.priorityTier === 3)?.desiredState).toBe(false);

    // Hysteresis test: at 45% SoC (above 40% shed but below 50% restore), Tier 2 must stay OFF!
    const hysteresis = await request(app)
      .post('/api/v1/iot/telemetry')
      .set('x-device-code', DEMO_DEVICE_CODE)
      .set('x-device-key', DEMO_DEVICE_API_KEY)
      .send({
        solarVoltageV: 4.2,
        solarCurrentA: 0.4,
        loadVoltageV: 5.0,
        loadCurrentA: 0.25,
        batteryVoltageV: 3.72,
        batterySocPct: 45,
        tempCelsius: 31,
      });
    const hZones = hysteresis.body.data.zones as Array<{ priorityTier: number; desiredState: boolean }>;
    expect(hZones.find((z) => z.priorityTier === 2)?.desiredState).toBe(false);
  });

  it('syncs buffered LittleFS offline readings cleanly via /iot/sync-batch', async () => {
    const batchRes = await request(app)
      .post('/api/v1/iot/sync-batch')
      .set('x-device-code', DEMO_DEVICE_CODE)
      .set('x-device-key', DEMO_DEVICE_API_KEY)
      .send({
        readings: [
          { solarVoltageV: 5.1, solarCurrentA: 0.6, loadVoltageV: 5.0, loadCurrentA: 0.4, batteryVoltageV: 3.9, batterySocPct: 76, tempCelsius: 32 },
          { solarVoltageV: 5.4, solarCurrentA: 0.7, loadVoltageV: 5.0, loadCurrentA: 0.4, batteryVoltageV: 3.95, batterySocPct: 79, tempCelsius: 32.5 },
        ],
      });
    expect(batchRes.status).toBe(201);
    expect(batchRes.body.data.syncedCount).toBe(2);
  });

  it('evaluates Philippine Typhoon Weather Intelligence and proactively syncs Storm Reserve policy to DB & ESP32', async () => {
    const citiesRes = await request(app).get('/api/v1/weather/cities');
    expect(citiesRes.status).toBe(200);
    expect(citiesRes.body.data.length).toBeGreaterThanOrEqual(8);

    const operatorAgent = request.agent(app);
    const loginRes = await operatorAgent
      .post('/api/v1/auth/login')
      .send({ email: 'operator@sinaggrid.ph', password: 'Operator@2026!' });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.user.role).toBe('OPERATOR');

    const stormForecast = await operatorAgent.get('/api/v1/weather?city=manila&simulateTyphoon=true');
    expect(stormForecast.status).toBe(200);
    expect(stormForecast.body.data.source).toBe('typhoon-simulation');
    expect(stormForecast.body.data.next12h.hourly).toHaveLength(12);
    expect(stormForecast.body.data.assessment.riskLevel).toBe('STORM_ALERT');
    expect(stormForecast.body.data.assessment.stormReserveRecommended).toBe(true);
    expect(stormForecast.body.data.assessment.recommendedTier2ShedPct).toBe(55);
    expect(stormForecast.body.data.assessment.recommendedTier3ShedPct).toBe(80);

    const applyRes = await operatorAgent
      .post(`/api/v1/devices/${DEMO_DEVICE_CODE}/apply-weather-policy`)
      .send({ city: 'bulacan', simulateTyphoon: true });
    expect(applyRes.status).toBe(200);
    expect(applyRes.body.data.applied).toBe(true);

    const dashRes = await operatorAgent.get(`/api/v1/dashboard?device=${DEMO_DEVICE_CODE}`);
    expect(dashRes.status).toBe(200);
    expect(Number(dashRes.body.data.device.reserveSocPct)).toBe(25);

    const zones = dashRes.body.data.zones as Array<{
      channelNum: number;
      shedBelowSocPct: number;
      manualOverride: boolean;
    }>;
    expect(Number(zones.find((z) => z.channelNum === 1)?.shedBelowSocPct)).toBe(55);
    expect(Number(zones.find((z) => z.channelNum === 2)?.shedBelowSocPct)).toBe(80);
    expect(zones.find((z) => z.channelNum === 1)?.manualOverride).toBe(false);

    const alerts = dashRes.body.data.alerts as Array<{ alert_type: string }>;
    expect(alerts.some((a) => a.alert_type === 'TYPHOON_RESERVE_ACTIVATED')).toBe(true);

    const commands = dashRes.body.data.recentCommands as Array<{ command_type: string; status: string }>;
    expect(commands.some((c) => c.command_type === 'WEATHER_POLICY_SYNC' && c.status === 'PENDING')).toBe(true);
  });

  it('enforces Enterprise RBAC (401/403), provisions new ESP32 sites with key rotation, and signs Executive ESG Reports', async () => {
    // 1. Unauthenticated dashboard access must return 401
    const unauth = await request(app).get('/api/v1/dashboard');
    expect(unauth.status).toBe(401);

    // 2. VIEWER can read fleet & Executive ESG Report, but gets 403 on relay writes & admin routes
    const viewer = request.agent(app);
    const vLogin = await viewer
      .post('/api/v1/auth/login')
      .send({ email: 'viewer@sinaggrid.ph', password: 'Viewer@2026!' });
    expect(vLogin.status).toBe(200);

    const fleetRes = await viewer.get('/api/v1/fleet');
    expect(fleetRes.status).toBe(200);
    expect(fleetRes.body.data.sites.length).toBeGreaterThanOrEqual(2);

    const reportRes = await viewer.get(`/api/v1/devices/${DEMO_DEVICE_CODE}/executive-report`);
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.data.integritySha256).toHaveLength(64);
    expect(reportRes.body.data.esgAndFinancial.co2AvoidedKg).toBeGreaterThan(0);

    const viewerWrite = await viewer
      .patch(`/api/v1/devices/${DEMO_DEVICE_CODE}/zones/1`)
      .send({ currentState: false, manualOverride: true });
    expect(viewerWrite.status).toBe(403);

    // 3. OPERATOR gets 403 on ADMIN-only site provisioning & audit logs
    const operator = request.agent(app);
    await operator
      .post('/api/v1/auth/login')
      .send({ email: 'operator@sinaggrid.ph', password: 'Operator@2026!' });
    const opAudit = await operator.get('/api/v1/admin/audit-logs');
    expect(opAudit.status).toBe(403);

    // 4. ADMIN provisions a new commercial site, tests one-time ESP32 key, rotates key, and verifies audit trail
    const admin = request.agent(app);
    const aLogin = await admin
      .post('/api/v1/auth/login')
      .send({ email: 'admin@sinaggrid.ph', password: 'Admin@2026!' });
    expect(aLogin.status).toBe(200);

    const provRes = await admin.post('/api/v1/fleet/devices').send({
      houseName: 'BGC Corporate Solar Tower',
      locationLabel: 'Taguig · 10 kWh LiFePO4 Node',
      cityId: 'manila',
      siteTier: 'ENTERPRISE',
      batteryCapacityWh: 10000,
      utilityRatePhp: 13.5,
    });
    expect(provRes.status).toBe(201);
    const { deviceCode, oneTimeApiKey } = provRes.body.data as {
      deviceCode: string;
      oneTimeApiKey: string;
    };
    expect(oneTimeApiKey.startsWith('sg_live_')).toBe(true);

    // New ESP32 key authenticates telemetry immediately
    const newDevTel = await request(app)
      .post('/api/v1/iot/telemetry')
      .set('x-device-code', deviceCode)
      .set('x-device-key', oneTimeApiKey)
      .send({
        solarVoltageV: 49.5,
        solarCurrentA: 15.0,
        loadVoltageV: 48.0,
        loadCurrentA: 9.0,
        batteryVoltageV: 53.0,
        batterySocPct: 85,
        tempCelsius: 32,
      });
    expect(newDevTel.status).toBe(201);

    // Rotate key -> old key rejected with 401, new key succeeds with 201
    const rotRes = await admin.post(`/api/v1/fleet/devices/${deviceCode}/rotate-key`);
    expect(rotRes.status).toBe(200);
    const rotatedKey = rotRes.body.data.oneTimeApiKey as string;

    const oldKeyFail = await request(app)
      .post('/api/v1/iot/telemetry')
      .set('x-device-code', deviceCode)
      .set('x-device-key', oneTimeApiKey)
      .send({
        solarVoltageV: 49.5,
        solarCurrentA: 15.0,
        loadVoltageV: 48.0,
        loadCurrentA: 9.0,
        batteryVoltageV: 53.0,
        batterySocPct: 85,
        tempCelsius: 32,
      });
    expect(oldKeyFail.status).toBe(401);

    const newKeyOk = await request(app)
      .post('/api/v1/iot/telemetry')
      .set('x-device-code', deviceCode)
      .set('x-device-key', rotatedKey)
      .send({
        solarVoltageV: 49.5,
        solarCurrentA: 15.0,
        loadVoltageV: 48.0,
        loadCurrentA: 9.0,
        batteryVoltageV: 53.0,
        batterySocPct: 85,
        tempCelsius: 32,
      });
    expect(newKeyOk.status).toBe(201);

    const auditRes = await admin.get('/api/v1/admin/audit-logs?limit=40');
    expect(auditRes.status).toBe(200);
    const actions = (auditRes.body.data as Array<{ action: string }>).map((a) => a.action);
    expect(actions).toContain('DEVICE_PROVISIONED');
    expect(actions).toContain('DEVICE_API_KEY_ROTATED');
    expect(actions).toContain('EXECUTIVE_REPORT_GENERATED');
  });

  it('supports real account Sign Up, 1-account multi-project workspaces, and strict cross-workspace isolation', async () => {
    const founder = request.agent(app);

    // 1. Register a brand-new user + isolated Project #1
    const regRes = await founder.post('/api/v1/auth/register').send({
      fullName: 'Paul Founder',
      email: 'paul.founder@leytegrid.ph',
      password: 'StrongPassword@2026!',
      workspaceName: 'Leyte Home Solar Project',
      cityId: 'tacloban',
    });
    expect(regRes.status).toBe(201);
    const { verificationRequired, email: registeredEmail, starterDevice: dev1 } =
      regRes.body.data as {
      verificationRequired: boolean;
      email: string;
      starterDevice: { deviceCode: string; oneTimeApiKey: string };
    };
    expect(verificationRequired).toBe(true);
    expect(registeredEmail).toBe('paul.founder@leytegrid.ph');
    expect(dev1.oneTimeApiKey.startsWith('sg_live_')).toBe(true);

    const unverifiedLogin = await founder.post('/api/v1/auth/login').send({
      email: registeredEmail,
      password: 'StrongPassword@2026!',
    });
    expect(unverifiedLogin.status).toBe(403);
    expect(unverifiedLogin.body.error.code).toBe('EMAIL_NOT_VERIFIED');

    const googleVerified = await loginOrRegisterWithGoogle({
      googleSub: 'google-sub-founder-leyte',
      email: registeredEmail,
      fullName: 'Paul Founder',
      avatarUrl: null,
    });
    expect(googleVerified.isNewUser).toBe(false);
    expect(googleVerified.user.emailVerified).toBe(true);

    const verifiedLogin = await founder.post('/api/v1/auth/login').send({
      email: registeredEmail,
      password: 'StrongPassword@2026!',
    });
    expect(verifiedLogin.status).toBe(200);
    const u1 = verifiedLogin.body.data.user as {
      activeWorkspaceId: string;
      role: string;
      workspaces: Array<{ id: string; name: string }>;
    };
    expect(u1.role).toBe('ADMIN');
    expect(u1.workspaces).toHaveLength(1);

    // 2. Strict isolation: founder CANNOT read or mutate Demo workspace's SG-HOUSE-01!
    const crossRead = await founder.get(`/api/v1/dashboard?device=${DEMO_DEVICE_CODE}`);
    expect(crossRead.status).toBe(403);

    const crossWrite = await founder
      .patch(`/api/v1/devices/${DEMO_DEVICE_CODE}/zones/1`)
      .send({ currentState: false, manualOverride: true });
    expect(crossWrite.status).toBe(403);

    // Founder's own fleet only contains Project #1's device
    const fleet1 = await founder.get('/api/v1/fleet');
    expect(fleet1.status).toBe(200);
    expect(fleet1.body.data.sites).toHaveLength(1);
    expect(fleet1.body.data.sites[0].deviceCode).toBe(dev1.deviceCode);

    // 3. Same account creates isolated Project #2 under the same login
    const ws2Res = await founder.post('/api/v1/workspaces').send({
      name: 'Ormoc Farm Microgrid',
      description: 'Client commercial farm backup',
      cityId: 'ormoc',
      planTier: 'PRO_FLEET',
    });
    expect(ws2Res.status).toBe(201);
    const { user: u2, starterDevice: dev2 } = ws2Res.body.data as {
      user: { activeWorkspaceId: string; workspaces: Array<{ id: string; name: string }> };
      starterDevice: { deviceCode: string; oneTimeApiKey: string };
    };
    expect(u2.workspaces).toHaveLength(2);
    expect(dev2.deviceCode).not.toBe(dev1.deviceCode);

    // While active in Project #2, Project #1's device is strictly isolated (403)
    const crossBetweenOwnProjects = await founder.get(`/api/v1/dashboard?device=${dev1.deviceCode}`);
    expect(crossBetweenOwnProjects.status).toBe(403);

    // Switch back to Project #1 -> Project #1 dashboard loads cleanly again!
    const switchRes = await founder.post(`/api/v1/workspaces/${u1.activeWorkspaceId}/switch`);
    expect(switchRes.status).toBe(200);
    expect(switchRes.body.data.user.activeWorkspaceId).toBe(u1.activeWorkspaceId);

    const backToProj1 = await founder.get(`/api/v1/dashboard?device=${dev1.deviceCode}`);
    expect(backToProj1.status).toBe(200);
    expect(backToProj1.body.data.device.deviceCode).toBe(dev1.deviceCode);
  });

  it('exposes Google OAuth provider metadata and provisions isolated workspaces for Google users cleanly', async () => {
    const prov = await request(app).get('/api/v1/auth/providers');
    expect(prov.status).toBe(200);
    expect(typeof prov.body.data.googleEnabled).toBe('boolean');
    expect(String(prov.body.data.callbackUrl)).toContain('/api/v1/auth/google/callback');

    const first = await loginOrRegisterWithGoogle({
      googleSub: 'google-sub-leyte-998877',
      email: 'paul.google@gmail.com',
      fullName: 'John Paul',
      avatarUrl: 'https://lh3.googleusercontent.com/demo-avatar',
    });
    expect(first.isNewUser).toBe(true);
    expect(first.user.authProvider).toBe('GOOGLE');
    expect(first.user.emailVerified).toBe(true);
    expect(first.user.workspaces).toHaveLength(1);
    expect(first.starterDevice?.oneTimeApiKey.startsWith('sg_live_')).toBe(true);

    const second = await loginOrRegisterWithGoogle({
      googleSub: 'google-sub-leyte-998877',
      email: 'paul.google@gmail.com',
      fullName: 'John Paul',
      avatarUrl: 'https://lh3.googleusercontent.com/demo-avatar',
    });
    expect(second.isNewUser).toBe(false);
    expect(second.user.id).toBe(first.user.id);
    expect(second.user.activeWorkspaceId).toBe(first.user.activeWorkspaceId);
    expect(second.user.emailVerified).toBe(true);
    expect(second.user.workspaces).toHaveLength(1);
  });

  it('verifies W3C WebAuthn Passkey ECDSA P-256 registration, biometric login, and rejects forged signatures', async () => {
    const pkAgent = request.agent(app);

    // 1. Request Passkey registration options for a brand-new passwordless user
    const regOptRes = await pkAgent
      .post('/api/v1/auth/passkey/register-options')
      .set('Origin', 'http://localhost:5174')
      .send({
        fullName: 'Paul Passkey',
        email: 'paul.passkey@leyte.ph',
        workspaceName: 'Tacloban Biometric Solar',
        cityId: 'tacloban',
      });
    expect(regOptRes.status).toBe(200);
    const { challengeToken: regToken, options: regOpts } = regOptRes.body.data as {
      challengeToken: string;
      options: { challenge: string; rp: { id: string } };
    };
    expect(regOpts.rp.id).toBe('localhost');

    // Generate a genuine hardware-equivalent ECDSA P-256 keypair
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
      namedCurve: 'prime256v1',
    });
    const spkiDer = publicKey.export({ type: 'spki', format: 'der' }) as Buffer;
    const credentialId = crypto.randomBytes(24).toString('base64url');

    // Construct valid WebAuthn authenticatorData (32-byte rpIdHash + 1-byte UP|UV flags + 4-byte signCount)
    const rpIdHash = crypto.createHash('sha256').update('localhost').digest();
    const flags = Buffer.from([0x05]); // UP (0x01) + UV (0x04)
    const signCount = Buffer.alloc(4);
    signCount.writeUInt32BE(1, 0);
    const authData = Buffer.concat([rpIdHash, flags, signCount]);

    const regClientData = Buffer.from(
      JSON.stringify({
        type: 'webauthn.create',
        challenge: regOpts.challenge,
        origin: 'http://localhost:5174',
      })
    );

    const regVerifyRes = await pkAgent.post('/api/v1/auth/passkey/register-verify').send({
      challengeToken: regToken,
      credentialId,
      clientDataJSON: regClientData.toString('base64url'),
      authenticatorData: authData.toString('base64url'),
      publicKeySpki: spkiDer.toString('base64url'),
      algorithm: -7,
      deviceLabel: 'Windows Hello Test Authenticator',
    });
    expect(regVerifyRes.status).toBe(201);
    expect(regVerifyRes.body.data.user.email).toBe('paul.passkey@leyte.ph');
    expect(regVerifyRes.body.data.starterDevice.oneTimeApiKey.startsWith('sg_live_')).toBe(true);

    // 2. Authenticate on a fresh session using cryptographic ECDSA P-256 signature
    const loginAgent = request.agent(app);
    const loginOptRes = await loginAgent
      .post('/api/v1/auth/passkey/login-options')
      .set('Origin', 'http://localhost:5174')
      .send({ knownCredentialIds: [credentialId] });
    expect(loginOptRes.status).toBe(200);
    const { challengeToken: authToken, options: authOpts } = loginOptRes.body.data as {
      challengeToken: string;
      options: { challenge: string };
    };

    const getClientData = Buffer.from(
      JSON.stringify({
        type: 'webauthn.get',
        challenge: authOpts.challenge,
        origin: 'http://localhost:5174',
      })
    );
    const signCount2 = Buffer.alloc(4);
    signCount2.writeUInt32BE(2, 0);
    const getAuthData = Buffer.concat([rpIdHash, flags, signCount2]);
    const clientDataHash = crypto.createHash('sha256').update(getClientData).digest();
    const signature = crypto.sign('sha256', Buffer.concat([getAuthData, clientDataHash]), privateKey);

    // Forged signature MUST be rejected with 401
    const forgedSig = Buffer.from(signature);
    forgedSig[forgedSig.length - 1] ^= 0xff;
    const forgedRes = await loginAgent.post('/api/v1/auth/passkey/login-verify').send({
      challengeToken: authToken,
      credentialId,
      clientDataJSON: getClientData.toString('base64url'),
      authenticatorData: getAuthData.toString('base64url'),
      signature: forgedSig.toString('base64url'),
    });
    expect(forgedRes.status).toBe(401);

    // A fresh challenge is required after the failed attempt because challenges are single-use.
    const freshLoginOptRes = await loginAgent
      .post('/api/v1/auth/passkey/login-options')
      .set('Origin', 'http://localhost:5174')
      .send({ knownCredentialIds: [credentialId] });
    expect(freshLoginOptRes.status).toBe(200);
    const { challengeToken: freshAuthToken, options: freshAuthOpts } =
      freshLoginOptRes.body.data as {
        challengeToken: string;
        options: { challenge: string };
      };

    const freshClientData = Buffer.from(
      JSON.stringify({
        type: 'webauthn.get',
        challenge: freshAuthOpts.challenge,
        origin: 'http://localhost:5174',
      })
    );
    const freshClientDataHash = crypto.createHash('sha256').update(freshClientData).digest();
    const freshSignature = crypto.sign(
      'sha256',
      Buffer.concat([getAuthData, freshClientDataHash]),
      privateKey
    );

    // Real cryptographic signature succeeds with 200 + active session cookie!
    const okLoginRes = await loginAgent.post('/api/v1/auth/passkey/login-verify').send({
      challengeToken: freshAuthToken,
      credentialId,
      clientDataJSON: freshClientData.toString('base64url'),
      authenticatorData: getAuthData.toString('base64url'),
      signature: freshSignature.toString('base64url'),
    });
    expect(okLoginRes.status).toBe(200);
    expect(okLoginRes.body.data.user.email).toBe('paul.passkey@leyte.ph');

    const meRes = await loginAgent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('paul.passkey@leyte.ph');

    const replayRes = await loginAgent.post('/api/v1/auth/passkey/login-verify').send({
      challengeToken: freshAuthToken,
      credentialId,
      clientDataJSON: freshClientData.toString('base64url'),
      authenticatorData: getAuthData.toString('base64url'),
      signature: freshSignature.toString('base64url'),
    });
    expect(replayRes.status).toBe(401);
    expect(replayRes.body.error.code).toBe('CHALLENGE_REUSED');

    const logoutRes = await loginAgent.post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(200);
    const revokedMeRes = await loginAgent.get('/api/v1/auth/me');
    expect(revokedMeRes.status).toBe(401);
  });

  it('supports interactive custom telemetry simulation with RBAC enforcement and returns device cityId', async () => {
    const viewer = request.agent(app);
    await viewer
      .post('/api/v1/auth/login')
      .send({ email: 'viewer@sinaggrid.ph', password: 'Viewer@2026!' });
    const viewerSim = await viewer
      .post(`/api/v1/devices/${DEMO_DEVICE_CODE}/simulate-custom`)
      .send({ batterySocPct: 30, solarPowerW: 0.5, tempCelsius: 31, ldrLightPct: 15 });
    expect(viewerSim.status).toBe(403);

    const operator = request.agent(app);
    await operator
      .post('/api/v1/auth/login')
      .send({ email: 'operator@sinaggrid.ph', password: 'Operator@2026!' });

    const customRes = await operator
      .post(`/api/v1/devices/${DEMO_DEVICE_CODE}/simulate-custom`)
      .send({ batterySocPct: 30, solarPowerW: 0.4, tempCelsius: 30, ldrLightPct: 12 });
    expect(customRes.status).toBe(200);
    expect(customRes.body.data.operatingMode).toBe('BROWNOUT_CRITICAL');

    const dash = await operator.get(`/api/v1/dashboard?device=${DEMO_DEVICE_CODE}`);
    expect(dash.status).toBe(200);
    expect(typeof dash.body.data.device.cityId).toBe('string');
  });
});
