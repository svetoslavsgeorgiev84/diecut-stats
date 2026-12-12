import { createHash } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ApiConfig } from '../config.ts';
import { createSessionToken, sessionFromRequest, verifyPin, type VerifiedSession } from './session.ts';
import type { SessionRevocationStore } from './sessionStore.ts';

interface FailureWindow {
  windowStartedAt: number;
  failures: number;
}

function bearerToken(request: FastifyRequest): string | null {
  const authorization = request.headers.authorization;
  if (typeof authorization !== 'string') return null;
  return /^Bearer ([A-Za-z0-9_.-]+)$/.exec(authorization)?.[1] ?? null;
}

function tokenHash(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export interface SessionRouteOptions {
  readonly config: ApiConfig;
  readonly now: () => number;
  readonly sessionRevocations: SessionRevocationStore;
}

export function registerAuthRoutes(app: FastifyInstance, options: SessionRouteOptions): void {
  const failuresByAddress = new Map<string, FailureWindow>();

  const login = async (request: FastifyRequest<{ Body: { pin: string } }>, reply: FastifyReply) => {
    const now = options.now();
    for (const [address, window] of failuresByAddress) {
      if (now - window.windowStartedAt >= options.config.authRateLimitWindowMs) {
        failuresByAddress.delete(address);
      }
    }

    const address = request.ip;
    let window = failuresByAddress.get(address);
    if (window && now - window.windowStartedAt >= options.config.authRateLimitWindowMs) {
      failuresByAddress.delete(address);
      window = undefined;
    }
    if (window && window.failures >= options.config.authRateLimitMax) {
      return reply.code(429).send({ error: 'Too many requests' });
    }

    const role = await verifyPin(request.body.pin, options.config);
    if (!role) {
      const current = window ?? { windowStartedAt: now, failures: 0 };
      current.failures += 1;
      failuresByAddress.set(address, current);
      if (failuresByAddress.size > 10_000) {
        const oldestAddress = failuresByAddress.keys().next().value as string | undefined;
        if (oldestAddress) failuresByAddress.delete(oldestAddress);
      }
      return reply.code(401).send({ error: 'Unauthorized' });
    }

    failuresByAddress.delete(address);
    const session = createSessionToken(
      role,
      options.config.sessionTokenSecret,
      options.config.sessionTtlSeconds,
      now
    );
    return reply.code(200).send(session);
  };

  const loginSchema = {
    schema: {
      body: {
        type: 'object',
        required: ['pin'],
        additionalProperties: false,
        properties: { pin: { type: 'string', minLength: 1, maxLength: 256 } },
      },
    },
  } as const;

  app.post<{ Body: { pin: string } }>('/api/auth/login', loginSchema, login);
  app.post<{ Body: { pin: string } }>('/api/auth/session', loginSchema, login);

  app.get('/api/auth/session', async (request, reply) => {
    const session = await getSession(request, options);
    if (!session) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }
    return reply.send({ role: session.role, expiresAt: session.expiresAt });
  });

  app.post('/api/auth/logout', async (request, reply) => {
    const session = await getSession(request, options);
    const token = bearerToken(request);
    if (!session || !token) return reply.code(401).send({ error: 'Unauthorized' });

    await options.sessionRevocations.revoke(tokenHash(token), session.expiresAt);
    return reply.code(204).send();
  });
}

export async function getSession(request: FastifyRequest, options: SessionRouteOptions): Promise<VerifiedSession | null> {
  const token = bearerToken(request);
  if (!token) return null;
  const session = sessionFromRequest(request, options.config, options.now());
  if (!session) return null;
  if (await options.sessionRevocations.isRevoked(tokenHash(token))) return null;
  return session;
}

export async function requireSession(
  request: FastifyRequest,
  reply: { code: (statusCode: number) => { send: (payload: unknown) => unknown } },
  options: SessionRouteOptions,
  role?: 'guest' | 'admin'
): Promise<VerifiedSession | null> {
  const session = await getSession(request, options);
  if (!session) {
    reply.code(401).send({ error: 'Unauthorized' });
    return null;
  }
  if (role && session.role !== role) {
    reply.code(403).send({ error: 'Forbidden' });
    return null;
  }
  return session;
}
