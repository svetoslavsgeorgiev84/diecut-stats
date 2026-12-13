import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config';
import { makePinHash } from './helpers';

function makeEnv(overrides: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  return {
    DATABASE_URL: 'postgres://operator:secret@localhost:5432/diecut',
    GUEST_PIN_HASH: makePinHash('guest-pin'),
    ADMIN_PIN_HASH: makePinHash('admin-pin'),
    SESSION_TOKEN_SECRET: 'sufficiently-long-session-secret-value',
    ALLOWED_ORIGIN: 'https://stats.example.test',
    ...overrides,
  };
}

describe('API environment configuration', () => {
  it('loads required values and bounded defaults', () => {
    const config = loadConfig(makeEnv());

    expect(config).toMatchObject({
      databaseUrl: 'postgres://operator:secret@localhost:5432/diecut',
      allowedOrigin: 'https://stats.example.test',
      uploadMaxBytes: 10 * 1024 * 1024,
      sessionTtlSeconds: 12 * 60 * 60,
      authRateLimitMax: 5,
      authRateLimitWindowMs: 60_000,
    });
  });

  it('requires PostgreSQL URLs, both supported PIN hashes, a strong token secret, and an origin', () => {
    expect(() => loadConfig(makeEnv({ DATABASE_URL: 'https://db.example.test' }))).toThrow(/postgres/i);
    expect(() => loadConfig(makeEnv({ GUEST_PIN_HASH: 'plain-pin' }))).toThrow(/scrypt/i);
    expect(() => loadConfig(makeEnv({ SESSION_TOKEN_SECRET: 'short' }))).toThrow(/32 bytes/i);
    expect(() => loadConfig(makeEnv({ ALLOWED_ORIGIN: 'https://stats.example.test/path' }))).toThrow(/origin/i);
  });

  it('rejects upload and session limits outside their configured bounds', () => {
    expect(() => loadConfig(makeEnv({ UPLOAD_MAX_BYTES: '0' }))).toThrow(/UPLOAD_MAX_BYTES/);
    expect(() => loadConfig(makeEnv({ SESSION_TTL_SECONDS: '90000' }))).toThrow(/SESSION_TTL_SECONDS/);
  });
});
