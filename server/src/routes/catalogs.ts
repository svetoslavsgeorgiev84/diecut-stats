import type { FastifyInstance } from 'fastify';
import type { AppDependencies } from '../app';
import { requireSession, type SessionRouteOptions } from '../auth/routes.ts';

export function registerCatalogRoutes(
  app: FastifyInstance,
  options: SessionRouteOptions,
  dependencies: Pick<AppDependencies, 'listCatalogs'>
): void {
  app.get('/api/catalogs', async (request, reply) => {
    const session = await requireSession(request, reply, options);
    if (!session) return;
    return reply.send(await dependencies.listCatalogs(session.role));
  });
}
