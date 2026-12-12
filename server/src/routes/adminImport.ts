import { basename } from 'node:path';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { AppDependencies } from '../app';
import { requireSession, type SessionRouteOptions } from '../auth/routes.ts';

export function registerAdminImportRoute(
  app: FastifyInstance,
  options: SessionRouteOptions,
  dependencies: Pick<AppDependencies, 'importCsv'>
): void {
  app.addContentTypeParser('text/csv', { parseAs: 'string' }, (_request, body, done) => {
    done(null, body);
  });

  const importCsv = async (request: FastifyRequest<{ Body: string }>, reply: FastifyReply) => {
    const session = await requireSession(request, reply, options, 'admin');
    if (!session) return;

    const rawFileName = request.headers['x-file-name'];
    let fileName = typeof rawFileName === 'string' ? rawFileName.trim() : '';
    try {
      fileName = decodeURIComponent(fileName);
    } catch {
      return reply.code(400).send({ error: 'A valid CSV filename is required.' });
    }
    if (
      !fileName ||
      fileName.length > 128 ||
      /[\\/]/.test(fileName) ||
      basename(fileName) !== fileName ||
      !fileName.toLowerCase().endsWith('.csv')
    ) {
      return reply.code(400).send({ error: 'A valid CSV filename is required.' });
    }
    if (typeof request.body !== 'string' || request.body.length === 0) {
      return reply.code(400).send({ error: 'CSV content is required.' });
    }
    if (request.body.length > options.config.uploadMaxBytes) {
      return reply.code(413).send({ error: 'CSV upload exceeds the configured limit.' });
    }
    if (!dependencies.importCsv) {
      return reply.code(503).send({ error: 'CSV import is unavailable.' });
    }

    return reply.send(await dependencies.importCsv(fileName, request.body));
  };

  app.post<{ Body: string }>('/api/admin/import-csv', importCsv);
  app.post<{ Body: string }>('/api/admin/imports/csv', importCsv);
}
