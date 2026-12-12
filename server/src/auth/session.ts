import { createHmac, scrypt, timingSafeEqual } from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import type { UserRole } from '../../../src/types/production';
import type { ApiConfig } from '../config';

interface EncodedPinHash {
  readonly cost: 16384 | 32768;
  readonly salt: Buffer;
  readonly digest: Buffer;
}

export interface VerifiedSession {
  readonly role: UserRole;
  readonly expiresAt: string;
}

export interface CreatedSessionToken extends VerifiedSession {
  readonly token: string;
}

interface TokenClaims {
  readonly role: UserRole;
  readonly iat: number;
  readonly exp: number;
}

function parsePinHash(value: string): EncodedPinHash | null {
  const match = /^scrypt\$(16384|32768)\$8\$1\$([A-Za-z0-9_-]{22,43})\$([A-Za-z0-9_-]{43})$/.exec(value);
  if (!match?.[1] || !match[2] || !match[3]) {
    return null;
  }

  const salt = Buffer.from(match[2], 'base64url');
  const digest = Buffer.from(match[3], 'base64url');
  if (salt.length < 16 || salt.length > 32 || digest.length !== 32) {
    return null;
  }
  return { cost: Number(match[1]) as EncodedPinHash['cost'], salt, digest };
}

function derivePin(pin: string, encoded: EncodedPinHash): Promise<Buffer> {
  const maxmem = 128 * encoded.cost * 8 + 1024 * 1024;
  return new Promise((resolve, reject) => {
    scrypt(pin, encoded.salt, 32, {
      N: encoded.cost,
      r: 8,
      p: 1,
      maxmem,
    }, (error, key) => error ? reject(error) : resolve(key));
  });
}

async function matchesPin(pin: string, encodedValue: string): Promise<boolean> {
  const encoded = parsePinHash(encodedValue);
  if (!encoded) {
    return false;
  }
  try {
    const derived = await derivePin(pin, encoded);
    return timingSafeEqual(derived, encoded.digest);
  } catch {
    return false;
  }
}

export async function verifyPin(pin: unknown, config: Pick<ApiConfig, 'guestPinHash' | 'adminPinHash'>): Promise<UserRole | null> {
  if (typeof pin !== 'string' || pin.trim().length === 0 || pin.length > 256) {
    return null;
  }

  const normalized = pin.trim();
  const [guestMatch, adminMatch] = await Promise.all([
    matchesPin(normalized, config.guestPinHash),
    matchesPin(normalized, config.adminPinHash),
  ]);
  if (adminMatch) {
    return 'admin';
  }
  return guestMatch ? 'guest' : null;
}

function encodeJson(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function decodeJson<T>(value: string): T | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

function sign(unsignedToken: string, secret: string): string {
  return createHmac('sha256', secret).update(unsignedToken, 'utf8').digest('base64url');
}

export function createSessionToken(
  role: UserRole,
  secret: string,
  ttlSeconds: number,
  nowMs = Date.now()
): CreatedSessionToken {
  const iat = Math.floor(nowMs / 1000);
  const exp = iat + ttlSeconds;
  const unsignedToken = `${encodeJson({ alg: 'HS256', typ: 'JWT' })}.${encodeJson({ role, iat, exp })}`;
  return {
    token: `${unsignedToken}.${sign(unsignedToken, secret)}`,
    role,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

export function verifySessionToken(token: string, secret: string, nowMs = Date.now()): VerifiedSession | null {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return null;
  }
  const unsignedToken = `${parts[0]}.${parts[1]}`;
  const expected = Buffer.from(sign(unsignedToken, secret), 'base64url');
  const supplied = Buffer.from(parts[2], 'base64url');
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    return null;
  }

  const header = decodeJson<{ alg?: unknown; typ?: unknown }>(parts[0]);
  const claims = decodeJson<Partial<TokenClaims>>(parts[1]);
  const nowSeconds = Math.floor(nowMs / 1000);
  if (
    header?.alg !== 'HS256' ||
    header.typ !== 'JWT' ||
    !claims ||
    (claims.role !== 'guest' && claims.role !== 'admin') ||
    !Number.isSafeInteger(claims.iat) ||
    !Number.isSafeInteger(claims.exp) ||
    (claims.iat as number) > nowSeconds + 60 ||
    (claims.exp as number) <= nowSeconds ||
    (claims.exp as number) <= (claims.iat as number) ||
    (claims.exp as number) - (claims.iat as number) > 24 * 60 * 60
  ) {
    return null;
  }

  return { role: claims.role, expiresAt: new Date((claims.exp as number) * 1000).toISOString() };
}

export function sessionFromRequest(request: FastifyRequest, config: ApiConfig, nowMs = Date.now()): VerifiedSession | null {
  const authorization = request.headers.authorization;
  if (typeof authorization !== 'string') {
    return null;
  }
  const match = /^Bearer ([A-Za-z0-9_.-]+)$/.exec(authorization);
  return match ? verifySessionToken(match[1]!, config.sessionTokenSecret, nowMs) : null;
}
