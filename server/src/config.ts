export interface ApiConfig {
  readonly databaseUrl: string;
  readonly guestPinHash: string;
  readonly adminPinHash: string;
  readonly sessionTokenSecret: string;
  readonly allowedOrigin: string;
  readonly uploadMaxBytes: number;
  readonly sessionTtlSeconds: number;
  readonly authRateLimitMax: number;
  readonly authRateLimitWindowMs: number;
}

const DEFAULT_UPLOAD_MAX_BYTES = 10 * 1024 * 1024;
const DEFAULT_SESSION_TTL_SECONDS = 12 * 60 * 60;
const DEFAULT_AUTH_RATE_LIMIT_MAX = 5;
const DEFAULT_AUTH_RATE_LIMIT_WINDOW_MS = 60 * 1000;

function requireValue(env: NodeJS.ProcessEnv, key: string): string {
  const value = env[key]?.trim();
  if (!value) {
    throw new Error(`${key} is required.`);
  }
  return value;
}

function readPositiveInteger(
  env: NodeJS.ProcessEnv,
  key: string,
  fallback: number,
  max: number
): number {
  const raw = env[key];
  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0 || value > max) {
    throw new Error(`${key} must be a positive integer no greater than ${max}.`);
  }
  return value;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  const databaseUrl = requireValue(env, 'DATABASE_URL');
  let database: URL;
  try {
    database = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.');
  }
  if (!['postgres:', 'postgresql:'].includes(database.protocol)) {
    throw new Error('DATABASE_URL must use the postgres or postgresql protocol.');
  }

  const guestPinHash = requireValue(env, 'GUEST_PIN_HASH');
  const adminPinHash = requireValue(env, 'ADMIN_PIN_HASH');
  const pinHashPattern = /^scrypt\$(16384|32768)\$8\$1\$[A-Za-z0-9_-]{22,43}\$[A-Za-z0-9_-]{43}$/;
  if (!pinHashPattern.test(guestPinHash) || !pinHashPattern.test(adminPinHash)) {
    throw new Error('GUEST_PIN_HASH and ADMIN_PIN_HASH must use the supported scrypt encoding.');
  }

  const sessionTokenSecret = requireValue(env, 'SESSION_TOKEN_SECRET');
  if (Buffer.byteLength(sessionTokenSecret, 'utf8') < 32) {
    throw new Error('SESSION_TOKEN_SECRET must be at least 32 bytes.');
  }

  const allowedOrigin = requireValue(env, 'ALLOWED_ORIGIN');
  let origin: URL;
  try {
    origin = new URL(allowedOrigin);
  } catch {
    throw new Error('ALLOWED_ORIGIN must be an absolute HTTP or HTTPS origin.');
  }
  if (!['http:', 'https:'].includes(origin.protocol) || origin.origin !== allowedOrigin.replace(/\/$/, '')) {
    throw new Error('ALLOWED_ORIGIN must contain only an HTTP or HTTPS origin.');
  }

  return {
    databaseUrl,
    guestPinHash,
    adminPinHash,
    sessionTokenSecret,
    allowedOrigin: origin.origin,
    uploadMaxBytes: readPositiveInteger(env, 'UPLOAD_MAX_BYTES', DEFAULT_UPLOAD_MAX_BYTES, 50 * 1024 * 1024),
    sessionTtlSeconds: readPositiveInteger(env, 'SESSION_TTL_SECONDS', DEFAULT_SESSION_TTL_SECONDS, 24 * 60 * 60),
    authRateLimitMax: readPositiveInteger(env, 'AUTH_RATE_LIMIT_MAX', DEFAULT_AUTH_RATE_LIMIT_MAX, 100),
    authRateLimitWindowMs: readPositiveInteger(env, 'AUTH_RATE_LIMIT_WINDOW_MS', DEFAULT_AUTH_RATE_LIMIT_WINDOW_MS, 60 * 60 * 1000),
  };
}
