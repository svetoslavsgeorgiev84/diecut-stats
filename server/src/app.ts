import { isWorksheet, type WorksheetImport } from '../../shared/worksheet.ts';
import { requireSession } from './auth/routes.ts';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify, { type FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';
import type { ApiConfig } from './config.ts';
import { registerAuthRoutes } from './auth/routes.ts';
import type { SessionRevocationStore } from './auth/sessionStore.ts';
import type { AdminImportResult, AdminProductionRunDto, CatalogsDto, CreateManualProductionRunInput, ProductionRunFilters, ProductionRunListResult, UpdateProductionRunInput, UserRole } from './types/api.ts';
import { registerAdminImportRoute } from './routes/adminImport.ts';
import { registerCatalogRoutes } from './routes/catalogs.ts';
import { registerProductionRunRoutes } from './routes/productionRuns.ts';
import type { WorksheetImportResult } from './repositories/worksheet.ts';

export interface AppDependencies {
  readonly sessionRevocations: SessionRevocationStore;
  readonly listProductionRuns: (filters: ProductionRunFilters, role: UserRole) => Promise<ProductionRunListResult>;
  readonly listCatalogs: (role: UserRole) => Promise<CatalogsDto>;
  readonly importWorksheet?: (sheet: WorksheetImport) => Promise<WorksheetImportResult>;
  readonly importCsv?: (fileName: string, csvText: string) => Promise<AdminImportResult>;
  readonly createProductionRun?: (input: CreateManualProductionRunInput) => Promise<{ readonly id: string }>;
  readonly updateProductionRun?: (id: string, input: UpdateProductionRunInput) => Promise<AdminProductionRunDto | null>;
  readonly deleteProductionRun?: (id: string) => Promise<boolean>;
}

export interface BuildAppOptions {
  readonly config: ApiConfig;
  readonly dependencies: AppDependencies;
  readonly now?: () => number;
}

export async function buildApp({ config, dependencies, now = Date.now }: BuildAppOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logger: false,
    trustProxy: process.env.TRUST_PROXY === 'true',
    bodyLimit: config.uploadMaxBytes,
  });
  const authOptions = { config, now, sessionRevocations: dependencies.sessionRevocations };

  app.addHook('onRequest', async (request, reply) => {
    const origin = request.headers.origin;
    if (origin && origin !== config.allowedOrigin) {
      return reply.code(403).send({ error: 'Origin not allowed' });
    }
    if (origin) {
      reply
        .header('Access-Control-Allow-Origin', origin)
        .header('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS')
        .header('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-File-Name')
        .header('Vary', 'Origin');
    }
    if (request.method === 'OPTIONS') {
      return reply.code(204).send();
    }
  });

  app.setErrorHandler((error, request, reply) => {
    const requestError = error as Error & { validation?: unknown; statusCode?: number };
    if ((request.url === '/api/auth/session' || request.url === '/api/auth/login') && requestError.validation) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }
    if (requestError.statusCode === 413) {
      return reply.code(413).send({ error: 'Request exceeds the configured limit.' });
    }
    return reply.code(500).send({ error: 'Internal server error' });
  });

  registerAuthRoutes(app, authOptions);
  app.post('/api/admin/ocr/import', { bodyLimit: 16384 }, async (request, reply) => {
    if (!await requireSession(request, reply, authOptions, 'admin')) return;
    if (!isWorksheet(request.body)) return reply.code(400).send({ error: 'Invalid worksheet' });
    if (!dependencies.importWorksheet) return reply.code(503).send({ error: 'OCR unavailable' });
    const result = await dependencies.importWorksheet(request.body);
    if (result.status === 'schemaNotReady') {
      return reply.code(503).send({ error: 'OCR requires database migration 010.' });
    }
    return reply.code(result.status === 'saved' ? 201 : 200).send(result);
  });
  registerProductionRunRoutes(app, authOptions, dependencies);
  registerCatalogRoutes(app, authOptions, dependencies);
  registerAdminImportRoute(app, authOptions, dependencies);

  const distDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..', 'dist');
  if (existsSync(distDir)) {
    await app.register(fastifyStatic, {
      root: distDir,
      wildcard: false,
    });

    app.setNotFoundHandler((request, reply) => {
      const requestPath = request.url.split('?')[0] ?? request.url;
      if (request.method === 'GET' && requestPath !== '/api' && !requestPath.startsWith('/api/')) {
        return reply.sendFile('index.html');
      }
      return reply.code(404).send({
        error: 'Not Found',
        message: `Route ${request.method}:${request.url} not found`,
        statusCode: 404,
      });
    });
  }

  return app;
}
