import { randomBytes, scryptSync } from 'node:crypto';
import type { ApiConfig } from '../src/config';
import type { AppDependencies } from '../src/app';
import type { AdminImportResult } from '../src/types/api';

export function makePinHash(pin: string): string {
  const salt = randomBytes(16);
  const digest = scryptSync(pin, salt, 32, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return `scrypt$16384$8$1$${salt.toString('base64url')}$${digest.toString('base64url')}`;
}

export function makeApiConfig(overrides: Partial<ApiConfig> = {}): ApiConfig {
  return {
    databaseUrl: 'postgres://test:test@localhost:5432/test',
    guestPinHash: makePinHash('guest-pin'),
    adminPinHash: makePinHash('admin-pin'),
    sessionTokenSecret: 'test-secret-that-is-at-least-32-bytes-long',
    allowedOrigin: 'http://localhost:5173',
    uploadMaxBytes: 1024 * 1024,
    sessionTtlSeconds: 900,
    authRateLimitMax: 5,
    authRateLimitWindowMs: 60_000,
    ...overrides,
  };
}

export function makeDependencies(overrides: Partial<AppDependencies> = {}): AppDependencies {
  const revokedTokenHashes = new Set<string>();
  return {
    sessionRevocations: {
      isRevoked: async (tokenHash) => revokedTokenHashes.has(tokenHash),
      revoke: async (tokenHash) => { revokedTokenHashes.add(tokenHash); },
    },
    listProductionRuns: async () => ({ records: [], totalRows: 0, minDateIso: null, maxDateIso: null, warnings: [] }),
    listCatalogs: async () => ({ processes: [], machines: [], materials: [], operators: [] }),
    importCsv: async () => makeImportSummary(),
    ...overrides,
  };
}

export function makeImportSummary(): AdminImportResult {
  return {
    fileName: 'test.csv',
    sourceSha256: '0'.repeat(64),
    parsedRows: 0,
    insertedRows: 0,
    skippedRows: 0,
    warningCount: 0,
    minDateIso: null,
    maxDateIso: null,
    totalSheets: 0,
    totalProductionHours: 0,
    weightedSpeed: null,
    duplicate: false,
    dryRun: false,
    warnings: [],
  };
}

export async function login(app: { inject: (options: Record<string, unknown>) => Promise<{ statusCode: number; json: <T>() => T }> }, pin: string) {
  const response = await app.inject({
    method: 'POST',
    url: '/api/auth/session',
    payload: { pin },
  });
  return { response, body: response.json<{ token: string; role: 'guest' | 'admin'; expiresAt: string }>() };
}
