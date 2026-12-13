import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { createSessionToken, verifyPin, verifySessionToken } from '../src/auth/session';
import { makeApiConfig, makeDependencies, login } from './helpers';

const apps: Array<{ close: () => Promise<void> }> = [];

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

describe('configured PIN authentication', () => {
  it('keeps a session valid for 12 hours and rejects it at expiry', async () => {
    const startTime = 1_800_000_000_000;
    let nowMs = startTime;
    const app = await buildApp({
      config: makeApiConfig({ sessionTtlSeconds: 12 * 60 * 60 }),
      dependencies: makeDependencies(),
      now: () => nowMs,
    });
    apps.push(app);

    const session = await login(app, 'admin-pin');
    const headers = { authorization: `Bearer ${session.body.token}` };
    const ttlMs = 12 * 60 * 60 * 1000;
    nowMs = startTime + ttlMs - 1;
    const beforeExpiry = await app.inject({ method: 'GET', url: '/api/auth/session', headers });
    nowMs = startTime + ttlMs;
    const atExpiry = await app.inject({ method: 'GET', url: '/api/auth/session', headers });

    expect(Date.parse(session.body.expiresAt)).toBe(startTime + ttlMs);
    expect(beforeExpiry.statusCode).toBe(200);
    expect(atExpiry.statusCode).toBe(401);
  });

  it('supports login, session validation and logout with an invalidated bearer token', async () => {
    const app = await buildApp({ config: makeApiConfig(), dependencies: makeDependencies() });
    apps.push(app);

    const loginResponse = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { pin: 'admin-pin' },
    });
    const session = loginResponse.json<{ token: string; role: string; expiresAt: string }>();
    const headers = { authorization: `Bearer ${session.token}` };
    const validSession = await app.inject({ method: 'GET', url: '/api/auth/session', headers });
    const logoutResponse = await app.inject({ method: 'POST', url: '/api/auth/logout', headers });
    const expiredSession = await app.inject({ method: 'GET', url: '/api/auth/session', headers });

    expect(loginResponse.statusCode).toBe(200);
    expect(session.role).toBe('admin');
    expect(validSession.json()).toMatchObject({ role: 'admin', expiresAt: session.expiresAt });
    expect(logoutResponse.statusCode).toBe(204);
    expect(expiredSession.statusCode).toBe(401);
  });

  it('keeps logged-out sessions invalid across API instances', async () => {
    const dependencies = makeDependencies();
    const firstApp = await buildApp({ config: makeApiConfig(), dependencies });
    const secondApp = await buildApp({ config: makeApiConfig(), dependencies });
    apps.push(firstApp, secondApp);
    const session = await login(firstApp, 'admin-pin');
    const headers = { authorization: `Bearer ${session.body.token}` };

    await firstApp.inject({ method: 'POST', url: '/api/auth/logout', headers });
    const response = await secondApp.inject({ method: 'GET', url: '/api/auth/session', headers });

    expect(response.statusCode).toBe(401);
  });

  it('authenticates guest and admin against their configured hashes', async () => {
    const config = makeApiConfig();
    const app = await buildApp({ config, dependencies: makeDependencies() });
    apps.push(app);

    const guest = await login(app, 'guest-pin');
    const admin = await login(app, 'admin-pin');

    expect(guest.response.statusCode).toBe(200);
    expect(guest.body.role).toBe('guest');
    expect(admin.response.statusCode).toBe(200);
    expect(admin.body.role).toBe('admin');
    expect(guest.body.token).not.toContain('guest-pin');
  });

  it('returns the same generic 401 for incorrect and malformed credentials', async () => {
    const app = await buildApp({ config: makeApiConfig(), dependencies: makeDependencies() });
    apps.push(app);

    const incorrect = await app.inject({ method: 'POST', url: '/api/auth/session', payload: { pin: 'wrong' } });
    const malformed = await app.inject({ method: 'POST', url: '/api/auth/session', payload: { pin: 123 } });
    const missing = await app.inject({ method: 'POST', url: '/api/auth/session', payload: {} });

    expect(incorrect.statusCode).toBe(401);
    expect(malformed.statusCode).toBe(401);
    expect(missing.statusCode).toBe(401);
    expect(incorrect.json()).toEqual({ error: 'Unauthorized' });
    expect(malformed.json()).toEqual({ error: 'Unauthorized' });
    expect(missing.json()).toEqual({ error: 'Unauthorized' });
  });

  it('rate limits repeated PIN attempts by client address', async () => {
    const app = await buildApp({
      config: makeApiConfig({ authRateLimitMax: 2 }),
      dependencies: makeDependencies(),
    });
    apps.push(app);

    const first = await app.inject({ method: 'POST', url: '/api/auth/session', payload: { pin: 'wrong-1' } });
    const second = await app.inject({ method: 'POST', url: '/api/auth/session', payload: { pin: 'wrong-2' } });
    const limited = await app.inject({ method: 'POST', url: '/api/auth/session', payload: { pin: 'wrong-3' } });

    expect([first.statusCode, second.statusCode]).toEqual([401, 401]);
    expect(limited.statusCode).toBe(429);
    expect(limited.json()).toEqual({ error: 'Too many requests' });
  });

  it('rejects an invalid bearer token with the same generic auth response', async () => {
    const app = await buildApp({ config: makeApiConfig(), dependencies: makeDependencies() });
    apps.push(app);

    const response = await app.inject({
      method: 'GET',
      url: '/api/auth/session',
      headers: { authorization: 'Bearer invalid-token' },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({ error: 'Unauthorized' });
  });
});

describe('signed session tokens', () => {
  it('accepts a 12-hour session before expiry and rejects it at expiry', () => {
    const now = 1_800_000_000_000;
    const ttlSeconds = 12 * 60 * 60;
    const token = createSessionToken('guest', 'a sufficiently long secret for signing sessions', ttlSeconds, now);

    expect(Date.parse(token.expiresAt)).toBe(now + ttlSeconds * 1000);
    expect(verifySessionToken(token.token, 'a sufficiently long secret for signing sessions', now + ttlSeconds * 1000 - 1))
      .toMatchObject({ role: 'guest', expiresAt: token.expiresAt });
    expect(verifySessionToken(token.token, 'a sufficiently long secret for signing sessions', now + ttlSeconds * 1000))
      .toBeNull();
  });

  it('rejects a token whose role claim was changed without a valid signature', () => {
    const token = createSessionToken('guest', 'a sufficiently long secret for signing sessions', 60, 1_800_000_000_000);
    const [header, payload, signature] = token.token.split('.');
    const forgedPayload = Buffer.from(JSON.stringify({ role: 'admin', iat: 1_800_000_000, exp: 1_800_000_060 })).toString('base64url');

    expect(verifySessionToken(`${header}.${forgedPayload}.${signature}`, 'a sufficiently long secret for signing sessions', 1_800_000_000_001)).toBeNull();
  });

  it('verifies a configured PIN hash without accepting malformed hash encodings', async () => {
    const config = makeApiConfig();

    await expect(verifyPin('guest-pin', config)).resolves.toBe('guest');
    await expect(verifyPin('admin-pin', config)).resolves.toBe('admin');
    await expect(verifyPin('wrong', config)).resolves.toBeNull();
    await expect(verifyPin('guest-pin', { ...config, guestPinHash: 'not-a-hash' })).resolves.toBeNull();
  });
});
